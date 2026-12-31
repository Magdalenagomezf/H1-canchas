package controllers

import (
	"bytes"
	"context"
	"errors"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/service"

	"github.com/gin-gonic/gin"
)

// mockSpaceService implements spaceServiceI for controller tests.
type mockSpaceService struct {
	createFn     func(ctx context.Context, name, spaceType string, description *string, pricePerSlot *float64) (int64, error)
	getAllFn      func(ctx context.Context) ([]domain.Space, error)
	getByIDFn    func(ctx context.Context, id int64) (*domain.Space, error)
	getSlotsFn   func(ctx context.Context, spaceID int64, date string) ([]domain.SpaceSlot, error)
	createSlotFn func(ctx context.Context, spaceID int64, label string, description *string, startTime, endTime *string) (int64, error)
	updateFn     func(ctx context.Context, id int64, name string, description *string, pricePerSlot *float64) error
	deactivateFn func(ctx context.Context, id int64) error
	hardDeleteFn func(ctx context.Context, id int64) error
	getTypesFn func(ctx context.Context) ([]string, error)
	setPriceFn   func(ctx context.Context, spaceType string, price float64) error
}

func (m *mockSpaceService) Create(ctx context.Context, name, spaceType string, description *string, pricePerSlot *float64) (int64, error) {
	if m.createFn != nil {
		return m.createFn(ctx, name, spaceType, description, pricePerSlot)
	}
	return 1, nil
}
func (m *mockSpaceService) GetAll(ctx context.Context) ([]domain.Space, error) {
	if m.getAllFn != nil {
		return m.getAllFn(ctx)
	}
	return nil, nil
}
func (m *mockSpaceService) GetTypes(ctx context.Context) ([]string, error) {
	if m.getTypesFn != nil {
		return m.getTypesFn(ctx)
	}
	return []string{}, nil
}
func (m *mockSpaceService) GetByID(ctx context.Context, id int64) (*domain.Space, error) {
	if m.getByIDFn != nil {
		return m.getByIDFn(ctx, id)
	}
	return nil, nil
}
func (m *mockSpaceService) GetSlots(ctx context.Context, spaceID int64, date string) ([]domain.SpaceSlot, error) {
	if m.getSlotsFn != nil {
		return m.getSlotsFn(ctx, spaceID, date)
	}
	return nil, nil
}
func (m *mockSpaceService) CreateSlot(ctx context.Context, spaceID int64, label string, description *string, startTime, endTime *string) (int64, error) {
	if m.createSlotFn != nil {
		return m.createSlotFn(ctx, spaceID, label, description, startTime, endTime)
	}
	return 1, nil
}
func (m *mockSpaceService) Update(ctx context.Context, id int64, name string, description *string, pricePerSlot *float64) error {
	if m.updateFn != nil {
		return m.updateFn(ctx, id, name, description, pricePerSlot)
	}
	return nil
}
func (m *mockSpaceService) Deactivate(ctx context.Context, id int64) error {
	if m.deactivateFn != nil {
		return m.deactivateFn(ctx, id)
	}
	return nil
}

func (m *mockSpaceService) HardDelete(ctx context.Context, id int64) error {
	if m.hardDeleteFn != nil {
		return m.hardDeleteFn(ctx, id)
	}
	return nil
}

func (m *mockSpaceService) SetTypePrice(ctx context.Context, spaceType string, price float64) error {
	if m.setPriceFn != nil {
		return m.setPriceFn(ctx, spaceType, price)
	}
	return nil
}

func newSpaceRouter(svc spaceServiceI) *gin.Engine {
	r := gin.New()
	ctrl := NewSpaceController(svc)
	r.GET("/spaces", ctrl.GetAll)
	r.GET("/space-types", ctrl.GetTypes)
	r.GET("/spaces/:id", ctrl.GetByID)
	r.GET("/spaces/:id/slots", ctrl.GetSlots)
	r.POST("/spaces", ctrl.Create)
	r.DELETE("/spaces/:id", ctrl.Deactivate)
	r.PUT("/spaces/:id", ctrl.Update)
	r.PUT("/prices/:type", ctrl.SetTypePrice)
	return r
}

// --- GetAll ---

func TestSpaceController_GetAll_ReturnsEmptyList(t *testing.T) {
	r := newSpaceRouter(&mockSpaceService{})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/spaces", nil))
	if w.Code != http.StatusOK {
		t.Errorf("got %d, want 200", w.Code)
	}
	var resp []any
	json.Unmarshal(w.Body.Bytes(), &resp)
	if len(resp) != 0 {
		t.Errorf("expected empty list, got %v", resp)
	}
}

func TestSpaceController_GetAll_ReturnsList(t *testing.T) {
	svc := &mockSpaceService{
		getAllFn: func(_ context.Context) ([]domain.Space, error) {
			return []domain.Space{{ID: 1, Name: "Cancha 1"}, {ID: 2, Name: "Cancha 2"}}, nil
		},
	}
	r := newSpaceRouter(svc)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/spaces", nil))
	if w.Code != http.StatusOK {
		t.Errorf("got %d, want 200", w.Code)
	}
	var resp []any
	json.Unmarshal(w.Body.Bytes(), &resp)
	if len(resp) != 2 {
		t.Errorf("got %d items, want 2", len(resp))
	}
}

// --- GetByID ---

func TestSpaceController_GetByID_InvalidID(t *testing.T) {
	r := newSpaceRouter(&mockSpaceService{})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/spaces/abc", nil))
	if w.Code != http.StatusBadRequest {
		t.Errorf("got %d, want 400", w.Code)
	}
}

func TestSpaceController_GetByID_NotFound(t *testing.T) {
	svc := &mockSpaceService{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Space, error) {
			return nil, service.ErrNotFound
		},
	}
	r := newSpaceRouter(svc)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/spaces/99", nil))
	if w.Code != http.StatusNotFound {
		t.Errorf("got %d, want 404", w.Code)
	}
}

func TestSpaceController_GetByID_Success(t *testing.T) {
	svc := &mockSpaceService{
		getByIDFn: func(_ context.Context, _ int64) (*domain.Space, error) {
			return &domain.Space{ID: 1, Name: "Cancha Padel", Type: domain.SpaceTypePadel, IsActive: true}, nil
		},
	}
	r := newSpaceRouter(svc)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/spaces/1", nil))
	if w.Code != http.StatusOK {
		t.Errorf("got %d, want 200", w.Code)
	}
	var resp map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	if resp["name"] != "Cancha Padel" {
		t.Errorf("expected name %q, got %v", "Cancha Padel", resp["name"])
	}
}

// --- Create ---

func TestSpaceController_Create_InvalidJSON(t *testing.T) {
	r := newSpaceRouter(&mockSpaceService{})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/spaces", bytes.NewBufferString(`{bad}`)))
	if w.Code != http.StatusBadRequest {
		t.Errorf("got %d, want 400", w.Code)
	}
}

func TestSpaceController_Create_ValidationError(t *testing.T) {
	svc := &mockSpaceService{
		createFn: func(_ context.Context, _, _ string, _ *string, _ *float64) (int64, error) {
			return 0, service.ErrInvalidSpaceType
		},
	}
	r := newSpaceRouter(svc)
	body, _ := json.Marshal(map[string]any{"name": "X", "type": "invalido", "price_per_slot": 100.0})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/spaces", bytes.NewReader(body)))
	if w.Code != http.StatusBadRequest {
		t.Errorf("got %d, want 400", w.Code)
	}
}

func TestSpaceController_Create_Success(t *testing.T) {
	svc := &mockSpaceService{
		createFn: func(_ context.Context, _, _ string, _ *string, _ *float64) (int64, error) {
			return 7, nil
		},
	}
	r := newSpaceRouter(svc)
	body, _ := json.Marshal(map[string]any{"name": "Cancha", "type": "padel", "price_per_slot": 1500.0})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/spaces", bytes.NewReader(body)))
	if w.Code != http.StatusCreated {
		t.Errorf("got %d, want 201", w.Code)
	}
	var resp map[string]any
	json.Unmarshal(w.Body.Bytes(), &resp)
	if resp["id"] != float64(7) {
		t.Errorf("expected id 7, got %v", resp["id"])
	}
}

// --- Deactivate ---

func TestSpaceController_Deactivate_NotFound(t *testing.T) {
	svc := &mockSpaceService{
		deactivateFn: func(_ context.Context, _ int64) error {
			return service.ErrNotFound
		},
	}
	r := newSpaceRouter(svc)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodDelete, "/spaces/99", nil))
	if w.Code != http.StatusNotFound {
		t.Errorf("got %d, want 404", w.Code)
	}
}

func TestSpaceController_Deactivate_Success(t *testing.T) {
	r := newSpaceRouter(&mockSpaceService{})
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodDelete, "/spaces/1", nil))
	if w.Code != http.StatusNoContent {
		t.Errorf("got %d, want 204", w.Code)
	}
}

// --- Price of a type ---

func TestSpaceController_SetTypePrice(t *testing.T) {
	cases := []struct {
		name   string
		body   string
		err    error
		status int
	}{
		{"ok", `{"price_per_slot":2000}`, nil, http.StatusOK},
		{"missing price", `{}`, nil, http.StatusBadRequest},
		{"unknown type", `{"price_per_slot":2000}`, service.ErrInvalidSpaceType, http.StatusBadRequest},
		{"no spaces", `{"price_per_slot":2000}`, service.ErrNotFound, http.StatusNotFound},
		{"unexpected", `{"price_per_slot":2000}`, errors.New("db"), http.StatusInternalServerError},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := newSpaceRouter(&mockSpaceService{setPriceFn: func(_ context.Context, spaceType string, price float64) error {
				if spaceType != "cancha_padel" || price != 2000 {
					t.Errorf("got %q %v", spaceType, price)
				}
				return tc.err
			}})
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest(http.MethodPut, "/prices/cancha_padel", strings.NewReader(tc.body)))
			if w.Code != tc.status {
				t.Errorf("got %d, want %d: %s", w.Code, tc.status, w.Body)
			}
		})
	}
}

func TestSpaceController_AnotherPriceForOneSpaceIsAConflict(t *testing.T) {
	r := newSpaceRouter(&mockSpaceService{
		createFn: func(context.Context, string, string, *string, *float64) (int64, error) { return 0, service.ErrTypePriceDiffers },
		updateFn: func(context.Context, int64, string, *string, *float64) error { return service.ErrTypePriceDiffers },
	})
	for _, req := range []*http.Request{
		httptest.NewRequest(http.MethodPost, "/spaces", strings.NewReader(`{"name":"C","type":"cancha_padel","price_per_slot":1}`)),
		httptest.NewRequest(http.MethodPut, "/spaces/1", strings.NewReader(`{"name":"C","price_per_slot":1}`)),
	} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusConflict {
			t.Errorf("%s: got %d, want 409: %s", req.Method, w.Code, w.Body)
		}
	}
}

// --- GetTypes ---

func TestSpaceController_GetTypes(t *testing.T) {
	tests := []struct {
		name     string
		types    []string
		err      error
		wantCode int
		wantBody string
	}{
		{"with spaces", []string{"cancha_padel", "quincho"}, nil, http.StatusOK, `["cancha_padel","quincho"]`},
		{"without spaces", []string{}, nil, http.StatusOK, `[]`},
		{"database down", nil, errors.New("db down"), http.StatusInternalServerError, ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := newSpaceRouter(&mockSpaceService{
				getTypesFn: func(context.Context) ([]string, error) { return tt.types, tt.err },
			})
			w := httptest.NewRecorder()
			r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/space-types", nil))
			if w.Code != tt.wantCode {
				t.Fatalf("got %d, want %d", w.Code, tt.wantCode)
			}
			if tt.wantBody != "" && w.Body.String() != tt.wantBody {
				t.Errorf("got body %s, want %s", w.Body.String(), tt.wantBody)
			}
		})
	}
}
