package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sort"
	"strings"

	"H1-canchas/internal/domain"
	"H1-canchas/pkg/database"

	"github.com/jmoiron/sqlx"
)

type paymentRepo struct {
	db *sqlx.DB
}

func NewPaymentRepository(db *sqlx.DB) *paymentRepo {
	return &paymentRepo{db: db}
}

// Create inserta un intento de pago nuevo dentro de una transacción.
// Un pago que nace aprobado (cobro manual) queda cobrado en ese momento:
// paid_at lo pone la base, así todos los cobros usan el mismo reloj.
func (r *paymentRepo) Create(ctx context.Context, tx database.Tx, p *domain.Payment) (int64, error) {
	query := `
		INSERT INTO payments (
			booking_id,
			kind,
			provider,
			preference_id,
			external_payment_id,
			status,
			amount,
			raw_status_detail,
			method,
			recorded_by,
			paid_at
		)
		VALUES (
			$1, $2, $3, $4, $5, $6::varchar, $7, $8, $9, $10,
			CASE WHEN $6::varchar = 'approved' THEN now() END
		)
		RETURNING id`

	var id int64
	err := tx.QueryRowContext(
		ctx,
		query,
		p.BookingID,
		p.Kind,
		p.Provider,
		p.PreferenceID,
		p.ExternalPaymentID,
		p.Status,
		p.Amount,
		p.RawStatusDetail,
		p.Method,
		p.RecordedBy,
	).Scan(&id)

	if err != nil {
		return 0, fmt.Errorf("paymentRepo.Create: %w", err)
	}

	return id, nil
}

// GetByID busca un pago por ID.
// Si no existe, devuelve nil, nil.
func (r *paymentRepo) GetByID(ctx context.Context, id int64) (*domain.Payment, error) {
	query := `
		SELECT
			id,
			booking_id,
			kind,
			provider,
			preference_id,
			external_payment_id,
			status,
			amount,
			raw_status_detail,
			method,
			recorded_by,
			paid_at,
			created_at,
			updated_at
		FROM payments
		WHERE id = $1`

	var payment domain.Payment
	err := r.db.GetContext(ctx, &payment, query, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("paymentRepo.GetByID: %w", err)
	}

	return &payment, nil
}

// GetLatestByBookingID devuelve el intento de pago más reciente
// para una reserva dada, para el tramo (kind) indicado. Una reserva
// tiene dos tramos independientes (deposit/balance), cada uno con su
// propio historial de intentos, así que "más reciente" solo tiene
// sentido acotado a un tramo: GenerateForBooking necesita saber si ya
// existe un intento pendiente para ESE tramo puntual antes de crear
// uno nuevo (evitar preferencias duplicadas), no el intento más
// reciente sin importar a qué tramo pertenece.
// Si no hay ninguno, devuelve nil, nil.
func (r *paymentRepo) GetLatestByBookingID(ctx context.Context, bookingID int64, kind string) (*domain.Payment, error) {
	query := `
		SELECT
			id,
			booking_id,
			kind,
			provider,
			preference_id,
			external_payment_id,
			status,
			amount,
			raw_status_detail,
			method,
			recorded_by,
			paid_at,
			created_at,
			updated_at
		FROM payments
		WHERE booking_id = $1
		AND kind = $2
		ORDER BY created_at DESC
		LIMIT 1`

	var payment domain.Payment
	err := r.db.GetContext(ctx, &payment, query, bookingID, kind)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("paymentRepo.GetLatestByBookingID: %w", err)
	}

	return &payment, nil
}

// UpdateStatus actualiza el estado de un pago dentro de una transacción.
// externalPaymentID, si viene cargado, reemplaza el valor existente
// (usado cuando el webhook confirma el ID de pago real de Mercado Pago).
// Devuelve true si realmente modificó una fila.
// La primera vez que el pago queda "approved" se anota paid_at; los
// reintentos del mismo webhook no lo mueven.
//
// database.Tx solo expone QueryRowContext (no ExecContext), así que
// se usa RETURNING id en vez de RowsAffected para detectar el "no-op".
func (r *paymentRepo) UpdateStatus(ctx context.Context, tx database.Tx, id int64, status string, rawDetail *string, externalPaymentID *string) (bool, error) {
	query := `
		UPDATE payments
		SET status = $1::varchar,
			raw_status_detail = $2,
			external_payment_id = COALESCE($3, external_payment_id),
			paid_at = COALESCE(paid_at, CASE WHEN $1::varchar = 'approved' THEN now() END)
		WHERE id = $4
		RETURNING id`

	var updatedID int64
	err := tx.QueryRowContext(ctx, query, status, rawDetail, externalPaymentID, id).Scan(&updatedID)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("paymentRepo.UpdateStatus: %w", err)
	}

	return true, nil
}

// CancelManualApproved voids the approved manual collects of a part (an
// admin's "anular cobro"), so the cash close stops counting them. The rows
// stay as history, with who voided them, when and why. Mercado Pago rows are
// never touched. It returns how many rows it voided.
func (r *paymentRepo) CancelManualApproved(ctx context.Context, tx database.Tx, bookingID int64, kind string, by int64, reason string) (int64, error) {
	query := `
		WITH cancelled AS (
			UPDATE payments
			SET status = 'cancelled',
				cancelled_by = $3,
				cancelled_at = now(),
				cancel_reason = $4
			WHERE booking_id = $1
			AND kind = $2
			AND provider = 'manual'
			AND status = 'approved'
			RETURNING id
		)
		SELECT count(*) FROM cancelled`

	var n int64
	if err := tx.QueryRowContext(ctx, query, bookingID, kind, by, reason).Scan(&n); err != nil {
		return 0, fmt.Errorf("paymentRepo.CancelManualApproved: %w", err)
	}
	return n, nil
}

// ManualApprovedPaidDays returns the days (YYYY-MM-DD, Argentina time, in
// order) on which the manual approved collects of a part were paid: the
// days an undo of that part would change. Rows without paid_at (from before
// migration 012) belong to no day.
func (r *paymentRepo) ManualApprovedPaidDays(ctx context.Context, tx database.Tx, bookingID int64, kind string) ([]string, error) {
	query := `
		SELECT COALESCE(string_agg(DISTINCT
			to_char((paid_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date, 'YYYY-MM-DD'), ','), '')
		FROM payments
		WHERE booking_id = $1
		AND kind = $2
		AND provider = 'manual'
		AND status = 'approved'
		AND paid_at IS NOT NULL`

	var joined string
	if err := tx.QueryRowContext(ctx, query, bookingID, kind).Scan(&joined); err != nil {
		return nil, fmt.Errorf("paymentRepo.ManualApprovedPaidDays: %w", err)
	}
	if joined == "" {
		return nil, nil
	}
	days := strings.Split(joined, ",")
	sort.Strings(days)
	return days, nil
}
