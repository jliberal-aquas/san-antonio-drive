import { expect, test } from '@playwright/test';
import { follow, hold, hud, hudNumber, openGame, snapshot } from '../support/drive';

test('the car starts at the San Antonio roundabout and obeys the keys', async ({ page }) => {
  const errors = await openGame(page);
  await expect(hud(page, 'street')).toHaveText('Redoma de San Antonio');
  await expect(hud(page, 'speed')).toHaveText('0');

  const start = await snapshot(page);
  const moving = await hold(page, ['ArrowUp'], 2);
  expect(Math.hypot(moving.x - start.x, moving.z - start.z)).toBeGreaterThan(3);
  expect(await hudNumber(page, 'speed')).toBeGreaterThan(15);

  const stopped = await hold(page, ['Space'], 4);
  expect(Math.abs(stopped.speed)).toBeLessThan(0.3);
  // A second is enough: this car would reach the wall behind it in two.
  const backwards = await hold(page, ['ArrowDown'], 1);
  expect(backwards.speed).toBeLessThan(-0.5);
  expect(errors).toEqual([]);
});

for (const [key, sign] of [
  ['ArrowLeft', -1],
  ['ArrowRight', 1],
] as const) {
  test(`${key} turns the car to its own side`, async ({ page }) => {
    await openGame(page);
    const start = await snapshot(page);
    const end = await hold(page, ['ArrowUp', key], 1.2);
    const turned = Math.atan2(
      Math.sin(end.heading - start.heading),
      Math.cos(end.heading - start.heading),
    );
    expect(turned * sign).toBeGreaterThan(0.1);
  });
}

test('driving east reaches Rosalito over the measured relief', async ({ page }) => {
  await openGame(page);
  const startAltitude = await hudNumber(page, 'altitude');
  const trip = await follow(page, 'eastbound');
  expect(trip.arrived).toBe(true);
  expect(trip.maxOffset).toBeLessThan(3);
  await expect(hud(page, 'street')).toHaveText('Redoma de Rosalito');

  // Copernicus: about 1385 m at the start, 1369 m at the low point, 1390 m at Rosalito.
  const lowest = Math.min(...trip.trace.map((point) => point.y));
  expect(startAltitude).toBeGreaterThan(1380);
  expect(startAltitude).toBeLessThan(1391);
  expect(lowest).toBeGreaterThan(1364);
  expect(lowest).toBeLessThan(1375);
  expect(await hudNumber(page, 'altitude')).toBeGreaterThan(1384);
  expect(await hudNumber(page, 'altitude')).toBeLessThan(1397);
});

test('the car can drive back west to San Antonio', async ({ page }) => {
  await openGame(page, '&start=rosalito');
  const trip = await follow(page, 'westbound');
  expect(trip.arrived).toBe(true);
  await expect(hud(page, 'street')).toHaveText('Redoma de San Antonio');
});

test('leaving the avenue sideways is not possible', async ({ page }) => {
  await openGame(page);
  for (const keys of [['ArrowUp', 'ArrowLeft'], ['ArrowUp', 'ArrowRight'], ['ArrowUp']]) {
    await hold(page, keys, 6);
    await expect(hud(page, 'street')).not.toHaveText('Fuera de la vía');
  }
});

test('the credits required by the map and terrain licences are visible', async ({ page }) => {
  await page.goto('/?test=1&quality=low');
  await expect(page.getByText('OpenStreetMap', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Copernicus WorldDEM-30', { exact: false }).first()).toBeVisible();
});
