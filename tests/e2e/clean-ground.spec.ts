import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';
import { look, openInHighQuality, painted } from '../support/picture';

const GRASS = [60, 150, 0.25] as const;
/** Kerbs and the red tiles of the pavements. */
const TILES = [8, 52, 0.4] as const;

/** Look down on a place from `up` metres over it. */
async function above(page: Parameters<typeof look>[0], x: number, z: number, up: number) {
  const y = await page.evaluate(([x, z]) => window.drive!.ground(x, z), [x, z]);
  await look(page, [x, y + up, z + 1], [x, y, z]);
}

test('a car park has one floor, without pavements that end nowhere nor grass between', async ({
  page,
}) => {
  await openInHighQuality(page);
  for (const [name, x, z] of [
    ['Don Blas, before the pharmacy', -430, 29],
    ['Don Blas, to the west', -520, 16],
    ['Oficentro El Picacho', 240, -50],
  ] as const) {
    await above(page, x, z, 16);
    const middle = [0.35, 0.35, 0.3, 0.3] as const;
    expect(await painted(page, middle, GRASS), name).toBeLessThan(0.01);
    expect(await painted(page, middle, TILES), name).toBeLessThan(0.01);
  }
});

test('an island between streets is plain concrete', async ({ page }) => {
  await openInHighQuality(page);
  await above(page, -62, 31, 14);
  const middle = [0.42, 0.4, 0.16, 0.2] as const;
  expect(await painted(page, middle, GRASS)).toBeLessThan(0.02);
  expect(await painted(page, middle, TILES)).toBeLessThan(0.02);
});

test('nobody needs a ladder to go into a shop', async ({ page }) => {
  await openGame(page);
  const high = await page.evaluate(() => {
    const { ground, objects } = window.drive!;
    // OPS has two galleries of shops over its car park.
    const ops = objects('landmark').find(({ name }) => /OPS/.test(name))!;
    return [...objects('shop'), ...objects('closed-shop')]
      .filter(({ x, z }) => Math.hypot(x - ops.x, z - ops.z) > 90)
      .filter(({ x, y, z, heading }) => {
        const [c, s] = [Math.cos(heading!), Math.sin(heading!)];
        return y - ground(x + c * 1.9, z + s * 1.9) > 2.4;
      })
      .map(({ name, x, z }) => ({ name, x, z }));
  });
  expect(high).toEqual([]);
});

test('a shop opens on a floor and not on the grass', async ({ page }) => {
  await openInHighQuality(page);
  for (const trade of ['CAUCHERA', 'PANADERÍA', 'QUESOS', 'VIVERO']) {
    const view = await page.evaluate((trade) => {
      const shop = window.drive!.objects('shop').find(({ name }) => name === trade)!;
      const [c, s] = [Math.cos(shop.heading!), Math.sin(shop.heading!)];
      const { x, y, z } = shop;
      // From over the door, looking at the ground that a customer steps on.
      return [x + c * 4.5, y + 3, z + s * 4.5, x + c * 2, y - 0.5, z + s * 2];
    }, trade);
    await look(page, view.slice(0, 3), view.slice(3));
    expect(await painted(page, [0.42, 0.42, 0.16, 0.16], GRASS), trade).toBeLessThan(0.02);
  }
});

test('no grass shows at the foot of a shutter', async ({ page }) => {
  await openInHighQuality(page);
  // A corner of the town where the ground lies lower than the shops.
  const view = await page.evaluate(() => {
    const { x, y, z, heading } = window
      .drive!.objects('closed-shop')
      .sort((a, b) => Math.hypot(a.x - 1316, a.z - 155) - Math.hypot(b.x - 1316, b.z - 155))[0];
    const [c, s] = [Math.cos(heading!), Math.sin(heading!)];
    return [x + c * 4, y + 2, z + s * 4, x, y, z];
  });
  await look(page, view.slice(0, 3), view.slice(3));
  expect(await painted(page, [0.28, 0.44, 0.44, 0.14], GRASS)).toBeLessThan(0.005);
});
