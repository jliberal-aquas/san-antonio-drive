import { densify, type Point } from '../../site/geometry';
import { KERB, SIDEWALK } from '../../site/roads';
import type { World } from '../../site/world';
import type { Batch } from '../city/batch';
import { beside, type Cut } from '../corner-fill';
import type { Vec } from '../mesh-builder';

const STEP = 1.25;
const KERB_WIDTH = 0.18;

/** One floor for all the car parks, up to their outline and up to the asphalt of the streets. */
export function paveCarParks(world: World, batch: Batch) {
  const { carParks } = world.network;
  const known = new Map<string, Cut>();
  const corner = (column: number, row: number): Cut => {
    const key = `${column},${row}`;
    const seen = known.get(key);
    if (seen) return seen;
    const [x, z] = [column * STEP, row * STEP];
    const depth = carParks.depth(x, z);
    const street = world.network
      .streets(x, z)
      .reduce((low, { margin }) => Math.min(low, margin), Infinity);
    const cut = {
      at: [x, depth > -STEP * 2 ? world.lotHeight(x, z) : 0, z] as Vec,
      margin: Math.min(depth, street),
    };
    known.set(key, cut);
    return cut;
  };
  const laid = new Set<string>();
  for (const { box } of carParks.list) {
    const [c0, c1, r0, r1] = box.map((value) => Math.floor(value / STEP));
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r <= r1; r++) {
        const key = `${c},${r}`;
        if (laid.has(key)) continue;
        laid.add(key);
        const cell = [corner(c, r + 1), corner(c + 1, r + 1), corner(c + 1, r), corner(c, r)];
        const piece = beside(cell, 0, 1);
        const builder = batch.at('asphalt', c * STEP, r * STEP).color(0xb9b8b4);
        for (let i = 1; i < piece.length - 1; i++) {
          const [p, q, s] = [piece[0].at, piece[i].at, piece[i + 1].at];
          const uv = ([x, , z]: Vec): Point => [x, z];
          builder.triangle(p, q, s, uv(p), uv(q), uv(s));
        }
      }
    }
  }
  for (const { ring } of carParks.list) edgeOf(world, batch, ring);
}

/** A low kerb where the car park ends and no street takes over. */
function edgeOf(world: World, batch: Batch, ring: Point[]) {
  const { network } = world;
  const points = densify(ring, 1.5);
  const open = ([x, z]: Point) =>
    network.carParks.depth(x, z) < 0.2 &&
    network.streets(x, z).every(({ margin }) => margin > SIDEWALK + 0.2);
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    if (!open(a) || !open(b)) continue;
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, nz] = [
      ((a[1] - b[1]) / size) * (KERB_WIDTH / 2),
      ((b[0] - a[0]) / size) * (KERB_WIDTH / 2),
    ];
    const at = ([x, z]: Point, side: number, up: number): Vec => [
      x + nx * side,
      world.lotHeight(x, z) + up,
      z + nz * side,
    ];
    const kerb = batch.at('concrete', a[0], a[1]).color(0xb4b0a6);
    kerb.quad(at(a, 1, KERB), at(b, 1, KERB), at(b, -1, KERB), at(a, -1, KERB));
    kerb.quad(at(a, 1, -0.6), at(b, 1, -0.6), at(b, 1, KERB), at(a, 1, KERB));
    kerb.quad(at(b, -1, -0.6), at(a, -1, -0.6), at(a, -1, KERB), at(b, -1, KERB));
  }
}
