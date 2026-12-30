package service

import (
	"context"
	"fmt"
	"math"
	"strings"
	"time"

	"H1-canchas/internal/domain"
	"H1-canchas/pkg/phone"
)

// BookingRepo es la interfaz que el service necesita.
// La define el service, la implementa el repository.
type BookingRepo interface {
	GetByID(ctx context.Context, id int64) (*domain.Booking, error)
	UpdateStatus(ctx context.Context, id int64, status string) (bool, error)
	GetAllWithDetails(ctx context.Context, userID *int64, date *time.Time) ([]domain.BookingDetail, error)
	GetByIDWithDetails(ctx context.Context, id int64) (*domain.BookingDetail, error)

	// By type of space, see booking_by_type.go.
	GetTypePrice(ctx context.Context, spaceType string, startTime, endTime *string) (*float64, error)
	GetTypeAvailability(ctx context.Context, spaceType string, date time.Time) ([]domain.TypeSlotAvailability, error)
	CreateInFreeSpace(ctx context.Context, b *domain.Booking, slot domain.TypeSlot) (bool, error)
}

// BookingUserLookup is what the booking service needs from users: to check
// that the customer has a phone before letting them book.
type BookingUserLookup interface {
	FindByID(ctx context.Context, id int64) (*domain.User, error)
}

type BookingService struct {
	repo       BookingRepo
	userRepo   BookingUserLookup
	holdTTL    time.Duration
	depositPct float64
}

func NewBookingService(repo BookingRepo, userRepo BookingUserLookup, holdTTL time.Duration, depositPct float64) *BookingService {
	return &BookingService{repo: repo, userRepo: userRepo, holdTTL: holdTTL, depositPct: depositPct}
}

// depositAndBalance reparte el precio total en seña + saldo, redondeando
// la seña a centavos primero para que la suma de ambos tramos nunca
// difiera del total por errores de punto flotante.
func (s *BookingService) depositAndBalance(totalPrice float64) (deposit, balance float64) {
	deposit = math.Round(totalPrice*s.depositPct*100) / 100
	balance = totalPrice - deposit
	return deposit, balance
}

// checkCustomerCanBook: accounts created with Google may have no phone yet;
// the venue needs one to reach the customer.
func (s *BookingService) checkCustomerCanBook(ctx context.Context, userID int64) error {
	customer, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		return fmt.Errorf("BookingService.checkCustomerCanBook: %w", err)
	}
	if customer == nil {
		return ErrSessionUserNotFound
	}
	if customer.Phone == nil {
		return ErrProfilePhoneMissing
	}
	return nil
}

// cleanManualCustomer validates the name and phone staff type for a customer
// without an account, and returns the phone in E.164.
func cleanManualCustomer(name, rawPhone string) (string, string, error) {
	name = strings.TrimSpace(name)
	rawPhone = strings.TrimSpace(rawPhone)

	if name == "" {
		return "", "", ErrNameRequired
	}
	if rawPhone == "" {
		return "", "", ErrPhoneRequired
	}
	normalized, err := phone.Normalize(rawPhone)
	if err != nil {
		return "", "", ErrInvalidPhone
	}
	return name, normalized, nil
}

// GetMyBookings devuelve las reservas del usuario logueado.
func (s *BookingService) GetMyBookings(ctx context.Context, userID int64) ([]domain.BookingDetail, error) {
	rows, err := s.repo.GetAllWithDetails(ctx, &userID, nil)
	if err != nil {
		return nil, fmt.Errorf("BookingService.GetMyBookings: %w", err)
	}
	return rows, nil
}

// GetAll devuelve todas las reservas. Solo para recepcionista/admin.
func (s *BookingService) GetAll(ctx context.Context, date *time.Time) ([]domain.BookingDetail, error) {
	rows, err := s.repo.GetAllWithDetails(ctx, nil, date)
	if err != nil {
		return nil, fmt.Errorf("BookingService.GetAll: %w", err)
	}
	return rows, nil
}

// Cancel cancela una reserva.
// Un customer solo puede cancelar las suyas. Recepcionista/admin puede cancelar cualquiera.
func (s *BookingService) Cancel(ctx context.Context, bookingID, requesterID int64, requesterRole string) error {
	booking, err := s.repo.GetByID(ctx, bookingID)
	if err != nil {
		return fmt.Errorf("BookingService.Cancel: %w", err)
	}
	if booking == nil {
		return ErrNotFound
	}

	// Customer solo puede cancelar sus propias reservas
	isOwner := booking.CustomerUserID != nil && *booking.CustomerUserID == requesterID
	isStaff := requesterRole == domain.RoleReceptionist || requesterRole == domain.RoleAdmin
	if !isOwner && !isStaff {
		return ErrUnauthorized
	}

	if booking.DepositStatus == domain.PaymentStatusPaid && !isStaff {
		return ErrCancelRequiresStaffAfterPayment
	}

	if booking.Status == domain.BookingStatusCancelled {
		return ErrBookingAlreadyCancelled
	}
	if booking.Status == domain.BookingStatusCompleted {
		return ErrBookingAlreadyCompleted
	}

	updated, err := s.repo.UpdateStatus(ctx, bookingID, domain.BookingStatusCancelled)
	if err != nil {
		return fmt.Errorf("BookingService.Cancel: actualizando estado: %w", err)
	}
	if !updated {
		return ErrNotFound
	}

	return nil
}

func (s *BookingService) GetByID(ctx context.Context, bookingID, requesterID int64, requesterRole string) (*domain.BookingDetail, error) {
	row, err := s.repo.GetByIDWithDetails(ctx, bookingID)
	if err != nil {
		return nil, fmt.Errorf("BookingService.GetByID: %w", err)
	}
	if row == nil {
		return nil, ErrNotFound
	}

	isStaff := requesterRole == domain.RoleReceptionist || requesterRole == domain.RoleAdmin
	isOwner := row.CustomerUserID != nil && *row.CustomerUserID == requesterID
	if !isStaff && !isOwner {
		return nil, ErrUnauthorized
	}

	return row, nil
}
