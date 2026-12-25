import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality, painted, read, type Region } from '../support/picture';

const GLASS: Region = [0.36, 0.42, 0.28, 0.24];

/** Stand on the street before one of the shops, `away` metres from its glass and `side` to the right. */
async function visit(page: Page, kind: string, name: string | null, away: number, side = 0) {
  const view = await page.evaluate(
    ({ kind, name, away, side }) => {
      const shop = window.drive!.objects(kind).find((item) => name === null || item.name === name);
      if (!shop) throw new Error(`No ${kind} ${name}`);
      const [c, s] = [Math.cos(shop.heading!), Math.sin(shop.heading!)];
      const { x, y, z } = shop;
      return [x + c * away - s * side, y + 1.4, z + s * away + c * side, x, y + 1.3, z];
    },
    { kind, name, away, side },
  );
  await look(page, view.slice(0, 3), view.slice(3));
}

test('behind the glass each shop keeps what its sign says', async ({ page }) => {
  await openInHighQuality(page);
  const trades = await page.evaluate(() => window.drive!.objects('shop').map(({ name }) => name));
  expect(new Set(trades).size).toBe(16);
  // Hues in degrees: plants are green, bread is brown and tyres have no colour.
  for (const [trade, hue, least, most] of [
    ['VIVERO', [60, 150, 0.3], 0.08, 1],
    ['PANADERÍA', [10, 50, 0.2], 0.2, 1],
    ['CAUCHERA', [10, 150, 0.2], 0, 0.06],
  ] as const) {
    await visit(page, 'shop', trade, 4.5);
    const share = await painted(page, GLASS, hue);
    expect(share, trade).toBeGreaterThanOrEqual(least);
    expect(share, trade).toBeLessThan(most);
  }
});

test('at night an open shop is lit, and one with its shutter down is not', async ({ page }) => {
  await openInHighQuality(page, '&hora=noche');
  const level = async (kind: string, name: string | null) => {
    await visit(page, kind, name, 4.5);
    const [r, g, b] = (await read(page, GLASS)).mean;
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  };
  const open = await level('shop', 'FARMACIA');
  expect(open).toBeGreaterThan(90);
  expect(await level('closed-shop', null)).toBeLessThan(open * 0.35);
});

test('from the avenue I read the whole sign of the laundry of OPS', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await openInHighQuality(page, '&start=ops');
  // From where the avenue begins to see it, but nine metres away from it.
  const [eye, aim] = await page.evaluate(() => {
    const { x, y, z, heading } = window.drive!.snapshot();
    const from = [x - Math.cos(heading) * 6, y + 2.4, z - Math.sin(heading) * 6];
    const gap = (item: { x: number; z: number }) => Math.hypot(item.x - from[0], item.z - from[2]);
    const sign = window
      .drive!.objects('shop-sign')
      .filter(({ name }) => name === 'LAVANDERÍA')
      .sort((a, b) => gap(a) - gap(b))[0];
    const to = [sign.x, sign.y, sign.z];
    return [to.map((value, i) => value + ((from[i] - value) * 9) / gap(sign)), to];
  });
  await look(page, eye, aim);
  const blue = [190, 225, 0.4] as const;
  // The board has an empty margin at both ends. Inside are the first letter and the last one.
  for (const margin of [
    [0.4075, 0.475, 0.0035, 0.045],
    [0.5808, 0.475, 0.0025, 0.045],
  ] as const) {
    expect((await read(page, margin)).mean[0]).toBeGreaterThan(130);
    expect(await painted(page, margin, blue)).toBeLessThan(0.2);
  }
  expect(await painted(page, [0.4155, 0.48, 0.004, 0.035], blue)).toBeGreaterThan(0.6);
  expect(await painted(page, [0.567, 0.485, 0.011, 0.03], blue)).toBeGreaterThan(0.25);
});
