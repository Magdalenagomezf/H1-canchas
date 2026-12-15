-- 014: admin corrections of a closed day (E7, "bloqueo del día cerrado").
--
-- Run with: psql -v ON_ERROR_STOP=1 -f 014_cash_close_corrections.sql
--
-- Once a day is closed only the admin can collect, undo a collect or recount
-- the cash of that day, and must say why. Each correction refreshes the
-- close's expected amounts from the ledger and is logged here: what changed
-- (before/after amounts of the close and a readable detail), who, when and why.

BEGIN;

CREATE TABLE IF NOT EXISTS cash_close_corrections (
    id           BIGSERIAL PRIMARY KEY,
    close_id     BIGINT NOT NULL REFERENCES cash_closes(id),
    kind         VARCHAR(20) NOT NULL CHECK (kind IN ('collect', 'undo', 'recount')),
    booking_id   BIGINT NULL REFERENCES bookings(id),
    detail       TEXT NOT NULL,
    reason       TEXT NOT NULL,
    before       JSONB NOT NULL,
    after        JSONB NOT NULL,
    corrected_by BIGINT NOT NULL REFERENCES users(id),
    corrected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_close_corrections_close_id
ON cash_close_corrections (close_id);

COMMIT;
