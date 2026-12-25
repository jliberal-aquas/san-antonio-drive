import { expect, test, type Page } from '@playwright/test';
import { hold, hud, openGame, snapshot } from '../support/drive';

type Moment = ReturnType<NonNullable<Window['drive']>['motion']> &
  ReturnType<NonNullable<Window['drive']>['snapshot']>;

/** Keep real keys pressed and read the car every 25 ms. */
async function record(page: Page, keys: string[], seconds: number): Promise<Moment[]> {
  for (const key of keys) await page.keyboard.down(key);
  const trace = await page.evaluate((time) => {
    const result = [];
    for (let t = 0; t < time; t += 0.025) {
      window.drive!.advance(0.025);
      result.push({ ...window.drive!.motion(), ...window.drive!.snapshot() });
    }
    return result;
  }, seconds);
  for (const key of keys) await page.keyboard.up(key);
  return trace;
}

/** Radians per second between two readings. */
const turning = (trace: Moment[]) =>
  trace.slice(1).map(({ heading }, i) => Math.abs(heading - trace[i].heading) / 0.025);

test('the car reaches 80 km/h in 3 seconds and stops from there in 25 metres', async ({ page }) => {
  await openGame(page, '&start=overpass');
  const run = await record(page, ['ArrowUp'], 4);
  const fast = run.findIndex(({ speed }) => speed * 3.6 >= 80);
  expect(fast).toBeGreaterThan(0);
  expect(fast * 0.025).toBeLessThan(3.2);
  await openGame(page, '&start=overpass');
  while ((await snapshot(page)).speed * 3.6 < 80) await hold(page, ['ArrowUp'], 0.05);
  const stop = await record(page, ['Space', 'ArrowDown'], 3);
  const end = stop.find(({ speed }) => speed < 0.3)!;
  expect(Math.hypot(end.x - stop[0].x, end.z - stop[0].z)).toBeLessThan(28);
});

test('a touch on the arrow corrects the way without a jerk', async ({ page }) => {
  await openGame(page, '&start=overpass');
  await hold(page, ['ArrowUp'], 1.8);
  const before = await snapshot(page);
  expect(before.speed).toBeGreaterThan(14);
  const tap = await record(page, ['ArrowRight'], 0.1);
  const after = await record(page, [], 0.8);
  const change = Math.abs(after[after.length - 1].heading - before.heading);
  // Between half a degree and four: enough to correct, not to change lanes.
  expect(change).toBeGreaterThan(0.008);
  expect(change).toBeLessThan(0.07);
  expect(Math.max(...turning([...tap, ...after]))).toBeLessThan(0.45);
  // And it goes straight again at once.
  expect(Math.max(...turning(after.slice(-10)))).toBeLessThan(0.05);
});

test('I can hold a drift with the throttle and come out of it', async ({ page }) => {
  await openGame(page, '&start=san-antonio');
  await hold(page, ['ArrowUp'], 1.4);
  await record(page, ['Space', 'ArrowLeft'], 0.45);
  const power = await record(page, ['ArrowUp', 'ArrowLeft'], 0.7);
  const angles = power.map(({ drift }) => Math.abs(drift));
  expect(Math.min(...angles)).toBeGreaterThan(0.1);
  expect(Math.max(...angles)).toBeLessThan(0.95);
  // The front wheels point into the slide on their own.
  expect(Math.max(...power.map(({ drift, steer }) => drift * steer))).toBeGreaterThan(0);
  const out = await record(page, [], 2);
  expect(Math.abs(out[out.length - 1].drift)).toBeLessThan(0.08);
});

test('Q and E change gear by hand, and T gives the gearbox back', async ({ page }) => {
  await openGame(page, '&start=overpass');
  await expect(hud(page, 'gearbox')).toBeHidden();
  await page.keyboard.press('KeyT');
  const run = await record(page, ['ArrowUp'], 2.6);
  await expect(hud(page, 'gearbox')).toBeVisible();
  // Nobody changes: the engine stays at its limit in first.
  expect(run[run.length - 1]).toMatchObject({ gear: 1 });
  expect(run[run.length - 1].rpm).toBeGreaterThan(7000);
  await page.keyboard.press('KeyE');
  const second = await record(page, ['ArrowUp'], 0.4);
  expect(second[second.length - 1].gear).toBe(2);
  expect(second[second.length - 1].rpm).toBeLessThan(6000);
  // Back to first would break the engine: the gearbox refuses.
  await record(page, ['ArrowUp'], 0.6);
  await page.keyboard.press('KeyQ');
  expect((await record(page, [], 0.1))[0].gear).toBe(2);
  await page.keyboard.press('KeyT');
  await expect(hud(page, 'gearbox')).toBeHidden();
});

test('the triggers and the stick of a gamepad move the car little by little', async ({ page }) => {
  await page.addInitScript(() => {
    const button = (value: number) => ({ pressed: value > 0.5, touched: value > 0, value });
    const pad = {
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => button(0)),
    };
    Object.assign(window, {
      play: (throttle: number, steer: number) => {
        pad.buttons[7] = button(throttle);
        pad.axes[0] = steer;
      },
    });
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  const go = async (throttle: number, steer: number, seconds: number) => {
    await page.evaluate(
      ([a, b]) => (window as unknown as { play(a: number, b: number): void }).play(a, b),
      [throttle, steer],
    );
    return record(page, [], seconds);
  };
  const speeds = [];
  for (const amount of [0, 0.3, 1]) {
    await openGame(page, '&start=overpass');
    const run = await go(amount, 0, 1.5);
    speeds.push(run[run.length - 1].speed);
  }
  expect(speeds[0]).toBeLessThan(0.5);
  expect(speeds[1]).toBeGreaterThan(1);
  expect(speeds[2]).toBeGreaterThan(speeds[1] * 1.8);
  const half = await go(0.3, 0.4, 0.3);
  const full = await go(0.3, 1, 0.3);
  expect(half[half.length - 1].steer).toBeGreaterThan(0.01);
  expect(full[full.length - 1].steer).toBeGreaterThan(half[half.length - 1].steer * 1.5);
});
