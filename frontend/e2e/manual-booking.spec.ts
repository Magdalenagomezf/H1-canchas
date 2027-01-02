import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { timeRange } from '../src/lib/schedule';
import {
  addExclusiveTime, argDay, bookingsOn, cleanupSpace, createSpace, loginAsAdmin, registerCustomer, requireEnv, uniqueTag,
  type TestSpace,
} from './helpers';

let admin: APIRequestContext;
let space: TestSpace;
const today = argDay(0);
const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;

test.beforeEach(async () => {
  admin = await loginAsAdmin();
  space = await createSpace(admin);
});

test.afterEach(async () => {
  await cleanupSpace(admin, space, [today, argDay(1)]);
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
  const time = await addExclusiveTime(admin, space);

  await loginToPanel(page);

  await page.goto('/panel');
  await page.getByRole('button', { name: 'Nueva reserva' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Pádel' }).click();
  await dialog.getByRole('button', { name: timeRange(time) }).click();
  await dialog.getByLabel('Nombre completo').fill(customerName);
  await dialog.getByLabel('Teléfono').fill('3515550000');
  await dialog.getByRole('button', { name: 'Confirmar reserva' }).click();

  await expect(dialog).toBeHidden();
  const row = page.getByRole('listitem').filter({ hasText: customerName });
  await expect(row).toContainText('Pádel');
  // The system knows which space it assigned, but nobody is told.
  await expect(row).not.toContainText(space.name);

  const bookings = await bookingsOn(admin, today, space.id);
  expect(bookings).toHaveLength(1);
  expect(bookings[0]).toMatchObject({ status: 'confirmed', customer: { name: customerName } });
});

test('staff repeats a time every week and blocks it, by type of space', async ({ page }) => {
  const tag = uniqueTag();
  const time = await addExclusiveTime(admin, space);
  const range = timeRange(time);
  const tomorrow = argDay(1);
  const weekday = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][new Date(`${tomorrow}T00:00:00Z`).getUTCDay()];

  await loginToPanel(page);
  await page.goto('/panel');
  await page.getByRole('button', { name: 'Turnos fijos' }).click();

  await page.getByRole('button', { name: 'Nuevo turno fijo' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Pádel' }).click();
  await dialog.getByRole('button', { name: weekday }).click();
  await dialog.getByRole('button', { name: range }).click();
  await dialog.getByLabel('Desde').fill(tomorrow);
  await dialog.getByLabel('Hasta').fill(tomorrow);
  await dialog.getByLabel('Nombre completo').fill('E2E Profesor');
  await dialog.getByLabel('Teléfono').fill('3515550003');
  await dialog.getByLabel('Nota (opcional)').fill(`E2E fijo ${tag}`);
  await dialog.getByRole('button', { name: 'Crear turno fijo' }).click();
  await expect(dialog).toContainText('Se reservó 1 fecha.');
  await dialog.getByRole('button', { name: 'Listo' }).click();
  const weekly = page.getByRole('listitem').filter({ hasText: `E2E fijo ${tag}` });
  await expect(weekly).toContainText('Pádel');
  await expect(weekly).toContainText(range);

  // The only space at that time is booked: the block says on which date it could not.
  await page.getByRole('button', { name: 'Nuevo bloqueo' }).click();
  await dialog.getByRole('button', { name: 'Pádel' }).click();
  await dialog.getByRole('button', { name: 'Un horario' }).click();
  await dialog.getByRole('button', { name: range }).click();
  await dialog.getByLabel('Desde').fill(tomorrow);
  await dialog.getByLabel('Hasta').fill(tomorrow);
  await dialog.getByLabel('Motivo').fill(`E2E bloqueo ${tag}`);
  await dialog.getByRole('button', { name: 'Crear bloqueo' }).click();
  await expect(dialog).toContainText('No se bloqueó nada');
  await expect(dialog).toContainText(`${Number(tomorrow.slice(8))}/${Number(tomorrow.slice(5, 7))}.`);
  await dialog.getByRole('button', { name: 'Listo' }).click();

  for (const reason of [`E2E fijo ${tag}`, `E2E bloqueo ${tag}`]) {
    await page.getByRole('listitem').filter({ hasText: reason }).getByRole('button', { name: 'Cancelar serie' }).click();
    await dialog.getByRole('button', { name: 'Sí, cancelar todo' }).click();
    await expect(dialog).toBeHidden();
  }
  const bookings = await bookingsOn(admin, tomorrow, space.id);
  expect(bookings.map((b) => b.status)).toEqual(['cancelled']);
});

// Runs against QA too: it saves the price the type already has.
test('the price is set once for the whole type', async ({ page }) => {
  await loginToPanel(page);
  await page.goto('/panel');
  await page.getByRole('button', { name: 'Canchas', exact: true }).click();
  const padel = page.getByRole('region', { name: 'Pádel', exact: true });
  await padel.getByRole('button', { name: 'Cambiar precio' }).click();
  await expect(padel.getByLabel('Precio por turno')).toHaveValue(String(space.price));
  await padel.getByRole('button', { name: 'Guardar precio' }).click();
  await expect(padel.getByRole('button', { name: 'Cambiar precio' })).toBeVisible();

  await padel.getByRole('button', { name: `Editar ${space.name}` }).click();
  await expect(padel.getByLabel('Nombre')).toHaveValue(space.name);
  await expect(padel.getByLabel('Precio por turno')).toHaveCount(0);
});

test('a space is only deleted after confirming it', async ({ page }) => {
  await loginToPanel(page);
  await page.goto('/panel');
  await page.getByRole('button', { name: 'Canchas', exact: true }).click();
  const remove = page.getByRole('button', { name: `Eliminar ${space.name}` });
  const dialog = page.getByRole('dialog');

  await remove.click();
  await dialog.getByRole('button', { name: 'Volver' }).click();
  await expect(dialog).toBeHidden();
  expect((await admin.get(`/spaces/${space.id}`)).status()).toBe(200);

  await remove.click();
  await dialog.getByRole('button', { name: 'Sí, eliminar' }).click();
  await expect(dialog).toBeHidden();
  await expect(remove).toHaveCount(0);
  expect((await admin.get(`/spaces/${space.id}`)).status()).toBe(404);
});

test('staff collects a manual booking in cash from the panel', async ({ page }) => {
  const customerName = `E2E Cobro ${uniqueTag()}`;
  const time = await addExclusiveTime(admin, space);
  const created = await admin.post('/bookings/manual', {
    data: { ...time, booking_date: today, customer_name: customerName, customer_phone: '3515550000' },
  });
  expect(created.status()).toBe(201);

  await loginToPanel(page);
  await page.goto('/panel');
  const row = page.getByRole('listitem').filter({ hasText: customerName });
  await expect(row).toContainText('Sin pagar');

  await row.getByRole('button', { name: `Cobrar ${pesos(space.price)}` }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Confirmar cobro' })).toBeDisabled();
  // If someone already closed today's cash (QA is shared), the admin collects as a correction.
  const todayCash = await (await admin.get(`/admin/cash-close?date=${today}`)).json();
  if (todayCash.close) await dialog.getByLabel('Por qué cobrás después del cierre').fill('E2E: cobro de prueba');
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

test('the admin voids a collect made by mistake from the panel', async ({ page }) => {
  const customerName = `E2E Anular ${uniqueTag()}`;
  const time = await addExclusiveTime(admin, space);
  const created = await admin.post('/bookings/manual', {
    data: { ...time, booking_date: today, customer_name: customerName, customer_phone: '3515550001' },
  });
  expect(created.status()).toBe(201);
  const { id, deposit_amount: deposit }: { id: number; deposit_amount: number } = await created.json();
  // The reason is ignored on an open day and needed if QA's today is already closed.
  const collect = await admin.patch(`/bookings/${id}/payment`, {
    data: { kind: 'deposit', payment_status: 'paid', payment_method: 'transferencia', reason: 'E2E: cobro de prueba' },
  });
  expect(collect.status()).toBe(200);

  await loginToPanel(page);
  await page.goto('/panel');
  const row = page.getByRole('listitem').filter({ hasText: customerName });
  await expect(row).toContainText('Seña paga');

  await row.getByRole('button', { name: 'Anular cobro' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: `Seña ${pesos(deposit)} en transferencia` })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: 'Anular cobro' })).toBeDisabled();
  await dialog.getByLabel('Motivo de la anulación').fill('E2E: se cobró en la reserva equivocada');
  await dialog.getByRole('button', { name: 'Anular cobro' }).click();

  await expect(dialog).toBeHidden();
  await expect(row).toContainText('Sin pagar');
  await expect(row.getByRole('button', { name: 'Anular cobro' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Caja', exact: true }).click();
  const voided = page.getByRole('listitem').filter({ hasText: `Seña de la reserva #${id}, ${customerName}` });
  await expect(voided).toContainText(`${pesos(deposit)} en transferencia`);
  await expect(voided).toContainText('Motivo: E2E: se cobró en la reserva equivocada');
  await expect(voided).toContainText('Anuló: ');
});

// QA's server can be slow to wake up. Until the panel knows whether today's cash is closed, the
// collect can't be confirmed: otherwise the reason field would only show after a failed attempt.
test('the collect waits to know whether today is closed, then asks why it is collected late', async ({ page }) => {
  const customerName = `E2E Tarde ${uniqueTag()}`;
  const time = await addExclusiveTime(admin, space);
  const created = await admin.post('/bookings/manual', {
    data: { ...time, booking_date: today, customer_name: customerName, customer_phone: '3515550002' },
  });
  expect(created.status()).toBe(201);

  // Answer the cash check late, as a closed day. Nothing is collected: the test only looks at the dialog.
  let answer: () => void = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route(`**/admin/cash-close?date=${today}`, async (route) => {
    await answered;
    await route.fulfill({
      json: {
        date: today,
        totals: [],
        voids: [],
        close: {
          expected_cash: 0, expected_transfer: 0, expected_posnet: 0, expected_mercado_pago: 0, counted_cash: 0,
          cash_difference: 0, notes: null, closed_by: 1, closed_by_name: 'E2E', closed_at: new Date().toISOString(),
          corrections: [],
        },
      },
    });
  });

  await loginToPanel(page);
  await page.goto('/panel');
  const row = page.getByRole('listitem').filter({ hasText: customerName });
  await row.getByRole('button', { name: `Cobrar ${pesos(space.price)}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Efectivo' }).click();
  await expect(dialog.getByRole('button', { name: 'Confirmar cobro' })).toBeDisabled();

  answer();
  const reason = dialog.getByLabel('Por qué cobrás después del cierre');
  await expect(reason).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Confirmar cobro' })).toBeDisabled();
  await reason.fill('El cliente pagó tarde');
  await expect(dialog.getByRole('button', { name: 'Confirmar cobro' })).toBeEnabled();
});

test('a customer is listed as such, and only gets into the panel after confirming it', async ({ page }) => {
  const customer = await registerCustomer(`E2E Rol ${uniqueTag()}`);
  const roleNow = async () => {
    const users: { phone: string | null; role: string }[] = await (await admin.get('/admin/users')).json();
    return users.find((u) => u.phone === customer.phone)?.role;
  };

  await loginToPanel(page);
  await page.goto('/panel');
  await page.getByRole('button', { name: 'Usuarios', exact: true }).click();
  const row = page.getByRole('region', { name: 'Clientes' }).getByRole('listitem').filter({ hasText: customer.phone });
  const role = row.getByRole('combobox');
  await expect(role).toHaveValue('customer');

  await role.selectOption('receptionist');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('pasa de cliente a recepcionista');
  await dialog.getByRole('button', { name: 'Volver' }).click();
  await expect(dialog).toBeHidden();
  await expect(role).toHaveValue('customer');
  expect(await roleNow()).toBe('customer');
});
