import * as THREE from 'three';
import { nearest, type Point } from '../site/geometry';
import { CASTORES_STRIP, isSideStreet, KERB, SIDEWALK, type Road } from '../site/roads';
import { fillCorners, pastEnd } from './corner-fill';
import type { World } from '../site/world';
import { surface } from './materials/surface';
import { MeshBuilder, type Vec } from './mesh-builder';

const PAINT = 0.022;
const KERB_WIDTH = 0.22;
/** A strip narrower than this between two streets is an island. */
const ISLAND = 4;
/** Nor is a stretch of tiles worth less than these metres. */
const SHORT = 14;

type Frame = { x: number; z: number; rx: number; rz: number; s: number };

/** Position and right-hand direction at each point of a road. */
export function frames(
  points: readonly Point[],
  closed: boolean,
  stations: readonly number[],
): Frame[] {
  const last = points.length - 1;
  return points.map(([x, z], i) => {
    const before = i > 0 ? points[i - 1] : closed ? points[last - 1] : points[0];
    const after = i < last ? points[i + 1] : closed ? points[1] : points[last];
    const [dx, dz] = [after[0] - before[0], after[1] - before[1]];
    const size = Math.hypot(dx, dz) || 1;
    return { x, z, rx: -dz / size, rz: dx / size, s: stations[i] };
  });
}

/** Terrain, asphalt, lane paint, kerbs and pavements; `raised` is the concrete between carriageways. */
export function buildGround(world: World): { group: THREE.Group; raised: Point[][] } {
  const group = new THREE.Group();
  group.add(buildTerrain(world));

  const asphalt = new MeshBuilder();
  const white = new MeshBuilder();
  const kerbs = new MeshBuilder();
  const pavement = new MeshBuilder();
  const concrete = new MeshBuilder();
  const { network } = world;
  const height = (x: number, z: number) =>
    network.blend(network.hits(x, z))?.height ?? world.meshHeight(x, z);

  network.roads.forEach((road, order) => {
    const lift = 0.004 + (order % 7) * 0.002;
    const line = frames(road.points, road.closed, road.stations);
    const edge = (frame: Frame, offset: number, up: number): Vec => {
      const [x, z] = [frame.x + frame.rx * offset, frame.z + frame.rz * offset];
      return [x, height(x, z) + up, z];
    };
    const plain = { 1: plainParts(road, line, 1), [-1]: plainParts(road, line, -1) };
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]];
      // The floor of a car park has neither kerbs nor pavements, and it is made elsewhere.
      if ([0, 1].every((t) => network.isAisle({ road, index: i, t }))) continue;
      asphalt.quad(
        edge(a, road.half, lift),
        edge(b, road.half, lift),
        edge(b, -road.half, lift),
        edge(a, -road.half, lift),
        [
          [a.s, road.half],
          [b.s, road.half],
          [b.s, -road.half],
          [a.s, -road.half],
        ],
      );
      for (const side of [1, -1]) {
        if (road.kind === 'avenue' && side === -1) continue;
        if (road.closed && isInner(road, a, side)) continue;
        pavementPiece(road, a, b, side, plain[side as 1 | -1][i]);
      }
    }
    paintRoad(road, line);

    /** How far the outer side of the pavement goes down to reach the ground. */
    function foot(a: Frame, b: Frame, side: number) {
      const gaps = [a, b].map((frame) => {
        const [x, y, z] = edge(frame, (road.half + SIDEWALK + 0.6) * side, 0);
        return y - world.meshHeight(x, z) + 0.4;
      });
      return Math.max(1.6, ...gaps);
    }

    function pavementPiece(owner: Road, a: Frame, b: Frame, side: number, plain: boolean) {
      const middle = (owner.half + SIDEWALK / 2) * side;
      const clear = (frame: Frame, offset: number, room = 0.15) =>
        network
          .hits(
            frame.x + frame.rx * offset,
            frame.z + frame.rz * offset,
            (other) => other !== owner,
          )
          .every((hit) => hit.margin > room);
      if (!clear(a, middle) || !clear(b, middle) || !clear(a, (owner.half + 0.2) * side)) return;
      // Nor may its outer edge lie on the asphalt of a road beside it: a kerb parts them.
      const outer = (owner.half + SIDEWALK) * side;

      if (!clear(a, outer, 0) || !clear(b, outer, 0)) return;
      const face = (builder: MeshBuilder, from: number, to: number, low: number, high: number) => {
        const [p, q, r, t] = [
          edge(a, from * side, low),
          edge(b, from * side, low),
          edge(b, to * side, high),
          edge(a, to * side, high),
        ];
        // The two terracotta tiles run along the middle of the pavement.
        const shift = 1.2 - owner.half - (KERB_WIDTH + SIDEWALK) / 2;
        const uv: [[number, number], [number, number], [number, number], [number, number]] = [
          [from + shift, a.s],
          [from + shift, b.s],
          [to + shift + high - low, b.s],
          [to + shift + high - low, a.s],
        ];
        if (side > 0) builder.quad(q, p, t, r, [uv[1], uv[0], uv[3], uv[2]]);
        else builder.quad(p, q, r, t, uv);
      };
      const { half } = owner;
      face(kerbs, half, half, -0.05, KERB);
      face(kerbs, half, half + KERB_WIDTH, KERB, KERB);
      face(plain ? concrete : pavement, half + KERB_WIDTH, half + SIDEWALK, KERB, KERB);
      face(concrete, half + SIDEWALK, half + SIDEWALK + 0.02, KERB, -foot(a, b, side));
    }
  });

  fillCorners(network, asphalt, concrete, kerbs);

  /**
   * Tiles run along a street. Beside a crossing and on an island all is plain concrete, and so
   * are the few metres of pavement that would remain between two of them.
   */
  function plainParts(road: Road, line: Frame[], side: number): boolean[] {
    const offset = (road.half + SIDEWALK) * side;
    const meets = line.map((frame) =>
      network
        .hits(frame.x + frame.rx * offset, frame.z + frame.rz * offset, (other) => other !== road)
        .some((hit) => hit.margin < ISLAND && !pastEnd(hit) && !network.isAisle(hit)),
    );
    const parts = line.slice(1).map((_, i) => meets[i] || meets[i + 1]);
    for (let from = 0; from < parts.length; from++) {
      if (parts[from]) continue;
      let to = from;
      while (to < parts.length && !parts[to]) to++;
      if (line[to].s - line[from].s < SHORT) parts.fill(true, from, to);
      from = to;
    }
    return parts;
  }

  function isInner(road: Road, frame: Frame, side: number) {
    const cx = road.points.reduce((sum, p) => sum + p[0], 0) / road.points.length;
    const cz = road.points.reduce((sum, p) => sum + p[1], 0) / road.points.length;
    return (cx - frame.x) * frame.rx * side + (cz - frame.z) * frame.rz * side > 0;
  }

  /** Slanted stripes where nobody should drive, between two lanes. */
  function hatch(road: Road, line: Frame[]) {
    const at = (frame: Frame, across: number, along: number): Vec => {
      const x = frame.x + frame.rx * across + frame.rz * along;
      const z = frame.z + frame.rz * across - frame.rx * along;
      return [x, height(x, z) + PAINT, z];
    };
    const wide = road.half * 0.5;
    for (const frame of line.slice(1, -1)) {
      white.quad(
        at(frame, wide, 1.1),
        at(frame, wide, 1.4),
        at(frame, -wide, -1.1),
        at(frame, -wide, -1.4),
      );
    }
  }

  function paintRoad(road: Road, line: Frame[]) {
    if (road.id === CASTORES_STRIP) hatch(road, line);
    if (isSideStreet(road) || road.kind === 'ops') return;
    const stripe = (offset: number, dashed: boolean) => {
      for (let i = 0; i < line.length - 1; i++) {
        const [a, b] = [line[i], line[i + 1]];
        if (dashed && Math.floor(a.s / 4) % 3 !== 0) continue;
        const [x, z] = [(a.x + b.x) / 2 + a.rx * offset, (a.z + b.z) / 2 + a.rz * offset];
        if (network.hits(x, z, (other) => other !== road).some((hit) => hit.margin < 0.3)) continue;
        const at = (frame: Frame, across: number): Vec => {
          const [px, pz] = [frame.x + frame.rx * across, frame.z + frame.rz * across];
          return [px, height(px, pz) + PAINT, pz];
        };
        const w = 0.07;
        white.quad(at(a, offset + w), at(b, offset + w), at(b, offset - w), at(a, offset - w));
      }
    };
    stripe(0, true);
    if (road.kind === 'avenue') {
      stripe(road.half - 0.25, false);
      stripe(-road.half + 0.25, false);
    }
  }

  const raised = buildMedian(world, asphalt, kerbs, concrete);
  buildIslands(world, kerbs, group);
  group.add(
    asphalt.mesh(surface('asphalt-dark', { color: 0xfff0dc, weather: 0.55, normal: 1.2 }), false),
  );
  group.add(white.mesh(surface('plaster', { color: 0xe9e8e0, weather: 0.9, offset: -2 }), false));
  group.add(
    kerbs.mesh(surface('concrete', { color: 0xffc22e, weather: 0.8, side: THREE.DoubleSide })),
  );
  group.add(
    pavement.mesh(surface('pavers', { color: 0xe2dccd, weather: 0.8, normal: 1.8 }), false),
  );
  group.add(
    concrete.mesh(surface('concrete', { color: 0xd3cec3, weather: 0.6, side: THREE.DoubleSide })),
  );
  return { group, raised };
}

/** The strip between both carriageways: raised, or level where traffic crosses. */
function buildMedian(
  world: World,
  asphalt: MeshBuilder,
  kerbs: MeshBuilder,
  concrete: MeshBuilder,
): Point[][] {
  const raised: Point[][] = [];
  const { network } = world;
  const east = network.roads.find((road) => road.id === 'eastbound')!;
  const west = network.roads.find((road) => road.id === 'westbound')!;
  const line = frames(east.points, false, east.stations);
  const cut = (frame: Frame) => {
    const [x, z] = [frame.x - frame.rx * east.half, frame.z - frame.rz * east.half];
    const hit = nearest(west.points, x, z);
    const [a, b] = [west.points[hit.index], west.points[hit.index + 1]];
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [cx, cz] = [a[0] + (b[0] - a[0]) * hit.t, a[1] + (b[1] - a[1]) * hit.t];
    // Inner edge of the westbound carriageway is on its left.
    const [wx, wz] = [
      cx + ((b[1] - a[1]) / size) * west.half,
      cz - ((b[0] - a[0]) / size) * west.half,
    ];
    const [mx, mz] = [(x + wx) / 2, (z + wz) / 2];
    const open =
      network.hits(mx, mz, isSideStreet).some((other) => other.margin < 0.8) ||
      network.hits(mx, mz, (road) => road.kind === 'ring').some((other) => other.margin < 0.5);
    return {
      x,
      z,
      wx,
      wz,
      open,
      gap: Math.hypot(wx - x, wz - z),
      y: east.heights[line.indexOf(frame)],
      s: frame.s,
    };
  };
  const cuts = line.map(cut);
  for (let i = 0; i < cuts.length - 1; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]];
    if (a.gap > 13 || b.gap > 13) continue;
    if (a.open || b.open) {
      asphalt.quad(
        [a.x, a.y + 0.002, a.z],
        [b.x, b.y + 0.002, b.z],
        [b.wx, b.y + 0.002, b.wz],
        [a.wx, a.y + 0.002, a.wz],
        [
          [a.s, 0],
          [b.s, 0],
          [b.s, b.gap],
          [a.s, a.gap],
        ],
      );
      continue;
    }
    const top = (c: typeof a, t: number): Vec => [
      c.x + (c.wx - c.x) * t,
      c.y + KERB,
      c.z + (c.wz - c.z) * t,
    ];
    const low = (c: typeof a, t: number): Vec => [
      c.x + (c.wx - c.x) * t,
      c.y - 0.05,
      c.z + (c.wz - c.z) * t,
    ];
    kerbs.quad(low(a, 0), low(b, 0), top(b, 0), top(a, 0));
    kerbs.quad(low(b, 1), low(a, 1), top(a, 1), top(b, 1));
    const [ea, eb] = [Math.min(0.5, 0.22 / a.gap), Math.min(0.5, 0.22 / b.gap)];
    kerbs.quad(top(a, 0), top(b, 0), top(b, eb), top(a, ea));
    kerbs.quad(top(a, 1 - ea), top(b, 1 - eb), top(b, 1), top(a, 1));
    concrete.quad(top(a, ea), top(b, eb), top(b, 1 - eb), top(a, 1 - ea));
    raised.push([
      [a.x, a.z],
      [b.x, b.z],
      [b.wx, b.wz],
      [a.wx, a.wz],
    ]);
  }
  // Barrier along the closed parts.
  for (const piece of world.medians) {
    for (let i = 0; i < piece.length - 1; i++) {
      const [a, b] = [piece[i], piece[i + 1]];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const foot = ([x, z]: Point) =>
        (network.blend(network.hits(x, z))?.height ?? 0) + KERB - 0.06;
      const [ya, yb] = [foot(a), foot(b)];
      const [rx, rz] = [(-(b[1] - a[1]) / size) * 0.12, ((b[0] - a[0]) / size) * 0.12];
      const at = (end: number, up: number, side: number) => {
        const [p, y] = end ? [b, yb] : [a, ya];
        return [p[0] + rx * side, y + up * 0.62, p[1] + rz * side] as const;
      };
      concrete.quad(at(0, 0, 1), at(1, 0, 1), at(1, 1, 1), at(0, 1, 1));
      concrete.quad(at(1, 0, -1), at(0, 0, -1), at(0, 1, -1), at(1, 1, -1));
      concrete.quad(at(0, 1, 1), at(1, 1, 1), at(1, 1, -1), at(0, 1, -1));
      if (i === 0) concrete.quad(at(0, 0, -1), at(0, 0, 1), at(0, 1, 1), at(0, 1, -1));
      if (i === piece.length - 2)
        concrete.quad(at(1, 0, 1), at(1, 0, -1), at(1, 1, -1), at(1, 1, 1));
    }
  }
  return raised;
}

/** Grass islands inside both roundabouts. */
function buildIslands(world: World, kerbs: MeshBuilder, group: THREE.Group) {
  const grass = new MeshBuilder();
  for (const road of world.network.roads.filter((item) => item.kind === 'ring')) {
    const line = frames(road.points, true, road.stations);
    const cx = road.points.reduce((sum, p) => sum + p[0], 0) / road.points.length;
    const cz = road.points.reduce((sum, p) => sum + p[1], 0) / road.points.length;
    const y = road.heights[0];
    const inner = line.map((frame) => {
      const side = (cx - frame.x) * frame.rx + (cz - frame.z) * frame.rz > 0 ? 1 : -1;
      return [
        frame.x + frame.rx * road.half * side,
        frame.z + frame.rz * road.half * side,
      ] as const;
    });
    const pull = (p: readonly [number, number], t: number): readonly [number, number] => [
      p[0] + (cx - p[0]) * t,
      p[1] + (cz - p[1]) * t,
    ];
    for (let i = 0; i < inner.length - 1; i++) {
      const [a, b] = [inner[i], inner[i + 1]];
      const [c, d] = [pull(a, 0.05), pull(b, 0.05)];
      const top = y + 0.22;
      kerbs.quad(
        [b[0], y - 0.05, b[1]],
        [a[0], y - 0.05, a[1]],
        [a[0], top, a[1]],
        [b[0], top, b[1]],
      );
      kerbs.quad([b[0], top, b[1]], [a[0], top, a[1]], [c[0], top, c[1]], [d[0], top, d[1]]);
      grass.triangle([d[0], top, d[1]], [c[0], top, c[1]], [cx, top + 0.5, cz], d, c, [cx, cz]);
      grass.triangle([c[0], top, c[1]], [d[0], top, d[1]], [cx, top + 0.5, cz], c, d, [cx, cz]);
    }
  }
  group.add(grass.mesh(surface('grass', { weather: 0.5 }), false));
}

function buildTerrain(world: World): THREE.Mesh {
  const { x0, z0, columns, rows, cell, heights } = world.terrain;
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(columns * rows * 3);
  const uvs = new Float32Array(columns * rows * 2);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const i = r * columns + c;
      positions.set([x0 + c * cell, heights[i], z0 + r * cell], i * 3);
      uvs.set([c * cell, r * cell], i * 2);
    }
  }
  const index: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const i = r * columns + c;
      index.push(i, i + columns, i + 1, i + 1, i + columns, i + columns + 1);
    }
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, surface('grass', { weather: 0.3 }));
  mesh.receiveShadow = true;
  return mesh;
}
