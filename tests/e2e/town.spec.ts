import { expect, test } from '@playwright/test';
import { follow, openGame, snapshot, type Place } from '../support/drive';
import { centre, mapped, seenRoofs } from '../support/site';

/** On OpenStreetMap and on the satellite view: the square, the fork to Potrerito and the school. */
const STOPS: [string, Place][] = [
  ['Plaza Bolívar', { x: 1225, z: 49 }],
  ['Cruce a Potrerito', { x: 1292, z: -398 }],
  ['La Suiza', { x: 1024, z: -937 }],
];
const SCHOOL = { x: 545, z: -1059 };

test('I cross the town and climb by La Suiza to the school, among real buildings', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors = await openGame(page, '&start=rosalito');
  const away = (from: Place, to: Place) => Math.hypot(from.x - to.x, from.z - to.z);

  const drive = await follow(page, 'town-up', { speed: 11, limit: 600 });
  expect(drive.arrived).toBe(true);
  expect(away(await snapshot(page), SCHOOL)).toBeLessThan(150);
  for (const [name, place] of STOPS) {
    const gap = Math.min(...drive.trace.map((step) => away(step, place)));
    expect(gap, name).toBeLessThan(40);
  }

  // Nothing closes the way, not even where a roadblock stood until today.
  const blocks = await page.evaluate(() => window.drive!.objects('roadblock'));
  const line = await page.evaluate(() => window.drive!.route('town-up'));
  for (const block of blocks) {
    expect(Math.min(...line.map((point) => away(point, block)))).toBeGreaterThan(3);
  }

  // Every building beside the way has a roof on the satellite or an outline on the map.
  const known = [...seenRoofs, ...mapped.buildings].map((item) => centre(item.outline));
  const built = await page.evaluate(() =>
    ['building', 'unmapped-building'].flatMap((kind) => window.drive!.objects(kind)),
  );
  const beside = built.filter((item) => line.some((point) => away(point, item) < 70));
  expect(beside.length).toBeGreaterThan(120);
  for (const item of beside) {
    expect(Math.min(...known.map((place) => away(place, item))), item.name).toBeLessThan(16);
  }
  expect(errors).toEqual([]);
});
