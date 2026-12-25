import { expect, test } from '@playwright/test';
import { follow, hud, openGame, snapshot, type Place } from '../support/drive';

/** On Google Maps: 10.3841238, -66.9553232. */
const SCHOOL = { x: 545, z: -1059 };
/** On OpenStreetMap: where Avenida Venezuela meets the Panamericana. */
const PANAMERICANA = { x: -443, z: -601 };

test('I climb to Las Marianitas and go behind El Picacho as far as the Panamericana', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = await openGame(page, '&start=rosalito');
  const away = (from: Place, to: Place) => Math.hypot(from.x - to.x, from.z - to.z);

  const up = await follow(page, 'picacho-up', { speed: 11 });
  expect(up.arrived).toBe(true);
  expect(up.trace.map(({ y }) => y).reduce((a, b) => Math.max(a, b))).toBeGreaterThan(1480);
  expect(away(await snapshot(page), SCHOOL)).toBeLessThan(40);

  // The other side of the hill, with Trébol Country beside the street.
  await page.evaluate(() => window.drive!.restart('marianitas'));
  const down = await follow(page, 'picacho-down', { speed: 11 });
  expect(down.arrived).toBe(true);
  const homes = await page.evaluate(() => window.drive!.objects('trebol-country'));
  expect(homes.length).toBeGreaterThan(0);
  const gaps = homes.flatMap((home) => down.trace.map((place) => away(place, home)));
  expect(Math.min(...gaps)).toBeLessThan(60);

  // The entrance to the Panamericana is there, but it is closed.
  const end = await snapshot(page);
  expect(away(end, PANAMERICANA)).toBeLessThan(25);
  await expect(hud(page, 'street')).toHaveText('Avenida Venezuela');
  const blocks = await page.evaluate(() => window.drive!.objects('roadblock'));
  expect(Math.min(...blocks.map((block) => away(block, end)))).toBeLessThan(40);
  expect(errors).toEqual([]);
});
