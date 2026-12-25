import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality, painted } from '../support/picture';

/** Stand on the avenue in front of a building, `lift` metres up, and look at its middle. */
async function stand(
  page: Page,
  kind: string,
  name: string,
  away: number,
  lift: number,
  aim: number,
) {
  const view = await page.evaluate(
    ({ kind, name, away, lift, aim }) => {
      const drive = window.drive!;
      const item = drive.objects(kind).find((other) => other.name === name)!;
      const road = [...drive.route('eastbound'), ...drive.route('westbound')];
      const gap = (point: { x: number; z: number }) =>
        Math.hypot(point.x - item.x, point.z - item.z);
      const near = road.reduce((best, point) => (gap(point) < gap(best) ? point : best));
      const share = away / gap(near);
      return [
        item.x + (near.x - item.x) * share,
        item.y + lift,
        item.z + (near.z - item.z) * share,
        item.x,
        item.y + aim,
        item.z,
      ];
    },
    { kind, name, away, lift, aim },
  );
  await look(page, view.slice(0, 3), view.slice(3));
}

const RED = [345, 14, 0.4] as const;
const BLUE = [190, 225, 0.4] as const;

/** `before` is the share that the first stage of the game gave. */
const CASES = [
  {
    what: 'burgundy balconies of Inon',
    id: '341475493',
    place: [45, 14, 18],
    hue: [345, 20, 0.2],
    before: 0.029,
    least: 0.05,
  },
  {
    what: 'rust-brown canopy of Oficentro',
    id: '525928368',
    place: [42, 3, 5],
    hue: [8, 26, 0.3],
    before: 0.023,
    least: 0.034,
  },
  {
    what: 'salmon brick of Suzanne',
    id: '494109011',
    place: [45, 12, 16],
    hue: [0, 22, 0.3],
    before: 0.002,
    least: 0.2,
  },
] as const;

test('I recognise the buildings and the sculpture by their colours', async ({ page }) => {
  await openInHighQuality(page);
  for (const {
    what,
    id,
    place: [away, lift, aim],
    hue,
    before,
    least,
  } of CASES) {
    await stand(page, 'building', id, away, lift, aim);
    const share = await painted(page, [0.25, 0.2, 0.5, 0.6], hue);
    expect(share, `${what}, which was ${before}`).toBeGreaterThan(least);
  }

  // Arriving from OPS: one red panel on the left, one sky-blue panel on the right.
  const view = await page.evaluate(() => {
    const drive = window.drive!;
    const { x, y, z } = drive.objects('landmark').find((o) => o.name === 'Redoma de Rosalito')!;
    const arrival = drive.route('eastbound').find((p) => Math.hypot(p.x - x, p.z - z) < 40)!;
    const share = 10 / Math.hypot(arrival.x - x, arrival.z - z);
    return [x + (arrival.x - x) * share, y + 2.4, z + (arrival.z - z) * share, x, y + 2.6, z];
  });
  await look(page, view.slice(0, 3), view.slice(3));
  expect(await painted(page, [0.36, 0.1, 0.13, 0.75], RED)).toBeGreaterThan(0.08);
  expect(await painted(page, [0.51, 0.1, 0.13, 0.75], BLUE)).toBeGreaterThan(0.08);
});
