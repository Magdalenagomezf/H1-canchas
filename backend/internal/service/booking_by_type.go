package service

import (
	"context"
	"fmt"
	"strings"
	"time"

	"H1-canchas/internal/domain"
)

// Booking by type of space: people choose a type, a day and a time, and the
// system assigns a free space. Nobody chooses the space, staff included.

// GetTypeAvailability returns the price and the times of a type of space on a
// date. A time is available while at least one space is free.
func (s *BookingService) GetTypeAvailability(ctx context.Context, spaceType string, date time.Time) (*domain.TypeAvailability, error) {
	if !isValidSpaceType(spaceType) {
		return nil, ErrInvalidSpaceType
	}
	price, err := s.repo.GetTypePrice(ctx, spaceType, nil, nil)
	if err != nil {
		return nil, fmt.Errorf("BookingService.GetTypeAvailability: %w", err)
	}
	slots, err := s.repo.GetTypeAvailability(ctx, spaceType, date)
	if err != nil {
		return nil, fmt.Errorf("BookingService.GetTypeAvailability: %w", err)
	}
	return &domain.TypeAvailability{PricePerSlot: price, Slots: slots}, nil
}

// CreateByType books for a registered customer, holding the space until the
// deposit is paid.
func (s *BookingService) CreateByType(ctx context.Context, customerUserID int64, slot domain.TypeSlot, date time.Time) (*domain.Booking, error) {
	if date.Before(argToday()) {
		return nil, ErrInvalidBookingDate
	}
	if err := s.checkCustomerCanBook(ctx, customerUserID); err != nil {
		return nil, err
	}

	expiresAt := time.Now().UTC().Add(s.holdTTL)
	return s.bookFreeSpace(ctx, slot, &domain.Booking{
		CustomerUserID: &customerUserID,
		CreatedBy:      customerUserID,
		BookingDate:    date,
		Status:         domain.BookingStatusPending,
		ExpiresAt:      &expiresAt,
	})
}

// CreateManualByType books for a customer without an account, whose name and
// phone the staff type. It is confirmed right away, without a hold.
func (s *BookingService) CreateManualByType(ctx context.Context, createdBy int64, slot domain.TypeSlot, date time.Time, customerName, customerPhone string) (*domain.Booking, error) {
	customerName, customerPhone, err := cleanManualCustomer(customerName, customerPhone)
	if err != nil {
		return nil, err
	}
	if date.Before(argToday()) {
		return nil, ErrInvalidBookingDate
	}

	return s.bookFreeSpace(ctx, slot, &domain.Booking{
		CreatedBy:     createdBy,
		CustomerName:  &customerName,
		CustomerPhone: &customerPhone,
		BookingDate:   date,
		Status:        domain.BookingStatusConfirmed,
	})
}

// bookFreeSpace sets the price of the type on the booking and saves it in a
// free space. The caller sets who, when and the status.
func (s *BookingService) bookFreeSpace(ctx context.Context, slot domain.TypeSlot, b *domain.Booking) (*domain.Booking, error) {
	slot, err := cleanTypeSlot(slot)
	if err != nil {
		return nil, err
	}
	b.TotalPrice, err = s.typePrice(ctx, slot.SpaceType, &slot.StartTime, &slot.EndTime)
	if err != nil {
		return nil, err
	}
	b.DepositAmount, b.BalanceAmount = s.depositAndBalance(b.TotalPrice)
	b.DepositStatus = domain.PaymentStatusUnpaid
	b.BalanceStatus = domain.PaymentStatusUnpaid

	booked, err := s.repo.CreateInFreeSpace(ctx, b, slot)
	if err != nil {
		return nil, fmt.Errorf("BookingService.bookFreeSpace: %w", err)
	}
	if !booked {
		return nil, ErrSlotNotAvailable
	}
	return b, nil
}

// typePrice returns the price of a type of space, or ErrTypeSlotNotOffered
// when no space of the type has that time. Nil times mean any time.
func (s *BookingService) typePrice(ctx context.Context, spaceType string, startTime, endTime *string) (float64, error) {
	price, err := s.repo.GetTypePrice(ctx, spaceType, startTime, endTime)
	if err != nil {
		return 0, fmt.Errorf("BookingService.typePrice: %w", err)
	}
	if price == nil {
		return 0, ErrTypeSlotNotOffered
	}
	return *price, nil
}

// CreateRecurringByType books the same weekday and time between two dates, for
// a teacher. Dates with no space left are skipped and reported. Each date gets
// a free space, not always the same.
func (s *BookingBatchService) CreateRecurringByType(
	ctx context.Context, createdBy int64, slot domain.TypeSlot, weekday int,
	customerName, customerPhone string, startDate, endDate time.Time, note string,
) (*domain.BookingBatch, []time.Time, []time.Time, error) {
	customerName, customerPhone, err := cleanManualCustomer(customerName, customerPhone)
	if err != nil {
		return nil, nil, nil, err
	}
	if weekday < 0 || weekday > 6 {
		return nil, nil, nil, ErrInvalidWeekday
	}
	if err := validateDateRange(startDate, endDate); err != nil {
		return nil, nil, nil, err
	}
	slot, err = cleanTypeSlot(slot)
	if err != nil {
		return nil, nil, nil, err
	}

	reason := strings.TrimSpace(note)
	if reason == "" {
		reason = fmt.Sprintf("Turno fijo — %s", customerName)
	}

	return s.createBatchByType(ctx, &domain.BookingBatch{
		Type:      domain.BatchTypeRecurringTeacher,
		SpaceType: &slot.SpaceType,
		StartTime: &slot.StartTime,
		EndTime:   &slot.EndTime,
		Weekday:   &weekday,
		StartDate: startDate,
		EndDate:   endDate,
		Reason:    reason,
		CreatedBy: createdBy,
	}, datesMatchingWeekday(startDate, endDate, weekday), customerName, customerPhone)
}

// CreateMaintenanceByType blocks one space of the type, or all of them. Which
// one is only told in the reason. Without a time it blocks the whole day.
func (s *BookingBatchService) CreateMaintenanceByType(
	ctx context.Context, createdBy int64, slot domain.TypeSlot, allSpaces bool,
	startDate, endDate time.Time, reason string,
) (*domain.BookingBatch, []time.Time, []time.Time, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return nil, nil, nil, ErrReasonRequired
	}
	if err := validateDateRange(startDate, endDate); err != nil {
		return nil, nil, nil, err
	}

	batch := &domain.BookingBatch{
		Type:      domain.BatchTypeMaintenance,
		AllSpaces: allSpaces,
		StartDate: startDate,
		EndDate:   endDate,
		Reason:    reason,
		CreatedBy: createdBy,
	}
	if slot.StartTime == "" && slot.EndTime == "" {
		if !isValidSpaceType(slot.SpaceType) {
			return nil, nil, nil, ErrInvalidSpaceType
		}
	} else {
		var err error
		if slot, err = cleanTypeSlot(slot); err != nil {
			return nil, nil, nil, err
		}
		batch.StartTime, batch.EndTime = &slot.StartTime, &slot.EndTime
	}
	batch.SpaceType = &slot.SpaceType

	return s.createBatchByType(ctx, batch, allDatesInRange(startDate, endDate), "Mantenimiento", "-")
}

func (s *BookingBatchService) createBatchByType(
	ctx context.Context, batch *domain.BookingBatch, dates []time.Time, customerName, customerPhone string,
) (*domain.BookingBatch, []time.Time, []time.Time, error) {
	price, err := s.bookingSvc.typePrice(ctx, *batch.SpaceType, batch.StartTime, batch.EndTime)
	if err != nil {
		return nil, nil, nil, err
	}
	deposit, balance := s.bookingSvc.depositAndBalance(price)
	batch.Status = domain.BatchStatusActive

	created, skipped, err := s.repo.CreateByType(ctx, batch, domain.TypeBatchBookings{
		Dates:         dates,
		CustomerName:  customerName,
		CustomerPhone: customerPhone,
		TotalPrice:    price,
		DepositAmount: deposit,
		BalanceAmount: balance,
	})
	if err != nil {
		return nil, nil, nil, fmt.Errorf("BookingBatchService.createBatchByType: %w", err)
	}
	return batch, created, skipped, nil
}

// cleanTypeSlot validates a type and its times, and returns the times as
// "HH:MM:SS".
func cleanTypeSlot(slot domain.TypeSlot) (domain.TypeSlot, error) {
	if !isValidSpaceType(slot.SpaceType) {
		return slot, ErrInvalidSpaceType
	}
	var err error
	if slot.StartTime, err = cleanSlotTime(slot.StartTime); err != nil {
		return slot, err
	}
	if slot.EndTime, err = cleanSlotTime(slot.EndTime); err != nil {
		return slot, err
	}
	return slot, nil
}

// cleanSlotTime accepts "HH:MM" and "HH:MM:SS". 24:00 is a valid end of day
// for Postgres and the default slots use it, but not for time.Parse.
func cleanSlotTime(value string) (string, error) {
	if value == "24:00" || value == "24:00:00" {
		return "24:00:00", nil
	}
	for _, layout := range []string{"15:04", "15:04:05"} {
		if t, err := time.Parse(layout, value); err == nil {
			return t.Format("15:04:05"), nil
		}
	}
	return "", ErrInvalidSlotTime
}
