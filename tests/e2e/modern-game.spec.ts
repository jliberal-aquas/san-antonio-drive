import { expect, test, type Page } from '@playwright/test';
import { hold, hudNumber, snapshot } from '../support/drive';
import { look, openInHighQuality, read, type Region } from '../support/picture';

const MIDDLE: Region = [0.25, 0.25, 0.5, 0.5];
const level = async (page: Page, region: Region) => {
  const [r, g, b] = (await read(page, region)).mean;
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};
const show = (page: Page, layer: string, visible: boolean) =>
  page.evaluate(([name, on]) => window.drive!.show(name as string, on as boolean), [
    layer,
    visible,
  ] as const);

test('I accelerate, brake, drift, leave marks, and see the street by day and by night', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openInHighQuality(page, '&start=overpass');
  // It pulls like a sports car.
  await hold(page, ['ArrowUp'], 2.6);
  expect(await hudNumber(page, 'speed')).toBeGreaterThan(75);
  // And it stops like one.
  await hold(page, ['ArrowDown'], 1.6);
  expect(await hudNumber(page, 'speed')).toBeLessThan(35);

  // The handbrake throws the tail out, and the car recovers.
  await page.evaluate(() => window.drive!.restart('overpass'));
  await hold(page, ['ArrowUp'], 2);
  const from = await snapshot(page);
  await hold(page, ['ArrowUp', 'ArrowLeft', 'Space'], 0.8);
  const to = await snapshot(page);
  expect(await page.evaluate(() => Math.abs(window.drive!.motion().drift))).toBeGreaterThan(0.2);
  await hold(page, ['Space'], 6);

  // The marks stay on the road.
  const [x, z] = [from.x + (to.x - from.x) * 0.9, from.z + (to.z - from.z) * 0.9];
  await look(page, [x, to.y + 7, z], [x + 0.1, to.y, z]);
  const marked = await level(page, MIDDLE);
  const day = await read(page, MIDDLE);
  await show(page, 'tyre-marks', false);
  await page.waitForTimeout(900);
  expect(await level(page, MIDDLE)).toBeGreaterThan(marked * 1.01);
  await show(page, 'tyre-marks', true);
  expect(day.grain, 'the asphalt shows its stones').toBeGreaterThan(4);

  // Night falls, and the road can still be seen.
  await page.keyboard.press('KeyN');
  await page.keyboard.press('KeyN');
  await page.waitForTimeout(2500);
  const night = await level(page, MIDDLE);
  expect(night).toBeLessThan(marked * 0.8);
  expect(night).toBeGreaterThan(8);
});
