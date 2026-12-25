import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality, read, type Region } from '../support/picture';

const MIDDLE: Region = [0.35, 0.35, 0.3, 0.3];

/** Look at the floor beside my car: metres ahead of it, and to its right. */
async function floor(page: Page, near: [number, number], far: [number, number], up: number) {
  const { x, y, z, heading } = await page.evaluate(() => window.drive!.snapshot());
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  const at = ([ahead, right]: [number, number], lift: number) => [
    x + c * ahead - s * right,
    y + lift,
    z + s * ahead + c * right,
  ];
  await look(page, at(near, up), at(far, 0));
  return read(page, MIDDLE);
}

test('the road and the pavement show their material from a hand away', async ({ page }) => {
  await openInHighQuality(page, '&start=rosalito');
  // `shades`: real materials have many tones where a drawn pattern repeats a few.
  for (const { name, near, far, least, tones } of [
    { name: 'asphalt', near: [20, -4.4], far: [20.7, -4.4], least: 10, tones: 60 },
    { name: 'pavement', near: [20, -1], far: [20.7, -1], least: 8.3, tones: 480 },
  ] as const) {
    const { grain, shades } = await floor(page, [...near], [...far], 0.9);
    expect(grain, name).toBeGreaterThan(least);
    expect(shades, name).toBeGreaterThan(tones);
  }
});

test('if a surface cannot be fetched, the game says so instead of showing a blank street', async ({
  page,
}) => {
  await page.route('**/scans/asphalt-color*', (route) =>
    route.request().resourceType() === 'image' ? route.abort() : route.continue(),
  );
  await page.goto('/?test=1');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'failed', { timeout: 40_000 });
});
