import { expect, test } from '@playwright/test';
import { follow, hold, hud } from '../support/drive';
import { openInHighQuality, read } from '../support/picture';

const motion = () => window.drive!.motion();

test('the whole avenue looks, sounds, leans and shifts as on a console', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await openInHighQuality(page);

  // The first stage gave a grain of 4.2 on this asphalt.
  expect((await read(page, [0.2, 0.86, 0.15, 0.12])).grain).toBeGreaterThan(6);
  await expect
    .poll(() => page.evaluate(() => window.drive!.sound().master), { timeout: 10_000 })
    .toBeGreaterThan(0.004);

  await page.evaluate(() => window.drive!.restart('overpass'));
  await hold(page, ['ArrowUp'], 4);
  await expect(hud(page, 'gear')).toHaveText(/^[2-6]$/);
  await hold(page, ['ArrowLeft'], 0.5);
  expect(Math.abs((await page.evaluate(motion)).roll)).toBeGreaterThan(0.01);

  await page.evaluate(() => window.drive!.restart('san-antonio'));
  const trip = await follow(page, 'eastbound-deck', { speed: 15 });
  expect(trip.arrived).toBe(true);
  await expect(hud(page, 'street')).toHaveText('Redoma de Rosalito');
  expect(errors).toEqual([]);
});
