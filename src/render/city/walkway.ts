import { SIDEWALK } from '../../site/roads';
import type { World } from '../../site/world';
import type { Row } from './facade';
import type { Paint, Wall } from './wall';

const SLAB: Paint = ['concrete', 0xb3aea2];
/** Up to this height a shop is one step over the ground. */
const STEP = 0.35;
const RISE = 0.17;
const TREAD = 0.28;
const DEEP = 1.9;

/**
 * A raised pavement before the shops that stand over the ground, with its rail and its stairs:
 * without it their doors opened in the middle of a bare wall.
 */
export function walkway(world: World, wall: Wall, row: Row) {
  const width = wall.length / row.length;
  const drop = (u: number, d: number) => {
    const [x, , z] = wall.point(u, 0, d);
    return wall.y - world.surface(x, z, -Infinity).height;
  };
  /** Metres free before the wall, up to the pavement of a street. */
  const room = (u: number) => {
    const [x, , z] = wall.point(u, 0);
    return world.network
      .streets(x, z)
      .reduce((low, { margin }) => Math.min(low, margin - SIDEWALK), Infinity);
  };
  for (let from = 0; from < row.length; from++) {
    if (row[from] === undefined) continue;
    let to = from;
    while (row[to + 1] !== undefined) to++;
    const units = Array.from({ length: to - from + 1 }, (_, i) => {
      const u = (from + i + 0.5) * width;
      return { u, drop: Math.max(drop(u, 1), drop(u, DEEP + 0.1)) };
    });
    const deep = Math.min(DEEP, ...units.map(({ u }) => room(u)));
    const highest = Math.max(...units.map((unit) => unit.drop));
    const [u0, u1] = [from * width, (to + 1) * width];
    from = to;
    if (highest < STEP || deep < 0.8) continue;
    wall.block(SLAB, u0, u1, -highest - 1, -0.02, 0, deep);
    const door = units.reduce((low, unit) => (unit.drop < low.drop ? unit : low));
    const steps = Math.ceil(door.drop / RISE) - 1;
    const fits = steps * TREAD + deep < Math.min(room(door.u), 7);
    const gap = steps > 0 && fits ? 0.8 : 0;
    for (let i = 1; gap && i <= steps; i++) {
      const [near, top] = [deep + (i - 1) * TREAD, -0.02 - i * (door.drop / (steps + 1))];
      wall.block(SLAB, door.u - gap, door.u + gap, -door.drop - 0.6, top, near, near + TREAD);
    }
    for (const { u, drop: high } of units) {
      if (high < 0.5) continue;
      const [a, b] = [u - width / 2, u + width / 2];
      const stretches =
        u === door.u && gap
          ? [
              [a, u - gap],
              [u + gap, b],
            ]
          : [[a, b]];
      for (const [p, q] of stretches)
        if (q - p > 0.2) wall.railing(0x2c3036, p, q, -0.02, 0.95, deep);
    }
  }
}
