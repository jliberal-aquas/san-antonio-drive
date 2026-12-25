import { expect, test } from '@playwright/test';
import { hold } from '../support/drive';
import { look, openInHighQuality, read, type Region } from '../support/picture';

const MIDDLE: Region = [0.46, 0.46, 0.08, 0.08];

/** What the player does before looking under the car. */
const MOVES: { name: string; keys: [string[], number][] }[] = [
  { name: 'stopped', keys: [] },
  { name: 'accelerating', keys: [[['ArrowUp'], 1.6]] },
  {
    name: 'braking',
    keys: [
      [['ArrowUp'], 1.8],
      [['ArrowDown'], 0.4],
    ],
  },
  {
    name: 'turning',
    keys: [
      [['ArrowUp'], 1.4],
      [['ArrowUp', 'ArrowRight'], 0.35],
    ],
  },
];

for (const start of ['overpass', 'gonzalera', 'polonias']) {
  test(`my car keeps its shade at ${start} while it moves`, async ({ page }) => {
    test.setTimeout(120_000);
    await openInHighQuality(page, `&start=${start}`);
    for (const { name, keys } of MOVES) {
      await page.evaluate((place) => window.drive!.restart(place), start);
      for (const [pressed, seconds] of keys) await hold(page, pressed, seconds);
      const { x, y: mine, z, heading } = await page.evaluate(() => window.drive!.snapshot());
      const [c, s] = [Math.cos(heading), Math.sin(heading)];
      /** Brightness of the road, seen from above, some metres behind the middle of my car. */
      const behind = async (metres: number) => {
        const [px, pz] = [x - c * metres, z - s * metres];
        const low = await page.evaluate(([a, b]) => window.drive!.ground(a, b), [px, pz] as const);
        // On the overpass, that is the street below it.
        const y = mine - low > 2 ? mine : low;
        await look(page, [px - c * 1.5, y + 2.5, pz - s * 1.5], [px, y, pz]);
        const [r, g, b] = (await read(page, MIDDLE)).mean;
        return r * 0.2126 + g * 0.7152 + b * 0.0722;
      };
      const [touching, open] = [await behind(2.05), await behind(4.2)];
      // It sank under the asphalt when the car squatted: 101 of 130 on the overpass.
      expect.soft(touching, name).toBeLessThan(open * 0.6);
    }
  });
}
