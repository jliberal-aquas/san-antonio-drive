import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';
import { look, openInHighQuality, painted } from '../support/picture';
import { area, centre, seenRoofs } from '../support/site';

const YELLOW = [36, 58, 0.5] as const;

test('cutting the turn by the school does not tip the car', async ({ page }) => {
  await openGame(page);
  const [steps, places] = await page.evaluate(() => {
    const drive = window.drive!;
    const lines = ['town-up', 'picacho-up', 'picacho-down']
      .flatMap((name) => drive.route(name))
      .filter(({ x, z }) => Math.hypot(x - 543, z + 926) < 24);
    const paved = (x: number, z: number) =>
      lines.some((place) => Math.hypot(place.x - x, place.z - z) < 3.4);
    const found: number[] = [];
    for (let x = 520; x < 566; x += 0.5) {
      for (let z = -948; z < -904; z += 0.5) {
        if (!paved(x, z)) continue;
        // As far as one wheel is from the next one.
        for (const [dx, dz] of [
          [2, 0],
          [0, 2],
        ])
          if (paved(x + dx, z + dz))
            found.push(Math.abs(drive.ground(x + dx, z + dz) - drive.ground(x, z)));
      }
    }
    return [Math.max(...found), found.length];
  });
  expect(places).toBeGreaterThan(1000);
  expect(steps).toBeLessThan(0.55);
});

test('a kerb, and not a mound, parts Calle Bolívar from the lane beside it', async ({ page }) => {
  await openInHighQuality(page, '&start=pueblo');
  for (const [x, z] of [
    [985, 132.3],
    [997, 127.6],
  ]) {
    await look(page, [x, 1414, z + 0.1], [x, 1402, z]);
    expect(await painted(page, [0.3, 0.3, 0.4, 0.4], YELLOW)).toBeGreaterThan(0.08);
  }
});

test('a street takes from a large roof only what lies on it', async ({ page }) => {
  await openGame(page);
  const built = await page.evaluate(() => window.drive!.objects('unmapped-building'));
  const kept = [1216, 1630, 2357, 3538].map((id) => {
    const seen = seenRoofs.find((roof) => roof.id === id)!;
    const { x, z } = centre(seen.outline);
    const away = (item: { x: number; z: number }) => Math.hypot(item.x - x, item.z - z);
    const [same] = built.sort((a, b) => away(a) - away(b));
    return area(same.outline!) / area(seen.outline);
  });
  // The first loses a corner; the second has a street on each side.
  const least = [0.9, 0.65, 0.85, 0.84];
  expect(kept.map((share, i) => share > least[i])).toEqual([true, true, true, true]);
});
