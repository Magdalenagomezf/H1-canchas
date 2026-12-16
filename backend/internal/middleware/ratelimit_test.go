package middleware

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"H1-canchas/internal/ratelimit"

	"github.com/gin-gonic/gin"
)

func newRateLimitedRouter(l *ratelimit.Limiter) *gin.Engine {
	r := gin.New()
	r.POST("/auth/login", RateLimitByIP(l), func(c *gin.Context) {
		c.Status(http.StatusNoContent)
	})
	return r
}

func postFrom(r *gin.Engine, ip string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/auth/login", nil)
	req.RemoteAddr = ip + ":1234"
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestRateLimitByIP_AnswersTooManyAttemptsAfterTheLimit(t *testing.T) {
	r := newRateLimitedRouter(ratelimit.New(2, time.Minute))

	for i := range 2 {
		if w := postFrom(r, "203.0.113.1"); w.Code != http.StatusNoContent {
			t.Fatalf("request %d: status %d, want 204", i+1, w.Code)
		}
	}

	w := postFrom(r, "203.0.113.1")
	if w.Code != http.StatusTooManyRequests {
		t.Fatalf("status %d, want 429", w.Code)
	}
	if got := w.Header().Get("Retry-After"); got != "60" {
		t.Errorf("Retry-After = %q, want 60", got)
	}
	var body map[string]string
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatalf("body is not JSON: %v", err)
	}
	if body["code"] != "too_many_attempts" {
		t.Errorf("code = %q, want too_many_attempts", body["code"])
	}
	if body["error"] != "Demasiados intentos. Probá de nuevo en 1 minuto." {
		t.Errorf("error = %q", body["error"])
	}
}

func TestRateLimitByIP_OtherIPsAreNotAffected(t *testing.T) {
	r := newRateLimitedRouter(ratelimit.New(1, time.Minute))

	postFrom(r, "203.0.113.1")
	if w := postFrom(r, "203.0.113.2"); w.Code != http.StatusNoContent {
		t.Fatalf("other IP: status %d, want 204", w.Code)
	}
}

func TestTooManyAttempts_SaysTheMinutesRoundedUp(t *testing.T) {
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)

	TooManyAttempts(c, 14*time.Minute+10*time.Second)

	if got := w.Header().Get("Retry-After"); got != "850" {
		t.Errorf("Retry-After = %q, want 850", got)
	}
	var body map[string]string
	_ = json.Unmarshal(w.Body.Bytes(), &body)
	if body["error"] != "Demasiados intentos. Probá de nuevo en 15 minutos." {
		t.Errorf("error = %q", body["error"])
	}
}
