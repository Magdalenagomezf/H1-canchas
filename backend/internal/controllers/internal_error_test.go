package controllers

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"H1-canchas/internal/domain"
)

// captureLog redirects the standard logger to a buffer for the rest of the test.
func captureLog(t *testing.T) *bytes.Buffer {
	t.Helper()
	var buf bytes.Buffer
	prevOut, prevFlags := log.Writer(), log.Flags()
	log.SetOutput(&buf)
	t.Cleanup(func() {
		log.SetOutput(prevOut)
		log.SetFlags(prevFlags)
	})
	return &buf
}

// assertInternalError checks the 500 answer hides the cause and the log keeps it.
func assertInternalError(t *testing.T, w *httptest.ResponseRecorder, logs *bytes.Buffer, wantRoute, cause string) {
	t.Helper()
	if w.Code != http.StatusInternalServerError {
		t.Fatalf("got %d, want 500", w.Code)
	}
	var body map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("body is not JSON: %v", err)
	}
	if body["error"] != "error interno" {
		t.Errorf("body error = %v, want %q", body["error"], "error interno")
	}
	if strings.Contains(w.Body.String(), cause) {
		t.Errorf("the response leaks the internal error: %s", w.Body.String())
	}
	got := logs.String()
	if !strings.Contains(got, wantRoute) || !strings.Contains(got, cause) {
		t.Errorf("log = %q, want it to name %q and the cause %q", got, wantRoute, cause)
	}
}

// The booking is saved, but reading it back fails: the 500 must log why.
func TestBookingController_CreateManual_LogsTheCauseOfA500(t *testing.T) {
	logs := captureLog(t)
	svc := &mockBookingService{
		createManualFn: func(_ context.Context, _ int64, _, _ int64, _ time.Time, _, _ string) (*domain.Booking, error) {
			return &domain.Booking{ID: 107}, nil
		},
		getByIDFn: func(_ context.Context, _, _ int64, _ string) (*domain.BookingDetail, error) {
			return nil, errors.New("conn reset by peer")
		},
	}
	r := newBookingRouter(svc, 1, domain.RoleReceptionist)
	body, _ := json.Marshal(map[string]any{
		"space_id": 1, "slot_id": 1, "booking_date": "2027-01-15",
		"customer_name": "Matias", "customer_phone": "3511234567",
	})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/bookings/manual", bytes.NewReader(body)))

	assertInternalError(t, w, logs, "POST /bookings/manual", "conn reset by peer")
}

func TestSpaceController_GetAll_LogsTheCauseOfA500(t *testing.T) {
	logs := captureLog(t)
	svc := &mockSpaceService{
		getAllFn: func(_ context.Context) ([]domain.Space, error) {
			return nil, errors.New("pool exhausted")
		},
	}
	w := httptest.NewRecorder()
	newSpaceRouter(svc).ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/spaces", nil))

	assertInternalError(t, w, logs, "GET /spaces", "pool exhausted")
}
