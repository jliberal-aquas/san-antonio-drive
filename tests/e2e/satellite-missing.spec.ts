import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';
import { centre, inside, seenRoofs } from '../support/site';

/** Middle of each tower of Residencias San Antonio on the satellite view. */
const TOWERS = [
  { x: 75, z: 38 },
  { x: 109, z: 35 },
  { x: 111, z: 79 },
];
/** Places between the avenue and Los Castores where crowns touch from above: x, z, width, depth. */
const WOODS = [
  [-565, 47, 57, 16],
  [-508, 52, 65, 19],
  [-443, 53, 48, 38],
] as const;

test('La Poma Rosa has its houses, and its streets stay clear', async ({ page }) => {
  await openGame(page);
  const houses = await page.evaluate(() => window.drive!.objects('poma-rosa'));
  expect(houses.length).toBeGreaterThanOrEqual(12);
  for (const { name, x, z, floors, windows } of houses) {
    expect(name).toBe('La Poma Rosa');
    expect(x).toBeGreaterThan(150);
    expect(x).toBeLessThan(270);
    expect(z).toBeGreaterThan(0);
    expect(z).toBeLessThan(140);
    expect(floors).toBeLessThanOrEqual(2);
    expect(windows).toBeGreaterThan(1);
  }
});

test('three towers and a low block make Residencias San Antonio', async ({ page }) => {
  await openGame(page);
  const all = await page.evaluate(() => window.drive!.objects('san-antonio'));
  expect(all).toHaveLength(4);
  const towers = all.filter(({ floors }) => floors! >= 8);
  expect(towers).toHaveLength(3);
  for (const spot of TOWERS) {
    const gaps = towers.map((tower) => Math.hypot(tower.x - spot.x, tower.z - spot.z));
    expect(Math.min(...gaps), `${spot.x}, ${spot.z}`).toBeLessThan(6);
  }
});

test('trees and a brick wall stand between the avenue and Los Castores', async ({ page }) => {
  await openGame(page);
  const trees = await page.evaluate(() => window.drive!.objects('tree'));
  const roofs = await page.evaluate(() =>
    ['building', 'unmapped-building'].flatMap((kind) => window.drive!.objects(kind)),
  );
  const asphalt = await page.evaluate(() =>
    ['eastbound', 'castores-in', 'castores-out'].flatMap((name) => window.drive!.route(name)),
  );
  for (const [x, z, width, depth] of WOODS) {
    // Share of the ground without houses or asphalt that has a tree within 4 m.
    let [open, covered] = [0, 0];
    for (let px = x + 2; px < x + width; px += 4) {
      for (let pz = z + 2; pz < z + depth; pz += 4) {
        if (roofs.some(({ outline }) => outline && inside(outline, px, pz))) continue;
        if (asphalt.some((point) => Math.hypot(point.x - px, point.z - pz) < 4.5)) continue;
        open++;
        if (trees.some((tree) => Math.hypot(tree.x - px, tree.z - pz) < 4)) covered++;
      }
    }
    expect(covered / open, `${x}, ${z}`).toBeGreaterThan(0.5);
  }
  const walls = await page.evaluate(() => window.drive!.objects('fence'));
  const wall = walls.find(({ name }) => name === 'Muro de ladrillo de Los Castores')!;
  expect(wall).toBeDefined();
  expect(wall.x).toBeGreaterThan(-370);
  expect(wall.x).toBeLessThan(-260);
});

test('Residencias Mont Blanc stands south of the avenue', async ({ page }) => {
  await openGame(page);
  const [tower] = await page.evaluate(() => window.drive!.objects('mont-blanc'));
  expect(tower.name).toBe('Residencias Mont Blanc');
  // Google Maps puts its mark at 338, 215.
  expect(Math.hypot(tower.x - 338, tower.z - 215)).toBeLessThan(20);
  expect(tower.floors).toBeGreaterThanOrEqual(8);
});

test('a street that touches a real roof does not make its building disappear', async ({ page }) => {
  await openGame(page);
  const built = await page.evaluate(() =>
    ['building', 'unmapped-building'].flatMap((kind) => window.drive!.objects(kind)),
  );
  expect(seenRoofs.length).toBeGreaterThan(850);
  const lost = seenRoofs.filter(({ outline }) => {
    const { x, z } = centre(outline);
    return !built.some((item) => Math.hypot(item.x - x, item.z - z) < 14);
  });
  expect(lost.length, lost.map(({ id }) => id).join(', ')).toBeLessThan(seenRoofs.length * 0.01);
});
