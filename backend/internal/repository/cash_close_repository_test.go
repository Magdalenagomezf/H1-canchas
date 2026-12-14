package repository_test

import (
	"context"
	"testing"
	"time"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/repository"
	"H1-canchas/pkg/database"
)

// insertLedgerRow writes a payments row with an explicit paid_at, so tests
// control which day it falls on.
func insertLedgerRow(t *testing.T, bookingID int64, method, status string, amount float64, paidAt *time.Time) {
	t.Helper()
	_, err := testDB.ExecContext(context.Background(), `
		INSERT INTO payments (booking_id, kind, provider, status, amount, method, paid_at)
		VALUES ($1, 'deposit', 'manual', $2, $3, $4, $5)`,
		bookingID, status, amount, method, paidAt,
	)
	if err != nil {
		t.Fatalf("insertLedgerRow: %v", err)
	}
}

func at(t *testing.T, rfc3339 string) *time.Time {
	t.Helper()
	v, err := time.Parse(time.RFC3339, rfc3339)
	if err != nil {
		t.Fatalf("parse %q: %v", rfc3339, err)
	}
	return &v
}

func TestCashCloseRepo_TotalsByMethod_CountsOnlyCollectedMoneyOfTheArgentinaDay(t *testing.T) {
	truncateAll(t)
	repo := repository.NewCashCloseRepository(testDB)
	b := seedBookingForPayment(t)

	// Inside 2026-12-10 in Argentina (UTC-3): from 03:00Z on the 10th to 03:00Z on the 11th.
	insertLedgerRow(t, b, domain.PaymentMethodCash, "approved", 1000, at(t, "2026-12-10T03:00:00Z"))
	insertLedgerRow(t, b, domain.PaymentMethodCash, "approved", 500.5, at(t, "2026-12-11T02:59:59Z"))
	insertLedgerRow(t, b, domain.PaymentMethodPosnet, "approved", 300, at(t, "2026-12-10T15:00:00Z"))

	// Outside: other days, undone collects, not collected, rows without paid_at.
	insertLedgerRow(t, b, domain.PaymentMethodCash, "approved", 7, at(t, "2026-12-10T02:59:59Z"))
	insertLedgerRow(t, b, domain.PaymentMethodCash, "approved", 7, at(t, "2026-12-11T03:00:00Z"))
	insertLedgerRow(t, b, domain.PaymentMethodCash, "cancelled", 7, at(t, "2026-12-10T15:00:00Z"))
	insertLedgerRow(t, b, domain.PaymentMethodTransfer, "pending", 7, at(t, "2026-12-10T15:00:00Z"))
	insertLedgerRow(t, b, domain.PaymentMethodTransfer, "approved", 7, nil)

	got, err := repo.TotalsByMethod(context.Background(), "2026-12-10")
	if err != nil {
		t.Fatalf("TotalsByMethod: %v", err)
	}

	want := []domain.MethodTotal{
		{Method: domain.PaymentMethodCash, Total: 1500.5, Count: 2},
		{Method: domain.PaymentMethodTransfer},
		{Method: domain.PaymentMethodPosnet, Total: 300, Count: 1},
		{Method: domain.PaymentMethodMercadoPago},
	}
	if len(got) != len(want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("row %d: got %+v, want %+v", i, got[i], want[i])
		}
	}
}

func TestCashCloseRepo_GetByDate_NotClosed(t *testing.T) {
	truncateAll(t)
	repo := repository.NewCashCloseRepository(testDB)

	got, err := repo.GetByDate(context.Background(), "2026-12-10")
	if err != nil {
		t.Fatalf("GetByDate: %v", err)
	}
	if got != nil {
		t.Errorf("expected nil, got %+v", got)
	}
}

func TestCashCloseRepo_Create_StoresTheCloseOncePerDay(t *testing.T) {
	truncateAll(t)
	repo := repository.NewCashCloseRepository(testDB)
	staff := seedUser(t)
	notes := "faltó cambio"

	first := &domain.CashClose{
		CloseDate:           time.Date(2026, 12, 10, 0, 0, 0, 0, time.UTC),
		ExpectedCash:        1500.5,
		ExpectedTransfer:    0,
		ExpectedPosnet:      300,
		ExpectedMercadoPago: 150,
		CountedCash:         1400,
		Notes:               &notes,
		ClosedBy:            staff,
	}
	created, err := createClose(t, repo, first)
	if err != nil || !created {
		t.Fatalf("first Create: created=%v err=%v", created, err)
	}

	second := *first
	second.CountedCash = 9999
	created, err = createClose(t, repo, &second)
	if err != nil {
		t.Fatalf("second Create: %v", err)
	}
	if created {
		t.Fatal("second close of the same day was stored")
	}

	got, err := repo.GetByDate(context.Background(), "2026-12-10")
	if err != nil || got == nil {
		t.Fatalf("GetByDate: got=%v err=%v", got, err)
	}
	if got.CountedCash != 1400 || got.ExpectedCash != 1500.5 || got.ExpectedPosnet != 300 ||
		got.ExpectedMercadoPago != 150 || got.ClosedBy != staff || got.ClosedByName != "Test User" ||
		got.Notes == nil || *got.Notes != notes || got.CloseDate.Format("2006-01-02") != "2026-12-10" {
		t.Errorf("unexpected close: %+v", got)
	}
}

// createClose stores c in its own transaction and reports whether it was new.
func createClose(t *testing.T, repo interface {
	BeginTx(ctx context.Context) (database.Tx, error)
	Create(ctx context.Context, tx database.Tx, c *domain.CashClose) (bool, error)
}, c *domain.CashClose) (bool, error) {
	t.Helper()
	tx, err := repo.BeginTx(context.Background())
	if err != nil {
		t.Fatalf("BeginTx: %v", err)
	}
	defer tx.Rollback()
	created, err := repo.Create(context.Background(), tx, c)
	if err != nil {
		return false, err
	}
	return created, tx.Commit()
}

// insertVoidedRow writes a voided manual collect paid at paidAt.
func insertVoidedRow(t *testing.T, bookingID, by int64, amount float64, paidAt, voidedAt *time.Time, reason string) {
	t.Helper()
	_, err := testDB.ExecContext(context.Background(), `
		INSERT INTO payments (booking_id, kind, provider, status, amount, method, paid_at, cancelled_by, cancelled_at, cancel_reason)
		VALUES ($1, 'deposit', 'manual', 'cancelled', $2, 'efectivo', $3, $4, $5, $6)`,
		bookingID, amount, paidAt, by, voidedAt, reason,
	)
	if err != nil {
		t.Fatalf("insertVoidedRow: %v", err)
	}
}

func TestCashCloseRepo_ListVoids_VoidedCollectsPaidThatDay(t *testing.T) {
	truncateAll(t)
	repo := repository.NewCashCloseRepository(testDB)
	b := seedBookingForPayment(t)
	admin := seedUser(t)

	// Paid on 2026-12-10 (Argentina) and voided later, oldest void first.
	insertVoidedRow(t, b, admin, 900, at(t, "2026-12-10T20:00:00Z"), at(t, "2026-12-12T10:00:00Z"), "otra reserva")
	insertVoidedRow(t, b, admin, 400, at(t, "2026-12-10T15:00:00Z"), at(t, "2026-12-10T16:00:00Z"), "medio equivocado")
	// Out: paid another day, still approved, or cancelled with no void data (before migration 015).
	insertVoidedRow(t, b, admin, 7, at(t, "2026-12-11T03:00:00Z"), at(t, "2026-12-11T04:00:00Z"), "otro día")
	insertLedgerRow(t, b, domain.PaymentMethodCash, "approved", 7, at(t, "2026-12-10T15:00:00Z"))
	insertLedgerRow(t, b, domain.PaymentMethodCash, "cancelled", 7, at(t, "2026-12-10T15:00:00Z"))

	got, err := repo.ListVoids(context.Background(), "2026-12-10")
	if err != nil {
		t.Fatalf("ListVoids: %v", err)
	}

	if len(got) != 2 {
		t.Fatalf("got %d voids, want 2: %+v", len(got), got)
	}
	first, second := got[0], got[1]
	if first.Amount != 400 || first.Reason != "medio equivocado" || second.Amount != 900 || second.Reason != "otra reserva" {
		t.Errorf("unexpected order or content: %+v", got)
	}
	if first.BookingID != b || first.Kind != domain.PaymentKindDeposit || first.Method != domain.PaymentMethodCash ||
		first.VoidedBy != admin || first.VoidedByName == "" || first.CustomerName == "" ||
		!first.VoidedAt.Equal(*at(t, "2026-12-10T16:00:00Z")) {
		t.Errorf("unexpected void: %+v", first)
	}
}
