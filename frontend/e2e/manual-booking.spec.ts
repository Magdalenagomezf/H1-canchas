import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  argDay, bookingsOn, cleanupSpace, createSpace, loginAsAdmin, requireEnv, uniqueTag, type TestSpace,
} from './helpers';

let admin: APIRequestContext;
let space: TestSpace;
const today = argDay(0);

test.beforeEach(async () => {
  admin = await loginAsAdmin();
  space = await createSpace(admin);
});

test.afterEach(async () => {
  await cleanupSpace(admin, space, [today]);
  await admin.dispose();
});

async function loginToPanel(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Teléfono').fill(requireEnv('E2E_ADMIN_PHONE'));
  await page.getByLabel('Contraseña', { exact: true }).fill(requireEnv('E2E_ADMIN_PASSWORD'));
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL('/');
}

test('staff creates a manual booking from the panel', async ({ page }) => {
  const customerName = `E2E Manual ${uniqueTag()}`;

  await loginToPanel(page);

  await page.goto('/panel');
  await page.getByRole('button', { name: 'Nueva reserva' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Espacio').selectOption({ label: space.name });
  await dialog.getByRole('button', { name: space.slotLabel }).click();
  await dialog.getByLabel('Nombre completo').fill(customerName);
  await dialog.getByLabel('Teléfono').fill('3515550000');
  await dialog.getByRole('button', { name: 'Confirmar reserva' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText(customerName)).toBeVisible();

  const bookings = await bookingsOn(admin, today, space.id);
  expect(bookings).toHaveLength(1);
  expect(bookings[0]).toMatchObject({ status: 'confirmed', customer: { name: customerName } });
});

test('staff collects a manual booking in cash from the panel', async ({ page }) => {
  const customerName = `E2E Cobro ${uniqueTag()}`;
  const slots: { id: number; label: string }[] = await (await admin.get(`/spaces/${space.id}/slots?date=${today}`)).json();
  const slotId = slots.find((s) => s.label === space.slotLabel)!.id;
  const created = await admin.post('/bookings/manual', {
    data: { space_id: space.id, slot_id: slotId, booking_date: today, customer_name: customerName, customer_phone: '3515550000' },
  });
  expect(created.status()).toBe(201);

  await loginToPanel(page);
  await page.goto('/panel');
  const row = page.getByRole('row').filter({ hasText: customerName });
  await expect(row).toContainText('Sin pagar · $10.000');

  await row.getByRole('button', { name: 'Cobrar $10.000' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Confirmar cobro' })).toBeDisabled();
  // If someone already closed today's cash (QA is shared), the admin collects as a correction.
  const todayCash = await (await admin.get(`/admin/cash-close?date=${today}`)).json();
  if (todayCash.close) await dialog.getByLabel('Motivo de la corrección').fill('E2E: cobro de prueba');
  await dialog.getByRole('button', { name: 'Efectivo' }).click();
  await dialog.getByRole('button', { name: 'Confirmar cobro' }).click();

  await expect(dialog).toBeHidden();
  await expect(row).toContainText('Pagada');
  await expect(row.getByRole('button', { name: /Cobrar/ })).toHaveCount(0);

  const [booking] = await bookingsOn(admin, today, space.id);
  expect(booking).toMatchObject({
    deposit_status: 'paid', deposit_method: 'efectivo',
    balance_status: 'paid', balance_method: 'efectivo',
  });
});
