package controllers

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"testing"
	"time"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/dto"
	"H1-canchas/internal/service"

	"github.com/gin-gonic/gin"
)

// mockBookingBatchService implements bookingBatchServiceI for controller tests.
type mockBookingBatchService struct {
	byType byTypeCall // type_target_test.go

	recurringFn func(ctx context.Context, createdBy, spaceID, slotID int64, weekday int,
		customerName, customerPhone string, startDate, endDate time.Time, note string,
	) (*domain.BookingBatch, []time.Time, []time.Time, error)
	maintenanceFn func(ctx context.Context, createdBy, spaceID int64, slotID *int64,
		startDate, endDate time.Time, reason string,
	) (*domain.BookingBatch, []time.Time, []time.Time, error)
	cancelFn func(ctx context.Context, batchID int64) error
	getAllFn func(ctx context.Context, batchType *string) ([]domain.BookingBatchDetail, error)
}

func (m *mockBookingBatchService) CreateRecurringTeacherBatch(
	ctx context.Context, createdBy int64, spaceID, slotID int64, weekday int,
	customerName, customerPhone string, startDate, endDate time.Time, note string,
) (*domain.BookingBatch, []time.Time, []time.Time, error) {
	return m.recurringFn(ctx, createdBy, spaceID, slotID, weekday, customerName, customerPhone, startDate, endDate, note)
}

func (m *mockBookingBatchService) CreateMaintenanceBatch(
	ctx context.Context, createdBy int64, spaceID int64, slotID *int64,
	startDate, endDate time.Time, reason string,
) (*domain.BookingBatch, []time.Time, []time.Time, error) {
	return m.maintenanceFn(ctx, createdBy, spaceID, slotID, startDate, endDate, reason)
}

func (m *mockBookingBatchService) CancelBatch(ctx context.Context, batchID int64) error {
	if m.cancelFn != nil {
		return m.cancelFn(ctx, batchID)
	}
	return nil
}

func (m *mockBookingBatchService) GetAll(ctx context.Context, batchType *string) ([]domain.BookingBatchDetail, error) {
	if m.getAllFn != nil {
		return m.getAllFn(ctx, batchType)
	}
	return nil, nil
}

// newBatchRouter mounts the batch routes; userID > 0 plays the part of the Auth middleware.
func newBatchRouter(svc bookingBatchServiceI, userID int64) *gin.Engine {
	r := gin.New()
	r.Use(func(c *gin.Context) {
		if userID > 0 {
			c.Set("user_id", userID)
		}
		c.Next()
	})
	ctrl := NewBookingBatchController(svc)
	r.POST("/bookings/recurring", ctrl.CreateRecurring)
	r.POST("/bookings/block", ctrl.CreateBlock)
	r.GET("/bookings/batches", ctrl.GetAll)
	r.PATCH("/bookings/batches/:id/cancel", ctrl.Cancel)
	return r
}

func day(s string) time.Time {
	t, _ := time.Parse("2006-01-02", s)
	return t
}

func validRecurringBody() map[string]any {
	return map[string]any{
		"space_id": 3, "slot_id": 7, "weekday": 0,
		"customer_name": "Prof. Ana", "customer_phone": "+5493511234567",
		"start_date": "2026-06-07", "end_date": "2026-06-21", "note": "clases",
	}
}

// --- CreateRecurring ---

func TestBookingBatchController_CreateRecurring_Created(t *testing.T) {
	weekday := 0
	var gotCreatedBy, gotSpace, gotSlot int64
	var gotWeekday int
	var gotStart, gotEnd time.Time
	svc := &mockBookingBatchService{
		recurringFn: func(_ context.Context, createdBy, spaceID, slotID int64, wd int,
			_, _ string, start, end time.Time, _ string,
		) (*domain.BookingBatch, []time.Time, []time.Time, error) {
			gotCreatedBy, gotSpace, gotSlot, gotWeekday, gotStart, gotEnd = createdBy, spaceID, slotID, wd, start, end
			batch := &domain.BookingBatch{
				ID: 9, Type: domain.BatchTypeRecurringTeacher, Weekday: &weekday,
				StartDate: start, EndDate: end, Status: domain.BatchStatusActive,
			}
			return batch, []time.Time{day("2026-06-07"), day("2026-06-21")}, []time.Time{day("2026-06-14")}, nil
		},
	}

	w := doJSON(newBatchRouter(svc, 42), http.MethodPost, "/bookings/recurring", validRecurringBody())

	if w.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201: %s", w.Code, w.Body.String())
	}
	// Weekday 0 (Sunday) is valid: the pointer in the DTO must not treat it as missing.
	if gotCreatedBy != 42 || gotSpace != 3 || gotSlot != 7 || gotWeekday != 0 {
		t.Errorf("service got createdBy=%d space=%d slot=%d weekday=%d", gotCreatedBy, gotSpace, gotSlot, gotWeekday)
	}
	if !gotStart.Equal(day("2026-06-07")) || !gotEnd.Equal(day("2026-06-21")) {
		t.Errorf("service got dates %v..%v", gotStart, gotEnd)
	}
	var resp dto.CreateBatchResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if resp.Batch.ID != 9 || resp.Batch.Space.ID != 3 || resp.Batch.Slot == nil || resp.Batch.Slot.ID != 7 {
		t.Errorf("unexpected batch: %+v", resp.Batch)
	}
	if resp.Batch.StartDate != "2026-06-07" || resp.Batch.EndDate != "2026-06-21" {
		t.Errorf("unexpected range: %s..%s", resp.Batch.StartDate, resp.Batch.EndDate)
	}
	if len(resp.CreatedDates) != 2 || resp.CreatedDates[0] != "2026-06-07" || resp.CreatedDates[1] != "2026-06-21" {
		t.Errorf("created_dates = %v", resp.CreatedDates)
	}
	if len(resp.SkippedDates) != 1 || resp.SkippedDates[0] != "2026-06-14" {
		t.Errorf("skipped_dates = %v", resp.SkippedDates)
	}
}

func TestBookingBatchController_CreateRecurring_RejectedBeforeTheService(t *testing.T) {
	missingWeekday := validRecurringBody()
	delete(missingWeekday, "weekday")
	badStart := validRecurringBody()
	badStart["start_date"] = "07/06/2026"
	badEnd := validRecurringBody()
	badEnd["end_date"] = "2026-13-40"

	cases := []struct {
		name   string
		body   any
		userID int64
		want   int
	}{
		{"missing weekday", missingWeekday, 42, http.StatusBadRequest},
		{"bad start date", badStart, 42, http.StatusBadRequest},
		{"bad end date", badEnd, 42, http.StatusBadRequest},
		{"no user in the token", validRecurringBody(), 0, http.StatusUnauthorized},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			called := false
			svc := &mockBookingBatchService{
				recurringFn: func(context.Context, int64, int64, int64, int, string, string, time.Time, time.Time, string,
				) (*domain.BookingBatch, []time.Time, []time.Time, error) {
					called = true
					return nil, nil, nil, nil
				},
			}
			w := doJSON(newBatchRouter(svc, tc.userID), http.MethodPost, "/bookings/recurring", tc.body)
			if w.Code != tc.want {
				t.Errorf("got %d, want %d", w.Code, tc.want)
			}
			if called {
				t.Error("service must not be called")
			}
		})
	}
}

// --- CreateBlock ---

func TestBookingBatchController_CreateBlock_WholeSpace(t *testing.T) {
	var gotSlot *int64
	gotSlotSet := false
	var gotReason string
	svc := &mockBookingBatchService{
		maintenanceFn: func(_ context.Context, _, _ int64, slotID *int64, start, end time.Time, reason string,
		) (*domain.BookingBatch, []time.Time, []time.Time, error) {
			gotSlot, gotSlotSet, gotReason = slotID, true, reason
			batch := &domain.BookingBatch{ID: 5, Type: domain.BatchTypeMaintenance, StartDate: start, EndDate: end}
			return batch, []time.Time{start}, nil, nil
		},
	}
	body := map[string]any{"space_id": 3, "start_date": "2026-06-07", "end_date": "2026-06-07", "reason": "pintura"}

	w := doJSON(newBatchRouter(svc, 42), http.MethodPost, "/bookings/block", body)

	if w.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201: %s", w.Code, w.Body.String())
	}
	if !gotSlotSet || gotSlot != nil || gotReason != "pintura" {
		t.Errorf("service got slot=%v reason=%q", gotSlot, gotReason)
	}
	var resp dto.CreateBatchResponse
	json.Unmarshal(w.Body.Bytes(), &resp)
	if resp.Batch.Slot != nil {
		t.Errorf("a whole-space block has no slot, got %+v", resp.Batch.Slot)
	}
	if resp.Batch.Type != domain.BatchTypeMaintenance || len(resp.CreatedDates) != 1 || len(resp.SkippedDates) != 0 {
		t.Errorf("unexpected response: %+v", resp)
	}
}

func TestBookingBatchController_CreateBlock_RejectedBeforeTheService(t *testing.T) {
	cases := []struct {
		name   string
		body   any
		userID int64
		want   int
	}{
		{"missing reason", map[string]any{"space_id": 3, "start_date": "2026-06-07", "end_date": "2026-06-07"}, 42, http.StatusBadRequest},
		{"bad date", map[string]any{"space_id": 3, "start_date": "mañana", "end_date": "2026-06-07", "reason": "x"}, 42, http.StatusBadRequest},
		{"no user in the token", map[string]any{"space_id": 3, "start_date": "2026-06-07", "end_date": "2026-06-07", "reason": "x"}, 0, http.StatusUnauthorized},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			called := false
			svc := &mockBookingBatchService{
				maintenanceFn: func(context.Context, int64, int64, *int64, time.Time, time.Time, string,
				) (*domain.BookingBatch, []time.Time, []time.Time, error) {
					called = true
					return nil, nil, nil, nil
				},
			}
			w := doJSON(newBatchRouter(svc, tc.userID), http.MethodPost, "/bookings/block", tc.body)
			if w.Code != tc.want {
				t.Errorf("got %d, want %d", w.Code, tc.want)
			}
			if called {
				t.Error("service must not be called")
			}
		})
	}
}

// --- Error mapping (shared by every batch endpoint) ---

func TestBookingBatchController_ServiceErrorsMapToStatus(t *testing.T) {
	cases := []struct {
		err  error
		want int
	}{
		{service.ErrNameRequired, http.StatusBadRequest},
		{service.ErrPhoneRequired, http.StatusBadRequest},
		{service.ErrInvalidPhone, http.StatusBadRequest},
		{service.ErrReasonRequired, http.StatusBadRequest},
		{service.ErrInvalidWeekday, http.StatusBadRequest},
		{service.ErrInvalidDateRange, http.StatusBadRequest},
		{service.ErrDateRangeTooLong, http.StatusBadRequest},
		{service.ErrInvalidBookingDate, http.StatusBadRequest},
		{service.ErrSlotDoesNotBelong, http.StatusBadRequest},
		{service.ErrNotFound, http.StatusNotFound},
		{service.ErrBatchNotFound, http.StatusNotFound},
		{service.ErrBatchAlreadyCancelled, http.StatusConflict},
		{errors.New("db down"), http.StatusInternalServerError},
	}
	for _, tc := range cases {
		t.Run(tc.err.Error(), func(t *testing.T) {
			svc := &mockBookingBatchService{
				recurringFn: func(context.Context, int64, int64, int64, int, string, string, time.Time, time.Time, string,
				) (*domain.BookingBatch, []time.Time, []time.Time, error) {
					return nil, nil, nil, tc.err
				},
			}
			w := doJSON(newBatchRouter(svc, 42), http.MethodPost, "/bookings/recurring", validRecurringBody())
			if w.Code != tc.want {
				t.Errorf("got %d, want %d", w.Code, tc.want)
			}
			var resp map[string]string
			json.Unmarshal(w.Body.Bytes(), &resp)
			// Internal errors never leak their detail to the client.
			if tc.want == http.StatusInternalServerError && resp["error"] != "error interno" {
				t.Errorf("500 body = %q, want \"error interno\"", resp["error"])
			}
			if tc.want != http.StatusInternalServerError && resp["error"] != tc.err.Error() {
				t.Errorf("body = %q, want %q", resp["error"], tc.err.Error())
			}
		})
	}
}

// --- GetAll ---

func TestBookingBatchController_GetAll_PassesTheTypeFilter(t *testing.T) {
	cases := []struct {
		path string
		want *string
	}{
		{"/bookings/batches", nil},
		{"/bookings/batches?type=maintenance", ptr(domain.BatchTypeMaintenance)},
	}
	for _, tc := range cases {
		t.Run(tc.path, func(t *testing.T) {
			var got *string
			svc := &mockBookingBatchService{
				getAllFn: func(_ context.Context, batchType *string) ([]domain.BookingBatchDetail, error) {
					got = batchType
					return nil, nil
				},
			}
			w := doJSON(newBatchRouter(svc, 42), http.MethodGet, tc.path, nil)
			if w.Code != http.StatusOK {
				t.Fatalf("got %d, want 200", w.Code)
			}
			if (got == nil) != (tc.want == nil) || (got != nil && *got != *tc.want) {
				t.Errorf("filter = %v, want %v", got, tc.want)
			}
			// An empty result is an empty JSON list, never null.
			if w.Body.String() != "[]" {
				t.Errorf("body = %s, want []", w.Body.String())
			}
		})
	}
}

func TestBookingBatchController_GetAll_ReturnsDetails(t *testing.T) {
	slotID := int64(7)
	label := "18:00"
	svc := &mockBookingBatchService{
		getAllFn: func(context.Context, *string) ([]domain.BookingBatchDetail, error) {
			return []domain.BookingBatchDetail{
				{ID: 1, Type: domain.BatchTypeRecurringTeacher, SpaceID: ptr(int64(3)), SpaceName: ptr("Cancha 1"), SlotID: &slotID, SlotLabel: &label},
				{ID: 2, Type: domain.BatchTypeMaintenance, SpaceID: ptr(int64(4)), SpaceName: ptr("Quincho")},
			}, nil
		},
	}
	w := doJSON(newBatchRouter(svc, 42), http.MethodGet, "/bookings/batches", nil)

	var resp []dto.BatchResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil || len(resp) != 2 {
		t.Fatalf("got %s", w.Body.String())
	}
	if resp[0].Space.Name != "Cancha 1" || resp[0].Slot == nil || resp[0].Slot.Label != "18:00" {
		t.Errorf("first batch = %+v", resp[0])
	}
	if resp[1].Slot != nil {
		t.Errorf("second batch has no slot, got %+v", resp[1].Slot)
	}
}

func TestBookingBatchController_GetAll_ServiceError(t *testing.T) {
	svc := &mockBookingBatchService{
		getAllFn: func(context.Context, *string) ([]domain.BookingBatchDetail, error) {
			return nil, errors.New("db down")
		},
	}
	w := doJSON(newBatchRouter(svc, 42), http.MethodGet, "/bookings/batches", nil)
	if w.Code != http.StatusInternalServerError {
		t.Errorf("got %d, want 500", w.Code)
	}
}

// --- Cancel ---

func TestBookingBatchController_Cancel(t *testing.T) {
	cases := []struct {
		name     string
		path     string
		err      error
		want     int
		wantCall bool
	}{
		{"cancelled", "/bookings/batches/12/cancel", nil, http.StatusOK, true},
		{"invalid id", "/bookings/batches/abc/cancel", nil, http.StatusBadRequest, false},
		{"not found", "/bookings/batches/12/cancel", service.ErrBatchNotFound, http.StatusNotFound, true},
		{"already cancelled", "/bookings/batches/12/cancel", service.ErrBatchAlreadyCancelled, http.StatusConflict, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var gotID int64
			called := false
			svc := &mockBookingBatchService{
				cancelFn: func(_ context.Context, id int64) error {
					called, gotID = true, id
					return tc.err
				},
			}
			w := doJSON(newBatchRouter(svc, 42), http.MethodPatch, tc.path, nil)
			if w.Code != tc.want {
				t.Errorf("got %d, want %d", w.Code, tc.want)
			}
			if called != tc.wantCall || (called && gotID != 12) {
				t.Errorf("called=%v id=%d", called, gotID)
			}
		})
	}
}
