package service

import (
	"time"

	"H1-canchas/internal/ratelimit"
)

// TooManyAttemptsError is ErrTooManyAttempts plus how long to wait.
type TooManyAttemptsError struct {
	RetryAfter time.Duration
}

func (e *TooManyAttemptsError) Error() string { return ErrTooManyAttempts.Error() }
func (e *TooManyAttemptsError) Unwrap() error { return ErrTooManyAttempts }

// SetLoginLimiter limits Login attempts per phone. Every attempt counts and a
// successful login starts the count over. The key is the normalized phone,
// so every format of a number shares one count, and an unknown phone is
// limited the same way as an existing one: the answer never reveals whether
// the account exists. nil (the default) means no limit.
func (s *UserService) SetLoginLimiter(l *ratelimit.Limiter) {
	s.loginLimiter = l
}

// allowLoginAttempt records one attempt for the phone, or answers a
// TooManyAttemptsError when it has none left.
func (s *UserService) allowLoginAttempt(normalizedPhone string) error {
	if s.loginLimiter == nil {
		return nil
	}
	if ok, wait := s.loginLimiter.Allow(normalizedPhone); !ok {
		return &TooManyAttemptsError{RetryAfter: wait}
	}
	return nil
}

func (s *UserService) resetLoginAttempts(normalizedPhone string) {
	if s.loginLimiter != nil {
		s.loginLimiter.Reset(normalizedPhone)
	}
}
