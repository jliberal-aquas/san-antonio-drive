import { expect, test } from '@playwright/test';
import { look, openInHighQuality, read } from '../support/picture';

test('white clouds with volume cross a blue sky', async ({ page }) => {
  await openInHighQuality(page, '&start=overpass');
  const { x, y, z } = await page.evaluate(() => window.drive!.snapshot());
  for (const [dx, dz] of [
    [-60, 0],
    [60, 0],
    [0, -60],
  ]) {
    await look(page, [x, y + 30, z], [x + dx, y + 62, z + dz]);
    // The first stage of the game had between 89 and 153 shades.
    expect((await read(page, [0.1, 0, 0.8, 0.5])).shades).toBeGreaterThan(175);
  }
});

test('corners and the ground under the cars get darker', async ({ page }) => {
  await openInHighQuality(page, '&start=ops-top');
  const car = await page.evaluate(() => window.drive!.snapshot());
  const [c, s] = [Math.cos(car.heading), Math.sin(car.heading)];
  const beside = [car.x - s * 1.6, car.y, car.z + c * 1.6];
  await look(page, [beside[0] - s * 0.4, car.y + 3.2, beside[2] + c * 0.4], beside);
  const row = async (top: number) => (await read(page, [0.3, top, 0.4, 0.05])).mean[1];
  // Both rows are in the shade of the towers: only the car is nearer to the first one.
  expect(await row(0.33)).toBeLessThan((await row(0.5)) * 0.92);
});

test('my car mirrors the street around it', async ({ page }) => {
  await openInHighQuality(page, '&start=overpass');
  const car = await page.evaluate(() => window.drive!.snapshot());
  const [c, s] = [Math.cos(car.heading), Math.sin(car.heading)];
  await look(page, [car.x + s * 3.4, car.y + 1.1, car.z - c * 3.4], [car.x, car.y + 0.7, car.z]);
  // A door without reflections is one flat colour: 40 shades and a contrast of 5.
  const door = await read(page, [0.4, 0.45, 0.2, 0.12]);
  expect(door.shades).toBeGreaterThan(75);
  expect(door.contrast).toBeGreaterThan(10);
});
