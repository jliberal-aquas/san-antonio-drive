import { expect, test } from '@playwright/test';
import { follow, hold, hud, openGame, snapshot, type Place } from '../support/drive';

/** On OpenStreetMap: where Avenida Venezuela meets the Panamericana, and the way to Trébol Country. */
const PANAMERICANA = { x: -443, z: -601 };
const TREBOL_COUNTRY = { x: -120, z: -520 };

const away = (from: Place, to: Place) => Math.hypot(from.x - to.x, from.z - to.z);

for (const speed of [9, 13]) {
  test(`I drive past Trébol Country as far as the Panamericana at ${speed} m/s`, async ({
    page,
  }) => {
    const errors = await openGame(page, '&start=marianitas');
    const trip = await follow(page, 'picacho-down', { speed });
    expect(trip.arrived).toBe(true);
    expect(trip.maxOffset).toBeLessThan(5.5);
    expect(Math.min(...trip.trace.map((place) => away(place, TREBOL_COUNTRY)))).toBeLessThan(60);
    expect(away(await snapshot(page), PANAMERICANA)).toBeLessThan(25);
    await expect(hud(page, 'street')).toHaveText('Avenida Venezuela');
    expect(errors).toEqual([]);
  });
}

test('I return behind El Picacho to the avenue', async ({ page }) => {
  await openGame(page, '&start=panamericana');
  const trip = await follow(page, 'picacho-back', { speed: 11 });
  expect(trip.arrived).toBe(true);
  expect(trip.maxOffset).toBeLessThan(5.5);
  await expect(hud(page, 'street')).toHaveText('Av. Perimetral Francisco Salias');
});

test('the Panamericana is there, but its roadblocks do not let me in', async ({ page }) => {
  await openGame(page, '&start=marianitas');
  await follow(page, 'picacho-down', { speed: 12 });
  const end = await snapshot(page);
  const blocks = await page.evaluate(() => window.drive!.objects('roadblock'));
  expect(blocks.filter((block) => away(block, end) < 45).length).toBeGreaterThan(0);
  // At full throttle, straight on and to both sides.
  for (const keys of [['ArrowUp'], ['ArrowUp', 'ArrowLeft'], ['ArrowUp', 'ArrowRight']]) {
    await hold(page, keys, 8);
    expect(away(await snapshot(page), PANAMERICANA)).toBeLessThan(60);
  }
});
