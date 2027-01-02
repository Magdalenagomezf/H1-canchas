import { expect, test, type Page } from '@playwright/test';
import { API_URL, argDay, registerCustomer } from './helpers';

const booking = (id: number, booking_date: string, status: string) => ({
  id, booking_date, status, total_price: 24000, deposit_amount: 3600, deposit_status: 'paid',
  space: { id: 1, name: 'x', type: 'cancha_padel' },
  slot: { id: 1, label: 'x', start_time: '20:00:00', end_time: '21:00:00' },
});

async function logIn(page: Page) {
  const customer = await registerCustomer('E2E Mis reservas');
  await page.goto('/login');
  await page.getByLabel('Teléfono').fill(customer.phone);
  await page.getByLabel('Contraseña', { exact: true }).fill(customer.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL('/');
}

const openMyBookings = (page: Page) => page.getByRole('link', { name: 'Mis reservas' }).first().click();

test('a booking already used goes to the past ones and cannot be cancelled', async ({ page }) => {
  await logIn(page);
  await page.route(`${API_URL}/bookings`, (route) => route.fulfill({
    json: [booking(3, argDay(3), 'confirmed'), booking(2, argDay(2), 'expired'), booking(1, argDay(-3), 'confirmed')],
    headers: { 'access-control-allow-origin': '*' },
  }));
  await openMyBookings(page);

  const upcoming = page.getByRole('region', { name: 'Próximas' });
  await expect(upcoming.getByRole('listitem')).toHaveCount(1);
  await expect(upcoming.getByRole('button', { name: 'Cancelar' })).toBeVisible();

  const past = page.getByRole('region', { name: 'Anteriores' });
  await expect(past.getByRole('listitem')).toHaveText([/Cancelada: no se pagó la seña/, /Completada/]);
  await expect(past.getByRole('button')).toHaveCount(0);
});

test('an unpaid booking leaves the next ones when its time runs out', async ({ page }) => {
  await logIn(page);
  const expires_at = new Date(Date.now() + 8_000).toISOString();
  await page.route(`${API_URL}/bookings`, (route) => route.fulfill({
    json: [{ ...booking(1, argDay(3), 'pending'), deposit_status: 'unpaid', expires_at }],
    headers: { 'access-control-allow-origin': '*' },
  }));
  await openMyBookings(page);

  await expect(page.getByRole('button', { name: /^Pagar la seña/ })).toBeVisible();
  await expect(page.getByText('Cancelada: no se pagó la seña')).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('button', { name: /^Pagar la seña/ })).toBeHidden();
});

test('a failed load says so instead of saying there are no bookings', async ({ page }) => {
  await logIn(page);
  let isDown = true;
  await page.route(`${API_URL}/bookings`, (route) => (isDown ? route.fulfill({
    status: 500, json: { error: 'x' }, headers: { 'access-control-allow-origin': '*' },
  }) : route.continue()));
  await openMyBookings(page);

  await expect(page.getByText('No pudimos cargar tus reservas')).toBeVisible();
  await expect(page.getByText('Sin reservas todavía')).toBeHidden();

  isDown = false;
  await page.getByRole('button', { name: 'Probar de nuevo' }).click();
  await expect(page.getByText('Sin reservas todavía')).toBeVisible();
});
