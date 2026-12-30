package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"H1-canchas/internal/domain"
)

// By-type methods of the mocks. By default the type costs 1000, offers every
// time and has a free space (space 4, slot 40).

func (m *mockBookingRepo) GetTypePrice(ctx context.Context, spaceType string, startTime, endTime *string) (*float64, error) {
	if m.getTypePriceFn != nil {
		return m.getTypePriceFn(ctx, spaceType, startTime, endTime)
	}
	price := 1000.0
	return &price, nil
}
func (m *mockBookingRepo) GetTypeAvailability(_ context.Context, _ string, _ time.Time) ([]domain.TypeSlotAvailability, error) {
	return m.typeSlots, nil
}
func (m *mockBookingRepo) CreateInFreeSpace(ctx context.Context, b *domain.Booking, slot domain.TypeSlot) (bool, error) {
	if m.createInFreeSpaceFn != nil {
		return m.createInFreeSpaceFn(ctx, b, slot)
	}
	b.ID, b.SpaceID, b.SlotID = 1, 4, 40
	return true, nil
}
func (m *mockBookingBatchRepo) CreateByType(ctx context.Context, b *domain.BookingBatch, bookings domain.TypeBatchBookings) ([]time.Time, []time.Time, error) {
	m.byTypeBatch, m.byTypeBookings = b, bookings
	b.ID = 100
	return bookings.Dates, nil, nil
}

var padelAt18 = domain.TypeSlot{SpaceType: domain.SpaceTypePadel, StartTime: "18:00", EndTime: "19:00"}

func newByTypeService(repo *mockBookingRepo, users *mockBookingUserLookup) *BookingService {
	return NewBookingService(repo, users, testHoldTTL, testDepositPct)
}

func TestBookingService_CreateByType_HoldsAFreeSpace(t *testing.T) {
	var gotSlot domain.TypeSlot
	repo := &mockBookingRepo{createInFreeSpaceFn: func(_ context.Context, b *domain.Booking, slot domain.TypeSlot) (bool, error) {
		gotSlot = slot
		b.ID, b.SpaceID, b.SlotID = 7, 4, 40
		return true, nil
	}}

	b, err := newByTypeService(repo, &mockBookingUserLookup{}).CreateByType(context.Background(), 10, padelAt18, tomorrow())

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if want := (domain.TypeSlot{SpaceType: domain.SpaceTypePadel, StartTime: "18:00:00", EndTime: "19:00:00"}); gotSlot != want {
		t.Errorf("slot = %+v, want %+v", gotSlot, want)
	}
	if b.ID != 7 || b.SpaceID != 4 || b.Status != domain.BookingStatusPending || *b.CustomerUserID != 10 || b.CreatedBy != 10 {
		t.Errorf("booking = %+v", b)
	}
	if b.DepositStatus != domain.PaymentStatusUnpaid || b.BalanceStatus != domain.PaymentStatusUnpaid {
		t.Errorf("statuses = %q / %q, want both unpaid", b.DepositStatus, b.BalanceStatus)
	}
	if b.TotalPrice != 1000 || b.DepositAmount != 150 || b.BalanceAmount != 850 {
		t.Errorf("amounts = %v / %v / %v, want 1000 / 150 / 850", b.TotalPrice, b.DepositAmount, b.BalanceAmount)
	}
	if left := time.Until(*b.ExpiresAt); left < testHoldTTL-time.Minute || left > testHoldTTL {
		t.Errorf("hold lasts %v, want about %v", left, testHoldTTL)
	}
}

func TestBookingService_CreateByType_Rejections(t *testing.T) {
	noFree := &mockBookingRepo{createInFreeSpaceFn: func(context.Context, *domain.Booking, domain.TypeSlot) (bool, error) { return false, nil }}
	notOffered := &mockBookingRepo{getTypePriceFn: func(context.Context, string, *string, *string) (*float64, error) { return nil, nil }}
	noPhone := &mockBookingUserLookup{findByIDFn: func(_ context.Context, id int64) (*domain.User, error) { return &domain.User{ID: id}, nil }}
	dbErr := errors.New("db down")
	noUser := &mockBookingUserLookup{findByIDFn: func(context.Context, int64) (*domain.User, error) { return nil, nil }}
	usersDown := &mockBookingUserLookup{findByIDFn: func(context.Context, int64) (*domain.User, error) { return nil, dbErr }}

	tests := []struct {
		name  string
		repo  *mockBookingRepo
		users *mockBookingUserLookup
		slot  domain.TypeSlot
		date  time.Time
		want  error
	}{
		{"past date", &mockBookingRepo{}, &mockBookingUserLookup{}, padelAt18, yesterday(), ErrInvalidBookingDate},
		{"customer without phone", &mockBookingRepo{}, noPhone, padelAt18, tomorrow(), ErrProfilePhoneMissing},
		{"customer no longer exists", &mockBookingRepo{}, noUser, padelAt18, tomorrow(), ErrSessionUserNotFound},
		{"users table down", &mockBookingRepo{}, usersDown, padelAt18, tomorrow(), dbErr},
		{"unknown type", &mockBookingRepo{}, &mockBookingUserLookup{}, domain.TypeSlot{SpaceType: "tenis", StartTime: "18:00", EndTime: "19:00"}, tomorrow(), ErrInvalidSpaceType},
		{"no time", &mockBookingRepo{}, &mockBookingUserLookup{}, domain.TypeSlot{SpaceType: domain.SpaceTypePadel}, tomorrow(), ErrInvalidSlotTime},
		{"time not offered", notOffered, &mockBookingUserLookup{}, padelAt18, tomorrow(), ErrTypeSlotNotOffered},
		{"no space left", noFree, &mockBookingUserLookup{}, padelAt18, tomorrow(), ErrSlotNotAvailable},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := newByTypeService(tt.repo, tt.users).CreateByType(context.Background(), 10, tt.slot, tt.date)
			if !errors.Is(err, tt.want) {
				t.Errorf("err = %v, want %v", err, tt.want)
			}
		})
	}
}

func TestBookingService_CreateManualByType(t *testing.T) {
	svc := newByTypeService(&mockBookingRepo{}, &mockBookingUserLookup{})

	b, err := svc.CreateManualByType(context.Background(), 5, padelAt18, tomorrow(), " Ana ", "351 512 3456")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if b.Status != domain.BookingStatusConfirmed || b.ExpiresAt != nil || b.CustomerUserID != nil || b.CreatedBy != 5 {
		t.Errorf("booking = %+v", b)
	}
	if *b.CustomerName != "Ana" || *b.CustomerPhone != "+5493515123456" {
		t.Errorf("customer = %q %q", *b.CustomerName, *b.CustomerPhone)
	}

	if _, err := svc.CreateManualByType(context.Background(), 5, padelAt18, yesterday(), "Ana", "3515123456"); !errors.Is(err, ErrInvalidBookingDate) {
		t.Errorf("past date: err = %v", err)
	}
	if _, err := svc.CreateManualByType(context.Background(), 5, padelAt18, tomorrow(), "", "3515123456"); !errors.Is(err, ErrNameRequired) {
		t.Errorf("no name: err = %v", err)
	}
}

func TestBookingService_CreateManualByType_Rejections(t *testing.T) {
	for _, tt := range []struct {
		name, customer, phone string
		want                  error
	}{
		{"no name", "", "3515123456", ErrNameRequired},
		{"blank name", "   ", "3515123456", ErrNameRequired},
		{"no phone", "Ana", "", ErrPhoneRequired},
		{"blank phone", "Ana", "  ", ErrPhoneRequired},
		{"letters", "Ana", "abc", ErrInvalidPhone},
		{"too short", "Ana", "123", ErrInvalidPhone},
		{"the placeholder of the blocks", "Ana", "-", ErrInvalidPhone},
	} {
		t.Run(tt.name, func(t *testing.T) {
			repo := &mockBookingRepo{createInFreeSpaceFn: func(context.Context, *domain.Booking, domain.TypeSlot) (bool, error) {
				t.Error("the booking was created")
				return true, nil
			}}
			_, err := newByTypeService(repo, &mockBookingUserLookup{}).CreateManualByType(context.Background(), 5, padelAt18, tomorrow(), tt.customer, tt.phone)
			if !errors.Is(err, tt.want) {
				t.Errorf("err = %v, want %v", err, tt.want)
			}
		})
	}
}

// A database error keeps its cause and is not told as "not available".
func TestBookingService_ByType_RepositoryErrors(t *testing.T) {
	dbErr := errors.New("db down")
	noPrice := &mockBookingRepo{getTypePriceFn: func(context.Context, string, *string, *string) (*float64, error) { return nil, dbErr }}
	noInsert := &mockBookingRepo{createInFreeSpaceFn: func(context.Context, *domain.Booking, domain.TypeSlot) (bool, error) { return false, dbErr }}
	for name, repo := range map[string]*mockBookingRepo{"price": noPrice, "insert": noInsert} {
		svc := newByTypeService(repo, &mockBookingUserLookup{})
		if _, err := svc.CreateByType(context.Background(), 10, padelAt18, tomorrow()); !errors.Is(err, dbErr) || errors.Is(err, ErrSlotNotAvailable) {
			t.Errorf("%s, customer: err = %v", name, err)
		}
		if _, err := svc.CreateManualByType(context.Background(), 5, padelAt18, tomorrow(), "Ana", "3515123456"); !errors.Is(err, dbErr) {
			t.Errorf("%s, staff: err = %v", name, err)
		}
	}
}

func TestBookingService_GetTypeAvailability(t *testing.T) {
	slots := []domain.TypeSlotAvailability{{Label: "18:00 - 19:00", StartTime: "18:00:00", EndTime: "19:00:00", Available: true}}
	svc := newByTypeService(&mockBookingRepo{typeSlots: slots}, &mockBookingUserLookup{})

	got, err := svc.GetTypeAvailability(context.Background(), domain.SpaceTypePadel, tomorrow())
	if err != nil || *got.PricePerSlot != 1000 || len(got.Slots) != 1 {
		t.Fatalf("got %+v, err %v", got, err)
	}
	if _, err := svc.GetTypeAvailability(context.Background(), "tenis", tomorrow()); !errors.Is(err, ErrInvalidSpaceType) {
		t.Errorf("unknown type: err = %v", err)
	}
}

func newByTypeBatchService(batches *mockBookingBatchRepo, bookings *mockBookingRepo) *BookingBatchService {
	return NewBookingBatchService(batches, &mockBookingRepoForBatch{}, newByTypeService(bookings, &mockBookingUserLookup{}))
}

func TestBookingBatchService_CreateRecurringByType(t *testing.T) {
	batches := &mockBookingBatchRepo{}
	start := tomorrow()

	batch, created, _, err := newByTypeBatchService(batches, &mockBookingRepo{}).CreateRecurringByType(
		context.Background(), 5, padelAt18, int(start.Weekday()), "Prof. Ana", "3515123456", start, start.AddDate(0, 0, 14), "")

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(created) != 3 {
		t.Errorf("created %d dates, want 3", len(created))
	}
	if batch.SpaceID != nil || *batch.SpaceType != domain.SpaceTypePadel || *batch.StartTime != "18:00:00" || *batch.EndTime != "19:00:00" ||
		batch.AllSpaces || batch.Status != domain.BatchStatusActive || batch.Reason != "Turno fijo — Prof. Ana" {
		t.Errorf("batch = %+v", batch)
	}
	if b := batches.byTypeBookings; b.CustomerPhone != "+5493515123456" || b.TotalPrice != 1000 || b.DepositAmount != 150 || b.BalanceAmount != 850 {
		t.Errorf("bookings = %+v", b)
	}
}

func TestBookingBatchService_CreateRecurringByType_InvalidInputCreatesNothing(t *testing.T) {
	const name, phone = "Prof. Ana", "3515123456"
	for _, tt := range []struct {
		test, name, phone string
		weekday           int
		start, end        time.Time
		want              error
	}{
		{"no name", "", phone, 1, daysFromNow(1), daysFromNow(30), ErrNameRequired},
		{"invalid phone", name, "abc", 1, daysFromNow(1), daysFromNow(30), ErrInvalidPhone},
		{"weekday over 6", name, phone, 7, daysFromNow(1), daysFromNow(30), ErrInvalidWeekday},
		{"negative weekday", name, phone, -1, daysFromNow(1), daysFromNow(30), ErrInvalidWeekday},
		{"end before start", name, phone, 1, daysFromNow(10), daysFromNow(1), ErrInvalidDateRange},
		{"start in the past", name, phone, 1, daysFromNow(-5), daysFromNow(30), ErrInvalidBookingDate},
		{"range too long", name, phone, 1, daysFromNow(1), daysFromNow(400), ErrDateRangeTooLong},
	} {
		t.Run(tt.test, func(t *testing.T) {
			batches := &mockBookingBatchRepo{}
			_, _, _, err := newByTypeBatchService(batches, &mockBookingRepo{}).CreateRecurringByType(
				context.Background(), 5, padelAt18, tt.weekday, tt.name, tt.phone, tt.start, tt.end, "")
			if !errors.Is(err, tt.want) {
				t.Errorf("err = %v, want %v", err, tt.want)
			}
			if batches.byTypeBatch != nil {
				t.Error("the batch was created")
			}
		})
	}
}

func TestBookingBatchService_CreateMaintenanceByType(t *testing.T) {
	batches := &mockBookingBatchRepo{}
	svc := newByTypeBatchService(batches, &mockBookingRepo{})
	wholeDay := domain.TypeSlot{SpaceType: domain.SpaceTypePadel}

	batch, created, _, err := svc.CreateMaintenanceByType(context.Background(), 5, wholeDay, true, tomorrow(), tomorrow().AddDate(0, 0, 1), " Pintura ")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(created) != 2 || !batch.AllSpaces || batch.StartTime != nil || batch.EndTime != nil || batch.Reason != "Pintura" {
		t.Errorf("created %d, batch = %+v", len(created), batch)
	}

	batch, _, _, err = svc.CreateMaintenanceByType(context.Background(), 5, padelAt18, false, tomorrow(), tomorrow(), "La 2 pierde agua")
	if err != nil || batch.AllSpaces || *batch.StartTime != "18:00:00" {
		t.Errorf("one space: batch = %+v, err %v", batch, err)
	}
}

func TestBookingBatchService_ByType_InvalidInputCreatesNothing(t *testing.T) {
	notOffered := &mockBookingRepo{getTypePriceFn: func(context.Context, string, *string, *string) (*float64, error) { return nil, nil }}
	halfTime := domain.TypeSlot{SpaceType: domain.SpaceTypePadel, StartTime: "18:00"}

	tests := []struct {
		name   string
		repo   *mockBookingRepo
		slot   domain.TypeSlot
		reason string
		want   error
	}{
		{"no reason", &mockBookingRepo{}, padelAt18, " ", ErrReasonRequired},
		{"unknown type", &mockBookingRepo{}, domain.TypeSlot{SpaceType: "tenis"}, "x", ErrInvalidSpaceType},
		{"start without end", &mockBookingRepo{}, halfTime, "x", ErrInvalidSlotTime},
		{"time not offered", notOffered, padelAt18, "x", ErrTypeSlotNotOffered},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			batches := &mockBookingBatchRepo{}
			_, _, _, err := newByTypeBatchService(batches, tt.repo).CreateMaintenanceByType(
				context.Background(), 5, tt.slot, false, tomorrow(), tomorrow(), tt.reason)
			if !errors.Is(err, tt.want) {
				t.Errorf("err = %v, want %v", err, tt.want)
			}
			if batches.byTypeBatch != nil {
				t.Error("the batch was created")
			}
		})
	}
}

func TestCleanSlotTime(t *testing.T) {
	for in, want := range map[string]string{"10:00": "10:00:00", "10:30:00": "10:30:00", "24:00": "24:00:00", "24:00:00": "24:00:00"} {
		if got, err := cleanSlotTime(in); err != nil || got != want {
			t.Errorf("cleanSlotTime(%q) = %q, %v; want %q", in, got, err, want)
		}
	}
	for _, in := range []string{"", "25:00", "18", "18:00; DROP"} {
		if _, err := cleanSlotTime(in); !errors.Is(err, ErrInvalidSlotTime) {
			t.Errorf("cleanSlotTime(%q): err = %v", in, err)
		}
	}
}
