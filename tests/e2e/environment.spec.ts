import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';

/** What the videos show along the avenue, and how much of it there must be. */
const FURNITURE: [string, number, number, number][] = [
  // kind, how many at least, lowest and highest believable height
  ['tree', 400, 2.5, 20],
  ['royal-palm', 20, 8, 15],
  ['shrub', 60, 0.3, 3],
  ['double-lamp', 25, 10, 13],
  ['utility-pole', 20, 8, 12],
  ['cable', 20, 5, 12],
  ['mural', 4, 0.7, 4],
  ['traffic-light', 2, 4, 8],
  ['bus-shelter', 3, 2, 4],
  ['parking', 4, 0, 1],
  ['parked-car', 40, 1, 3.5],
  ['fence', 3, 1, 3.5],
];

for (const [kind, least, low, high] of FURNITURE) {
  test(`the avenue has its ${kind}`, async ({ page }) => {
    await openGame(page);
    const items = await page.evaluate((name) => window.drive!.objects(name), kind);
    expect(items.length).toBeGreaterThanOrEqual(least);
    for (const item of items) {
      expect(item.height).toBeGreaterThanOrEqual(low);
      expect(item.height).toBeLessThanOrEqual(high);
    }
  });
}

test('nothing of the street furniture stands on a lane', async ({ page }) => {
  await openGame(page);
  const solid = await page.evaluate(() =>
    [
      'tree',
      'royal-palm',
      'shrub',
      'double-lamp',
      'utility-pole',
      'traffic-light',
      'bus-shelter',
      'parked-car',
    ].flatMap((kind) => window.drive!.objects(kind)),
  );
  const lanes = await page.evaluate(() =>
    ['eastbound', 'westbound', 'ops-up'].flatMap((name) => window.drive!.route(name)),
  );
  for (const item of solid) {
    const gap = Math.min(...lanes.map((point) => Math.hypot(point.x - item.x, point.z - item.z)));
    expect(gap, `${item.kind} ${item.x.toFixed(0)}, ${item.z.toFixed(0)}`).toBeGreaterThan(2.4);
  }
});
