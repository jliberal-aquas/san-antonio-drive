import * as THREE from 'three';
import { clockwise, inside, nearest, type Point } from '../../site/geometry';
import type { Building } from '../../site/buildings';
import type { World } from '../../site/world';
import type { Registry } from '../registry';
import { board, lettering } from '../signs';
import { settle, shopsIn } from '../../site/shops';
import type { Batch } from './batch';
import { cap, centroid, edges, variation } from './facade';
import { Wall, type Paint } from './wall';

/** Colours read by eye from the photos of 2026-12-22. */
const CONCRETE: Paint = ['formed', 0xb7b2aa];
const PALE: Paint = ['formed', 0xcfcac1];
const STAINED: Paint = ['formed', 0x96918a];
const BRICK: Paint = ['brick', 0x9c7a70];
const DARK: Paint = ['plaster', 0x2b2829];
const RAIL = 0x5a3a35;
const FLOOR = 3.7;
/** Upper face of the roof, where the cars park, and top of the beam around it. */
const DECK = FLOOR * 2 + 0.1;
const TOP = DECK + 0.95;
/** The shops stand this far behind the edge of the walkways. */
const DEEP = -3.3;

/** Centro Comercial OPS: two open galleries of raw concrete with a car park on the roof. */
export function buildOpsMall(
  world: World,
  batch: Batch,
  building: Building,
  registry: Registry,
): THREE.Group {
  const group = new THREE.Group();
  const { outline, id } = building;
  const next = variation(id);
  const front = world.network.roads.find((road) => road.id === 'westbound')!;
  // The galleries open at the level of the avenue, not at the middle of the slope.
  const y = Math.min(
    ...outline.map(([x, z]) => {
      const hits = world.network.hits(x, z, (road) => road === front);
      return hits.length ? hits[0].height + 0.25 : Infinity;
    }),
    building.y,
  );
  let windows = 0;
  const walls = edges(outline).map(([a, b]) => new Wall(batch, a, b, y));
  const south = walls.filter((wall) => Math.sin(wall.heading) > 0.55);
  const corner = south
    .filter((wall) => wall.length > 8)
    .reduce((best, wall) => (wall.b[0] > best.b[0] ? wall : best));
  /** Metres that the back of two galleries loses where they meet; below zero, what it lacks. */
  const meeting = (wall: Wall, step: 1 | -1) => {
    const other = walls[(walls.indexOf(wall) + step + walls.length) % walls.length];
    if (!south.includes(other)) return 0;
    const turn = (wall.heading - other.heading) * step;
    return -DEEP * Math.tan(Math.atan2(Math.sin(turn), Math.cos(turn)) / 2);
  };
  /** Shops of each gallery: those that do not fit at the level of the avenue are upstairs. */
  const openTo = (wall: Wall) => (wall === corner ? wall.length - 8 : wall.length);
  const baysOf = (wall: Wall) => Math.max(1, Math.round(wall.length / 6));
  const units = south.flatMap((wall) =>
    Array.from({ length: baysOf(wall) }, (_, i) => ({ wall, i })).filter(
      ({ i }) => ((i + 1) * wall.length) / baysOf(wall) <= openTo(wall) + 0.1,
    ),
  );
  const spots = units.map(({ wall, i }): Point => {
    const [x, , z] = wall.point(((i + 0.5) * wall.length) / baysOf(wall), 0);
    return [x, z];
  });
  const [below, above] = [shopsIn(id).slice(0, units.length), shopsIn(id).slice(units.length)];
  const floors = [below, above].map((shops) => settle(shops, spots));
  const tradeAt = (wall: Wall, floor: number, i: number) =>
    floors[floor][units.findIndex((unit) => unit.wall === wall && unit.i === i)] ?? null;
  for (const wall of walls) {
    if (south.includes(wall)) gallery(wall, openTo(wall));
    else if (Math.cos(wall.heading) > 0.5) glazed(wall);
    else {
      wall.face(CONCRETE, 0, wall.length, -4, TOP);
      wall.block(STAINED, 0, wall.length, DECK - 0.3, TOP, 0, 0.12);
    }
    windows += wall.windows;
  }
  nameplate(corner);
  roof();
  westBlock();

  const [cx, cz] = centroid(outline);
  registry.add('ops-mall', 'Centro Comercial OPS', cx, y, cz, 13.1, {
    floors: 2,
    windows,
    outline,
  });
  return group;

  /** Shops in the shade, up to `open`: the rest of the wall belongs to the name. */
  function gallery(wall: Wall, open: number) {
    const { length } = wall;
    const bays = baysOf(wall);
    const w = length / bays;
    const [from, to] = [meeting(wall, -1), length - meeting(wall, 1)];
    wall.face(STAINED, 0, length, -4, 0.05);
    for (const [floor, v] of [0, FLOOR].entries()) {
      const [low, high] = [v + 0.05, v + FLOOR - 0.55];
      wall.patch(CONCRETE, [
        [0, low, 0],
        [length, low, 0],
        [length, low, DEEP],
        [0, low, DEEP],
      ]);
      wall.patch(
        ['plaster', 0x5d5955],
        [
          [0, high, DEEP],
          [length, high, DEEP],
          [length, high, 0],
          [0, high, 0],
        ],
      );
      for (let i = 0; i < bays; i++) {
        const u0 = i * w;
        const ends = [i ? u0 : from, i < bays - 1 ? u0 + w : to] as const;
        shop(wall, u0, w, low, high, tradeAt(wall, floor, i), ends);
        bracket(wall, u0 + 0.25, high);
        wall.block(CONCRETE, u0, u0 + 0.5, low, high, -2.6, -2.1);
      }
      bracket(wall, length - 0.25, high);
    }
    // Edge of the upper walkway, and the deep beam that carries the car park.
    wall.block(PALE, 0, length, FLOOR - 0.55, FLOOR + 0.1, -0.5, 0.3);
    wall.block(CONCRETE, 0, length, FLOOR * 2 - 0.55, TOP, -0.5, 0.45);
    wall.face(STAINED, 0, length, FLOOR * 2 - 0.62, FLOOR * 2 - 0.5, 0.46);
    wall.railing(RAIL, 0.1, open, FLOOR + 0.1, 1.05, 0.22, 0.15);
    // Planters along the pavement.
    for (let u = 1.5; u < open - 5; u += 8.5) {
      wall.block(CONCRETE, u, u + 4.5, -0.6, 0.62, 0.5, 1.4);
      for (let k = 0; k < 4; k++) {
        const [x, up, z] = wall.point(u + 0.6 + k * 1.1, 0.55, 0.95);
        registry.add('planter', 'shrub', x, up, z, 0.6);
      }
    }
  }

  function shop(
    wall: Wall,
    u0: number,
    w: number,
    low: number,
    high: number,
    trade: string | null,
    [from, to]: readonly [number, number],
  ) {
    const [a, b] = [Math.max(u0, from) + 0.15, Math.min(u0 + w, to) - 0.15];
    // Discreet signs, in the shade and far from the beams that could hide a letter.
    if (trade) wall.sign(trade, u0 + w * 0.29, u0 + w * 0.75, high - 0.68, high - 0.04, -0.6);
    wall.shop(trade, next() < 0.6 ? 'window' : 'door', a, b, low, low + 2.3, DEEP, 0xb4b4b4);
    wall.face(DARK, from, to, low + 2.3, high, DEEP);
    wall.face(DARK, from, a, low, low + 2.3, DEEP);
    wall.face(DARK, b, to, low, low + 2.3, DEEP);
  }

  /** Beam that grows thinner towards the edge of the slab it carries. */
  function bracket(wall: Wall, u: number, v: number) {
    const [u0, u1] = [u - 0.2, u + 0.2];
    const [thick, thin] = [v - 0.95, v - 0.12];
    const [back, out] = [-2.5, 0.42];
    wall.patch(CONCRETE, [
      [u0, thick, back],
      [u0, thin, out],
      [u0, v, out],
      [u0, v, back],
    ]);
    wall.patch(CONCRETE, [
      [u1, thin, out],
      [u1, thick, back],
      [u1, v, back],
      [u1, v, out],
    ]);
    wall.patch(STAINED, [
      [u0, thick, back],
      [u1, thick, back],
      [u1, thin, out],
      [u0, thin, out],
    ]);
    wall.face(CONCRETE, u0, u1, thin, v, out);
  }

  /** East side: long bands of glass, and a sloping canopy of panes over the lower one. */
  function glazed(wall: Wall) {
    const { length } = wall;
    wall.face(CONCRETE, 0, length, -4, 0.7);
    wall.face(CONCRETE, 0, length, 2.3, FLOOR + 0.9);
    wall.face(CONCRETE, 0, length, FLOOR * 2 - 0.55, TOP);
    const bays = Math.max(1, Math.round(length / 3));
    const w = length / bays;
    for (let i = 0; i < bays; i++) {
      wall.window('dark', i * w + 0.06, (i + 1) * w - 0.06, FLOOR + 0.9, FLOOR * 2 - 0.55, -0.3);
      wall.window('pane', i * w + 0.06, (i + 1) * w - 0.06, 0.7, 2.3, -0.3);
      wall.block(CONCRETE, i * w - 0.06, i * w + 0.06, 0.7, FLOOR * 2 - 0.55, -0.3, 0.02);
      const pane = (d: number, v: number): [number, number, number][] => [
        [i * w + 0.05, v, d],
        [(i + 1) * w - 0.05, v, d],
      ];
      const [[a, b], [c, e]] = [pane(1.7, 2.25), pane(0, 3.3)];
      wall.patch(['glass', 0x51606a], [a, b, e, c]);
      wall.block(['metal', 0x55595c], i * w - 0.04, i * w + 0.04, 2.2, 2.32, 0, 1.75);
    }
    wall.block(['metal', 0x55595c], 0, length, 2.18, 2.28, 1.66, 1.76);
    wall.block(CONCRETE, 0, length, DECK - 0.3, TOP, 0, 0.35);
  }

  /** Blank pale slab on the upper floor: small black letters and three upright bars. */
  function nameplate(wall: Wall) {
    const [u0, u1] = [wall.length - 8, wall.length + 0.4];
    wall.block(PALE, u0, u1, FLOOR - 0.75, TOP + 0.25, -0.5, 0.75);
    for (let v = FLOOR + 1; v < TOP; v += 1.5)
      wall.face(STAINED, u0, u1, v - 0.02, v + 0.02, 0.757);
    for (const [i, low] of [5.3, 4.95, 4.6].entries())
      wall.block(
        ['metal', 0x1b1d1f],
        u1 - 3.1 + i * 0.62,
        u1 - 2.85 + i * 0.62,
        low,
        7.7,
        0.7,
        0.84,
      );
    const [x, up, z] = wall.point(u0 + 2.3, 5.5, 0.775);
    const text = lettering(['CENTRO', 'COMERCIAL', 'OPS'], 2.8, 1.5);
    group.add(board(text, x, up, z, 2.8, 1.5, wall.heading));
    // Dark glass under it.
    const [low, high] = [0.05, FLOOR - 0.75];
    wall.face(['glass', 0x1d242a], u0 + 0.3, u1 - 0.6, low, high, -0.6);
    for (let k = 0; k <= 4; k++) {
      const u = u0 + 0.3 + (k * (u1 - u0 - 0.98)) / 4;
      wall.block(['metal', 0x26282a], u, u + 0.08, low, high, -0.6, -0.54);
    }
  }

  function roof() {
    cap(batch, ['concrete', 0xa7a298], outline, y + DECK);
    for (const [a, b] of edges(outline)) {
      const inner = new Wall(batch, b, a, y);
      inner.face(CONCRETE, 0, inner.length, DECK, TOP, -0.35);
      new Wall(batch, a, b, y).patch(PALE, [
        [0, TOP, 0.12],
        [inner.length, TOP, 0.12],
        [inner.length, TOP, -0.35],
        [0, TOP, -0.35],
      ]);
    }
    // Two rows of bays that follow the front of the building.
    const ring = [...outline, outline[0]];
    const brick = westEnd().block;
    const turn = Math.atan2(-154.3 + 133.2, 491.7 - 451.7);
    const [ox, oz] = centroid(outline);
    for (const row of [-9.5, 6.5]) {
      for (let along = -44; along < 40; along += 2.7) {
        const x = ox + Math.cos(turn) * along - Math.sin(turn) * row;
        const z = oz + Math.sin(turn) * along + Math.cos(turn) * row;
        if (!inside(outline, x, z) || nearest(ring, x, z).distance < 3.1) continue;
        if (nearest([...brick, brick[0]], x, z).distance < 3 || inside(brick, x, z)) continue;
        batch
          .at('plaster', x, z)
          .color(0xe2dfd4)
          .box(
            x + Math.cos(turn) * 1.35,
            y + DECK - 0.03,
            z + Math.sin(turn) * 1.35,
            0.1,
            0.05,
            4.6,
            turn,
          );
        if (next() < 0.62) {
          const heading = turn + Math.PI / 2 + (next() < 0.6 ? 0 : Math.PI);
          registry.add('roof-spot', 'Techo del centro comercial', x, y + DECK, z, 0, { heading });
        }
      }
    }
    for (let i = 0; i < 4; i++) {
      const at = -30 + i * 19;
      const [x, z] = [ox + Math.cos(turn) * at, oz + Math.sin(turn) * at];
      if (!inside(outline, x, z)) continue;
      batch
        .at('metal', x, z)
        .color(0x5b5f62)
        .box(x, y + DECK, z, 0.12, 5.4, 0.12);
      batch
        .at('metal', x, z)
        .color(0xcfd2d2)
        .box(x, y + DECK + 5.3, z, 1.6, 0.09, 0.3, turn);
    }
  }

  function westEnd() {
    const west = walls.reduce((best, wall) => (wall.a[0] < best.a[0] ? wall : best));
    const [wx, wz] = [(west.a[0] + west.b[0]) / 2, (west.a[1] + west.b[1]) / 2];
    const [mx, mz] = centroid(outline);
    const toward = Math.atan2(mz - wz, mx - wx);
    const at = (along: number, across: number): Point => [
      wx + Math.cos(toward) * along - Math.sin(toward) * across,
      wz + Math.sin(toward) * along + Math.cos(toward) * across,
    ];
    const block = clockwise([at(-0.4, -8.2), at(-0.4, 8.2), at(13, 8.2), at(13, -8.2)]);
    return { block, toward };
  }

  /** Windowless brick at the west end, with its sloping concrete hood and the round shaft. */
  function westBlock() {
    const { block, toward } = westEnd();
    for (const [a, b] of edges(block)) {
      const wall = new Wall(batch, a, b, y);
      wall.face(BRICK, 0, wall.length, 0.9, 11);
      wall.face(DARK, 0, wall.length, -4, 0.9);
      wall.block(CONCRETE, 0, wall.length, 10.4, 11.1, 0, 0.15);
      // Slits, as in the photo from the air.
      for (let k = 0; k < 3; k++)
        wall.face(DARK, 1.6, Math.min(5.4, wall.length - 1), 7.4 + k * 0.55, 7.65 + k * 0.55, 0.01);
      if (Math.sin(wall.heading) > 0.5) hood(wall);
    }
    cap(batch, ['concrete', 0x9c988e], block, y + 10.8);
    group.add(roundShaft(batch, block[0][0], y, block[0][1], toward));
  }

  function hood(wall: Wall) {
    const [u0, u1] = [wall.length - 4.6, wall.length + 0.3];
    const [low, high] = [6.2, 13.6];
    const [back, out] = [-0.4, 2.3];
    wall.patch(PALE, [
      [u0, low, out],
      [u1, low, out],
      [u1, high, out],
      [u0, low + 0.4, out],
    ]);
    wall.patch(CONCRETE, [
      [u0, low + 0.4, out],
      [u1, high, out],
      [u1, high, back],
      [u0, low + 0.4, back],
    ]);
    wall.patch(CONCRETE, [
      [u1, low, out],
      [u1, low, back],
      [u1, high, back],
      [u1, high, out],
    ]);
    wall.patch(STAINED, [
      [u0, low, back],
      [u1, low, back],
      [u1, low, out],
      [u0, low, out],
    ]);
  }
}

/** Raw concrete shaft with the large round, barred opening near its top. */
function roundShaft(batch: Batch, x: number, y: number, z: number, heading: number): THREE.Group {
  const group = new THREE.Group();
  batch
    .at('concrete', x, z)
    .color(0xa9a59c)
    .box(x, y - 3, z, 3.4, 19.4, 3.6, heading);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.28, 0.12, 8, 40),
    new THREE.MeshStandardMaterial({ color: 0x8d8980, roughness: 0.9 }),
  );
  const hole = new THREE.Mesh(
    new THREE.CircleGeometry(1.25, 40),
    new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.5 }),
  );
  for (const turn of [heading + Math.PI, heading + Math.PI / 2]) {
    const out = turn === heading + Math.PI ? 1.72 : 1.82;
    const face = new THREE.Group();
    const bars = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 0.06), ring.material);
    const upright = bars.clone();
    upright.rotation.z = Math.PI / 2;
    face.add(ring.clone(), hole.clone(), bars, upright);
    face.position.set(x + Math.cos(turn) * out, y + 13.6, z + Math.sin(turn) * out);
    face.rotation.y = Math.PI / 2 - turn;
    group.add(face);
  }
  return group;
}
