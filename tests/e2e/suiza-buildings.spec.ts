import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';
import { area, centre, seenRoofs } from '../support/site';

type Spot = { x: number; z: number };
const away = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

test('the houses of the climb by La Suiza stand on their real roofs', async ({ page }) => {
  await openGame(page, '&start=suiza');
  const built = await page.evaluate(() => window.drive!.objects('unmapped-building'));
  const roofs = seenRoofs.filter(({ outline }) => {
    const { x, z } = centre(outline);
    return x > 830 && z < -330;
  });
  expect(roofs.length).toBeGreaterThan(200);
  const squeezed = roofs.filter(({ outline }) => {
    const match = built.find((item) => away(centre(item.outline!), centre(outline)) < 5);
    return !match || area(match.outline!) < area(outline) * 0.55;
  });
  expect(squeezed.length, squeezed.map(({ id }) => id).join(', ')).toBeLessThan(
    roofs.length * 0.05,
  );
});

test('those I pass beside have doors and windows, and none stands on my way', async ({ page }) => {
  await openGame(page, '&start=suiza');
  const houses = await page.evaluate(() => window.drive!.objects('hill-house'));
  const climb = (await page.evaluate(() => window.drive!.route('town-up'))).filter(
    ({ z }) => z < -330,
  );
  const near = houses.filter((house) => climb.some((place) => away(place, house) < 30));
  expect(near.length).toBeGreaterThan(40);
  for (const { name, windows, floors, height } of near) {
    expect(windows, name).toBeGreaterThan(1);
    expect(floors, name).toBeLessThanOrEqual(4);
    expect(height, name).toBeLessThan(15);
  }
  const blocked = near.filter((house) =>
    climb.some((place) => house.outline!.some(([x, z]) => away(place, { x, z }) < 2)),
  );
  expect(blocked.map(({ name }) => name)).toEqual([]);
});

test('from the climb I see mountains, and not the edge of the map', async ({ page }) => {
  await openGame(page, '&start=suiza');
  const [land] = await page.evaluate(() => window.drive!.objects('far-land'));
  const route = await page.evaluate(() => window.drive!.route('town-up'));
  const [xs, zs] = [0, 1].map((axis) => land.outline!.map((corner) => corner[axis]));
  for (const { x, z } of route) {
    const room = Math.min(
      x - Math.min(...xs),
      Math.max(...xs) - x,
      z - Math.min(...zs),
      Math.max(...zs) - z,
    );
    // The camera sees 2600 m.
    expect(room).toBeGreaterThan(2500);
  }
});
