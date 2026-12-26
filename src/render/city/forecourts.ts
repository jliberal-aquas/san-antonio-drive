import type { Point } from '../../site/geometry';
import { smoothstep } from '../../site/geometry';
import { KERB, SIDEWALK } from '../../site/roads';
import type { World } from '../../site/world';
import { beside, type Cut } from '../corner-fill';
import type { Vec } from '../mesh-builder';
import type { Batch } from './batch';

const STEP = 1.25;
/** Metres of floor to each side of the middle of a shop. */
const HALF = 4.8;
/** And some more beside a pavement: at a corner the floor meets that of the other street. */
const FLARE = 3;
/** Metres of floor before a shop that no street passes. */
const APRON = 4;
/** Up to these metres of a pavement, the floor reaches it. */
const FAR = 14;
/** A shop higher than this over the ground opens on a gallery. */
const GALLERY = 2.4;

type Front = { x: number; y: number; z: number; ux: number; uz: number; reach: number };

/**
 * Concrete floor between the shops and the pavement, where their doors opened on the grass.
 * Returns the outline of each piece, so that nothing is planted on it.
 */
export function paveFronts(world: World, batch: Batch): Point[][] {
  const { network } = world;
  const street = (x: number, z: number) =>
    network.streets(x, z).reduce((low, { margin }) => Math.min(low, margin - SIDEWALK), Infinity);
  const fronts = batch.shops.flatMap(({ x, y, z, heading }): Front[] => {
    const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
    if (y - world.meshHeight(x + ux * 1.5, z + uz * 1.5) > GALLERY) return [];
    const room = street(x, z);
    return [{ x, y, z, ux, uz, reach: room < FAR ? room + 3 : APRON }];
  });
  const corners = ({ x, z, ux, uz, reach }: Front, back: number, half = HALF): Point[] =>
    [
      [-half, back],
      [half, back],
      [half, reach],
      [-half, reach],
    ].map(([u, d]) => [x + ux * d - uz * u, z + uz * d + ux * u]);

  const near = new Map<string, Front[]>();
  for (const front of fronts) {
    const points = corners(front, -0.6, HALF + FLARE);
    const [xs, zs] = [0, 1].map((axis) => points.map((point) => point[axis] / STEP));
    for (let c = Math.floor(Math.min(...xs)); c <= Math.max(...xs); c++) {
      for (let r = Math.floor(Math.min(...zs)); r <= Math.max(...zs); r++) {
        const key = `${c},${r}`;
        const list = near.get(key);
        if (list) list.push(front);
        else near.set(key, [front]);
      }
    }
  }
  /** Metres inside the floor of one shop: below zero, out of it. */
  const depth = ({ x, y, z, ux, uz, reach }: Front, px: number, pz: number, free: number) => {
    const d = (px - x) * ux + (pz - z) * uz;
    const u = Math.abs(-(px - x) * uz + (pz - z) * ux);
    // A mound beside the building stays as it is.
    const level = 1 - smoothstep(0, 0.4, world.meshHeight(px, pz) - y);
    const half = HALF - 0.8 + (FLARE * (1 - smoothstep(1, 4, free)) + 0.8) * level;
    return Math.min(half - u, d + 0.6, reach - d);
  };
  const corner = (column: number, row: number, list: readonly Front[]): Cut => {
    const [x, z] = [column * STEP, row * STEP];
    const free = street(x, z);
    // It goes a little under the pavement, whose tiles stay whole.
    const kerb = KERB * (1 - smoothstep(0, 3, free)) - 0.07 * (1 - smoothstep(0, 1.2, free));
    return {
      at: [x, world.lotHeight(x, z) + 0.012 + kerb, z],
      margin: Math.min(
        Math.max(...list.map((front) => depth(front, x, z, free))),
        free + 0.5,
        -network.carParks.depth(x, z),
      ),
    };
  };
  for (const [key, list] of near) {
    const [c, r] = key.split(',').map(Number);
    const cell = [
      corner(c, r + 1, list),
      corner(c + 1, r + 1, list),
      corner(c + 1, r, list),
      corner(c, r, list),
    ];
    const piece = beside(cell, 0, 1);
    const builder = batch.at('concrete', c * STEP, r * STEP).color(0xbdb8ac);
    const uv = ([x, , z]: Vec): Point => [x, z];
    for (let i = 1; i < piece.length - 1; i++) {
      const [p, q, s] = [piece[0].at, piece[i].at, piece[i + 1].at];
      builder.triangle(p, q, s, uv(p), uv(q), uv(s));
    }
  }
  sills(world, batch);
  return fronts.map((front) => corners(front, 0));
}

/** Concrete at the foot of a shutter or a glass that stands behind the face of its wall. */
function sills(world: World, batch: Batch) {
  for (const { x, y, z, heading, width, recess } of batch.shops) {
    if (recess === 0) continue;
    const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
    const pieces = Math.ceil(width / 0.4);
    const at = (i: number, d: number): Vec => {
      const u = (i / pieces - 0.5) * width;
      const [px, pz] = [x + ux * d - uz * u, z + uz * d + ux * u];
      return [px, world.meshHeight(px, pz) + 0.05, pz];
    };
    const paint = batch.at('concrete', x, z).color(0xbdb8ac);
    for (let i = 0; i < pieces; i++) {
      const piece = [at(i, recess), at(i, 0), at(i + 1, 0), at(i + 1, recess)] as const;
      // Under the floor of the shop nobody sees the ground.
      if (piece.every(([, high]) => high < y)) continue;
      paint.quad(piece[0], piece[1], piece[2], piece[3]);
    }
  }
}
