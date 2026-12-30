package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"H1-canchas/internal/domain"

	"github.com/lib/pq"
)

// maxAssignTries caps the retries when other bookings keep taking the space
// just chosen. Each lost try means someone else booked one, so a real venue
// never gets near it.
const maxAssignTries = 50

// slotIsFree is the condition of a slot without an active booking that day.
// It expects space_slots as ss and the date as the given expression. Expired
// holds count as taken: release them first with ExpireAllStalePending.
func slotIsFree(date string) string {
	return `NOT EXISTS (
			SELECT 1 FROM bookings taken
			WHERE taken.space_id = ss.space_id
			AND taken.slot_id = ss.id
			AND taken.booking_date = ` + date + `
			AND taken.status IN ('pending', 'confirmed')
		)`
}

// GetTypePrice returns the price of a type of space, or nil when no active
// space of that type has the given time. Nil times mean any time.
// All the spaces of a type should cost the same; if they do not, the lowest
// price is the one shown and charged, whichever space is assigned.
func (r *bookingRepo) GetTypePrice(ctx context.Context, spaceType string, startTime, endTime *string) (*float64, error) {
	query := `
		SELECT (SELECT MIN(price_per_slot) FROM spaces WHERE type = $1 AND is_active)
		FROM space_slots ss
		JOIN spaces s ON s.id = ss.space_id
		WHERE s.type = $1 AND s.is_active AND ss.is_active
		AND ss.start_time IS NOT NULL
		AND ($2::time IS NULL OR (ss.start_time = $2::time AND ss.end_time = $3::time))
		LIMIT 1`

	var price float64
	err := r.db.GetContext(ctx, &price, query, spaceType, startTime, endTime)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("bookingRepo.GetTypePrice: %w", err)
	}
	return &price, nil
}

// GetTypeAvailability returns the times of a type of space on a date. The
// slots of all its spaces are grouped by start and end time. Slots without a
// fixed time are left out: they cannot be matched between spaces.
func (r *bookingRepo) GetTypeAvailability(ctx context.Context, spaceType string, date time.Time) ([]domain.TypeSlotAvailability, error) {
	// An expired hold does not take the slot: booking releases it first.
	query := `
		SELECT
			MIN(ss.label) AS label,
			ss.start_time::text AS start_time,
			ss.end_time::text AS end_time,
			BOOL_OR(NOT EXISTS (
				SELECT 1 FROM bookings b
				WHERE b.space_id = ss.space_id
				AND b.slot_id = ss.id
				AND b.booking_date = $2
				AND (
					b.status = 'confirmed'
					OR (b.status = 'pending' AND (b.expires_at IS NULL OR b.expires_at >= now()))
				)
			)) AS available
		FROM space_slots ss
		JOIN spaces s ON s.id = ss.space_id
		WHERE s.type = $1 AND s.is_active AND ss.is_active
		AND ss.start_time IS NOT NULL
		GROUP BY ss.start_time, ss.end_time
		ORDER BY ss.start_time, ss.end_time`

	var slots []domain.TypeSlotAvailability
	if err := r.db.SelectContext(ctx, &slots, query, spaceType, date); err != nil {
		return nil, fmt.Errorf("bookingRepo.GetTypeAvailability: %w", err)
	}
	return slots, nil
}

// CreateInFreeSpace books the slot in any space of the type that is free that
// day and fills in b.ID, b.SpaceID and b.SlotID. It returns false when none is
// left. The space is chosen and booked in one statement; if another booking
// takes it at that moment (unique_active_booking), it tries the next one.
func (r *bookingRepo) CreateInFreeSpace(ctx context.Context, b *domain.Booking, slot domain.TypeSlot) (bool, error) {
	if _, err := r.ExpireAllStalePending(ctx); err != nil {
		return false, fmt.Errorf("bookingRepo.CreateInFreeSpace: %w", err)
	}

	from := `
		FROM space_slots ss
		JOIN spaces s ON s.id = ss.space_id
		WHERE s.type = $1 AND s.is_active AND ss.is_active
		AND ss.start_time = $2::time AND ss.end_time = $3::time
		AND ` + slotIsFree("$4::date")

	insert := `
		INSERT INTO bookings (
			space_id, slot_id, booking_date,
			customer_user_id, created_by, customer_name, customer_phone,
			status, total_price, deposit_amount, expires_at, balance_amount
		)
		SELECT ss.space_id, ss.id, $4::date,
			$5::bigint, $6::bigint, $7::varchar, $8::varchar,
			$9::varchar, $10::numeric, $11::numeric, $12::timestamp, $13::numeric
		` + from + `
		ORDER BY ss.space_id, ss.id
		LIMIT 1
		ON CONFLICT (space_id, slot_id, booking_date) WHERE status IN ('pending', 'confirmed') DO NOTHING
		RETURNING id, space_id, slot_id`

	for range maxAssignTries {
		err := r.db.QueryRowContext(ctx, insert,
			slot.SpaceType, slot.StartTime, slot.EndTime, b.BookingDate,
			b.CustomerUserID, b.CreatedBy, b.CustomerName, b.CustomerPhone,
			b.Status, b.TotalPrice, b.DepositAmount, b.ExpiresAt, b.BalanceAmount,
		).Scan(&b.ID, &b.SpaceID, &b.SlotID)
		if err == nil {
			return true, nil
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return false, fmt.Errorf("bookingRepo.CreateInFreeSpace: %w", err)
		}

		// Nothing inserted: either no space is free, or the chosen one was
		// taken at the last moment and another may still be free.
		var free bool
		err = r.db.GetContext(ctx, &free, `SELECT EXISTS (SELECT 1 `+from+`)`,
			slot.SpaceType, slot.StartTime, slot.EndTime, b.BookingDate)
		if err != nil {
			return false, fmt.Errorf("bookingRepo.CreateInFreeSpace: %w", err)
		}
		if !free {
			return false, nil
		}
	}
	return false, nil
}

// CreateByType inserts a batch that targets a type of space and its bookings,
// all in one transaction. On each date and time it books one free space, or
// every free one when batch.AllSpaces is set.
//
// It returns one entry per date and time: in done when the batch got what it
// asked for, in skipped when it did not (no space free, or, with AllSpaces,
// some space already had a booking; the free ones are blocked anyway).
func (r *bookingBatchRepo) CreateByType(ctx context.Context, batch *domain.BookingBatch, b domain.TypeBatchBookings) (done, skipped []time.Time, err error) {
	// Outside the transaction, so it does not keep those rows locked.
	if _, err := r.db.ExecContext(ctx, expireStaleHoldsQuery); err != nil {
		return nil, nil, fmt.Errorf("bookingBatchRepo.CreateByType: expiring holds: %w", err)
	}

	tx, err := r.db.BeginTxx(ctx, nil)
	if err != nil {
		return nil, nil, fmt.Errorf("bookingBatchRepo.CreateByType: %w", err)
	}
	defer tx.Rollback()

	// One batch at a time per type: the retry below goes back to earlier dates
	// while holding later ones, so two batches could wait for each other
	// forever. Single bookings hold nothing while they wait, so they skip this.
	if _, err := tx.ExecContext(ctx, `SELECT pg_advisory_xact_lock(hashtext('batch_by_type:' || $1::text))`, batch.SpaceType); err != nil {
		return nil, nil, fmt.Errorf("bookingBatchRepo.CreateByType: locking the type: %w", err)
	}

	err = tx.QueryRowContext(ctx, `
		INSERT INTO booking_batches (
			type, space_type, start_time, end_time, all_spaces,
			weekday, start_date, end_date, reason, created_by, status
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		RETURNING id, created_at`,
		batch.Type, batch.SpaceType, batch.StartTime, batch.EndTime, batch.AllSpaces,
		batch.Weekday, batch.StartDate, batch.EndDate, batch.Reason, batch.CreatedBy, batch.Status,
	).Scan(&batch.ID, &batch.CreatedAt)
	if err != nil {
		return nil, nil, fmt.Errorf("bookingBatchRepo.CreateByType: %w", err)
	}

	days := make([]string, len(b.Dates))
	for i, d := range b.Dates {
		days[i] = d.Format("2006-01-02")
	}

	target := `
		FROM unnest($1::date[]) AS d(day)
		CROSS JOIN space_slots ss
		JOIN spaces s ON s.id = ss.space_id`
	matches := `
		WHERE s.type = $2 AND s.is_active AND ss.is_active
		AND ss.start_time IS NOT NULL
		AND ($3::time IS NULL OR (ss.start_time = $3::time AND ss.end_time = $4::time))`

	// $5 is the batch: with one space per time, a time it already has is done.
	pending := target + matches + `
		AND ` + slotIsFree("d.day") + `
		AND ($6::boolean OR NOT EXISTS (
			SELECT 1 FROM bookings mine
			JOIN space_slots ms ON ms.id = mine.slot_id
			WHERE mine.batch_id = $5::bigint
			AND mine.booking_date = d.day
			AND ms.start_time = ss.start_time AND ms.end_time = ss.end_time
		))`
	args := []any{pq.Array(days), batch.SpaceType, batch.StartTime, batch.EndTime, batch.ID, batch.AllSpaces}

	pick := `SELECT DISTINCT ON (d.day, ss.start_time, ss.end_time)`
	if batch.AllSpaces {
		pick = `SELECT`
	}
	insert := `
		INSERT INTO bookings (
			space_id, slot_id, booking_date, batch_id,
			created_by, customer_name, customer_phone,
			status, total_price, deposit_amount, balance_amount
		)
		` + pick + ` ss.space_id, ss.id, d.day, $5::bigint,
			$7::bigint, $8::varchar, $9::varchar,
			'confirmed', $10::numeric, $11::numeric, $12::numeric
		` + pending + `
		ORDER BY d.day, ss.start_time, ss.end_time, ss.space_id, ss.id
		ON CONFLICT (space_id, slot_id, booking_date) WHERE status IN ('pending', 'confirmed') DO NOTHING`
	insertArgs := append(append([]any{}, args...),
		batch.CreatedBy, b.CustomerName, b.CustomerPhone, b.TotalPrice, b.DepositAmount, b.BalanceAmount)

	// One pass is enough unless another booking takes a chosen space at that
	// moment; then the times left over get another free space.
	for range maxAssignTries {
		if _, err := tx.ExecContext(ctx, insert, insertArgs...); err != nil {
			return nil, nil, fmt.Errorf("bookingBatchRepo.CreateByType: booking: %w", err)
		}
		var left bool
		if err := tx.GetContext(ctx, &left, `SELECT EXISTS (SELECT 1 `+pending+`)`, args...); err != nil {
			return nil, nil, fmt.Errorf("bookingBatchRepo.CreateByType: %w", err)
		}
		if !left {
			break
		}
	}

	var results []struct {
		Day  time.Time `db:"day"`
		Done bool      `db:"done"`
	}
	err = tx.SelectContext(ctx, &results, `
		SELECT d.day, CASE WHEN $6::boolean THEN COUNT(mine.id) = COUNT(ss.id) ELSE COUNT(mine.id) > 0 END AS done
		`+target+`
		LEFT JOIN bookings mine
			ON mine.batch_id = $5::bigint AND mine.slot_id = ss.id AND mine.booking_date = d.day
		`+matches+`
		GROUP BY d.day, ss.start_time, ss.end_time
		ORDER BY d.day, ss.start_time, ss.end_time`, args...)
	if err != nil {
		return nil, nil, fmt.Errorf("bookingBatchRepo.CreateByType: reading result: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, nil, fmt.Errorf("bookingBatchRepo.CreateByType: commit: %w", err)
	}

	for _, res := range results {
		if res.Done {
			done = append(done, res.Day)
		} else {
			skipped = append(skipped, res.Day)
		}
	}
	return done, skipped, nil
}
