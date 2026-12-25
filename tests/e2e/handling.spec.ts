import { expect, test, type Page } from '@playwright/test';
import { follow, hold, hud, openGame, snapshot } from '../support/drive';

type Motion = ReturnType<NonNullable<Window['drive']>['motion']>;

/** Keep keys pressed and read the car every 25 ms. */
async function record(page: Page, keys: string[], seconds: number) {
  for (const key of keys) await page.keyboard.down(key);
  const trace = await page.evaluate((time) => {
    const result: (ReturnType<NonNullable<Window['drive']>['motion']> & { speed: number })[] = [];
    for (let t = 0; t < time; t += 0.025) {
      window.drive!.advance(0.025);
      result.push({ ...window.drive!.motion(), speed: window.drive!.snapshot().speed });
    }
    return result;
  }, seconds);
  for (const key of keys) await page.keyboard.up(key);
  return trace;
}

const front = ({ travel }: Motion) => (travel[0] + travel[1]) / 2;
const rear = ({ travel }: Motion) => (travel[2] + travel[3]) / 2;

test('the car reaches 80 km/h briskly and changes gear on the way', async ({ page }) => {
  await openGame(page, '&start=overpass');
  const run = await record(page, ['ArrowUp'], 7);
  const fast = run.findIndex(({ speed }) => speed * 3.6 >= 80);
  expect(fast).toBeGreaterThan(0);
  // The first car took 4.8 seconds. This one is a sports car, not a rocket.
  expect(fast * 0.025).toBeGreaterThan(1.9);
  expect(fast * 0.025).toBeLessThan(3.2);
  expect(Math.max(...run.map(({ gear }) => gear))).toBeGreaterThanOrEqual(3);
  for (const { rpm } of run) {
    expect(rpm).toBeGreaterThan(600);
    expect(rpm).toBeLessThan(7700);
  }
  const shift = run.findIndex((now, i) => i > 0 && now.gear === 2 && run[i - 1].gear === 1);
  expect(run[shift + 12].rpm).toBeLessThan(run[shift - 1].rpm - 800);
  await expect(hud(page, 'gear')).toHaveText(/^[3-6]$/);
});

test('the nose rises when I accelerate, dives when I brake and then settles', async ({ page }) => {
  await openGame(page, '&start=san-antonio');
  await record(page, [], 1);
  const rest = await page.evaluate(() => window.drive!.motion());
  const launch = await record(page, ['ArrowUp'], 1);
  expect(Math.min(...launch.map(front))).toBeLessThan(front(rest) - 0.01);
  expect(Math.max(...launch.map(rear))).toBeGreaterThan(rear(rest) + 0.008);
  const stop = await record(page, ['ArrowDown'], 0.6);
  expect(Math.max(...stop.map(front))).toBeGreaterThan(front(rest) + 0.02);
  await record(page, ['Space'], 2);
  const settled = await record(page, [], 0.5);
  const heights = settled.map(front);
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.004);
});

for (const [key, outer] of [
  ['ArrowLeft', 1],
  ['ArrowRight', 0],
] as const) {
  test(`the body leans on its outer springs with ${key}`, async ({ page }) => {
    await openGame(page, '&start=overpass');
    await record(page, ['ArrowUp'], 2.4);
    const curve = await record(page, [key], 0.45);
    const { travel } = curve[curve.length - 1];
    expect(travel[outer] - travel[1 - outer]).toBeGreaterThan(0.012);
  });
}

test('climbing a kerb is absorbed by the springs', async ({ page }) => {
  await openGame(page);
  await hold(page, ['ArrowUp'], 0.9);
  const ride = await record(page, ['ArrowUp', 'ArrowRight'], 1.4);
  const travel = ride.flatMap((moment) => moment.travel);
  expect(Math.max(...travel) - Math.min(...travel)).toBeGreaterThan(0.04);
  // The body never jerks: less than 3 degrees of change between two readings.
  for (let i = 1; i < ride.length; i++) {
    expect(Math.abs(ride[i].roll - ride[i - 1].roll)).toBeLessThan(0.05);
    expect(Math.abs(ride[i].pitch - ride[i - 1].pitch)).toBeLessThan(0.05);
  }
});

test('the handbrake makes the tail slide and the car recovers by itself', async ({ page }) => {
  await openGame(page, '&start=san-antonio');
  await hold(page, ['ArrowUp'], 2.2);
  const skid = await record(page, ['Space', 'ArrowLeft'], 0.6);
  expect(Math.max(...skid.map(({ slide }) => slide))).toBeGreaterThan(0.5);
  const after = await record(page, [], 2);
  expect(after[after.length - 1].slide).toBeLessThan(0.1);
});

test('the avenue can be driven at 65 km/h', async ({ page }) => {
  await openGame(page, '&start=overpass');
  // Up to the last bend: nobody takes a roundabout at that speed.
  const before = await page.evaluate(() =>
    window.drive!.route('eastbound-deck').find(({ x }) => x > 660)!,
  );
  const trip = await follow(page, 'eastbound-deck', { speed: 18, limit: 90, until: before });
  expect(trip.arrived).toBe(true);
  expect(trip.maxOffset).toBeLessThan(3.2);
  expect((await snapshot(page)).speed).toBeGreaterThan(2);
});
