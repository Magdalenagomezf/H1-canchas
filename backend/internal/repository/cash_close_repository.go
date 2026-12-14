package repository

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"

	"H1-canchas/internal/domain"
	"H1-canchas/pkg/database"

	"github.com/jmoiron/sqlx"
)

type cashCloseRepo struct {
	db *sqlx.DB
}

func NewCashCloseRepository(db *sqlx.DB) *cashCloseRepo {
	return &cashCloseRepo{db: db}
}

// rowQuerier is satisfied by both *sqlx.DB and database.Tx.
type rowQuerier interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

const argentinaZone = `'America/Argentina/Buenos_Aires'`

// BeginTx opens a transaction for a close or a correction.
func (r *cashCloseRepo) BeginTx(ctx context.Context) (database.Tx, error) {
	return r.db.BeginTxx(ctx, nil)
}

// LockDay takes a transaction-scoped lock on day (YYYY-MM-DD), so a close
// and a collect or undo of the same day never interleave.
func (r *cashCloseRepo) LockDay(ctx context.Context, tx database.Tx, day string) error {
	var one int
	err := tx.QueryRowContext(ctx,
		`SELECT 1 FROM pg_advisory_xact_lock(hashtext('cash_close:' || $1::date::text))`, day,
	).Scan(&one)
	if err != nil {
		return fmt.Errorf("cashCloseRepo.LockDay: %w", err)
	}
	return nil
}

// ArgToday returns the Argentina calendar day of the transaction's now(),
// the same clock that stamps paid_at.
func (r *cashCloseRepo) ArgToday(ctx context.Context, tx database.Tx) (string, error) {
	var day string
	err := tx.QueryRowContext(ctx,
		`SELECT to_char((now() AT TIME ZONE `+argentinaZone+`)::date, 'YYYY-MM-DD')`,
	).Scan(&day)
	if err != nil {
		return "", fmt.Errorf("cashCloseRepo.ArgToday: %w", err)
	}
	return day, nil
}

// totalsQuery sums the money that came in on the DATE in $1 (Argentina
// time), one column pair per method. Only approved rows with paid_at count:
// rows from before migration 012 and undone collects stay out. The range
// form lets the paid_at index be used.
const totalsQuery = `
	SELECT
		COALESCE(SUM(amount) FILTER (WHERE method = 'efectivo'), 0),
		COUNT(*) FILTER (WHERE method = 'efectivo'),
		COALESCE(SUM(amount) FILTER (WHERE method = 'transferencia'), 0),
		COUNT(*) FILTER (WHERE method = 'transferencia'),
		COALESCE(SUM(amount) FILTER (WHERE method = 'posnet'), 0),
		COUNT(*) FILTER (WHERE method = 'posnet'),
		COALESCE(SUM(amount) FILTER (WHERE method = 'mercado_pago'), 0),
		COUNT(*) FILTER (WHERE method = 'mercado_pago')
	FROM payments
	WHERE status = 'approved'
	AND paid_at >= ($1::date::timestamp AT TIME ZONE ` + argentinaZone + `)
	AND paid_at < (($1::date + 1)::timestamp AT TIME ZONE ` + argentinaZone + `)`

func totalsByMethod(ctx context.Context, q rowQuerier, day string) ([]domain.MethodTotal, error) {
	totals := []domain.MethodTotal{
		{Method: domain.PaymentMethodCash},
		{Method: domain.PaymentMethodTransfer},
		{Method: domain.PaymentMethodPosnet},
		{Method: domain.PaymentMethodMercadoPago},
	}
	err := q.QueryRowContext(ctx, totalsQuery, day).Scan(
		&totals[0].Total, &totals[0].Count,
		&totals[1].Total, &totals[1].Count,
		&totals[2].Total, &totals[2].Count,
		&totals[3].Total, &totals[3].Count,
	)
	if err != nil {
		return nil, fmt.Errorf("cashCloseRepo.TotalsByMethod: %w", err)
	}
	return totals, nil
}

// TotalsByMethod returns the four methods, in order, for day (YYYY-MM-DD).
func (r *cashCloseRepo) TotalsByMethod(ctx context.Context, day string) ([]domain.MethodTotal, error) {
	return totalsByMethod(ctx, r.db, day)
}

// TotalsByMethodTx is TotalsByMethod inside tx: it sees the tx's own writes.
func (r *cashCloseRepo) TotalsByMethodTx(ctx context.Context, tx database.Tx, day string) ([]domain.MethodTotal, error) {
	return totalsByMethod(ctx, tx, day)
}

const closeQuery = `
	SELECT
		c.id,
		c.close_date,
		c.expected_cash,
		c.expected_transfer,
		c.expected_posnet,
		c.expected_mercado_pago,
		c.counted_cash,
		c.notes,
		c.closed_by,
		u.name,
		c.closed_at
	FROM cash_closes c
	JOIN users u ON u.id = c.closed_by
	WHERE c.close_date = $1::date`

func getCloseByDate(ctx context.Context, q rowQuerier, day string) (*domain.CashClose, error) {
	var c domain.CashClose
	err := q.QueryRowContext(ctx, closeQuery, day).Scan(
		&c.ID,
		&c.CloseDate,
		&c.ExpectedCash,
		&c.ExpectedTransfer,
		&c.ExpectedPosnet,
		&c.ExpectedMercadoPago,
		&c.CountedCash,
		&c.Notes,
		&c.ClosedBy,
		&c.ClosedByName,
		&c.ClosedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("cashCloseRepo.GetByDate: %w", err)
	}
	return &c, nil
}

// GetByDate returns the close of day (YYYY-MM-DD), or nil, nil if the day
// is not closed.
func (r *cashCloseRepo) GetByDate(ctx context.Context, day string) (*domain.CashClose, error) {
	return getCloseByDate(ctx, r.db, day)
}

// GetByDateTx is GetByDate inside tx.
func (r *cashCloseRepo) GetByDateTx(ctx context.Context, tx database.Tx, day string) (*domain.CashClose, error) {
	return getCloseByDate(ctx, tx, day)
}

// Create stores the close of c.CloseDate. It returns false, without error,
// when that day was already closed: the UNIQUE on close_date settles two
// closes at the same time.
func (r *cashCloseRepo) Create(ctx context.Context, tx database.Tx, c *domain.CashClose) (bool, error) {
	query := `
		INSERT INTO cash_closes (
			close_date,
			expected_cash,
			expected_transfer,
			expected_posnet,
			expected_mercado_pago,
			counted_cash,
			notes,
			closed_by
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (close_date) DO NOTHING
		RETURNING id`

	var id int64
	err := tx.QueryRowContext(
		ctx,
		query,
		c.CloseDate.Format("2006-01-02"),
		c.ExpectedCash,
		c.ExpectedTransfer,
		c.ExpectedPosnet,
		c.ExpectedMercadoPago,
		c.CountedCash,
		c.Notes,
		c.ClosedBy,
	).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("cashCloseRepo.Create: %w", err)
	}
	c.ID = id
	return true, nil
}

// UpdateAmounts replaces the expected amounts and the counted cash of a close.
func (r *cashCloseRepo) UpdateAmounts(ctx context.Context, tx database.Tx, closeID int64, a domain.CloseAmounts) error {
	var id int64
	err := tx.QueryRowContext(ctx, `
		UPDATE cash_closes
		SET expected_cash = $1,
			expected_transfer = $2,
			expected_posnet = $3,
			expected_mercado_pago = $4,
			counted_cash = $5
		WHERE id = $6
		RETURNING id`,
		a.ExpectedCash, a.ExpectedTransfer, a.ExpectedPosnet, a.ExpectedMercadoPago, a.CountedCash, closeID,
	).Scan(&id)
	if err != nil {
		return fmt.Errorf("cashCloseRepo.UpdateAmounts: %w", err)
	}
	return nil
}

// AddCorrection logs one admin correction of a closed day.
func (r *cashCloseRepo) AddCorrection(ctx context.Context, tx database.Tx, c *domain.CashCloseCorrection) error {
	before, err := json.Marshal(c.Before)
	if err != nil {
		return fmt.Errorf("cashCloseRepo.AddCorrection: %w", err)
	}
	after, err := json.Marshal(c.After)
	if err != nil {
		return fmt.Errorf("cashCloseRepo.AddCorrection: %w", err)
	}

	err = tx.QueryRowContext(ctx, `
		INSERT INTO cash_close_corrections (close_id, kind, booking_id, detail, reason, before, after, corrected_by)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id`,
		c.CloseID, c.Kind, c.BookingID, c.Detail, c.Reason, before, after, c.CorrectedBy,
	).Scan(&c.ID)
	if err != nil {
		return fmt.Errorf("cashCloseRepo.AddCorrection: %w", err)
	}
	return nil
}

// ListCorrections returns the corrections of a close, oldest first.
func (r *cashCloseRepo) ListCorrections(ctx context.Context, closeID int64) ([]domain.CashCloseCorrection, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT k.id, k.close_id, k.kind, k.booking_id, k.detail, k.reason, k.before, k.after,
			k.corrected_by, u.name, k.corrected_at
		FROM cash_close_corrections k
		JOIN users u ON u.id = k.corrected_by
		WHERE k.close_id = $1
		ORDER BY k.corrected_at, k.id`, closeID)
	if err != nil {
		return nil, fmt.Errorf("cashCloseRepo.ListCorrections: %w", err)
	}
	defer rows.Close()

	corrections := []domain.CashCloseCorrection{}
	for rows.Next() {
		var c domain.CashCloseCorrection
		var before, after []byte
		if err := rows.Scan(&c.ID, &c.CloseID, &c.Kind, &c.BookingID, &c.Detail, &c.Reason, &before, &after,
			&c.CorrectedBy, &c.CorrectedByName, &c.CorrectedAt); err != nil {
			return nil, fmt.Errorf("cashCloseRepo.ListCorrections: %w", err)
		}
		if err := json.Unmarshal(before, &c.Before); err != nil {
			return nil, fmt.Errorf("cashCloseRepo.ListCorrections: %w", err)
		}
		if err := json.Unmarshal(after, &c.After); err != nil {
			return nil, fmt.Errorf("cashCloseRepo.ListCorrections: %w", err)
		}
		corrections = append(corrections, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("cashCloseRepo.ListCorrections: %w", err)
	}
	return corrections, nil
}

// ListVoids returns the manual collects paid on day (Argentina time) that an
// admin voided later, oldest void first. Rows cancelled before migration 015
// carry no void data and are left out.
func (r *cashCloseRepo) ListVoids(ctx context.Context, day string) ([]domain.CashVoid, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT p.booking_id, p.kind, p.method, p.amount, COALESCE(b.customer_name, cu.name, ''),
			p.cancel_reason, p.cancelled_by, u.name, p.cancelled_at
		FROM payments p
		JOIN bookings b ON b.id = p.booking_id
		LEFT JOIN users cu ON cu.id = b.customer_user_id
		JOIN users u ON u.id = p.cancelled_by
		WHERE p.status = 'cancelled'
		AND p.provider = 'manual'
		AND p.cancelled_by IS NOT NULL
		AND p.paid_at >= ($1::date::timestamp AT TIME ZONE `+argentinaZone+`)
		AND p.paid_at < (($1::date + 1)::timestamp AT TIME ZONE `+argentinaZone+`)
		ORDER BY p.cancelled_at, p.id`, day)
	if err != nil {
		return nil, fmt.Errorf("cashCloseRepo.ListVoids: %w", err)
	}
	defer rows.Close()

	voids := []domain.CashVoid{}
	for rows.Next() {
		var v domain.CashVoid
		if err := rows.Scan(&v.BookingID, &v.Kind, &v.Method, &v.Amount, &v.CustomerName,
			&v.Reason, &v.VoidedBy, &v.VoidedByName, &v.VoidedAt); err != nil {
			return nil, fmt.Errorf("cashCloseRepo.ListVoids: %w", err)
		}
		voids = append(voids, v)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("cashCloseRepo.ListVoids: %w", err)
	}
	return voids, nil
}
