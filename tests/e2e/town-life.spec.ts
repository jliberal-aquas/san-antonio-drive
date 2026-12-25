import { expect, test, type Page } from '@playwright/test';
import { follow, openGame, type Place } from '../support/drive';

const away = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

/** What stands or moves beside a route, east of the roundabout of Rosalito. */
async function beside<T extends Place>(page: Page, route: string, places: T[], reach: number) {
  const street = await page.evaluate((name) => window.drive!.route(name), route);
  const line = street.filter(({ x }) => x > 780);
  return places.filter((place) => line.some((point) => away(point, place) < reach));
}

const CASES = [
  // kind, route, reach from the line in metres, least number
  ['utility-pole', 'town-square', 9, 15],
  ['utility-pole', 'town-up', 9, 50],
  ['parked-car', 'town-square', 14, 8],
  ['tree', 'town-up', 25, 250],
  ['garden-wall', 'town-up', 10, 60],
] as const;

for (const [kind, route, reach, least] of CASES) {
  test(`${route} has ${kind}s`, async ({ page }) => {
    await openGame(page);
    const all = await page.evaluate((name) => window.drive!.objects(name), kind);
    expect((await beside(page, route, all, reach)).length).toBeGreaterThanOrEqual(least);
    expect(await beside(page, route, all, 2.6), 'on the asphalt').toEqual([]);
  });
}

test('people walk in the town and step back from my car', async ({ page }) => {
  test.setTimeout(150_000);
  await openGame(page, '&start=pueblo');
  const people = await page.evaluate(() => window.drive!.people());
  expect((await beside(page, 'town-square', people, 9)).length).toBeGreaterThan(40);
  const trip = await follow(page, 'town-square', { speed: 9, limit: 240 });
  expect(trip.arrived).toBe(true);
  expect(trip.closest).toBeGreaterThan(1.2);
});

test('cars go round the square and none gets stuck', async ({ page }) => {
  await openGame(page, '&start=san-antonio');
  const first = await page.evaluate(() => window.drive!.traffic());
  const town = first.map((car, i) => ({ ...car, i })).filter(({ x }) => x > 780);
  expect(town.length).toBeGreaterThanOrEqual(5);
  const moved = await page.evaluate(() => {
    const drive = window.drive!;
    const path = drive.traffic().map(() => 0);
    let last = drive.traffic();
    for (let i = 0; i < 80; i++) {
      drive.advance(0.5);
      const now = drive.traffic();
      now.forEach((car, k) => (path[k] += Math.hypot(car.x - last[k].x, car.z - last[k].z)));
      last = now;
    }
    return path;
  });
  for (const { i, kind } of town) expect(moved[i], kind).toBeGreaterThan(120);
});
