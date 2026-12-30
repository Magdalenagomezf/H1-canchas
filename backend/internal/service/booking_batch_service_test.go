package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"H1-canchas/internal/domain"
)

// mockBookingBatchRepo implements BookingBatchRepo for unit tests.
type mockBookingBatchRepo struct {
	getByIDFn        func(ctx context.Context, id int64) (*domain.BookingBatch, error)
	getAllDetailedFn func(ctx context.Context, batchType *string) ([]domain.BookingBatchDetail, error)
	updateStatusFn   func(ctx context.Context, id int64, status string) error
	updatedStatus    string

	// what CreateByType got (booking_by_type_test.go)
	byTypeBatch    *domain.BookingBatch
	byTypeBookings domain.TypeBatchBookings
}

func (m *mockBookingBatchRepo) GetByID(ctx context.Context, id int64) (*domain.BookingBatch, error) {
	if m.getByIDFn != nil {
		return m.getByIDFn(ctx, id)
	}
	return nil, nil
}
func (m *mockBookingBatchRepo) GetAllDetailed(ctx context.Context, batchType *string) ([]domain.BookingBatchDetail, error) {
	if m.getAllDetailedFn != nil {
		return m.getAllDetailedFn(ctx, batchType)
	}
	return nil, nil
}
func (m *mockBookingBatchRepo) UpdateStatus(ctx context.Context, id int64, status string) error {
	m.updatedStatus = status
	if m.updateStatusFn != nil {
		return m.updateStatusFn(ctx, id, status)
	}
	return nil
}

// mockBookingRepoForBatch implements BookingRepoForBatch for unit tests.
type mockBookingRepoForBatch struct {
	cancelFutureByBatchFn func(ctx context.Context, batchID int64, fromDate time.Time) (int64, error)
	cancelFutureCalled    bool
}

func (m *mockBookingRepoForBatch) CancelFutureByBatch(ctx context.Context, batchID int64, fromDate time.Time) (int64, error) {
	m.cancelFutureCalled = true
	if m.cancelFutureByBatchFn != nil {
		return m.cancelFutureByBatchFn(ctx, batchID, fromDate)
	}
	return 0, nil
}

// daysFromNow devuelve la fecha de hoy (Argentina) + n días, en el mismo
// formato que usa el resto del código (medianoche UTC = fecha calendario).
func daysFromNow(n int) time.Time {
	return argToday().AddDate(0, 0, n)
}

func newBookingBatchSvc(batchRepo *mockBookingBatchRepo, repoForBatch *mockBookingRepoForBatch) *BookingBatchService {
	return NewBookingBatchService(batchRepo, repoForBatch, newBookingSvc(&mockBookingRepo{}))
}

// --- CancelBatch ---

func TestBookingBatchService_CancelBatch_NotFound(t *testing.T) {
	batchRepo := &mockBookingBatchRepo{
		getByIDFn: func(ctx context.Context, id int64) (*domain.BookingBatch, error) { return nil, nil },
	}
	svc := newBookingBatchSvc(batchRepo, &mockBookingRepoForBatch{})
	err := svc.CancelBatch(context.Background(), 1)
	if !errors.Is(err, ErrBatchNotFound) {
		t.Errorf("got %v, want ErrBatchNotFound", err)
	}
}

func TestBookingBatchService_CancelBatch_AlreadyCancelled(t *testing.T) {
	batchRepo := &mockBookingBatchRepo{
		getByIDFn: func(ctx context.Context, id int64) (*domain.BookingBatch, error) {
			return &domain.BookingBatch{ID: 1, Status: domain.BatchStatusCancelled}, nil
		},
	}
	svc := newBookingBatchSvc(batchRepo, &mockBookingRepoForBatch{})
	err := svc.CancelBatch(context.Background(), 1)
	if !errors.Is(err, ErrBatchAlreadyCancelled) {
		t.Errorf("got %v, want ErrBatchAlreadyCancelled", err)
	}
}

func TestBookingBatchService_CancelBatch_HappyPath(t *testing.T) {
	batchRepo := &mockBookingBatchRepo{
		getByIDFn: func(ctx context.Context, id int64) (*domain.BookingBatch, error) {
			return &domain.BookingBatch{ID: 1, Status: domain.BatchStatusActive}, nil
		},
	}
	repoForBatch := &mockBookingRepoForBatch{}
	svc := newBookingBatchSvc(batchRepo, repoForBatch)

	if err := svc.CancelBatch(context.Background(), 1); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !repoForBatch.cancelFutureCalled {
		t.Error("CancelFutureByBatch no fue llamado")
	}
	if batchRepo.updatedStatus != domain.BatchStatusCancelled {
		t.Errorf("got updated status %q, want %q", batchRepo.updatedStatus, domain.BatchStatusCancelled)
	}
}

// --- helpers de fechas ---

func TestDatesMatchingWeekday(t *testing.T) {
	start := daysFromNow(1)
	weekday := int(start.Weekday())
	end := start.AddDate(0, 0, 14)

	dates := datesMatchingWeekday(start, end, weekday)
	if len(dates) != 3 {
		t.Fatalf("got %d dates, want 3", len(dates))
	}
	for _, d := range dates {
		if int(d.Weekday()) != weekday {
			t.Errorf("date %v has weekday %d, want %d", d, d.Weekday(), weekday)
		}
	}
}

func TestAllDatesInRange(t *testing.T) {
	start := daysFromNow(1)
	end := start.AddDate(0, 0, 4)
	dates := allDatesInRange(start, end)
	if len(dates) != 5 {
		t.Fatalf("got %d dates, want 5", len(dates))
	}
}
