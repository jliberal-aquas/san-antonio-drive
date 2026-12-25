import { expect, test, type Page } from '@playwright/test';
import { hold, openGame, snapshot } from '../support/drive';
import { look, openInHighQuality, painted, read, type Region } from '../support/picture';

const ROAD: Region = [0.25, 0.25, 0.5, 0.5];

/** Accelerate, throw the tail out and stop, with the keys of a player. */
async function drift(page: Page) {
  await hold(page, ['ArrowUp'], 2);
  const before = await snapshot(page);
  await hold(page, ['ArrowUp', 'ArrowLeft', 'Space'], 0.8);
  return { before, after: await snapshot(page) };
}

/** How much a layer changes what is seen: its share of the brightness and of the detail. */
async function weight(page: Page, layer: string, region: Region) {
  const seen = async (visible: boolean) => {
    await page.evaluate(([name, on]) => window.drive!.show(name as string, on as boolean), [
      layer,
      visible,
    ] as const);
    await page.waitForTimeout(900);
    const { mean } = await read(page, region);
    return mean[0] + mean[1] + mean[2];
  };
  const [shown, hidden] = [await seen(true), await seen(false)];
  await page.evaluate((name) => window.drive!.show(name, true), layer);
  return Math.abs(shown - hidden) / hidden;
}

test('a drift leaves black marks on the road, and they stay', async ({ page }) => {
  await openInHighQuality(page, '&start=overpass');
  const { before, after } = await drift(page);
  // Long enough for the smoke to go.
  await hold(page, ['Space'], 5);
  const [x, z] = [before.x + (after.x - before.x) * 0.9, before.z + (after.z - before.z) * 0.9];
  await look(page, [x, after.y + 7, z], [x + 0.1, after.y, z]);
  expect(await weight(page, 'tyre-marks', ROAD)).toBeGreaterThan(0.01);
});

test('the tyres smoke while they slide, and the smoke goes away', async ({ page }) => {
  await openInHighQuality(page, '&start=overpass');
  const { after } = await drift(page);
  await look(page, [after.x - 5, after.y + 2.5, after.z - 5], [after.x, after.y + 0.6, after.z]);
  expect(await weight(page, 'tyre-smoke', ROAD)).toBeGreaterThan(0.01);
  await hold(page, ['Space'], 6);
  expect(await weight(page, 'tyre-smoke', ROAD)).toBeLessThan(0.005);
});

test('a calm drive leaves neither marks nor smoke', async ({ page }) => {
  await openGame(page, '&start=overpass');
  await hold(page, ['ArrowUp'], 1);
  const { x, y, z } = await snapshot(page);
  await hold(page, [], 1);
  await look(page, [x, y + 7, z], [x + 0.1, y, z]);
  for (const layer of ['tyre-marks', 'tyre-smoke'])
    expect(await weight(page, layer, ROAD)).toBeLessThan(0.002);
});

test('speed opens the view: my car looks smaller and the street wider', async ({ page }) => {
  await openInHighQuality(page, '&start=overpass');
  await page.waitForTimeout(1500);
  const paint = () => painted(page, [0.3, 0.4, 0.4, 0.5], [335, 20, 0.45]);
  const resting = await paint();
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => window.drive!.advance(4));
  await page.waitForTimeout(1200);
  const fast = await paint();
  await page.keyboard.up('ArrowUp');
  expect(resting).toBeGreaterThan(0.1);
  expect(fast).toBeLessThan(resting * 0.8);
});
