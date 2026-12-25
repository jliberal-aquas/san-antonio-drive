import { expect, test, type Page } from '@playwright/test';
import { openGame } from '../support/drive';
import { area, inside } from '../support/site';

const objects = (page: Page, kind: string) =>
  page.evaluate((name) => window.drive!.objects(name), kind);

test('no building stands inside another one', async ({ page }) => {
  await openGame(page);
  const box = (outline: readonly (readonly [number, number])[]) =>
    [0, 1].flatMap((axis) => {
      const values = outline.map((point) => point[axis]);
      return [Math.min(...values), Math.max(...values)];
    });
  const mapped = (await objects(page, 'building')).filter(({ outline }) => outline);
  const seen = await objects(page, 'unmapped-building');
  const all = [...mapped, ...seen].map((item) => ({ ...item, box: box(item.outline!) }));
  const inOther: string[] = [];
  // Two outlines of the map may overlap: only those read from above are ours.
  for (let i = mapped.length; i < all.length; i++) {
    for (let j = 0; j < i; j++) {
      const [a, b] = [all[i], all[j]];
      const [left, right] = [Math.max(a.box[0], b.box[0]), Math.min(a.box[1], b.box[1])];
      const [top, bottom] = [Math.max(a.box[2], b.box[2]), Math.min(a.box[3], b.box[3])];
      const half = Math.min(area(a.outline!), area(b.outline!)) / 2;
      if (right <= left || bottom <= top || (right - left) * (bottom - top) < half) continue;
      let shared = 0;
      for (let x = left + 0.25; x < right; x += 0.5)
        for (let z = top + 0.25; z < bottom; z += 0.5)
          if (inside(a.outline!, x, z) && inside(b.outline!, x, z)) shared += 0.25;
      // The game samples the same grid: a little room for rounding.
      if (shared > half * 1.05) inOther.push(`${a.name} in ${b.name}`);
    }
  }
  expect(inOther).toEqual([]);
});

test('the walls of every house reach the ground', async ({ page }) => {
  await openGame(page);
  const gaps = await page.evaluate(() => {
    const drive = window.drive!;
    return ['building', 'unmapped-building', 'hill-house', 'castores-house'].flatMap((kind) =>
      drive
        .objects(kind)
        .filter(({ foot }) => foot !== undefined)
        .map(({ name, y, foot, outline }) => ({
          name,
          gap: Math.max(...outline!.map(([x, z]) => y - foot! - drive.ground(x, z))),
        })),
    );
  });
  expect(gaps.length).toBeGreaterThan(1000);
  expect(gaps.filter(({ gap }) => gap > 0)).toEqual([]);
});

test('people keep their feet on the ground, also when they step back', async ({ page }) => {
  await openGame(page, '&start=pueblo');
  const [walking, waiting] = await page.evaluate(() => {
    const drive = window.drive!;
    const lift = () => drive.people().map(({ x, y, z }) => Math.abs(y - drive.ground(x, z)));
    const before = lift();
    const line = drive.route('town-square');
    // My car makes those beside the first streets step back.
    drive.advance(1);
    const { x, z } = drive.snapshot();
    const near = drive
      .people()
      .map((person, i) => ({ i, away: Math.hypot(person.x - x, person.z - z) }))
      .filter(({ away }) => away < 60).length;
    return [before, [near, line.length, ...lift()]];
  });
  expect(Math.max(...walking)).toBeLessThan(0.2);
  expect(Math.max(...waiting.slice(2))).toBeLessThan(0.2);
});

test('nothing hides the door of the church', async ({ page }) => {
  await openGame(page, '&start=pueblo');
  const [door] = await objects(page, 'church-door');
  const plants = [...(await objects(page, 'tree')), ...(await objects(page, 'utility-pole'))];
  expect(Math.min(...plants.map(({ x, z }) => Math.hypot(x - door.x, z - door.z)))).toBeGreaterThan(
    6,
  );
});

test('driving in the town is as smooth as on the avenue', async ({ page }) => {
  // Without the test clock, which draws a picture every 400 ms only.
  const slow: number[] = [];
  for (const place of ['rosalito', 'pueblo']) {
    await page.goto(`/?quality=low&start=${place}`);
    await page.getByRole('button', { name: 'Manejar' }).click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'driving');
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(1500);
    slow.push(
      await page.evaluate(
        () =>
          new Promise<number>((done) => {
            const gaps: number[] = [];
            let last = performance.now();
            const tick = (now: number) => {
              gaps.push(now - last);
              last = now;
              if (gaps.length < 180) requestAnimationFrame(tick);
              else done(gaps.sort((a, b) => a - b)[144]);
            };
            requestAnimationFrame(tick);
          }),
      ),
    );
    await page.keyboard.up('ArrowUp');
  }
  // Twenty-five pictures per second, also when the machine is busy with other tests.
  expect(slow[1]).toBeLessThan(Math.max(40, slow[0] * 1.5));
});
