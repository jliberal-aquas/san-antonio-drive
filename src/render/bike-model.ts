import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BIKE = { wheel: 0.29, axles: [0.62, -0.62] as const };

type BikeParts = Record<'paint' | 'glass' | 'dark' | 'lamp' | 'tail', THREE.BufferGeometry>;

/** A small motorbike with its rider, facing +x with the wheels on y = 0. */
export function bikeParts(): BikeParts {
  const parts: Record<keyof BikeParts, THREE.BufferGeometry[]> = {
    paint: [],
    glass: [],
    dark: [],
    lamp: [],
    tail: [],
  };
  /** Bar between two points of the side view, `side` metres off the middle. */
  const bar = (
    part: keyof BikeParts,
    [x1, y1]: readonly [number, number],
    [x2, y2]: readonly [number, number],
    thick: number,
    wide: number,
    side = 0,
  ) => {
    const size = Math.hypot(x2 - x1, y2 - y1);
    // A rounded bar: its ends are domes, a little beyond both points.
    const round = new THREE.CapsuleGeometry(0.5, 1, 5, 12);
    round.scale(thick, (size + thick * 0.6) / 2, wide);
    round.rotateZ(Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2);
    round.translate((x1 + x2) / 2, (y1 + y2) / 2, side);
    parts[part].push(round.toNonIndexed());
  };
  bar('dark', [0.62, 0.29], [0.4, 0.92], 0.06, 0.14);
  bar('dark', [-0.62, 0.29], [-0.05, 0.38], 0.07, 0.2);
  bar('dark', [-0.12, 0.38], [0.24, 0.42], 0.3, 0.24);
  bar('paint', [0.02, 0.76], [0.42, 0.84], 0.2, 0.24);
  bar('dark', [-0.62, 0.8], [0.04, 0.76], 0.1, 0.26);
  bar('paint', [-0.82, 0.86], [-0.5, 0.74], 0.12, 0.2);
  bar('paint', [0.44, 0.64], [0.86, 0.56], 0.04, 0.14);
  bar('dark', [0.36, 1], [0.4, 1.02], 0.05, 0.66);
  bar('lamp', [0.5, 0.86], [0.58, 0.86], 0.16, 0.16);
  bar('tail', [-0.86, 0.8], [-0.82, 0.8], 0.08, 0.14);
  // Rider: jacket in the colour of the bike, dark trousers and a helmet.
  bar('paint', [-0.28, 0.84], [-0.08, 1.4], 0.26, 0.4);
  for (const side of [-1, 1]) {
    bar('paint', [-0.1, 1.34], [0.14, 1.1], 0.11, 0.11, side * 0.25);
    bar('paint', [0.14, 1.1], [0.37, 1.04], 0.09, 0.09, side * 0.28);
    bar('dark', [-0.26, 0.86], [0.14, 0.76], 0.15, 0.14, side * 0.16);
    bar('dark', [0.14, 0.76], [0, 0.36], 0.12, 0.12, side * 0.18);
    bar('dark', [-0.04, 0.32], [0.18, 0.32], 0.08, 0.1, side * 0.18);
  }
  parts.dark.push(new THREE.SphereGeometry(0.15, 18, 14).translate(0, 1.55, 0).toNonIndexed());
  bar('glass', [0.08, 1.52], [0.1, 1.6], 0.12, 0.22);
  // Engine fins, exhaust and mirrors.
  for (let k = 0; k < 4; k++)
    bar('dark', [-0.02, 0.44 + k * 0.05], [0.2, 0.46 + k * 0.05], 0.02, 0.28);
  bar('lamp', [0, 0.3], [-0.72, 0.42], 0.07, 0.07, 0.17);
  for (const side of [-1, 1]) bar('dark', [0.36, 1.05], [0.32, 1.22], 0.05, 0.1, side * 0.32);
  return Object.fromEntries(
    Object.entries(parts).map(([name, list]) => [name, mergeGeometries(list)]),
  ) as BikeParts;
}
