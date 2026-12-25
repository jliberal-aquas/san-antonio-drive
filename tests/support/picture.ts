import { expect, type Page } from '@playwright/test';

/** Part of the window, as shares from 0 to 1: left, top, width and height. */
export type Region = readonly [number, number, number, number];
export type Reading = {
  /** Mean colour, from 0 to 255. */
  mean: [number, number, number];
  /** Different colours, after joining those that look the same. */
  shades: number;
  /** Mean difference between neighbouring pixels, from 0 to 255. */
  grain: number;
  /** Spread of the brightness, from 0 to 255. */
  contrast: number;
};

/** Open the game with all its light and its textures, as the player sees it. */
export async function openInHighQuality(page: Page, query = '') {
  await page.goto(`/?test=1${query}`);
  await page.getByRole('button', { name: 'Manejar' }).click();
  await expect(page.locator('.menu')).toHaveCSS('opacity', '0', { timeout: 80_000 });
}

/** Put the camera at `from`, looking at `to`, and wait until it is drawn. */
export async function look(page: Page, from: readonly number[], to: readonly number[]) {
  await page.evaluate((view) => window.drive!.look(view), [...from, ...to]);
  await page.waitForTimeout(1200);
}

/** What the player would see in a region: read from a real screenshot. */
export async function read(page: Page, region: Region): Promise<Reading> {
  const image = (await page.screenshot()).toString('base64');
  return page.evaluate(
    async ({ data, area }) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${data}`;
      await picture.decode();
      const [x, width] = [area[0], area[2]].map((share) => Math.round(share * picture.width));
      const [y, height] = [area[1], area[3]].map((share) => Math.round(share * picture.height));
      const canvas = new OffscreenCanvas(width, height);
      const pen = canvas.getContext('2d')!;
      pen.drawImage(picture, -x, -y);
      const pixels = pen.getImageData(0, 0, width, height).data;
      const bright = (i: number) =>
        pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722;
      const seen = new Set<number>();
      const mean: [number, number, number] = [0, 0, 0];
      let [grain, sum, squares] = [0, 0, 0];
      const count = width * height;
      for (let i = 0; i < pixels.length; i += 4) {
        for (let k = 0; k < 3; k++) mean[k] += pixels[i + k] / count;
        seen.add(((pixels[i] >> 3) << 10) | ((pixels[i + 1] >> 3) << 5) | (pixels[i + 2] >> 3));
        const level = bright(i);
        sum += level / count;
        squares += level ** 2 / count;
        if ((i / 4) % width < width - 1) grain += Math.abs(level - bright(i + 4)) / count;
      }
      return { mean, shades: seen.size, grain, contrast: Math.sqrt(squares - sum ** 2) };
    },
    { data: image, area: region },
  );
}

/** Share of the region painted with a colour: hue in degrees, and least saturation, from 0 to 1. */
export async function painted(
  page: Page,
  region: Region,
  [from, to, least]: readonly [number, number, number],
): Promise<number> {
  const image = (await page.screenshot()).toString('base64');
  return page.evaluate(
    async ({ data, area, hues }) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${data}`;
      await picture.decode();
      const [x, width] = [area[0], area[2]].map((share) => Math.round(share * picture.width));
      const [y, height] = [area[1], area[3]].map((share) => Math.round(share * picture.height));
      const canvas = new OffscreenCanvas(width, height);
      const pen = canvas.getContext('2d')!;
      pen.drawImage(picture, -x, -y);
      const pixels = pen.getImageData(0, 0, width, height).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
        const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
        const span = high - low;
        if (span === 0 || span / high < hues[2]) continue;
        const turn =
          high === r ? (g - b) / span : high === g ? 2 + (b - r) / span : 4 + (r - g) / span;
        const hue = (turn * 60 + 360) % 360;
        if (
          hues[0] <= hues[1] ? hue >= hues[0] && hue <= hues[1] : hue >= hues[0] || hue <= hues[1]
        )
          count++;
      }
      return count / (width * height);
    },
    { data: image, area: region, hues: [from, to, least] },
  );
}
