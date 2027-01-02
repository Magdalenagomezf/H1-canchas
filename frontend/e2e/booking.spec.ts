import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { argClock } from '../src/lib/dates';
import { timeRange } from '../src/lib/schedule';
import {
  addExclusiveTime, argDay, bookingsOn, cleanupSpace, createSpace, loginAsAdmin, registerCustomer, TEST_PASSWORD,
  uniquePhone, uniqueTag, type TestSpace,
} from './helpers';

const FAKE_CHECKOUT = 'https://sandbox.mercadopago.test/checkout/e2e';

let admin: APIRequestContext;
let space: TestSpace;
let time: { start_time: string; end_time: string };
const tomorrow = argDay(1);

test.beforeEach(async ({ page }) => {
  admin = await loginAsAdmin();
  space = await createSpace(admin);
  // The system assigns any space of the type: only a time of its own keeps the test in its space.
  time = await addExclusiveTime(admin, space);
  // Creating the preference calls the real Mercado Pago API, which CI has no
  // credentials for: answer it here and check that the app sends the user there.
  await page.route('**/bookings/*/payments', (route) =>
    route.fulfill({
      json: { preference_id: 'e2e', init_point: FAKE_CHECKOUT, sandbox_init_point: FAKE_CHECKOUT },
    }),
  );
});

test.afterEach(async () => {
  await cleanupSpace(admin, space, [tomorrow]);
  await admin.dispose();
});

const timeButton = (page: Page) =>
  page.getByRole('group', { name: 'Turnos' }).getByRole('button', { name: timeRange(time) });

async function chooseTomorrow(page: Page) {
  await page.goto('/canchas/padel');
  // Second day in the row = tomorrow, so the time is never in the past.
  await page.getByRole('group', { name: 'Seleccioná el día' }).getByRole('button').nth(1).click();
  await timeButton(page).click();
  await page.getByRole('button', { name: 'Reservar turno' }).click();
}

test('a new customer registers and books a time up to the Mercado Pago checkout', async ({ page }) => {
  const name = `E2E Cliente ${uniqueTag()}`;

  await page.goto('/login');
  await page.getByRole('tab', { name: 'Registrarme' }).click();
  await page.getByLabel('Nombre completo').fill(name);
  await page.getByLabel('Teléfono').fill(uniquePhone());
  await page.getByLabel('Email').fill(`e2e-${uniqueTag()}@example.com`);
  await page.getByLabel('Contraseña', { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page).toHaveURL('/');

  await chooseTomorrow(page);

  await expect(page.getByRole('link', { name: 'Pagar la seña' })).toHaveAttribute('href', FAKE_CHECKOUT);

  const bookings = await bookingsOn(admin, tomorrow, space.id);
  expect(bookings).toHaveLength(1);
  expect(bookings[0]).toMatchObject({ status: 'pending', customer: { name } });
});

test('a visitor logs in halfway, keeps the chosen time and can change it before paying', async ({ page }) => {
  const customer = await registerCustomer(`E2E Vuelve ${uniqueTag()}`);

  await chooseTomorrow(page);
  await page.getByLabel('Teléfono').fill(customer.phone);
  await page.getByLabel('Contraseña', { exact: true }).fill(customer.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();

  await expect(timeButton(page)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Reservar turno' }).click();
  await expect(page.getByRole('link', { name: 'Pagar la seña' })).toBeVisible();

  // Changing the time gives the held one back right away, not after the 20 minutes.
  await page.getByRole('button', { name: 'Cambiar horario' }).click();
  await expect(timeButton(page)).toBeEnabled();
  const bookings = await bookingsOn(admin, tomorrow, space.id);
  expect(bookings.map((b) => b.status)).toEqual(['cancelled']);
});

test('a time with no space left shows as taken and an old address by space goes to pádel', async ({ page }) => {
  const booked = await admin.post('/bookings/manual', {
    data: {
      space_type: 'cancha_padel', ...time, booking_date: tomorrow,
      customer_name: 'E2E Ocupa', customer_phone: uniquePhone(),
    },
  });
  expect(booked.status()).toBe(201);

  await page.goto(`/canchas/${space.id}`);
  await expect(page).toHaveURL('/canchas/padel');
  await page.getByRole('group', { name: 'Seleccioná el día' }).getByRole('button').nth(1).click();
  await expect(timeButton(page)).toBeDisabled();
  await expect(timeButton(page)).toContainText('Reservado');
});

test('changing the day keeps the times in place while the new ones load', async ({ page }) => {
  let hold = false;
  let answer = () => {};
  const held = new Promise<void>((resolve) => { answer = resolve; });
  await page.route('**/availability?*', async (route) => {
    if (hold) await held;
    await route.continue();
  });
  await page.goto('/canchas/padel');
  const days = page.getByRole('group', { name: 'Seleccioná el día' });
  await days.getByRole('button').nth(1).click();
  await expect(timeButton(page)).toBeEnabled();
  const before = await days.boundingBox();

  hold = true;
  await days.getByRole('button').nth(3).click();
  // Still there, but they belong to the other day: they cannot be chosen.
  await expect(timeButton(page)).toBeDisabled();
  expect(await days.boundingBox()).toEqual(before);

  answer();
  await expect(timeButton(page)).toBeEnabled();
  expect(await days.boundingBox()).toEqual(before);
});

test('while the server wakes up the page keeps trying and says it is loading', async ({ page }) => {
  let failures = 0;
  await page.route('**/availability?*', (route) => (failures++ < 3 ? route.abort() : route.continue()));
  await page.goto('/canchas/padel');

  await expect(page.getByText('Estamos cargando los horarios.')).toBeVisible();
  await expect(page.getByText('No pudimos cargar los horarios.')).toBeHidden();

  await page.getByRole('group', { name: 'Seleccioná el día' }).getByRole('button').nth(1).click({ timeout: 15_000 });
  await expect(timeButton(page)).toBeEnabled({ timeout: 15_000 });
  await expect(page.getByText('Estamos cargando los horarios.')).toBeHidden();
});

test('a customer who left without paying the deposit can pay it from their bookings', async ({ page }) => {
  const customer = await registerCustomer(`E2E Seña ${uniqueTag()}`);
  await page.goto('/login');
  await page.getByLabel('Teléfono').fill(customer.phone);
  await page.getByLabel('Contraseña', { exact: true }).fill(customer.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL('/');

  await chooseTomorrow(page);
  const notice = page.getByText(/Tenés hasta las \d\d:\d\d para pagar la seña\. Si no la pagás, la reserva se cancela sola\./);
  await expect(notice).toBeVisible();
  const said = await notice.textContent();

  await page.getByRole('link', { name: 'Mis reservas' }).first().click();
  await expect(notice).toHaveText(said!);
  // The booking is held for 20 minutes, told in Argentina time
  const minutes = [18, 19, 20].map((m) => argClock(new Date(Date.now() + m * 60_000).toISOString()));
  expect(minutes.some((time) => said!.includes(time))).toBe(true);

  const pay = page.getByRole('button', { name: /^Pagar la seña de \$/ });
  await page.route('**/bookings/*/payments', (route) => route.fulfill({ status: 502, json: { error: 'x' } }), { times: 1 });
  await pay.click();
  await expect(page.getByRole('alert')).toHaveText('No pudimos abrir el pago. Probá de nuevo.');

  await page.route(FAKE_CHECKOUT, (route) => route.fulfill({ contentType: 'text/html', body: 'Mercado Pago' }));
  await pay.click();
  await expect(page).toHaveURL(FAKE_CHECKOUT);
});
