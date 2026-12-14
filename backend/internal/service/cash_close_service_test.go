package service

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"H1-canchas/internal/domain"
	"H1-canchas/pkg/database"
)

// fakeCashCloseRepo keeps closes and corrections in memory. It is also the
// ClosedDayStore of the payment service tests.
type fakeCashCloseRepo struct {
	today       string
	totals      []domain.MethodTotal
	closes      map[string]*domain.CashClose
	created     *domain.CashClose
	corrections []domain.CashCloseCorrection
	locked      []string
	voids       map[string][]domain.CashVoid // by the day the collect was paid on
}

func newFakeCashCloseRepo(totals ...domain.MethodTotal) *fakeCashCloseRepo {
	return &fakeCashCloseRepo{today: "2026-12-14", totals: totals, closes: map[string]*domain.CashClose{}}
}

// closeDay stores a close of day, as if a receptionist had closed it.
func (f *fakeCashCloseRepo) closeDay(day string, a domain.CloseAmounts) *domain.CashClose {
	date, _ := time.Parse("2006-01-02", day)
	c := &domain.CashClose{ID: int64(len(f.closes) + 1), CloseDate: date, ClosedBy: 7}
	setAmounts(c, a)
	f.closes[day] = c
	return c
}

func (f *fakeCashCloseRepo) BeginTx(context.Context) (database.Tx, error) { return &recordingTx{}, nil }

func (f *fakeCashCloseRepo) LockDay(_ context.Context, _ database.Tx, day string) error {
	f.locked = append(f.locked, day)
	return nil
}

func (f *fakeCashCloseRepo) ArgToday(context.Context, database.Tx) (string, error) {
	return f.today, nil
}

func (f *fakeCashCloseRepo) TotalsByMethod(context.Context, string) ([]domain.MethodTotal, error) {
	return f.totals, nil
}

func (f *fakeCashCloseRepo) TotalsByMethodTx(context.Context, database.Tx, string) ([]domain.MethodTotal, error) {
	return f.totals, nil
}

func (f *fakeCashCloseRepo) GetByDate(_ context.Context, day string) (*domain.CashClose, error) {
	return f.closes[day], nil
}

func (f *fakeCashCloseRepo) GetByDateTx(_ context.Context, _ database.Tx, day string) (*domain.CashClose, error) {
	if c := f.closes[day]; c != nil {
		copy := *c
		return &copy, nil
	}
	return nil, nil
}

func (f *fakeCashCloseRepo) Create(_ context.Context, _ database.Tx, c *domain.CashClose) (bool, error) {
	day := c.CloseDate.Format("2006-01-02")
	if _, ok := f.closes[day]; ok {
		return false, nil
	}
	c.ID = int64(len(f.closes) + 1)
	f.created = c
	f.closes[day] = c
	return true, nil
}

func (f *fakeCashCloseRepo) UpdateAmounts(_ context.Context, _ database.Tx, closeID int64, a domain.CloseAmounts) error {
	for _, c := range f.closes {
		if c.ID == closeID {
			setAmounts(c, a)
		}
	}
	return nil
}

func (f *fakeCashCloseRepo) AddCorrection(_ context.Context, _ database.Tx, c *domain.CashCloseCorrection) error {
	f.corrections = append(f.corrections, *c)
	return nil
}

func (f *fakeCashCloseRepo) ListVoids(_ context.Context, day string) ([]domain.CashVoid, error) {
	if v := f.voids[day]; v != nil {
		return v, nil
	}
	return []domain.CashVoid{}, nil
}

func (f *fakeCashCloseRepo) ListCorrections(_ context.Context, closeID int64) ([]domain.CashCloseCorrection, error) {
	out := []domain.CashCloseCorrection{}
	for _, c := range f.corrections {
		if c.CloseID == closeID {
			out = append(out, c)
		}
	}
	return out, nil
}

func newCashCloseServiceAt(repo CashCloseRepo, today string) *CashCloseService {
	s := NewCashCloseService(repo)
	d, _ := time.Parse("2006-01-02", today)
	s.today = func() time.Time { return d }
	return s
}

func TestCashCloseService_GetDay_ReturnsTheFourMethodsInOrder(t *testing.T) {
	repo := newFakeCashCloseRepo(
		domain.MethodTotal{Method: domain.PaymentMethodPosnet, Total: 300, Count: 1},
		domain.MethodTotal{Method: domain.PaymentMethodCash, Total: 1500.5, Count: 2},
	)
	s := newCashCloseServiceAt(repo, "2026-12-14")

	day, err := s.GetDay(context.Background(), "2026-12-10")
	if err != nil {
		t.Fatalf("GetDay: %v", err)
	}

	want := []domain.MethodTotal{
		{Method: domain.PaymentMethodCash, Total: 1500.5, Count: 2},
		{Method: domain.PaymentMethodTransfer},
		{Method: domain.PaymentMethodPosnet, Total: 300, Count: 1},
		{Method: domain.PaymentMethodMercadoPago},
	}
	if len(day.Totals) != len(want) {
		t.Fatalf("got %+v", day.Totals)
	}
	for i := range want {
		if day.Totals[i] != want[i] {
			t.Errorf("row %d: got %+v, want %+v", i, day.Totals[i], want[i])
		}
	}
	if day.Close != nil || len(day.Corrections) != 0 {
		t.Errorf("expected an open day, got %+v / %+v", day.Close, day.Corrections)
	}
}

// The voids of a day show whether or not the day is closed.
func TestCashCloseService_GetDay_ListsTheVoidsOfAnOpenDay(t *testing.T) {
	repo := newFakeCashCloseRepo()
	repo.voids = map[string][]domain.CashVoid{"2026-12-10": {{BookingID: 7, Amount: 400, Reason: "otra reserva"}}}
	s := newCashCloseServiceAt(repo, "2026-12-14")

	day, err := s.GetDay(context.Background(), "2026-12-10")
	if err != nil {
		t.Fatalf("GetDay: %v", err)
	}
	if day.Close != nil || len(day.Voids) != 1 || day.Voids[0].BookingID != 7 {
		t.Errorf("got close %+v, voids %+v", day.Close, day.Voids)
	}
}

func TestCashCloseService_GetDay_RejectsAnInvalidDate(t *testing.T) {
	s := newCashCloseServiceAt(newFakeCashCloseRepo(), "2026-12-14")

	for _, day := range []string{"", "14/12/2026", "2026-13-01"} {
		if _, err := s.GetDay(context.Background(), day); !errors.Is(err, ErrInvalidCloseDate) {
			t.Errorf("GetDay(%q): got %v, want ErrInvalidCloseDate", day, err)
		}
	}
}

func TestCashCloseService_Close_StoresTheExpectedSnapshotUnderTheDayLock(t *testing.T) {
	repo := newFakeCashCloseRepo(
		domain.MethodTotal{Method: domain.PaymentMethodCash, Total: 1500.5, Count: 2},
		domain.MethodTotal{Method: domain.PaymentMethodTransfer, Total: 200, Count: 1},
		domain.MethodTotal{Method: domain.PaymentMethodPosnet, Total: 300, Count: 1},
		domain.MethodTotal{Method: domain.PaymentMethodMercadoPago, Total: 150, Count: 1},
	)
	s := newCashCloseServiceAt(repo, "2026-12-14")
	notes := "  faltó cambio  "

	day, err := s.Close(context.Background(), "2026-12-14", 1400, &notes, 7)
	if err != nil {
		t.Fatalf("Close: %v", err)
	}

	c := repo.created
	if c.ExpectedCash != 1500.5 || c.ExpectedTransfer != 200 || c.ExpectedPosnet != 300 ||
		c.ExpectedMercadoPago != 150 || c.CountedCash != 1400 || c.ClosedBy != 7 ||
		c.Notes == nil || *c.Notes != "faltó cambio" {
		t.Errorf("unexpected close stored: %+v", c)
	}
	if len(repo.locked) != 1 || repo.locked[0] != "2026-12-14" {
		t.Errorf("locked days: %v, want [2026-12-14]", repo.locked)
	}
	if day.Close == nil {
		t.Fatal("the closed day has no close")
	}
	if got := CashDifference(day.Close); got != -100.5 {
		t.Errorf("CashDifference: got %v, want -100.5", got)
	}
}

func TestCashCloseService_Close_SecondCloseOfTheSameDayIsRejected(t *testing.T) {
	repo := newFakeCashCloseRepo()
	s := newCashCloseServiceAt(repo, "2026-12-14")

	if _, err := s.Close(context.Background(), "2026-12-13", 0, nil, 7); err != nil {
		t.Fatalf("first Close: %v", err)
	}
	_, err := s.Close(context.Background(), "2026-12-13", 50, nil, 8)
	if !errors.Is(err, ErrDayAlreadyClosed) {
		t.Fatalf("second Close: got %v, want ErrDayAlreadyClosed", err)
	}
	if repo.closes["2026-12-13"].ClosedBy != 7 {
		t.Error("the second close replaced the first one")
	}
}

func TestCashCloseService_Close_Validation(t *testing.T) {
	long := strings.Repeat("a", 501)
	cases := []struct {
		name    string
		day     string
		counted float64
		notes   *string
		want    error
	}{
		{"future day", "2026-12-15", 0, nil, ErrCloseDateInFuture},
		{"invalid date", "mañana", 0, nil, ErrInvalidCloseDate},
		{"negative cash", "2026-12-14", -1, nil, ErrInvalidCountedCash},
		{"notes too long", "2026-12-14", 0, &long, ErrCloseNotesTooLong},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			repo := newFakeCashCloseRepo()
			s := newCashCloseServiceAt(repo, "2026-12-14")

			_, err := s.Close(context.Background(), tc.day, tc.counted, tc.notes, 7)
			if !errors.Is(err, tc.want) {
				t.Fatalf("got %v, want %v", err, tc.want)
			}
			if repo.created != nil {
				t.Error("a rejected close was stored")
			}
		})
	}
}

func TestCashCloseService_Close_BlankNotesAreStoredAsNone(t *testing.T) {
	repo := newFakeCashCloseRepo()
	s := newCashCloseServiceAt(repo, "2026-12-14")
	blank := "   "

	if _, err := s.Close(context.Background(), "2026-12-14", 0, &blank, 7); err != nil {
		t.Fatalf("Close: %v", err)
	}
	if repo.created.Notes != nil {
		t.Errorf("got notes %q, want none", *repo.created.Notes)
	}
}

func TestCashCloseService_Recount_RefreshesTheCloseAndLogsBeforeAndAfter(t *testing.T) {
	repo := newFakeCashCloseRepo(
		domain.MethodTotal{Method: domain.PaymentMethodCash, Total: 1500, Count: 1},
		domain.MethodTotal{Method: domain.PaymentMethodMercadoPago, Total: 900, Count: 1},
	)
	repo.closeDay("2026-12-13", domain.CloseAmounts{ExpectedCash: 1500, CountedCash: 1400})
	s := newCashCloseServiceAt(repo, "2026-12-14")

	day, err := s.Recount(context.Background(), "2026-12-13", 1500, "  recontamos  ", 1)
	if err != nil {
		t.Fatalf("Recount: %v", err)
	}

	if day.Close.CountedCash != 1500 || day.Close.ExpectedMercadoPago != 900 {
		t.Errorf("close not refreshed: %+v", day.Close)
	}
	if len(day.Corrections) != 1 {
		t.Fatalf("corrections: %+v", day.Corrections)
	}
	c := day.Corrections[0]
	want := domain.CashCloseCorrection{
		CloseID:     day.Close.ID,
		Kind:        domain.CorrectionKindRecount,
		Detail:      "Recuento del efectivo: $ 1.400 → $ 1.500",
		Reason:      "recontamos",
		Before:      domain.CloseAmounts{ExpectedCash: 1500, CountedCash: 1400},
		After:       domain.CloseAmounts{ExpectedCash: 1500, ExpectedMercadoPago: 900, CountedCash: 1500},
		CorrectedBy: 1,
	}
	if c.CloseID != want.CloseID || c.Kind != want.Kind || c.Detail != want.Detail || c.Reason != want.Reason ||
		c.Before != want.Before || c.After != want.After || c.CorrectedBy != want.CorrectedBy || c.BookingID != nil {
		t.Errorf("got %+v, want %+v", c, want)
	}
	if len(repo.locked) != 1 || repo.locked[0] != "2026-12-13" {
		t.Errorf("locked days: %v", repo.locked)
	}
}

func TestCashCloseService_Recount_Errors(t *testing.T) {
	cases := []struct {
		name    string
		day     string
		counted float64
		reason  string
		want    error
	}{
		{"open day", "2026-12-12", 10, "x", ErrNotFound},
		{"blank reason", "2026-12-13", 10, "   ", ErrCorrectionReasonRequired},
		{"reason too long", "2026-12-13", 10, strings.Repeat("a", 501), ErrCorrectionReasonTooLong},
		{"negative cash", "2026-12-13", -1, "x", ErrInvalidCountedCash},
		{"invalid date", "ayer", 10, "x", ErrInvalidCloseDate},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			repo := newFakeCashCloseRepo()
			repo.closeDay("2026-12-13", domain.CloseAmounts{CountedCash: 5})
			s := newCashCloseServiceAt(repo, "2026-12-14")

			_, err := s.Recount(context.Background(), tc.day, tc.counted, tc.reason, 1)
			if !errors.Is(err, tc.want) {
				t.Fatalf("got %v, want %v", err, tc.want)
			}
			if len(repo.corrections) != 0 || repo.closes["2026-12-13"].CountedCash != 5 {
				t.Error("a rejected recount changed the close")
			}
		})
	}
}
