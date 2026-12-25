import { expect, type Page } from '@playwright/test';

export type Place = { x: number; z: number };
export type Snapshot = Place & { y: number; heading: number; speed: number; onDeck: boolean };

/** Open the game the way a player does and wait until it can be driven. */
export async function openGame(page: Page, query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`/?test=1&quality=low${query}`);
  await page.getByRole('button', { name: 'Manejar' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-state', 'driving', {
    // With the machine busy, the city takes long to build.
    timeout: 40_000,
  });
  return errors;
}

export const hud = (page: Page, name: string) => page.locator(`[data-hud="${name}"]`);

export async function hudNumber(page: Page, name: string): Promise<number> {
  return Number.parseFloat((await hud(page, name).innerText()).replace(',', '.'));
}

export const snapshot = (page: Page): Promise<Snapshot> =>
  page.evaluate(() => window.drive!.snapshot());

/** Hold real keys while the simulation clock moves forward. */
export async function hold(page: Page, keys: string[], seconds: number): Promise<Snapshot> {
  for (const key of keys) await page.keyboard.down(key);
  await page.evaluate((time) => window.drive!.advance(time), seconds);
  for (const key of keys) await page.keyboard.up(key);
  return snapshot(page);
}

/**
 * `closest` is the smallest gap between the middle of my car and somebody beside it.
 * Follow a line by pressing the arrow keys. The page clock is stepped, so the
 * result does not depend on the speed of the machine.
 */
export async function follow(
  page: Page,
  route: string,
  options: { speed?: number; limit?: number; right?: number; until?: Place } = {},
): Promise<{
  arrived: boolean;
  seconds: number;
  maxOffset: number;
  closest: number;
  trace: Snapshot[];
}> {
  return page.evaluate(
    ({ name, target, limit, right, until }) => {
      const drive = window.drive!;
      const centre = drive.route(name);
      // Metres to the right of the line, to drive along the kerb.
      const line = centre.map((point, i) => {
        const [a, b] = [centre[Math.max(0, i - 1)], centre[Math.min(centre.length - 1, i + 1)]];
        const size = Math.hypot(b.x - a.x, b.z - a.z);
        return {
          x: point.x - ((b.z - a.z) / size) * right,
          z: point.z + ((b.x - a.x) / size) * right,
        };
      });
      const held = new Set<string>();
      const press = (key: string, down: boolean) => {
        if (down === held.has(key)) return;
        if (down) held.add(key);
        else held.delete(key);
        window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: key }));
      };
      const trace = [];
      const first = drive.snapshot();
      const away = line.map((point) => Math.hypot(point.x - first.x, point.z - first.z));
      let index = away.indexOf(Math.min(...away));
      let seconds = 0;
      let maxOffset = 0;
      let closest = Infinity;
      let arrived = false;
      while (seconds < limit && !arrived) {
        const car = drive.snapshot();
        const near = (i: number) => Math.hypot(line[i].x - car.x, line[i].z - car.z);
        for (let i = index; i < Math.min(index + 12, line.length); i++) {
          if (near(i) <= near(index)) index = i;
        }
        maxOffset = Math.max(maxOffset, near(index));
        const reach = 5 + car.speed * 0.45;
        let ahead = index;
        while (ahead < line.length - 1 && near(ahead) < reach) ahead++;
        const goal = line[ahead];
        const angle = Math.atan2(goal.z - car.z, goal.x - car.x) - car.heading;
        const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
        const wanted = Math.min(target, Math.max(3.5, target * (1 - Math.abs(turn) * 1.6)));
        press('ArrowRight', turn > 0.03);
        press('ArrowLeft', turn < -0.03);
        press('ArrowUp', car.speed < wanted);
        press('ArrowDown', car.speed > wanted + 2.5);
        drive.advance(0.05);
        seconds += 0.05;
        const now = drive.snapshot();
        for (const person of drive.people()) {
          const [dx, dz] = [person.x - now.x, person.z - now.z];
          const along = Math.abs(dx * Math.cos(now.heading) + dz * Math.sin(now.heading));
          const side = Math.abs(dz * Math.cos(now.heading) - dx * Math.sin(now.heading));
          if (along < 2.1 && Math.abs(person.y - now.y) < 1.5) closest = Math.min(closest, side);
        }
        if (Math.round(seconds * 20) % 20 === 0) trace.push(car);
        arrived = until
          ? Math.hypot(until.x - now.x, until.z - now.z) < 8
          : index >= line.length - 2;
      }
      for (const key of [...held]) press(key, false);
      return { arrived, seconds, maxOffset, closest, trace };
    },
    {
      name: route,
      target: options.speed ?? 11,
      limit: options.limit ?? 400,
      right: options.right ?? 0,
      until: options.until ?? null,
    },
  );
}
