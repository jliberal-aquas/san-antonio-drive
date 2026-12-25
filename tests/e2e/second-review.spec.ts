import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { World } from '../../src/site/world';
import { hold, openGame } from '../support/drive';
import { look, openInHighQuality, painted, read } from '../support/picture';

const RED = [335, 18, 0.45] as const;
const mine = (page: Page) => page.evaluate(() => window.drive!.snapshot());

/** Look at my car from behind: metres back, height of the eye, and height of the aim. */
async function behind(page: Page, back: number, up: number, aim: number) {
  const car = await mine(page);
  const [c, s] = [Math.cos(car.heading), Math.sin(car.heading)];
  await look(
    page,
    [car.x - c * back, car.y + up, car.z - s * back],
    [car.x - c * 1.2, car.y + aim, car.z - s * 1.2],
  );
}

for (const late of [0, 1500, 5000]) {
  test(`the horizon stays level when the first frame comes ${late} ms late`, async ({ page }) => {
    // While a slow computer prepares the materials, the browser keeps the hour of the old frame.
    await page.addInitScript((delay) => {
      const ask = window.requestAnimationFrame.bind(window);
      let first = true;
      window.requestAnimationFrame = (draw) =>
        ask((now) => {
          const hour = first ? now - delay : now;
          first = false;
          draw(hour);
        });
    }, late);
    // The way a player opens it: the test clock would skip that frame.
    await page.goto('/?quality=low&start=overpass');
    await page.getByRole('button', { name: 'Manejar' }).click();
    await expect(page.locator('.menu')).toHaveCSS('opacity', '0');
    const sky = await read(page, [0.35, 0.02, 0.3, 0.12]);
    const road = await read(page, [0.3, 0.86, 0.4, 0.12]);
    expect(sky.mean[2]).toBeGreaterThan(road.mean[2] + 60);
  });
}

test('I start with the four wheels on the road, wherever I start', () => {
  const world = new World(JSON.parse(readFileSync('data/site-geometry.json', 'utf8')));
  for (const place of ['san-antonio', 'ops', 'ops-top', 'rosalito', 'roadblock-0']) {
    const { x, z, heading } = world.spawn(place);
    const [c, s] = [Math.cos(heading), Math.sin(heading)];
    for (const along of [1.5, -1.5]) {
      for (const across of [0.85, -0.85]) {
        const hits = world.network.hits(x + c * along - s * across, z + s * along + c * across);
        const margin = Math.min(...hits.map((hit) => hit.margin));
        expect(margin, `${place}, wheel at ${along} and ${across}`).toBeLessThan(0);
      }
    }
  }
});

test('no line of paint crosses the rear window, and my car is really there', async ({ page }) => {
  await openInHighQuality(page, '&start=ops-top');
  await behind(page, 4.2, 2.1, 1.2);
  const middle = [0.493, 0.45, 0.014, 0.08] as const;
  const boot = [0.42, 0.73, 0.16, 0.05] as const;
  expect(await painted(page, middle, RED)).toBeLessThan(0.03);
  expect(await painted(page, boot, RED)).toBeGreaterThan(0.6);
  await page.evaluate(() => window.drive!.show('my-car', false));
  await page.waitForTimeout(1200);
  expect(await painted(page, boot, RED)).toBeLessThan(0.05);
});

test('the brake lights stay off while I reverse', async ({ page }) => {
  await openInHighQuality(page, '&start=ops-top');
  const tail = [0.36, 0.38, 0.28, 0.18] as const;
  await page.keyboard.down('ArrowDown');
  await page.evaluate(() => window.drive!.advance(1.2));
  expect((await mine(page)).speed).toBeLessThan(-0.5);
  await behind(page, 4.5, 1, 0.65);
  // The reflections of the new place take a moment to settle.
  await page.waitForTimeout(2000);
  const reversing = await read(page, tail);
  // The same place, without the key: only the lights could change.
  await page.keyboard.up('ArrowDown');
  await page.evaluate(() => window.drive!.advance(0.025));
  await page.waitForTimeout(2600);
  const loose = await read(page, tail);
  expect(Math.abs(reversing.mean[0] - loose.mean[0])).toBeLessThan(5);
});

test('the sound rests while the tab is hidden', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor() {
        super();
        Object.assign(window, { ears: this });
      }
    };
  });
  await openGame(page);
  const state = () => page.evaluate(() => (window as unknown as { ears: AudioContext }).ears.state);
  const hide = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await expect.poll(state).toBe('running');
  await hide(true);
  await expect.poll(state).toBe('suspended');
  await hide(false);
  await expect.poll(state).toBe('running');
});

test('the horn is really heard, not only computed', async ({ page }) => {
  await openGame(page);
  const loudest = async () => {
    let most = 0;
    for (let i = 0; i < 12; i++) {
      most = Math.max(most, await page.evaluate(() => window.drive!.sound().master));
      await page.waitForTimeout(60);
    }
    return most;
  };
  await expect.poll(loudest).toBeGreaterThan(0.004);
  const before = await loudest();
  await page.keyboard.down('KeyH');
  await page.waitForTimeout(400);
  const during = await loudest();
  await page.keyboard.up('KeyH');
  expect(during).toBeGreaterThan(before * 1.5);
});

test('the avenue can really be driven at more than 63 km/h', async ({ page }) => {
  await openGame(page, '&start=overpass');
  await hold(page, ['ArrowUp'], 7);
  expect((await mine(page)).speed).toBeGreaterThan(17.5);
});

test('the street comes back when the graphics card forgets it', async ({ page }) => {
  await openGame(page);
  const loaded = page.waitForEvent('load');
  await page.evaluate(() => {
    const card = document.querySelector('canvas')!.getContext('webgl2')!;
    const tool = card.getExtension('WEBGL_lose_context')!;
    tool.loseContext();
    setTimeout(() => tool.restoreContext(), 300);
  });
  await loaded;
  await expect(page.getByRole('button', { name: 'Manejar' })).toBeVisible();
});
