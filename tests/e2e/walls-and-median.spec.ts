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
    // The sunny yellow wall at the right of the last shop of the west wing of Don Blas.
    const [x, z] = [-434.8, 7.6];
    const { y } = window
      .drive!.objects('closed-shop')
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    return [x, y + 1.4, z, x + 4.2, y + 2, z - 2.2];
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
