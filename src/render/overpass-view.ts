import * as THREE from 'three';
import { OVERPASS } from '../site/roads';
import type { World } from '../site/world';
import { frames } from './ground-view';
import { plain, surface } from './materials/surface';
import { MeshBuilder, type Vec } from './mesh-builder';
import type { Registry } from './registry';
import { board, signMaterial } from './signs';

/** One narrow deck with a lane each way, as seen in the 2024 and 2026 videos. */
export function buildOverpass(world: World, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const { deck, deckGround } = world.network;
  const line = frames(deck.points, false, deck.stations);
  const total = deck.stations[deck.stations.length - 1];
  const { half, thickness, solid } = OVERPASS;

  const road = new MeshBuilder();
  const paint = new MeshBuilder();
  const fascia = new MeshBuilder();
  const steel = new MeshBuilder();
  const walls = new MeshBuilder();
  const stripes = new MeshBuilder();
  const rails = new MeshBuilder();
  const reflectors = new MeshBuilder();

  const at = (i: number, across: number, up: number): Vec => {
    const f = line[i];
    return [f.x + f.rx * across, deck.heights[i] + up, f.z + f.rz * across];
  };
  const foot = (i: number, across: number): Vec => {
    const f = line[i];
    return [f.x + f.rx * across, deckGround[i] - 0.3, f.z + f.rz * across];
  };
  const raised = (i: number) => deck.heights[i] - deckGround[i];
  const isSolid = (s: number) => s < solid || s > total - solid;
  const palette = [0x2f66b0, 0x1d2c55, 0x3d8f4e, 0x1c1d1f, 0xe0a81c];

  for (let i = 0; i < line.length - 1; i++) {
    const j = i + 1;
    const [s, e] = [line[i].s, line[j].s];
    if (raised(i) < 0.02 && raised(j) < 0.02) continue;
    road.quad(at(i, half, 0.03), at(j, half, 0.03), at(j, -half, 0.03), at(i, -half, 0.03), [
      [s, half],
      [e, half],
      [e, -half],
      [s, -half],
    ]);
    for (const offset of [-0.12, 0.12, half - 0.55, -half + 0.55]) {
      const w = 0.055;
      paint.quad(
        at(i, offset + w, 0.045),
        at(j, offset + w, 0.045),
        at(j, offset - w, 0.045),
        at(i, offset - w, 0.045),
      );
    }
    for (const side of [1, -1]) {
      const edge = half * side;
      const outer = (half + 0.12) * side;
      const face = (builder: MeshBuilder, across: number, low: number, high: number) => {
        const [a, b, c, d] = [
          at(i, across, low),
          at(j, across, low),
          at(j, across, high),
          at(i, across, high),
        ];
        const uv = [
          [s, low],
          [e, low],
          [e, high],
          [s, high],
        ] as const;
        if (side > 0) builder.quad(a, b, c, d, [uv[0], uv[1], uv[2], uv[3]]);
        else builder.quad(b, a, d, c, [uv[1], uv[0], uv[3], uv[2]]);
      };
      const open = !isSolid((s + e) / 2);
      const up = Math.min(1, raised(i) / 0.5);
      if (open) face(fascia, outer, -thickness * 0.75, 0.32);
      else {
        // Closed ramp: a wall down to the street, painted with diagonal stripes near both ends.
        const low = [foot(i, outer), foot(j, outer)];
        const high = [at(i, outer, 0.32 * up), at(j, outer, 0.32)];
        const near = Math.min(s, total - s) < 62;
        const builder = near ? stripes : walls;
        if (near) builder.color(palette[Math.floor(s / 4) % palette.length]);
        if (side > 0) builder.quad(low[0], low[1], high[1], high[0]);
        else builder.quad(low[1], low[0], high[0], high[1]);
      }
      fascia.color(0xffffff);
      if (side > 0)
        fascia.quad(
          at(i, edge - 0.1, 0.32),
          at(j, edge - 0.1, 0.32),
          at(j, outer, 0.32),
          at(i, outer, 0.32),
        );
      else
        fascia.quad(
          at(j, edge + 0.1, 0.32),
          at(i, edge + 0.1, 0.32),
          at(i, outer, 0.32),
          at(j, outer, 0.32),
        );
      face(rails, (half - 0.12) * side, 0, 0.32);
      const [x, z] = [(line[i].x + line[j].x) / 2, (line[i].z + line[j].z) / 2];
      const [ox, oz] = [line[i].rx * (half - 0.1) * side, line[i].rz * (half - 0.1) * side];
      const middle = (deck.heights[i] + deck.heights[j]) / 2;
      const heading = Math.atan2(line[j].z - line[i].z, line[j].x - line[i].x);
      const size = e - s;
      if (raised(i) > 0.3) {
        for (const level of [0.42, 0.66, 0.9])
          rails.box(x + ox, middle + level, z + oz, size, 0.13, 0.07, heading);
        rails.box(line[i].x + ox, deck.heights[i] + 0.3, line[i].z + oz, 0.12, 0.75, 0.12, heading);
        reflectors.color(i % 2 ? 0xd4231c : 0xf5f5f0);
        reflectors.box(
          line[i].x + ox * 0.985,
          deck.heights[i] + 0.67,
          line[i].z + oz * 0.985,
          0.16,
          0.1,
          0.05,
          heading,
        );
      }
    }
    if (!isSolid((s + e) / 2)) {
      const [x, z] = [(line[i].x + line[j].x) / 2, (line[i].z + line[j].z) / 2];
      const heading = Math.atan2(line[j].z - line[i].z, line[j].x - line[i].x);
      const middle = (deck.heights[i] + deck.heights[j]) / 2;
      steel.quad(at(i, -half, -0.25), at(j, -half, -0.25), at(j, half, -0.25), at(i, half, -0.25));
      for (const across of [-3, -1, 1, 3]) {
        steel.box(
          x + line[i].rx * across,
          middle - 1.45,
          z + line[i].rz * across,
          e - s,
          1.2,
          0.16,
          heading,
        );
        steel.box(
          x + line[i].rx * across,
          middle - 1.5,
          z + line[i].rz * across,
          e - s,
          0.08,
          0.5,
          heading,
        );
      }
      // Fine joints of the painted edge.
      if (i % 3 === 0)
        for (const side of [1, -1])
          steel.box(
            line[i].x + line[i].rx * (half + 0.12) * side,
            deck.heights[i] - thickness * 0.75,
            line[i].z + line[i].rz * (half + 0.12) * side,
            0.03,
            thickness * 0.75 + 0.3,
            0.02,
            heading,
          );
      if (i % 2) steel.box(x, middle - 1.1, z, 0.14, 0.5, 6, heading);
    }
  }
  // Closing walls where the ramps end and the open spans begin.
  for (const pier of world.piers) buildPier(pier.x, pier.z, pier.y, pier.top, pier.heading);
  for (const s of [solid, total - solid]) {
    const i = deck.stations.findIndex((station) => station >= s);
    const f = line[i];
    const heading = Math.atan2(f.rz, f.rx);
    walls.box(f.x, deckGround[i] - 0.3, f.z, half * 2 + 0.2, raised(i) + 0.2, 0.5, heading);
  }

  function buildPier(x: number, z: number, y: number, top: number, heading: number) {
    const cap = top - 1.5;
    walls.box(x, y - 0.4, z, 1.5, cap - y - 0.5, 1.7, heading);
    const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
    const p = (along: number, up: number, across: number): Vec => [
      x + ux * along - uz * across,
      up,
      z + uz * along + ux * across,
    ];
    const [low, high] = [cap - 1.1, cap];
    const ring = (along: number, up: number, across: number) => [
      p(-along, up, across),
      p(along, up, across),
      p(along, up, -across),
      p(-along, up, -across),
    ];
    const [a, b] = [ring(0.75, low, 0.85), ring(0.85, high, 3.7)];
    for (let k = 0; k < 4; k++) walls.quad(a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]);
    walls.quad(b[0], b[1], b[2], b[3]);
    registry.add('pier', 'Columna del elevado', x, y, z, cap - y);
  }

  group.add(
    road.mesh(surface('asphalt-dark', { weather: 0.35, offset: -1 })),
    paint.mesh(surface('plaster', { color: 0xe9e8e0, weather: 0.7, offset: -3 }), false),
    fascia.mesh(surface('concrete', { color: 0x92979b, weather: 0.5, side: THREE.DoubleSide })),
    steel.mesh(plain(0x2a2c30, 0.8, 0.2)),
    walls.mesh(surface('concrete', { color: 0xb5a78f, weather: 0.9, side: THREE.DoubleSide })),
    stripes.mesh(surface('plaster', { vertexColors: true, weather: 0.6, side: THREE.DoubleSide })),
    rails.mesh(surface('plaster', { color: 0xf0b01c, weather: 0.6, side: THREE.DoubleSide })),
    reflectors.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }), false),
  );
  for (const [s, turn] of [
    [22, 0],
    [total - 22, Math.PI],
  ] as const)
    group.add(buildGantry(s, turn));

  /** Height control at both ramps. The 2.60 m limit is legible in the 2024 video. */
  function buildGantry(s: number, turn: number) {
    const i = deck.stations.findIndex((station) => station >= s);
    const f = line[i];
    const frame = new MeshBuilder();
    const across = Math.atan2(f.rz, f.rx);
    const y = deck.heights[i];
    for (const side of [1, -1])
      frame.box(f.x + f.rx * 4 * side, y, f.z + f.rz * 4 * side, 0.25, 3.7, 0.25, across);
    frame.box(f.x, y + 2.75, f.z, 8.2, 0.22, 0.25, across);
    frame.box(f.x, y + 3.6, f.z, 8.2, 0.12, 0.2, across);
    const result = new THREE.Group();
    result.add(frame.mesh(surface('plaster', { color: 0xf0b01c })));
    const facing = Math.atan2(-f.rx, f.rz) + Math.PI + turn;
    const [dx, dz] = [Math.cos(facing) * 0.16, Math.sin(facing) * 0.16];
    const panel = signMaterial([{ text: 'ATENCIÓN', color: '#c8201a' }, 'CONTROL DE ALTURA'], {
      width: 5,
      height: 0.62,
      background: '#f0b01c',
      color: '#15191c',
    });
    result.add(board(panel, f.x + dx, y + 2.98, f.z + dz, 5, 0.62, facing));
    const limit = signMaterial(['2,60 m'], {
      width: 0.7,
      height: 0.6,
      background: '#f4f2ea',
      color: '#15191c',
      border: '#c8201a',
    });
    for (const side of [1, -1]) {
      result.add(
        board(
          limit,
          f.x + dx + f.rx * 3.1 * side,
          y + 2.98,
          f.z + dz + f.rz * 3.1 * side,
          0.7,
          0.62,
          facing,
        ),
      );
    }
    return result;
  }

  const centre = Math.floor(line.length / 2);
  registry.add(
    'overpass',
    deck.name,
    line[centre].x,
    deck.heights[centre],
    line[centre].z,
    raised(centre),
  );
  return group;
}
