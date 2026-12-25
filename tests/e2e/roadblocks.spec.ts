import { expect, test } from '@playwright/test';
import { hold, openGame } from '../support/drive';

test('every street that is not built yet has a visible roadblock', async ({ page }) => {
  await openGame(page);
  const blocks = await page.evaluate(() => window.drive!.objects('roadblock'));
  expect(blocks.length).toBeGreaterThanOrEqual(25);
  for (const block of blocks) expect(block.height).toBeGreaterThan(0.8);
});

test('driving at full throttle never gets past a roadblock', async ({ page }) => {
  await openGame(page);
  const blocks = await page.evaluate(() => window.drive!.objects('roadblock'));
  for (const [index, block] of blocks.entries()) {
    await page.evaluate((place) => window.drive!.restart(place), `roadblock-${index}`);
    const before = await page.evaluate(() => window.drive!.snapshot());
    const ahead = (car: { x: number; z: number }) =>
      (block.x - car.x) * Math.cos(before.heading) + (block.z - car.z) * Math.sin(before.heading);
    expect(ahead(before), block.name).toBeGreaterThan(2);
    const after = await hold(page, ['ArrowUp'], 4);
    expect(ahead(after), block.name).toBeGreaterThan(1);
    expect(Math.hypot(after.x - before.x, after.z - before.z), block.name).toBeLessThan(14);
  }
});
