import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality, read, type Region } from '../support/picture';

const level = async (page: Page, region: Region) => {
  const [r, g, b] = (await read(page, region)).mean;
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};

for (const start of ['rosalito', 'castores', 'marianitas']) {
  test(`my car stands on the road at ${start}: the asphalt darkens right behind it`, async ({
    page,
  }) => {
    await openInHighQuality(page, `&start=${start}`);
    // The picture grows brighter while the game opens: measure it once it is still.
    await expect(async () => {
      const before = await level(page, [0.42, 0.97, 0.16, 0.015]);
      await page.waitForTimeout(700);
      expect(Math.abs((await level(page, [0.42, 0.97, 0.16, 0.015])) - before)).toBeLessThan(0.4);
    }).toPass({ timeout: 40_000 });
    const touching = await level(page, [0.42, 0.875, 0.16, 0.015]);
    const open = await level(page, [0.42, 0.97, 0.16, 0.015]);
    // Without that shade it seemed to float: 0.89 at Rosalito.
    expect(touching).toBeLessThan(open * 0.7);
  });
}

test('the asphalt is dark, with its stones and its cracks', async ({ page }) => {
  await openInHighQuality(page, '&start=rosalito');
  const { x, y, z, heading } = await page.evaluate(() => window.drive!.snapshot());
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  const at = (ahead: number, right: number, up: number) => [
    x + c * ahead - s * right,
    y + up,
    z + s * ahead + c * right,
  ];
  await look(page, at(6, -3, 1.6), at(16, -3, 0));
  const road = await read(page, [0.35, 0.5, 0.3, 0.3]);
  // A dry street in the sun was almost white: 173.
  expect(road.mean[1]).toBeLessThan(145);
  expect(road.grain).toBeGreaterThan(7);
});

test('my plate can be read from the camera that follows me', async ({ page }) => {
  await openInHighQuality(page, '&start=rosalito');
  await page.waitForTimeout(1500);
  expect((await read(page, [0.482, 0.778, 0.036, 0.018])).contrast).toBeGreaterThan(30);
});
