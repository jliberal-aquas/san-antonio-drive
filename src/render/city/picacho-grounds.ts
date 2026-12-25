import { clockwise, densify, nearest, rectangle, type Point } from '../../site/geometry';
import { PICACHO_LINES, SIDEWALK } from '../../site/roads';
import type { World } from '../../site/world';
import type { Registry } from '../registry';
import type { Batch } from './batch';
import { edges } from './facade';
import { Wall, type Paint } from './wall';

/**
 * What lies between the buildings behind El Picacho: a pool, sports courts and
 * the gate of the school. Places are read by eye from the aerial view, shapes
 * and colours from photos: docs/research/picacho.md.
 */
const CONCRETE: Paint = ['concrete', 0xb4aea2];
const WHITE: Paint = ['plaster', 0xf0ede4];
const STONE: Paint = ['stone', 0xb9b0a2];
const IRON: Paint = ['metal', 0x17181a];
const CLAY: Paint = ['tiles', 0xc4a08c];
const LINE: Paint = ['smooth', 0xf2f2ee];
const MESH = 0x9aa4a6;

type Slab = { name: string; x: number; z: number; width: number; depth: number; turn: number };

const POOL: Slab = {
  name: 'Piscina de Trébol Country',
  ...{ x: -50.8, z: -375, width: 17, depth: 9, turn: 60 },
};
/** Floor inside the lines and around them. */
const COURTS: readonly (Slab & { floor: number; edge: number })[] = [
  {
    name: 'Cancha de Trébol Country',
    ...{ x: -81, z: -464, width: 13, depth: 25, turn: 125 },
    floor: 0x56606a,
    edge: 0x4c555c,
  },
  {
    name: 'Cancha de Trébol Hill',
    ...{ x: 87, z: -447, width: 24, depth: 13, turn: 90 },
    floor: 0x6d6964,
    edge: 0x5f5b57,
  },
  {
    name: 'Cancha del colegio',
    ...{ x: 572, z: -1009, width: 32, depth: 18, turn: 65 },
    floor: 0x2f7d5c,
    edge: 0xb0483f,
  },
];

export function buildPicachoGrounds(world: World, batch: Batch, registry: Registry) {
  const pool = slab(POOL, 2.2);
  water(pool);
  registry.add('pool', POOL.name, POOL.x, pool.y, POOL.z, 0.2, { outline: pool.outline });
  for (const court of COURTS) {
    const base = slab(court, 0);
    sheet(base, 0, 0.02, ['smooth', court.edge]);
    sheet(base, 1.4, 0.04, ['smooth', court.floor]);
    lines(base);
    fence(base);
    registry.add('court', court.name, court.x, base.y, court.z, 3, { outline: base.outline });
  }
  schoolGate();

  /** Level floor over the slope, with its retaining wall down to the ground. */
  function slab({ x, z, width, depth, turn }: Slab, rim: number) {
    const heading = (turn * Math.PI) / 180;
    const outline = clockwise(rectangle(x, z, width + rim * 2, depth + rim * 2, heading));
    // Rings from the middle to the edge, so that the hill never comes up through the floor.
    const heights = [0.01, 0.25, 0.5, 0.75, 1].flatMap((part) => {
      const [w, d] = [(width + rim * 2) * part, (depth + rim * 2) * part];
      const ring = densify(rectangle(x, z, w, d, heading), 1.5, true);
      return ring.map(([px, pz]) => world.meshHeight(px, pz));
    });
    const y = Math.max(...heights) + 0.12;
    const drop = y - Math.min(...heights) + 0.6;
    for (const [a, b] of edges(outline)) {
      const wall = new Wall(batch, a, b, y);
      wall.block(CONCRETE, 0, wall.length, -drop, 0, -0.3, 0);
    }
    floor(x, z, y, outline, CONCRETE);
    return { x, z, y, width, depth, heading, outline };
  }

  function floor(x: number, z: number, y: number, outline: Point[], [name, colour]: Paint) {
    // From the last corner to the first, so that it looks up.
    const [a, b, c, d] = outline.map(([px, pz]): [number, number, number] => [px, y, pz]);
    batch
      .at(name, x, z)
      .color(colour)
      .quad(
        a,
        b,
        c,
        d,
        outline.map(([px, pz]) => [px, pz]) as unknown as [
          [number, number],
          [number, number],
          [number, number],
          [number, number],
        ],
      );
  }

  type Base = ReturnType<typeof slab>;

  /** Rectangle on a floor, `inset` metres inside its edge. */
  function sheet(base: Base, inset: number, up: number, paint: Paint) {
    const { x, z, y, width, depth, heading } = base;
    const inner = rectangle(x, z, width - inset * 2, depth - inset * 2, heading);
    floor(x, z, y + up, clockwise(inner), paint);
  }

  function water(base: Base) {
    sheet(base, -0.35, 0.03, ['smooth', 0xe4e8e4]);
    sheet(base, 0, 0.05, ['glass', 0x2f9fae]);
  }

  /** Border, middle line and two areas, painted on the floor. */
  function lines({ x, z, y, width, depth, heading }: Base) {
    const [ux, uz] = [Math.sin(heading), -Math.cos(heading)];
    const [vx, vz] = [Math.cos(heading), Math.sin(heading)];
    const long = width >= depth;
    const [l, s] = [Math.max(width, depth) - 3, Math.min(width, depth) - 3];
    const bar = (along: number, across: number, size: number, wide: number) => {
      const [p, q] = long ? [along, across] : [across, along];
      const [w, d] = long ? [size, wide] : [wide, size];
      const [cx, cz] = [x + ux * p + vx * q, z + uz * p + vz * q];
      floor(x, z, y + 0.06, clockwise(rectangle(cx, cz, w, d, heading)), LINE);
    };
    for (const k of [-1, 1]) {
      bar(0, (k * s) / 2, l, 0.1);
      bar((k * l) / 2, 0, 0.1, s);
      bar(k * (l / 2 - 5.5), 0, 0.1, s * 0.45);
    }
    bar(0, 0, 0.1, s);
  }

  function fence({ y, outline }: Base) {
    for (const [a, b] of edges(outline)) {
      const wall = new Wall(batch, a, b, y);
      wall.railing(MESH, 0, wall.length, 0.1, 2.6, -0.1, 0.3);
      const posts = Math.max(1, Math.round(wall.length / 4));
      for (let i = 0; i <= posts; i++) {
        const u = (i / posts) * (wall.length - 0.1);
        wall.block(['metal', MESH], u, u + 0.1, 0, 2.8, -0.16, -0.06);
      }
    }
  }

  /** White arch with a clay ridge over stone posts, and an iron gate that stands open. */
  function schoolGate() {
    const road = world.network.roads.find(({ id }) => id === PICACHO_LINES.school[2])!;
    const { index } = nearest(road.points, 503, -1043);
    const [a, b] = [road.points[index], road.points[index + 1]];
    const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const y = road.heights[index];
    const half = road.half + SIDEWALK + 0.4;
    const [vx, vz] = [Math.cos(turn), Math.sin(turn)];
    const at = (across: number, along: number): Point => [
      a[0] - vz * across + vx * along,
      a[1] + vx * across + vz * along,
    ];
    const deep = 0.45;
    for (const side of [-1, 1]) {
      const ends = [at(-half - 1, side * deep), at(half + 1, side * deep)] as const;
      const wall = new Wall(batch, ends[0], ends[1], y);
      const outwards = Math.cos(wall.heading - turn) * side > 0;
      arch(outwards ? wall : new Wall(batch, ends[1], ends[0], y), deep * 2);
    }
    for (const side of [1, -1]) {
      const [x, z] = at(side * (half + 0.5), 0);
      registry.add('school-post', 'Columna del colegio', x, y, z, 4.6);
      // Its leaf, folded back along the pavement and seen from both sides.
      const [p, q] = [at(side * (half - 0.05), 0.5), at(side * (half - 0.05), 4)];
      for (const leaf of [new Wall(batch, p, q, y), new Wall(batch, q, p, y)]) {
        for (let u = 0; u < leaf.length; u += 0.14) leaf.face(IRON, u, u + 0.03, 0.25, 2.4);
        for (const v of [0.3, 1.3, 2.3]) leaf.face(IRON, 0, leaf.length, v, v + 0.06);
      }
    }
    registry.add('gate', 'Entrada del colegio', a[0], y, a[1], 5.2);
  }

  function arch(wall: Wall, thick: number) {
    const { length } = wall;
    const [post, steps] = [1, 18];
    for (const u of [0, length - post]) {
      wall.block(STONE, u, u + post, -1.5, 3.7, -thick / 2, 0);
    }
    const rise = (k: number) => 3.4 + Math.sin((k / steps) * Math.PI) * 0.9;
    for (let k = 0; k < steps; k++) {
      const [u0, u1] = [(length * k) / steps, (length * (k + 1)) / steps];
      const [v0, v1] = [rise(k), rise(k + 1)];
      wall.patch(WHITE, [
        [u0, v0, 0.04],
        [u1, v1, 0.04],
        [u1, v1 + 0.95, 0.04],
        [u0, v0 + 0.95, 0.04],
      ]);
      wall.patch(WHITE, [
        [u0, v0, -thick / 2],
        [u1, v1, -thick / 2],
        [u1, v1, 0.04],
        [u0, v0, 0.04],
      ]);
      wall.patch(CLAY, [
        [u0, v0 + 0.9, 0.3],
        [u1, v1 + 0.9, 0.3],
        [u1, v1 + 1.15, -thick / 2],
        [u0, v0 + 1.15, -thick / 2],
      ]);
    }
  }
}
