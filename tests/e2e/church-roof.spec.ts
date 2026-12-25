import { expect, test } from '@playwright/test';
import { look, openInHighQuality, painted } from '../support/picture';

const CLAY = [5, 28, 0.35] as const;

test('from above, the clay roof covers the church and not the garden beside it', async ({
  page,
}) => {
  await openInHighQuality(page, '&start=pueblo');
  await look(page, [1294, 1480, 103], [1294, 1400, 102]);
  expect(await painted(page, [0.42, 0.4, 0.12, 0.2], CLAY)).toBeGreaterThan(0.7);
  // Grass between the church and Calle Bolívar.
  expect(await painted(page, [0.34, 0.54, 0.03, 0.1], CLAY)).toBeLessThan(0.1);
});
