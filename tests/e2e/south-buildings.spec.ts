import { expect, test, type Page } from '@playwright/test';
import { openGame } from '../support/drive';
import { look, openInHighQuality, painted } from '../support/picture';

type Place = { x: number; z: number };
const objects = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.objects(name), kind);
const away = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

/** Place in the map or in the satellite view, and height that its floors ask for. */
const LANDMARKS = [
  { name: /La Gonzalera/, x: -141, z: 266, low: 6, high: 12 },
  { name: /Sagrada Familia/, x: -172, z: 217, low: 9, high: 18 },
  { name: /La Morita/, x: -62, z: 614, low: 6, high: 12 },
  { name: /Mater Dei/, x: 334, z: 625, low: 8, high: 16 },
  { name: /Las Polonias/, x: -483, z: 1196, low: 6, high: 12 },
];

test('the church, the malls and the school stand where they are', async ({ page }) => {
  await openGame(page, '&start=gonzalera');
  const known = await objects(page, 'landmark');
  for (const { name, x, z, low, high } of LANDMARKS) {
    const found = known.find((item) => name.test(item.name));
    expect(found, String(name)).toBeDefined();
    expect(away(found!, { x, z }), String(name)).toBeLessThan(14);
    expect(found!.height, String(name)).toBeGreaterThan(low);
    expect(found!.height, String(name)).toBeLessThan(high);
  }
});

test('fourteen towers of La Morita rise to 12, 14 or 16 floors', async ({ page }) => {
  await openGame(page, '&start=morita');
  const towers = (await objects(page, 'building')).filter(
    ({ x, z, floors }) => x > -100 && x < 250 && z > 520 && z < 720 && floors! >= 12,
  );
  expect(towers).toHaveLength(14);
  for (const { floors, height } of towers) {
    expect([12, 14, 16]).toContain(floors);
    expect(height / floors!).toBeGreaterThan(2.6);
    expect(height / floors!).toBeLessThan(3.4);
  }
});

test('the school has red roofs and the church has orange tiles', async ({ page }) => {
  await openInHighQuality(page, '&start=morita');
  const known = await objects(page, 'landmark');
  for (const name of [/Mater Dei/, /Sagrada Familia/]) {
    const { x, y, z, height } = known.find((item) => name.test(item.name))!;
    await look(page, [x + 8, y + height + 26, z + 8], [x, y + height, z]);
    expect(
      await painted(page, [0.42, 0.42, 0.16, 0.16], [340, 40, 0.3]),
      String(name),
    ).toBeGreaterThan(0.6);
  }
});

test('people, poles, trees and houses follow the new streets', async ({ page }) => {
  await openGame(page, '&start=gonzalera');
  const south = (list: Place[]) => list.filter(({ z }) => z > 320);
  const people = await page.evaluate(() => window.drive!.people());
  expect(south(people).length).toBeGreaterThan(25);
  for (const [kind, least] of [
    ['utility-pole', 30],
    ['tree', 300],
    ['unmapped-building', 180],
  ] as const)
    expect(south(await objects(page, kind)).length, kind).toBeGreaterThan(least);
});

test('cars climb to Las Polonias, come back and none gets stuck', async ({ page }) => {
  await openGame(page, '&start=san-antonio');
  const cars = await page.evaluate(() => {
    const drive = window.drive!;
    const first = drive.traffic();
    const path = first.map(() => 0);
    let last = first;
    for (let i = 0; i < 80; i++) {
      drive.advance(0.5);
      const now = drive.traffic();
      now.forEach((car, k) => (path[k] += Math.hypot(car.x - last[k].x, car.z - last[k].z)));
      last = now;
    }
    return first.map(({ x, z, kind }, i) => ({ x, z, kind, moved: path[i] }));
  });
  const climbing = cars.filter(({ z }) => z > 60);
  expect(climbing.length).toBeGreaterThanOrEqual(7);
  for (const { moved, kind } of climbing) expect(moved, kind).toBeGreaterThan(120);
});
