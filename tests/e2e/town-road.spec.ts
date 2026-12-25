import { expect, test } from '@playwright/test';
import { follow, hud, openGame, snapshot, type Place } from '../support/drive';

const away = (from: Place, to: Place) => Math.hypot(from.x - to.x, from.z - to.z);
const SCHOOL = { x: 545, z: -1059 };
const CHURCH = { x: 1288, z: 120 };
const SQUARE = { x: 1225, z: 49 };
const ROSALITO = { x: 716, z: 2 };

/** Most that the street rises or falls between two places 16 m apart, as a share. */
const steepest = (trace: { x: number; y: number; z: number }[]) =>
  Math.max(
    ...trace.map((place, i) => {
      const next = trace.slice(i).find((other) => away(place, other) > 16);
      return next ? Math.abs(next.y - place.y) / away(place, next) : 0;
    }),
  );

for (const [title, start, route, from, to, passes] of [
  ['up from Rosalito to the school', 'rosalito', 'town-up', ROSALITO, SCHOOL, SQUARE],
  ['down from the school to Rosalito', 'faro', 'town-down', SCHOOL, ROSALITO, SQUARE],
  ['round the square and the church', 'pueblo', 'town-square', ROSALITO, ROSALITO, CHURCH],
] as const) {
  test(`I drive ${title} without a roadblock`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await openGame(page, `&start=${start}`);
    expect(away(await snapshot(page), from)).toBeLessThan(60);
    const drive = await follow(page, route, { speed: 11, limit: 500 });
    expect(drive.arrived).toBe(true);
    expect(drive.maxOffset).toBeLessThan(5);
    expect(away(await snapshot(page), to)).toBeLessThan(60);
    expect(Math.min(...drive.trace.map((place) => away(place, passes)))).toBeLessThan(35);
    expect(steepest(drive.trace)).toBeLessThan(0.24);
    expect(errors).toEqual([]);
  });
}

test('the other streets of the town stay closed, and each street has its name', async ({
  page,
}) => {
  await openGame(page, '&start=pueblo');
  const blocks = await page.evaluate(() => window.drive!.objects('roadblock'));
  const lines = await page.evaluate(() =>
    ['town-up', 'town-square'].flatMap((name) => window.drive!.route(name)),
  );
  const beside = blocks.filter((block) => lines.some((place) => away(place, block) < 30));
  expect(beside.length).toBeGreaterThan(12);
  for (const block of beside) {
    expect(Math.min(...lines.map((place) => away(place, block)))).toBeGreaterThan(3);
  }
  const street = hud(page, 'street');
  await follow(page, 'town-square', { until: { x: 960, z: 144 } });
  await expect(street).toHaveText('Calle Bolívar');
  await follow(page, 'town-square', { until: { x: 1250, z: 96 } });
  await expect(street).toHaveText('Plaza Bolívar');
  await page.evaluate(() => window.drive!.restart('suiza'));
  await follow(page, 'town-up', { until: { x: 1366, z: -590 } });
  await expect(street).toHaveText('Carretera El Faro');
});
