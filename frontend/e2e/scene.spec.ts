import { expect, test, type Page } from '@playwright/test';

const days = (page: Page) => page.getByRole('group', { name: 'Seleccioná el día' });

/** CI has no graphics card, and without one the app shows the photo: hide it, so the processor draws the scene. */
async function allowSlowGraphics(page: Page) {
  await page.addInitScript(() => {
    const original = WebGL2RenderingContext.prototype.getExtension as (name: string) => unknown;
    WebGL2RenderingContext.prototype.getExtension = function (this: WebGL2RenderingContext, name: string) {
      return name === 'WEBGL_debug_renderer_info' ? null : original.call(this, name);
    } as typeof WebGL2RenderingContext.prototype.getExtension;
  });
}

test('the club and each space are drawn in 3D, one scene at a time', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || /WebGL|THREE/.test(message.text())) errors.push(message.text());
  });
  // A single frame: the test does not depend on how fast the machine draws.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await allowSlowGraphics(page);

  await page.goto('/');
  await expect(page.locator('[data-scene="ready"] canvas')).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'Pádel' }).click();
  await page.getByRole('link', { name: 'Ver disponibilidad' }).click();
  await expect(page).toHaveURL(/\/canchas\/padel$/);
  await expect(page.locator('[data-scene="ready"] canvas')).toHaveCount(1, { timeout: 20_000 });
  await expect(days(page)).toBeVisible();

  await page.evaluate(() => {
    history.pushState(null, '', '/canchas/quincho');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Quincho' })).toBeVisible();
  await expect(page.locator('[data-scene="ready"] canvas')).toHaveCount(1, { timeout: 20_000 });
  expect(errors.filter((text) => !/GPU stall|software WebGL|KHR_parallel_shader_compile/i.test(text))).toEqual([]);
});

test('without 3D a photo takes its place', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  for (const address of ['/', '/canchas/padel']) {
    await page.goto(address);
    const photo = page.locator('main img[alt=""]').first();
    await expect(photo).toBeVisible();
    // Visible is not enough: a missing file also takes up its place
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('[data-scene]')).toHaveCount(0);
  }
  await expect(days(page)).toBeVisible();
});

test('without a graphics card the photo takes its place, instead of freezing the page', async ({ page }) => {
  await page.goto('/canchas/padel');
  await expect(page.locator('main img[src="/spaces/padel.jpeg"]')).toBeVisible();
});

test('if the 3D cannot be downloaded the photo takes its place', async ({ page }) => {
  await allowSlowGraphics(page);
  let asked = false;
  await page.route('**/create*Scene*', (route) => {
    asked = true;
    return route.abort();
  });
  await page.goto('/canchas/padel');
  await expect(page.locator('main img[src="/spaces/padel.jpeg"]')).toBeVisible();
  await expect(days(page)).toBeVisible();
  expect(asked).toBe(true);
});

test('the home page goes from the club to the times of what is chosen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Reservá tu turno' })).toBeVisible();
  const quinchos = page.getByRole('button', { name: 'Quinchos' });
  const times = page.getByRole('link', { name: 'Ver disponibilidad' });
  await expect(times).toHaveCount(0);

  await quinchos.click();
  await expect(quinchos).toHaveAttribute('aria-pressed', 'true');
  await expect(times).toHaveCount(1);

  await page.keyboard.press('Escape');
  await expect(quinchos).toHaveAttribute('aria-pressed', 'false');
  await expect(times).toHaveCount(0);

  await quinchos.click();
  await times.click();
  await expect(page).toHaveURL(/\/canchas\/quincho$/);
});

test('further down, the home page answers what people ask before booking', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Paseo H1', 'Cómo reservar', 'Antes de reservar']) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  const answer = page.getByText('También vendemos pelotas');
  await expect(answer).toBeHidden();
  await page.getByText('¿Alquilan paletas?').click();
  await expect(answer).toBeVisible();
});
