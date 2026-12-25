import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';
import { look, openInHighQuality, painted } from '../support/picture';
import { centre } from '../support/site';

const GRASS = [62, 110, 0.35] as const;

test('no drive of a house ends on a street', async ({ page }) => {
  await openGame(page);
  const [drives, route] = await page.evaluate(() => {
    const drive = window.drive!;
    const lines = ['town-up', 'picacho-up', 'picacho-down', 'picacho-back'];
    return [
      drive.objects('driveway').filter(({ name }) => name === 'Entrada de carro'),
      lines.flatMap((name) => drive.route(name)),
    ] as const;
  });
  expect(drives.length).toBeGreaterThan(10);
  const crossing = drives.filter(({ outline }) => {
    const middle = centre(outline!);
    // The outline leaves some room around the slab.
    return outline!.some(([px, pz]) => {
      const [x, z] = [middle.x + (px - middle.x) * 0.75, middle.z + (pz - middle.z) * 0.75];
      return route.some((place) => Math.hypot(place.x - x, place.z - z) < 3);
    });
  });
  expect(crossing.map(({ x, z }) => [Math.round(x), Math.round(z)])).toEqual([]);
});

test('asphalt, and not grass, reaches the kerbs of the corner by the school', async ({ page }) => {
  await openInHighQuality(page, '&start=marianitas');
  await look(page, [547, 1513, -934], [547, 1493, -935]);
  // On each side of the street that goes on to the school.
  expect(await painted(page, [0.36, 0.44, 0.03, 0.08], GRASS)).toBeLessThan(0.05);
  expect(await painted(page, [0.572, 0.56, 0.025, 0.1], GRASS)).toBeLessThan(0.05);
});
