package service

import (
	"context"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode/utf8"

	"H1-canchas/internal/domain"
	"H1-canchas/pkg/database"
)

const maxCloseNotesChars = 500

// ClosedDayStore is what a closed-day check and an admin correction need,
// inside the transaction of the change they guard.
type ClosedDayStore interface {
	LockDay(ctx context.Context, tx database.Tx, day string) error
	ArgToday(ctx context.Context, tx database.Tx) (string, error)
	GetByDateTx(ctx context.Context, tx database.Tx, day string) (*domain.CashClose, error)
	TotalsByMethodTx(ctx context.Context, tx database.Tx, day string) ([]domain.MethodTotal, error)
	UpdateAmounts(ctx context.Context, tx database.Tx, closeID int64, a domain.CloseAmounts) error
	AddCorrection(ctx context.Context, tx database.Tx, c *domain.CashCloseCorrection) error
}

// CashCloseRepo is what the cash close needs from storage.
type CashCloseRepo interface {
	ClosedDayStore
	BeginTx(ctx context.Context) (database.Tx, error)
	TotalsByMethod(ctx context.Context, day string) ([]domain.MethodTotal, error)
	GetByDate(ctx context.Context, day string) (*domain.CashClose, error)
	Create(ctx context.Context, tx database.Tx, c *domain.CashClose) (bool, error)
	ListCorrections(ctx context.Context, closeID int64) ([]domain.CashCloseCorrection, error)
	ListVoids(ctx context.Context, day string) ([]domain.CashVoid, error)
}

// closeMethods are the payment methods of the close, in the order they are shown.
var closeMethods = []string{
	domain.PaymentMethodCash,
	domain.PaymentMethodTransfer,
	domain.PaymentMethodPosnet,
	domain.PaymentMethodMercadoPago,
}

// CashDay is a day of the cash close: what came in by method (live, from
// the ledger) and the close with its corrections, if the day was closed.
type CashDay struct {
	Date        string
	Totals      []domain.MethodTotal
	Close       *domain.CashClose
	Corrections []domain.CashCloseCorrection
	Voids       []domain.CashVoid // manual collects paid that day and voided later
}

// StaffActor is who does a change that a closed day can block: the
// receptionist is blocked, the admin needs a reason.
type StaffActor struct {
	UserID int64
	Role   string
	Reason string
}

type CashCloseService struct {
	repo  CashCloseRepo
	today func() time.Time
}

func NewCashCloseService(repo CashCloseRepo) *CashCloseService {
	return &CashCloseService{repo: repo, today: argToday}
}

// CashDifference is counted minus expected cash: negative means money is missing.
func CashDifference(c *domain.CashClose) float64 {
	return roundCents(c.CountedCash - c.ExpectedCash)
}

func roundCents(v float64) float64 {
	return math.Round(v*100) / 100
}

// GetDay returns the day (YYYY-MM-DD, Argentina time) with its totals by
// method, always the four methods, and its close and corrections if any.
func (s *CashCloseService) GetDay(ctx context.Context, day string) (*CashDay, error) {
	if _, err := parseCloseDay(day); err != nil {
		return nil, err
	}

	rows, err := s.repo.TotalsByMethod(ctx, day)
	if err != nil {
		return nil, err
	}

	close, err := s.repo.GetByDate(ctx, day)
	if err != nil {
		return nil, err
	}

	out := &CashDay{Date: day, Totals: orderTotals(rows), Corrections: []domain.CashCloseCorrection{}}
	if out.Voids, err = s.repo.ListVoids(ctx, day); err != nil {
		return nil, err
	}
	if close != nil {
		out.Close = close
		if out.Corrections, err = s.repo.ListCorrections(ctx, close.ID); err != nil {
			return nil, err
		}
	}
	return out, nil
}

// Close closes day with the cash the staff member counted. The expected
// amounts are taken from the ledger under the day's lock, so no collect of
// that day can land between the snapshot and the close.
func (s *CashCloseService) Close(ctx context.Context, day string, countedCash float64, notes *string, closedBy int64) (*CashDay, error) {
	date, err := parseCloseDay(day)
	if err != nil {
		return nil, err
	}
	if date.After(s.today()) {
		return nil, ErrCloseDateInFuture
	}
	if !validCash(countedCash) {
		return nil, ErrInvalidCountedCash
	}
	notes, err = normalizeCloseNotes(notes)
	if err != nil {
		return nil, err
	}

	tx, err := s.repo.BeginTx(ctx)
	if err != nil {
		return nil, fmt.Errorf("CashCloseService.Close: abriendo tx: %w", err)
	}
	defer tx.Rollback()

	if err := s.repo.LockDay(ctx, tx, day); err != nil {
		return nil, err
	}
	rows, err := s.repo.TotalsByMethodTx(ctx, tx, day)
	if err != nil {
		return nil, err
	}

	c := &domain.CashClose{CloseDate: date, Notes: notes, ClosedBy: closedBy}
	setAmounts(c, expectedAmounts(rows, roundCents(countedCash)))

	created, err := s.repo.Create(ctx, tx, c)
	if err != nil {
		return nil, err
	}
	if !created {
		return nil, ErrDayAlreadyClosed
	}
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("CashCloseService.Close: commit: %w", err)
	}

	return s.GetDay(ctx, day)
}

// Recount is the admin correction of a closed day's counted cash. It also
// refreshes the expected amounts from the ledger, which absorbs Mercado Pago
// payments that arrived after the close.
func (s *CashCloseService) Recount(ctx context.Context, day string, countedCash float64, reason string, adminID int64) (*CashDay, error) {
	if _, err := parseCloseDay(day); err != nil {
		return nil, err
	}
	if !validCash(countedCash) {
		return nil, ErrInvalidCountedCash
	}
	reason, err := normalizeReason(reason)
	if err != nil {
		return nil, err
	}

	tx, err := s.repo.BeginTx(ctx)
	if err != nil {
		return nil, fmt.Errorf("CashCloseService.Recount: abriendo tx: %w", err)
	}
	defer tx.Rollback()

	if err := s.repo.LockDay(ctx, tx, day); err != nil {
		return nil, err
	}
	close, err := s.repo.GetByDateTx(ctx, tx, day)
	if err != nil {
		return nil, err
	}
	if close == nil {
		return nil, ErrNotFound
	}

	counted := roundCents(countedCash)
	detail := fmt.Sprintf("Recuento del efectivo: %s → %s", formatPesos(close.CountedCash), formatPesos(counted))
	if err := correctClosedDay(ctx, tx, s.repo, close, correction{
		kind:    domain.CorrectionKindRecount,
		detail:  detail,
		reason:  reason,
		by:      adminID,
		counted: &counted,
	}); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("CashCloseService.Recount: commit: %w", err)
	}

	return s.GetDay(ctx, day)
}

// correction is one admin change to a closed day.
type correction struct {
	kind      string
	bookingID *int64
	detail    string
	reason    string
	by        int64
	counted   *float64 // nil keeps the counted cash
}

// correctClosedDay refreshes the close's expected amounts from the ledger
// (the tx already holds the change) and logs the correction with the
// amounts before and after. The caller holds the day's lock.
func correctClosedDay(ctx context.Context, tx database.Tx, store ClosedDayStore, close *domain.CashClose, c correction) error {
	day := close.CloseDate.Format("2006-01-02")
	rows, err := store.TotalsByMethodTx(ctx, tx, day)
	if err != nil {
		return err
	}

	before := amountsOf(close)
	counted := before.CountedCash
	if c.counted != nil {
		counted = *c.counted
	}
	after := expectedAmounts(rows, counted)

	if err := store.UpdateAmounts(ctx, tx, close.ID, after); err != nil {
		return err
	}
	setAmounts(close, after)

	return store.AddCorrection(ctx, tx, &domain.CashCloseCorrection{
		CloseID:     close.ID,
		Kind:        c.kind,
		BookingID:   c.bookingID,
		Detail:      c.detail,
		Reason:      c.reason,
		Before:      before,
		After:       after,
		CorrectedBy: c.by,
	})
}

// closedDayCheck locks day and returns its close (nil if open). A
// receptionist on a closed day gets ErrDayClosed; an admin on a closed day
// needs a reason, returned normalized.
func closedDayCheck(ctx context.Context, tx database.Tx, store ClosedDayStore, day string, actor StaffActor) (*domain.CashClose, string, error) {
	if err := store.LockDay(ctx, tx, day); err != nil {
		return nil, "", err
	}
	close, err := store.GetByDateTx(ctx, tx, day)
	if err != nil || close == nil {
		return nil, "", err
	}
	if actor.Role != domain.RoleAdmin {
		return nil, "", ErrDayClosed
	}
	reason, err := normalizeReason(actor.Reason)
	if err != nil {
		return nil, "", err
	}
	return close, reason, nil
}

func parseCloseDay(day string) (time.Time, error) {
	date, err := time.Parse("2006-01-02", day)
	if err != nil {
		return time.Time{}, ErrInvalidCloseDate
	}
	return date, nil
}

func validCash(v float64) bool {
	return v >= 0 && !math.IsNaN(v) && !math.IsInf(v, 0)
}

// orderTotals returns the four close methods in order, with zero for a
// method that had no payments.
func orderTotals(rows []domain.MethodTotal) []domain.MethodTotal {
	byMethod := make(map[string]domain.MethodTotal, len(rows))
	for _, r := range rows {
		byMethod[r.Method] = r
	}

	totals := make([]domain.MethodTotal, 0, len(closeMethods))
	for _, m := range closeMethods {
		t := byMethod[m]
		t.Method = m
		t.Total = roundCents(t.Total)
		totals = append(totals, t)
	}
	return totals
}

func expectedAmounts(rows []domain.MethodTotal, counted float64) domain.CloseAmounts {
	a := domain.CloseAmounts{CountedCash: counted}
	for _, t := range orderTotals(rows) {
		switch t.Method {
		case domain.PaymentMethodCash:
			a.ExpectedCash = t.Total
		case domain.PaymentMethodTransfer:
			a.ExpectedTransfer = t.Total
		case domain.PaymentMethodPosnet:
			a.ExpectedPosnet = t.Total
		case domain.PaymentMethodMercadoPago:
			a.ExpectedMercadoPago = t.Total
		}
	}
	return a
}

func amountsOf(c *domain.CashClose) domain.CloseAmounts {
	return domain.CloseAmounts{
		ExpectedCash:        c.ExpectedCash,
		ExpectedTransfer:    c.ExpectedTransfer,
		ExpectedPosnet:      c.ExpectedPosnet,
		ExpectedMercadoPago: c.ExpectedMercadoPago,
		CountedCash:         c.CountedCash,
	}
}

func setAmounts(c *domain.CashClose, a domain.CloseAmounts) {
	c.ExpectedCash = a.ExpectedCash
	c.ExpectedTransfer = a.ExpectedTransfer
	c.ExpectedPosnet = a.ExpectedPosnet
	c.ExpectedMercadoPago = a.ExpectedMercadoPago
	c.CountedCash = a.CountedCash
}

func normalizeCloseNotes(notes *string) (*string, error) {
	if notes == nil {
		return nil, nil
	}
	trimmed := strings.TrimSpace(*notes)
	if trimmed == "" {
		return nil, nil
	}
	if utf8.RuneCountInString(trimmed) > maxCloseNotesChars {
		return nil, ErrCloseNotesTooLong
	}
	return &trimmed, nil
}

func normalizeReason(reason string) (string, error) {
	trimmed := strings.TrimSpace(reason)
	if trimmed == "" {
		return "", ErrCorrectionReasonRequired
	}
	if utf8.RuneCountInString(trimmed) > maxCloseNotesChars {
		return "", ErrCorrectionReasonTooLong
	}
	return trimmed, nil
}

// partLabel names a part of a booking for the staff.
func partLabel(kind string) string {
	if kind == domain.PaymentKindBalance {
		return "saldo"
	}
	return "seña"
}
