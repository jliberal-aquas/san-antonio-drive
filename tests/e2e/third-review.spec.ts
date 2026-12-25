import { expect, test, type Page } from '@playwright/test';
import { follow, hold, openGame, snapshot } from '../support/drive';
import { look, openInHighQuality, painted } from '../support/picture';

const objects = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.objects(name), kind);
const nearest = (list: readonly { x: number; z: number }[], x: number, z: number) =>
  Math.min(...list.map((item) => Math.hypot(item.x - x, item.z - z)));

/** The outer face of the tyres of the sports car, from its middle. */
const SIDE = 1.07;
const GRASS = [60, 150, 0.2] as const;

for (const side of ['ArrowLeft', 'ArrowRight'] as const) {
  test(`hugging the kerb with ${side}, my car never enters the posts of the gate`, async ({
    page,
  }) => {
    await openGame(page, '&start=castores');
    await follow(page, 'castores-in', { speed: 11 });
    await follow(page, 'castores-out', { speed: 11, until: { x: -378, z: 98 } });
    const posts = await objects(page, 'gate-post');
    expect(posts).toHaveLength(2);
    let closest = Infinity;
    for (let i = 0; i < 40; i++) {
      const { x, z } = await hold(page, i % 3 ? ['ArrowUp'] : ['ArrowUp', side], 0.1);
      closest = Math.min(closest, nearest(posts, x, z));
    }
    expect(closest).toBeGreaterThan(SIDE);
  });
}

test('the turning place of La Fraternidad is asphalt from side to side', async ({ page }) => {
  await openInHighQuality(page, '&start=castores');
  const circle = await page.evaluate(() => window.drive!.route('castores-out').slice(0, 20));
  const [x, z] = (['x', 'z'] as const).map(
    (axis) => circle.reduce((sum, point) => sum + point[axis], 0) / circle.length,
  );
  const ground = (await objects(page, 'castores-house')).reduce((a, b) =>
    Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b,
  );
  await look(page, [x, ground.y + 16, z + 0.5], [x, ground.y, z]);
  expect(await painted(page, [0.42, 0.36, 0.16, 0.28], GRASS)).toBeLessThan(0.02);
});

test('no grass comes up through the pavement at the entrance of Los Castores', async ({ page }) => {
  await openInHighQuality(page, '&start=castores');
  // The traffic island between the avenue, the lane that enters and the one that leaves.
  await look(page, [-385, 1392, 60], [-385.5, 1379, 63]);
  expect(await painted(page, [0.4, 0.3, 0.2, 0.4], GRASS)).toBeLessThan(0.05);
});

test('the median holds my car when I join the avenue', async ({ page }) => {
  await openGame(page, '&start=castores');
  await follow(page, 'castores-in', { speed: 11 });
  await follow(page, 'castores-out', { speed: 9, until: { x: -362, z: 53 } });
  await hold(page, ['ArrowUp', 'ArrowLeft'], 1.2);
  await hold(page, ['ArrowUp'], 2);
  const { x, z } = await snapshot(page);
  const [mine, other] = await page.evaluate(() =>
    ['eastbound', 'westbound'].map((name) => window.drive!.route(name)),
  );
  expect(nearest(mine, x, z)).toBeLessThan(nearest(other, x, z));
});

test('no tree grows in the guard booth', async ({ page }) => {
  await openGame(page, '&start=castores');
  const [booth] = await objects(page, 'booth');
  const kinds = ['tree', 'canopy', 'royal-palm', 'shrub'];
  const trees = (await Promise.all(kinds.map((kind) => objects(page, kind)))).flat();
  expect(trees.length).toBeGreaterThan(50);
  expect(nearest(trees, booth.x, booth.z)).toBeGreaterThan(3.5);
});

test('the cars on the roof of OPS stand clear of its brick block', async ({ page }) => {
  await openGame(page, '&start=ops');
  const [mall] = await objects(page, 'ops-mall');
  const west = Math.min(...mall.outline!.map(([x]) => x));
  const cars = await objects(page, 'roof-car');
  expect(cars.length).toBeGreaterThan(9);
  for (const { x } of cars) expect(x - west).toBeGreaterThan(13);
});

test('the dashboard of my car shows its speed', async ({ page }) => {
  await openInHighQuality(page, '&start=overpass');
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(1200);
  // Left of the zero of a car at rest: a second digit reaches it.
  const screen = [0.501, 0.58, 0.006, 0.03] as const;
  const lit = () => painted(page, screen, [15, 60, 0.5]);
  const still = await lit();
  await hold(page, ['ArrowUp'], 4);
  await page.waitForTimeout(700);
  expect(await lit()).toBeGreaterThan(still + 0.25);
});

test('if the car cannot be downloaded, the game says so and lets me try again', async ({
  page,
}) => {
  await page.route(/\.glb$/, (route) => route.abort());
  await page.goto('/?test=1&quality=low');
  const again = page.getByRole('button', { name: 'Reintentar' });
  await expect(again).toBeEnabled({ timeout: 40_000 });
  await page.unroute(/\.glb$/);
  await again.click();
  await expect(page.getByRole('button', { name: 'Manejar', exact: true })).toBeEnabled({
    timeout: 40_000,
  });
});
