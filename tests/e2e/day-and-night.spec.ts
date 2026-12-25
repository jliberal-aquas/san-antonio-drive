import { expect, test, type Page } from '@playwright/test';
import { hold } from '../support/drive';
import { look, openInHighQuality, read, type Region } from '../support/picture';

const SKY: Region = [0.3, 0.02, 0.4, 0.15];
const level = async (page: Page, region: Region) => {
  const [r, g, b] = (await read(page, region)).mean;
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};
/** Press the key a player presses, and wait until the new sky is drawn. */
async function nextHour(page: Page) {
  await page.keyboard.press('KeyN');
  await page.waitForTimeout(2500);
}

test('N brings the sunset, then the night, and then the day again', async ({ page }) => {
  await openInHighQuality(page, '&start=rosalito');
  const day = await level(page, SKY);
  const [dayRed, , dayBlue] = (await read(page, SKY)).mean;
  await nextHour(page);
  const [red, , blue] = (await read(page, SKY)).mean;
  expect(red / blue).toBeGreaterThan((dayRed / dayBlue) * 1.1);
  await nextHour(page);
  expect(await level(page, SKY)).toBeLessThan(day * 0.35);
  await nextHour(page);
  expect(Math.abs((await level(page, SKY)) - day)).toBeLessThan(day * 0.1);
});

test('at night my headlights light the road in front of me', async ({ page }) => {
  await openInHighQuality(page, '&start=marianitas&hora=noche');
  const car = await page.evaluate(() => window.drive!.snapshot());
  const [ux, uz] = [Math.cos(car.heading), Math.sin(car.heading)];
  const from = async (way: number) => {
    // From above, the road ten metres ahead of the car or behind it.
    const [x, z] = [car.x + ux * 10 * way, car.z + uz * 10 * way];
    await look(page, [x, car.y + 9, z], [x + ux * 0.1, car.y, z + uz * 0.1]);
    return level(page, [0.42, 0.42, 0.16, 0.16]);
  };
  const ahead = await from(1);
  expect(ahead).toBeGreaterThan((await from(-1)) * 1.6);
});

test('at night the street lamps light the avenue below them', async ({ page }) => {
  await openInHighQuality(page, '&start=san-antonio&hora=noche');
  const lamps = await page.evaluate(() => window.drive!.objects('double-lamp'));
  const car = await page.evaluate(() => window.drive!.snapshot());
  const lamp = lamps.find(({ x, z }) => Math.hypot(x - car.x, z - car.z) > 150)!;
  await look(page, [lamp.x + 14, lamp.y + 7, lamp.z + 14], [lamp.x, lamp.y, lamp.z]);
  const lit = await level(page, [0.3, 0.5, 0.4, 0.4]);
  expect(lit).toBeGreaterThan(45);
  await nextHour(page);
  // The place is brighter than by day, with the sun gone: only the lamps can do that.
  expect(lit).toBeGreaterThan((await level(page, [0.3, 0.5, 0.4, 0.4])) * 1.2);
});

test('at night some windows of the towers are lit', async ({ page }) => {
  await openInHighQuality(page, '&start=rosalito&hora=noche');
  const tower: Region = [0.79, 0.05, 0.2, 0.3];
  const night = await read(page, tower);
  // Bright windows on dark walls: much contrast for so little light.
  expect(night.contrast).toBeGreaterThan(18);
  expect(night.mean[0]).toBeLessThan(80);
});

test('the simple picture also has a night, and the car drives in it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto('/?test=1&quality=low&start=pueblo&hora=noche');
  await page.getByRole('button', { name: 'Manejar' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'driving');
  await page.waitForTimeout(1500);
  expect(await level(page, SKY)).toBeLessThan(60);
  expect((await hold(page, ['ArrowUp'], 2)).speed).toBeGreaterThan(8);
  expect(errors).toEqual([]);
});
