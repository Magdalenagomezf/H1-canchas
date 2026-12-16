package ratelimit

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

type clock struct{ t time.Time }

func (c *clock) now() time.Time         { return c.t }
func (c *clock) advance(d time.Duration) { c.t = c.t.Add(d) }

func newTestLimiter(limit int, period time.Duration) (*Limiter, *clock) {
	c := &clock{t: time.Date(2026, 12, 16, 10, 0, 0, 0, time.UTC)}
	l := New(limit, period)
	l.now = c.now
	return l, c
}

func TestAllow_BlocksAfterLimitAndSaysHowLong(t *testing.T) {
	l, c := newTestLimiter(3, 10*time.Minute)

	for i := range 3 {
		if ok, _ := l.Allow("k"); !ok {
			t.Fatalf("attempt %d blocked, want allowed", i+1)
		}
	}
	c.advance(4 * time.Minute)
	ok, wait := l.Allow("k")
	if ok {
		t.Fatal("4th attempt allowed, want blocked")
	}
	if wait != 6*time.Minute {
		t.Fatalf("wait = %v, want 6m (window started with the first attempt)", wait)
	}
}

func TestAllow_WindowEndsAndCountStartsOver(t *testing.T) {
	l, c := newTestLimiter(1, time.Minute)

	l.Allow("k")
	c.advance(time.Minute)
	if ok, _ := l.Allow("k"); !ok {
		t.Fatal("blocked after the window ended, want allowed")
	}
	if ok, _ := l.Allow("k"); ok {
		t.Fatal("second attempt of the new window allowed, want blocked")
	}
}

func TestAllow_KeysAreIndependent(t *testing.T) {
	l, _ := newTestLimiter(1, time.Minute)

	l.Allow("a")
	if ok, _ := l.Allow("b"); !ok {
		t.Fatal("key b blocked by key a's attempts")
	}
}

func TestReset_ForgetsTheAttempts(t *testing.T) {
	l, _ := newTestLimiter(1, time.Minute)

	l.Allow("k")
	l.Reset("k")
	if ok, _ := l.Allow("k"); !ok {
		t.Fatal("blocked after Reset, want allowed")
	}
}

func TestSweep_DropsEndedWindows(t *testing.T) {
	l, c := newTestLimiter(5, time.Minute)

	for _, k := range []string{"a", "b", "c"} {
		l.Allow(k)
	}
	c.advance(2 * time.Minute)
	l.Allow("d")

	if n := len(l.windows); n != 1 {
		t.Fatalf("windows kept = %d, want 1 (only d)", n)
	}
}

func TestAllow_ConcurrentAttemptsNeverPassTheLimit(t *testing.T) {
	l := New(5, time.Minute)

	var allowed atomic.Int32
	var wg sync.WaitGroup
	for range 100 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if ok, _ := l.Allow("k"); ok {
				allowed.Add(1)
			}
		}()
	}
	wg.Wait()

	if got := allowed.Load(); got != 5 {
		t.Fatalf("allowed = %d, want 5", got)
	}
}
