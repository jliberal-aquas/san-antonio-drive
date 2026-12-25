import { expect, test } from '@playwright/test';
import { follow, hud, openGame, snapshot, type Place } from '../support/drive';

const away = (from: Place, to: Place) => Math.hypot(from.x - to.x, from.z - to.z);
/** Read from the map and from the satellite view. */
const JUNCTION = { x: -67, z: 22 };
const GONZALERA = { x: -156, z: 260 };
const POLONIAS = { x: -520, z: 1227 };
const MORITA = { x: 419, z: 587 };
const ROSALITO_SIDE = { x: 40, z: 5 };

/** Most that the street rises or falls between two places 16 m apart, as a share. */
const steepest = (trace: { x: number; y: number; z: number }[]) =>
  Math.max(
    ...trace.map((place, i) => {
      const next = trace.slice(i).find((other) => away(place, other) > 16);
      return next ? Math.abs(next.y - place.y) / away(place, next) : 0;
    }),
  );

for (const [title, start, route, to] of [
  ['from the avenue up to Las Polonias', 'san-antonio', 'south-polonias', POLONIAS],
  ['from the avenue to the end of La Morita', 'san-antonio', 'south-morita', MORITA],
  ['from Las Polonias back to the avenue', 'polonias', 'south-polonias-back', ROSALITO_SIDE],
  ['from La Morita back to the avenue', 'morita', 'south-morita-back', ROSALITO_SIDE],
] as const) {
  test(`I drive ${title} without a roadblock`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await openGame(page, `&start=${start}`);
    const drive = await follow(page, route, { speed: 11, limit: 500 });
    expect(drive.arrived).toBe(true);
    expect(drive.maxOffset).toBeLessThan(5);
    expect(away(await snapshot(page), to)).toBeLessThan(60);
    for (const place of [JUNCTION, GONZALERA])
      expect(Math.min(...drive.trace.map((spot) => away(spot, place)))).toBeLessThan(25);
    expect(steepest(drive.trace)).toBeLessThan(0.24);
    expect(errors).toEqual([]);
  });
}

test('the other streets of the south stay closed, and each street has its name', async ({
  page,
}) => {
  await openGame(page, '&start=gonzalera');
  const blocks = await page.evaluate(() => window.drive!.objects('roadblock'));
  const lines = await page.evaluate(() =>
    ['south-polonias', 'south-morita'].flatMap((name) => window.drive!.route(name)),
  );
  const beside = blocks.filter(
    (block) => block.z > 100 && lines.some((place) => away(place, block) < 30),
  );
  // One for each street that the map joins to these ones: docs/research/south.md.
  expect(beside.length).toBeGreaterThan(20);
  for (const block of beside)
    expect(Math.min(...lines.map((place) => away(place, block)))).toBeGreaterThan(3);
  const street = hud(page, 'street');
  await follow(page, 'south-polonias', { until: { x: -190, z: 322 } });
  await expect(street).toHaveText('Carretera Carrizal - San Diego');
  await follow(page, 'south-polonias', { until: { x: -254, z: 573 } });
  await expect(street).toHaveText('Carretera San Antonio - San Diego');
  await page.evaluate(() => window.drive!.restart('morita'));
  await follow(page, 'south-morita-back', { until: { x: 200, z: 572 } });
  await expect(street).toHaveText('Avenida Principal de La Morita');
});
