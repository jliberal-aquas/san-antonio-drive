import { clockwise, type Point } from '../../site/geometry';
import type { World } from '../../site/world';
import type { Registry } from '../registry';
import type { Batch } from './batch';
import { centroid, edges } from './facade';
import { Wall, type Paint } from './wall';

/** OpenStreetMap areas: the outlines are measured, the heights estimated from a photo. */
const PLANT = 820001725;
const COURT = 820001643;
const CONCRETE: Paint = ['smooth', 0xb6afa5];
const DARK: Paint = ['smooth', 0x24272a];
const SHEET: Paint = ['smooth', 0xf3f4f2];
const STEEL = 0xb9c0c2;

/** Beside the junction: a grid of beams over the tanks, and a court under a white roof. */
export function buildOpsGrounds(world: World, batch: Batch, registry: Registry) {
  const area = (id: number) => {
    const found = world.data.areas.find((item) => item.id === id)!;
    return clockwise(found.points as Point[]);
  };
  plant(area(PLANT));
  court(area(COURT));

  function plant(outline: Point[]) {
    const [cx, cz] = centroid(outline);
    const y = Math.max(...outline.map(([x, z]) => world.meshHeight(x, z))) + 0.35;
    const [a, b, c, d] = square(outline);
    const pit = new Wall(batch, a, b, y);
    pit.batch
      .at(DARK[0], cx, cz)
      .color(DARK[1])
      .quad(
        ...([a, b, c, d].map(([x, z]) => [x, y - 0.3, z]) as unknown as [
          [number, number, number],
          [number, number, number],
          [number, number, number],
          [number, number, number],
        ]),
      );
    for (const [p, q] of edges([a, b, c, d])) {
      const wall = new Wall(batch, p, q, y);
      wall.block(CONCRETE, 0, wall.length, -3, 0.45, -0.35, 0);
      wall.face(CONCRETE, 0, wall.length, -0.3, 0.45, -0.36);
    }
    const beam = (from: Point, to: Point, wide: number, top: number) => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const turn = Math.atan2(to[1] - from[1], to[0] - from[0]);
      batch
        .at(CONCRETE[0], cx, cz)
        .color(CONCRETE[1])
        .box((from[0] + to[0]) / 2, y + top - 0.4, (from[1] + to[1]) / 2, length, 0.4, wide, turn);
    };
    const mix = (p: Point, q: Point, t: number): Point => [
      p[0] + (q[0] - p[0]) * t,
      p[1] + (q[1] - p[1]) * t,
    ];
    for (let i = 1; i < 4; i++) beam(mix(a, b, i / 4), mix(d, c, i / 4), 0.35, 0.45);
    for (let i = 1; i < 11; i++) beam(mix(a, d, i / 11), mix(b, c, i / 11), 0.22, 0.4);
    registry.add('ops-plant', 'Planta de tratamiento OPS', cx, y, cz, 0.45, { outline });
  }

  function court(outline: Point[]) {
    const [cx, cz] = centroid(outline);
    const y = Math.max(...outline.map(([x, z]) => world.meshHeight(x, z))) + 0.1;
    const [a, b, c, d] = square(outline);
    batch
      .at('asphalt', cx, cz)
      .color(0x7f9486)
      .quad([a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [d[0], y, d[1]]);
    const middle = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const [eave, ridge] = [y + 6.4, y + 8.1];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) > Math.hypot(c[0] - b[0], c[1] - b[1]);
    const [p, q, r, s] = long ? [a, b, c, d] : [b, c, d, a];
    const [near, far] = [middle(s, p), middle(q, r)];
    const roof = batch.at(SHEET[0], cx, cz).color(SHEET[1]);
    const size = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const deep = Math.hypot(near[0] - p[0], near[1] - p[1]);
    const uv = [
      [0, 0],
      [size, 0],
      [size, deep],
      [0, deep],
    ] as const;
    const up = ([x, z]: Point, h: number) => [x, h, z] as [number, number, number];
    roof.quad(up(p, eave), up(q, eave), up(far, ridge), up(near, ridge), uv);
    roof.quad(up(r, eave), up(s, eave), up(near, ridge), up(far, ridge), uv);
    // The same sheets from below, where the player drives by.
    roof.color(0x9a9d9b);
    roof.quad(
      up(near, ridge - 0.06),
      up(far, ridge - 0.06),
      up(q, eave - 0.06),
      up(p, eave - 0.06),
      uv,
    );
    roof.quad(
      up(far, ridge - 0.06),
      up(near, ridge - 0.06),
      up(s, eave - 0.06),
      up(r, eave - 0.06),
      uv,
    );
    for (const [from, to] of edges([a, b, c, d])) {
      const wall = new Wall(batch, from, to, y);
      wall.block(['smooth', 0x8f5f52], 0, wall.length, -3, 0.9, -0.2, 0);
      wall.railing(STEEL, 0, wall.length, 0.9, 2.4, -0.1, 0.3);
      const posts = Math.max(1, Math.round(wall.length / 5.5));
      for (let i = 0; i <= posts; i++) {
        const u = (i / posts) * (wall.length - 0.22);
        wall.block(['metal', STEEL], u, u + 0.22, 0, 6.35, -0.3, -0.08);
      }
      wall.block(['metal', STEEL], 0, wall.length, 6.1, 6.38, -0.3, -0.1);
    }
    registry.add('ops-court', 'Cancha deportiva OPS', cx, y, cz, 8.1, { outline });
  }
}

/** The four corners of an outline that is almost a rectangle. */
function square(outline: readonly Point[]): [Point, Point, Point, Point] {
  const corners = [...outline];
  while (corners.length > 4) {
    const bend = corners.map((point, i) => {
      const before = corners[(i + corners.length - 1) % corners.length];
      const after = corners[(i + 1) % corners.length];
      return Math.abs(
        (point[0] - before[0]) * (after[1] - before[1]) -
          (point[1] - before[1]) * (after[0] - before[0]),
      );
    });
    corners.splice(bend.indexOf(Math.min(...bend)), 1);
  }
  return corners as [Point, Point, Point, Point];
}
