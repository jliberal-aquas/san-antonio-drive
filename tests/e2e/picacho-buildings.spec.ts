import { expect, test, type Page } from '@playwright/test';
import { openGame } from '../support/drive';
import { look, openInHighQuality, painted } from '../support/picture';
import { inside } from '../support/site';

const listed = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.objects(name), kind);
const line = (page: Page, name: string) =>
  page.evaluate((route) => window.drive!.route(route), name);

/** Counted in photos: docs/research/picacho.md. The place is read from the aerial view. */
const ESTATES = [
  { kind: 'trebol-country', towers: 5, floors: 11, x: -40, z: -420, route: 'picacho-down' },
  { kind: 'trebol-hill', towers: 3, floors: 9, x: 121, z: -454, route: 'picacho-up' },
  { kind: 'school', towers: 4, floors: 4, x: 545, z: -1059, route: 'picacho-up' },
];

for (const { kind, towers, floors, x, z, route } of ESTATES) {
  test(`I see ${kind} from the street, with its storeys`, async ({ page }) => {
    await openGame(page);
    const built = await listed(page, kind);
    expect(built).toHaveLength(towers);
    expect(Math.max(...built.map((item) => item.floors!))).toBe(floors);
    for (const item of built) {
      expect(Math.hypot(item.x - x, item.z - z)).toBeLessThan(85);
      expect(item.windows).toBeGreaterThan(0);
      expect(item.height / item.floors!).toBeGreaterThan(2.6);
    }
    const street = await line(page, route);
    const near = built.flatMap((item) => street.map((p) => Math.hypot(p.x - item.x, p.z - item.z)));
    expect(Math.min(...near)).toBeLessThan(55);
  });
}

test('houses stand along the climb, and nothing stands on the street', async ({ page }) => {
  await openGame(page);
  const [up, down] = [await line(page, 'picacho-up'), await line(page, 'picacho-down')];
  const back = await line(page, 'picacho-back');
  const houses = await listed(page, 'hill-house');
  const close = houses.filter(({ x, z }) =>
    [...up, ...down].some((p) => Math.hypot(p.x - x, p.z - z) < 30),
  );
  expect(close.length).toBeGreaterThan(20);
  const built = [...(await listed(page, 'building')), ...(await listed(page, 'unmapped-building'))];
  for (const { name, outline } of built) {
    const blocked = [...up, ...down, ...back].some(({ x, z }) => inside(outline!, x, z));
    expect(blocked, name).toBe(false);
  }
});

test('the pool, the courts and the gate of the school are there', async ({ page }) => {
  await openGame(page);
  expect(await listed(page, 'pool')).toHaveLength(1);
  expect((await listed(page, 'court')).map(({ name }) => name)).toEqual(
    expect.arrayContaining(['Cancha de Trébol Country', 'Cancha del colegio']),
  );
  const [gate] = (await listed(page, 'gate')).filter(({ name }) => /colegio/.test(name));
  const street = await line(page, 'picacho-up');
  // I drive under it.
  const gap = Math.min(...street.map((p) => Math.hypot(p.x - gate.x, p.z - gate.z)));
  expect(gap).toBeLessThan(3);
});

test('Trébol Hill is red brick and Trébol Country is grey concrete', async ({ page }) => {
  await openInHighQuality(page);
  const brick = [0, 32, 0.28] as const;
  const share = async (kind: string) => {
    const [tower] = await listed(page, kind);
    const middle = tower.y + tower.height * 0.55;
    const from = [tower.x - 6, middle + 6, tower.z + 48];
    await look(page, from, [tower.x, middle, tower.z]);
    return painted(page, [0.4, 0.35, 0.2, 0.3], brick);
  };
  expect(await share('trebol-hill')).toBeGreaterThan(0.35);
  expect(await share('trebol-country')).toBeLessThan(0.1);
});
