import type { Building } from '../../site/buildings';
import type { Registry } from '../registry';
import type { WindowKind } from './atlas';
import type { Batch } from './batch';
import { centroid, edges, flatRoof, groundFloor, variation, type Look } from './facade';
import { Wall, type Paint } from './wall';

const FLOORS = 20;
const FLOOR = 2.8;
const PODIUM = 6;
/** The ribs hang over the open parking levels down to this height. */
const HEM = 3.1;
const TOP = PODIUM + FLOORS * FLOOR;

/** Colours read by eye from the photos of 2026-12-22: grey concrete, mauve in the recesses. */
const CONCRETE: readonly Paint[] = [
  ['formed', 0xbdb8b2],
  ['formed', 0xaea9a5],
  ['formed', 0xc6c0b8],
  ['formed', 0xa39c98],
];
const JOINT: Paint = ['formed', 0x8a8584];
const MAUVE: Paint = ['plaster', 0x7a6c72];
const PANELS: readonly Paint[] = [
  ['plaster', 0x5d5a61],
  ['plaster', 0x74686f],
  ['plaster', 0x8a868b],
];
const PARAPET: Paint = ['plaster', 0xd3cec4];
const GLASS: readonly WindowKind[] = ['dark', 'dark', 'sliding', 'curtain', 'grille', 'barred'];

const LOOK: Look = {
  wall: CONCRETE[1],
  accent: JOINT,
  parapet: CONCRETE[0],
  windows: GLASS,
  floor: FLOOR,
};

/**
 * `F` wide blank rib, `f` narrow rib, `S` sunken strip of windows, `D` deep recess between two
 * halves of the tower, `B` stack of balconies whose parapets step in and out.
 */
const WIDTHS: Record<string, number> = { F: 3.9, f: 1.7, S: 1.15, D: 3.2, B: 3.4 };
const WIDE = ['FSfSDSFSBSf', 'fSBSFSDSfSF', 'FSBSfSDSFSf'];
const MEDIUM = ['FSBSf', 'fSFSBS', 'SFSfSF'];
const NARROW = ['fSF', 'FSf'];

/** Parque Residencial OPS: seven towers of tall ribs that stand out by different depths. */
export function buildOpsTower(batch: Batch, building: Building, registry: Registry) {
  const { outline, y, id } = building;
  const next = variation(id);
  let windows = 0;
  for (const [a, b] of edges(outline)) {
    const wall = new Wall(batch, a, b, y);
    wall.face(['stone', 0xffffff], 0, wall.length, -7, 0);
    groundFloor(wall, 'parking', LOOK, PODIUM, next);
    const patterns = wall.length > 27 ? WIDE : wall.length > 14 ? MEDIUM : NARROW;
    face(wall, patterns[Math.floor(next() * patterns.length)], next);
    windows += wall.windows;
  }
  flatRoof(batch, outline, y + TOP, LOOK, next, { rooms: 3, parapet: 0.5 });
  const [x, z] = centroid(outline);
  registry.add('ops-tower', building.name!, x, y, z, TOP + 3.6, {
    floors: FLOORS,
    windows,
    outline,
  });
}

function face(wall: Wall, pattern: string, next: () => number) {
  const natural = [...pattern].reduce((sum, kind) => sum + WIDTHS[kind], 0);
  const scale = wall.length / natural;
  let u = 0;
  [...pattern].forEach((kind, i) => {
    const [u0, u1] = [u, (u += WIDTHS[kind] * scale)];
    if (kind === 'F' || kind === 'f') rib(wall, u0, u1, i, next);
    else if (kind === 'S') strip(wall, u0, u1, -0.55, next);
    else if (kind === 'D') recess(wall, u0, u1, next);
    else balconies(wall, u0, u1, next);
  });
}

/** A blank slab of concrete, poured storey by storey, that ends higher than the roof. */
function rib(wall: Wall, u0: number, u1: number, order: number, next: () => number) {
  const out = [0.45, 1.15, 0.75, 1.4][(order + Math.floor(next() * 2)) % 4];
  const top = TOP + 0.7 + next() * 2.4;
  const paint = CONCRETE[Math.floor(next() * CONCRETE.length)];
  wall.block(paint, u0, u1, HEM, top, -0.55, out);
  // Seen from behind, over the roof.
  wall.patch(paint, [
    [u1, TOP, -0.55],
    [u0, TOP, -0.55],
    [u0, top, -0.55],
    [u1, top, -0.55],
  ]);
  for (let f = 0; f <= FLOORS; f++) {
    const v = PODIUM + f * FLOOR;
    wall.face(JOINT, u0, u1, v - 0.025, v + 0.025, out + 0.012);
  }
  // A narrow slot of small windows runs up the middle of some of the wide ones.
  if (u1 - u0 > 3 && next() < 0.35) {
    const middle = u0 + (u1 - u0) * (next() < 0.5 ? 0.22 : 0.78);
    for (let f = 0; f < FLOORS; f++) {
      const v = PODIUM + f * FLOOR + 1.3;
      wall.window('dark', middle - 0.28, middle + 0.28, v, v + 0.8, out + 0.015);
    }
  }
}

/** Windows over dark panels, one storey over another, at the bottom of a slot. */
function strip(wall: Wall, u0: number, u1: number, depth: number, next: () => number) {
  wall.reveal(MAUVE, u0, u1, HEM, TOP, depth);
  wall.face(MAUVE, u0, u1, HEM, PODIUM, depth);
  for (let f = 0; f < FLOORS; f++) {
    const v = PODIUM + f * FLOOR;
    const sill = 0.95;
    wall.face(PANELS[Math.floor(next() * PANELS.length)], u0, u1, v, v + sill, depth);
    wall.window(pick(next), u0, u1, v + sill, v + 2.3, depth, tint(next));
    wall.face(MAUVE, u0, u1, v + 2.3, v + FLOOR, depth);
    if (next() < 0.1)
      wall.block(['metal', 0xd9d9d4], u0 + 0.15, u1 - 0.15, v + 0.2, v + 0.75, depth, depth + 0.35);
  }
}

function recess(wall: Wall, u0: number, u1: number, next: () => number) {
  const depth = -3;
  wall.reveal(MAUVE, u0, u1, HEM, TOP + 0.5, depth);
  const slot = (u1 - u0) * 0.32;
  wall.face(MAUVE, u0 + slot, u1 - slot, HEM, TOP + 0.5, depth + 0.5);
  strip(wall, u0, u0 + slot, depth, next);
  strip(wall, u1 - slot, u1, depth, next);
  // Service balconies cross the recess every few storeys.
  for (let f = 2; f < FLOORS; f += 3) {
    const v = PODIUM + f * FLOOR;
    wall.block(PARAPET, u0, u1, v - 0.12, v + 0.75, depth + 0.5, depth + 1.1);
  }
}

function balconies(wall: Wall, u0: number, u1: number, next: () => number) {
  const middle = (u0 + u1) / 2;
  wall.face(MAUVE, u0, u1, HEM, PODIUM, -0.4);
  for (let f = 0; f < FLOORS; f++) {
    const v = PODIUM + f * FLOOR;
    // Two halves that step in and out in turns.
    for (const [a, b, half] of [
      [u0, middle, 0],
      [middle, u1, 1],
    ] as const) {
      const out = (f + half) % 2 ? 1.25 : 0.8;
      wall.block(PARAPET, a, b, v - 0.16, v + 0.98, -0.4, out);
      wall.window(pick(next), a, b, v + 0.98, v + FLOOR - 0.16, out - 0.35, tint(next));
      for (const u of [a, b - 0.09])
        wall.block(['metal', 0x3a383b], u, u + 0.09, v + 0.98, v + FLOOR - 0.16, -0.4, out - 0.3);
    }
    if (next() < 0.16)
      wall.block(['metal', 0xdededa], u0 + 0.3, u0 + 1.1, v + 0.2, v + 0.75, 1.25, 1.6);
  }
}

const pick = (next: () => number) => GLASS[Math.floor(next() * GLASS.length)];
const tint = (next: () => number) => {
  const level = Math.round((0.6 + next() * 0.4) * 255);
  return (level << 16) | (level << 8) | level;
};
