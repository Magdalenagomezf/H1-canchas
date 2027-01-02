import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  addExclusiveTime, apiAs, argDay, cleanupSpace, createSpace, loginAs, loginAsAdmin, registerCustomer, TEST_PASSWORD, uniquePhone,
  type TestSpace,
} from './helpers';

// API integration tests: they call the backend directly, without a browser.
// They run before the browser E2E (project "api" in playwright.config.ts), so a
// broken API fails fast and points at the backend. They cover what the UI
// cannot show: status codes, role checks and the JSON contract the frontend reads.

let admin: APIRequestContext;
let space: TestSpace;
const tomorrow = argDay(1);

test.beforeEach(async () => {
  admin = await loginAsAdmin();
  space = await createSpace(admin);
});

test.afterEach(async () => {
  await cleanupSpace(admin, space, [tomorrow]);
  await admin.dispose();
});

test('everyone can see what can be booked, never which spaces there are', async () => {
  const c = await registerCustomer('API Spaces');
  const anon = await apiAs();
  const customer = await loginAs(c.phone, c.password);
  const phone = uniquePhone();
  const staff = await admin.post('/admin/users', {
    data: { name: 'API Recepción', phone, password: TEST_PASSWORD, role: 'receptionist' },
  });
  expect(staff.status()).toBe(201);
  const receptionist = await loginAs(phone, TEST_PASSWORD);

  const types = await anon.get('/space-types');
  expect(types.status()).toBe(200);
  const listed: unknown[] = await types.json();
  expect(listed.filter((type) => type === 'cancha_padel')).toHaveLength(1);
  expect(listed.every((type) => typeof type === 'string')).toBe(true);

  for (const path of ['/spaces', `/spaces/${space.id}`, `/spaces/${space.id}/slots?date=${tomorrow}`]) {
    expect((await anon.get(path)).status()).toBe(401);
    expect((await customer.get(path)).status()).toBe(403);
    expect((await receptionist.get(path)).status()).toBe(200);
  }
  await anon.dispose();
  await customer.dispose();
  await receptionist.dispose();
  await admin.delete(`/admin/users/${(await staff.json()).id}`);
});

test('staff get the space and slot fields the panel reads', async () => {
  const list = await admin.get('/spaces');
  expect(list.status()).toBe(200);
  const spaces: { id: number }[] = await list.json();
  expect(spaces.map((s) => s.id)).toContain(space.id);

  const detail = await admin.get(`/spaces/${space.id}`);
  expect(detail.status()).toBe(200);
  expect(await detail.json()).toMatchObject({
    id: space.id,
    name: space.name,
    type: 'cancha_padel',
    price_per_slot: space.price,
  });

  const slots = await admin.get(`/spaces/${space.id}/slots?date=${tomorrow}`);
  expect(slots.status()).toBe(200);
  // A new space also gets the default timed slots, besides the one createSpace adds.
  const body: Record<string, unknown>[] = await slots.json();
  const untimed = body.find((s) => s.label === space.slotLabel);
  expect(untimed).toMatchObject({ id: expect.any(Number), available: true });
  // A slot without a time omits start_time (undefined, not null): that crashed the space page once.
  expect(untimed).not.toHaveProperty('start_time');
  // Timed slots carry a clock time the frontend parses with timeToMinutes ("...T10:00:00Z" or "10:00").
  const timed = body.find((s) => s.start_time !== undefined);
  expect(timed?.start_time).toMatch(/(^|T)\d{2}:\d{2}/);
  expect(timed?.end_time).toMatch(/(^|T)\d{2}:\d{2}/);

  expect((await admin.get('/spaces/999999999')).status()).toBe(404);
});

test('protected routes reject a missing token, an invalid token and the wrong role', async () => {
  const anon = await apiAs();
  expect((await anon.get('/me')).status()).toBe(401);
  expect((await anon.get('/admin/bookings')).status()).toBe(401);
  await anon.dispose();

  const forged = await apiAs('not-a-valid-token');
  expect((await forged.get('/me')).status()).toBe(401);
  await forged.dispose();

  const c = await registerCustomer('API Roles');
  const customer = await loginAs(c.phone, c.password);
  expect((await customer.get('/me')).status()).toBe(200);
  expect((await customer.get('/admin/bookings')).status()).toBe(403);
  expect((await customer.get('/admin/users')).status()).toBe(403);
  expect(
    (await customer.post('/spaces', { data: { name: 'x', type: 'cancha_padel', price_per_slot: 1 } })).status(),
  ).toBe(403);
  await customer.dispose();
});

test('every answer carries the security headers, errors included', async () => {
  const anon = await apiAs();
  for (const res of [await anon.get('/health'), await anon.get('/bookings')]) {
    const headers = res.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['content-security-policy']).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(headers['strict-transport-security']).toContain('max-age=');
    expect(headers['referrer-policy']).toBe('no-referrer');
  }
  await anon.dispose();
});

test('login with a wrong password answers 401', async () => {
  const c = await registerCustomer('API Login');
  const anon = await apiAs();
  const res = await anon.post('/auth/login', { data: { phone: c.phone, password: 'wrong-password' } });
  expect(res.status()).toBe(401);
  await anon.dispose();
});

test('after 5 login attempts a phone answers 429, even with the right password', async () => {
  const c = await registerCustomer('API Login Limit');
  const anon = await apiAs();
  for (let i = 0; i < 5; i++) {
    const res = await anon.post('/auth/login', { data: { phone: c.phone, password: 'wrong-password' } });
    expect(res.status()).toBe(401);
  }
  const blocked = await anon.post('/auth/login', { data: { phone: c.phone, password: c.password } });
  expect(blocked.status()).toBe(429);
  expect(Number(blocked.headers()['retry-after'])).toBeGreaterThan(0);
  expect((await blocked.json()).code).toBe('too_many_attempts');
  await anon.dispose();
});

test('a password reset request answers the same whether the email has an account or not', async () => {
  const c = await registerCustomer('API Reset');
  const anon = await apiAs();

  const known = await anon.post('/auth/password-reset', { data: { email: c.email } });
  const unknown = await anon.post('/auth/password-reset', { data: { email: `nobody-${Date.now()}@example.com` } });
  expect(known.status()).toBe(202);
  expect(unknown.status()).toBe(202);
  expect(await known.json()).toEqual(await unknown.json());
  expect(await known.json()).toEqual({ message: expect.any(String) });

  expect((await anon.post('/auth/password-reset', { data: {} })).status()).toBe(400);
  await anon.dispose();
});

test('a password reset confirm rejects a bad token and a bad password', async () => {
  const anon = await apiAs();

  const badToken = await anon.post('/auth/password-reset/confirm', { data: { token: 'not-a-real-token', password: 'nueva-clave' } });
  expect(badToken.status()).toBe(400);
  expect(await badToken.json()).toMatchObject({ code: 'invalid_reset_token', error: expect.any(String) });

  for (const password of ['12345', 'a'.repeat(73)]) {
    const res = await anon.post('/auth/password-reset/confirm', { data: { token: 'not-a-real-token', password } });
    expect(res.status()).toBe(400);
    expect(await res.json()).not.toHaveProperty('code');
  }
  await anon.dispose();
});

test('a password reset check rejects a missing or made-up token', async () => {
  const anon = await apiAs();
  for (const data of [{ token: 'not-a-real-token' }, { token: '' }, {}]) {
    const res = await anon.post('/auth/password-reset/check', { data });
    expect(res.status()).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'invalid_reset_token', error: expect.any(String) });
  }
  await anon.dispose();
});

test('a booked slot becomes unavailable and a second booking gets 409', async () => {
  const target = await addExclusiveTime(admin, space);
  const first = await registerCustomer('API Primero');
  const second = await registerCustomer('API Segundo');
  const firstApi = await loginAs(first.phone, first.password);
  const secondApi = await loginAs(second.phone, second.password);
  const booking = { ...target, booking_date: tomorrow };

  const created = await firstApi.post('/bookings', { data: booking });
  expect(created.status()).toBe(201);
  expect(await created.json()).toMatchObject({
    id: expect.any(Number),
    booking_date: tomorrow,
    status: 'pending',
    deposit_status: 'unpaid',
  });

  const slots: { start_time?: string; available: boolean }[] =
    await (await admin.get(`/spaces/${space.id}/slots?date=${tomorrow}`)).json();
  expect(slots.find((s) => s.start_time?.includes(target.start_time))?.available).toBe(false);

  const conflict = await secondApi.post('/bookings', { data: booking });
  expect(conflict.status()).toBe(409);

  await firstApi.dispose();
  await secondApi.dispose();
});

interface TypeDay {
  price_per_slot: number;
  slots: { label: string; start_time: string; end_time: string; available: boolean }[];
}

async function typeSlot(api: APIRequestContext, target: { space_type: string; start_time: string }) {
  const res = await api.get(`/availability?type=${target.space_type}&date=${tomorrow}`);
  expect(res.status()).toBe(200);
  const day: TypeDay = await res.json();
  return { day, slot: day.slots.find((s) => s.start_time === target.start_time) };
}

test('booking by type assigns a space and never tells how many are left', async () => {
  const target = await addExclusiveTime(admin, space);
  const anon = await apiAs();
  const first = await registerCustomer('API Tipo Uno');
  const second = await registerCustomer('API Tipo Dos');
  const firstApi = await loginAs(first.phone, first.password);
  const secondApi = await loginAs(second.phone, second.password);

  const before = await typeSlot(anon, target);
  expect(before.slot?.available).toBe(true);
  expect(Object.keys(before.day).sort()).toEqual(['date', 'price_per_slot', 'slots', 'space_type']);
  expect(Object.keys(before.slot!).sort()).toEqual(['available', 'end_time', 'label', 'start_time']);

  const booking = { ...target, booking_date: tomorrow };
  expect((await anon.post('/bookings', { data: booking })).status()).toBe(401);
  const created = await firstApi.post('/bookings', { data: booking });
  expect(created.status()).toBe(201);
  const mine = await created.json();
  expect(mine).toMatchObject({ status: 'pending', total_price: before.day.price_per_slot });
  // The customer is never told which space it is: not its id or name, nor the id of its slot. Staff are.
  const list: (typeof mine)[] = await (await firstApi.get('/bookings')).json();
  for (const b of [mine, await (await firstApi.get(`/bookings/${mine.id}`)).json(), ...list]) {
    expect(b.space).toEqual({ type: 'cancha_padel' });
    expect(b.slot).not.toHaveProperty('id');
  }
  expect(await (await admin.get(`/bookings/${mine.id}`)).json()).toMatchObject({
    space: { id: space.id, name: space.name, type: 'cancha_padel' },
  });

  expect((await typeSlot(anon, target)).slot?.available).toBe(false);
  expect((await secondApi.post('/bookings', { data: booking })).status()).toBe(409);

  // Nobody chooses the space: asking for one is an error, with or without the type.
  expect((await secondApi.post('/bookings', { data: { ...booking, space_id: space.id } })).status()).toBe(400);
  const bySpace = { space_id: space.id, slot_id: 1, booking_date: tomorrow };
  expect((await secondApi.post('/bookings', { data: bySpace })).status()).toBe(400);
  expect((await secondApi.post('/bookings', { data: { ...booking, start_time: '02:59' } })).status()).toBe(400);
  expect((await anon.get(`/availability?type=tenis&date=${tomorrow}`)).status()).toBe(400);
  expect((await anon.get('/availability?type=cancha_padel')).status()).toBe(400);

  await anon.dispose();
  await firstApi.dispose();
  await secondApi.dispose();
});

// Runs against QA too: it only sets the price the type already has.
test('the price belongs to the type of space, never to one space', async () => {
  const path = '/prices/cancha_padel';
  expect((await admin.put(path, { data: { price_per_slot: space.price } })).status()).toBe(200);
  expect((await admin.put(path, { data: { price_per_slot: 0 } })).status()).toBe(400);
  expect((await admin.put('/prices/tenis', { data: { price_per_slot: space.price } })).status()).toBe(400);

  const other = { name: space.name, price_per_slot: space.price + 1 };
  expect((await admin.put(`/spaces/${space.id}`, { data: other })).status()).toBe(409);
  expect((await admin.post('/spaces', { data: { ...other, type: 'cancha_padel' } })).status()).toBe(409);
  expect((await admin.put(`/spaces/${space.id}`, { data: { name: space.name, description: 'Creado por los tests E2E' } })).status()).toBe(200);
  expect(await (await admin.get(`/spaces/${space.id}`)).json()).toMatchObject({ price_per_slot: space.price });

  const c = await registerCustomer('API Precio');
  const customer = await loginAs(c.phone, c.password);
  expect((await customer.put(path, { data: { price_per_slot: space.price } })).status()).toBe(403);
  await customer.dispose();
});

test('staff book, repeat and block by type of space', async () => {
  const target = await addExclusiveTime(admin, space);
  const customer = { customer_name: 'API Tipo Staff', customer_phone: uniquePhone() };
  const days = { start_date: tomorrow, end_date: tomorrow };
  const weekday = new Date(`${tomorrow}T00:00:00Z`).getUTCDay();

  const manual = await admin.post('/bookings/manual', { data: { ...target, ...customer, booking_date: tomorrow } });
  expect(manual.status()).toBe(201);
  const { id: manualId } = await manual.json();

  // The only space at that time is taken: the block says so.
  const blockAll = { ...target, ...days, scope: 'all', reason: 'E2E bloqueo' };
  const skipped = await admin.post('/bookings/block', { data: blockAll });
  expect(skipped.status()).toBe(201);
  expect(await skipped.json()).toMatchObject({ created_dates: [], skipped_dates: [tomorrow] });
  expect((await admin.patch(`/bookings/${manualId}/cancel`)).status()).toBe(200);

  for (const [path, data] of [
    ['/bookings/recurring', { ...target, ...customer, ...days, weekday, note: 'E2E turno fijo' }],
    ['/bookings/block', { ...blockAll, scope: 'one' }],
    ['/bookings/block', blockAll],
  ] as const) {
    const res = await admin.post(path, { data });
    expect(res.status()).toBe(201);
    const { batch, created_dates } = await res.json();
    expect(created_dates).toEqual([tomorrow]);
    expect((await typeSlot(admin, target)).slot?.available).toBe(false);

    const batches: { id: number }[] = await (await admin.get('/bookings/batches')).json();
    expect(batches.find((b) => b.id === batch.id)).toMatchObject({
      by_type: true,
      space: { type: 'cancha_padel' },
      start_time: target.start_time,
      all_spaces: 'scope' in data && data.scope === 'all',
    });

    expect((await admin.patch(`/bookings/batches/${batch.id}/cancel`)).status()).toBe(200);
    expect((await typeSlot(admin, target)).slot?.available).toBe(true);
  }

  const noScope = { ...target, ...days, reason: 'E2E bloqueo' };
  expect((await admin.post('/bookings/block', { data: noScope })).status()).toBe(400);
});

test("a customer cannot see another customer's booking, staff can", async () => {
  const target = await addExclusiveTime(admin, space);
  const owner = await registerCustomer('API Duenio');
  const other = await registerCustomer('API Otro');
  const ownerApi = await loginAs(owner.phone, owner.password);
  const otherApi = await loginAs(other.phone, other.password);

  const created = await ownerApi.post('/bookings', {
    data: { ...target, booking_date: tomorrow },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();

  expect((await ownerApi.get(`/bookings/${id}`)).status()).toBe(200);
  expect((await otherApi.get(`/bookings/${id}`)).status()).toBe(403);
  expect((await otherApi.patch(`/bookings/${id}/cancel`)).status()).toBe(403);
  expect((await admin.get(`/bookings/${id}`)).status()).toBe(200);

  await ownerApi.dispose();
  await otherApi.dispose();
});

test('staff manual booking is confirmed and validates its input', async () => {
  const target = await addExclusiveTime(admin, space);

  const invalid = await admin.post('/bookings/manual', {
    data: { ...target, booking_date: tomorrow, customer_phone: uniquePhone() },
  });
  expect(invalid.status()).toBe(400);

  const created = await admin.post('/bookings/manual', {
    data: {
      ...target,
      booking_date: tomorrow,
      customer_name: 'API Manual',
      customer_phone: uniquePhone(),
    },
  });
  expect(created.status()).toBe(201);
  expect(await created.json()).toMatchObject({ status: 'confirmed', customer: { name: 'API Manual' } });
});

// A close cannot be undone and these tests also run against QA, so they never
// close a day: they only read one and check what a close rejects.
test('the cash close reads a day by method and rejects invalid closes', async () => {
  const res = await admin.get(`/admin/cash-close?date=${argDay(0)}`);
  expect(res.status()).toBe(200);
  const day = await res.json();
  expect(day.date).toBe(argDay(0));
  expect(day.totals.map((t: { method: string }) => t.method)).toEqual([
    'efectivo', 'transferencia', 'posnet', 'mercado_pago',
  ]);
  expect(day).toHaveProperty('close');

  expect((await admin.get('/admin/cash-close?date=14-12-2026')).status()).toBe(400);
  expect((await admin.post('/admin/cash-close', { data: { date: tomorrow, counted_cash: 0 } })).status()).toBe(400);
  expect((await admin.post('/admin/cash-close', { data: { date: argDay(0) } })).status()).toBe(400);
  expect(
    (await admin.post('/admin/cash-close', { data: { date: argDay(0), counted_cash: -1 } })).status(),
  ).toBe(400);

  const c = await registerCustomer('API Cash');
  const customer = await loginAs(c.phone, c.password);
  expect((await customer.get(`/admin/cash-close?date=${argDay(0)}`)).status()).toBe(403);
  expect(
    (await customer.post('/admin/cash-close', { data: { date: argDay(0), counted_cash: 0 } })).status(),
  ).toBe(403);
  await customer.dispose();
});

// Same rule as above: never close or correct a real day, these also run against QA.
test('the cash close recount is admin only and needs a closed day and a reason', async () => {
  const neverClosed = '2001-01-01';
  const noReason = await admin.patch('/admin/cash-close', { data: { date: neverClosed, counted_cash: 0, reason: ' ' } });
  expect(noReason.status()).toBe(400);
  expect((await noReason.json()).code).toBe('correction_reason_required');
  expect(
    (await admin.patch('/admin/cash-close', { data: { date: neverClosed, counted_cash: 0, reason: 'x' } })).status(),
  ).toBe(404);
  expect((await admin.patch('/admin/cash-close', { data: { date: neverClosed, reason: 'x' } })).status()).toBe(400);

  const c = await registerCustomer('API Recount');
  const customer = await loginAs(c.phone, c.password);
  expect(
    (await customer.patch('/admin/cash-close', { data: { date: neverClosed, counted_cash: 0, reason: 'x' } })).status(),
  ).toBe(403);
  await customer.dispose();
});

// Voiding a collect is the admin's call only, always with a reason (a cashier who could void alone
// could keep cash and leave the close square). The collect lands on today, which may already be
// closed in QA: the admin then sends a reason, which an open day ignores.
test('only the admin voids a collect, always with a reason, and the day lists the void', async () => {
  const target = await addExclusiveTime(admin, space);
  const created = await admin.post('/bookings/manual', {
    data: { ...target, booking_date: tomorrow, customer_name: 'API Void', customer_phone: uniquePhone() },
  });
  expect(created.status()).toBe(201);
  const id: number = (await created.json()).id;
  const payment = (api: APIRequestContext, data: Record<string, string>) =>
    api.patch(`/bookings/${id}/payment`, { data: { kind: 'deposit', ...data } });

  const nothingToVoid = await payment(admin, { payment_status: 'unpaid', reason: 'x' });
  expect(nothingToVoid.status()).toBe(409);
  expect((await nothingToVoid.json()).code).toBe('not_voidable');

  const collected = await payment(admin, { payment_status: 'paid', payment_method: 'efectivo', reason: 'API: cobro de prueba' });
  expect(collected.status()).toBe(200);

  const phone = uniquePhone();
  const staff = await admin.post('/admin/users', {
    data: { name: 'API Recepción', phone, password: TEST_PASSWORD, role: 'receptionist' },
  });
  expect(staff.status()).toBe(201);
  const receptionist = await loginAs(phone, TEST_PASSWORD);

  const byReceptionist = await payment(receptionist, { payment_status: 'unpaid', reason: 'me equivoqué' });
  expect(byReceptionist.status()).toBe(403);
  expect((await byReceptionist.json()).code).toBe('void_requires_admin');

  const noReason = await payment(admin, { payment_status: 'unpaid', reason: '  ' });
  expect(noReason.status()).toBe(400);
  expect((await noReason.json()).code).toBe('void_reason_required');

  expect((await payment(admin, { payment_status: 'unpaid', reason: 'API: anulación de prueba' })).status()).toBe(200);
  expect((await (await admin.get(`/bookings/${id}`)).json()).deposit_status).toBe('unpaid');

  const day = await (await admin.get(`/admin/cash-close?date=${argDay(0)}`)).json();
  expect(day.voids).toContainEqual(
    expect.objectContaining({
      booking_id: id, kind: 'deposit', method: 'efectivo', customer_name: 'API Void', reason: 'API: anulación de prueba',
    }),
  );

  // Once cancelled, the booking cannot be collected any more.
  expect((await admin.patch(`/bookings/${id}/cancel`)).status()).toBe(200);
  const afterCancel = await payment(admin, { payment_status: 'paid', payment_method: 'efectivo', reason: 'API: cobro de prueba' });
  expect(afterCancel.status()).toBe(409);
  expect((await afterCancel.json()).code).toBe('not_collectible');

  await receptionist.dispose();
  await admin.delete(`/admin/users/${(await staff.json()).id}`);
});
