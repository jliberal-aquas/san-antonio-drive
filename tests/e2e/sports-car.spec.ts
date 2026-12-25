import { expect, test, type Page } from '@playwright/test';
import { look, openInHighQuality, painted, read, type Region } from '../support/picture';

const RED = [335, 18, 0.45] as const;
const mine = (page: Page) => page.evaluate(() => window.drive!.snapshot());
const show = async (page: Page, layer: string, visible: boolean) => {
  await page.evaluate(([name, on]) => window.drive!.show(name, on), [layer, visible] as const);
  await page.waitForTimeout(700);
};

/** Metres ahead of my car, to its right and above the road. */
async function around(page: Page, ahead: number, right: number, up: number, aim = 0.55) {
  const car = await mine(page);
  const [c, s] = [Math.cos(car.heading), Math.sin(car.heading)];
  const eye = [car.x + c * ahead - s * right, car.y + up, car.z + s * ahead + c * right];
  await look(page, eye, [car.x, car.y + aim, car.z]);
}

/** How much a part of the picture changes when something happens, from 0 to 255. */
async function change(page: Page, region: Region, act: () => Promise<void>): Promise<number> {
  const shot = async () => (await page.screenshot()).toString('base64');
  const before = await shot();
  await act();
  const after = await shot();
  return page.evaluate(
    async ({ pictures, area }) => {
      const [a, b] = await Promise.all(
        pictures.map(async (data) => {
          const picture = new Image();
          picture.src = `data:image/png;base64,${data}`;
          await picture.decode();
          const [w, h] = [picture.width, picture.height];
          const canvas = new OffscreenCanvas(Math.round(area[2] * w), Math.round(area[3] * h));
          const pen = canvas.getContext('2d')!;
          pen.drawImage(picture, -Math.round(area[0] * w), -Math.round(area[1] * h));
          return pen.getImageData(0, 0, canvas.width, canvas.height).data;
        }),
      );
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
      return sum / (a.length * 0.75);
    },
    { pictures: [before, after], area: region },
  );
}

test('I see the tyres of my car while I drive', async ({ page }) => {
  await openInHighQuality(page);
  await page.waitForTimeout(2500);
  // The outer edge of both rear tyres, from the camera that follows me.
  const sides: Region[] = [
    [0.353, 0.72, 0.007, 0.06],
    [0.6405, 0.72, 0.006, 0.06],
  ];
  for (const side of sides) {
    const { mean } = await read(page, side);
    expect(Math.max(...mean) - Math.min(...mean), 'rubber has no colour').toBeLessThan(25);
    const gone = await change(page, side, () => show(page, 'my-wheels', false));
    expect(gone, 'and it is a wheel').toBeGreaterThan(15);
    await show(page, 'my-wheels', true);
  }
});

test('my car is low and wide', async ({ page }) => {
  await openInHighQuality(page, '&start=ops-top');
  await around(page, 8, 0, 0.6);
  // Red paint in a tall strip and in a wide one, through the middle of the picture.
  const reach = async (across: boolean) => {
    let count = 0;
    for (let i = 0; i < 25; i++) {
      const at = 0.3 + i * 0.016;
      const region: Region = across ? [at, 0.42, 0.016, 0.14] : [0.4, at, 0.2, 0.016];
      if ((await painted(page, region, RED)) > 0.12) count++;
    }
    return count * 0.016;
  };
  const [wide, tall] = [(await reach(true)) * 16, (await reach(false)) * 9];
  expect(tall).toBeGreaterThan(0.4);
  expect(wide / tall).toBeGreaterThan(2.2);
});

test('the rims, the brakes and the tyres have detail', async ({ page }) => {
  await openInHighQuality(page);
  await around(page, 2.3, 2.4, 0.5);
  // In the sun: the car of the second stage gave a grain of 3 here, and this one 8.5.
  expect((await read(page, [0.4, 0.4, 0.2, 0.3])).grain).toBeGreaterThan(5.5);
});

test('the front wheels turn with the steering, and all of them roll', async ({ page }) => {
  await openInHighQuality(page, '&start=ops-top');
  await around(page, 1.2, 2.6, 0.5, 0.35);
  const wheel: Region = [0.63, 0.3, 0.25, 0.42];
  // The reflections of a new place take a moment to settle.
  await page.waitForTimeout(2500);
  const still = await change(page, wheel, () => page.waitForTimeout(500));
  const steered = await change(page, wheel, async () => {
    await page.keyboard.down('ArrowLeft');
    await page.evaluate(() => window.drive!.advance(0.4));
    await page.waitForTimeout(700);
  });
  await page.keyboard.up('ArrowLeft');
  expect(steered).toBeGreaterThan(still + 8);

  // The rear wheel, before and after moving less than one turn.
  const rear = async () => {
    const car = await mine(page);
    const [c, s] = [Math.cos(car.heading), Math.sin(car.heading)];
    const [x, z] = [car.x - c * 1.35, car.z - s * 1.35];
    await look(page, [x - s * 2.4, car.y + 0.5, z + c * 2.4], [x, car.y + 0.34, z]);
  };
  const tyre: Region = [0.4, 0.35, 0.2, 0.3];
  await rear();
  const stopped = await change(page, tyre, rear);
  const rolled = await change(page, tyre, async () => {
    await page.keyboard.down('ArrowUp');
    await page.evaluate(() => window.drive!.advance(0.6));
    await page.keyboard.up('ArrowUp');
    await rear();
  });
  expect(rolled).toBeGreaterThan(stopped + 4);
});

test('from the cabin I see the steering wheel turn and the street ahead', async ({ page }) => {
  await openInHighQuality(page, '&start=ops-top');
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(1200);
  const rim: Region = [0.38, 0.6, 0.24, 0.35];
  expect(await painted(page, rim, RED)).toBeGreaterThan(0.08);
  const street = await read(page, [0.25, 0.2, 0.5, 0.25]);
  expect(street.mean[1]).toBeGreaterThan(70);
  await page.waitForTimeout(1500);
  const still = await change(page, rim, () => page.waitForTimeout(500));
  const turned = await change(page, rim, async () => {
    await page.keyboard.down('ArrowRight');
    await page.evaluate(() => window.drive!.advance(0.7));
    await page.waitForTimeout(700);
  });
  await page.keyboard.up('ArrowRight');
  expect(turned).toBeGreaterThan(still + 3);
});

test('the menu gives credit to the author of the model', async ({ page }) => {
  await page.goto('/?test=1&quality=low');
  await expect(page.locator('.credits')).toContainText('Eric Chadwick');
  await expect(
    page.locator('.credits a[href*="creativecommons.org/licenses/by/4.0"]'),
  ).toBeVisible();
});
