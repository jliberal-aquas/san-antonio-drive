import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality, read } from '../support/picture';

type Body = { x: number; y: number; z: number; heading: number };

/** Walk around a vehicle: metres ahead of it, to its right, and above the ground. */
async function around(page: Page, car: Body, ahead: number, right: number, up: number) {
  const [c, s] = [Math.cos(car.heading), Math.sin(car.heading)];
  const eye = [car.x + c * ahead - s * right, car.y + up, car.z + s * ahead + c * right];
  await look(page, eye, [car.x, car.y + 0.65, car.z]);
}

const mine = (page: Page) => page.evaluate(() => window.drive!.snapshot());
const some = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.traffic().find((other) => other.kind === name)!, kind);

test('my car has lacquer, glass, lamps and wheels with detail', async ({ page }) => {
  await openInHighQuality(page, '&start=ops-top');
  const car = await mine(page);
  // The first stage of the game had a grain of 3.0 in front and 2.6 behind.
  for (const [ahead, right, grain] of [
    [4.2, 2.4, 3.4],
    [-4.2, -2.4, 2.85],
  ]) {
    await around(page, car, ahead, right, 1.4);
    expect((await read(page, [0.32, 0.36, 0.36, 0.34])).grain).toBeGreaterThan(grain);
  }
});

test('the brake lights shine while I brake', async ({ page }) => {
  await openInHighQuality(page, '&start=ops-top');
  await around(page, await mine(page), -4.5, 0, 1);
  const lamps = [0.34, 0.28, 0.32, 0.18] as const;
  const resting = await read(page, lamps);
  await page.keyboard.down('Space');
  await page.evaluate(() => window.drive!.advance(0.1));
  await page.waitForTimeout(600);
  const braking = await read(page, lamps);
  await page.keyboard.up('Space');
  expect(braking.mean[0]).toBeGreaterThan(resting.mean[0] + 20);
});

/** Between what the first stage of the game gave and what the modern bodies give. */
const LEAST = {
  saloon: { grain: 3.3 },
  hatchback: { grain: 3.2 },
  suv: { grain: 3.9 },
  pickup: { grain: 3.5 },
  bus: { shades: 680 },
  motorbike: { shades: 820 },
};
test('every kind of vehicle in the street has detail too', async ({ page }) => {
  await openInHighQuality(page);
  for (const [kind, least] of Object.entries(LEAST)) {
    const far = kind === 'bus' ? 2.1 : 1;
    await around(page, await some(page, kind), 4 * far, 2.2 * far, 1.4 * far);
    const picture = await read(page, [0.34, 0.34, 0.32, 0.32]);
    for (const [name, value] of Object.entries(least)) {
      expect(picture[name as 'grain' | 'shades'], `${kind}, ${name}`).toBeGreaterThan(value);
    }
  }
});
