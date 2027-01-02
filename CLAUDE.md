# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project structure

```
H1-canchas/
├── backend/      # Go REST API (Gin)
│   ├── cmd/      # Entry point
│   ├── config/
│   ├── internal/ # controllers, service, repository, domain, middleware, dto
│   ├── migrations/
│   └── pkg/      # jwt, database
├── frontend/     # React + TypeScript + Vite
│   └── src/
├── docker-compose.yml
└── CLAUDE.md
```

## Commands

All backend commands must be run from the `backend/` directory.

```bash
# Run the server
cd backend && go run ./cmd/main.go

# Build binary (build the package ./cmd, not ./cmd/main.go: only then Go embeds
# the git commit that GET /health reports)
cd backend && go build -o h1-canchas ./cmd

# Smoke test a running backend (optionally checking the commit it reports)
bash scripts/smoke.sh http://localhost:8080 $(git rev-parse --short HEAD)

# Run tests
cd backend && go test ./...

# Run a single package's tests
cd backend && go test ./internal/service/...

# Start the database (Docker) — run from project root
docker-compose up -d

# Stop the database
docker-compose down

# Normalize existing phone numbers to E.164 (dry run; add --apply to write).
# Required right after deploying the phase-1 backend, see RESUMEN-PROYECTO.md.
cd backend && go run ./cmd/normalize-phones

# Frontend dev server
cd frontend && npm run dev

# Frontend build
cd frontend && npm run build

# Frontend unit tests (Vitest; pure logic in src/lib, tests next to the code as *.test.ts)
cd frontend && npm test

# Frontend unit tests with coverage of src/lib (fails under 90%; report in frontend/coverage)
cd frontend && npm run test:coverage

# Backend coverage (CI fails when the total drops under the MIN_COVERAGE floor in ci.yml)
cd backend && go test -coverprofile=coverage.out ./... && go tool cover -func=coverage.out

# API integration tests (Playwright without a browser, frontend/e2e/api.spec.ts): status codes,
# role checks and the JSON contract. Same variables as the E2E, without E2E_BASE_URL.
cd frontend && E2E_API_URL=http://localhost:8080 E2E_ADMIN_PHONE=<admin phone> E2E_ADMIN_PASSWORD=<admin password> npm run test:api

# E2E tests (Playwright, frontend/e2e). The app must be running; each test creates and
# cleans its own data through an admin account. First time: npx playwright install chromium
cd frontend && E2E_BASE_URL=http://localhost:5173 E2E_API_URL=http://localhost:8080 \n  E2E_ADMIN_PHONE=<admin phone> E2E_ADMIN_PASSWORD=<admin password> npm run e2e
```

CI (`.github/workflows/ci.yml`) runs on every PR and push to `main`: backend `go vet`, `go build` and `go test -race` against a Postgres 16 service (with `REQUIRE_DB=1`, so the repository integration tests fail instead of skipping when the database is missing), a smoke test (`scripts/smoke.sh`) against a fresh build that must report the PR's commit, frontend `npm run lint`, `npm run test:coverage` and `npm run build`, a coverage summary per side in the run's summary page (coverage is a floor against drops, not a target: backend total at least `MIN_COVERAGE`, frontend `src/lib` at least 90%), and, against a throwaway stack, the API integration tests followed by the Playwright E2E tests (Postgres + backend + `vite preview`, seeded with `frontend/e2e/ci-seed.sql`). The E2E answer the Mercado Pago preference call themselves, because CI has no MP credentials. Run the same checks locally before pushing.

Deploys go only through `.github/workflows/deploy.yml`, triggered when CI passes on `main`, one job per stage, each waiting for the previous one: `qa` (deploy to QA → smoke) → `qa-integration` (API integration against QA) → `qa-e2e` (E2E against QA, then deletes the test data) → manual approval (GitHub environment `production`) → deploy to PROD → smoke. Each run deploys the commit CI verified (Render deploy hook with `ref=<sha>`, Vercel CLI from a checkout of that commit); provider auto-deploys are off. Setup, migrations, promotion and rollback: `docs/DEPLOY.md`. The test data cleanup is `scripts/qa-cleanup.sql` (only rows the tests mark; CI's E2E job checks it removes them and nothing else), also runnable by hand with `.github/workflows/qa-cleanup.yml`. A new kind of test data must carry the same marks, or the script must learn it.

There is no migration runner wired into the app — migrations in `backend/migrations/` must be applied manually against the PostgreSQL database (e.g. with `psql`). Run them in order (001 → 016).

## Environment

**Backend:** copy `backend/.env.example` to `backend/.env`.

- Required: `JWT_SECRET`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_WEBHOOK_URL`.
- Database: either `DATABASE_URL` (full connection string, takes precedence) or `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`.
- Optional (with defaults): `PORT` (`8080`), `ALLOWED_ORIGIN` (`http://localhost:5173`), `BOOKING_HOLD_TTL_MINUTES` (`20`), `DEPOSIT_PERCENTAGE` (`0.15`), `BOOKING_EXPIRY_SWEEP_INTERVAL_MINUTES` (`2`), `FRONTEND_URL` (`http://localhost:5173`, used for links in emails), `EMAIL_FROM` (`H1 Canchas <onboarding@resend.dev>`), `RESEND_API_KEY` (default empty: emails are only logged — recipient and subject — and never sent), `GOOGLE_CLIENT_ID` (OAuth Web client ID for Google login; default empty: `POST /auth/google` answers 503 and the rest of the app works).

**Frontend:** copy `frontend/.env.example` to `frontend/.env` (`VITE_API_URL`, default `http://localhost:8080`). Optional: `VITE_GOOGLE_CLIENT_ID` (same value as the backend `GOOGLE_CLIENT_ID`; empty hides the Google button). Vite reads it only at startup.

## Architecture

The app is a REST API (Gin) for booking sports courts ("canchas") and event spaces. Entry point is `backend/cmd/main.go`, which wires dependencies manually — no DI framework.

**Layer structure (dependency direction: controller → service → repository → DB):**

- `internal/domain/` — plain structs and constants (`User`, `Space`, `SpaceSlot`, `Booking`, `Payment`, `BookingBatch`, role/status constants). No logic here.
- `internal/repository/` — raw SQL via `sqlx`. Repositories return `nil, nil` when a row is not found; services are responsible for turning that into `ErrNotFound`.
- `internal/service/` — business logic. Each service defines the repo interface it needs (dependency inversion). `service/errors.go` is the single source of truth for all domain errors.
- `internal/controllers/` — HTTP handlers using Gin. Parse requests, call services, map `service.Err*` to HTTP status codes.
- `internal/dto/` — request/response structs used only in the controller layer.
- `internal/middleware/` — `Auth(jwtSecret)` validates the Bearer token and sets `user_id`/`role` in the Gin context. `RequireRole(...)` gates routes by role.
- `config/` — loads `.env` into a `Config` struct passed to everything that needs it.
- `pkg/` — shared utilities: `pkg/google/` (Google ID token verifier, via `idtoken`), `pkg/jwt.go` (token generation/parsing), `pkg/database/postgres.go` (DB connection), `pkg/mercadopago/` (Checkout Pro client, preferences, payment lookup, webhook signature verification).

**Auth model:** JWT, HS256, 24-hour expiry. Claims carry `user_id` and `role`. Three roles: `customer`, `receptionist`, `admin`.

**Security headers:** `middleware.SecurityHeaders` sets HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` and `Referrer-Policy: no-referrer` on every API response (the API only answers JSON). The frontend's headers live in `frontend/vercel.json`; its CSP is enforced, and its `connect-src` lists the QA and PROD API URLs, so a new API URL (own domain, another server) must be added there first or the app can no longer reach the backend. The same goes for any new third-party script, font or iframe.

**Attempt limits (`internal/ratelimit`, in memory):** `POST /auth/login` allows 5 attempts per normalized phone every 15 minutes, counted before looking the account up (unknown phones are limited the same, so the answer reveals nothing) and reset by a successful login. Every request to an `/auth/*` route also counts against 300 per minute per client IP (high enough for the CI suites) (`middleware.RateLimitByIP`); the IP comes from `X-Forwarded-For` and can be faked, so it only stops careless floods. Over a limit: 429 with `code: "too_many_attempts"`, a `Retry-After` header and the minutes to wait in `error`. The counts live in the process: a restart clears them, and several instances would each count on their own.

**Google login:** `POST /auth/google` takes a Google ID token, finds the user by `google_sub`, links an existing `customer` with the same email, or creates a `customer` with `phone = NULL` and `password_hash = NULL`. Staff accounts are never linked (403). `users.phone`, `users.password_hash` and `users.google_sub` are nullable (`*string` in `domain.User`); a CHECK guarantees at least a password or a `google_sub`. Booking online requires a phone (`ErrProfilePhoneMissing`, HTTP 422 with `code: "phone_required"`); users set it with `PATCH /me`.

**Password reset:** `POST /auth/password-reset` `{email}` always answers 202 with the same body and emails the link in a background goroutine, so neither the answer nor its timing reveals whether the account exists. The link is `FRONTEND_URL/restablecer-contrasena#token=<token>` (fragment: the token never reaches server logs). Tokens are 32 bytes from `crypto/rand`; `password_reset_tokens` stores only their SHA-256, they last 1 hour, and a user gets at most one every 2 minutes. `POST /auth/password-reset/confirm` `{token, password}` answers 204, or 400 with `code: "invalid_reset_token"` for any unknown, used or expired token or inactive user; it sets the password and invalidates all of the user's pending tokens in one transaction. `POST /auth/password-reset/check` `{token}` answers 204 or the same 400 without using the token up; the reset page calls it on load so a used or expired link shows its message before the form. Both share the redeemable-token conditions (`redeemableTokenWhere`). It works for Google-only accounts too. Existing JWTs stay valid until they expire.

**Booking model:** A `Booking` can be created by a registered user (`CustomerUserID` set) or manually by staff (`CustomerUserID` nil, `CustomerName`/`CustomerPhone` set). A unique partial index on `(space_id, slot_id, booking_date)` WHERE `status IN ('pending','confirmed')` enforces availability at the DB level. The booking insert itself looks for a free space, but the DB index is the final guard.

Online bookings start as `pending` with a hold (`expires_at`, default 20 min) to pay the deposit. A background ticker in `cmd/main.go` moves stale holds to `expired`. Payment is split into two independent parts: `deposit_status` and `balance_status`.

**Payments (Mercado Pago Checkout Pro):** the webhook never trusts the notification payload — it always re-fetches the payment from the MP API, which is the real security barrier. `x-signature` is checked but a mismatch only logs a WARN (Checkout Pro sends legacy IPN notifications whose signature never validates). Handling is idempotent.

**Payment ledger ("registro de cobros"):** `payments` is also the record of collected money, for the daily cash close. Money came in when `status = 'approved'` and `paid_at` is set; `method` and `recorded_by` (staff, NULL for Mercado Pago) say how and who. Manual collects (`PATCH /bookings/:id/payment`) flip the booking and insert the row in one transaction; the flip is conditional (`*_status <> 'paid'`), so a double or concurrent collect of the same part answers 409 and writes no second row. Only a `confirmed` booking that is not a maintenance block can be collected by hand (otherwise 409 `code: "not_collectible"`); the check locks the booking row in the same transaction, so a concurrent cancellation is seen. Voiding is not restricted by the booking status. Voiding a collect ("anular cobro", `PATCH /bookings/:id/payment` with `payment_status: "unpaid"`) is admin only (receptionist: 403 `code: "void_requires_admin"`) and always needs a `reason` (blank: 400 `code: "void_reason_required"`), because a cashier who could void alone could keep cash and leave the close square. Only a part paid by a manual collect can be voided (unpaid or Mercado Pago: 409 `code: "not_voidable"`). In the same transaction the part goes back to unpaid and the manual row is marked `cancelled` with `cancelled_by`, `cancelled_at` and `cancel_reason` (migration 015); `GET /admin/cash-close` lists in `voids` the voided collects paid that day. Mercado Pago rows get `paid_at` the first time the webhook records `approved`. Rows written before migration 012 have `paid_at` NULL and stay out of the cash close (test data).

**Daily cash close ("cierre del día"):** one close per calendar day (Argentina time) for the whole venue. `GET /admin/cash-close?date=` sums the ledger of that day by method (always the four methods, in order) and returns the close or `null`. `POST /admin/cash-close` `{date, counted_cash, notes?}` stores a snapshot of the expected amounts with the cash the staff member counted (`closed_by` comes from the token); the difference is counted minus expected cash. A second close of the same day answers 409 (UNIQUE on `close_date`), a future day 400. Opening float and cash taken out of the drawer are not modeled yet (pending decision).

**Closed day lock and corrections:** a manual collect while today (Argentina) is closed answers 409 `code: "day_closed"` to a receptionist. An admin can collect with a `reason` (blank: 400 `code: "correction_reason_required"`), and an admin void of a collect paid on a closed day corrects that close too; in the same transaction the close's expected amounts are refreshed from the ledger and a row in `cash_close_corrections` logs what changed (before/after amounts, detail), who, when and why. `PATCH /admin/cash-close` `{date, counted_cash, reason}` (admin only) recounts a closed day the same way, which also absorbs Mercado Pago payments recorded after the close (the webhook is never blocked). Closes, collects and undos of the same day take a transaction-scoped advisory lock on that day, so a collect either lands in the close's snapshot or is blocked. `GET /admin/cash-close` returns the corrections inside `close`.

**Booking batches:** staff can create recurring weekly bookings (`recurring_teacher`) or maintenance blocks (`maintenance`). Both materialize real `confirmed` bookings tagged with `batch_id` (max range 366 days); already-taken dates are skipped. Cancelling a batch cancels only today's and future bookings.

**Booking by type of space:** nobody chooses a specific space, staff included (business decision). `GET /availability?type=&date=` (public) groups the slots of every active space of a type by start and end time and says only whether each time is available, never how many spaces are left. `POST /bookings`, `/bookings/manual`, `/bookings/recurring` and `/bookings/block` take `space_type` + `start_time` + `end_time` ("HH:MM"), and any `space_id` or `slot_id` answers 400 (`dto.TypeSlotFields`); the system assigns a free space, and answers 409 only when none is left. Choosing and inserting is one statement with `ON CONFLICT DO NOTHING` on `unique_active_booking`, retried on the next space if someone takes it at that moment (`repository/booking_by_type.go`). The price belongs to the type: `PUT /prices/:type` `{price_per_slot}` sets it on all its active spaces, for new bookings only. The first space of a type sets its price; `POST /spaces` and `PUT /spaces/:id` may leave `price_per_slot` out, and a different one answers 409 (compared in cents; sending back the price the space already has is fine). Creating a space and changing the price of its type take the same per-type advisory lock, so a new space never keeps an old price. Should the spaces of a type still differ, the lowest price is the one shown and charged. A block by type needs `scope`: `one` or `all` spaces (which one is only told in the reason), and without times it covers the whole day; `skipped_dates` lists the dates where a space was already booked. New batches have `space_id` NULL and `space_type` set (migration 016); the ones created before still have their space. The public schedule screen (`/canchas/:tipo`) shows the space in 3D (`frontend/src/components/scene/`, three.js in its own chunk; its photo replaces it without a graphics card, on a very slow device, if the download fails or for types not built yet) and books by type; so does the staff panel (`frontend/src/components/staff/`). The home page opens with the whole club in the same 3D (`ClubScene`) and links to the schedule screen. The assigned space is stored but not shown to anyone: panel, "Mis reservas", payment page and email say only the type. The API does not send a customer the id or name of the space, nor the id of its slot (`dto.BookingDetailFor`); staff get them.

**Route access summary:**
- Public: `GET /health` (pings the database: 200 `{status, db, commit}`, or 503 when the database is unreachable; `commit` comes from `APP_COMMIT`, then `RENDER_GIT_COMMIT` (set by Render), then the git revision embedded at build time, `unknown` under `go run`), `GET /space-types` (the types with an active space, never which or how many), `GET /availability`, `POST /payments/webhook`, `POST /auth/register`, `POST /auth/login`, `POST /auth/google`, `POST /auth/password-reset`, `POST /auth/password-reset/confirm`, `POST /auth/password-reset/check`
- Any authenticated user: `GET /me`, `PATCH /me`, `POST /bookings`, `GET /bookings` (own bookings), `GET /bookings/:id`, `PATCH /bookings/:id/cancel`, `POST /bookings/:id/payments`
- Receptionist: `GET /spaces`, `GET /spaces/:id`, `GET /spaces/:id/slots`, `PUT /spaces/:id`, `PUT /prices/:type`, `GET /admin/bookings`, `POST /bookings/manual`, `POST /bookings/recurring`, `POST /bookings/block`, `GET /bookings/batches`, `PATCH /bookings/batches/:id/cancel`, `PATCH /bookings/:id/payment` (collect only; voiding is admin only), `GET /admin/cash-close?date=YYYY-MM-DD`, `POST /admin/cash-close`
- Admin: all of the above + `PATCH /admin/cash-close`, `POST /spaces`, `POST /spaces/:id/slots`, `DELETE /spaces/:id`, `DELETE /admin/spaces/:id`, `GET/POST /admin/users`, `PATCH /admin/users/:id/role`, `DELETE /admin/users/:id`

Only admins can create spaces — receptionists can edit them but not create them (business decision).

## Project state

For full context on implemented endpoints, deferred decisions, design decisions, bugs fixed, and what's pending for the frontend phase, read `RESUMEN-PROYECTO.md`.
