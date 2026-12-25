import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';

/** Name, place on the map (metres) and lowest and highest believable top. */
const LANDMARKS: [string, number, number, number, number][] = [
  ['Redoma de San Antonio', -732, -11, 4, 9],
  ['Elevado San Antonio', -90, 15, 5, 8],
  ['Centro Comercial Los Altos', -181, -10, 8, 16],
  ['Tótem de Los Altos', -285, 5, 14, 22],
  ['Centro Comercial OPS', 464, -150, 8, 18],
  ['Oficentro El Picacho', 237, -83, 27, 40],
  ['Centro Comercial San Antonio Plaza', 687, 42, 12, 20],
  ['Centro Comercial Don Blas', -430, 0, 4, 12],
  ['Estación de servicio', -650, 5, 4, 8],
  ['Teatro Municipal', 34, -29, 7, 12],
  ['Residencias Bosque Tamanaco', 238, 8, 30, 45],
  ['Redoma de Rosalito', 715, 3, 3, 7],
];

test('every landmark of the avenue is in its place', async ({ page }) => {
  await openGame(page);
  const built = await page.evaluate(() => window.drive!.objects('landmark'));
  for (const [name, x, z, low, high] of LANDMARKS) {
    const landmark = built.find((item) => item.name === name);
    expect(landmark, name).toBeDefined();
    expect(Math.hypot(landmark!.x - x, landmark!.z - z), name).toBeLessThan(60);
    expect(landmark!.height, name).toBeGreaterThan(low);
    expect(landmark!.height, name).toBeLessThan(high);
  }
});

test('landmarks leave the avenue free in every lane', async ({ page }) => {
  await openGame(page);
  const parts = await page.evaluate(() => window.drive!.objects('landmark-part'));
  expect(parts.length).toBeGreaterThan(15);
  const lanes = await page.evaluate(() =>
    ['eastbound', 'westbound', 'eastbound-deck', 'westbound-deck'].flatMap((name) =>
      window.drive!.route(name),
    ),
  );
  for (const part of parts) {
    const gap = Math.min(...lanes.map((point) => Math.hypot(point.x - part.x, point.z - part.z)));
    expect(gap, part.name).toBeGreaterThan(3);
  }
});
