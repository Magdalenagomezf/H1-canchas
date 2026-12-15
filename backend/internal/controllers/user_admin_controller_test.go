package controllers

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"testing"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/dto"
	"H1-canchas/internal/service"

	"github.com/gin-gonic/gin"
)

// newAdminUsersRouter mounts the admin user routes; requesterID plays the part of the Auth middleware.
func newAdminUsersRouter(svc userServiceI, requesterID int64) *gin.Engine {
	r := gin.New()
	r.Use(func(c *gin.Context) {
		c.Set("user_id", requesterID)
		c.Next()
	})
	ctrl := NewAuthController(svc)
	r.GET("/admin/users", ctrl.ListUsers)
	r.PATCH("/admin/users/:id/role", ctrl.UpdateRole)
	r.DELETE("/admin/users/:id", ctrl.DeleteUser)
	return r
}

// --- ListUsers ---

func TestAuthController_ListUsers(t *testing.T) {
	phone := "+5493511234567"
	svc := &mockUserService{
		listUsersFn: func(context.Context) ([]domain.User, error) {
			return []domain.User{
				{ID: 1, Name: "Ana", Phone: &phone, Role: domain.RoleAdmin, PasswordHash: ptr("secret-hash")},
				{ID: 2, Name: "Beto", Role: domain.RoleCustomer},
			}, nil
		},
	}
	w := doJSON(newAdminUsersRouter(svc, 1), http.MethodGet, "/admin/users", nil)

	if w.Code != http.StatusOK {
		t.Fatalf("got %d, want 200", w.Code)
	}
	var resp []dto.UserResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil || len(resp) != 2 {
		t.Fatalf("got %s", w.Body.String())
	}
	if resp[0].Name != "Ana" || resp[0].Role != domain.RoleAdmin || resp[1].Name != "Beto" {
		t.Errorf("unexpected users: %+v", resp)
	}
	// The password hash never leaves the server.
	var raw []map[string]any
	json.Unmarshal(w.Body.Bytes(), &raw)
	for _, u := range raw {
		for key := range u {
			if key == "password_hash" || key == "PasswordHash" {
				t.Errorf("response leaks %q", key)
			}
		}
	}
}

func TestAuthController_ListUsers_ServiceError(t *testing.T) {
	svc := &mockUserService{
		listUsersFn: func(context.Context) ([]domain.User, error) { return nil, errors.New("db down") },
	}
	w := doJSON(newAdminUsersRouter(svc, 1), http.MethodGet, "/admin/users", nil)
	if w.Code != http.StatusInternalServerError {
		t.Errorf("got %d, want 500", w.Code)
	}
}

// --- UpdateRole ---

func TestAuthController_UpdateRole(t *testing.T) {
	cases := []struct {
		name     string
		path     string
		body     any
		err      error
		want     int
		wantCall bool
	}{
		{"updated", "/admin/users/5/role", map[string]string{"role": "receptionist"}, nil, http.StatusOK, true},
		{"invalid id", "/admin/users/abc/role", map[string]string{"role": "receptionist"}, nil, http.StatusBadRequest, false},
		{"missing role", "/admin/users/5/role", map[string]string{}, nil, http.StatusBadRequest, false},
		{"invalid role", "/admin/users/5/role", map[string]string{"role": "superuser"}, service.ErrInvalidRole, http.StatusBadRequest, true},
		{"not found", "/admin/users/5/role", map[string]string{"role": "admin"}, service.ErrNotFound, http.StatusNotFound, true},
		{"internal error", "/admin/users/5/role", map[string]string{"role": "admin"}, errors.New("db down"), http.StatusInternalServerError, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			called := false
			var gotID int64
			var gotRole string
			svc := &mockUserService{
				updateRoleFn: func(_ context.Context, id int64, role string) error {
					called, gotID, gotRole = true, id, role
					return tc.err
				},
			}
			w := doJSON(newAdminUsersRouter(svc, 1), http.MethodPatch, tc.path, tc.body)
			if w.Code != tc.want {
				t.Errorf("got %d, want %d", w.Code, tc.want)
			}
			if called != tc.wantCall {
				t.Fatalf("service called = %v, want %v", called, tc.wantCall)
			}
			wantRole := ""
			if m, ok := tc.body.(map[string]string); ok {
				wantRole = m["role"]
			}
			if called && (gotID != 5 || gotRole != wantRole) {
				t.Errorf("service got id=%d role=%q", gotID, gotRole)
			}
		})
	}
}

// --- DeleteUser ---

func TestAuthController_DeleteUser(t *testing.T) {
	cases := []struct {
		name     string
		path     string
		err      error
		want     int
		wantCall bool
	}{
		{"deleted", "/admin/users/5", nil, http.StatusNoContent, true},
		{"invalid id", "/admin/users/abc", nil, http.StatusBadRequest, false},
		{"own account", "/admin/users/5", service.ErrCannotDeleteSelf, http.StatusForbidden, true},
		{"not found", "/admin/users/5", service.ErrNotFound, http.StatusNotFound, true},
		{"has bookings", "/admin/users/5", service.ErrUserHasBookings, http.StatusConflict, true},
		{"internal error", "/admin/users/5", errors.New("db down"), http.StatusInternalServerError, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			called := false
			var gotTarget, gotRequester int64
			svc := &mockUserService{
				deleteUserFn: func(_ context.Context, targetID, requesterID int64) error {
					called, gotTarget, gotRequester = true, targetID, requesterID
					return tc.err
				},
			}
			w := doJSON(newAdminUsersRouter(svc, 9), http.MethodDelete, tc.path, nil)
			if w.Code != tc.want {
				t.Errorf("got %d, want %d", w.Code, tc.want)
			}
			if called != tc.wantCall {
				t.Fatalf("service called = %v, want %v", called, tc.wantCall)
			}
			// The requester comes from the token, so the service can refuse self-deletion.
			if called && (gotTarget != 5 || gotRequester != 9) {
				t.Errorf("service got target=%d requester=%d", gotTarget, gotRequester)
			}
		})
	}
}
