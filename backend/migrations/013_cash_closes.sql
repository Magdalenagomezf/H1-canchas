-- 013: daily cash close (E7, "cierre del día").
--
-- Run with: psql -v ON_ERROR_STOP=1 -f 013_cash_closes.sql
--
-- One close per calendar day (Argentina time) for the whole venue
-- (decision of 2026-12-14). The close keeps a snapshot of what was expected
-- by payment method when it was made, so later changes to the ledger do not
-- rewrite a closed day. Only cash is counted by hand; the difference is
-- counted_cash - expected_cash (negative = missing money).
--
-- Opening float and cash taken out of the drawer are not modeled yet
-- (pending decision): expected cash is only what was collected in cash.

BEGIN;

CREATE TABLE IF NOT EXISTS cash_closes (
    id                    BIGSERIAL PRIMARY KEY,
    close_date            DATE NOT NULL UNIQUE,
    expected_cash         DECIMAL(12, 2) NOT NULL,
    expected_transfer     DECIMAL(12, 2) NOT NULL,
    expected_posnet       DECIMAL(12, 2) NOT NULL,
    expected_mercado_pago DECIMAL(12, 2) NOT NULL,
    counted_cash          DECIMAL(12, 2) NOT NULL CHECK (counted_cash >= 0),
    notes                 TEXT NULL,
    closed_by             BIGINT NOT NULL REFERENCES users(id),
    closed_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;
