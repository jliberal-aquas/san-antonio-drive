import { expect, test } from '@playwright/test';
import { openGame } from '../support/drive';
import { look, painted } from '../support/picture';
import { area, centre, hull, seenRoofs } from '../support/site';

/** Houses that I had placed by eye where the satellite shows only trees. */
const IMAGINED = [
  { x: 172, z: -512 },
  { x: 190, z: -500 },
  { x: 258, z: -811 },
  { x: 328, z: -700 },
];
/** Middle of the base of each tower, read from the satellite view with 20 levels of zoom. */
const OPS = [
  { x: 400, z: -343 },
  { x: 398, z: -304 },
  { x: 410, z: -256 },
  { x: 455, z: -256 },
  { x: 421, z: -206 },
  { x: 426, z: -169 },
  { x: 475, z: -186 },
];
type Spot = { x: number; z: number };
const away = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

test('every building that the map lacks stands on its real roof, with its size', async ({
  page,
}) => {
  await openGame(page);
  const built = await page.evaluate(() =>
    ['unmapped-building', 'building'].flatMap((kind) => window.drive!.objects(kind)),
  );
  const roofs = seenRoofs.filter(({ use }) => use !== 'ops-tower');
  expect(roofs.length).toBeGreaterThan(600);
  // A street of the map runs over a few roofs: there the street stays, and the building gives way.
  const squeezed: number[] = [];
  for (const roof of roofs) {
    const place = centre(roof.outline);
    const [match] = built
      .map((item) => ({ ...item, far: away(centre(item.outline!), place) }))
      .filter(({ far }) => far < 5)
      .sort((one, other) => one.far - other.far);
    const share = match ? area(match.outline!) / area(roof.outline) : 0;
    // The nearest building is another one when a street pushed this one inside it: it is not drawn.
    if (share < 0.55 || share > 1.1) {
      squeezed.push(roof.id);
      continue;
    }
    if (roof.floors && !roof.name) {
      expect(Math.abs(match!.floors! - roof.floors), `floors ${roof.id}`).toBeLessThanOrEqual(1);
    }
  }
  expect(squeezed.length, squeezed.join(', ')).toBeLessThan(roofs.length * 0.03);
  const lacking = await page.evaluate(() => window.drive!.objects('unmapped-building'));
  for (const item of lacking) {
    const place = centre(item.outline!);
    const near = Math.min(...roofs.map((roof) => away(centre(roof.outline), place)));
    // A street of the map may push it 4 m and cut one of its sides: more metres in a big one.
    const reach = Math.max(8, Math.sqrt(area(item.outline!)) * 0.3);
    expect(near, `${item.name} has no roof`).toBeLessThan(reach);
  }
  for (const spot of IMAGINED) {
    expect(Math.min(...built.map((item) => away(item, spot)))).toBeGreaterThan(8);
  }
});

test('each of the seven OPS towers is two bodies joined', async ({ page }) => {
  await openGame(page, '&start=ops');
  const towers = await page.evaluate(() => window.drive!.objects('ops-tower'));
  expect(towers).toHaveLength(7);
  for (const spot of OPS) {
    const tower = towers.find((item) => away(centre(item.outline!), spot) < 10);
    expect(tower, `tower at ${spot.x}, ${spot.z}`).toBeDefined();
    const outline = tower!.outline!;
    expect(outline.length, tower!.name).toBeGreaterThanOrEqual(8);
    expect(area(outline) / area(hull(outline)), tower!.name).toBeLessThan(0.93);
  }
});

test('the lane that enters Los Castores touches the avenue', async ({ page }) => {
  await openGame(page);
  // From above, over the strip between the avenue and the lane: asphalt, without red tiles.
  await look(page, [-450, 1412, 60], [-450, 1380, 59.5]);
  expect(await painted(page, [0.35, 0.3, 0.3, 0.35], [0, 28, 0.35])).toBeLessThan(0.004);
});
