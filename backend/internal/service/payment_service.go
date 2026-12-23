package service

import (
	"context"
	"errors"
	"fmt"
	"log"
	"strconv"
	"strings"

	"H1-canchas/internal/domain"
	"H1-canchas/pkg/database"
	"H1-canchas/pkg/mercadopago"
)

// PaymentRepo es la interfaz que el service necesita para persistir
// intentos de pago. La define el service, la implementa el repository.
type PaymentRepo interface {
	Create(ctx context.Context, tx database.Tx, p *domain.Payment) (int64, error)
	GetByID(ctx context.Context, id int64) (*domain.Payment, error)
	GetLatestByBookingID(ctx context.Context, bookingID int64, kind string) (*domain.Payment, error)
	UpdateStatus(ctx context.Context, tx database.Tx, id int64, status string, rawDetail *string, externalPaymentID *string) (bool, error)
	CancelManualApproved(ctx context.Context, tx database.Tx, bookingID int64, kind string, by int64, reason string) (int64, error)
	ManualApprovedPaidDays(ctx context.Context, tx database.Tx, bookingID int64, kind string) ([]string, error)
}

// BookingRepoForPayment es lo mínimo que el payment service necesita
// saber de bookings.
type BookingRepoForPayment interface {
	BeginTx(ctx context.Context) (database.Tx, error)
	GetByID(ctx context.Context, id int64) (*domain.Booking, error)
	ConfirmAfterPayment(ctx context.Context, tx database.Tx, bookingID int64, kind string) (bool, error)
	LockForCollect(ctx context.Context, tx database.Tx, id int64) (status string, maintenance bool, err error)
	MarkPaidManually(ctx context.Context, tx database.Tx, id int64, kind, method string, recordedBy int64) (bool, error)
	MarkUnpaidManually(ctx context.Context, tx database.Tx, id int64, kind string) (bool, error)
}

// MercadoPagoClient es la porción de pkg/mercadopago que el service necesita.
type MercadoPagoClient interface {
	CreatePreference(ctx context.Context, req mercadopago.CreatePreferenceRequest) (*mercadopago.PreferenceResponse, error)
	GetPayment(ctx context.Context, paymentID int64) (*mercadopago.PaymentInfo, error)
}

// BookingConfirmationNotifier avisa que una reserva quedó confirmada tras
// el pago de la seña. La implementación debe ser no bloqueante.
type BookingConfirmationNotifier interface {
	NotifyBookingConfirmed(bookingID int64)
}

type PaymentService struct {
	repo          PaymentRepo
	bookingRepo   BookingRepoForPayment
	mp            MercadoPagoClient
	webhookSecret string
	backURLBase   string
	webhookURL    string
	notifier      BookingConfirmationNotifier // puede ser nil
	closedDays    ClosedDayStore
}

func NewPaymentService(repo PaymentRepo, bookingRepo BookingRepoForPayment, mp MercadoPagoClient, webhookSecret, backURLBase, webhookURL string, notifier BookingConfirmationNotifier, closedDays ClosedDayStore) *PaymentService {
	return &PaymentService{
		closedDays:    closedDays,
		repo:          repo,
		bookingRepo:   bookingRepo,
		mp:            mp,
		webhookSecret: webhookSecret,
		backURLBase:   backURLBase,
		webhookURL:    webhookURL,
		notifier:      notifier,
	}
}

func isValidPaymentKind(kind string) bool {
	return kind == domain.PaymentKindDeposit || kind == domain.PaymentKindBalance
}

func isValidPaymentMethod(method string) bool {
	switch method {
	case domain.PaymentMethodCash, domain.PaymentMethodTransfer, domain.PaymentMethodPosnet, domain.PaymentMethodMercadoPago:
		return true
	default:
		return false
	}
}

// GenerateForBooking crea una preferencia de pago de Mercado Pago para
// un tramo (seña o saldo) de una reserva y registra el intento en payments.
func (s *PaymentService) GenerateForBooking(ctx context.Context, bookingID int64, kind string, requesterID int64, requesterRole string) (*mercadopago.PreferenceResponse, error) {
	if !isValidPaymentKind(kind) {
		return nil, ErrInvalidPaymentKind
	}

	booking, err := s.bookingRepo.GetByID(ctx, bookingID)
	if err != nil {
		return nil, fmt.Errorf("PaymentService.GenerateForBooking: %w", err)
	}
	if booking == nil {
		return nil, ErrNotFound
	}

	isOwner := booking.CustomerUserID != nil && *booking.CustomerUserID == requesterID
	isStaff := requesterRole == domain.RoleReceptionist || requesterRole == domain.RoleAdmin
	if !isOwner && !isStaff {
		return nil, ErrUnauthorized
	}

	if booking.Status == domain.BookingStatusExpired {
		return nil, ErrBookingExpired
	}
	if booking.Status == domain.BookingStatusCancelled || booking.Status == domain.BookingStatusCompleted {
		return nil, ErrBookingNotPayable
	}

	var status string
	var amount float64
	if kind == domain.PaymentKindDeposit {
		status = booking.DepositStatus
		amount = booking.DepositAmount
	} else {
		status = booking.BalanceStatus
		amount = booking.BalanceAmount
	}
	if status == domain.PaymentStatusPaid {
		return nil, ErrPaymentAlreadyCompleted
	}

	// Deviation from the original plan: ExternalReference was meant to be
	// payments.id, but paymentRepo.Create has no way to attach preference_id
	// after insert, so the payments row must exist before CreatePreference is
	// called — and it can't, since its id doesn't exist yet. "bookingID:kind"
	// sidesteps the ordering problem and is still enough to correlate the
	// webhook back to a booking+kind pair.
	externalRef := fmt.Sprintf("%d:%s", bookingID, kind)
	resultURL := s.backURLBase + "/pago/resultado/" + strconv.FormatInt(bookingID, 10)

	resp, err := s.mp.CreatePreference(ctx, mercadopago.CreatePreferenceRequest{
		Title:             fmt.Sprintf("Reserva #%d — %s", bookingID, kind),
		Amount:            amount,
		ExternalReference: externalRef,
		BackURLs: mercadopago.BackURLs{
			Success: resultURL,
			Pending: resultURL,
			Failure: resultURL,
		},
		NotificationURL: s.webhookURL,
	})
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrMercadoPagoUnavailable, err)
	}

	tx, err := s.bookingRepo.BeginTx(ctx)
	if err != nil {
		return nil, fmt.Errorf("PaymentService.GenerateForBooking: abriendo tx: %w", err)
	}
	defer tx.Rollback()

	method := domain.PaymentMethodMercadoPago
	payment := &domain.Payment{
		BookingID:    bookingID,
		Kind:         kind,
		Provider:     domain.PaymentProviderMercadoPago,
		PreferenceID: &resp.ID,
		Status:       domain.PaymentTxStatusPending,
		Amount:       amount,
		Method:       &method,
	}
	if _, err := s.repo.Create(ctx, tx, payment); err != nil {
		return nil, fmt.Errorf("PaymentService.GenerateForBooking: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("PaymentService.GenerateForBooking: commit: %w", err)
	}

	return resp, nil
}

// HandleWebhook procesa una notificación de Mercado Pago. Nunca confía en
// el cuerpo/query del webhook: siempre reconsulta el pago real vía
// GetPayment (con nuestro propio access token) antes de actualizar estado.
// Checkout Pro entrega estas notificaciones por el mecanismo IPN legacy, que
// según la documentación oficial de MP no soporta validación de origen por
// x-signature — por eso un mismatch queda solo logueado, no rechaza la
// request; la barrera de seguridad real es GetPayment + external_reference,
// que el atacante no puede falsificar.
func (s *PaymentService) HandleWebhook(ctx context.Context, xSignature, xRequestID, dataID string) error {
	if !mercadopago.VerifyWebhookSignature(s.webhookSecret, xSignature, xRequestID, dataID) {
		log.Printf("WARN webhook: firma no coincide para dataID=%s (esperado en notificaciones IPN legacy de Checkout Pro)", dataID)
	}

	paymentID, err := strconv.ParseInt(dataID, 10, 64)
	if err != nil {
		return fmt.Errorf("PaymentService.HandleWebhook: dataID inválido: %w", err)
	}

	info, err := s.mp.GetPayment(ctx, paymentID)
	if err != nil {
		return fmt.Errorf("PaymentService.HandleWebhook: %w", err)
	}

	parts := strings.SplitN(info.ExternalReference, ":", 2)
	if len(parts) != 2 {
		return fmt.Errorf("PaymentService.HandleWebhook: external_reference inválido: %q", info.ExternalReference)
	}
	bookingID, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil {
		return fmt.Errorf("PaymentService.HandleWebhook: external_reference inválido: %q", info.ExternalReference)
	}
	kind := parts[1]

	payment, err := s.repo.GetLatestByBookingID(ctx, bookingID, kind)
	if err != nil {
		return fmt.Errorf("PaymentService.HandleWebhook: %w", err)
	}
	if payment == nil {
		return fmt.Errorf("PaymentService.HandleWebhook: no hay pago local para booking %d kind %q", bookingID, kind)
	}

	tx, err := s.bookingRepo.BeginTx(ctx)
	if err != nil {
		return fmt.Errorf("PaymentService.HandleWebhook: abriendo tx: %w", err)
	}
	defer tx.Rollback()

	externalPaymentIDStr := strconv.FormatInt(info.ID, 10)
	if _, err := s.repo.UpdateStatus(ctx, tx, payment.ID, info.Status, &info.StatusDetail, &externalPaymentIDStr); err != nil {
		return fmt.Errorf("PaymentService.HandleWebhook: %w", err)
	}

	confirmed := false
	if info.Status == domain.PaymentTxStatusApproved {
		// ConfirmAfterPayment's SQL is naturally idempotent (guarded by
		// status NOT IN cancelled/expired, CASE-based status transition),
		// so no extra "already processed" guard is needed here even though
		// the same webhook can legitimately be retried by Mercado Pago.
		confirmed, err = s.bookingRepo.ConfirmAfterPayment(ctx, tx, bookingID, kind)
		if err != nil {
			return fmt.Errorf("PaymentService.HandleWebhook: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("PaymentService.HandleWebhook: commit: %w", err)
	}

	// Solo después del commit: si el mail falla, la reserva sigue confirmada.
	// Webhook duplicados no duplican el mail (claim atómico en el notifier).
	if s.notifier != nil && confirmed && kind == domain.PaymentKindDeposit {
		s.notifier.NotifyBookingConfirmed(bookingID)
	}

	return nil
}

// collectible says why staff cannot collect a booking by hand, or nil when it
// can: only a confirmed booking that somebody has to pay for.
func collectible(status string, maintenance bool) error {
	switch {
	case status == domain.BookingStatusCancelled:
		return ErrCollectCancelled
	case status == domain.BookingStatusExpired:
		return ErrCollectExpired
	case status != domain.BookingStatusConfirmed:
		return ErrCollectNotConfirmed
	case maintenance:
		return ErrCollectMaintenance
	default:
		return nil
	}
}

// MarkPaidManually registra el pago de un tramo hecho fuera de Mercado Pago
// (efectivo, transferencia, posnet).
//
// Money collected now belongs to today (Argentina). If today is closed, a
// receptionist gets ErrDayClosed and an admin needs a reason: the collect
// then corrects the close in the same transaction.
func (s *PaymentService) MarkPaidManually(ctx context.Context, bookingID int64, kind, method string, actor StaffActor) error {
	recordedByID := actor.UserID
	if !isValidPaymentKind(kind) {
		return ErrInvalidPaymentKind
	}
	if !isValidPaymentMethod(method) {
		return ErrInvalidPaymentMethod
	}

	booking, err := s.bookingRepo.GetByID(ctx, bookingID)
	if err != nil {
		return fmt.Errorf("PaymentService.MarkPaidManually: %w", err)
	}
	if booking == nil {
		return ErrNotFound
	}

	var status, amount = booking.DepositStatus, booking.DepositAmount
	if kind == domain.PaymentKindBalance {
		status, amount = booking.BalanceStatus, booking.BalanceAmount
	}
	if status == domain.PaymentStatusPaid {
		return ErrPaymentAlreadyCompleted
	}

	// The booking flip and its ledger row share one transaction: the cash
	// close must never see money marked paid without its row, or the reverse.
	tx, err := s.bookingRepo.BeginTx(ctx)
	if err != nil {
		return fmt.Errorf("PaymentService.MarkPaidManually: abriendo tx: %w", err)
	}
	defer tx.Rollback()

	// Under the day's lock: a close of today cannot land between this check
	// and the commit.
	var close *domain.CashClose
	var reason string
	if s.closedDays != nil {
		today, err := s.closedDays.ArgToday(ctx, tx)
		if err != nil {
			return fmt.Errorf("PaymentService.MarkPaidManually: %w", err)
		}
		if close, reason, err = closedDayCheck(ctx, tx, s.closedDays, today, actor); err != nil {
			return err
		}
	}

	// Checked on the locked row, not on the read above: the booking may have
	// been cancelled since then.
	bookingStatus, maintenance, err := s.bookingRepo.LockForCollect(ctx, tx, bookingID)
	if err != nil {
		return fmt.Errorf("PaymentService.MarkPaidManually: %w", err)
	}
	if err := collectible(bookingStatus, maintenance); err != nil {
		return err
	}

	// The flip only applies to an unpaid part. The booking exists (read
	// above), so false means another collect of the same part won the race.
	updated, err := s.bookingRepo.MarkPaidManually(ctx, tx, bookingID, kind, method, recordedByID)
	if err != nil {
		return fmt.Errorf("PaymentService.MarkPaidManually: %w", err)
	}
	if !updated {
		return ErrPaymentAlreadyCompleted
	}

	payment := &domain.Payment{
		BookingID:  bookingID,
		Kind:       kind,
		Provider:   domain.PaymentProviderManual,
		Status:     domain.PaymentTxStatusApproved,
		Amount:     amount,
		Method:     &method,
		RecordedBy: &recordedByID,
	}
	if _, err := s.repo.Create(ctx, tx, payment); err != nil {
		return fmt.Errorf("PaymentService.MarkPaidManually: registrando cobro: %w", err)
	}

	if close != nil {
		detail := fmt.Sprintf("Cobro de %s de la reserva #%d: %s en %s", partLabel(kind), bookingID, formatPesos(amount), method)
		if err := correctClosedDay(ctx, tx, s.closedDays, close, correction{
			kind:      domain.CorrectionKindCollect,
			bookingID: &bookingID,
			detail:    detail,
			reason:    reason,
			by:        actor.UserID,
		}); err != nil {
			return fmt.Errorf("PaymentService.MarkPaidManually: corrigiendo el cierre: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("PaymentService.MarkPaidManually: commit: %w", err)
	}

	return nil
}

// MarkUnpaidManually voids the manual collect of a part ("anular cobro"):
// the part goes back to unpaid and, in the same transaction, its ledger row
// is marked cancelled with who voided it and why (the row stays as history).
//
// Only an admin voids, always with a reason: a cashier who could void alone
// could keep cash a customer paid and leave the cash close square. Only a
// part paid by a manual collect can be voided, never a Mercado Pago payment.
// If the day the collect was paid on is closed, the void also corrects that
// close in the same transaction.
func (s *PaymentService) MarkUnpaidManually(ctx context.Context, bookingID int64, kind string, actor StaffActor) error {
	if !isValidPaymentKind(kind) {
		return ErrInvalidPaymentKind
	}
	if actor.Role != domain.RoleAdmin {
		return ErrVoidRequiresAdmin
	}
	voidReason, err := normalizeReason(actor.Reason)
	if errors.Is(err, ErrCorrectionReasonRequired) {
		return ErrVoidReasonRequired
	}
	if err != nil {
		return err
	}

	booking, err := s.bookingRepo.GetByID(ctx, bookingID)
	if err != nil {
		return fmt.Errorf("PaymentService.MarkUnpaidManually: %w", err)
	}
	if booking == nil {
		return ErrNotFound
	}
	if !paidByManualCollect(booking, kind) {
		return ErrNotVoidable
	}

	tx, err := s.bookingRepo.BeginTx(ctx)
	if err != nil {
		return fmt.Errorf("PaymentService.MarkUnpaidManually: abriendo tx: %w", err)
	}
	defer tx.Rollback()

	// Today's lock comes first: a collect always lands on today and holds that
	// lock until it commits, so the days read below include any collect of
	// this part that was in flight. Every undo takes today first and then the
	// sorted days, so two undos cannot deadlock.
	var closes []*domain.CashClose
	var reason string
	if s.closedDays != nil {
		today, err := s.closedDays.ArgToday(ctx, tx)
		if err != nil {
			return fmt.Errorf("PaymentService.MarkUnpaidManually: %w", err)
		}
		if err := s.closedDays.LockDay(ctx, tx, today); err != nil {
			return fmt.Errorf("PaymentService.MarkUnpaidManually: %w", err)
		}
		days, err := s.repo.ManualApprovedPaidDays(ctx, tx, bookingID, kind)
		if err != nil {
			return fmt.Errorf("PaymentService.MarkUnpaidManually: %w", err)
		}
		for _, day := range days {
			close, r, err := closedDayCheck(ctx, tx, s.closedDays, day, actor)
			if err != nil {
				return err
			}
			if close != nil {
				closes, reason = append(closes, close), r
			}
		}
	}

	updated, err := s.bookingRepo.MarkUnpaidManually(ctx, tx, bookingID, kind)
	if err != nil {
		return fmt.Errorf("PaymentService.MarkUnpaidManually: %w", err)
	}
	if !updated {
		return ErrNotVoidable // voided meanwhile by another admin
	}

	if _, err := s.repo.CancelManualApproved(ctx, tx, bookingID, kind, actor.UserID, voidReason); err != nil {
		return fmt.Errorf("PaymentService.MarkUnpaidManually: anulando cobro: %w", err)
	}

	amount := booking.DepositAmount
	if kind == domain.PaymentKindBalance {
		amount = booking.BalanceAmount
	}
	for _, close := range closes {
		detail := fmt.Sprintf("Anulación del cobro de %s de la reserva #%d (%s)", partLabel(kind), bookingID, formatPesos(amount))
		if err := correctClosedDay(ctx, tx, s.closedDays, close, correction{
			kind:      domain.CorrectionKindUndo,
			bookingID: &bookingID,
			detail:    detail,
			reason:    reason,
			by:        actor.UserID,
		}); err != nil {
			return fmt.Errorf("PaymentService.MarkUnpaidManually: corrigiendo el cierre: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("PaymentService.MarkUnpaidManually: commit: %w", err)
	}

	return nil
}

// paidByManualCollect reports whether a part of the booking was paid by a
// staff collect (cash, transfer or posnet), the only kind a void can undo.
func paidByManualCollect(b *domain.Booking, kind string) bool {
	status, method := b.DepositStatus, b.DepositMethod
	if kind == domain.PaymentKindBalance {
		status, method = b.BalanceStatus, b.BalanceMethod
	}
	if status != domain.PaymentStatusPaid || method == nil {
		return false
	}
	switch *method {
	case domain.PaymentMethodCash, domain.PaymentMethodTransfer, domain.PaymentMethodPosnet:
		return true
	}
	return false
}
