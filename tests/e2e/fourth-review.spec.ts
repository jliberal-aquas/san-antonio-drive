import { expect, test, type Page } from '@playwright/test';
import { follow, hold, hud, openGame, snapshot, type Place } from '../support/drive';
import { look, openInHighQuality, painted } from '../support/picture';
import { inside, mapped } from '../support/site';

const objects = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.objects(name), kind);
const away = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

const NEW = ['trebol-country', 'trebol-hill', 'school', 'flats', 'workshop', 'hill-house'];

for (const keys of [['ArrowUp'], ['ArrowUp', 'ArrowLeft'], ['ArrowUp', 'ArrowRight']]) {
  test(`at the Panamericana my car stays on the ground with ${keys.join(' and ')}`, async ({
    page,
  }) => {
    await openGame(page, '&start=marianitas');
    await follow(page, 'picacho-down', { speed: 12 });
    const end = await snapshot(page);
    for (let i = 0; i < 32; i++) {
      const { y } = await hold(page, keys, 0.25);
      expect(Math.abs(y - end.y)).toBeLessThan(3);
    }
  });
}

test('roadblocks close the Panamericana on both sides of where I arrive', async ({ page }) => {
  await openGame(page, '&start=marianitas');
  await follow(page, 'picacho-down', { speed: 12 });
  const end = await snapshot(page);
  const blocks = (await objects(page, 'roadblock')).filter(
    (block) => block.name === 'Carretera Panamericana' && away(block, end) < 30,
  );
  expect(blocks.some(({ z }) => z < end.z)).toBe(true);
  expect(blocks.some(({ z }) => z > end.z)).toBe(true);
  // The street comes down to them, without a step between us.
  for (const { y } of blocks) expect(Math.abs(y - end.y)).toBeLessThan(3);
});

/** Points of a mapped line, one for every metre. */
const every = (points: readonly (readonly [number, number])[]): Place[] =>
  points.slice(1).flatMap(([x, z], i) => {
    const [ax, az] = points[i];
    const pieces = Math.ceil(Math.hypot(x - ax, z - az));
    return Array.from({ length: pieces }, (_, k) => ({
      x: ax + ((x - ax) * k) / pieces,
      z: az + ((z - az) * k) / pieces,
    }));
  });

test('no new building stands on a mapped street, open or closed', async ({ page }) => {
  await openGame(page);
  const streets = mapped.roads.flatMap(({ points }) => every(points));
  for (const kind of NEW) {
    for (const { name, x, z, outline } of await objects(page, kind)) {
      const near = streets.filter((place) => away(place, { x, z }) < 40);
      const corners = every([...outline!, outline![0]]);
      const gap = Math.min(...near.flatMap((place) => corners.map((edge) => away(edge, place))));
      const covered = near.some((place) => inside(outline!, place.x, place.z));
      expect(covered, `${name} at ${x}, ${z}`).toBe(false);
      expect(gap, `${name} at ${x}, ${z}`).toBeGreaterThan(2);
    }
  }
});

test('poles, walls and parked cars leave the new streets free from side to side', async ({
  page,
}) => {
  await openGame(page);
  const driven = [104627932, 104627931, 204844380, 220410217, 105429389];
  const streets = mapped.roads
    .filter(({ id }) => driven.includes(id))
    .flatMap(({ points }) => every(points));
  for (const kind of ['utility-pole', 'garden-wall', 'parked-car', 'tree']) {
    const all = await objects(page, kind);
    const near = all.filter((item) => streets.some((place) => away(place, item) < 4));
    expect(near, kind).toEqual([]);
  }
});

test('grass does not come up through the court of the school', async ({ page }) => {
  await openInHighQuality(page);
  const court = (await objects(page, 'court')).find(({ name }) => /colegio/.test(name ?? ''))!;
  await look(page, [court.x, court.y + 26, court.z + 0.5], [court.x, court.y, court.z]);
  expect(await painted(page, [0.4, 0.38, 0.2, 0.24], [60, 145, 0.2])).toBeLessThan(0.02);
});

test('the small map shows the school', async ({ page }) => {
  await openGame(page, '&start=marianitas');
  const [school] = await objects(page, 'school');
  const { x, z, heading } = await snapshot(page);
  // The map keeps my direction upwards, with 1.6 pixels per metre.
  const turn = -heading - Math.PI / 2;
  const [dx, dz] = [(school.x - x) * 1.6, (school.z - z) * 1.6];
  const at = [
    dx * Math.cos(turn) - dz * Math.sin(turn),
    dx * Math.sin(turn) + dz * Math.cos(turn),
  ] as const;
  const alpha = await page.locator('#map').evaluate((node, [right, down]) => {
    const map = node as HTMLCanvasElement;
    const [px, py] = [map.width / 2 + right, map.height * 0.62 + down];
    return map.getContext('2d')!.getImageData(px, py, 1, 1).data[3];
  }, at);
  expect(alpha).toBeGreaterThan(20);
});

test('the name of the street changes once on the way to the school', async ({ page }) => {
  await openGame(page, '&start=picacho');
  await hud(page, 'street').evaluate((node) => {
    const names: (string | null)[] = [node.textContent];
    const watch = new MutationObserver((changes) => {
      for (const { addedNodes } of changes) names.push(addedNodes[0]?.textContent ?? null);
    });
    watch.observe(node, { childList: true });
    Object.assign(window, { names });
  });
  const trip = await follow(page, 'picacho-up', { speed: 11 });
  expect(trip.arrived).toBe(true);
  // Without stepping back, the nearest neighbour would stay at 1.95 m.
  expect(trip.closest).toBeGreaterThan(2.3);
  const names = await page.evaluate(() => (window as unknown as { names: string[] }).names);
  const seen = names.filter((name, i) => name && name !== names[i - 1]);
  expect(seen).toEqual(['Calle Venezuela', 'Subida a Las Marianitas']);
});
