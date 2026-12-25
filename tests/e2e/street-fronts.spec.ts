import { expect, test, type Page } from '@playwright/test';
import { hold, snapshot } from '../support/drive';
import { look, openInHighQuality, read } from '../support/picture';

const level = async (page: Page) => {
  const [r, g, b] = (await read(page, [0.36, 0.42, 0.28, 0.24])).mean;
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};

test('I drive past the shops, see inside them, and at night they are lit', async ({ page }) => {
  await openInHighQuality(page, '&start=san-antonio');
  await hold(page, ['ArrowUp'], 5);
  const car = await snapshot(page);
  // The nearest shop that I pass.
  const { away, eye, aim } = await page.evaluate(({ x, z }) => {
    const gap = (item: { x: number; z: number }) => Math.hypot(item.x - x, item.z - z);
    const near = window.drive!.objects('shop').sort((a, b) => gap(a) - gap(b))[0];
    if (!near) throw new Error('There is no shop');
    const [c, s] = [Math.cos(near.heading!), Math.sin(near.heading!)];
    const eye = [near.x + c * 4.5, near.y + 1.4, near.z + s * 4.5];
    return { away: gap(near), eye, aim: [near.x, near.y + 1.3, near.z] };
  }, car);
  expect(away).toBeLessThan(120);
  await look(page, eye, aim);
  // A shop has many things of many colours; a dark glass has none.
  expect((await read(page, [0.3, 0.35, 0.4, 0.35])).shades).toBeGreaterThan(150);
  const day = await level(page);

  await page.keyboard.press('KeyN');
  await page.keyboard.press('KeyN');
  await page.waitForTimeout(2500);
  // With the sun gone, only its own tubes can make it brighter than by day.
  expect(await level(page)).toBeGreaterThan(day * 1.2);
});
