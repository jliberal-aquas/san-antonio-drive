import { expect, test, type Page } from '@playwright/test';
import { hold, openGame } from '../support/drive';

const levels = (page: Page) => page.evaluate(() => window.drive!.sound());

/** Real loudness at the speakers, measured for a moment. */
async function heard(page: Page) {
  let loudest = 0;
  for (let i = 0; i < 12; i++) {
    loudest = Math.max(loudest, (await levels(page)).master);
    await page.waitForTimeout(60);
  }
  return loudest;
}

test('the game is silent until I press the button, then the engine idles', async ({ page }) => {
  await page.goto('/?test=1&quality=low');
  await expect(page.getByRole('button', { name: 'Manejar' })).toBeEnabled({ timeout: 40_000 });
  expect(await heard(page)).toBe(0);
  await page.getByRole('button', { name: 'Manejar' }).click();
  await expect.poll(() => heard(page)).toBeGreaterThan(0.004);
  const idle = await levels(page);
  expect(idle.engine).toBeGreaterThan(0.05);
  expect(idle.ambience).toBeGreaterThan(0);
  expect(idle.wind).toBeLessThan(0.02);
});

test('M silences everything, and so does the pause', async ({ page }) => {
  await openGame(page);
  await expect.poll(() => heard(page)).toBeGreaterThan(0.004);
  await page.keyboard.press('KeyM');
  await expect.poll(() => heard(page)).toBeLessThan(0.0005);
  await page.keyboard.press('KeyM');
  await expect.poll(() => heard(page)).toBeGreaterThan(0.004);
  await page.keyboard.press('Escape');
  await expect.poll(() => heard(page)).toBeLessThan(0.0005);
});

test('engine, wind and road grow with the speed', async ({ page }) => {
  await openGame(page, '&start=overpass');
  const idle = await levels(page);
  await hold(page, ['ArrowUp'], 5);
  const fast = await levels(page);
  expect(fast.engine).toBeGreaterThan(idle.engine + 0.1);
  expect(fast.wind).toBeGreaterThan(idle.wind + 0.1);
  expect(fast.road).toBeGreaterThan(idle.road + 0.1);
});

test('tyres screech in a slide, a blow is heard and H sounds the horn', async ({ page }) => {
  await openGame(page, '&start=roadblock-3');
  await hold(page, ['ArrowUp'], 1);
  expect((await levels(page)).tyres).toBeLessThan(0.05);
  let blow = 0;
  for (let i = 0; i < 30; i++) {
    await hold(page, ['ArrowUp'], 0.1);
    blow = Math.max(blow, (await levels(page)).impact);
  }
  expect(blow).toBeGreaterThan(0.2);

  await page.evaluate(() => window.drive!.restart('overpass'));
  await hold(page, ['ArrowUp'], 3);
  await page.keyboard.down('Space');
  await page.evaluate(() => window.drive!.advance(0.4));
  expect((await levels(page)).tyres).toBeGreaterThan(0.15);
  await page.keyboard.up('Space');

  expect((await levels(page)).horn).toBe(0);
  await page.keyboard.down('KeyH');
  await page.evaluate(() => window.drive!.advance(0.1));
  expect((await levels(page)).horn).toBeGreaterThan(0.2);
  await page.keyboard.up('KeyH');
});

test('other vehicles are heard only when they are near', async ({ page }) => {
  await openGame(page);
  const readings: number[] = [];
  for (let i = 0; i < 60; i++) {
    await page.evaluate(() => window.drive!.advance(0.5));
    readings.push((await levels(page)).traffic);
  }
  expect(Math.max(...readings)).toBeGreaterThan(0.25);
  await page.evaluate(() => window.drive!.restart('ops-top'));
  await page.evaluate(() => window.drive!.advance(0.5));
  expect((await levels(page)).traffic).toBeLessThan(0.05);
});
