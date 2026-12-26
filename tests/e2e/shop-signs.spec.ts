import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';
import { look, openInHighQuality, read } from '../support/picture';
import raw from '../../data/shops.json' with { type: 'json' };

/** Read on Google Maps, with their marks: docs/research/shops.md. */
const known = raw as { trade: string; x: number; z: number }[];

test('every open shop is one that Google Maps shows there, under a sign with its trade', async ({
  page,
}) => {
  await openGame(page);
  const { shops, signs } = await page.evaluate(() => {
    const { objects } = window.drive!;
    return { shops: objects('shop'), signs: objects('shop-sign') };
  });
  // Each one is taken once, by the mark of the map nearest to it.
  const left = [...known];
  const strangers = shops.filter(({ name, x, z }) => {
    const gap = (item: { x: number; z: number }) => Math.hypot(item.x - x, item.z - z);
    const [near] = left
      .filter((item) => item.trade === name && gap(item) < 75)
      .sort((a, b) => gap(a) - gap(b));
    if (near) left.splice(left.indexOf(near), 1);
    return !near;
  });
  expect(strangers.map(({ name, x, z }) => ({ name, x, z }))).toEqual([]);
  expect(shops.length).toBeGreaterThan(known.length * 0.85);

  expect(signs).toHaveLength(shops.length);
  // A board under a low eave would be a thin line.
  expect(Math.min(...signs.map(({ height }) => height))).toBeGreaterThan(0.55);
  const alone = signs.filter(
    (sign) =>
      !shops.some(
        (shop) =>
          shop.name === sign.name &&
          Math.hypot(shop.x - sign.x, shop.z - sign.z) < 4 &&
          Math.abs(shop.y - sign.y) < 4,
      ),
  );
  expect(alone.map(({ name, x, z }) => ({ name, x, z }))).toEqual([]);
});

test('at night every open shop along the avenue is lit', async ({ page }) => {
  await openInHighQuality(page, '&hora=noche');
  // The thirty open shops nearest to the avenue, seen from the street before each one.
  const views = await page.evaluate(() => {
    const { ground, objects, route } = window.drive!;
    const avenue = [...route('eastbound'), ...route('westbound')];
    return objects('shop')
      .map(({ name, x, y, z, heading }) => {
        const [c, s] = [Math.cos(heading!), Math.sin(heading!)];
        const [ex, ez] = [x + c * 4.5, z + s * 4.5];
        const gap = Math.min(...avenue.map((point) => Math.hypot(point.x - x, point.z - z)));
        const up = Math.max(y, ground(ex, ez)) + 1.5;
        return { name, gap, eye: [ex, up, ez], aim: [x, y + 1.3, z] };
      })
      .sort((a, b) => a.gap - b.gap)
      .slice(0, 30);
  });
  const dark: string[] = [];
  for (const { name, eye, aim } of views) {
    await look(page, eye, aim);
    const [r, g, b] = (await read(page, [0.36, 0.42, 0.28, 0.24])).mean;
    const level = r * 0.2126 + g * 0.7152 + b * 0.0722;
    if (level < 30) dark.push(`${name} at ${aim[0].toFixed(0)}, ${aim[2].toFixed(0)}: ${level}`);
  }
  expect(dark).toEqual([]);
});

test('neither the ground nor a wall of the street covers the windows of a shop', async ({
  page,
}) => {
  await openGame(page);
  const { shops, covered } = await page.evaluate(() => {
    const { ground, objects } = window.drive!;
    const walls = objects('street-wall');
    const shops = [...objects('shop'), ...objects('closed-shop')];
    const covered = shops.filter(({ x, y, z, heading }) => {
      const [c, s] = [Math.cos(heading!), Math.sin(heading!)];
      // Seen from seven metres, the ground on the way hides no more than the foot of the glass.
      const rise = (out: number) => ground(x + c * out, z + s * out) - y;
      const eye = Math.max(0, rise(7)) + 1.5;
      const buried = [1.5, 2.5, 3.5, 4.5, 5.5].some(
        (out) => rise(out) > 0.5 + ((eye - 0.5) * out) / 7,
      );
      const walled = walls.some((wall) => {
        const [dx, dz] = [wall.x - x, wall.z - z];
        const out = dx * c + dz * s;
        const beside = Math.abs(dz * c - dx * s);
        return wall.y + wall.height > y + 1.1 && out > 0 && out < 11 && beside < 3;
      });
      return buried || walled;
    });
    return { shops: shops.length, covered: covered.map(({ name, x, z }) => ({ name, x, z })) };
  });
  expect(shops).toBeGreaterThan(200);
  expect(covered).toEqual([]);
});

test('no column covers the signs of Centro Comercial Los Altos', async ({ page }) => {
  await openInHighQuality(page, '&hora=noche');
  // Boards shine at night, and both ends are of their own colour: a column before one of them would make them differ.
  const signs = await page.evaluate(() => {
    const { objects } = window.drive!;
    const mall = objects('landmark').find(({ name }) => name === 'Centro Comercial Los Altos')!;
    const gap = (item: { x: number; z: number }) => Math.hypot(item.x - mall.x, item.z - mall.z);
    return (
      objects('shop-sign')
        // The board of the shoe shop is as dark as a column.
        .filter(
          (sign) =>
            sign.name !== 'ZAPATERÍA' && gap(sign) < 90 && Math.abs(sign.y - mall.y - 3.1) < 0.2,
        )
        .sort((a, b) => gap(a) - gap(b))
        .slice(0, 8)
        .map(({ name, x, y, z, heading, width }) => {
          const [c, s] = [Math.cos(heading!), Math.sin(heading!)];
          const ends = [-1, 1].map((side) => {
            const along = side * (width! / 2 - 0.05);
            const [px, pz] = [x - s * along, z + c * along];
            return [px + c * 2.5, y, pz + s * 2.5, px, y, pz];
          });
          return { name, ends };
        })
    );
  });
  expect(signs).toHaveLength(8);
  for (const { name, ends } of signs) {
    const colours: number[][] = [];
    for (const end of ends) {
      await look(page, end.slice(0, 3), end.slice(3));
      colours.push((await read(page, [0.495, 0.47, 0.01, 0.06])).mean);
    }
    // The shade of a corner takes a quarter of the light. A column takes almost all of it.
    const [low, high] = colours.map((mean) => Math.max(...mean)).sort((a, b) => a - b);
    expect(low / high, name).toBeGreaterThan(0.55);
  }
});
