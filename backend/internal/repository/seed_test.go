package repository

import (
	"context"
	"fmt"

	"H1-canchas/internal/domain"
	"H1-canchas/pkg/database"
)

// Seeds for the repository tests. The app never inserts a booking or a batch
// for a chosen space (see booking_by_type.go), but the tests need rows with a
// known space, slot and state. The bookings Create takes a transaction so a
// test can leave it open and play a concurrent customer.

func (r *bookingRepo) Create(ctx context.Context, tx database.Tx, b *domain.Booking) (int64, error) {
	query := `
		INSERT INTO bookings (
			customer_user_id,
			created_by,
			customer_name,
			customer_phone,
			space_id,
			slot_id,
			booking_date,
			status,
			total_price,
			deposit_amount,
			expires_at,
			balance_amount,
			batch_id
		)
		VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
		)
		RETURNING id`

	var id int64
	err := tx.QueryRowContext(
		ctx,
		query,
		b.CustomerUserID,
		b.CreatedBy,
		b.CustomerName,
		b.CustomerPhone,
		b.SpaceID,
		b.SlotID,
		b.BookingDate,
		b.Status,
		b.TotalPrice,
		b.DepositAmount,
		b.ExpiresAt,
		b.BalanceAmount,
		b.BatchID,
	).Scan(&id)
	if err != nil {
		return 0, fmt.Errorf("bookingRepo.Create: %w", err)
	}
	return id, nil
}

func (r *bookingBatchRepo) Create(ctx context.Context, b *domain.BookingBatch) (int64, error) {
	query := `
		INSERT INTO booking_batches (
			type, space_id, slot_id, weekday, start_date, end_date, reason, created_by, status
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING id, created_at`

	var id int64
	err := r.db.QueryRowContext(
		ctx, query,
		b.Type, b.SpaceID, b.SlotID, b.Weekday, b.StartDate, b.EndDate, b.Reason, b.CreatedBy, b.Status,
	).Scan(&id, &b.CreatedAt)
	if err != nil {
		return 0, fmt.Errorf("bookingBatchRepo.Create: %w", err)
	}
	return id, nil
}

