import { expect, test } from '@playwright/test';
import { follow, hud, openGame, snapshot } from '../support/drive';

test('I drive the sports car past OPS, into Los Castores and back to the avenue', async ({
  page,
}) => {
  const errors = await openGame(page);
  // The car of this stage, with the credit that its licence asks for.
  await expect(page.locator('.credits')).toContainText('Eric Chadwick');

  // OPS as in the photos: cars on the roof of the mall, and pylons on the hill.
  const count = (kind: string) => page.evaluate((name) => window.drive!.objects(name).length, kind);
  expect(await count('roof-car')).toBeGreaterThan(9);
  expect(await count('pylon')).toBeGreaterThan(2);

  // I drive from the towers to the avenue, past the mall.
  const [mall] = await page.evaluate(() => window.drive!.objects('ops-mall'));
  await page.evaluate(() => window.drive!.restart('ops-top'));
  const past = await follow(page, 'ops-down', { speed: 11 });
  expect(past.arrived).toBe(true);
  const gap = Math.min(...past.trace.map(({ x, z }) => Math.hypot(x - mall.x, z - mall.z)));
  expect(gap).toBeLessThan(70);

  await page.evaluate(() => window.drive!.restart('san-antonio'));
  const way = await follow(page, 'castores-in', { speed: 12 });
  expect(way.arrived).toBe(true);
  await expect(hud(page, 'street')).toHaveText('Avenida La Fraternidad');

  const back = await follow(page, 'castores-out', { speed: 12 });
  expect(back.arrived).toBe(true);
  await expect(hud(page, 'street')).toHaveText('Av. Perimetral Francisco Salias');
  // Los Castores lies south of the avenue: positive z.
  expect(Math.max(...way.trace.map(({ z }) => z))).toBeGreaterThan(220);
  expect((await snapshot(page)).z).toBeLessThan(60);
  expect(errors).toEqual([]);
});
