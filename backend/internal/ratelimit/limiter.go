// Package ratelimit counts attempts per key (an IP, a phone) in memory.
//
// State lives in the process: it is lost on restart and not shared between
// instances. That is enough for a single backend instance; with several, each
// one counts on its own and the effective limit multiplies.
package ratelimit

import (
	"sync"
	"time"
)

// sweepEvery bounds how often expired keys are dropped, so a flood of
// distinct keys (spoofed IPs, random phones) cannot grow the map forever.
const sweepEvery = time.Minute

type window struct {
	count int
	ends  time.Time
}

// Limiter allows at most limit hits per key in a fixed window that starts
// with the key's first hit. It is safe for concurrent use.
type Limiter struct {
	limit     int
	period    time.Duration
	now       func() time.Time
	mu        sync.Mutex
	windows   map[string]*window
	lastSweep time.Time
}

// New builds a limiter of limit hits per period.
func New(limit int, period time.Duration) *Limiter {
	return &Limiter{
		limit:   limit,
		period:  period,
		now:     time.Now,
		windows: make(map[string]*window),
	}
}

// Allow records one attempt for key unless it already used up its hits, in
// which case it answers false and how long until the window ends. Checking
// and recording are one step, so concurrent requests cannot all pass on the
// last free hit.
func (l *Limiter) Allow(key string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	l.sweep(now)
	w := l.active(key, now)
	if w == nil {
		w = &window{ends: now.Add(l.period)}
		l.windows[key] = w
	}
	if w.count >= l.limit {
		return false, w.ends.Sub(now)
	}
	w.count++
	return true, 0
}

// Reset forgets key's attempts.
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.windows, key)
}

// active returns key's window, or nil when it has none or it ended.
func (l *Limiter) active(key string, now time.Time) *window {
	w, ok := l.windows[key]
	if !ok {
		return nil
	}
	if !now.Before(w.ends) {
		delete(l.windows, key)
		return nil
	}
	return w
}

func (l *Limiter) sweep(now time.Time) {
	if now.Sub(l.lastSweep) < sweepEvery {
		return
	}
	l.lastSweep = now
	for key, w := range l.windows {
		if !now.Before(w.ends) {
			delete(l.windows, key)
		}
	}
}
