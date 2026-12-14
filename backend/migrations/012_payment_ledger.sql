-- 012: turn payments into the ledger of collected money (E7, "registro de cobros").
--
-- Run with: psql -v ON_ERROR_STOP=1 -f 012_payment_ledger.sql
--
-- Every collection (deposit or balance, manual or Mercado Pago) is one row:
--   method       how it was paid (same values as bookings.*_method)
--   recorded_by  staff member who collected it (NULL for Mercado Pago)
--   paid_at      when the money came in; NULL means not collected
--
-- No backfill: rows written before this migration keep paid_at NULL and stay
-- out of the daily cash close. They are test data (decision of 2026-12-14).

BEGIN;

ALTER TABLE payments
    ADD COLUMN IF NOT EXISTS method VARCHAR(20) NULL
        CHECK (method IN ('efectivo', 'transferencia', 'posnet', 'mercado_pago')),
    ADD COLUMN IF NOT EXISTS recorded_by BIGINT NULL REFERENCES users(id),
    ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_payments_paid_at
ON payments (paid_at)
WHERE paid_at IS NOT NULL;

COMMIT;
