import { expect, test } from '@playwright/test';
import { follow, hud, openGame, snapshot } from '../support/drive';

test('the car climbs from the avenue to the seven OPS towers and comes back', async ({ page }) => {
  await openGame(page, '&start=ops');
  await expect(hud(page, 'street')).toHaveText('Av. Perimetral Francisco Salias');
  const start = await snapshot(page);

  const climb = await follow(page, 'ops-up', { speed: 7 });
  expect(climb.arrived).toBe(true);
  expect(climb.maxOffset).toBeLessThan(3);
  await expect(hud(page, 'street')).toHaveText('Subida a las torres OPS');
  // Copernicus puts the highest stretch about 30 m above the avenue.
  const top = Math.max(...climb.trace.map((point) => point.y));
  expect(top - start.y).toBeGreaterThan(20);
  expect(top - start.y).toBeLessThan(45);

  const towers = await page.evaluate(() => window.drive!.objects('ops-tower-site'));
  expect(towers.map((tower) => tower.name).sort()).toEqual(
    [1, 2, 3, 4, 5, 6, 7].map((number) => `Torre ${number}`),
  );
  // Torre 1 is the farthest: OSM puts its centre 60.0 m from the private road.
  for (const tower of towers) {
    const nearest = Math.min(
      ...climb.trace.map((point) => Math.hypot(point.x - tower.x, point.z - tower.z)),
    );
    // The satellite view puts the base of one of them 66 m from the road.
    expect(nearest, tower.name).toBeLessThan(68);
  }

  await page.evaluate(() => window.drive!.restart('ops-top'));
  const descent = await follow(page, 'ops-down', { speed: 7 });
  expect(descent.arrived).toBe(true);
  await expect(hud(page, 'street')).toHaveText('Av. Perimetral Francisco Salias');
});

test('the climb is a road a normal car can take', async ({ page }) => {
  await openGame(page, '&start=ops');
  const climb = await follow(page, 'ops-up', { speed: 7 });
  const steepest = climb.trace.slice(1).reduce((worst, point, i) => {
    const before = climb.trace[i];
    const run = Math.hypot(point.x - before.x, point.z - before.z);
    return run > 2 ? Math.max(worst, Math.abs(point.y - before.y) / run) : worst;
  }, 0);
  expect(steepest).toBeGreaterThan(0.06);
  expect(steepest).toBeLessThan(0.2);
});
