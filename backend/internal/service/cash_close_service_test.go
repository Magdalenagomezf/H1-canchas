package service

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"H1-canchas/internal/domain"
)

type fakeCashCloseRepo struct {
	totals  []domain.MethodTotal
	closes  map[string]*domain.CashClose
	created *domain.CashClose
}

func newFakeCashCloseRepo(totals ...domain.MethodTotal) *fakeCashCloseRepo {
	return &fakeCashCloseRepo{totals: totals, closes: map[string]*domain.CashClose{}}
}

func (f *fakeCashCloseRepo) TotalsByMethod(_ context.Context, _ string) ([]domain.MethodTotal, error) {
	return f.totals, nil
}

func (f *fakeCashCloseRepo) GetByDate(_ context.Context, day string) (*domain.CashClose, error) {
	return f.closes[day], nil
}

func (f *fakeCashCloseRepo) Create(_ context.Context, c *domain.CashClose) (bool, error) {
	day := c.CloseDate.Format("2006-01-02")
	if _, ok := f.closes[day]; ok {
		return false, nil
	}
	f.created = c
	f.closes[day] = c
	return true, nil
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
	if day.Close != nil {
		t.Errorf("expected an open day, got %+v", day.Close)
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

func TestCashCloseService_Close_StoresTheExpectedSnapshotAndTheDifference(t *testing.T) {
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
