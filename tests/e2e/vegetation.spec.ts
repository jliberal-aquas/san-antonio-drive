import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality, painted, read, type Region } from '../support/picture';

const MIDDLE: Region = [0.35, 0.35, 0.3, 0.3];
type Thing = { x: number; y: number; z: number };

/** The plant of a kind that is nearest to my car. */
async function nearest(page: Page, kind: 'tree' | 'shrub', name?: string) {
  return page.evaluate(
    ([kind, name]) => {
      const car = window.drive!.snapshot();
      const far = ({ x, z }: Thing) => Math.hypot(x - car.x, z - car.z);
      return window
        .drive!.objects(kind as string)
        .filter((plant) => !name || plant.name === name)
        .sort((a, b) => far(a) - far(b))[0];
    },
    [kind, name] as const,
  );
}

test('a tree spreads its branches, with leaves in the sun and in the shade', async ({ page }) => {
  await openInHighQuality(page, '&start=rosalito');
  const tree = await nearest(page, 'tree', 'broadleaf');
  const middle = tree.y + tree.height * 0.7;
  await look(page, [tree.x + 5, middle, tree.z + 5], [tree.x, middle, tree.z]);
  const { grain, shades, contrast } = await read(page, MIDDLE);
  const green = await painted(page, MIDDLE, [50, 160, 0.12]);
  expect(green, 'no sky through the middle of the crown').toBeGreaterThan(0.8);
  expect(grain).toBeGreaterThan(5);
  expect(shades).toBeGreaterThan(450);
  expect(contrast).toBeGreaterThan(25);
  // The branches reach far to both sides: the first trees were a ball on a stick.
  const side = await painted(page, [0.25, 0.5, 0.05, 0.08], [50, 160, 0.25]);
  expect(side).toBeGreaterThan(0.8);
});

test('a bush by the road has leaves, not a painted ball', async ({ page }) => {
  await openInHighQuality(page, '&start=rosalito');
  const bush = await nearest(page, 'shrub');
  await look(page, [bush.x - 1.8, bush.y + 1.3, bush.z - 1.8], [bush.x, bush.y + 0.5, bush.z]);
  const { grain, shades } = await read(page, MIDDLE);
  expect(grain).toBeGreaterThan(9);
  expect(shades).toBeGreaterThan(1000);
});
