import { expect, test, type Page } from '@playwright/test';
import { openGame } from '../support/drive';
import { area, centre, seenRoofs } from '../support/site';

const objects = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.objects(name), kind);
const away = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

/** The streets of the map push the church some metres. Read from the satellite view: middle of each bell tower and of the square. */
const TOWERS = [
  { x: 1294, z: 114 },
  { x: 1307, z: 109 },
];
const SQUARE = { x: 1225, z: 55 };

test('the church has two towers at its front, with its nave behind', async ({ page }) => {
  await openGame(page, '&start=pueblo');
  const [church] = (await objects(page, 'landmark')).filter(({ name }) => /Padua/.test(name));
  expect(church).toBeDefined();
  expect(away(church, { x: 1294, z: 102 })).toBeLessThan(8);
  const towers = await objects(page, 'church-tower');
  expect(towers).toHaveLength(2);
  for (const spot of TOWERS)
    expect(Math.min(...towers.map((tower) => away(tower, spot)))).toBeLessThan(7);
  for (const { z, height } of towers) {
    expect(z).toBeGreaterThan(church.z);
    expect(height).toBeGreaterThan(14);
    expect(height).toBeLessThan(21);
  }
});

test('Plaza Bolívar has its statue, benches and trees, and no street runs over it', async ({
  page,
}) => {
  await openGame(page, '&start=pueblo');
  const [square] = await objects(page, 'square');
  expect(away(square, SQUARE)).toBeLessThan(5);
  expect(area(square.outline!)).toBeGreaterThan(330);
  const statue = (await objects(page, 'landmark')).find(({ name }) => /Bolívar/.test(name))!;
  expect(away(statue, square)).toBeLessThan(9);
  expect(statue.height).toBeGreaterThan(4);
  expect((await objects(page, 'bench')).length).toBeGreaterThanOrEqual(3);
  const trees = (await objects(page, 'tree')).filter((tree) => away(tree, square) < 21);
  expect(trees.length).toBeGreaterThanOrEqual(4);
  const line = await page.evaluate(() => window.drive!.route('town-square'));
  for (const { x, z } of square.outline!.map(([x, z]) => ({ x, z })))
    expect(Math.min(...line.map((place) => away(place, { x, z })))).toBeGreaterThan(3);
});

test('the buildings of the town stand on their roofs, with shops on its streets', async ({
  page,
}) => {
  await openGame(page, '&start=pueblo');
  const built = [
    ...(await objects(page, 'building')),
    ...(await objects(page, 'unmapped-building')),
  ];
  const roofs = seenRoofs.filter(({ outline }) => {
    const { x, z } = centre(outline);
    return x > 1000 && x < 1420 && z > -330 && z < 330;
  });
  expect(roofs.length).toBeGreaterThan(200);
  const missing = roofs.filter(
    ({ outline }) => !built.some((item) => away(centre(item.outline!), centre(outline)) < 14),
  );
  expect(missing.length, missing.map(({ id }) => id).join(', ')).toBeLessThan(roofs.length * 0.04);
  const shops = (await objects(page, 'shop')).filter(({ x, z }) => x > 1000 && Math.abs(z) < 330);
  expect(shops.length).toBeGreaterThan(25);
});
