package service

import (
	"context"
	"database/sql"
	"errors"
	"testing"
	"time"

	"H1-canchas/internal/domain"
)

// mockTx implements database.Tx for unit tests — no real DB needed.
type mockTx struct {
	commitErr   error
	rollbackErr error
}

func (m *mockTx) QueryRowContext(_ context.Context, _ string, _ ...any) *sql.Row {
	return nil
}
func (m *mockTx) Commit() error   { return m.commitErr }
func (m *mockTx) Rollback() error { return m.rollbackErr }

// mockBookingRepo implements BookingRepo for unit tests.
type mockBookingRepo struct {
	getByIDFn            func(ctx context.Context, id int64) (*domain.Booking, error)
	updateStatusFn       func(ctx context.Context, id int64, status string) (bool, error)
	getAllWithDetailsFn  func(ctx context.Context, userID *int64, date *time.Time) ([]domain.BookingDetail, error)
	getByIDWithDetailsFn func(ctx context.Context, id int64) (*domain.BookingDetail, error)

	// by type of space, methods in booking_by_type_test.go
	getTypePriceFn      func(ctx context.Context, spaceType string, startTime, endTime *string) (*float64, error)
	createInFreeSpaceFn func(ctx context.Context, b *domain.Booking, slot domain.TypeSlot) (bool, error)
	typeSlots           []domain.TypeSlotAvailability
}

func (m *mockBookingRepo) GetByID(ctx context.Context, id int64) (*domain.Booking, error) {
	if m.getByIDFn != nil {
		return m.getByIDFn(ctx, id)
	}
	return nil, nil
}
func (m *mockBookingRepo) UpdateStatus(ctx context.Context, id int64, status string) (bool, error) {
	if m.updateStatusFn != nil {
		return m.updateStatusFn(ctx, id, status)
	}
	return true, nil
}
func (m *mockBookingRepo) GetAllWithDetails(ctx context.Context, userID *int64, date *time.Time) ([]domain.BookingDetail, error) {
	if m.getAllWithDetailsFn != nil {
		return m.getAllWithDetailsFn(ctx, userID, date)
	}
	return nil, nil
}
func (m *mockBookingRepo) GetByIDWithDetails(ctx context.Context, id int64) (*domain.BookingDetail, error) {
	if m.getByIDWithDetailsFn != nil {
		return m.getByIDWithDetailsFn(ctx, id)
	}
	return nil, nil
}

// tomorrow and yesterday count from the Argentina date the service uses
// (argToday), not the UTC date: from 21:00 to 24:00 in Argentina, UTC is
// already on the next day and a UTC "yesterday" is still today there.
func tomorrow() time.Time {
	return argToday().AddDate(0, 0, 1)
}

func yesterday() time.Time {
	return argToday().AddDate(0, 0, -1)
}

func int64ptr(v int64) *int64 { return &v }

// testHoldTTL / testDepositPct match the values wired in cmd/main.go
// (20 min hold, 15% deposit) so tests exercise realistic numbers.
const (
	testHoldTTL    = 20 * time.Minute
	testDepositPct = 0.15
)

// mockBookingUserLookup implements BookingUserLookup. By default every user
// exists and has a phone.
type mockBookingUserLookup struct {
	findByIDFn func(ctx context.Context, id int64) (*domain.User, error)
}

func (m *mockBookingUserLookup) FindByID(ctx context.Context, id int64) (*domain.User, error) {
	if m.findByIDFn != nil {
		return m.findByIDFn(ctx, id)
	}
	return &domain.User{ID: id, Phone: ptr("+5493834123456"), IsActive: true}, nil
}

// newBookingSvc is a shortcut to build a BookingService with the mocks; the
// customer exists and has a phone.
func newBookingSvc(repo *mockBookingRepo) *BookingService {
	return NewBookingService(repo, &mockBookingUserLookup{}, testHoldTTL, testDepositPct)
}

// --- BookingService.Cancel ---

func TestBookingService_Cancel_NotFound(t *testing.T) {
	repo := &mockBookingRepo{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Booking, error) { return nil, nil },
	}
	svc := newBookingSvc(repo)

	err := svc.Cancel(context.Background(), 1, 10, domain.RoleCustomer)
	if !errors.Is(err, ErrNotFound) {
		t.Errorf("got %v, want ErrNotFound", err)
	}
}

func TestBookingService_Cancel_CustomerCannotCancelOtherUsersBooking(t *testing.T) {
	ownerID := int64ptr(42)
	booking := &domain.Booking{ID: 1, CustomerUserID: ownerID, Status: domain.BookingStatusPending}
	repo := &mockBookingRepo{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
	}
	svc := newBookingSvc(repo)

	// requesterID=99 is not the owner (42)
	err := svc.Cancel(context.Background(), 1, 99, domain.RoleCustomer)
	if !errors.Is(err, ErrUnauthorized) {
		t.Errorf("got %v, want ErrUnauthorized", err)
	}
}

func TestBookingService_Cancel_AlreadyCancelled(t *testing.T) {
	ownerID := int64ptr(10)
	booking := &domain.Booking{ID: 1, CustomerUserID: ownerID, Status: domain.BookingStatusCancelled}
	repo := &mockBookingRepo{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
	}
	svc := newBookingSvc(repo)

	err := svc.Cancel(context.Background(), 1, 10, domain.RoleCustomer)
	if !errors.Is(err, ErrBookingAlreadyCancelled) {
		t.Errorf("got %v, want ErrBookingAlreadyCancelled", err)
	}
}

func TestBookingService_Cancel_AlreadyCompleted(t *testing.T) {
	ownerID := int64ptr(10)
	booking := &domain.Booking{ID: 1, CustomerUserID: ownerID, Status: domain.BookingStatusCompleted}
	repo := &mockBookingRepo{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
	}
	svc := newBookingSvc(repo)

	err := svc.Cancel(context.Background(), 1, 10, domain.RoleCustomer)
	if !errors.Is(err, ErrBookingAlreadyCompleted) {
		t.Errorf("got %v, want ErrBookingAlreadyCompleted", err)
	}
}

func TestBookingService_Cancel_OwnerCanCancelOwnBooking(t *testing.T) {
	ownerID := int64ptr(10)
	booking := &domain.Booking{ID: 1, CustomerUserID: ownerID, Status: domain.BookingStatusPending}
	repo := &mockBookingRepo{
		getByIDFn:      func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
		updateStatusFn: func(_ context.Context, _ int64, _ string) (bool, error) { return true, nil },
	}
	svc := newBookingSvc(repo)

	err := svc.Cancel(context.Background(), 1, 10, domain.RoleCustomer)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestBookingService_Cancel_StaffCanCancelAnyBooking(t *testing.T) {
	cases := []struct {
		role string
	}{
		{domain.RoleReceptionist},
		{domain.RoleAdmin},
	}

	for _, tc := range cases {
		t.Run(tc.role, func(t *testing.T) {
			otherUserID := int64ptr(99)
			booking := &domain.Booking{ID: 1, CustomerUserID: otherUserID, Status: domain.BookingStatusConfirmed}
			repo := &mockBookingRepo{
				getByIDFn:      func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
				updateStatusFn: func(_ context.Context, _ int64, _ string) (bool, error) { return true, nil },
			}
			svc := newBookingSvc(repo)

			// requesterID=1 is NOT the owner (99), but is staff
			err := svc.Cancel(context.Background(), 1, 1, tc.role)
			if err != nil {
				t.Errorf("role %s: unexpected error: %v", tc.role, err)
			}
		})
	}
}

func TestBookingService_Cancel_ManualBookingCanBeCancelledByStaff(t *testing.T) {
	// Manual bookings have no CustomerUserID (anonymous customer)
	booking := &domain.Booking{ID: 1, CustomerUserID: nil, Status: domain.BookingStatusConfirmed}
	repo := &mockBookingRepo{
		getByIDFn:      func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
		updateStatusFn: func(_ context.Context, _ int64, _ string) (bool, error) { return true, nil },
	}
	svc := newBookingSvc(repo)

	err := svc.Cancel(context.Background(), 1, 1, domain.RoleReceptionist)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestBookingService_Cancel_ManualBookingCannotBeCancelledByCustomer(t *testing.T) {
	// A customer trying to cancel a manual booking they didn't create (CustomerUserID=nil)
	booking := &domain.Booking{ID: 1, CustomerUserID: nil, Status: domain.BookingStatusPending}
	repo := &mockBookingRepo{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
	}
	svc := newBookingSvc(repo)

	err := svc.Cancel(context.Background(), 1, 10, domain.RoleCustomer)
	if !errors.Is(err, ErrUnauthorized) {
		t.Errorf("got %v, want ErrUnauthorized", err)
	}
}

func TestBookingService_Cancel_CustomerCannotCancelAfterDepositPaid(t *testing.T) {
	ownerID := int64ptr(10)
	booking := &domain.Booking{ID: 1, CustomerUserID: ownerID, Status: domain.BookingStatusConfirmed, DepositStatus: domain.PaymentStatusPaid}
	repo := &mockBookingRepo{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
	}
	svc := newBookingSvc(repo)

	err := svc.Cancel(context.Background(), 1, 10, domain.RoleCustomer)
	if !errors.Is(err, ErrCancelRequiresStaffAfterPayment) {
		t.Errorf("got %v, want ErrCancelRequiresStaffAfterPayment", err)
	}
}

func TestBookingService_Cancel_StaffCanCancelAfterDepositPaid(t *testing.T) {
	ownerID := int64ptr(10)
	booking := &domain.Booking{ID: 1, CustomerUserID: ownerID, Status: domain.BookingStatusConfirmed, DepositStatus: domain.PaymentStatusPaid}
	repo := &mockBookingRepo{
		getByIDFn:      func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
		updateStatusFn: func(_ context.Context, _ int64, _ string) (bool, error) { return true, nil },
	}
	svc := newBookingSvc(repo)

	err := svc.Cancel(context.Background(), 1, 1, domain.RoleReceptionist)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
}

func TestBookingService_Cancel_CustomerCanCancelWhenDepositUnpaidOrPending(t *testing.T) {
	cases := []struct {
		name          string
		depositStatus string
	}{
		{"unpaid", domain.PaymentStatusUnpaid},
		{"pending", domain.PaymentStatusPending},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			ownerID := int64ptr(10)
			booking := &domain.Booking{ID: 1, CustomerUserID: ownerID, Status: domain.BookingStatusPending, DepositStatus: tc.depositStatus}
			repo := &mockBookingRepo{
				getByIDFn:      func(_ context.Context, _ int64) (*domain.Booking, error) { return booking, nil },
				updateStatusFn: func(_ context.Context, _ int64, _ string) (bool, error) { return true, nil },
			}
			svc := newBookingSvc(repo)

			err := svc.Cancel(context.Background(), 1, 10, domain.RoleCustomer)
			if err != nil {
				t.Errorf("deposit status %s: unexpected error: %v", tc.depositStatus, err)
			}
		})
	}
}

// --- BookingService.GetByID ---

func TestBookingService_GetByID_NotFound(t *testing.T) {
	repo := &mockBookingRepo{
		getByIDWithDetailsFn: func(_ context.Context, _ int64) (*domain.BookingDetail, error) { return nil, nil },
	}
	svc := newBookingSvc(repo)

	_, err := svc.GetByID(context.Background(), 1, 10, domain.RoleCustomer)
	if !errors.Is(err, ErrNotFound) {
		t.Errorf("got %v, want ErrNotFound", err)
	}
}

func TestBookingService_GetByID_CustomerCannotSeeOthersBooking(t *testing.T) {
	ownerID := int64ptr(42)
	detail := &domain.BookingDetail{ID: 1, CustomerUserID: ownerID}
	repo := &mockBookingRepo{
		getByIDWithDetailsFn: func(_ context.Context, _ int64) (*domain.BookingDetail, error) { return detail, nil },
	}
	svc := newBookingSvc(repo)

	// requesterID=99 is not the owner (42)
	_, err := svc.GetByID(context.Background(), 1, 99, domain.RoleCustomer)
	if !errors.Is(err, ErrUnauthorized) {
		t.Errorf("got %v, want ErrUnauthorized", err)
	}
}

func TestBookingService_GetByID_OwnerCanSeeOwnBooking(t *testing.T) {
	ownerID := int64ptr(10)
	detail := &domain.BookingDetail{ID: 1, CustomerUserID: ownerID}
	repo := &mockBookingRepo{
		getByIDWithDetailsFn: func(_ context.Context, _ int64) (*domain.BookingDetail, error) { return detail, nil },
	}
	svc := newBookingSvc(repo)

	got, err := svc.GetByID(context.Background(), 1, 10, domain.RoleCustomer)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got.ID != 1 {
		t.Errorf("got id %d, want 1", got.ID)
	}
}

func TestBookingService_GetByID_StaffCanSeeAnyBooking(t *testing.T) {
	ownerID := int64ptr(99)
	detail := &domain.BookingDetail{ID: 1, CustomerUserID: ownerID}
	repo := &mockBookingRepo{
		getByIDWithDetailsFn: func(_ context.Context, _ int64) (*domain.BookingDetail, error) { return detail, nil },
	}
	svc := newBookingSvc(repo)

	for _, role := range []string{domain.RoleReceptionist, domain.RoleAdmin} {
		_, err := svc.GetByID(context.Background(), 1, 1, role)
		if err != nil {
			t.Errorf("role %s: unexpected error: %v", role, err)
		}
	}
}

// --- BookingService.GetMyBookings ---

func TestBookingService_GetMyBookings_ReturnsOnlyUserBookings(t *testing.T) {
	const userID int64 = 7
	repo := &mockBookingRepo{
		getAllWithDetailsFn: func(_ context.Context, gotUserID *int64, gotDate *time.Time) ([]domain.BookingDetail, error) {
			if gotUserID == nil || *gotUserID != userID {
				t.Errorf("expected userID %d, got %v", userID, gotUserID)
			}
			if gotDate != nil {
				t.Errorf("expected nil date, got %v", gotDate)
			}
			return []domain.BookingDetail{{ID: 1}, {ID: 2}}, nil
		},
	}
	svc := newBookingSvc(repo)

	rows, err := svc.GetMyBookings(context.Background(), userID)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(rows) != 2 {
		t.Errorf("got %d rows, want 2", len(rows))
	}
}

func TestBookingService_GetMyBookings_RepoError(t *testing.T) {
	dbErr := errors.New("db timeout")
	repo := &mockBookingRepo{
		getAllWithDetailsFn: func(_ context.Context, _ *int64, _ *time.Time) ([]domain.BookingDetail, error) {
			return nil, dbErr
		},
	}
	svc := newBookingSvc(repo)

	_, err := svc.GetMyBookings(context.Background(), 1)
	if !errors.Is(err, dbErr) {
		t.Errorf("got %v, want wrapped dbErr", err)
	}
}

// --- BookingService.GetAll ---

func TestBookingService_GetAll_NoFilter(t *testing.T) {
	repo := &mockBookingRepo{
		getAllWithDetailsFn: func(_ context.Context, gotUserID *int64, gotDate *time.Time) ([]domain.BookingDetail, error) {
			if gotUserID != nil {
				t.Errorf("expected nil userID, got %v", gotUserID)
			}
			if gotDate != nil {
				t.Errorf("expected nil date, got %v", gotDate)
			}
			return []domain.BookingDetail{{ID: 1}, {ID: 2}, {ID: 3}}, nil
		},
	}
	svc := newBookingSvc(repo)

	rows, err := svc.GetAll(context.Background(), nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(rows) != 3 {
		t.Errorf("got %d rows, want 3", len(rows))
	}
}

func TestBookingService_GetAll_WithDateFilter(t *testing.T) {
	date := tomorrow()
	repo := &mockBookingRepo{
		getAllWithDetailsFn: func(_ context.Context, gotUserID *int64, gotDate *time.Time) ([]domain.BookingDetail, error) {
			if gotUserID != nil {
				t.Errorf("expected nil userID, got %v", gotUserID)
			}
			if gotDate == nil || !gotDate.Equal(date) {
				t.Errorf("expected date %v, got %v", date, gotDate)
			}
			return []domain.BookingDetail{{ID: 5}}, nil
		},
	}
	svc := newBookingSvc(repo)

	rows, err := svc.GetAll(context.Background(), &date)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(rows) != 1 {
		t.Errorf("got %d rows, want 1", len(rows))
	}
}

func TestBookingService_GetAll_RepoError(t *testing.T) {
	dbErr := errors.New("connection lost")
	repo := &mockBookingRepo{
		getAllWithDetailsFn: func(_ context.Context, _ *int64, _ *time.Time) ([]domain.BookingDetail, error) {
			return nil, dbErr
		},
	}
	svc := newBookingSvc(repo)

	_, err := svc.GetAll(context.Background(), nil)
	if !errors.Is(err, dbErr) {
		t.Errorf("got %v, want wrapped dbErr", err)
	}
}
