import * as THREE from 'three';
import { random, type Point } from '../../site/geometry';
import { isCentre, settle, shopsIn } from '../../site/shops';
import type { World } from '../../site/world';
import type { Vec } from '../mesh-builder';
import { chance, type WindowKind } from './atlas';
import type { Batch } from './batch';
import { Wall, type Paint } from './wall';

export type Look = {
  wall: Paint;
  /** Second colour: stripes, piers and panels. */
  accent?: Paint;
  /** Deep parts: slots and the back of balconies. */
  shade?: Paint;
  /** Inside of the sunken balconies, when it is not the colour of the wall. */
  recess?: Paint;
  parapet?: Paint;
  /** Horizontal line at each floor. */
  band?: number;
  windows: readonly WindowKind[];
  floor: number;
};

/**
 * A storey-high facade is written as a row of bays:
 * `_` blank, `w` window, `W` wide window, `n` small window, `R` projecting rib,
 * `s` recessed dark slot, `B` projecting faceted balcony, `b` balcony with
 * railing, `L` recessed balcony, `k` accent pier, `K` accent bay with window,
 * `g` glazing from floor to floor, `P` small projecting window box.
 */
const WIDTHS: Record<string, number> = {
  _: 2.4,
  w: 2.5,
  W: 3.4,
  n: 1.5,
  R: 2.6,
  s: 1.3,
  B: 4.4,
  b: 3.4,
  L: 3.4,
  k: 1.1,
  K: 2.6,
  g: 2.6,
  P: 3,
};

export function layBays(pattern: string, length: number): { kind: string; u: number; w: number }[] {
  const natural = (bays: string) => [...bays].reduce((sum, kind) => sum + WIDTHS[kind], 0);
  let bays = pattern.repeat(Math.max(1, Math.round(length / natural(pattern))));
  while (bays.length > 1 && length / natural(bays) < 0.7) bays = bays.slice(0, -1);
  if (length < 1.4) bays = '_';
  const scale = length / natural(bays);
  let u = 0;
  return [...bays].map((kind) => {
    const w = WIDTHS[kind] * scale;
    u += w;
    return { kind, u: u - w, w };
  });
}

const SILL: Paint = ['concrete', 0xb4afa3];

/** Under a window: the sill that throws the rain off the wall. */
function sill(wall: Wall, u0: number, u1: number, v: number, d = 0) {
  wall.block(SILL, u0 - 0.07, u1 + 0.07, v - 0.07, v, d - 0.02, d + 0.08);
}

/** Draw `floors` storeys of a pattern on a wall, starting at height `base`. */
export function facade(
  wall: Wall,
  pattern: string,
  look: Look,
  floors: number,
  base: number,
  next: () => number,
  overShops = false,
) {
  const height = floors * look.floor;
  const accent = look.accent ?? look.wall;
  const shade = look.shade ?? ['plaster', 0x4a4a48];
  const pick = () => look.windows[Math.floor(next() * look.windows.length)];
  const tint = () => new THREE.Color().setScalar(0.72 + next() * 0.42).getHex();

  const opening = (
    paint: Paint,
    u0: number,
    u1: number,
    width: number,
    low: number,
    tall: number,
    d = 0,
    depth = 0.16,
  ) => {
    const middle = (u0 + u1) / 2;
    const [w0, w1] = [middle - width / 2, middle + width / 2];
    wall.face(paint, u0, w0, base, base + height, d);
    wall.face(paint, w1, u1, base, base + height, d);
    for (let f = 0; f < floors; f++) {
      const v = base + f * look.floor;
      const next0 = f === floors - 1 ? v + look.floor : v + look.floor + low;
      if (f === 0) wall.face(paint, w0, w1, v, v + low, d);
      wall.face(paint, w0, w1, v + low + tall, next0, d);
      wall.reveal(paint, w0, w1, v + low, v + low + tall, d - depth, d);
      wall.window(pick(), w0, w1, v + low, v + low + tall, d - depth, tint());
      sill(wall, w0, w1, v + low, d);
      // Some rooms have their air conditioner under the window.
      const luck = chance(...wall.point(w0, v));
      if (luck < 0.09 && low > 0.8 && width > 1)
        wall.block(
          ['metal', 0xd4d3cc],
          w0 + 0.1,
          w0 + 0.9,
          v + low - 0.72,
          v + low - 0.18,
          d,
          d + 0.3,
        );
    }
  };

  const bays = layBays(pattern, wall.length);
  // The rain of the roof comes down by a pipe at the end of the wall, never before a shop.
  if (!overShops && '_wWn'.includes(bays[bays.length - 1].kind) && wall.length > 7) {
    const u = wall.length - 0.3;
    wall.block(['metal', 0x8f8d86], u, u + 0.1, 0.1, base + height, 0.02, 0.12);
  }
  for (const { kind, u, w } of bays) {
    const [u0, u1] = [u, u + w];
    const top = base + height;
    switch (kind) {
      case '_':
        wall.face(look.wall, u0, u1, base, top);
        break;
      case 'k':
        wall.block(accent, u0, u1, base, top, 0, 0.14);
        break;
      case 'R':
        wall.block(look.wall, u0, u1, base, top + 0.6, -0.4, 0.8);
        break;
      case 'w':
        opening(look.wall, u0, u1, w * 0.58, 1, 1.25);
        break;
      case 'W':
        opening(look.wall, u0, u1, w * 0.72, 0.9, 1.4);
        break;
      case 'n':
        opening(look.wall, u0, u1, Math.min(0.75, w * 0.5), 1.35, 0.75);
        break;
      case 'K':
        opening(accent, u0, u1, w * 0.62, 0.95, 1.3, 0.1);
        break;
      case 's': {
        wall.reveal(shade, u0, u1, base, top, -0.7);
        for (let f = 0; f < floors; f++) {
          const v = base + f * look.floor;
          wall.face(shade, u0, u1, v, v + 1, -0.7);
          wall.window(pick(), u0, u1, v + 1, v + 2.3, -0.7, tint());
          wall.face(shade, u0, u1, v + 2.3, v + look.floor, -0.7);
        }
        break;
      }
      case 'g':
        for (let f = 0; f < floors; f++) {
          const v = base + f * look.floor;
          wall.window('pane', u0, u1, v + 0.25, v + look.floor, 0, tint());
          wall.face(accent, u0, u1, v, v + 0.25, 0.02);
        }
        break;
      case 'P':
        wall.face(accent, u0, u1, base, top, -0.3);
        wall.reveal(accent, u0, u1, base, top, -0.3);
        for (let f = 0; f < floors; f++) {
          const v = base + f * look.floor;
          const [w0, w1] = [u0 + w * 0.15, u1 - w * 0.15];
          wall.block(['concrete', 0x8d8a80], w0, w1, v + 0.85, v + 0.97, -0.3, 0.2);
          wall.window(pick(), w0, w1, v + 0.97, v + 2.15, -0.2, tint());
          wall.railing(0x1b1c1d, w0, w1, v + 0.97, 1.1, 0.16, 0.22);
          if (next() < 0.45)
            wall.block(['grass', 0xffffff], w0, w1, v + 0.95, v + 1.2 + next() * 0.2, -0.1, 0.12);
        }
        break;
      case 'B':
        for (let f = 0; f < floors; f++) facetedBalcony(u0, u1, base + f * look.floor);
        wall.face(shade, u0, u1, top - 0.2, top);
        break;
      case 'b':
      case 'L': {
        const inner = (kind === 'L' && look.recess) || look.wall;
        const out = kind === 'b' ? 1.1 : 0;
        const back = kind === 'b' ? 0 : -1.3;
        if (kind === 'L') wall.reveal(inner, u0, u1, base, top, back);
        for (let f = 0; f < floors; f++) {
          const v = base + f * look.floor;
          wall.face(inner, u0, u1, v, v + 0.1, back);
          wall.window(
            next() < 0.7 ? 'curtain' : 'sliding',
            u0 + 0.3,
            u1 - 0.3,
            v + 0.1,
            v + 2.25,
            back,
            tint(),
          );
          wall.face(inner, u0, u0 + 0.3, v, v + look.floor, back);
          wall.face(inner, u1 - 0.3, u1, v, v + look.floor, back);
          wall.face(inner, u0, u1, v + 2.25, v + look.floor, back);
          wall.block(look.parapet ?? look.wall, u0, u1, v - 0.15, v + 0.05, back, out + 0.05);
          wall.railing(0x26282a, u0 + 0.05, u1 - 0.05, v + 0.05, 0.95, out, 0.2);
        }
        break;
      }
    }
  }
  if (look.band !== undefined) {
    for (let f = 0; f <= floors; f++) {
      const v = base + f * look.floor;
      wall.block(['plaster', look.band], 0, wall.length, v - 0.09, v + 0.09, 0, 0.1);
    }
  }

  /** Parapet and ribbon window over three faces, like the living rooms of OPS. */
  function facetedBalcony(u0: number, u1: number, v: number) {
    const cut = (u1 - u0) * 0.24;
    const out = 1.25;
    const plan: readonly (readonly [number, number])[] = [
      [u0, 0],
      [u0 + cut, out],
      [u1 - cut, out],
      [u1, 0],
    ];
    const parapet = look.parapet ?? look.wall;
    const kind = pick();
    const rust = next() < 0.07;
    for (let i = 0; i < 3; i++) {
      const [[a, da], [b, db]] = [plan[i], plan[i + 1]];
      const sheet = (paint: Paint, low: number, high: number, extra = 0): Paint => {
        wall.patch(paint, [
          [a, v + low, da + extra],
          [b, v + low, db + extra],
          [b, v + high, db + extra],
          [a, v + high, da + extra],
        ] as [Vec, Vec, Vec, Vec]);
        return paint;
      };
      sheet(rust ? ['plaster', 0x7a4a34] : parapet, 0, 1.02, 0.04);
      sheet(shade, look.floor - 0.42, look.floor, 0);
      const pane = new Wall(
        wall.batch,
        [wall.point(a, 0, da)[0], wall.point(a, 0, da)[2]],
        [wall.point(b, 0, db)[0], wall.point(b, 0, db)[2]],
        wall.y,
      );
      pane.window(kind, 0, pane.length, v + 1.02, v + look.floor - 0.42, 0, tint());
      wall.windows++;
    }
    for (const [level, up] of [
      [v + 1.02, true],
      [v, false],
    ] as const) {
      const ring = plan.map(([u, d]): Vec => [u, level, d + (d ? 0.04 : 0)]);
      const corners = (up ? ring : [ring[3], ring[2], ring[1], ring[0]]) as [Vec, Vec, Vec, Vec];
      wall.patch(['concrete', 0x8f887a], corners);
    }
    if (next() < 0.12)
      wall.block(
        ['metal', 0xd8d8d2],
        u0 + cut + 0.3,
        u0 + cut + 1.2,
        v + 0.25,
        v + 0.85,
        out,
        out + 0.35,
      );
  }
}

/** Whether the ground before a wall leaves the windows of a shop in sight, by metres along it. */
const inSight = (world: World, wall: Wall) => (u: number) => {
  const ground = (d: number) => {
    const [x, , z] = wall.point(u, 0, d);
    return world.surface(x, z, -Infinity).height - wall.y;
  };
  // Somebody who stands at seven metres sees the glass almost from its foot.
  const [low, eye] = [0.35, Math.max(0, ground(7)) + 1.5];
  // Nor is there a shop one floor over the ground: nobody could go in.
  return (
    ground(1.5) > -2.2 && [1, 2, 3, 4, 5, 6].every((d) => ground(d) < low + ((eye - low) * d) / 7)
  );
};

/** What each unit of a row of shops sells: null when nobody knows, and undefined for no unit. */
export type Row = readonly (string | null | undefined)[];

/** Units in a row of shops, unless the wall marks another pace. */
const unitsOf = (wall: Wall) => Math.max(1, Math.round(wall.length / 4.6));

/** Who is in each unit of the walls of a building that have shops. */
export function rowsOf(
  world: World,
  building: number,
  walls: readonly Wall[],
  units: (wall: Wall) => number = unitsOf,
): Map<Wall, Row> {
  const places = walls.flatMap((wall) => {
    const count = units(wall);
    const seen = inSight(world, wall);
    return Array.from({ length: count }, (_, i) => {
      const u = ((i + 0.5) * wall.length) / count;
      const [x, , z] = wall.point(u, 0);
      return { wall, at: [x, z] as Point, seen: seen(u) };
    });
  });
  const open = places.filter(({ seen }) => seen);
  const trades = settle(
    shopsIn(building),
    open.map(({ at }) => at),
  );
  const vacant = isCentre(building) ? null : undefined;
  const rows = new Map<Wall, (string | null | undefined)[]>(walls.map((wall) => [wall, []]));
  for (const place of places)
    rows.get(place.wall)!.push(place.seen ? (trades[open.indexOf(place)] ?? vacant) : undefined);
  return rows;
}

export type Base = 'shops' | 'parking' | 'plain' | 'blank';

/** Ground floor between heights 0 and `height`. */
export function groundFloor(
  wall: Wall,
  kind: Base,
  look: Look,
  height: number,
  next: () => number,
  { row = [], pairs = false }: { row?: Row; pairs?: boolean } = {},
) {
  const { length } = wall;
  if (kind === 'blank' || length < 3) {
    wall.face(look.wall, 0, length, 0, height);
    return;
  }
  /** A stretch of wall with a door or a window. */
  const room = (u0: number, u1: number, isDoor: boolean, back = 0) => {
    const [low, high] = isDoor ? [0, 2.2] : [1, 2.25];
    const half = isDoor ? 0.75 : 0.8;
    const middle = (u0 + u1) / 2;
    wall.face(look.wall, u0, middle - half, 0, height, back);
    wall.face(look.wall, middle + half, u1, 0, height, back);
    wall.face(look.wall, middle - half, middle + half, 0, low, back);
    wall.face(look.wall, middle - half, middle + half, high, height, back);
    wall.reveal(look.wall, middle - half, middle + half, low, high, back - 0.14, back);
    wall.window(
      isDoor ? 'door' : look.windows[0],
      middle - half,
      middle + half,
      low,
      high,
      back - 0.14,
    );
    if (!isDoor) sill(wall, middle - half, middle + half, low, back);
    // A course of cement keeps the splashes off the paint.
    const foot = (from: number, to: number) =>
      wall.block(['concrete', 0x9f9b90], from, to, 0, 0.32, back, back + 0.035);
    if (isDoor) {
      foot(u0, middle - half);
      foot(middle + half, u1);
    } else foot(u0, u1);
  };
  if (kind === 'plain') {
    const count = Math.max(1, Math.round(length / 4));
    const w = length / count;
    const door = Math.floor(next() * count);
    for (let i = 0; i < count; i++) room(i * w, (i + 1) * w, i === door);
    return;
  }
  if (kind === 'parking') {
    const concrete: Paint = ['concrete', 0xb9b2a4];
    const levels = Math.max(1, Math.round(height / 3));
    const step = height / levels;
    wall.face(['concrete', 0x2b2a29], 0, length, 0, height, -2.4);
    for (let i = 0; i < levels; i++) {
      wall.block(concrete, 0, length, i * step - 0.15, i * step + 0.75, -2.4, 0.05);
    }
    wall.block(concrete, 0, length, height - 0.35, height, -2.4, 0.05);
    const columns = Math.max(1, Math.round(length / 5));
    for (let i = 0; i <= columns; i++) {
      const u = 0.3 + ((length - 0.6) * i) / columns;
      wall.block(concrete, u - 0.3, u + 0.3, 0, height, -0.5, 0.02);
    }
    return;
  }
  // Shops: glazing or roller shutters under a board and a thin canopy.
  const w = length / row.length;
  // Under a low ceiling the glass gives way to the board.
  const glass = Math.min(2.6, height - 0.85);
  const pier: Paint = look.accent ?? look.wall;
  row.forEach((trade, i) => {
    const [u0, u1] = [i * w, (i + 1) * w];
    if (trade === undefined) {
      room(u0, u1, false);
      return;
    }
    // The last shop has a pier at its other side too: without it the row ended in a gap.
    const closing = row[i + 1] === undefined || (pairs && i % 2 === 1);
    const end = closing ? u1 - 0.35 : u1;
    wall.block(pier, u0, u0 + 0.35, 0, height, -0.5, 0.03);
    if (end < u1) wall.block(pier, end, u1, 0, height, -0.5, 0.03);
    wall.face(look.wall, u0, u1, glass, height, 0);
    wall.patch(look.wall, [
      [u0, glass, -0.4],
      [u1, glass, -0.4],
      [u1, glass, 0],
      [u0, glass, 0],
    ]);
    // The threshold: without it one looks down, between the wall and the glass, at the grass below.
    wall.block(['concrete', 0xb3aea2], u0, u1, -0.02, 0.05, -0.4, 0.02);
    if (trade)
      wall.sign(trade, u0 + 0.5, end - 0.15, glass + 0.15, Math.min(3.5, height - 0.1), 0.16);
    wall.shop(trade, next() < 0.7 ? 'door' : 'window', u0 + 0.35, end, 0.05, glass, -0.4);
  });
  wall.block(['concrete', 0xa7a49c], 0, length, height - 0.02, height + 0.2, 0, 1.3);
}

/** Flat cap over any outline, with triangles that look up. */
export function cap(batch: Batch, paint: Paint, outline: readonly Point[], y: number) {
  const contour = outline.map(([x, z]) => new THREE.Vector2(x, z));
  const [ox, oz] = outline[0];
  const builder = batch.at(paint[0], ox, oz).color(paint[1]);
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    const [a, b, c] = [outline[i], outline[j], outline[k]];
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const [p, q] = cross > 0 ? [c, b] : [b, c];
    builder.triangle([a[0], y, a[1]], [p[0], y, p[1]], [q[0], y, q[1]], a, p, q);
  }
}

export const edges = (outline: readonly Point[]) =>
  outline.map((point, i) => [point, outline[(i + 1) % outline.length]] as const);

/** Flat roof: slab, parapet with its inner face, lift room, tanks and antennas. */
export function flatRoof(
  batch: Batch,
  outline: readonly Point[],
  y: number,
  look: Look,
  next: () => number,
  options: { parapet?: number; rooms?: number; roof?: Paint } = {},
) {
  const parapet = options.parapet ?? 0.9;
  const paint = look.parapet ?? look.wall;
  cap(batch, options.roof ?? ['concrete', 0x9b978d], outline, y);
  for (const [a, b] of edges(outline)) {
    const wall = new Wall(batch, a, b, y);
    wall.block(paint, 0, wall.length, 0, parapet, -0.2, 0.06);
    const inner = new Wall(batch, b, a, y);
    inner.face(paint, 0, inner.length, 0, parapet, -0.2);
  }
  const [cx, cz] = centroid(outline);
  const [a, b] = longest(outline);
  const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const rooms = options.rooms ?? 1;
  for (let i = 0; i < rooms; i++) {
    const [ox, oz] = [cx + (next() - 0.5) * 4 * i, cz + (next() - 0.5) * 4 * i];
    const tall = i === 0 ? 3.4 : 2;
    batch
      .at(look.wall[0], ox, oz)
      .color(look.wall[1])
      .box(ox, y, oz, i === 0 ? 6.5 : 3, tall, i === 0 ? 4.5 : 2.6, heading);
    batch
      .at('concrete', ox, oz)
      .color(0xa9a59b)
      .box(ox, y + tall, oz, i === 0 ? 7 : 3.4, 0.2, i === 0 ? 5 : 3, heading);
    for (let k = 0; k < 2; k++) {
      const [mx, mz] = [ox + (next() - 0.5) * 5, oz + (next() - 0.5) * 3];
      const mast = batch.at('metal', ox, oz).color(0x9a9d9f);
      const up = 2 + next() * 2;
      mast.box(mx, y + tall, mz, 0.05, up, 0.05);
      for (let c = 0; c < 3; c++)
        mast.box(mx, y + tall + up - 0.15 - c * 0.3, mz, 0.9 - c * 0.2, 0.03, 0.03, next() * 3);
    }
  }
}

export const centroid = (outline: readonly Point[]): Point => [
  outline.reduce((sum, point) => sum + point[0], 0) / outline.length,
  outline.reduce((sum, point) => sum + point[1], 0) / outline.length,
];

export function longest(outline: readonly Point[]): readonly [Point, Point] {
  return edges(outline).reduce((best, edge) =>
    Math.hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1]) >
    Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1])
      ? edge
      : best,
  );
}

/** With more corners than this, one ridge cannot cover a building: its roof is drawn almost flat. */
const CORNERS = 8;

/** Pitched roof with a ridge along the longest side and eaves that overhang. */
export function pitchedRoof(
  batch: Batch,
  paint: Paint,
  outline: readonly Point[],
  y: number,
  rise: number,
) {
  if (outline.length > CORNERS) {
    cap(batch, paint, outline, y + 0.3);
    for (const [p, q] of edges(outline)) {
      const wall = new Wall(batch, p, q, y);
      wall.block(paint, 0, wall.length, -0.2, 0.32, -0.2, 0.5);
    }
    return;
  }
  const [cx, cz] = centroid(outline);
  const [a, b] = longest(outline);
  const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uz] = [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
  const along = outline.map(([x, z]) => (x - cx) * ux + (z - cz) * uz);
  const across = outline.map(([x, z]) => -(x - cx) * uz + (z - cz) * ux);
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  const ridge = Math.max(0, (span(along) - span(across)) / 2);
  const tops: Vec[] = [-1, 1].map((k) => [cx + ux * ridge * k, y + rise, cz + uz * ridge * k]);
  const eaves = outline.map(([x, z]): Vec => {
    const far = Math.hypot(x - cx, z - cz) || 1;
    return [x + ((x - cx) / far) * 0.8, y - 0.25, z + ((z - cz) / far) * 0.8];
  });
  const topOf = (i: number) => tops[along[i] < 0 ? 0 : 1];
  const builder = batch.at(paint[0], cx, cz).color(paint[1]);
  outline.forEach((_, i) => {
    const j = (i + 1) % outline.length;
    const [p, q, r, s] = [eaves[i], eaves[j], topOf(j), topOf(i)];
    const width = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const up = Math.hypot(rise, span(across) / 2);
    if (r === s) builder.triangle(p, q, r, [0, 0], [width, 0], [width / 2, up]);
    else
      builder.quad(p, q, r, s, [
        [0, 0],
        [width, 0],
        [width - up * 0.5, up],
        [up * 0.5, up],
      ]);
  });
  batch.at('plaster', cx, cz);
  for (const [p, q] of edges(outline)) {
    const wall = new Wall(batch, p, q, y);
    wall.block(['plaster', 0xcfc8ba], 0, wall.length, -0.4, -0.2, 0, 0.6);
  }
}

/** Repeatable variation for each building. */
export const variation = (id: number) => random(id % 2147483647);
