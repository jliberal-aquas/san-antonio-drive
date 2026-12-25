import { expect, test, type Page } from '@playwright/test';
import { follow, openGame, type Place } from '../support/drive';

const ROUTES = ['picacho-up', 'picacho-down', 'picacho-back'];

/** What stands or walks beside the new streets, away from the avenue. */
async function beside(page: Page, places: Place[], reach: number) {
  const street = await page.evaluate(
    (names) => names.flatMap((name) => window.drive!.route(name)),
    ROUTES,
  );
  const line = street.filter(({ z }) => z < -100);
  return places.filter(({ x, z }) => line.some((p) => Math.hypot(p.x - x, p.z - z) < reach));
}

const CASES = [
  // kind, reach from the street in metres, least number
  ['utility-pole', 8, 60],
  ['garden-wall', 9, 120],
  ['parked-car', 14, 20],
  ['tree', 14, 250],
  ['shrub', 9, 200],
] as const;

for (const [kind, reach, least] of CASES) {
  test(`the new streets have ${kind}s`, async ({ page }) => {
    await openGame(page);
    const all = await page.evaluate((name) => window.drive!.objects(name), kind);
    expect((await beside(page, all, reach)).length).toBeGreaterThan(least);
  });
}

test('neighbours walk on the new streets and step back from my car', async ({ page }) => {
  await openGame(page, '&start=picacho');
  const people = await page.evaluate(() => window.drive!.people());
  const near = await beside(page, people, 9);
  expect(near.length).toBeGreaterThan(20);
  const trip = await follow(page, 'picacho-up', { speed: 11 });
  expect(trip.arrived).toBe(true);
  // Half of my car is 1.07 m wide: nobody is touched.
  expect(trip.closest).toBeGreaterThan(1.2);
  const later = await page.evaluate(() => window.drive!.people());
  expect(later.some(({ x, z }, i) => Math.hypot(x - people[i].x, z - people[i].z) > 10)).toBe(true);
});

test('nothing blocks the new pavements or the asphalt', async ({ page }) => {
  await openGame(page);
  for (const kind of ['utility-pole', 'garden-wall', 'parked-car', 'tree', 'shrub']) {
    const all = await page.evaluate((name) => window.drive!.objects(name), kind);
    expect(await beside(page, all, 2.8), kind).toEqual([]);
  }
});
