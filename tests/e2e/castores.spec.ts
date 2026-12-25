import { expect, test, type Page } from '@playwright/test';
import { follow, hud, openGame } from '../support/drive';
import { look, openInHighQuality, painted } from '../support/picture';
import { inside, mapped } from '../support/site';

const objects = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.objects(name), kind);

const HOUSES = mapped.buildings.filter(
  ({ outline }) => outline.every(([x, z]) => x < -440 && x > -800 && z > 80) && outline.length > 3,
);

for (const [route, start, street, room] of [
  ['castores-in', 'castores', 'Avenida La Fraternidad', 3.6],
  ['castores-loop', 'castores', 'Avenida Principal de Los Castores', 3.6],
  ['castores-in', 'san-antonio', 'Avenida La Fraternidad', 5.5],
] as const) {
  test(`I drive ${route} from ${start} to ${street}`, async ({ page }) => {
    const errors = await openGame(page, `&start=${start}`);
    const trip = await follow(page, route, { speed: 11 });
    expect(trip.arrived).toBe(true);
    // Towards the other lane, as far as its middle at most. Out of the roundabout it starts wide.
    expect(trip.maxOffset).toBeLessThan(room);
    await expect(hud(page, 'street')).toHaveText(street);
    expect(errors).toEqual([]);
  });
}

test('I turn round where La Fraternidad ends and return to the avenue', async ({ page }) => {
  await openGame(page, '&start=castores');
  await follow(page, 'castores-in', { speed: 11 });
  const back = await follow(page, 'castores-out', { speed: 11 });
  expect(back.arrived).toBe(true);
  // It turns right round from wherever it stood, so it opens up to a full turning circle.
  expect(back.maxOffset).toBeLessThan(5);
  await expect(hud(page, 'street')).toHaveText('Av. Perimetral Francisco Salias');
});

test('the mapped houses line the streets, and none stands on them', async ({ page }) => {
  await openGame(page, '&start=castores');
  const houses = await objects(page, 'castores-house');
  expect(HOUSES.length).toBeGreaterThan(35);
  expect(houses.length).toBeGreaterThanOrEqual(HOUSES.length);
  const streets = await page.evaluate(() =>
    ['castores-in', 'castores-loop', 'castores-out'].flatMap((name) => window.drive!.route(name)),
  );
  for (const { name, outline, floors, height, windows } of houses) {
    expect(floors, name).toBeGreaterThanOrEqual(1);
    expect(floors, name).toBeLessThanOrEqual(2);
    expect(height, name).toBeLessThan(9);
    expect(windows, name).toBeGreaterThan(1);
    expect(
      streets.some(({ x, z }) => inside(outline!, x, z)),
      name,
    ).toBe(false);
  }
});

test('the gate stands where the map puts it, with walls, cars and people inside', async ({
  page,
}) => {
  await openGame(page, '&start=castores');
  const gate = (await objects(page, 'gate')).find(({ name }) => name === 'Entrada a Los Castores')!;
  expect(Math.hypot(gate.x + 376.4, gate.z - 78.1)).toBeLessThan(6);
  expect((await objects(page, 'garden-wall')).length).toBeGreaterThan(40);
  const within = ({ x, z }: { x: number; z: number }) => x < -430 && z > 88;
  expect((await objects(page, 'parked-car')).filter(within).length).toBeGreaterThan(5);
  const people = await page.evaluate(() => window.drive!.people());
  expect(people.filter(within).length).toBeGreaterThan(5);
});

test('from above I see clay roofs among the trees', async ({ page }) => {
  await openInHighQuality(page, '&start=castores');
  const { x, y, z } = (await objects(page, 'castores-house')).find(
    (house) => Math.hypot(house.x + 618, house.z - 150) < 12,
  )!;
  await look(page, [x + 10, y + 55, z + 62], [x, y, z - 4]);
  const middle = [0.3, 0.3, 0.4, 0.4] as const;
  expect(await painted(page, middle, [0, 38, 0.3])).toBeGreaterThan(0.12);
  expect(await painted(page, middle, [60, 160, 0.2])).toBeGreaterThan(0.1);
});
