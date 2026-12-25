import { expect, test, type Page } from '@playwright/test';
import { hold, openGame, snapshot } from '../support/drive';

type Body = { x: number; z: number; heading: number; length: number; width: number };

/** Two turned rectangles overlap unless one of their four axes separates them. */
function overlap(a: Body, b: Body): boolean {
  const axes = [a.heading, a.heading + Math.PI / 2, b.heading, b.heading + Math.PI / 2];
  return axes.every((angle) => {
    const [ux, uz] = [Math.cos(angle), Math.sin(angle)];
    const reach = ({ heading, length, width }: Body) =>
      (Math.abs(Math.cos(heading - angle)) * length + Math.abs(Math.sin(heading - angle)) * width) /
      2;
    return Math.abs((b.x - a.x) * ux + (b.z - a.z) * uz) < reach(a) + reach(b);
  });
}

const traffic = (page: Page) => page.evaluate(() => window.drive!.traffic());
const wait = (page: Page, seconds: number) =>
  page.evaluate((time) => window.drive!.advance(time), seconds);

test('cars, buses and motorbikes run on both levels of the avenue', async ({ page }) => {
  await openGame(page, '&start=ops-top');
  const before = await traffic(page);
  expect(before.length).toBeGreaterThanOrEqual(24);
  for (const kind of ['saloon', 'suv', 'bus', 'motorbike']) {
    expect(before.map((item) => item.kind)).toContain(kind);
  }
  await wait(page, 20);
  const after = await traffic(page);
  const moved = after.filter(
    ({ x, z }, i) => Math.hypot(x - before[i].x, z - before[i].z) > 60,
  ).length;
  expect(moved).toBeGreaterThan(before.length * 0.7);
  let raised = 0;
  for (let i = 0; i < 20; i++) {
    await wait(page, 3);
    raised += (await traffic(page)).filter((item) => item.onDeck).length;
  }
  expect(raised).toBeGreaterThan(5);
});

for (const [start, name] of [
  ['ops-top', 'with a free avenue'],
  ['san-antonio', 'with my car stopped in the roundabout'],
  ['overpass', 'with my car stopped on the overpass'],
]) {
  test(`no vehicle goes through another one ${name}`, async ({ page }) => {
    await openGame(page, `&start=${start}`);
    for (let i = 0; i < 160; i++) {
      await wait(page, 1);
      const me = await snapshot(page);
      const bodies = [{ ...me, kind: 'player', length: 4.2, width: 1.6 }, ...(await traffic(page))];
      const crashes: string[] = [];
      for (let a = 0; a < bodies.length; a++) {
        for (let b = a + 1; b < bodies.length; b++) {
          if (Math.abs(bodies[a].y - bodies[b].y) > 2.5) continue;
          if (overlap(bodies[a], bodies[b])) {
            crashes.push(`${bodies[a].kind} and ${bodies[b].kind} at x ${bodies[a].x.toFixed(0)}`);
          }
        }
      }
      // Every pair is judged, in one assertion: 435 separate ones each second took most of the time.
      expect(crashes, `after ${i + 1} s`).toEqual([]);
    }
  });
}

test('traffic keeps flowing after several minutes', async ({ page }) => {
  await openGame(page, '&start=ops-top');
  await wait(page, 300);
  const speeds = (await traffic(page)).map((item) => item.speed);
  expect(speeds.reduce((sum, value) => sum + value, 0) / speeds.length).toBeGreaterThan(5);
});

test('the driver behind me stops when I stop', async ({ page }) => {
  await openGame(page, '&start=overpass');
  await hold(page, ['ArrowUp'], 3);
  await hold(page, ['Space'], 4);
  const mine = await snapshot(page);
  await wait(page, 90);
  const now = await snapshot(page);
  expect(Math.hypot(now.x - mine.x, now.z - mine.z)).toBeLessThan(0.3);
  const behind = (await traffic(page)).filter((item) => {
    const along =
      (item.x - now.x) * Math.cos(now.heading) + (item.z - now.z) * Math.sin(now.heading);
    const near = Math.hypot(item.x - now.x, item.z - now.z) < 14;
    return near && along < 0 && Math.cos(item.heading - now.heading) > 0.8;
  });
  expect(behind.length).toBeGreaterThan(0);
  for (const item of behind) expect(item.speed).toBeLessThan(0.2);
});

test('hitting a stopped vehicle stops my car', async ({ page }) => {
  await openGame(page, '&start=overpass');
  await hold(page, ['ArrowUp'], 3);
  await hold(page, ['Space'], 4);
  // A queue forms behind my car; reversing runs into it.
  await wait(page, 60);
  const before = await snapshot(page);
  const after = await hold(page, ['ArrowDown'], 4);
  const moved = Math.hypot(after.x - before.x, after.z - before.z);
  expect(moved).toBeGreaterThan(0.5);
  expect(moved).toBeLessThan(4);
  expect(Math.abs(after.speed)).toBeLessThan(0.3);
});
