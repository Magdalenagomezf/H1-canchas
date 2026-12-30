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

test('the space is drawn in 3D and starts over when going to another address', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || /WebGL|THREE/.test(message.text())) errors.push(message.text());
  });
  // A single frame: the test does not depend on how fast the machine draws.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await allowSlowGraphics(page);

  await page.goto('/canchas/padel');
  await expect(page.locator('[data-scene="ready"] canvas')).toBeVisible({ timeout: 20_000 });
  await expect(days(page)).toBeVisible();

  await page.evaluate(() => {
    history.pushState(null, '', '/canchas/quincho');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Quincho' })).toBeVisible();
  await expect(page.locator('[data-scene="ready"] canvas')).toHaveCount(1, { timeout: 20_000 });
  expect(errors.filter((text) => !/GPU stall|software WebGL|KHR_parallel_shader_compile/i.test(text))).toEqual([]);
});

test('without 3D the photo of the space takes its place', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/canchas/padel');
  await expect(page.locator('main img[src="/spaces/padel.jpeg"]')).toBeVisible();
  await expect(page.locator('[data-scene]')).toHaveCount(0);
  await expect(days(page)).toBeVisible();
});

test('without a graphics card the photo takes its place, instead of freezing the page', async ({ page }) => {
  await page.goto('/canchas/padel');
  await expect(page.locator('main img[src="/spaces/padel.jpeg"]')).toBeVisible();
});

test('if the 3D cannot be downloaded the photo takes its place', async ({ page }) => {
  await allowSlowGraphics(page);
  let asked = false;
  await page.route('**/createScene*', (route) => {
    asked = true;
    return route.abort();
  });
  await page.goto('/canchas/padel');
  await expect(page.locator('main img[src="/spaces/padel.jpeg"]')).toBeVisible();
  await expect(days(page)).toBeVisible();
  expect(asked).toBe(true);
});
