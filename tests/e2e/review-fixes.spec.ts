import { expect, test, type Page } from '@playwright/test';
import { hud, hudNumber, openGame, snapshot } from '../support/drive';
import { inside, mapped } from '../support/site';

const wait = (page: Page, seconds: number) =>
  page.evaluate((time) => window.drive!.advance(time), seconds);

/** Share of pixels that differ between two screenshots. */
async function difference(page: Page, a: Buffer, b: Buffer): Promise<number> {
  return page.evaluate(
    async (images) => {
      const [p, q] = await Promise.all(
        images.map(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          [canvas.width, canvas.height] = [image.width, image.height];
          const draw = canvas.getContext('2d')!;
          draw.drawImage(image, 0, 0);
          return draw.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      let changed = 0;
      for (let i = 0; i < p.length; i += 4) {
        const gap = [0, 1, 2].reduce((sum, k) => sum + Math.abs(p[i + k] - q[i + k]), 0);
        if (gap > 60) changed++;
      }
      return changed / (p.length / 4);
    },
    [a.toString('base64'), b.toString('base64')],
  );
}

/** The page draws a new picture about twice per second in test mode. */
async function picture(page: Page) {
  await page.waitForTimeout(1100);
  return page.screenshot();
}

test('trees, furniture, buildings, traffic and people are really drawn', async ({ page }) => {
  await openGame(page, '&start=rosalito');
  await wait(page, 20);
  let before = await picture(page);
  for (const [layer, share] of [
    ['traffic', 0.0002],
    ['people', 0.00001],
    ['furniture', 0.001],
    ['plants', 0.01],
    ['buildings', 0.005],
  ] as const) {
    await page.evaluate((name) => window.drive!.show(name, false), layer);
    const after = await picture(page);
    expect(await difference(page, before, after), layer).toBeGreaterThan(share);
    before = after;
  }
});

test('the live game pauses, resumes, changes camera and starts again', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Manejar' })).toBeEnabled({ timeout: 40_000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).toHaveAttribute('data-state', 'ready');
  await page.getByRole('button', { name: 'Manejar' }).click();
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => hudNumber(page, 'speed')).toBeGreaterThan(12);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Seguir manejando' })).toBeVisible();
  const frozen = await hudNumber(page, 'speed');
  await page.waitForTimeout(500);
  expect(await hudNumber(page, 'speed')).toBe(frozen);
  await page.keyboard.up('ArrowUp');
  await page.getByRole('button', { name: 'Seguir manejando' }).click();
  await page.keyboard.press('KeyR');
  await expect.poll(() => hudNumber(page, 'speed')).toBe(0);
  await expect(hud(page, 'street')).toHaveText('Redoma de San Antonio');
  const outside = await page.screenshot();
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(300);
  expect(await difference(page, outside, await page.screenshot())).toBeGreaterThan(0.2);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('body')).toHaveAttribute('data-state', 'paused');
});

test('no vehicle taller than the limit uses the overpass', async ({ page }) => {
  await openGame(page, '&start=ops-top');
  for (let i = 0; i < 80; i++) {
    await wait(page, 2);
    const raised = await page.evaluate(() =>
      window.drive!.traffic().filter((item) => item.onDeck && item.kind === 'bus'),
    );
    expect(raised).toEqual([]);
  }
});

for (const start of ['san-antonio', 'rosalito', 'ops', 'ops-top']) {
  test(`traffic flows while I wait at ${start}`, async ({ page }) => {
    await openGame(page, `&start=${start}`);
    await wait(page, 240);
    const speeds = await page.evaluate(() => window.drive!.traffic().map((item) => item.speed));
    expect(speeds.reduce((sum, value) => sum + value, 0) / speeds.length).toBeGreaterThan(5);
  });
}

test('nothing grows in the car parks', async ({ page }) => {
  await openGame(page);
  const { plants, lots } = await page.evaluate(() => ({
    plants: ['tree', 'royal-palm', 'shrub', 'canopy'].flatMap((kind) =>
      window.drive!.objects(kind),
    ),
    lots: window.drive!.objects('parking'),
  }));
  const areas = mapped.areas.filter(
    ({ id, type }) => type === 'parking' && lots.some((lot) => lot.name.endsWith(` ${id}`)),
  );
  expect(areas.length).toBeGreaterThan(2);
  for (const { points } of areas) {
    expect(plants.filter(({ x, z }) => inside(points, x, z))).toEqual([]);
  }
});

test('people walk around the posts and start again with R', async ({ page }) => {
  await openGame(page);
  const first = await page.evaluate(() => window.drive!.people());
  const posts = await page.evaluate(() =>
    ['utility-pole', 'traffic-light'].flatMap((kind) => window.drive!.objects(kind)),
  );
  expect(posts.length).toBeGreaterThan(0);
  for (let i = 0; i < 240; i++) {
    await wait(page, 0.4);
    const people = await page.evaluate(() => window.drive!.people());
    const touching = people.filter(({ x, z }) =>
      posts.some((post) => !(Math.hypot(post.x - x, post.z - z) > 0.3)),
    );
    // One check for everybody: one for each person makes 56,000 and takes most of the time.
    expect(touching.map(({ x, z }) => `${x.toFixed(0)}, ${z.toFixed(0)}`)).toEqual([]);
  }
  await page.keyboard.press('KeyR');
  expect(await page.evaluate(() => window.drive!.people())).toEqual(first);
  expect(Math.abs((await snapshot(page)).speed)).toBe(0);
});
