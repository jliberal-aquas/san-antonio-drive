import * as THREE from 'three';
import { MeshBuilder, type Vec } from '../mesh-builder';

export type WheelParts = { tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry };

/** Alloy wheel with its axle along z, the same from both sides. */
export function wheelGeometry(radius: number, width: number, spokes = 5): WheelParts {
  const w = width / 2;
  const bead = radius * 0.7;
  const profile = [
    [bead, -w * 0.86],
    [radius * 0.76, -w * 0.98],
    [radius * 0.88, -w],
    [radius * 0.965, -w * 0.88],
    [radius, -w * 0.7],
    [radius, -w * 0.24],
    [radius * 0.982, -w * 0.2],
    [radius, -w * 0.16],
    [radius, w * 0.16],
    [radius * 0.982, w * 0.2],
    [radius, w * 0.24],
    [radius, w * 0.7],
    [radius * 0.965, w * 0.88],
    [radius * 0.88, w],
    [radius * 0.76, w * 0.98],
    [bead, w * 0.86],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const tyre = new THREE.LatheGeometry(profile, 40).rotateX(Math.PI / 2);

  const metal = new MeshBuilder().color(0xffffff);
  const dark = 0x2a2c2f;
  for (const side of [1, -1]) {
    const face = (points: Vec[]) => {
      const p = points.map(([x, y, z]): Vec => [x, y, z * side]);
      if (side > 0) metal.quad(p[0], p[1], p[2], p[3]);
      else metal.quad(p[3], p[2], p[1], p[0]);
    };
    const ring = (inner: Vec, outer: Vec, count: number) => {
      // Points as [radius, unused, depth].
      for (let i = 0; i < count; i++) {
        const [a, b] = [(i / count) * Math.PI * 2, ((i + 1) / count) * Math.PI * 2];
        const at = ([r, , z]: Vec, angle: number): Vec => [
          Math.cos(angle) * r,
          Math.sin(angle) * r,
          z,
        ];
        face([at(inner, a), at(outer, a), at(outer, b), at(inner, b)]);
      }
    };
    metal.color(0xffffff);
    ring([radius * 0.655, 0, w * 0.8], [radius * 0.71, 0, w * 0.9], 40);
    ring([radius * 0.63, 0, w * 0.55], [radius * 0.655, 0, w * 0.8], 40);
    metal.color(0x777b80);
    ring([radius * 0.6, 0, w * 0.1], [radius * 0.63, 0, w * 0.55], 40);
    // Brake disc behind the spokes.
    metal.color(0x9a9da0);
    ring([radius * 0.26, 0, w * 0.14], [radius * 0.55, 0, w * 0.14], 32);
    metal.color(dark);
    ring([0, 0, w * 0.2], [radius * 0.27, 0, w * 0.2], 20);
    ring([radius * 0.55, 0, w * 0.05], [radius * 0.62, 0, w * 0.05], 32);
    metal.color(0xffffff);
    ring([0, 0, w * 0.74], [radius * 0.075, 0, w * 0.72], 16);
    ring([radius * 0.075, 0, w * 0.72], [radius * 0.17, 0, w * 0.58], 20);
    for (let i = 0; i < spokes; i++) {
      for (const twin of [-1, 1]) {
        const middle = (i / spokes) * Math.PI * 2;
        const root = middle + twin * 0.17;
        const tip = middle + twin * 0.24;
        const at = (r: number, angle: number, across: number, z: number): Vec => [
          Math.cos(angle) * r - Math.sin(angle) * across,
          Math.sin(angle) * r + Math.cos(angle) * across,
          z,
        ];
        const [r1, r2] = [radius * 0.13, radius * 0.66];
        const [h1, h2] = [radius * 0.05, radius * 0.036];
        const [z1, z2] = [w * 0.62, w * 0.82];
        const deep = w * 0.3;
        const [a, b] = [at(r1, root, -h1, z1), at(r2, tip, -h2, z2)];
        const [c, d] = [at(r2, tip, h2, z2), at(r1, root, h1, z1)];
        const sink = ([x, y, z]: Vec): Vec => [x, y, z - deep];
        metal.color(0xffffff);
        face([a, b, c, d]);
        metal.color(0x55585c);
        face([sink(a), sink(b), b, a]);
        face([d, c, sink(c), sink(d)]);
      }
    }
    // Caliper.
    metal.color(0xa01c1c);
    const block = (angle: number, r: number): Vec => [
      Math.cos(angle) * r,
      Math.sin(angle) * r,
      w * 0.3,
    ];
    face([
      block(2.6, radius * 0.4),
      block(2.6, radius * 0.57),
      block(3.2, radius * 0.57),
      block(3.2, radius * 0.4),
    ]);
  }
  return { tyre, rim: metal.geometry() };
}
