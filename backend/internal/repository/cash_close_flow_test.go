package repository_test

import (
	"context"
	"errors"
	"sync"
	"testing"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/repository"
	"H1-canchas/internal/service"
)

// End to end against Postgres: the real services and repositories, wired
// as in cmd/main.go, on a closed day (ROADMAP E7, D5).

type closeFlow struct {
	payments *service.PaymentService
	closes   *service.CashCloseService
	today    string
	staff    int64
	admin    int64
}

func newCloseFlow(t *testing.T) closeFlow {
	t.Helper()
	truncateAll(t)
	cashCloseRepo := repository.NewCashCloseRepository(testDB)
	payments := service.NewPaymentService(
		repository.NewPaymentRepository(testDB), repository.NewBookingRepository(testDB),
		nil, "", "", "", nil, cashCloseRepo,
	)

	var today string
	if err := testDB.Get(&today,
		`SELECT to_char((now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'YYYY-MM-DD')`); err != nil {
		t.Fatalf("today: %v", err)
	}
	return closeFlow{
		payments: payments,
		closes:   service.NewCashCloseService(cashCloseRepo),
		today:    today,
		staff:    seedUser(t),
		admin:    seedUser(t),
	}
}

// seedPayableBooking creates a confirmed booking with a 150 deposit and an 850 balance, both unpaid.
func seedPayableBooking(t *testing.T) int64 {
	t.Helper()
	id := seedBookingForPayment(t)
	if _, err := testDB.Exec(`UPDATE bookings SET status = 'confirmed', deposit_amount = 150, balance_amount = 850 WHERE id = $1`, id); err != nil {
		t.Fatalf("seedPayableBooking: %v", err)
	}
	return id
}

func (f closeFlow) receptionist() service.StaffActor {
	return service.StaffActor{UserID: f.staff, Role: domain.RoleReceptionist}
}

func (f closeFlow) adminSaying(reason string) service.StaffActor {
	return service.StaffActor{UserID: f.admin, Role: domain.RoleAdmin, Reason: reason}
}

func countPayments(t *testing.T) int {
	t.Helper()
	var n int
	if err := testDB.Get(&n, `SELECT count(*) FROM payments`); err != nil {
		t.Fatalf("countPayments: %v", err)
	}
	return n
}

func TestCloseFlow_ReceptionistIsBlockedOnAClosedDay(t *testing.T) {
	f := newCloseFlow(t)
	ctx := context.Background()
	paidBefore := seedPayableBooking(t)
	if err := f.payments.MarkPaidManually(ctx, paidBefore, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.receptionist()); err != nil {
		t.Fatalf("collect before the close: %v", err)
	}
	if _, err := f.closes.Close(ctx, f.today, 150, nil, f.staff); err != nil {
		t.Fatalf("Close: %v", err)
	}

	unpaid := seedPayableBooking(t)
	err := f.payments.MarkPaidManually(ctx, unpaid, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.receptionist())
	if !errors.Is(err, service.ErrDayClosed) {
		t.Fatalf("collect after the close: got %v, want ErrDayClosed", err)
	}
	err = f.payments.MarkUnpaidManually(ctx, paidBefore, domain.PaymentKindDeposit, f.receptionist())
	if !errors.Is(err, service.ErrVoidRequiresAdmin) {
		t.Fatalf("void after the close: got %v, want ErrVoidRequiresAdmin", err)
	}

	if n := countPayments(t); n != 1 {
		t.Errorf("payments rows: got %d, want 1 (nothing written by the blocked calls)", n)
	}
	var depositStatus string
	_ = testDB.Get(&depositStatus, `SELECT deposit_status FROM bookings WHERE id = $1`, paidBefore)
	if depositStatus != domain.PaymentStatusPaid {
		t.Errorf("the blocked undo changed the booking: deposit_status %q", depositStatus)
	}
}

func TestCloseFlow_AdminCorrectsAClosedDayAndTheCloseShowsIt(t *testing.T) {
	f := newCloseFlow(t)
	ctx := context.Background()
	if _, err := f.closes.Close(ctx, f.today, 0, nil, f.staff); err != nil {
		t.Fatalf("Close: %v", err)
	}
	booking := seedPayableBooking(t)

	err := f.payments.MarkPaidManually(ctx, booking, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.adminSaying("  "))
	if !errors.Is(err, service.ErrCorrectionReasonRequired) {
		t.Fatalf("admin without reason: got %v", err)
	}
	if err := f.payments.MarkPaidManually(ctx, booking, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.adminSaying("pagó tarde")); err != nil {
		t.Fatalf("admin collect: %v", err)
	}
	if err := f.payments.MarkUnpaidManually(ctx, booking, domain.PaymentKindDeposit, f.adminSaying("era otra reserva")); err != nil {
		t.Fatalf("admin undo: %v", err)
	}
	if _, err := f.closes.Recount(ctx, f.today, 20, "recontamos", f.admin); err != nil {
		t.Fatalf("Recount: %v", err)
	}

	day, err := f.closes.GetDay(ctx, f.today)
	if err != nil {
		t.Fatalf("GetDay: %v", err)
	}
	if day.Close.ExpectedCash != 0 || day.Close.CountedCash != 20 {
		t.Errorf("close: %+v", day.Close)
	}
	if len(day.Corrections) != 3 {
		t.Fatalf("corrections: %+v", day.Corrections)
	}
	want := []struct {
		kind, reason      string
		before, afterCash float64
	}{
		{domain.CorrectionKindCollect, "pagó tarde", 0, 150},
		{domain.CorrectionKindUndo, "era otra reserva", 150, 0},
		{domain.CorrectionKindRecount, "recontamos", 0, 0},
	}
	for i, w := range want {
		c := day.Corrections[i]
		if c.Kind != w.kind || c.Reason != w.reason || c.Before.ExpectedCash != w.before ||
			c.After.ExpectedCash != w.afterCash || c.CorrectedBy != f.admin || c.CorrectedByName != "Test User" {
			t.Errorf("correction %d: got %+v, want %+v", i, c, w)
		}
	}
	if c := day.Corrections[2]; c.Before.CountedCash != 0 || c.After.CountedCash != 20 || c.BookingID != nil {
		t.Errorf("recount: %+v", c)
	}
}

func TestCloseFlow_AnOpenPastDayDoesNotBlockToday(t *testing.T) {
	f := newCloseFlow(t)
	ctx := context.Background()
	if _, err := f.closes.Close(ctx, "2000-01-03", 0, nil, f.staff); err != nil {
		t.Fatalf("Close of a past day: %v", err)
	}

	booking := seedPayableBooking(t)
	if err := f.payments.MarkPaidManually(ctx, booking, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.receptionist()); err != nil {
		t.Fatalf("collect today: %v", err)
	}
	if err := f.payments.MarkUnpaidManually(ctx, booking, domain.PaymentKindDeposit, f.adminSaying("cobrado por error")); err != nil {
		t.Fatalf("void today: %v", err)
	}
}

// A close racing with collects of the same day: every collect either lands
// in the close's snapshot or is blocked, never in between.
func TestCloseFlow_CloseAndCollectsNeverInterleave(t *testing.T) {
	f := newCloseFlow(t)
	ctx := context.Background()

	const collects = 8
	bookings := make([]int64, collects)
	for i := range bookings {
		bookings[i] = seedPayableBooking(t)
	}

	var wg sync.WaitGroup
	errs := make([]error, collects)
	start := make(chan struct{})
	for i, id := range bookings {
		wg.Add(1)
		go func(i int, id int64) {
			defer wg.Done()
			<-start
			errs[i] = f.payments.MarkPaidManually(ctx, id, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.receptionist())
		}(i, id)
	}
	var closeErr error
	wg.Add(1)
	go func() {
		defer wg.Done()
		<-start
		_, closeErr = f.closes.Close(ctx, f.today, 0, nil, f.staff)
	}()
	close(start)
	wg.Wait()

	if closeErr != nil {
		t.Fatalf("Close: %v", closeErr)
	}
	landed := 0
	for i, err := range errs {
		switch {
		case err == nil:
			landed++
		case errors.Is(err, service.ErrDayClosed):
		default:
			t.Fatalf("collect %d: unexpected error %v", i, err)
		}
	}

	day, err := f.closes.GetDay(ctx, f.today)
	if err != nil {
		t.Fatalf("GetDay: %v", err)
	}
	if want := float64(landed) * 150; day.Close.ExpectedCash != want || day.Totals[0].Total != want {
		t.Errorf("%d collects landed: close expects %v, ledger has %v, want both %v",
			landed, day.Close.ExpectedCash, day.Totals[0].Total, want)
	}
}

// An admin collect on a closed day racing with an admin void of the same
// part: the void either finds nothing to void, or it voids the collect and
// corrects the close. It never erases the collect without a correction.
func TestCloseFlow_UndoCannotSlipPastAConcurrentCollect(t *testing.T) {
	f := newCloseFlow(t)
	ctx := context.Background()
	if _, err := f.closes.Close(ctx, f.today, 0, nil, f.staff); err != nil {
		t.Fatalf("Close: %v", err)
	}

	const rounds = 40
	for i := 0; i < rounds; i++ {
		booking := seedPayableBooking(t)
		var collectErr, undoErr error
		var wg sync.WaitGroup
		start := make(chan struct{})
		wg.Add(2)
		go func() {
			defer wg.Done()
			<-start
			collectErr = f.payments.MarkPaidManually(ctx, booking, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.adminSaying("pagó tarde"))
		}()
		go func() {
			defer wg.Done()
			<-start
			undoErr = f.payments.MarkUnpaidManually(ctx, booking, domain.PaymentKindDeposit, f.adminSaying("era otra reserva"))
		}()
		close(start)
		wg.Wait()

		if collectErr != nil {
			t.Fatalf("round %d: collect: %v", i, collectErr)
		}
		if undoErr != nil && !errors.Is(undoErr, service.ErrNotVoidable) {
			t.Fatalf("round %d: void: unexpected error %v", i, undoErr)
		}
		var status string
		if err := testDB.Get(&status, `SELECT deposit_status FROM bookings WHERE id = $1`, booking); err != nil {
			t.Fatalf("round %d: %v", i, err)
		}
		var voidCorrections int
		if err := testDB.Get(&voidCorrections, `SELECT count(*) FROM cash_close_corrections WHERE kind = 'undo' AND booking_id = $1`, booking); err != nil {
			t.Fatalf("round %d: %v", i, err)
		}
		switch {
		case undoErr != nil && status != domain.PaymentStatusPaid:
			t.Fatalf("round %d: the void failed but the collect is gone", i)
		case undoErr == nil && (status != domain.PaymentStatusUnpaid || voidCorrections != 1):
			t.Fatalf("round %d: the void went through with status %q and %d corrections, want unpaid and 1", i, status, voidCorrections)
		}
	}
}

// A void on an open day is listed in that day's cash, with who and why, and
// stops counting in its totals.
func TestCloseFlow_AdminVoidIsListedInTheDay(t *testing.T) {
	f := newCloseFlow(t)
	ctx := context.Background()

	booking := seedPayableBooking(t)
	if err := f.payments.MarkPaidManually(ctx, booking, domain.PaymentKindDeposit, domain.PaymentMethodCash, f.receptionist()); err != nil {
		t.Fatalf("collect: %v", err)
	}
	if err := f.payments.MarkUnpaidManually(ctx, booking, domain.PaymentKindDeposit, f.adminSaying(" era otra reserva ")); err != nil {
		t.Fatalf("void: %v", err)
	}

	day, err := f.closes.GetDay(ctx, f.today)
	if err != nil {
		t.Fatalf("GetDay: %v", err)
	}
	if len(day.Voids) != 1 {
		t.Fatalf("voids: %+v", day.Voids)
	}
	v := day.Voids[0]
	if v.BookingID != booking || v.Method != domain.PaymentMethodCash || v.Reason != "era otra reserva" || v.VoidedByName == "" {
		t.Errorf("unexpected void: %+v", v)
	}
	if day.Totals[0].Count != 0 {
		t.Errorf("the voided collect still counts: %+v", day.Totals[0])
	}
}
