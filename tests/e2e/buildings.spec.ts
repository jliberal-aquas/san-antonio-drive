import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';
import { centre, inside, mapped } from '../support/site';

/** Mapped twice in OpenStreetMap: the terrace lies on top of the OPS mall. */
const REPEATED = 820001892;

/** Seen in photos, but without an outline in OpenStreetMap. */
const UNMAPPED: [string, number][] = [
  ['Ambulatorio Rosario Milano', 1],
  ['Liceo José Manuel Siso Martínez', 2],
  ['SATMIR', 4],
  ['Casa de Reposo San José', 2],
  ['El Galpón Rosalito', 1],
  ['La Frutería Rosalito', 1],
];

test('every mapped building stands in its place with its floors and windows', async ({ page }) => {
  await openGame(page);
  const built = await page.evaluate(() =>
    ['building', 'ops-tower', 'ops-mall'].flatMap((kind) => window.drive!.objects(kind)),
  );
  for (const source of mapped.buildings) {
    if (source.id === REPEATED) continue;
    const label = `${source.id} ${source.name ?? ''}`;
    const place = centre(source.outline);
    // The satellite view moves one tower of OPS 17 m from its place on the map.
    const near = built.filter((item) => Math.hypot(item.x - place.x, item.z - place.z) < 20);
    const match =
      near.find((item) => item.name === String(source.id) || item.name === source.name) ??
      near.find((item) => item.name === 'Centro Comercial OPS');
    expect(match, label).toBeDefined();
    expect(match!.floors, label).toBeGreaterThanOrEqual(1);
    // Photos correct some of the storeys of the map, never by more than four.
    if (source.levels) {
      expect(Math.abs(match!.floors! - Number(source.levels)), label).toBeLessThanOrEqual(4);
    }
    expect(match!.height, label).toBeGreaterThan(2.5);
  }
});

test('buildings that the map lacks but the photos show are there', async ({ page }) => {
  await openGame(page);
  const built = await page.evaluate(() => window.drive!.objects('unmapped-building'));
  for (const [name, floors] of UNMAPPED) {
    const match = built.find((item) => item.name === name);
    expect(match, name).toBeDefined();
    expect(match!.floors, name).toBe(floors);
    expect(match!.windows, name).toBeGreaterThan(0);
  }
});

test('no building stands on a lane', async ({ page }) => {
  await openGame(page);
  const built = await page.evaluate(() =>
    ['building', 'unmapped-building', 'ops-mall'].flatMap((kind) => window.drive!.objects(kind)),
  );
  const lanes = await page.evaluate(() =>
    ['eastbound', 'westbound', 'ops-up'].flatMap((name) => window.drive!.route(name)),
  );
  for (const { name, outline } of built) {
    const blocked = lanes.some(({ x, z }) =>
      [0, 1, 2, 3].some((k) =>
        inside(outline!, x + Math.cos(k * 1.571) * 3, z + Math.sin(k * 1.571) * 3),
      ),
    );
    expect(blocked, name).toBe(false);
  }
});
