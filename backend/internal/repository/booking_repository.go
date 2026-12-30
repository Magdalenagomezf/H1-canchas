package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"

	"H1-canchas/internal/domain"
	"H1-canchas/pkg/database"

	"github.com/jmoiron/sqlx"
)

type bookingRepo struct {
	db *sqlx.DB
}

func NewBookingRepository(db *sqlx.DB) *bookingRepo {
	return &bookingRepo{db: db}
}

// BeginTx abre una transacción nueva.
// El service la maneja: hace commit si todo sale bien, rollback si algo falla.
func (r *bookingRepo) BeginTx(ctx context.Context) (database.Tx, error) {
	return r.db.BeginTxx(ctx, nil)
}

// GetByID busca una reserva por ID.
// Si no existe, devuelve nil, nil.
// El service decide si eso significa ErrNotFound.
func (r *bookingRepo) GetByID(ctx context.Context, id int64) (*domain.Booking, error) {
	query := `
		SELECT
			id,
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
			deposit_status,
			deposit_method,
			deposit_recorded_by,
			expires_at,
			balance_amount,
			balance_status,
			balance_method,
			balance_recorded_by,
			created_at,
			updated_at
		FROM bookings
		WHERE id = $1`

	var booking domain.Booking
	err := r.db.GetContext(ctx, &booking, query, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("bookingRepo.GetByID: %w", err)
	}

	return &booking, nil
}

// UpdateStatus cambia parcialmente una reserva.
// Por ejemplo: pending/confirmed -> cancelled.
// Devuelve true si realmente modificó una fila.
func (r *bookingRepo) UpdateStatus(ctx context.Context, id int64, status string) (bool, error) {
	query := `
		UPDATE bookings
		SET status = $1
		WHERE id = $2`

	result, err := r.db.ExecContext(ctx, query, status, id)
	if err != nil {
		return false, fmt.Errorf("bookingRepo.UpdateStatus: %w", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("bookingRepo.UpdateStatus rows affected: %w", err)
	}

	return rowsAffected > 0, nil
}

// GetAllWithDetails devuelve todas las reservas con JOIN a spaces, slots y users.
// Si date viene cargada, filtra por fecha.
// Si userID viene cargado, filtra por cliente (para GET /bookings del customer).
func (r *bookingRepo) GetAllWithDetails(ctx context.Context, userID *int64, date *time.Time) ([]domain.BookingDetail, error) {
	query := `
        SELECT
            b.id,
            b.booking_date,
            b.status,
            b.total_price,
            b.deposit_amount,
            b.deposit_status,
            b.deposit_method,
            b.expires_at,
            b.balance_amount,
            b.balance_status,
            b.balance_method,
            b.created_at,
            b.updated_at,
            b.customer_user_id,
            b.customer_name,
            b.customer_phone,

            s.id        AS space_id,
            s.name      AS space_name,
            s.type      AS space_type,

            sl.id         AS slot_id,
            sl.label      AS slot_label,
            sl.start_time AS slot_start_time,
            sl.end_time   AS slot_end_time,

            u.name  AS customer_user_name,
            u.phone AS customer_user_phone,
            u.email AS customer_user_email,

            b.batch_id,
            bb.type   AS batch_type,
            bb.reason AS batch_reason

        FROM bookings b
        JOIN spaces s        ON s.id  = b.space_id
        JOIN space_slots sl  ON sl.id = b.slot_id
        LEFT JOIN users u    ON u.id  = b.customer_user_id
        LEFT JOIN booking_batches bb ON bb.id = b.batch_id`

	args := []interface{}{}
	conditions := []string{}

	if userID != nil {
		conditions = append(conditions, fmt.Sprintf("b.customer_user_id = $%d", len(args)+1))
		args = append(args, *userID)
	}
	if date != nil {
		conditions = append(conditions, fmt.Sprintf("b.booking_date = $%d", len(args)+1))
		args = append(args, *date)
	}
	if len(conditions) > 0 {
		query += " WHERE " + strings.Join(conditions, " AND ")
	}

	query += ` ORDER BY b.booking_date DESC, b.created_at DESC`

	var rows []domain.BookingDetail
	err := r.db.SelectContext(ctx, &rows, query, args...)
	if err != nil {
		return nil, fmt.Errorf("bookingRepo.GetAllWithDetails: %w", err)
	}
	return rows, nil
}

// GetByIDWithDetails devuelve una reserva por ID con JOIN completo.
func (r *bookingRepo) GetByIDWithDetails(ctx context.Context, id int64) (*domain.BookingDetail, error) {
	query := `
        SELECT
            b.id,
            b.booking_date,
            b.status,
            b.total_price,
            b.deposit_amount,
            b.deposit_status,
            b.deposit_method,
            b.expires_at,
            b.balance_amount,
            b.balance_status,
            b.balance_method,
            b.created_at,
            b.updated_at,
            b.customer_user_id,
            b.customer_name,
            b.customer_phone,

            s.id        AS space_id,
            s.name      AS space_name,
            s.type      AS space_type,

            sl.id         AS slot_id,
            sl.label      AS slot_label,
            sl.start_time AS slot_start_time,
            sl.end_time   AS slot_end_time,

            u.name  AS customer_user_name,
            u.phone AS customer_user_phone,
            u.email AS customer_user_email,

            b.batch_id,
            bb.type   AS batch_type,
            bb.reason AS batch_reason

        FROM bookings b
        JOIN spaces s        ON s.id  = b.space_id
        JOIN space_slots sl  ON sl.id = b.slot_id
        LEFT JOIN users u    ON u.id  = b.customer_user_id
        LEFT JOIN booking_batches bb ON bb.id = b.batch_id
        WHERE b.id = $1`

	var row domain.BookingDetail
	err := r.db.GetContext(ctx, &row, query, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("bookingRepo.GetByIDWithDetails: %w", err)
	}
	return &row, nil
}

// ConfirmAfterPayment marca un tramo de una reserva (deposit o balance)
// como pagado tras la confirmación de un pago (webhook o marcado manual).
// Solo el tramo "deposit" afecta el ciclo de vida de status/expires_at:
// si la reserva todavía estaba pending, la pasa a confirmed y limpia el
// hold; si ya estaba en otro estado no terminal lo deja como está. El
// tramo "balance" no tiene hold ni efecto sobre status — se paga después,
// sin condicionar si la reserva está confirmada.
//
// A prueba del caso límite en el que el pago se acredita después de que
// el hold ya expiró y el slot fue tomado por otro: si la reserva está
// cancelled o expired, no hace nada (el pago queda registrado en
// payments, pero la reserva vencida no revive).
//
// database.Tx solo expone QueryRowContext (no ExecContext), así que se
// usa RETURNING id en vez de RowsAffected para detectar el "no-op".
func (r *bookingRepo) ConfirmAfterPayment(ctx context.Context, tx database.Tx, bookingID int64, kind string) (bool, error) {
	var query string
	switch kind {
	case domain.PaymentKindDeposit:
		query = `
			UPDATE bookings
			SET deposit_status = 'paid',
				expires_at = NULL,
				status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END
			WHERE id = $1
			AND status NOT IN ('cancelled', 'expired')
			RETURNING id`
	case domain.PaymentKindBalance:
		query = `
			UPDATE bookings
			SET balance_status = 'paid'
			WHERE id = $1
			AND status NOT IN ('cancelled', 'expired')
			RETURNING id`
	default:
		return false, fmt.Errorf("bookingRepo.ConfirmAfterPayment: invalid kind %q", kind)
	}

	var id int64
	err := tx.QueryRowContext(ctx, query, bookingID).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("bookingRepo.ConfirmAfterPayment: %w", err)
	}

	return true, nil
}

// ClaimConfirmationEmail reserva atómicamente el envío del mail de
// confirmación: devuelve true solo para quien logra pasar
// confirmation_email_sent_at de NULL a now(). Cualquier otro llamado
// concurrente o posterior recibe false, así el mail se envía una sola vez.
func (r *bookingRepo) ClaimConfirmationEmail(ctx context.Context, bookingID int64) (bool, error) {
	result, err := r.db.ExecContext(ctx,
		`UPDATE bookings SET confirmation_email_sent_at = now()
		 WHERE id = $1 AND confirmation_email_sent_at IS NULL`, bookingID)
	if err != nil {
		return false, fmt.Errorf("bookingRepo.ClaimConfirmationEmail: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("bookingRepo.ClaimConfirmationEmail rows affected: %w", err)
	}
	return n == 1, nil
}

// ReleaseConfirmationEmail deshace el claim para que un próximo intento
// pueda reenviar el mail (se usa cuando el envío falló).
func (r *bookingRepo) ReleaseConfirmationEmail(ctx context.Context, bookingID int64) error {
	if _, err := r.db.ExecContext(ctx,
		`UPDATE bookings SET confirmation_email_sent_at = NULL WHERE id = $1`, bookingID); err != nil {
		return fmt.Errorf("bookingRepo.ReleaseConfirmationEmail: %w", err)
	}
	return nil
}

// LockForCollect locks the booking row until tx ends and returns its current
// status and whether it is a maintenance block. A concurrent cancellation
// either commits first, and is seen here, or waits for tx.
func (r *bookingRepo) LockForCollect(ctx context.Context, tx database.Tx, id int64) (string, bool, error) {
	var status string
	var maintenance bool
	err := tx.QueryRowContext(ctx, `
		SELECT b.status, COALESCE(bb.type = $2, false)
		FROM bookings b
		LEFT JOIN booking_batches bb ON bb.id = b.batch_id
		WHERE b.id = $1
		FOR UPDATE OF b`, id, domain.BatchTypeMaintenance).Scan(&status, &maintenance)
	if err != nil {
		return "", false, fmt.Errorf("bookingRepo.LockForCollect: %w", err)
	}
	return status, maintenance, nil
}

// MarkPaidManually marca un tramo (deposit o balance) de una reserva
// como pagado a mano (efectivo, transferencia, posnet) por un miembro
// del staff, sin pasar por Mercado Pago. Corre dentro de tx para que el
// service escriba el cobro en payments en la misma transacción.
//
// Devuelve false si la reserva no existe o si ese tramo ya estaba pago:
// el UPDATE es condicional, así que dos cobros simultáneos del mismo tramo
// no pueden ganar los dos (el segundo espera el lock de la fila y, tras el
// commit del primero, ya no cumple la condición).
//
// database.Tx solo expone QueryRowContext, por eso RETURNING id.
func (r *bookingRepo) MarkPaidManually(ctx context.Context, tx database.Tx, id int64, kind, method string, recordedBy int64) (bool, error) {
	var query string
	switch kind {
	case domain.PaymentKindDeposit:
		query = `
			UPDATE bookings
			SET deposit_status = 'paid',
				deposit_method = $1,
				deposit_recorded_by = $2
			WHERE id = $3 AND deposit_status <> 'paid'
			RETURNING id`
	case domain.PaymentKindBalance:
		query = `
			UPDATE bookings
			SET balance_status = 'paid',
				balance_method = $1,
				balance_recorded_by = $2
			WHERE id = $3 AND balance_status <> 'paid'
			RETURNING id`
	default:
		return false, fmt.Errorf("bookingRepo.MarkPaidManually: invalid kind %q", kind)
	}

	var updatedID int64
	err := tx.QueryRowContext(ctx, query, method, recordedBy, id).Scan(&updatedID)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("bookingRepo.MarkPaidManually: %w", err)
	}
	return true, nil
}

// MarkUnpaidManually revierte el flag de pago manual de un tramo
// (deposit o balance) de una reserva (por ejemplo, el staff se equivocó
// al marcarla pagada). Corre dentro de tx para que el service anule el
// cobro en payments en la misma transacción. Devuelve false si la reserva
// no existe o si ese tramo no está pagado (otra anulación ganó).
func (r *bookingRepo) MarkUnpaidManually(ctx context.Context, tx database.Tx, id int64, kind string) (bool, error) {
	var query string
	switch kind {
	case domain.PaymentKindDeposit:
		query = `
			UPDATE bookings
			SET deposit_status = 'unpaid',
				deposit_method = NULL,
				deposit_recorded_by = NULL
			WHERE id = $1
			AND deposit_status = 'paid'
			RETURNING id`
	case domain.PaymentKindBalance:
		query = `
			UPDATE bookings
			SET balance_status = 'unpaid',
				balance_method = NULL,
				balance_recorded_by = NULL
			WHERE id = $1
			AND balance_status = 'paid'
			RETURNING id`
	default:
		return false, fmt.Errorf("bookingRepo.MarkUnpaidManually: invalid kind %q", kind)
	}

	var updatedID int64
	err := tx.QueryRowContext(ctx, query, id).Scan(&updatedID)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("bookingRepo.MarkUnpaidManually: %w", err)
	}
	return true, nil
}

const expireStaleHoldsQuery = `
	UPDATE bookings
	SET status = 'expired'
	WHERE status = 'pending'
	AND expires_at IS NOT NULL
	AND expires_at < now()`

// ExpireAllStalePending transiciona a 'expired' cualquier reserva pending cuyo hold
// ya venció, sin filtrar por space/slot/fecha. Corre en el ticker de background y
// antes de cada reserva: el índice único parcial no puede mirar la hora, así que
// un hold vencido ocupa el turno hasta que se transiciona.
func (r *bookingRepo) ExpireAllStalePending(ctx context.Context) (int64, error) {
	result, err := r.db.ExecContext(ctx, expireStaleHoldsQuery)
	if err != nil {
		return 0, fmt.Errorf("bookingRepo.ExpireAllStalePending: %w", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return 0, fmt.Errorf("bookingRepo.ExpireAllStalePending rows affected: %w", err)
	}

	return rowsAffected, nil
}

// CancelFutureByBatch cancela todas las reservas activas (pending/confirmed)
// de un batch cuya fecha sea >= fromDate. Las ocurrencias pasadas quedan
// como quedaron (historial), no se tocan.
func (r *bookingRepo) CancelFutureByBatch(ctx context.Context, batchID int64, fromDate time.Time) (int64, error) {
	query := `
		UPDATE bookings
		SET status = 'cancelled'
		WHERE batch_id = $1
		AND booking_date >= $2
		AND status IN ('pending', 'confirmed')`

	result, err := r.db.ExecContext(ctx, query, batchID, fromDate)
	if err != nil {
		return 0, fmt.Errorf("bookingRepo.CancelFutureByBatch: %w", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		return 0, fmt.Errorf("bookingRepo.CancelFutureByBatch rows affected: %w", err)
	}
	return rowsAffected, nil
}
