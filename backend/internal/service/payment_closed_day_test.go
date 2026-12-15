package service

import (
	"context"
	"errors"
	"testing"

	"H1-canchas/internal/domain"
)

// Collects and undos on a closed day (ROADMAP E7, D5): the receptionist is
// blocked, the admin corrects with a reason and the correction is logged.

func newGuardedPaymentSvc(paymentRepo *mockPaymentRepo, bookingRepo *mockBookingRepoForPayment, store *fakeCashCloseRepo) *PaymentService {
	return NewPaymentService(paymentRepo, bookingRepo, &mockMercadoPagoClient{}, testWebhookSecret, testBackURLBase, testWebhookURL, nil, store)
}

func payableBookingRepo() *mockBookingRepoForPayment {
	return &mockBookingRepoForPayment{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Booking, error) { return payableBooking(), nil },
	}
}

var (
	receptionist = StaffActor{UserID: 5, Role: domain.RoleReceptionist}
	adminNoWhy   = StaffActor{UserID: 1, Role: domain.RoleAdmin, Reason: "  "}
	adminWithWhy = StaffActor{UserID: 1, Role: domain.RoleAdmin, Reason: " se olvidó de cobrarlo "}
)

func TestMarkPaidManually_OpenDay_NoCorrection(t *testing.T) {
	store := newFakeCashCloseRepo()
	bookingRepo, paymentRepo := payableBookingRepo(), &mockPaymentRepo{}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, store)

	if err := svc.MarkPaidManually(context.Background(), 1, domain.PaymentKindDeposit, domain.PaymentMethodCash, receptionist); err != nil {
		t.Fatalf("MarkPaidManually: %v", err)
	}
	if len(store.locked) != 1 || store.locked[0] != "2026-12-14" {
		t.Errorf("locked days: %v, want today", store.locked)
	}
	if len(store.corrections) != 0 || !bookingRepo.committed() {
		t.Errorf("corrections %v, committed %v", store.corrections, bookingRepo.committed())
	}
}

func TestMarkPaidManually_ClosedDay_Receptionist_Blocked(t *testing.T) {
	store := newFakeCashCloseRepo()
	store.closeDay("2026-12-14", domain.CloseAmounts{})
	bookingRepo, paymentRepo := payableBookingRepo(), &mockPaymentRepo{}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, store)

	err := svc.MarkPaidManually(context.Background(), 1, domain.PaymentKindDeposit, domain.PaymentMethodCash, receptionist)

	if !errors.Is(err, ErrDayClosed) {
		t.Fatalf("got %v, want ErrDayClosed", err)
	}
	if len(bookingRepo.callLog) != 0 || len(paymentRepo.callLog) != 0 || bookingRepo.committed() {
		t.Errorf("a blocked collect wrote: booking %v, payments %v", bookingRepo.callLog, paymentRepo.callLog)
	}
}

func TestMarkPaidManually_ClosedDay_AdminWithoutReason(t *testing.T) {
	store := newFakeCashCloseRepo()
	store.closeDay("2026-12-14", domain.CloseAmounts{})
	bookingRepo, paymentRepo := payableBookingRepo(), &mockPaymentRepo{}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, store)

	err := svc.MarkPaidManually(context.Background(), 1, domain.PaymentKindDeposit, domain.PaymentMethodCash, adminNoWhy)

	if !errors.Is(err, ErrCorrectionReasonRequired) {
		t.Fatalf("got %v, want ErrCorrectionReasonRequired", err)
	}
	if len(bookingRepo.callLog) != 0 || len(paymentRepo.callLog) != 0 {
		t.Errorf("a rejected collect wrote: booking %v, payments %v", bookingRepo.callLog, paymentRepo.callLog)
	}
}

func TestMarkPaidManually_ClosedDay_AdminWithReason_CorrectsTheClose(t *testing.T) {
	// The fake ledger already holds the new collect: 150 in cash.
	store := newFakeCashCloseRepo(domain.MethodTotal{Method: domain.PaymentMethodCash, Total: 150, Count: 1})
	close := store.closeDay("2026-12-14", domain.CloseAmounts{CountedCash: 150})
	bookingRepo, paymentRepo := payableBookingRepo(), &mockPaymentRepo{}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, store)

	if err := svc.MarkPaidManually(context.Background(), 9, domain.PaymentKindDeposit, domain.PaymentMethodCash, adminWithWhy); err != nil {
		t.Fatalf("MarkPaidManually: %v", err)
	}

	if !bookingRepo.committed() || len(paymentRepo.callLog) != 1 {
		t.Fatalf("collect not written: committed %v, payments %v", bookingRepo.committed(), paymentRepo.callLog)
	}
	if close.ExpectedCash != 150 || close.CountedCash != 150 {
		t.Errorf("close not refreshed: %+v", close)
	}
	if len(store.corrections) != 1 {
		t.Fatalf("corrections: %+v", store.corrections)
	}
	c := store.corrections[0]
	if c.Kind != domain.CorrectionKindCollect || c.BookingID == nil || *c.BookingID != 9 ||
		c.Detail != "Cobro de seña de la reserva #9: $ 150 en efectivo" || c.Reason != "se olvidó de cobrarlo" ||
		c.CorrectedBy != 1 || c.Before.ExpectedCash != 0 || c.After.ExpectedCash != 150 {
		t.Errorf("unexpected correction: %+v", c)
	}
}

func TestMarkUnpaidManually_ClosedPaidDay_Receptionist_Blocked(t *testing.T) {
	store := newFakeCashCloseRepo()
	store.closeDay("2026-12-10", domain.CloseAmounts{ExpectedCash: 150})
	bookingRepo := paidBookingRepo()
	paymentRepo := &mockPaymentRepo{paidDays: []string{"2026-12-10"}}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, store)

	err := svc.MarkUnpaidManually(context.Background(), 1, domain.PaymentKindDeposit, receptionist)

	if !errors.Is(err, ErrVoidRequiresAdmin) {
		t.Fatalf("got %v, want ErrVoidRequiresAdmin", err)
	}
	if len(bookingRepo.callLog) != 0 || len(paymentRepo.callLog) != 0 || bookingRepo.committed() {
		t.Errorf("a blocked undo wrote: booking %v, payments %v", bookingRepo.callLog, paymentRepo.callLog)
	}
}

func TestMarkUnpaidManually_OpenPaidDay_Admin_NoCorrection(t *testing.T) {
	store := newFakeCashCloseRepo()
	store.closeDay("2026-12-10", domain.CloseAmounts{})
	bookingRepo := paidBookingRepo()
	paymentRepo := &mockPaymentRepo{paidDays: []string{"2026-12-11"}}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, store)

	if err := svc.MarkUnpaidManually(context.Background(), 1, domain.PaymentKindDeposit, voidingAdmin); err != nil {
		t.Fatalf("MarkUnpaidManually: %v", err)
	}
	if !bookingRepo.committed() || len(store.corrections) != 0 {
		t.Errorf("committed %v, corrections %v", bookingRepo.committed(), store.corrections)
	}
}

func TestMarkUnpaidManually_ClosedPaidDay_AdminWithReason_CorrectsThatClose(t *testing.T) {
	// The fake ledger no longer counts the undone collect.
	store := newFakeCashCloseRepo()
	close := store.closeDay("2026-12-10", domain.CloseAmounts{ExpectedCash: 150, CountedCash: 150})
	bookingRepo := paidBookingRepo()
	paymentRepo := &mockPaymentRepo{paidDays: []string{"2026-12-10"}}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, store)

	if err := svc.MarkUnpaidManually(context.Background(), 9, domain.PaymentKindDeposit, adminWithWhy); err != nil {
		t.Fatalf("MarkUnpaidManually: %v", err)
	}

	if !bookingRepo.committed() {
		t.Fatal("undo not committed")
	}
	if close.ExpectedCash != 0 || close.CountedCash != 150 {
		t.Errorf("close not refreshed: %+v", close)
	}
	if len(store.corrections) != 1 {
		t.Fatalf("corrections: %+v", store.corrections)
	}
	c := store.corrections[0]
	if c.Kind != domain.CorrectionKindUndo || c.CloseID != close.ID ||
		c.Detail != "Anulación del cobro de seña de la reserva #9 ($ 150)" ||
		c.Before.ExpectedCash != 150 || c.After.ExpectedCash != 0 {
		t.Errorf("unexpected correction: %+v", c)
	}
}
