-- 015: record who voided a manual collect, when and why (E7, "anular cobro").
--
-- Run with: psql -v ON_ERROR_STOP=1 -f 015_payment_voids.sql
--
-- Only an admin voids a collect, always with a reason. The row stays in the
-- ledger as 'cancelled' and these columns say who voided it and why, so the
-- cash close of the day it had been paid can list it.

BEGIN;

ALTER TABLE payments
    ADD COLUMN IF NOT EXISTS cancelled_by BIGINT NULL REFERENCES users(id),
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS cancel_reason TEXT NULL;

COMMIT;
