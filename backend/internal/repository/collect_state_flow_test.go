package repository_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/repository"
	"H1-canchas/internal/service"
)

// End to end against Postgres: staff only collects a confirmed booking that
// somebody has to pay for (ROADMAP E6).

func setBookingStatus(t *testing.T, id int64, status string) {
	t.Helper()
	if _, err := testDB.Exec(`UPDATE bookings SET status = $1 WHERE id = $2`, status, id); err != nil {
		t.Fatalf("setBookingStatus: %v", err)
	}
}

// tagWithBatch attaches the booking to a new batch of the given type.
func tagWithBatch(t *testing.T, bookingID, staffID int64, batchType string) {
	t.Helper()
	ctx := context.Background()
	booking, err := repository.NewBookingRepository(testDB).GetByID(ctx, bookingID)
	if err != nil || booking == nil {
		t.Fatalf("tagWithBatch: booking %v, err %v", booking, err)
	}
	batch := &domain.BookingBatch{
		Type: batchType, SpaceID: &booking.SpaceID, SlotID: &booking.SlotID,
		StartDate: booking.BookingDate, EndDate: booking.BookingDate,
		Reason: "test", CreatedBy: staffID, Status: domain.BatchStatusActive,
	}
	if batchType == domain.BatchTypeRecurringTeacher {
		weekday := int(booking.BookingDate.Weekday())
		batch.Weekday = &weekday
	}
	batchID, err := repository.NewBookingBatchRepository(testDB).Create(ctx, batch)
	if err != nil {
		t.Fatalf("tagWithBatch: %v", err)
	}
	if _, err := testDB.Exec(`UPDATE bookings SET batch_id = $1 WHERE id = $2`, batchID, bookingID); err != nil {
		t.Fatalf("tagWithBatch: %v", err)
	}
}

func assertNothingCollected(t *testing.T, bookingID int64) {
	t.Helper()
	booking, err := repository.NewBookingRepository(testDB).GetByID(context.Background(), bookingID)
	if err != nil {
		t.Fatalf("GetByID: %v", err)
	}
	if booking.DepositStatus != domain.PaymentStatusUnpaid || booking.BalanceStatus != domain.PaymentStatusUnpaid {
		t.Errorf("got deposit %q, balance %q, want both unpaid", booking.DepositStatus, booking.BalanceStatus)
	}
	if n := countPayments(t); n != 0 {
		t.Errorf("got %d ledger rows, want 0", n)
	}
}

func TestCollect_RejectsBookingsThatCannotBeCharged(t *testing.T) {
	cases := []struct {
		name        string
		status      string
		maintenance bool
		want        error
	}{
		{"cancelled", domain.BookingStatusCancelled, false, service.ErrCollectCancelled},
		{"expired", domain.BookingStatusExpired, false, service.ErrCollectExpired},
		{"pending", domain.BookingStatusPending, false, service.ErrCollectNotConfirmed},
		{"maintenance", domain.BookingStatusConfirmed, true, service.ErrCollectMaintenance},
	}
	// One database reset for all the cases: each one has its own booking, and none may add a ledger row.
	f := newCloseFlow(t)
	for _, tc := range cases {
		for _, kind := range []string{domain.PaymentKindDeposit, domain.PaymentKindBalance} {
			t.Run(tc.name+"/"+kind, func(t *testing.T) {
				id := seedPayableBooking(t)
				setBookingStatus(t, id, tc.status)
				if tc.maintenance {
					tagWithBatch(t, id, f.staff, domain.BatchTypeMaintenance)
				}

				err := f.payments.MarkPaidManually(context.Background(), id, kind, domain.PaymentMethodCash, f.receptionist())

				if !errors.Is(err, tc.want) {
					t.Errorf("got %v, want %v", err, tc.want)
				}
				assertNothingCollected(t, id)
			})
		}
	}
}

func TestCollect_RecurringBookingIsStillCharged(t *testing.T) {
	f := newCloseFlow(t)
	id := seedPayableBooking(t)
	tagWithBatch(t, id, f.staff, domain.BatchTypeRecurringTeacher)

	if err := f.payments.MarkPaidManually(context.Background(), id, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.receptionist()); err != nil {
		t.Fatalf("MarkPaidManually: %v", err)
	}
	if n := countPayments(t); n != 1 {
		t.Errorf("got %d ledger rows, want 1", n)
	}
}

// The booking is being cancelled while the receptionist collects it: the
// collect waits for the cancellation and then sees it.
func TestCollect_CancelledMeanwhile(t *testing.T) {
	f := newCloseFlow(t)
	id := seedPayableBooking(t)

	cancelling, err := testDB.Beginx()
	if err != nil {
		t.Fatalf("Beginx: %v", err)
	}
	defer cancelling.Rollback()
	if _, err := cancelling.Exec(`UPDATE bookings SET status = 'cancelled' WHERE id = $1`, id); err != nil {
		t.Fatalf("cancelling: %v", err)
	}

	collected := make(chan error, 1)
	go func() {
		collected <- f.payments.MarkPaidManually(context.Background(), id, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.receptionist())
	}()
	time.Sleep(200 * time.Millisecond) // let the collect reach the locked row
	if err := cancelling.Commit(); err != nil {
		t.Fatalf("Commit: %v", err)
	}

	if err := <-collected; !errors.Is(err, service.ErrCollectCancelled) {
		t.Errorf("got %v, want ErrCollectCancelled", err)
	}
	assertNothingCollected(t, id)
}

// Fixing a mistaken collect must stay possible after the booking is cancelled.
func TestVoid_CancelledBookingCanStillBeVoided(t *testing.T) {
	f := newCloseFlow(t)
	ctx := context.Background()
	id := seedPayableBooking(t)
	if err := f.payments.MarkPaidManually(ctx, id, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.receptionist()); err != nil {
		t.Fatalf("MarkPaidManually: %v", err)
	}
	setBookingStatus(t, id, domain.BookingStatusCancelled)

	if err := f.payments.MarkUnpaidManually(ctx, id, domain.PaymentKindDeposit, f.adminSaying("se cobró por error")); err != nil {
		t.Fatalf("MarkUnpaidManually: %v", err)
	}
	booking, err := repository.NewBookingRepository(testDB).GetByID(ctx, id)
	if err != nil {
		t.Fatalf("GetByID: %v", err)
	}
	if booking.DepositStatus != domain.PaymentStatusUnpaid {
		t.Errorf("got deposit %q, want unpaid", booking.DepositStatus)
	}
}
