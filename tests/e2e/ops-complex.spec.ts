import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';
import { centre, inside, mapped } from '../support/site';

test('the seven towers have 20 floors each and stand where the map puts them', async ({ page }) => {
  await openGame(page, '&start=ops');
  const towers = await page.evaluate(() => window.drive!.objects('ops-tower'));
  expect(towers).toHaveLength(7);
  for (const tower of towers) {
    const source = mapped.buildings.find((building) => building.name === tower.name)!;
    expect(tower.floors, tower.name).toBe(20);
    expect(tower.windows, tower.name).toBeGreaterThan(20 * 8);
    // 20 floors of about 2.8 m, the open parking podium and the machine room.
    expect(tower.height, tower.name).toBeGreaterThan(58);
    expect(tower.height, tower.name).toBeLessThan(72);
    const place = centre(source.outline);
    // The map draws two of them farther from their real base than the others.
    expect(Math.hypot(tower.x - place.x, tower.z - place.z), tower.name).toBeLessThan(20);
  }
});

test('no tower stands on the road that climbs to them', async ({ page }) => {
  await openGame(page, '&start=ops');
  const towers = await page.evaluate(() => window.drive!.objects('ops-tower'));
  const road = await page.evaluate(() => window.drive!.route('ops-up'));
  for (const tower of towers) {
    for (const { x, z } of road) {
      for (let turn = 0; turn < 8; turn++) {
        const [dx, dz] = [Math.cos(turn * 0.785) * 3, Math.sin(turn * 0.785) * 3];
        expect(inside(tower.outline!, x + dx, z + dz), tower.name).toBe(false);
      }
    }
  }
});

test('the OPS mall faces the avenue with two gallery floors', async ({ page }) => {
  await openGame(page, '&start=ops');
  const [mall] = await page.evaluate(() => window.drive!.objects('ops-mall'));
  expect(mall.name).toBe('Centro Comercial OPS');
  expect(mall.floors).toBe(2);
  expect(mall.windows).toBeGreaterThan(20);
  expect(mall.height).toBeGreaterThan(7);
  expect(mall.height).toBeLessThan(18);
});
