import * as THREE from 'three';
import type { Building } from '../../site/buildings';
import { clockwise, densify, inside, rectangle, type Point } from '../../site/geometry';
import type { World } from '../../site/world';
import type { Vec } from '../mesh-builder';
import type { Registry } from '../registry';
import type { Batch } from './batch';
import { cap, centroid, edges, pitchedRoof } from './facade';
import { Wall, type Paint } from './wall';

/**
 * The church of the town and its square. Places come from the satellite view,
 * shapes and colours from photos of 2016 and 2017: docs/research/town.md.
 */
export const CHURCH = 526031923;

const CREAM: Paint = ['plaster', 0xe6dcc6];
const JOINT: Paint = ['plaster', 0x9c9280];
const BROWN: Paint = ['plaster', 0x5a2a22];
const CLAY: Paint = ['tiles', 0xffffff];
const DARK: Paint = ['glass', 0x1d2124];
const STONE: Paint = ['concrete', 0xb9b5ab];
const GRANITE: Paint = ['smooth', 0x4a201c];

const TOWER = { side: 4.7, eaves: 16.2, rise: 1 };
const NAVE = 8.4;

/** Points of a curve that goes from one end of a wall to the other. */
const bow = (u0: number, u1: number, v: number, rise: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const t = i / steps;
    return [u0 + (u1 - u0) * t, v + Math.sin(t * Math.PI) ** 0.8 * rise];
  });

function disc(wall: Wall, paint: Paint, u: number, v: number, r: number, d: number) {
  const on = (i: number): Vec => {
    const turn = (i / 20) * Math.PI * 2;
    return [u + Math.cos(turn) * r, v + Math.sin(turn) * r, d];
  };
  for (let i = 0; i < 20; i += 2) wall.patch(paint, [[u, v, d], on(i), on(i + 1), on(i + 2)]);
}

/** Opening with a round top, drawn as dark glass inside a brown rim. */
function arched(wall: Wall, u: number, w: number, v0: number, v1: number, paint = DARK) {
  for (const [grow, d, ink] of [
    [0.14, 0.03, BROWN],
    [0, 0.05, paint],
  ] as const) {
    wall.face(ink, u - grow, u + w + grow, v0, v1, d);
    const top = bow(u - grow, u + w + grow, v1, w / 2 + grow, 10);
    for (let i = 0; i < top.length - 1; i++) {
      const [[a, h], [b, k]] = [top[i], top[i + 1]];
      wall.patch(ink, [
        [a, v1, d],
        [b, v1, d],
        [b, k, d],
        [a, h, d],
      ]);
    }
  }
  wall.windows++;
}

/** Wall that ends in a curve, with a rim of clay tiles and a roof that goes back from it. */
function gable(
  wall: Wall,
  u0: number,
  u1: number,
  from: number,
  v: number,
  rise: number,
  deep: number,
) {
  const top = bow(u0, u1, v, rise, 14);
  for (let i = 0; i < top.length - 1; i++) {
    const [[a, h], [b, k]] = [top[i], top[i + 1]];
    wall.patch(CREAM, [
      [a, from, 0],
      [b, from, 0],
      [b, k, 0],
      [a, h, 0],
    ]);
    wall.patch(CLAY, [
      [a, h - 0.12, 0.32],
      [b, k - 0.12, 0.32],
      [b, k + 0.16, 0.32],
      [a, h + 0.16, 0.32],
    ]);
    wall.patch(CLAY, [
      [a, h + 0.16, 0.32],
      [b, k + 0.16, 0.32],
      [b, k + 0.16, -deep],
      [a, h + 0.16, -deep],
    ]);
  }
}

/** Joints of the slabs that clad the front. */
function joints(wall: Wall, u0: number, u1: number, v0: number, v1: number) {
  for (let v = v0 + 1.15; v < v1; v += 1.15) wall.face(JOINT, u0, u1, v, v + 0.03, 0.01);
  const columns = Math.max(1, Math.round((u1 - u0) / 1.35));
  for (let i = 1; i < columns; i++) {
    const u = u0 + ((u1 - u0) * i) / columns;
    wall.face(JOINT, u, u + 0.03, v0, v1, 0.01);
  }
}

/** Cream church with two square towers under round clay roofs, a clock on each side of them. */
export function buildChurch(batch: Batch, building: Building, registry: Registry) {
  const { outline, y } = building;
  const front = edges(outline)
    .map(([a, b]) => new Wall(batch, a, b, y))
    .sort((p, q) => Math.sin(q.heading) - Math.sin(p.heading))[0];
  let windows = 0;
  for (const [a, b] of edges(outline)) {
    const wall = new Wall(batch, a, b, y);
    wall.face(STONE, 0, wall.length, -5, 0.6, 0.06);
    wall.face(CREAM, 0, wall.length, 0.6, NAVE);
    if (Math.abs(Math.sin((wall.heading - front.heading) / 2)) < 0.2) continue;
    const bays = Math.max(2, Math.round(wall.length / 5.2));
    for (let i = 0; i <= bays; i++) {
      const u = (i / bays) * (wall.length - 0.5);
      wall.block(BROWN, u, u + 0.5, 0, NAVE, 0, 0.16);
      if (i < bays) arched(wall, u + wall.length / bays / 2 - 0.35, 1.1, 3.4, 5.4);
    }
    windows += wall.windows;
  }
  // The roof starts behind the towers, so that its eaves do not cross them.
  const [nx, nz] = [Math.cos(front.heading), Math.sin(front.heading)];
  const behind = outline.map(([x, z]): Point => {
    const back = (front.a[0] - x) * nx + (front.a[1] - z) * nz;
    const push = Math.max(0, TOWER.side + 0.6 - back);
    return [x - nx * push, z - nz * push];
  });
  cap(batch, CLAY, outline, y + NAVE);
  pitchedRoof(batch, CLAY, behind, y + NAVE, 3.4);

  // Hipped cap over the altar, at the other end from the towers.
  const [cx, cz] = centroid(outline);
  const [fx, , fz] = front.point(front.length / 2, 0);
  const [bx, bz] = [cx + (cx - fx) * 0.52, cz + (cz - fz) * 0.52];
  const lantern = clockwise(rectangle(bx, bz, 12.4, 9, front.heading));
  for (const [a, b] of edges(lantern)) {
    const wall = new Wall(batch, a, b, y + NAVE);
    wall.face(CREAM, 0, wall.length, 0, 3.1);
    for (let u = 1; u < wall.length - 1.5; u += 2.2) arched(wall, u, 0.8, 1.2, 1.9);
    windows += wall.windows;
  }
  pitchedRoof(batch, CLAY, lantern, y + NAVE + 3.1, 2.6);

  // The front between the towers.
  const [left, right] = [TOWER.side - 0.4, front.length - TOWER.side + 0.4];
  const middle = front.length / 2;
  gable(front, left, right, NAVE - 0.1, NAVE + 0.4, 2.3, 4);
  joints(front, left, right, 0.6, NAVE);
  disc(front, BROWN, middle, 6.6, 0.98, 0.03);
  disc(front, DARK, middle, 6.6, 0.85, 0.05);
  arched(front, middle - 0.42, 0.84, 8.3, 9.1, ['glass', 0x2c4f86]);
  arched(front, middle - 1.7, 3.4, 0.3, 3, ['smooth', 0x4b2c1c]);
  const canopy = bow(middle - 2.5, middle + 2.5, 3, 2.3, 14);
  for (let i = 0; i < canopy.length - 1; i++) {
    const [[a, h], [b, k]] = [canopy[i], canopy[i + 1]];
    front.patch(CLAY, [
      [a, h, 0.9],
      [b, k, 0.9],
      [b, k + 0.28, 0.02],
      [a, h + 0.28, 0.02],
    ]);
    front.patch(BROWN, [
      [a, h - 0.14, 0.9],
      [b, k - 0.14, 0.9],
      [b, k, 0.9],
      [a, h, 0.9],
    ]);
  }
  for (const [step, out] of [
    [0.3, 1.2],
    [0.15, 1.7],
  ])
    front.block(STONE, left, right, -1, step, 0, out);
  const white: Paint = ['smooth', 0xe8e6de];
  const [px, , pz] = front.point(middle, 0, -0.3);
  const cross = batch.at(white[0], px, pz).color(white[1]);
  cross.box(px, y + 11, pz, 0.22, 2.3, 0.22, front.heading);
  cross.box(px, y + 12.4, pz, 0.22, 0.22, 1.4, front.heading);

  const far = TOWER.side / 2;
  for (const u of [far - 0.3, front.length - far + 0.3]) {
    const [tx, , tz] = front.point(u, 0, 0.35 - far);
    const base = clockwise(rectangle(tx, tz, TOWER.side, TOWER.side, front.heading));
    for (const [a, b] of edges(base)) {
      const wall = new Wall(batch, a, b, y);
      const { length } = wall;
      const across = Math.abs(Math.cos(wall.heading - front.heading)) > 0.7;
      wall.face(STONE, 0, length, -5, 0.6, 0.05);
      wall.face(CREAM, 0, length, 0.6, TOWER.eaves);
      joints(wall, 0.4, length - 0.4, 0.6, TOWER.eaves);
      for (const at of [0, length - 0.42])
        wall.block(BROWN, at, at + 0.42, 0, TOWER.eaves, 0, 0.12);
      if (across) gable(wall, 0, length, TOWER.eaves, TOWER.eaves, TOWER.rise, far);
      else wall.block(CLAY, -0.2, length + 0.2, TOWER.eaves, TOWER.eaves + 0.2, -0.2, 0.4);
      for (const v of [3.2, 6.6, 11]) arched(wall, length / 2 - 0.55, 1.1, v, v + 1.2);
      disc(wall, ['smooth', 0x26282b], length / 2, 14.6, 0.95, 0.04);
      disc(wall, ['smooth', 0xece9e0], length / 2, 14.6, 0.8, 0.06);
      const hand: Paint = ['smooth', 0x1a1b1d];
      wall.face(hand, length / 2 - 0.03, length / 2 + 0.03, 14.6, 15.2, 0.08);
      wall.face(hand, length / 2, length / 2 + 0.42, 14.57, 14.63, 0.08);
      windows += wall.windows;
    }
    registry.add('church-tower', 'Torre de la iglesia', tx, y, tz, TOWER.eaves + TOWER.rise);
  }
  const height = TOWER.eaves + TOWER.rise;
  const [dx, , dz] = front.point(middle, 0, 5);
  registry.add('church-door', 'Puerta de la iglesia', dx, y, dz, 3);
  registry.add('building', String(building.id), cx, y, cz, height, { floors: 3, windows, outline });
  registry.add('landmark', 'Iglesia San Antonio de Padua', cx, y, cz, height, { outline });
}

/** Edge of the paved ground, read from the satellite view. */
const SQUARE: readonly Point[] = [
  [1218, 40.8],
  [1236.6, 41.8],
  [1236, 57.8],
  [1232, 71],
  [1219.6, 72.5],
  [1213.4, 56.8],
  [1212.6, 46.4],
];
const STATUE: Point = [1225.6, 50];
const CROWNS: readonly Point[] = [
  [1229.4, 43.4],
  [1216.4, 49.5],
  [1220.4, 66.4],
  [1228.6, 67.5],
];

/** Diamond paving, benches, flags and the Liberator on his granite. */
export function buildSquare(world: World, batch: Batch, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const outline = clockwise(
    SQUARE.map(([x, z]): Point => {
      // Never over the asphalt or the pavement of the streets around it.
      const [mx, mz] = centroid(SQUARE);
      let part = 1;
      const at = (): Point => [mx + (x - mx) * part, mz + (z - mz) * part];
      while (part > 0.5 && world.network.hits(...at()).some(({ margin }) => margin < 2))
        part -= 0.02;
      return at();
    }),
  );
  const [cx, cz] = centroid(outline);
  const heights: number[] = [];
  for (let x = cx - 16; x <= cx + 16; x += 1.5) {
    for (let z = cz - 20; z <= cz + 20; z += 1.5)
      if (inside(outline, x, z)) heights.push(world.meshHeight(x, z));
  }
  heights.push(...densify(outline, 1.5, true).map(([x, z]) => world.meshHeight(x, z)));
  const y = Math.max(...heights) + 0.1;
  const drop = y - Math.min(...heights) + 0.6;
  cap(batch, STONE, outline, y);
  for (const [a, b] of edges(outline)) {
    const wall = new Wall(batch, a, b, y);
    wall.block(STONE, 0, wall.length, -drop, 0, -0.3, 0);
    // A low wall with a gap in the middle of each side to come in.
    const gap = wall.length > 9 ? 2 : 0;
    const spans = gap
      ? [
          [0, wall.length / 2 - gap],
          [wall.length / 2 + gap, wall.length],
        ]
      : [[0, wall.length]];
    for (const [from, to] of spans) {
      wall.block(['concrete', 0xa7a196], from, to, 0, 0.55, -0.35, 0);
      const back = new Wall(batch, b, a, y);
      back.face(['concrete', 0xa7a196], wall.length - to, wall.length - from, 0, 0.55, -0.35);
    }
  }
  const tile = 2.1;
  for (let i = -9; i <= 9; i++) {
    for (let j = -11; j <= 11; j++) {
      const [x, z] = [cx + i * tile, cz + (j + (i % 2) / 2) * tile];
      const corners: Point[] = [
        [x - tile * 0.94, z],
        [x, z - tile * 0.47],
        [x + tile * 0.94, z],
        [x, z + tile * 0.47],
      ];
      if (!corners.every(([px, pz]) => inside(outline, px, pz))) continue;
      const tone = (i + j) % 2 ? 0x8b8d8b : 0xc9c6bd;
      if (i % 2 === 0) cap(batch, ['smooth', tone], corners, y + 0.02);
    }
  }

  const [sx, sz] = STATUE;
  const facing = Math.PI / 2;
  for (const [wide, tall, from] of [
    [2.3, 0.3, 0],
    [1.7, 2.7, 0.3],
    [1.9, 0.14, 3],
  ])
    batch
      .at(GRANITE[0], sx, sz)
      .color(GRANITE[1])
      .box(sx, y + from, sz, wide, tall, wide, facing);
  batch
    .at('smooth', sx, sz)
    .color(0x1f1a19)
    .box(sx, y + 1.5, sz + 0.87, 0.95, 1.1, 0.04);
  const figure = liberator();
  figure.position.set(sx, y + 3.14, sz);
  group.add(figure);
  registry.add('landmark', 'Estatua de Bolívar', sx, y, sz, 5.4);

  const iron = batch.at('metal', sx, sz).color(0x2a2c2d);
  for (const [bx, bz, turn] of [
    [sx - 5, sz + 7, 0],
    [sx + 1.5, sz + 8.5, 0],
    [sx + 6.5, sz + 1, Math.PI / 2],
    [sx - 6, sz + 0.5, Math.PI / 2],
  ]) {
    if (!inside(outline, bx, bz)) continue;
    const slat = batch.at('smooth', bx, bz).color(0xb7ab97);
    const [ux, uz] = [Math.cos(turn), Math.sin(turn)];
    for (let k = 0; k < 4; k++) {
      const out = -0.2 + k * 0.13;
      slat.box(bx - uz * out, y + 0.45, bz + ux * out, 1.9, 0.04, 0.1, turn);
      slat.box(bx + uz * 0.27, y + 0.56 + k * 0.12, bz - ux * 0.27, 1.9, 0.09, 0.03, turn);
    }
    for (const along of [-0.85, 0.85])
      iron.box(bx + ux * along, y, bz + uz * along, 0.05, 0.46, 0.5, turn);
    registry.add('bench', 'Banco de la plaza', bx, y, bz, 1);
  }
  // Flags of the country: yellow, blue and red.
  for (const [i, along] of [-1.6, 0, 1.6].entries()) {
    const [x, z] = [sx - 4.2, sz - 4 + along];
    batch.at('metal', x, z).color(0xc3c5c3).box(x, y, z, 0.08, 7, 0.08);
    if (i !== 1) continue;
    for (const [k, color] of [0xc3202f, 0x1f3f9a, 0xf0c22e].entries())
      batch
        .at('smooth', x, z)
        .color(color)
        .box(x + 0.75, y + 5.8 + k * 0.33, z, 1.4, 0.33, 0.02);
  }
  for (const [x, z] of CROWNS) registry.add('square-tree', 'Árbol de la plaza', x, y, z, 6);
  registry.add('square', 'Plaza Bolívar', cx, y, cz, 5.4, { outline });
  return group;
}

/** A standing man in a cloak, in dark bronze. */
function liberator(): THREE.Group {
  const bronze = new THREE.MeshStandardMaterial({
    color: 0x23211f,
    roughness: 0.42,
    metalness: 0.7,
  });
  const man = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, turn = 0) => {
    const mesh = new THREE.Mesh(geometry, bronze);
    mesh.position.set(x, y, z);
    mesh.rotation.z = turn;
    mesh.castShadow = true;
    man.add(mesh);
    return mesh;
  };
  const profile = [
    [0.36, 0],
    [0.4, 0.05],
    [0.33, 0.5],
    [0.29, 0.95],
    [0.33, 1.3],
    [0.35, 1.55],
    [0.2, 1.72],
    [0.09, 1.78],
  ].map(([r, h]) => new THREE.Vector2(r, h));
  const cloak = new THREE.LatheGeometry(profile, 40);
  const place = cloak.getAttribute('position');
  for (let i = 0; i < place.count; i++) {
    const [x, h, z] = [place.getX(i), place.getY(i), place.getZ(i)];
    // Folds that grow towards the hem.
    const fold = 1 + Math.sin(Math.atan2(z, x) * 9 + h * 1.4) * 0.09 * (1.5 - h / 1.6);
    place.setXYZ(i, x * fold, h, z * fold * 0.78);
  }
  cloak.computeVertexNormals();
  add(cloak, 0, 0.08, 0);
  add(new THREE.BoxGeometry(0.95, 0.08, 0.8), 0, 0.04, 0);
  add(new THREE.SphereGeometry(0.15, 18, 14), 0, 2.02, 0.03).scale.set(0.85, 1.12, 1);
  add(new THREE.CylinderGeometry(0.07, 0.09, 0.16, 12), 0, 1.86, 0);
  add(new THREE.CapsuleGeometry(0.075, 0.62, 4, 10), -0.4, 1.28, 0.05, -0.22);
  add(new THREE.CapsuleGeometry(0.075, 0.42, 4, 10), 0.36, 1.42, 0.08, 0.2);
  add(new THREE.CapsuleGeometry(0.07, 0.34, 4, 10), 0.2, 1.24, 0.26, 1.3);
  add(new THREE.CapsuleGeometry(0.09, 0.4, 4, 10), 0.14, 0.32, 0.26);
  return man;
}
