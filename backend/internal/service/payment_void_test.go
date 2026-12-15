package service

import (
	"context"
	"errors"
	"strings"
	"testing"

	"H1-canchas/internal/domain"
	"H1-canchas/pkg/database"
)

// Voiding a manual collect (ROADMAP E7): only the admin, always with a
// reason, and only a part that was paid by a manual collect.

var voidingAdmin = StaffActor{UserID: 1, Role: domain.RoleAdmin, Reason: " cobrado en la reserva equivocada "}

// paidBooking is payableBooking with its deposit collected in cash.
func paidBooking() *domain.Booking {
	b := payableBooking()
	method := domain.PaymentMethodCash
	b.DepositStatus, b.DepositMethod = domain.PaymentStatusPaid, &method
	return b
}

func paidBookingRepo() *mockBookingRepoForPayment {
	return &mockBookingRepoForPayment{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Booking, error) { return paidBooking(), nil },
	}
}

// voidRejected checks that a rejected void wrote nothing.
func voidRejected(t *testing.T, err, want error, bookingRepo *mockBookingRepoForPayment, paymentRepo *mockPaymentRepo) {
	t.Helper()
	if !errors.Is(err, want) {
		t.Fatalf("got %v, want %v", err, want)
	}
	if len(bookingRepo.callLog) != 0 || len(paymentRepo.callLog) != 0 || bookingRepo.committed() {
		t.Errorf("a rejected void wrote: booking %v, payments %v", bookingRepo.callLog, paymentRepo.callLog)
	}
}

func TestVoid_Receptionist_NeedsAdmin(t *testing.T) {
	bookingRepo, paymentRepo := paidBookingRepo(), &mockPaymentRepo{}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, newFakeCashCloseRepo())

	err := svc.MarkUnpaidManually(context.Background(), 1, domain.PaymentKindDeposit,
		StaffActor{UserID: 5, Role: domain.RoleReceptionist, Reason: "me equivoqué"})

	voidRejected(t, err, ErrVoidRequiresAdmin, bookingRepo, paymentRepo)
}

func TestVoid_AdminWithoutReason(t *testing.T) {
	bookingRepo, paymentRepo := paidBookingRepo(), &mockPaymentRepo{}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, newFakeCashCloseRepo())

	err := svc.MarkUnpaidManually(context.Background(), 1, domain.PaymentKindDeposit, adminNoWhy)

	voidRejected(t, err, ErrVoidReasonRequired, bookingRepo, paymentRepo)
}

func TestVoid_ReasonTooLong(t *testing.T) {
	bookingRepo, paymentRepo := paidBookingRepo(), &mockPaymentRepo{}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, newFakeCashCloseRepo())

	err := svc.MarkUnpaidManually(context.Background(), 1, domain.PaymentKindDeposit,
		StaffActor{UserID: 1, Role: domain.RoleAdmin, Reason: strings.Repeat("a", 501)})

	voidRejected(t, err, ErrCorrectionReasonTooLong, bookingRepo, paymentRepo)
}

func TestVoid_UnpaidPart_NotVoidable(t *testing.T) {
	bookingRepo, paymentRepo := payableBookingRepo(), &mockPaymentRepo{}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, newFakeCashCloseRepo())

	err := svc.MarkUnpaidManually(context.Background(), 1, domain.PaymentKindDeposit, voidingAdmin)

	voidRejected(t, err, ErrNotVoidable, bookingRepo, paymentRepo)
}

func TestVoid_MercadoPagoPart_NotVoidable(t *testing.T) {
	booking := payableBooking()
	method := domain.PaymentMethodMercadoPago
	booking.DepositStatus, booking.DepositMethod = domain.PaymentStatusPaid, &method
	bookingRepo := &mockBookingRepoForPayment{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
	}
	paymentRepo := &mockPaymentRepo{}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, newFakeCashCloseRepo())

	err := svc.MarkUnpaidManually(context.Background(), 1, domain.PaymentKindDeposit, voidingAdmin)

	voidRejected(t, err, ErrNotVoidable, bookingRepo, paymentRepo)
}

func TestVoid_Admin_OpenDay_RecordsWhoAndWhy(t *testing.T) {
	store := newFakeCashCloseRepo()
	bookingRepo := paidBookingRepo()
	var gotBy int64
	var gotReason string
	paymentRepo := &mockPaymentRepo{
		paidDays: []string{"2026-12-14"},
		cancelManualFn: func(_ context.Context, _ database.Tx, _ int64, _ string, by int64, reason string) (int64, error) {
			gotBy, gotReason = by, reason
			return 1, nil
		},
	}
	svc := newGuardedPaymentSvc(paymentRepo, bookingRepo, store)

	if err := svc.MarkUnpaidManually(context.Background(), 1, domain.PaymentKindDeposit, voidingAdmin); err != nil {
		t.Fatalf("MarkUnpaidManually: %v", err)
	}
	if gotBy != 1 || gotReason != "cobrado en la reserva equivocada" {
		t.Errorf("void recorded by %d with reason %q", gotBy, gotReason)
	}
	if !bookingRepo.committed() || len(store.corrections) != 0 {
		t.Errorf("committed %v, corrections %v", bookingRepo.committed(), store.corrections)
	}
}
