package service

import (
	"context"
	"fmt"
	"time"
	_ "time/tzdata" // embebe la base de zonas horarias: LoadLocation funciona aunque el host no tenga tzdata instalado (ej. contenedores slim)

	"H1-canchas/internal/domain"
)

const argentinaTZ = "America/Argentina/Buenos_Aires"

// maxBatchRange es el máximo rango de fechas permitido para un turno fijo
// o un bloqueo de mantenimiento. Sin este límite, "fecha de fin" indefinida
// requeriría un motor de reglas recurrentes evaluado en tiempo real (y un
// cron para mantenerlo) en vez de materializar bookings reales — ver
// decisión registrada en la conversación con el usuario.
const maxBatchRangeDays = 366

// BookingBatchRepo es lo que el service necesita de la tabla booking_batches.
type BookingBatchRepo interface {
	GetByID(ctx context.Context, id int64) (*domain.BookingBatch, error)
	GetAllDetailed(ctx context.Context, batchType *string) ([]domain.BookingBatchDetail, error)
	UpdateStatus(ctx context.Context, id int64, status string) error
	CreateByType(ctx context.Context, b *domain.BookingBatch, bookings domain.TypeBatchBookings) (done, skipped []time.Time, err error)
}

// BookingRepoForBatch es lo que el service necesita de bookings para
// cancelar en bloque las reservas generadas por un batch.
type BookingRepoForBatch interface {
	CancelFutureByBatch(ctx context.Context, batchID int64, fromDate time.Time) (int64, error)
}

type BookingBatchService struct {
	repo        BookingBatchRepo
	bookingRepo BookingRepoForBatch
	bookingSvc  *BookingService
}

func NewBookingBatchService(repo BookingBatchRepo, bookingRepo BookingRepoForBatch, bookingSvc *BookingService) *BookingBatchService {
	return &BookingBatchService{repo: repo, bookingRepo: bookingRepo, bookingSvc: bookingSvc}
}

// argToday devuelve la fecha de hoy en horario de Argentina, representada
// como medianoche UTC — la misma convención que usa el resto del código
// para booking_date (que sale de time.Parse("2006-01-02", ...), sin
// componente horario real). Da igual qué hora es en UTC: lo que importa
// es qué día calendario es en Buenos Aires.
func argToday() time.Time {
	loc, err := time.LoadLocation(argentinaTZ)
	if err != nil {
		loc = time.UTC
	}
	now := time.Now().In(loc)
	return time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
}

// CancelBatch cancela todas las ocurrencias futuras (>= hoy en Argentina)
// de un turno fijo o bloqueo, y marca el batch como cancelado. Las
// ocurrencias pasadas quedan como historial, sin tocar.
func (s *BookingBatchService) CancelBatch(ctx context.Context, batchID int64) error {
	batch, err := s.repo.GetByID(ctx, batchID)
	if err != nil {
		return fmt.Errorf("BookingBatchService.CancelBatch: %w", err)
	}
	if batch == nil {
		return ErrBatchNotFound
	}
	if batch.Status == domain.BatchStatusCancelled {
		return ErrBatchAlreadyCancelled
	}

	if _, err := s.bookingRepo.CancelFutureByBatch(ctx, batchID, argToday()); err != nil {
		return fmt.Errorf("BookingBatchService.CancelBatch: cancelando reservas: %w", err)
	}
	if err := s.repo.UpdateStatus(ctx, batchID, domain.BatchStatusCancelled); err != nil {
		return fmt.Errorf("BookingBatchService.CancelBatch: %w", err)
	}
	return nil
}

// GetAll devuelve los batches (turnos fijos y/o bloqueos), opcionalmente
// filtrados por tipo.
func (s *BookingBatchService) GetAll(ctx context.Context, batchType *string) ([]domain.BookingBatchDetail, error) {
	rows, err := s.repo.GetAllDetailed(ctx, batchType)
	if err != nil {
		return nil, fmt.Errorf("BookingBatchService.GetAll: %w", err)
	}
	return rows, nil
}

func validateDateRange(startDate, endDate time.Time) error {
	if endDate.Before(startDate) {
		return ErrInvalidDateRange
	}
	if startDate.Before(argToday()) {
		return ErrInvalidBookingDate
	}
	if endDate.Sub(startDate) > maxBatchRangeDays*24*time.Hour {
		return ErrDateRangeTooLong
	}
	return nil
}

// datesMatchingWeekday devuelve todas las fechas entre startDate y endDate
// (ambas inclusive) cuyo día de la semana coincide con weekday.
func datesMatchingWeekday(startDate, endDate time.Time, weekday int) []time.Time {
	var dates []time.Time
	for d := startDate; !d.After(endDate); d = d.AddDate(0, 0, 1) {
		if int(d.Weekday()) == weekday {
			dates = append(dates, d)
		}
	}
	return dates
}

// allDatesInRange devuelve cada fecha entre startDate y endDate, ambas inclusive.
func allDatesInRange(startDate, endDate time.Time) []time.Time {
	var dates []time.Time
	for d := startDate; !d.After(endDate); d = d.AddDate(0, 0, 1) {
		dates = append(dates, d)
	}
	return dates
}
