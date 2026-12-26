import { KERB, SIDEWALK, type RoadHit, type RoadNetwork } from '../site/roads';
import type { MeshBuilder, Vec } from './mesh-builder';

const STEP = 0.5;
/** The grid is worked in blocks of this many cells, only near the places where roads meet. */
const BLOCK = 4;
const SIZE = STEP * BLOCK;
const TOP = KERB - 0.035;
/** Depth of the painted edge, as on every other kerb. */
const KERB_WIDTH = 0.22;
/** Up to here from the asphalt, a strip between two roads is all kerb. */
const WIDEST = KERB_WIDTH * 2;

/** `bare`: on the street, but past the end of every road there, whose asphalt ends straight. */
type Corner = { at: Vec; margin: number; free: boolean; edge: boolean; bare: boolean };
type Place = {
  margin: number;
  towards: readonly [number, number];
  enclosed: boolean;
  bare: boolean;
};

export const pastEnd = ({ road, index, t }: RoadHit) =>
  !road.closed && ((index === 0 && t === 0) || (index === road.points.length - 2 && t === 1));

function towards({ road, index, t }: RoadHit, x: number, z: number): readonly [number, number] {
  const [from, to] = [road.points[index], road.points[index + 1]];
  const [dx, dz] = [from[0] + (to[0] - from[0]) * t - x, from[1] + (to[1] - from[1]) * t - z];
  const size = Math.hypot(dx, dz) || 1;
  return [dx / size, dz / size];
}

/** Where two roads are near: how far the asphalt is, and whether the place lies between them. */
function meeting(network: RoadNetwork, x: number, z: number, reach: number): Place | null {
  const hits = network
    .streets(x, z)
    .filter(({ margin }) => margin <= reach)
    .sort((a, b) => a.margin - b.margin);
  // Between the carriageways of the avenue there is a median, with its own shape.
  if (hits.length < 2 || hits.every(({ road }) => road.kind === 'avenue')) return null;
  const [a, ...others] = hits.map((hit) => towards(hit, x, z));
  return {
    margin: hits[0].margin,
    towards: a,
    enclosed: others.some((b) => a[0] * b[0] + a[1] * b[1] < -0.2),
    bare: hits[0].margin < 0 && hits.every((hit) => hit.margin >= 0 || pastEnd(hit)),
  };
}

/** Blocks of the grid beside a road where another road is near. */
function meetingBlocks(network: RoadNetwork): Set<string> {
  const blocks = new Set<string>();
  for (const { points, half } of network.roads) {
    for (let i = 1; i < points.length; i++) {
      const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
      const length = Math.hypot(bx - ax, bz - az);
      if (length === 0) continue;
      const pieces = Math.ceil(length / SIZE);
      for (let k = 0; k <= pieces; k++) {
        for (const side of [1, -1]) {
          const offset = ((half + SIDEWALK / 2) * side) / length;
          const x = ax + ((bx - ax) * k) / pieces - (bz - az) * offset;
          const z = az + ((bz - az) * k) / pieces + (bx - ax) * offset;
          if (!meeting(network, x, z, SIDEWALK * 2)) continue;
          const [column, row] = [Math.floor(x / SIZE), Math.floor(z / SIZE)];
          for (let c = -1; c <= 1; c++) {
            for (let r = -1; r <= 1; r++) blocks.add(`${column + c},${row + r}`);
          }
        }
      }
    }
  }
  return blocks;
}

/** A level piece with any number of sides. */
function flat(builder: MeshBuilder, piece: readonly Cut[]) {
  const uv = ([x, , z]: Vec): [number, number] => [x, z];
  for (let i = 1; i < piece.length - 1; i += 2) {
    const [a, b, c] = [piece[0].at, piece[i].at, piece[i + 1].at];
    const d = piece[i + 2]?.at ?? c;
    builder.quad(a, b, c, d, [uv(a), uv(b), uv(c), uv(d)]);
  }
}

export type Cut = Pick<Corner, 'at' | 'margin'>;

/** The part of a piece at more than `limit` metres from the asphalt, or at less. */
export function beside(piece: readonly Cut[], limit: number, side: 1 | -1): Cut[] {
  return piece.flatMap((from, i) => {
    const to = piece[(i + 1) % piece.length];
    const [p, q] = [(from.margin - limit) * side, (to.margin - limit) * side];
    const kept = p >= 0 ? [from] : [];
    if (p >= 0 === q >= 0) return kept;
    const t = p / (p - q);
    const mix = (axis: 0 | 1 | 2) => from.at[axis] + (to.at[axis] - from.at[axis]) * t;
    return [...kept, { at: [mix(0), mix(1), mix(2)] as Vec, margin: limit }];
  });
}

/**
 * Between the pavements of two roads that meet, where none of them reaches: a kerb and its top,
 * and the asphalt before it.
 */
export function fillCorners(
  network: RoadNetwork,
  asphalt: MeshBuilder,
  concrete: MeshBuilder,
  kerbs: MeshBuilder,
) {
  const height = (x: number, z: number) => network.blend(network.hits(x, z))!.height;
  const known = new Map<string, Corner | null>();
  const corner = (column: number, row: number): Corner | null => {
    const key = `${column},${row}`;
    const seen = known.get(key);
    if (seen !== undefined) return seen;
    const [x, z] = [column * STEP, row * STEP];
    // The middle of an island is filled too: grass there would lie in a hole.
    const place = meeting(network, x, z, SIDEWALK + 4.3);
    let answer: Corner | null = null;
    if (place && (place.enclosed || place.margin <= SIDEWALK + 1.8)) {
      const { margin, enclosed, bare } = place;
      const beyond = enclosed ? 0 : Math.max(0, margin - SIDEWALK);
      // The outer edge follows the pavement, and not the grid.
      const [px, pz] = [x + place.towards[0] * beyond, z + place.towards[1] * beyond];
      answer = {
        at: [px, height(px, pz) + TOP, pz],
        margin,
        free: margin > 0 && beyond === 0,
        edge: beyond > 0,
        bare,
      };
    }
    known.set(key, answer);
    return answer;
  };
  for (const key of meetingBlocks(network)) {
    const [column, row] = key.split(',').map((value) => Number(value) * BLOCK);
    for (let k = 0; k < BLOCK ** 2; k++) {
      const [c, r] = [column + (k % BLOCK), row + Math.floor(k / BLOCK)];
      const cell = [corner(c, r + 1), corner(c + 1, r + 1), corner(c + 1, r), corner(c, r)];
      if (!cell.every((item) => item !== null)) continue;
      if (cell.some(({ bare }) => bare)) {
        const level = cell.map(({ at: [x, y, z], margin }) => ({
          at: [x, y - TOP + 0.002, z] as Vec,
          margin,
        }));
        flat(asphalt, beside(level, 0, -1));
      }
      if (!cell.some(({ free }) => free)) continue;
      const raised = beside(cell, 0, 1);
      // Where both kerbs touch, nothing remains between them.
      const narrow = cell.every(({ free, margin }) => (free || margin <= 0) && margin < WIDEST);
      flat(kerbs, narrow ? raised : beside(raised, KERB_WIDTH, -1));
      if (!narrow) flat(concrete, beside(raised, KERB_WIDTH, 1));
      raised.forEach((from, i) => {
        const to = raised[(i + 1) % raised.length];
        if (from.margin !== 0 || to.margin !== 0) return;
        const low = ([x, y, z]: Vec): Vec => [x, y - TOP - 0.05, z];
        kerbs.quad(low(from.at), low(to.at), to.at, from.at);
      });
      cell.forEach((from, i) => {
        const to = cell[(i + 1) % 4];
        if (!from.edge || !to.edge) return;
        const low = (at: Vec): Vec => [at[0], at[1] - 1.6, at[2]];
        concrete.quad(low(from.at), low(to.at), to.at, from.at);
      });
    }
  }
}
