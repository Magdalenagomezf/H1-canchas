package controllers

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/service"

	"github.com/gin-gonic/gin"
)

type mockCashCloseService struct {
	getDayFn func(ctx context.Context, day string) (*service.CashDay, error)
	closeFn  func(ctx context.Context, day string, countedCash float64, notes *string, closedBy int64) (*service.CashDay, error)
	recountFn func(ctx context.Context, day string, countedCash float64, reason string, adminID int64) (*service.CashDay, error)
}

func (m *mockCashCloseService) GetDay(ctx context.Context, day string) (*service.CashDay, error) {
	if m.getDayFn != nil {
		return m.getDayFn(ctx, day)
	}
	return &service.CashDay{Date: day}, nil
}

func (m *mockCashCloseService) Close(ctx context.Context, day string, countedCash float64, notes *string, closedBy int64) (*service.CashDay, error) {
	return m.closeFn(ctx, day, countedCash, notes, closedBy)
}

func newCashCloseRouter(svc cashCloseServiceI) *gin.Engine {
	r := gin.New()
	r.Use(withAuth(42, domain.RoleReceptionist))
	ctrl := NewCashCloseController(svc)
	r.GET("/admin/cash-close", ctrl.GetDay)
	r.POST("/admin/cash-close", ctrl.Close)
	return r
}

func postClose(r *gin.Engine, body map[string]any) *httptest.ResponseRecorder {
	raw, _ := json.Marshal(body)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/admin/cash-close", bytes.NewReader(raw)))
	return w
}

func TestCashCloseController_GetDay_OpenDayHasNullClose(t *testing.T) {
	var gotDay string
	r := newCashCloseRouter(&mockCashCloseService{getDayFn: func(_ context.Context, day string) (*service.CashDay, error) {
		gotDay = day
		return &service.CashDay{Date: day, Totals: []domain.MethodTotal{{Method: domain.PaymentMethodCash, Total: 1000, Count: 1}}}, nil
	}})

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/admin/cash-close?date=2026-12-10", nil))

	if w.Code != http.StatusOK {
		t.Fatalf("got %d, want 200 (body=%s)", w.Code, w.Body.String())
	}
	if gotDay != "2026-12-10" {
		t.Errorf("service got day %q", gotDay)
	}
	var resp map[string]any
	_ = json.Unmarshal(w.Body.Bytes(), &resp)
	if resp["close"] != nil {
		t.Errorf("close: got %v, want null", resp["close"])
	}
	totals := resp["totals"].([]any)
	first := totals[0].(map[string]any)
	if first["method"] != "efectivo" || first["total"] != 1000.0 || first["count"] != 1.0 {
		t.Errorf("unexpected totals: %v", totals)
	}
}

func TestCashCloseController_GetDay_InvalidDateIs400(t *testing.T) {
	r := newCashCloseRouter(&mockCashCloseService{getDayFn: func(_ context.Context, _ string) (*service.CashDay, error) {
		return nil, service.ErrInvalidCloseDate
	}})

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/admin/cash-close", nil))

	if w.Code != http.StatusBadRequest {
		t.Fatalf("got %d, want 400", w.Code)
	}
}

func TestCashCloseController_Close_ClosesAsTheLoggedInStaff(t *testing.T) {
	var gotClosedBy int64
	var gotCounted float64
	r := newCashCloseRouter(&mockCashCloseService{closeFn: func(_ context.Context, day string, counted float64, _ *string, closedBy int64) (*service.CashDay, error) {
		gotClosedBy, gotCounted = closedBy, counted
		return &service.CashDay{Date: day, Close: &domain.CashClose{
			ExpectedCash: 1500, CountedCash: counted, ClosedBy: closedBy, ClosedByName: "Recepción",
		}}, nil
	}})

	w := postClose(r, map[string]any{"date": "2026-12-14", "counted_cash": 1450, "closed_by": 1})

	if w.Code != http.StatusCreated {
		t.Fatalf("got %d, want 201 (body=%s)", w.Code, w.Body.String())
	}
	if gotClosedBy != 42 || gotCounted != 1450 {
		t.Errorf("service got closedBy=%d counted=%v", gotClosedBy, gotCounted)
	}
	var resp map[string]any
	_ = json.Unmarshal(w.Body.Bytes(), &resp)
	close := resp["close"].(map[string]any)
	if close["cash_difference"] != -50.0 || close["closed_by_name"] != "Recepción" {
		t.Errorf("unexpected close: %v", close)
	}
}

func TestCashCloseController_Close_ZeroCountedCashIsAccepted(t *testing.T) {
	called := false
	r := newCashCloseRouter(&mockCashCloseService{closeFn: func(_ context.Context, day string, _ float64, _ *string, _ int64) (*service.CashDay, error) {
		called = true
		return &service.CashDay{Date: day, Close: &domain.CashClose{}}, nil
	}})

	w := postClose(r, map[string]any{"date": "2026-12-14", "counted_cash": 0})

	if w.Code != http.StatusCreated || !called {
		t.Fatalf("got %d (called=%v), want 201", w.Code, called)
	}
}

func TestCashCloseController_Close_MissingCountedCashIs400(t *testing.T) {
	r := newCashCloseRouter(&mockCashCloseService{})

	w := postClose(r, map[string]any{"date": "2026-12-14"})

	if w.Code != http.StatusBadRequest {
		t.Fatalf("got %d, want 400", w.Code)
	}
}

func TestCashCloseController_Close_ErrorMapping(t *testing.T) {
	cases := []struct {
		err  error
		want int
	}{
		{service.ErrDayAlreadyClosed, http.StatusConflict},
		{service.ErrCloseDateInFuture, http.StatusBadRequest},
		{service.ErrInvalidCountedCash, http.StatusBadRequest},
		{service.ErrCloseNotesTooLong, http.StatusBadRequest},
		{context.DeadlineExceeded, http.StatusInternalServerError},
	}
	for _, tc := range cases {
		r := newCashCloseRouter(&mockCashCloseService{closeFn: func(context.Context, string, float64, *string, int64) (*service.CashDay, error) {
			return nil, tc.err
		}})

		w := postClose(r, map[string]any{"date": "2026-12-14", "counted_cash": 10})

		if w.Code != tc.want {
			t.Errorf("%v: got %d, want %d", tc.err, w.Code, tc.want)
		}
	}
}

func (m *mockCashCloseService) Recount(ctx context.Context, day string, countedCash float64, reason string, adminID int64) (*service.CashDay, error) {
	return m.recountFn(ctx, day, countedCash, reason, adminID)
}

func TestCashCloseController_GetDay_ListsTheCorrections(t *testing.T) {
	booking := int64(9)
	r := newCashCloseRouter(&mockCashCloseService{getDayFn: func(_ context.Context, day string) (*service.CashDay, error) {
		return &service.CashDay{Date: day, Close: &domain.CashClose{ExpectedCash: 150, CountedCash: 150}, Corrections: []domain.CashCloseCorrection{{
			Kind: domain.CorrectionKindCollect, BookingID: &booking, Detail: "Cobro", Reason: "se olvidó",
			Before: domain.CloseAmounts{}, After: domain.CloseAmounts{ExpectedCash: 150},
			CorrectedBy: 1, CorrectedByName: "Admin",
		}}}, nil
	}})

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/admin/cash-close?date=2026-12-10", nil))

	var resp struct {
		Close struct {
			Corrections []map[string]any `json:"corrections"`
		} `json:"close"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &resp)
	if len(resp.Close.Corrections) != 1 {
		t.Fatalf("corrections: %s", w.Body.String())
	}
	c := resp.Close.Corrections[0]
	after := c["after"].(map[string]any)
	if c["kind"] != "collect" || c["booking_id"] != 9.0 || c["reason"] != "se olvidó" ||
		c["corrected_by_name"] != "Admin" || after["expected_cash"] != 150.0 {
		t.Errorf("unexpected correction: %v", c)
	}
}

func newRecountRouter(svc cashCloseServiceI) *gin.Engine {
	r := gin.New()
	r.Use(withAuth(1, domain.RoleAdmin))
	r.PATCH("/admin/cash-close", NewCashCloseController(svc).Recount)
	return r
}

func patchRecount(r *gin.Engine, body map[string]any) *httptest.ResponseRecorder {
	raw, _ := json.Marshal(body)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPatch, "/admin/cash-close", bytes.NewReader(raw)))
	return w
}

func TestCashCloseController_Recount_PassesTheAdminAndReason(t *testing.T) {
	var gotAdmin int64
	var gotReason string
	r := newRecountRouter(&mockCashCloseService{recountFn: func(_ context.Context, day string, counted float64, reason string, adminID int64) (*service.CashDay, error) {
		gotAdmin, gotReason = adminID, reason
		return &service.CashDay{Date: day, Close: &domain.CashClose{CountedCash: counted}}, nil
	}})

	w := patchRecount(r, map[string]any{"date": "2026-12-13", "counted_cash": 1500, "reason": "recontamos"})

	if w.Code != http.StatusOK || gotAdmin != 1 || gotReason != "recontamos" {
		t.Fatalf("got %d admin=%d reason=%q (body=%s)", w.Code, gotAdmin, gotReason, w.Body.String())
	}
}

func TestCashCloseController_Recount_ErrorMapping(t *testing.T) {
	cases := []struct {
		err  error
		want int
		code string
	}{
		{service.ErrNotFound, http.StatusNotFound, ""},
		{service.ErrCorrectionReasonRequired, http.StatusBadRequest, "correction_reason_required"},
		{service.ErrCorrectionReasonTooLong, http.StatusBadRequest, ""},
		{service.ErrInvalidCountedCash, http.StatusBadRequest, ""},
	}
	for _, tc := range cases {
		r := newRecountRouter(&mockCashCloseService{recountFn: func(context.Context, string, float64, string, int64) (*service.CashDay, error) {
			return nil, tc.err
		}})

		w := patchRecount(r, map[string]any{"date": "2026-12-13", "counted_cash": 10, "reason": "x"})

		var resp map[string]any
		_ = json.Unmarshal(w.Body.Bytes(), &resp)
		if w.Code != tc.want || (tc.code != "" && resp["code"] != tc.code) {
			t.Errorf("%v: got %d %v, want %d %q", tc.err, w.Code, resp, tc.want, tc.code)
		}
	}
}
