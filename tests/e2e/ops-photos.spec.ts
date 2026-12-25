import { expect, test, type Page } from '@playwright/test';
import { openGame } from '../support/drive';
import { look, openInHighQuality, painted, read } from '../support/picture';
import { inside } from '../support/site';

const objects = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.objects(name), kind);

/** How far a colour is from grey, from 0 to 1. */
const strength = (mean: readonly number[]) => 1 - Math.min(...mean) / Math.max(...mean);

test('cars are parked on the roof of the mall', async ({ page }) => {
  await openGame(page, '&start=ops');
  const [mall] = await objects(page, 'ops-mall');
  const cars = await objects(page, 'roof-car');
  expect(cars.length).toBeGreaterThan(9);
  for (const { x, y, z } of cars) {
    expect(inside(mall.outline!, x, z), `${x},${z}`).toBe(true);
    // Two galleries of about 3.7 m lie below.
    expect(y - mall.y).toBeGreaterThan(6.5);
    expect(y - mall.y).toBeLessThan(9);
  }
});

test('pylons cross the hill, away from the roads and the buildings', async ({ page }) => {
  await openGame(page, '&start=ops');
  const pylons = await objects(page, 'pylon');
  const towers = await objects(page, 'ops-tower');
  const road = await page.evaluate(() => window.drive!.route('ops-up'));
  expect(pylons.length).toBeGreaterThan(2);
  for (const { x, z, height } of pylons) {
    expect(height).toBeGreaterThan(20);
    for (const place of [...road, ...towers])
      expect(Math.hypot(place.x - x, place.z - z)).toBeGreaterThan(12);
  }
});

test('beside the junction there is a grid of beams and a court under a white roof', async ({
  page,
}) => {
  await openInHighQuality(page, '&start=ops');
  const [court] = await objects(page, 'ops-court');
  const [plant] = await objects(page, 'ops-plant');
  expect(Math.hypot(court.x - plant.x, court.z - plant.z)).toBeLessThan(40);
  await look(page, [court.x + 4, court.y + 40, court.z + 24], [court.x, court.y + 7, court.z]);
  const roof = await read(page, [0.44, 0.42, 0.12, 0.12]);
  expect(Math.min(...roof.mean)).toBeGreaterThan(130);
  expect(strength(roof.mean)).toBeLessThan(0.16);
});

test('the towers are grey, with ribs that stand out from sunken strips', async ({ page }) => {
  await openInHighQuality(page, '&start=ops');
  const [mall] = await objects(page, 'ops-mall');
  await look(page, [mall.x - 5, mall.y + 3, mall.z + 45], [mall.x, mall.y + 22, mall.z - 30]);
  // Towers 1 and 2, over the roof of the mall.
  for (const region of [
    [0.06, 0.1, 0.25, 0.35],
    [0.45, 0.1, 0.17, 0.42],
  ] as const) {
    const tower = await read(page, region);
    expect(strength(tower.mean)).toBeLessThan(0.04);
    expect(tower.contrast).toBeGreaterThan(30);
  }
});

test('the mall is of pale concrete, with three dark bars on a panel', async ({ page }) => {
  await openInHighQuality(page, '&start=ops');
  const [mall] = await objects(page, 'ops-mall');
  await look(page, [mall.x - 5, mall.y + 3, mall.z + 45], [mall.x, mall.y + 22, mall.z - 30]);
  const bars = await read(page, [0.798, 0.655, 0.022, 0.05]);
  const panel = await read(page, [0.765, 0.7, 0.05, 0.03]);
  expect(Math.min(...panel.mean)).toBeGreaterThan(150);
  expect(strength(panel.mean)).toBeLessThan(0.16);
  expect(bars.grain).toBeGreaterThan(25);
  const beam = await read(page, [0.1, 0.555, 0.4, 0.03]);
  expect(Math.min(...beam.mean)).toBeGreaterThan(120);
});

test('a dark, dense forest covers the hill behind the car park', async ({ page }) => {
  await openInHighQuality(page, '&start=ops');
  const [mall] = await objects(page, 'ops-mall');
  await look(
    page,
    [mall.x + 105, mall.y + 52, mall.z + 75],
    [mall.x + 20, mall.y + 8, mall.z - 35],
  );
  const hill = [0.7, 0.28, 0.25, 0.14] as const;
  expect(await painted(page, hill, [50, 170, 0.1])).toBeGreaterThan(0.8);
  const { mean, contrast } = await read(page, hill);
  expect(mean[1]).toBeLessThan(127);
  expect(contrast).toBeGreaterThan(8);
});
