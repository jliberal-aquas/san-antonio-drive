import { expect, test } from '@playwright/test';
import { follow, hud, openGame, snapshot } from '../support/drive';
import { look, openInHighQuality, painted } from '../support/picture';

/** On Google Maps: 10.3841238, -66.9553232. */
const SCHOOL = { x: 545, z: -1059 };

for (const [start, speed] of [
  ['rosalito', 11],
  ['picacho', 9],
  ['picacho', 13],
] as const) {
  test(`I climb from ${start} to Las Marianitas at ${speed} m/s`, async ({ page }) => {
    const errors = await openGame(page, `&start=${start}`);
    const low = (await snapshot(page)).y;
    const trip = await follow(page, 'picacho-up', { speed });
    expect(trip.arrived).toBe(true);
    // Both lanes of the street and its pavement: nobody cuts across the hill.
    expect(trip.maxOffset).toBeLessThan(5.5);
    const top = await snapshot(page);
    expect(Math.hypot(top.x - SCHOOL.x, top.z - SCHOOL.z)).toBeLessThan(40);
    // Copernicus: 1377 m beside the avenue, 1511 m at the top of the street.
    expect(top.y - low).toBeGreaterThan(105);
    expect(Math.max(...trip.trace.map(({ y }) => y))).toBeLessThan(1520);
    await expect(hud(page, 'street')).toHaveText('Subida a Las Marianitas');
    expect(errors).toEqual([]);
  });
}

test('I come down on the other side of the hill, as far as Trébol Country', async ({ page }) => {
  await openGame(page, '&start=marianitas');
  const trip = await follow(page, 'picacho-down', { speed: 11, until: { x: -71, z: -645 } });
  expect(trip.arrived).toBe(true);
  expect(trip.maxOffset).toBeLessThan(5.5);
  // The two branches meet at the top and then part: this one goes down further west.
  expect(trip.trace.some(({ x, z }) => Math.hypot(x - 423, z + 1028) < 14)).toBe(true);
  expect((await snapshot(page)).y).toBeLessThan(1435);
  await expect(hud(page, 'street')).not.toHaveText('Fuera de la vía');
});

test('the climb is steep, but no step or wall crosses it', async ({ page }) => {
  await openGame(page, '&start=picacho');
  const { trace } = await follow(page, 'picacho-up', { speed: 11 });
  const slopes = trace.slice(1).flatMap((now, i) => {
    const [before, run] = [trace[i], Math.hypot(now.x - trace[i].x, now.z - trace[i].z)];
    return run > 4 ? [Math.abs(now.y - before.y) / run] : [];
  });
  expect(slopes.length).toBeGreaterThan(80);
  expect(Math.max(...slopes)).toBeLessThan(0.24);
  expect(Math.max(...slopes)).toBeGreaterThan(0.08);
});

test('no bank of grass covers the asphalt at the top', async ({ page }) => {
  await openInHighQuality(page, '&start=marianitas');
  const { x, y, z, heading } = await snapshot(page);
  const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
  // From above my car, looking along the street that goes down.
  await look(page, [x - ux * 2, y + 9, z - uz * 2], [x + ux * 14, y, z + uz * 14]);
  expect(await painted(page, [0.3, 0.4, 0.16, 0.35], [70, 160, 0.2])).toBeLessThan(0.02);
});
