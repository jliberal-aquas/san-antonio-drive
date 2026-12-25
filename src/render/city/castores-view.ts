import * as THREE from 'three';
import { nearest } from '../../site/geometry';
import type { Building } from '../../site/buildings';
import { CASTORES_LINES, SIDEWALK } from '../../site/roads';
import type { World } from '../../site/world';
import type { Registry } from '../registry';
import type { Batch } from './batch';
import { centroid, edges, flatRoof, pitchedRoof, variation } from './facade';
import { COVERS } from './styles';
import { board, signMaterial } from '../signs';
import { Wall, type Paint } from './wall';

/**
 * Los Castores. The outlines are measured; the look follows the few public
 * photos: white stucco, clay tiles, arched windows, black grilles and stone
 * plinths. Which house has which detail is estimated.
 */
const STUCCO = [0xf0ece2, 0xe6e2d8, 0xf1efe9, 0xe9dcc0, 0xeadfcf, 0xe7c7b0];
const TRIM: Paint = ['plaster', 0xf6f3ec];
const IRON = 0x1b1b1d;
const STONE: Paint = ['stone', 0xb9b0a2];
const GROUND = 2.9;
const UPPER = 2.75;
/** Mapped gate of the estate. */
const LOS_ARCOS = 3110246924;

/** Houses farther than this from every street that I can drive have plain walls. */
const CLOSE = 45;

export const isCastoresHouse = ({ outline, use }: Building) => {
  const [x, z] = centroid(outline);
  return (use === undefined || use === 'house') && x < -320 && x > -800 && z > 80 && z < 300;
};

/** Whether I pass near enough to see its door, its bars and its balcony. */
export const isClose = (world: World, { outline }: Building) => {
  const [x, z] = centroid(outline);
  return world.network.roads.some(
    ({ kind, points }) => kind !== 'street' && nearest(points, x, z).distance < CLOSE,
  );
};

export function buildHouse(
  world: World,
  batch: Batch,
  building: Building,
  registry: Registry,
  kinds: readonly string[] = ['building', 'castores-house'],
) {
  const { outline, y, id } = building;
  const next = variation(id);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const [cx, cz] = centroid(outline);
  const stucco: Paint = ['plaster', pick(STUCCO)];
  const clay = pick([0xc4aa9c, 0xb8a79c, 0xd0b4a2, 0xa89a92, 0xc9b7a6]);
  const guess = next() < 0.8 ? 2 : 1;
  const floors = building.roof ? Math.min(3, building.levels ?? guess) : guess;
  const top = GROUND + (floors - 1) * UPPER;
  const street = facing(world, cx, cz);
  const foot = world.footing(outline, y);
  let windows = 0;
  for (const [a, b] of edges(outline)) {
    const wall = new Wall(batch, a, b, y);
    wall.face(STONE, 0, wall.length, -foot, 0.65, 0.05);
    wall.patch(STONE, [
      [0, 0.65, 0.05],
      [wall.length, 0.65, 0.05],
      [wall.length, 0.65, 0],
      [0, 0.65, 0],
    ]);
    wall.face(stucco, 0, wall.length, 0.65, top);
    if (floors > 1) wall.block(TRIM, 0, wall.length, GROUND - 0.1, GROUND + 0.06, 0, 0.07);
    const front = Math.cos(wall.heading - street) > 0.7;
    if (front && wall.length > 5.5) facade(wall);
    else plain(wall);
    windows += wall.windows;
  }
  const cover = building.roof ? COVERS[building.roof] : { pitched: true, paint: ['tiles', clay] };
  const rise = cover.pitched ? 1.3 + next() * 0.7 : 0.5;
  const paint = cover.paint as Paint;
  if (cover.pitched) pitchedRoof(batch, paint, outline, y + top, rise);
  else {
    const look = { wall: stucco, windows: ['dark'], floor: UPPER } as const;
    flatRoof(batch, outline, y + top, look, next, { parapet: rise, rooms: 0, roof: paint });
  }
  const height = top + rise;
  // A building like any other, and a house of its estate.
  for (const kind of kinds)
    registry.add(kind, String(id), cx, y, cz, height, { floors, windows, outline, foot });

  /** Garage, door under a small roof, arched window and a balcony with iron bars. */
  function facade(wall: Wall) {
    const { length } = wall;
    const mirrored = next() < 0.5;
    const at = (u: number, w: number) => (mirrored ? length - u - w : u);
    const garage = Math.min(3, length * 0.42);
    opening(
      wall,
      'shutter',
      at(0.5, garage),
      garage,
      0.05,
      2.35,
      pick([0xffffff, 0x8a6448, 0xc9c5ba]),
    );
    const door = at(garage + 1, 1);
    opening(wall, 'glassdoor', door, 1, 0.05, 2.2, 0x9a6b4a);
    canopy(wall, door - 0.45, door + 1.45, 2.4);
    if (length > garage + 4.2) {
      const w = Math.min(1.5, length - garage - 3);
      arch(wall, at(length - w - 0.7, w), w, 0.95, 2);
    }
    if (floors < 2) return;
    const span = Math.min(garage + 0.7, length - 0.4);
    const balcony = at(0.2, span);
    const floor = GROUND + 0.06;
    wall.block(TRIM, balcony, balcony + span, floor - 0.16, floor + 0.04, 0, 1.15);
    wall.railing(IRON, balcony, balcony + span, floor + 0.04, 0.95, 1.12, 0.13);
    for (const u of [balcony, balcony + span - 0.05])
      wall.block(['metal', IRON], u, u + 0.05, floor + 0.94, floor + 0.99, 0, 1.12);
    opening(wall, 'dark', balcony + span / 2 - 0.9, 1.8, floor + 0.05, floor + 2.15, 0xffffff);
    const free = length - span - 0.6;
    if (free > 1.8) {
      const w = Math.min(1.4, free - 0.6);
      const u = at(span + 0.3 + (free - w) / 2, w);
      arch(wall, u, w, GROUND + 0.9, GROUND + 1.8);
    }
  }

  function plain(wall: Wall) {
    const count = Math.floor(wall.length / 3.6);
    const step = wall.length / Math.max(1, count);
    for (let floor = 0; floor < floors; floor++) {
      for (let i = 0; i < count; i++) {
        if (next() < 0.3) continue;
        const u = (i + 0.5) * step - 0.6;
        const v = floor * GROUND + 0.95;
        opening(wall, pick(['dark', 'curtain', 'louvre'] as const), u, 1.2, v, v + 1.15, 0xffffff);
        grille(wall, u, 1.2, v, v + 1.15);
      }
    }
  }

  function opening(
    wall: Wall,
    kind: Parameters<Wall['window']>[0],
    u: number,
    w: number,
    v0: number,
    v1: number,
    tint: number,
  ) {
    // Doors go down through the stone plinth.
    wall.window(kind, u, u + w, v0, v1, v0 < 0.5 ? 0.06 : 0.012, tint);
    const rim = 0.12;
    wall.block(TRIM, u - rim, u, v0, v1 + rim, 0, 0.09);
    wall.block(TRIM, u + w, u + w + rim, v0, v1 + rim, 0, 0.09);
    wall.block(TRIM, u, u + w, v1, v1 + rim, 0, 0.09);
    if (v0 > 0.5) wall.block(TRIM, u - rim - 0.05, u + w + rim + 0.05, v0 - 0.09, v0, 0, 0.16);
  }

  /** Window with a round top, white surround and black bars. */
  function arch(wall: Wall, u: number, w: number, v0: number, v1: number) {
    const [middle, r] = [u + w / 2, w / 2];
    wall.window('dark', u, u + w, v0, v1, 0.012);
    const steps = 10;
    const on = (k: number, radius: number, d: number): [number, number, number] => {
      const turn = (k / steps) * Math.PI;
      return [middle + Math.cos(turn) * radius, v1 + Math.sin(turn) * radius * 0.8, d];
    };
    for (let k = 0; k < steps; k++) {
      const hub: [number, number, number] = [middle, v1, 0.012];
      wall.patch(['glass', 0x2b3135], [hub, on(k, r, 0.012), on(k + 1, r, 0.012), hub]);
      wall.patch(TRIM, [
        on(k, r, 0.09),
        on(k, r + 0.13, 0.09),
        on(k + 1, r + 0.13, 0.09),
        on(k + 1, r, 0.09),
      ]);
      wall.patch(TRIM, [
        on(k, r + 0.13, 0.09),
        on(k, r + 0.13, 0),
        on(k + 1, r + 0.13, 0),
        on(k + 1, r + 0.13, 0.09),
      ]);
    }
    wall.block(TRIM, u - 0.13, u, v0, v1, 0, 0.09);
    wall.block(TRIM, u + w, u + w + 0.13, v0, v1, 0, 0.09);
    wall.block(TRIM, u - 0.2, u + w + 0.2, v0 - 0.1, v0, 0, 0.18);
    grille(wall, u, w, v0, v1 + r * 0.55);
  }

  function grille(wall: Wall, u: number, w: number, v0: number, v1: number) {
    const bars = Math.round(w / 0.15);
    const iron: Paint = ['metal', IRON];
    for (let i = 0; i <= bars; i++) {
      const at = u + (w * i) / bars;
      wall.face(iron, at - 0.011, at + 0.011, v0, v1, 0.13);
    }
    for (const v of [v0 + 0.08, (v0 + v1) / 2, v1 - 0.08])
      wall.face(iron, u, u + w, v - 0.015, v + 0.015, 0.135);
  }

  function canopy(wall: Wall, u0: number, u1: number, v: number) {
    wall.patch(
      ['tiles', clay],
      [
        [u0, v, 1],
        [u1, v, 1],
        [u1, v + 0.5, 0],
        [u0, v + 0.5, 0],
      ],
    );
    wall.block(TRIM, u0, u1, v - 0.09, v, 0, 0.98);
  }
}

/** Direction from a place to the nearest street of the zone. */
function facing(world: World, x: number, z: number) {
  let best = { distance: Infinity, turn: 0 };
  for (const road of world.network.roads) {
    if (road.kind !== 'zone' && road.kind !== 'street') continue;
    const { distance, index, t } = nearest(road.points, x, z);
    if (distance >= best.distance) continue;
    const [a, b] = [road.points[index], road.points[index + 1]];
    const turn = Math.atan2(a[1] + (b[1] - a[1]) * t - z, a[0] + (b[0] - a[0]) * t - x);
    best = { distance, turn };
  }
  return best.turn;
}

const BRICK: Paint = ['brick', 0xc48b74];
const GREEN: Paint = ['sheet', 0x4f7a5c];
const WHITE: Paint = ['concrete', 0xefeee9];
const CREAM: Paint = ['plaster', 0xeee8da];

/**
 * "Los Arcos": its place is measured. A photo from afar shows a low brick
 * gatehouse with dark green roofs; the arch over both lanes is estimated.
 */
export function buildCastoresGate(world: World, batch: Batch, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const { points } = world.data.areas.find((item) => item.id === LOS_ARCOS)!;
  const road = (id: string) => world.network.roads.find((item) => item.id === id)!;
  const [lane, entry] = [road(CASTORES_LINES.exit), road(CASTORES_LINES.entry)];
  const [gx, gz] = points[0];
  const { index } = nearest(lane.points, gx, gz);
  const [a, b] = [lane.points[index], lane.points[index + 1]];
  const turn = Math.atan2(a[1] - b[1], a[0] - b[0]);
  const [ux, uz] = [Math.cos(turn), Math.sin(turn)];
  const near = nearest(entry.points, gx, gz);
  const [p, q] = [entry.points[near.index], entry.points[near.index + 1]];
  const other = [p[0] + (q[0] - p[0]) * near.t, p[1] + (q[1] - p[1]) * near.t];
  const [cx, cz] = [(gx + other[0]) / 2, (gz + other[1]) / 2];
  const half = Math.hypot(gx - other[0], gz - other[1]) / 2 + lane.half + SIDEWALK + 0.3;
  const y = world.surface(cx, cz, -Infinity).height;
  // Seen from inside and from outside, each side from its own left to its own right.
  const at = (across: number, along: number): [number, number] => [
    cx - uz * across + ux * along,
    cz + ux * across + uz * along,
  ];
  const [thick, wide] = [0.8, half + 1.1];
  const faces = [
    new Wall(batch, at(-wide, thick), at(wide, thick), y),
    new Wall(batch, at(wide, -thick), at(-wide, -thick), y),
  ].map((wall) =>
    Math.cos(wall.heading - Math.atan2(wall.a[1] - cz, wall.a[0] - cx)) > 0
      ? wall
      : new Wall(batch, wall.b, wall.a, y),
  );
  for (const wall of faces) {
    const { length } = wall;
    const [low, high, steps] = [4, 6.1, 22];
    for (const u of [0, length - 1.1]) {
      wall.face(BRICK, u, u + 1.1, -2, high);
      wall.block(STONE, u - 0.1, u + 1.2, -2, 0.7, -0.1, 0.1);
    }
    const under = (k: number) => {
      const t = (k / steps) * 2 - 1;
      return [1.1 + ((length - 2.2) * k) / steps, low + 1 * Math.sqrt(1 - t * t)] as const;
    };
    for (let k = 0; k < steps; k++) {
      const [[u0, v0], [u1, v1]] = [under(k), under(k + 1)];
      wall.patch(CREAM, [
        [u0, v0, 0],
        [u1, v1, 0],
        [u1, high, 0],
        [u0, high, 0],
      ]);
      wall.patch(BRICK, [
        [u0, v0 - 0.02, 0.06],
        [u1, v1 - 0.02, 0.06],
        [u1, v1 + 0.28, 0.06],
        [u0, v0 + 0.28, 0.06],
      ]);
      wall.patch(CREAM, [
        [u0, v0, -thick],
        [u1, v1, -thick],
        [u1, v1, 0.06],
        [u0, v0, 0.06],
      ]);
    }
    // Inner side of each post, and its half of the roof.
    for (const [u, flip] of [
      [1.1, true],
      [length - 1.1, false],
    ] as const) {
      const [d0, d1] = flip ? [0, -thick] : [-thick, 0];
      wall.patch(BRICK, [
        [u, -2, d0],
        [u, -2, d1],
        [u, low, d1],
        [u, low, d0],
      ]);
    }
    // Seen from above: a flat white slab, about 6 m deep.
    wall.block(WHITE, -0.6, length + 0.6, high - 0.1, high + 0.25, -thick, 2.2);
    const [x, up, z] = wall.point(length / 2, high - 0.8, 0.07);
    const text = signMaterial(['LOS CASTORES'], {
      width: 5.2,
      height: 0.6,
      background: '#eee8da',
      color: '#2f4a38',
    });
    group.add(board(text, x, up, z, 5.2, 0.6, wall.heading));
  }
  for (const edge of [half, -half]) {
    const [x, z] = at(edge, 0);
    registry.add('gate-post', 'Columna del portal', x, y, z, 6.1);
  }
  // Guard booth beside the lane that enters, with its arm raised.
  const side = Math.sign((other[0] - cx) * -uz + (other[1] - cz) * ux) || 1;
  const booth = at(side * (wide + 1.9), 0);
  const box = [
    [-1.6, -1.3],
    [1.6, -1.3],
    [1.6, 1.3],
    [-1.6, 1.3],
  ].map(([along, across]): [number, number] => [
    booth[0] + ux * along - uz * across,
    booth[1] + uz * along + ux * across,
  ]);
  for (const [from, to] of edges(box.reverse() as [number, number][])) {
    const wall = new Wall(batch, from, to, y);
    wall.face(BRICK, 0, wall.length, -2, 2.6);
    wall.window('dark', 0.5, wall.length - 0.5, 1.05, 2.1, 0.015);
  }
  pitchedRoof(batch, GREEN, box, y + 2.6, 1.1);
  registry.add('booth', 'Caseta de Los Castores', booth[0], y, booth[1], 3.7);
  for (const [across, tilt] of [
    [side * (half - 0.9), -side],
    [-side * (half - 0.9), side],
  ]) {
    const [px, pz] = at(across - tilt * 0.12, 1.6);
    batch
      .at('metal', px, pz)
      .color(0xd8a21c)
      .box(px, y - 0.3, pz, 0.34, 1.5, 0.34, turn);
    for (let k = 0; k < 9; k++) {
      const [x, z] = at(across + tilt * k * 0.09, 1.6);
      batch
        .at('metal', x, z)
        .color(k % 2 ? 0xf0efe9 : 0xc23a2e)
        .box(x, y + 1 + k * 0.42, z, 0.09, 0.44, 0.09, turn);
    }
  }
  registry.add('gate', 'Entrada a Los Castores', cx, y, cz, 7.1);
  return group;
}
