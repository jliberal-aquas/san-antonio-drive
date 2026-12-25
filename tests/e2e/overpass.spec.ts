import { expect, test, type Page } from '@playwright/test';
import { follow, hold, hud, openGame, snapshot } from '../support/drive';

const objects = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.objects(name), kind);

test('the overpass can be driven in both directions, about 6 m above the street', async ({
  page,
}) => {
  await openGame(page);
  const below = await follow(page, 'eastbound');
  expect(below.arrived).toBe(true);
  expect(below.trace.some((point) => point.onDeck)).toBe(false);

  for (const [start, route] of [
    ['san-antonio', 'eastbound-deck'],
    ['rosalito', 'westbound-deck'],
  ]) {
    await page.evaluate((place) => window.drive!.restart(place), start);
    const above = await follow(page, route);
    expect(above.arrived).toBe(true);
    expect(above.maxOffset).toBeLessThan(3);
    const high = above.trace.filter((point) => point.onDeck && Math.abs(point.x + 90) < 30);
    expect(high.length).toBeGreaterThan(2);
    for (const point of high) {
      const street = below.trace.reduce((best, other) =>
        Math.abs(other.x - point.x) < Math.abs(best.x - point.x) ? other : best,
      );
      expect(point.y - street.y).toBeGreaterThan(5);
      expect(point.y - street.y).toBeLessThan(7);
    }
  }
});

for (const key of ['ArrowLeft', 'ArrowRight']) {
  test(`the railing stops a car that holds ${key} on top`, async ({ page }) => {
    await openGame(page, '&start=overpass');
    await expect(hud(page, 'street')).toHaveText('Elevado San Antonio');
    const top = await snapshot(page);
    const end = await hold(page, ['ArrowUp', key], 3);
    expect(end.onDeck).toBe(true);
    expect(end.y).toBeGreaterThan(top.y - 2.5);
  });
}

test('the structure stands on piers that leave every lane free', async ({ page }) => {
  await openGame(page);
  const [deck] = await objects(page, 'overpass');
  expect(deck.name).toBe('Elevado San Antonio');
  const piers = await objects(page, 'pier');
  expect(piers.length).toBeGreaterThanOrEqual(4);
  const lanes = await page.evaluate(() =>
    ['eastbound', 'westbound'].flatMap((name) => window.drive!.route(name)),
  );
  for (const pier of piers) {
    expect(pier.height).toBeGreaterThan(3.5);
    const gap = Math.min(...lanes.map((point) => Math.hypot(point.x - pier.x, point.z - pier.z)));
    expect(gap).toBeGreaterThan(4);
  }
});
