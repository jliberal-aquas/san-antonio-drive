import { expect, test, type Page } from '@playwright/test';
import { follow, openGame } from '../support/drive';

const people = (page: Page) => page.evaluate(() => window.drive!.people());
const wait = (page: Page, seconds: number) =>
  page.evaluate((time) => window.drive!.advance(time), seconds);

/** Half of a carriageway of the avenue, in metres. */
const CARRIAGEWAY = 3.4;

test('people of different heights walk and wait beside the avenue', async ({ page }) => {
  await openGame(page);
  const before = await people(page);
  expect(before.length).toBeGreaterThanOrEqual(40);
  const heights = before.map((person) => person.height);
  expect(Math.min(...heights)).toBeGreaterThan(1);
  expect(Math.max(...heights)).toBeLessThan(2);
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.2);
  await wait(page, 15);
  const after = await people(page);
  const walked = after.filter(
    ({ x, z }, i) => Math.hypot(x - before[i].x, z - before[i].z) > 4,
  ).length;
  expect(walked).toBeGreaterThan(before.length / 2);
  expect(after.some((person) => person.speed === 0)).toBe(true);
});

test('nobody walks on the roadway', async ({ page }) => {
  await openGame(page);
  const lanes = await page.evaluate(() =>
    ['eastbound', 'westbound'].flatMap((name) => window.drive!.route(name)),
  );
  for (let i = 0; i < 25; i++) {
    await wait(page, 8);
    for (const { x, z } of await people(page)) {
      const gap = Math.min(...lanes.map((point) => Math.hypot(point.x - x, point.z - z)));
      expect(gap, `${x.toFixed(0)}, ${z.toFixed(0)}`).toBeGreaterThan(CARRIAGEWAY);
    }
  }
});

test('people step away from a car that comes over the kerb', async ({ page }) => {
  await openGame(page);
  const trip = await follow(page, 'eastbound', { speed: 8, right: 4, limit: 120 });
  // Some people were beside the car, and always outside its body.
  expect(trip.closest).toBeLessThan(3);
  expect(trip.closest).toBeGreaterThan(0.95);
});
