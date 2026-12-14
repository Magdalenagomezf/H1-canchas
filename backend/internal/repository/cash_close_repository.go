package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"H1-canchas/internal/domain"

	"github.com/jmoiron/sqlx"
)

type cashCloseRepo struct {
	db *sqlx.DB
}

func NewCashCloseRepository(db *sqlx.DB) *cashCloseRepo {
	return &cashCloseRepo{db: db}
}

// dayRange turns the DATE in $1 (a calendar day in Argentina) into the
// [start, end) instants of that day, so the paid_at index can be used.
const dayRange = `
	paid_at >= ($1::date::timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')
	AND paid_at < (($1::date + 1)::timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')`

// TotalsByMethod sums the money that came in on day (YYYY-MM-DD, Argentina
// time), by payment method. Only approved rows with paid_at count: rows from
// before migration 012 and undone collects stay out.
func (r *cashCloseRepo) TotalsByMethod(ctx context.Context, day string) ([]domain.MethodTotal, error) {
	query := `
		SELECT method, SUM(amount) AS total, COUNT(*) AS count
		FROM payments
		WHERE status = 'approved'
		AND method IS NOT NULL
		AND ` + dayRange + `
		GROUP BY method
		ORDER BY method`

	var totals []domain.MethodTotal
	if err := r.db.SelectContext(ctx, &totals, query, day); err != nil {
		return nil, fmt.Errorf("cashCloseRepo.TotalsByMethod: %w", err)
	}
	return totals, nil
}

// GetByDate returns the close of day (YYYY-MM-DD), or nil, nil if the day
// is not closed.
func (r *cashCloseRepo) GetByDate(ctx context.Context, day string) (*domain.CashClose, error) {
	query := `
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
			u.name AS closed_by_name,
			c.closed_at
		FROM cash_closes c
		JOIN users u ON u.id = c.closed_by
		WHERE c.close_date = $1::date`

	var close domain.CashClose
	err := r.db.GetContext(ctx, &close, query, day)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("cashCloseRepo.GetByDate: %w", err)
	}
	return &close, nil
}

// Create stores the close of c.CloseDate. It returns false, without error,
// when that day was already closed: the UNIQUE on close_date settles two
// closes at the same time.
func (r *cashCloseRepo) Create(ctx context.Context, c *domain.CashClose) (bool, error) {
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
	err := r.db.QueryRowContext(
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
