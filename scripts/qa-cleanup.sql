-- Deletes the data the API and E2E tests leave in QA (see frontend/e2e).
--
-- Usage (dry run by default: prints what it would delete and rolls back):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/qa-cleanup.sql
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v apply=1 -f scripts/qa-cleanup.sql
-- Optional: -v min_age_minutes=N (default 20) keeps data younger than N minutes,
-- so it never deletes the data of a test run that is still going.
--
-- It only touches rows the tests mark, so it deletes nothing else even if it
-- were pointed at the wrong database:
--   * spaces named 'E2E <tag>' with the description 'Creado por los tests E2E'
--     (helpers.ts createSpace), and everything hanging from them: slots,
--     batches, bookings, their payments and their cash close corrections;
--   * batches by type of space (no space_id) whose reason starts with 'E2E '
--     (api.spec.ts) and that have no bookings left in spaces that are kept;
--   * customers with an e2e-...@example.com email (helpers.ts registerCustomer
--     and the signup E2E) that have no bookings left.
-- Cash closes are never deleted: the tests never close a real day. A close of
-- a real QA day may keep, in its expected amounts, money a test collected.
-- One transaction: if anything fails, nothing is deleted.

\set ON_ERROR_STOP on
\if :{?apply}
\else
  \set apply 0
\endif
\if :{?min_age_minutes}
\else
  \set min_age_minutes 20
\endif

BEGIN;

CREATE TEMP TABLE test_spaces ON COMMIT DROP AS
  SELECT id FROM spaces
  WHERE name LIKE 'E2E %'
    AND description = 'Creado por los tests E2E'
    AND created_at < CURRENT_TIMESTAMP - make_interval(mins => :min_age_minutes);

CREATE TEMP TABLE test_bookings ON COMMIT DROP AS
  SELECT id FROM bookings WHERE space_id IN (SELECT id FROM test_spaces);

DELETE FROM cash_close_corrections WHERE booking_id IN (SELECT id FROM test_bookings);
DELETE FROM payments WHERE booking_id IN (SELECT id FROM test_bookings);
DELETE FROM bookings WHERE id IN (SELECT id FROM test_bookings);
DELETE FROM booking_batches WHERE space_id IN (SELECT id FROM test_spaces);
DELETE FROM booking_batches bb
  WHERE bb.space_id IS NULL
    AND bb.reason LIKE 'E2E %'
    AND bb.created_at < CURRENT_TIMESTAMP - make_interval(mins => :min_age_minutes)
    AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.batch_id = bb.id);
DELETE FROM space_slots WHERE space_id IN (SELECT id FROM test_spaces);
DELETE FROM spaces WHERE id IN (SELECT id FROM test_spaces);

-- password_reset_tokens go with the user (ON DELETE CASCADE).
CREATE TEMP TABLE test_customers ON COMMIT DROP AS
  SELECT u.id FROM users u
  WHERE u.role = 'customer'
    AND u.email LIKE 'e2e-%@example.com'
    AND u.created_at < CURRENT_TIMESTAMP - make_interval(mins => :min_age_minutes)
    AND NOT EXISTS (
      SELECT 1 FROM bookings b WHERE b.customer_user_id = u.id OR b.created_by = u.id
    );

DELETE FROM users WHERE id IN (SELECT id FROM test_customers);

SELECT
  (SELECT count(*) FROM test_spaces)    AS test_spaces,
  (SELECT count(*) FROM test_bookings)  AS test_bookings,
  (SELECT count(*) FROM test_customers) AS test_customers;

\if :apply
  COMMIT;
  \echo 'Applied: the rows above were deleted.'
\else
  ROLLBACK;
  \echo 'Dry run: nothing was deleted. Run again with -v apply=1 to delete.'
\endif
