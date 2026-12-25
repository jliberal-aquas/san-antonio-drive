import { expect, test } from '@playwright/test';
import { follow, hold, hud, openGame, snapshot } from '../support/drive';

test('a whole drive: over the overpass, up to the OPS towers and back', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await openGame(page);
  await expect(hud(page, 'street')).toHaveText('Redoma de San Antonio');

  const east = await follow(page, 'eastbound-deck');
  expect(east.arrived).toBe(true);
  expect(east.trace.some((point) => point.onDeck)).toBe(true);
  await expect(hud(page, 'street')).toHaveText('Redoma de Rosalito');

  // Back west, off the avenue at OPS and up to the towers.
  const turn = await page.evaluate(() => window.drive!.route('ops-up')[0]);
  expect((await follow(page, 'westbound', { until: turn, speed: 9 })).arrived).toBe(true);
  const foot = await snapshot(page);
  expect((await follow(page, 'ops-up', { speed: 8 })).arrived).toBe(true);
  await expect(hud(page, 'street')).toHaveText('Subida a las torres OPS');
  expect((await snapshot(page)).y - foot.y).toBeGreaterThan(15);

  // Start again from the top, down to the avenue and below the overpass to the start.
  await page.evaluate(() => window.drive!.restart('ops-top'));
  expect((await follow(page, 'ops-down', { speed: 8 })).arrived).toBe(true);
  const west = await follow(page, 'westbound');
  expect(west.arrived).toBe(true);
  expect(west.trace.some((point) => point.onDeck)).toBe(false);
  await expect(hud(page, 'street')).toHaveText('Redoma de San Antonio');

  // The street was alive, and nobody stood on my way.
  const alive = await page.evaluate(() => ({
    traffic: window.drive!.traffic().filter((item) => item.speed > 3).length,
    people: window.drive!.people().filter((item) => item.speed > 0).length,
  }));
  expect(alive.traffic).toBeGreaterThan(10);
  expect(alive.people).toBeGreaterThan(30);
  expect(errors).toEqual([]);
});

for (const number of [0, 5, 11]) {
  test(`closed street ${number} does not let me leave`, async ({ page }) => {
    await openGame(page, `&start=roadblock-${number}`);
    const start = await snapshot(page);
    const end = await hold(page, ['ArrowUp'], 8);
    expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeLessThan(7);
    expect(Math.abs(end.speed)).toBeLessThan(0.5);
  });
}
