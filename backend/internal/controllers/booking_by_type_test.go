package controllers

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/dto"
	"H1-canchas/internal/service"

	"github.com/gin-gonic/gin"
)

// byTypeCall records what the by-type service methods got.
type byTypeCall struct {
	slot domain.TypeSlot
	all  bool
	err  error
}

func (m *mockBookingService) CreateByType(_ context.Context, _ int64, slot domain.TypeSlot, _ time.Time) (*domain.Booking, error) {
	m.byType.slot = slot
	return &domain.Booking{ID: 1}, m.byType.err
}
func (m *mockBookingService) CreateManualByType(_ context.Context, _ int64, slot domain.TypeSlot, _ time.Time, _, _ string) (*domain.Booking, error) {
	m.byType.slot = slot
	return &domain.Booking{ID: 1}, m.byType.err
}
func (m *mockBookingService) GetTypeAvailability(_ context.Context, _ string, _ time.Time) (*domain.TypeAvailability, error) {
	if m.byType.err != nil {
		return nil, m.byType.err
	}
	return &domain.TypeAvailability{PricePerSlot: ptr(1000.0), Slots: []domain.TypeSlotAvailability{
		{Label: "18:00 - 19:00", StartTime: "18:00:00", EndTime: "19:00:00", Available: true},
	}}, nil
}
func (m *mockBookingBatchService) CreateRecurringByType(_ context.Context, createdBy int64, slot domain.TypeSlot, weekday int, _, _ string, start, end time.Time, _ string) (*domain.BookingBatch, []time.Time, []time.Time, error) {
	m.byType.slot = slot
	if m.recurringFn != nil {
		return m.recurringFn(createdBy, weekday, start, end)
	}
	return &domain.BookingBatch{ID: 9, SpaceType: &slot.SpaceType, StartDate: start, EndDate: end}, nil, nil, m.byType.err
}
func (m *mockBookingBatchService) CreateMaintenanceByType(_ context.Context, _ int64, slot domain.TypeSlot, all bool, start, end time.Time, reason string) (*domain.BookingBatch, []time.Time, []time.Time, error) {
	m.byType.slot, m.byType.all = slot, all
	if m.maintenanceFn != nil {
		return m.maintenanceFn(start, end, reason)
	}
	return &domain.BookingBatch{ID: 9, SpaceType: &slot.SpaceType, AllSpaces: all, StartDate: start, EndDate: end}, nil, nil, m.byType.err
}

func with(base map[string]any, extra map[string]any) map[string]any {
	out := map[string]any{}
	for k, v := range base {
		out[k] = v
	}
	for k, v := range extra {
		out[k] = v
	}
	return out
}

// Every route that books takes a type of space, and rejects a chosen space
// instead of ignoring it.
func TestBookingRoutes_OnlyByType(t *testing.T) {
	dates := map[string]any{"start_date": "2026-06-07", "end_date": "2026-06-21"}
	customer := map[string]any{"customer_name": "Ana", "customer_phone": "3515123456"}
	routes := []struct {
		path string
		base map[string]any
	}{
		{"/bookings", map[string]any{"booking_date": "2026-06-07"}},
		{"/bookings/manual", with(customer, map[string]any{"booking_date": "2026-06-07"})},
		{"/bookings/recurring", with(customer, with(dates, map[string]any{"weekday": 0}))},
		{"/bookings/block", with(dates, map[string]any{"reason": "Pintura", "scope": "one"})},
	}
	byType := map[string]any{"space_type": "cancha_padel", "start_time": "18:00", "end_time": "19:00"}
	wantSlot := domain.TypeSlot{SpaceType: "cancha_padel", StartTime: "18:00", EndTime: "19:00"}

	for _, rt := range routes {
		t.Run(rt.path, func(t *testing.T) {
			bookings, batches := &mockBookingService{getByIDFn: func(context.Context, int64, int64, string) (*domain.BookingDetail, error) {
				return &domain.BookingDetail{ID: 1}, nil
			}}, &mockBookingBatchService{}
			r := newBatchRouter(batches, 42)
			ctrl := NewBookingController(bookings)
			setUser := func(c *gin.Context) { c.Set("user_id", int64(42)) }
			r.POST("/bookings", setUser, ctrl.Create)
			r.POST("/bookings/manual", setUser, ctrl.CreateManual)

			w := doJSON(r, http.MethodPost, rt.path, with(rt.base, byType))
			if w.Code != http.StatusCreated {
				t.Fatalf("by type: got %d: %s", w.Code, w.Body.String())
			}
			if bookings.byType.slot != wantSlot && batches.byType.slot != wantSlot {
				t.Errorf("service got %+v / %+v", bookings.byType.slot, batches.byType.slot)
			}

			for name, extra := range map[string]map[string]any{
				"nothing":        {},
				"only a space":   {"space_id": 3, "slot_id": 7},
				"type and space": with(byType, map[string]any{"space_id": 3}),
				"type and slot":  with(byType, map[string]any{"slot_id": 7}),
				"times, no type": {"start_time": "18:00", "end_time": "19:00"},
			} {
				bookings.byType.slot, batches.byType.slot = domain.TypeSlot{}, domain.TypeSlot{}
				if w := doJSON(r, http.MethodPost, rt.path, with(rt.base, extra)); w.Code != http.StatusBadRequest {
					t.Errorf("%s: got %d, want 400: %s", name, w.Code, w.Body.String())
				}
				if none := (domain.TypeSlot{}); bookings.byType.slot != none || batches.byType.slot != none {
					t.Errorf("%s: the service was called", name)
				}
			}

			for err, want := range map[error]int{
				service.ErrInvalidSpaceType:   http.StatusBadRequest,
				service.ErrInvalidSlotTime:    http.StatusBadRequest,
				service.ErrTypeSlotNotOffered: http.StatusBadRequest,
			} {
				bookings.byType.err, batches.byType.err = err, err
				if w := doJSON(r, http.MethodPost, rt.path, with(rt.base, byType)); w.Code != want {
					t.Errorf("%v: got %d, want %d", err, w.Code, want)
				}
			}
		})
	}
}

func TestBookingBatchController_CreateBlock_Scope(t *testing.T) {
	base := map[string]any{"space_type": "cancha_padel", "start_date": "2026-06-07", "end_date": "2026-06-07", "reason": "Pintura"}

	for scope, wantAll := range map[string]bool{"one": false, "all": true} {
		svc := &mockBookingBatchService{}
		w := doJSON(newBatchRouter(svc, 42), http.MethodPost, "/bookings/block", with(base, map[string]any{"scope": scope}))
		var resp dto.CreateBatchResponse
		if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil || w.Code != http.StatusCreated {
			t.Fatalf("%s: got %d: %s", scope, w.Code, w.Body.String())
		}
		if svc.byType.all != wantAll || resp.Batch.AllSpaces != wantAll || !resp.Batch.ByType || resp.Batch.Space.Type != "cancha_padel" {
			t.Errorf("%s: service all=%v, response %+v", scope, svc.byType.all, resp.Batch)
		}
	}

	for name, extra := range map[string]map[string]any{
		"missing": {}, "unknown": {"scope": "some"},
	} {
		if w := doJSON(newBatchRouter(&mockBookingBatchService{}, 42), http.MethodPost, "/bookings/block", with(base, extra)); w.Code != http.StatusBadRequest {
			t.Errorf("%s scope: got %d, want 400", name, w.Code)
		}
	}
}

func TestBookingController_Availability(t *testing.T) {
	svc := &mockBookingService{}
	r := gin.New()
	r.GET("/availability", NewBookingController(svc).Availability)

	w := doJSON(r, http.MethodGet, "/availability?type=cancha_padel&date=2026-06-07", nil)
	want := `{"space_type":"cancha_padel","date":"2026-06-07","price_per_slot":1000,` +
		`"slots":[{"label":"18:00 - 19:00","start_time":"18:00:00","end_time":"19:00:00","available":true}]}`
	// The exact body: nothing in it may tell how many spaces there are.
	if w.Code != http.StatusOK || strings.TrimSpace(w.Body.String()) != want {
		t.Errorf("got %d: %s", w.Code, w.Body.String())
	}

	if w := doJSON(r, http.MethodGet, "/availability?type=cancha_padel", nil); w.Code != http.StatusBadRequest {
		t.Errorf("no date: got %d, want 400", w.Code)
	}
	svc.byType.err = service.ErrInvalidSpaceType
	if w := doJSON(r, http.MethodGet, "/availability?type=tenis&date=2026-06-07", nil); w.Code != http.StatusBadRequest {
		t.Errorf("unknown type: got %d, want 400", w.Code)
	}
}
