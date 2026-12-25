import { expect, test } from '@playwright/test';
import { look, openInHighQuality, painted, read } from '../support/picture';

test('no grass comes through the concrete between the carriageways', async ({ page }) => {
  await openInHighQuality(page, '&start=san-antonio');
  const [y, far] = await page.evaluate(() => [
    window.drive!.ground(-690, 3),
    window.drive!.ground(-660, 8),
  ]);
  // Standing where the avenue leaves the roundabout, with the concrete at my feet.
  await look(page, [-690, y + 3, 3], [-660, far, 8]);
  expect(await painted(page, [0.42, 0.74, 0.3, 0.18], [50, 150, 0.15])).toBeLessThan(0.0005);
});

test('from the pavement a wall shows its plaster and its years', async ({ page }) => {
  await openInHighQuality(page);
  const view = await page.evaluate(() => {
    const shop = window.drive!.objects('shop').find(({ name }) => name === 'VIVERO')!;
    const [c, s] = [Math.cos(shop.heading!), Math.sin(shop.heading!)];
    const { x, y, z } = shop;
    // The yellow wall that stands at the right of the plant shop.
    return [x + c * 5, y + 1.4, z + s * 5, x + c * 2.5 + s * 4, y + 2, z + s * 2.5 - c * 4];
  });
  await look(page, view.slice(0, 3), view.slice(3));
  const { grain } = await read(page, [0.48, 0.3, 0.27, 0.4]);
  expect(grain).toBeGreaterThan(3.8);
});

test('the concrete of OPS shows the panels it was poured in', async ({ page }) => {
  await openInHighQuality(page, '&start=ops');
  await page.waitForTimeout(1200);
  // Beside the name of the mall, where there is nothing but wall.
  const { grain } = await read(page, [0.02, 0.29, 0.11, 0.09]);
  expect(grain).toBeGreaterThan(2);
});
