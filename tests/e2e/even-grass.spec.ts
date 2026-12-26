import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality } from '../support/picture';

/**
 * How much the middle of the picture looks like itself moved by `lag` metres, sideways and
 * upwards, over what it looks like itself at lags near that one. Even ground gives about 0.
 */
async function rows(page: Page, metresHigh: number, lag: number) {
  const image = (await page.screenshot()).toString('base64');
  return page.evaluate(
    async ({ data, tall, step }) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${data}`;
      await picture.decode();
      const size = Math.round(picture.height * 0.55);
      const canvas = new OffscreenCanvas(size, size);
      const pen = canvas.getContext('2d')!;
      pen.drawImage(picture, -(picture.width - size) / 2, -(picture.height - size) / 2);
      const pixels = pen.getImageData(0, 0, size, size).data;
      const level = Float32Array.from({ length: size * size }, (_, i) => pixels[i * 4 + 1]);
      const like = (dx: number, dy: number) => {
        let [n, a, b, aa, bb, ab] = [0, 0, 0, 0, 0, 0];
        for (let y = 0; y < size - dy; y++) {
          for (let x = 0; x < size - dx; x++) {
            const [p, q] = [level[y * size + x], level[(y + dy) * size + x + dx]];
            n++;
            a += p;
            b += q;
            aa += p * p;
            bb += q * q;
            ab += p * q;
          }
        }
        return (
          (ab / n - (a * b) / n / n) / Math.sqrt((aa / n - (a / n) ** 2) * (bb / n - (b / n) ** 2))
        );
      };
      const pixel = (picture.height * step) / tall;
      const at = (share: number) => {
        const lag = Math.round(pixel * share);
        return (like(lag, 0) + like(0, lag)) / 2;
      };
      return at(1) - (at(0.75) + at(1.25)) / 2;
    },
    { data: image, tall: metresHigh, step: lag },
  );
}

/** The camera of the test opens 55 degrees. */
const seen = (height: number) => 2 * height * Math.tan((27.5 * Math.PI) / 180);

for (const [name, start, side, height, lag] of [
  ['the grass beside the avenue', 'rosalito', [33, -29], 30, 2.8],
  ['the mountains', 'marianitas', [100, -700], 700, 40],
] as const) {
  test(`${name}, seen from afar, does not repeat in rows`, async ({ page }) => {
    await openInHighQuality(page, `&start=${start}`);
    const car = await page.evaluate(() => window.drive!.snapshot());
    const [x, z] = [car.x + side[0], car.z + side[1]];
    await look(page, [x, car.y + height, z + 0.05], [x, car.y, z]);
    expect(await rows(page, seen(height), lag)).toBeLessThan(0.05);
  });
}
