import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality, read } from '../support/picture';

/** Brightness of the road seen from above, at some metres ahead of the car and to its right. */
async function road(page: Page, ahead: number, right: number) {
  const { x, y, z, heading } = await page.evaluate(() => window.drive!.snapshot());
  const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
  const [px, pz] = [x + ux * ahead - uz * right, z + uz * ahead + ux * right];
  await look(page, [px, y + 9, pz], [px + ux * 0.1, y, pz + uz * 0.1]);
  const [r, g, b] = (await read(page, [0.46, 0.46, 0.08, 0.08])).mean;
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

test('at night my headlights light the asphalt close to the car, also to its sides', async ({
  page,
}) => {
  await openInHighQuality(page, '&start=marianitas&hora=noche');
  const dark = await road(page, -10, 0);
  for (const [name, ahead, right, times] of [
    ['just ahead', 5, 0, 12],
    ['ahead, to the left', 6, -2.2, 7],
    ['ahead, to the right', 6, 2.2, 7],
    ['farther', 18, 0, 8],
  ] as const) {
    // How many times brighter than the road behind the car.
    expect.soft((await road(page, ahead, right)) / dark, name).toBeGreaterThan(times);
  }
});
