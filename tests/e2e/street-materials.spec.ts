import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality, read } from '../support/picture';

/** A person's eye beside the road: metres ahead of my car, and to its right. */
async function floor(page: Page, near: [number, number], far: [number, number], up = 1.6) {
  const { x, y, z, heading } = await page.evaluate(() => window.drive!.snapshot());
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  const at = ([ahead, right]: [number, number], lift: number) => [
    x + c * ahead - s * right,
    y + lift,
    z + s * ahead + c * right,
  ];
  await look(page, at(near, up), at(far, 0));
}

/** `grain` is between what the first stage of the game gave (`before`) and what it gives now. */
const CASES = [
  { name: 'asphalt', near: [20, -4.4], far: [22.5, -4.4], before: 4.2, grain: 9 },
  { name: 'pavement', near: [20, -1], far: [22.5, -1], before: 6, grain: 9 },
  { name: 'verge', near: [20, 3.2], far: [22.5, 3.9], before: 7.4, grain: 13 },
  { name: 'lawn', near: [12, 8], far: [15, 11], before: 8.3, grain: 11.5 },
  { name: 'leaves', near: [12, 1.6], far: [16.5, 3.2], before: 10.9, grain: 14 },
] as const;

test('the street shows its grain, its cracks and its blades of grass', async ({ page }) => {
  await openInHighQuality(page, '&start=rosalito');
  for (const { name, near, far, before, grain } of CASES) {
    await floor(page, [...near], [...far]);
    const picture = await read(page, [0.3, 0.42, 0.4, 0.3]);
    expect(picture.grain, `${name}, which was ${before}`).toBeGreaterThan(grain);
  }
});
