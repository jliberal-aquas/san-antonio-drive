import { expect, test } from '@playwright/test';
import { follow, openGame, snapshot, type Place } from '../support/drive';
import { centre, mapped, seenRoofs } from '../support/site';

const away = (from: Place, to: Place) => Math.hypot(from.x - to.x, from.z - to.z);

/** On OpenStreetMap and on the satellite view: where the way to each place ends. */
for (const [name, start, up, down, end] of [
  ['the end of La Morita', 'morita', 'south-morita', 'south-morita-back', { x: 419, z: 587 }],
  [
    'the mall of Las Polonias',
    'polonias',
    'south-polonias',
    'south-polonias-back',
    { x: -483, z: 1196 },
  ],
] as const) {
  test(`I go from the avenue to ${name} and come back, among real buildings`, async ({ page }) => {
    test.setTimeout(300_000);
    const errors = await openGame(page, '&start=san-antonio');
    const going = await follow(page, up, { speed: 11, limit: 500 });
    expect(going.arrived).toBe(true);
    expect(away(await snapshot(page), end)).toBeLessThan(80);

    await page.evaluate((place) => window.drive!.restart(place), start);
    const coming = await follow(page, down, { speed: 11, limit: 500 });
    expect(coming.arrived).toBe(true);
    expect((await snapshot(page)).z, 'on the avenue again').toBeLessThan(40);

    // Nothing closes the way.
    const line = await page.evaluate((route) => window.drive!.route(route), up);
    const blocks = await page.evaluate(() => window.drive!.objects('roadblock'));
    for (const block of blocks)
      expect(Math.min(...line.map((point) => away(point, block)))).toBeGreaterThan(3);

    // Every building beside the way has a roof on the satellite or an outline on the map.
    const known = [...seenRoofs, ...mapped.buildings].map((item) => centre(item.outline));
    const built = await page.evaluate(() =>
      ['building', 'unmapped-building'].flatMap((kind) => window.drive!.objects(kind)),
    );
    const beside = built.filter(
      (item) => item.z > 100 && line.some((point) => away(point, item) < 70),
    );
    expect(beside.length).toBeGreaterThan(40);
    for (const item of beside)
      expect(Math.min(...known.map((place) => away(place, item))), item.name).toBeLessThan(16);
    expect(errors).toEqual([]);
  });
}
