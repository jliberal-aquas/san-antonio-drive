import * as THREE from 'three';
import type { World } from '../../site/world';
import { MeshBuilder, type Vec } from '../mesh-builder';
import type { Registry } from '../registry';
import { plain } from '../materials/surface';

/**
 * Lattice towers of the power line on the hill behind OPS. The photos show them; their exact
 * places are estimated.
 */
const LINE: readonly (readonly [number, number, number])[] = [
  // x, z and height
  [318, -432, 31],
  [476, -372, 34],
  [566, -262, 33],
  [664, -196, 31],
];
const ARMS = [
  [0.66, 4.6],
  [0.8, 3.9],
  [0.93, 3.1],
] as const;

export function buildPylons(world: World, registry: Registry): THREE.Group {
  const steel = new MeshBuilder();
  const cable = new MeshBuilder();
  const tips: Vec[][] = [];
  LINE.forEach(([x, z, height], i) => {
    const [before, after] = [LINE[Math.max(0, i - 1)], LINE[Math.min(LINE.length - 1, i + 1)]];
    const turn = Math.atan2(after[1] - before[1], after[0] - before[0]);
    const y = world.meshHeight(x, z) - 0.4;
    const at = (along: number, up: number, across: number): Vec => [
      x + Math.cos(turn) * along - Math.sin(turn) * across,
      y + up,
      z + Math.sin(turn) * along + Math.cos(turn) * across,
    ];
    lattice(steel, height, at);
    tips.push(
      ARMS.flatMap(([share, reach]) =>
        [-1, 1].map((side) => at(0, height * share - 1.3, side * reach)),
      ),
    );
    registry.add('pylon', `Torre eléctrica ${i + 1}`, x, y, z, height);
  });
  for (let i = 1; i < tips.length; i++)
    tips[i].forEach((end, k) => hang(cable, tips[i - 1][k], end));
  const group = new THREE.Group();
  group.add(steel.mesh(plain(0x8d9294, 0.55, 0.6)), cable.mesh(plain(0x2c2e30, 0.7, 0.3), false));
  return group;
}

function lattice(
  steel: MeshBuilder,
  height: number,
  at: (along: number, up: number, across: number) => Vec,
) {
  // Half of the width of the body: it narrows up to the first arm and then stays.
  const half = (up: number) => Math.max(0.55, 2.7 - (up / (height * 0.62)) * 2.15);
  const corners = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];
  const levels = [0];
  while (levels[levels.length - 1] < height - 0.6) {
    const last = levels[levels.length - 1];
    levels.push(Math.min(height, last + Math.max(1.3, half(last) * 1.7)));
  }
  for (let i = 0; i < levels.length - 1; i++) {
    const [low, high] = [levels[i], levels[i + 1]];
    corners.forEach(([a, b], k) => {
      const [c, d] = corners[(k + 1) % 4];
      const [h0, h1] = [half(low), half(high)];
      beam(steel, at(a * h0, low, b * h0), at(a * h1, high, b * h1), 0.16);
      beam(steel, at(a * h0, low, b * h0), at(c * h1, high, d * h1), 0.08);
      beam(steel, at(c * h0, low, d * h0), at(a * h1, high, b * h1), 0.08);
      beam(steel, at(a * h1, high, b * h1), at(c * h1, high, d * h1), 0.08);
    });
  }
  for (const [share, reach] of ARMS) {
    const up = height * share;
    for (const side of [-1, 1]) {
      const tip = at(0, up, side * reach);
      for (const along of [-1, 1]) {
        beam(steel, at(along * half(up), up, side * half(up)), tip, 0.1);
        beam(steel, at(along * half(up), up + 1.1, side * half(up)), tip, 0.08);
      }
      // String of insulators.
      beam(steel, tip, at(0, up - 1.3, side * reach), 0.2);
    }
  }
}

/** A square bar between two points. */
function beam(builder: MeshBuilder, from: Vec, to: Vec, thick: number) {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const along = b.clone().sub(a).normalize();
  const side = new THREE.Vector3(0, 1, 0).cross(along);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize().multiplyScalar(thick / 2);
  const up = along
    .clone()
    .cross(side)
    .normalize()
    .multiplyScalar(thick / 2);
  const ring = (point: THREE.Vector3) =>
    [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ].map(([s, u]): Vec => {
      const corner = point.clone().addScaledVector(side, s).addScaledVector(up, u);
      return [corner.x, corner.y, corner.z];
    });
  const [first, last] = [ring(a), ring(b)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    builder.quad(first[i], first[j], last[j], last[i]);
  }
}

function hang(builder: MeshBuilder, from: Vec, to: Vec) {
  const sag = Math.hypot(to[0] - from[0], to[2] - from[2]) * 0.035;
  const at = (t: number): Vec => [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
    from[2] + (to[2] - from[2]) * t,
  ];
  for (let i = 0; i < 14; i++) beam(builder, at(i / 14), at((i + 1) / 14), 0.05);
}
