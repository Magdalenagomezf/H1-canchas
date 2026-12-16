package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/ratelimit"

	"golang.org/x/crypto/bcrypt"
)

const limitTestPassword = "secret123"

// loginLimitSvc has one active customer whose phone is 1122334455 and a
// limit of 3 attempts per phone every 15 minutes.
func loginLimitSvc(t *testing.T) *UserService {
	t.Helper()
	hash, _ := bcrypt.GenerateFromPassword([]byte(limitTestPassword), bcrypt.MinCost)
	user := &domain.User{
		ID:           7,
		Name:         "Juan",
		Phone:        ptr("+5491122334455"),
		Role:         domain.RoleCustomer,
		IsActive:     true,
		PasswordHash: ptr(string(hash)),
	}
	repo := &mockUserRepo{
		findByPhoneFn: func(_ context.Context, phone string) (*domain.User, error) {
			if phone == *user.Phone {
				return user, nil
			}
			return nil, nil
		},
	}
	svc := newUserSvc(repo)
	svc.SetLoginLimiter(ratelimit.New(3, 15*time.Minute))
	return svc
}

func failLogins(t *testing.T, svc *UserService, phone string, n int) {
	t.Helper()
	for i := range n {
		_, _, err := svc.Login(context.Background(), phone, "wrong-password")
		if !errors.Is(err, ErrInvalidCredentials) {
			t.Fatalf("failed attempt %d: err = %v, want ErrInvalidCredentials", i+1, err)
		}
	}
}

func assertTooManyAttempts(t *testing.T, err error) {
	t.Helper()
	if !errors.Is(err, ErrTooManyAttempts) {
		t.Fatalf("err = %v, want ErrTooManyAttempts", err)
	}
	var tooMany *TooManyAttemptsError
	if !errors.As(err, &tooMany) || tooMany.RetryAfter <= 0 {
		t.Fatalf("err = %#v, want a TooManyAttemptsError with a positive RetryAfter", err)
	}
}

func TestUserService_Login_BlocksThePhoneAfterTheLimitEvenWithTheRightPassword(t *testing.T) {
	svc := loginLimitSvc(t)
	failLogins(t, svc, "1122334455", 3)

	_, _, err := svc.Login(context.Background(), "1122334455", limitTestPassword)

	assertTooManyAttempts(t, err)
}

func TestUserService_Login_UnknownPhoneIsBlockedTheSameWay(t *testing.T) {
	svc := loginLimitSvc(t)
	failLogins(t, svc, "1144556677", 3)

	_, _, err := svc.Login(context.Background(), "1144556677", "any-password")

	assertTooManyAttempts(t, err)
}

func TestUserService_Login_CountsEveryFormatOfThePhoneTogether(t *testing.T) {
	svc := loginLimitSvc(t)
	failLogins(t, svc, "11 2233-4455", 2)
	failLogins(t, svc, "+54 9 11 2233 4455", 1)

	_, _, err := svc.Login(context.Background(), "1122334455", limitTestPassword)

	assertTooManyAttempts(t, err)
}

func TestUserService_Login_SuccessStartsTheCountOver(t *testing.T) {
	svc := loginLimitSvc(t)
	failLogins(t, svc, "1122334455", 2)
	if _, _, err := svc.Login(context.Background(), "1122334455", limitTestPassword); err != nil {
		t.Fatalf("right password: %v", err)
	}

	failLogins(t, svc, "1122334455", 2)
	if _, _, err := svc.Login(context.Background(), "1122334455", limitTestPassword); err != nil {
		t.Fatalf("right password after the reset: %v", err)
	}
}

func TestUserService_Login_OtherPhonesAreNotBlocked(t *testing.T) {
	svc := loginLimitSvc(t)
	failLogins(t, svc, "1144556677", 3)

	if _, _, err := svc.Login(context.Background(), "1122334455", limitTestPassword); err != nil {
		t.Fatalf("another phone was blocked: %v", err)
	}
}

func TestUserService_Login_WithoutLimiterNeverBlocks(t *testing.T) {
	svc := loginLimitSvc(t)
	svc.SetLoginLimiter(nil)
	failLogins(t, svc, "1122334455", 10)

	if _, _, err := svc.Login(context.Background(), "1122334455", limitTestPassword); err != nil {
		t.Fatalf("without limiter: %v", err)
	}
}
