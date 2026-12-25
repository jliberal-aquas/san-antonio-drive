import * as THREE from 'three';
import { inside, random, type Point } from '../../site/geometry';
import type { World } from '../../site/world';
import { CELL, cutout } from '../materials/scans';
import { leafMaterial } from './plants';

const CHUNK = 40;
/** Beyond these metres a tuft is smaller than a pixel or two: the painted grass is enough. */
const SEEN = 95;
/** Metres of loose grass on each side of the roads, and tufts per square metre. */
const REACH = 13;
const DENSITY = 4;

/** One number for each square of a grid. */
const square = (column: number, row: number) => (column + 32768) * 65536 + row + 32768;
const SQUARE = 1.2;

/** Squares where no grass grows: streets with their pavements, buildings, car parks and drives. */
function pavedSquares(world: World, paved: readonly (readonly Point[])[]) {
  const squares = new Set<number>();
  const fill = (
    [x0, x1, z0, z1]: readonly number[],
    covered: (x: number, z: number) => boolean,
  ) => {
    for (let c = Math.floor(x0 / SQUARE); c <= Math.ceil(x1 / SQUARE); c++)
      for (let r = Math.floor(z0 / SQUARE); r <= Math.ceil(z1 / SQUARE); r++)
        if (covered(c * SQUARE, r * SQUARE)) squares.add(square(c, r));
  };
  for (const { points, half } of world.network.roads) {
    const reach = half + 2.7;
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]];
      const box = [
        Math.min(a[0], b[0]) - reach,
        Math.max(a[0], b[0]) + reach,
        Math.min(a[1], b[1]) - reach,
        Math.max(a[1], b[1]) + reach,
      ];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const long = dx * dx + dz * dz || 1;
      fill(box, (x, z) => {
        const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / long));
        return (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2 <= reach * reach;
      });
    }
  }
  const solid = [
    ...world.buildings.map(({ outline }) => outline),
    ...world.data.areas
      .filter(({ type }) => type === 'parking' || type === 'mall_site')
      .map(({ points }) => points),
    ...paved,
  ];
  for (const outline of solid) {
    const [xs, zs] = [0, 1].map((axis) => outline.map((point) => point[axis]));
    fill([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], (x, z) =>
      inside(outline, x, z),
    );
  }
  return squares;
}

/** Blades that stand up at the side of the road, where the eye is close to the ground. */
export function buildLawn(world: World, paved: readonly (readonly Point[])[]): THREE.Group {
  const group = new THREE.Group();
  const { network } = world;
  const next = random(404);
  const chunks = new Map<number, number[]>();
  const taken = new Set<number>();
  const paving = pavedSquares(world, paved);
  const open = (x: number, z: number) =>
    !paving.has(square(Math.round(x / SQUARE), Math.round(z / SQUARE)));
  for (const road of network.roads) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const [a, b] = [road.points[i], road.points[i + 1]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [ux, uz] = [(b[0] - a[0]) / (long || 1), (b[1] - a[1]) / (long || 1)];
      const count = Math.round(long * (REACH - 2) * 2 * DENSITY);
      for (let k = 0; k < count; k++) {
        const along = next() * long;
        const across = (road.half + 2 + next() * (REACH - 2)) * (next() < 0.5 ? 1 : -1);
        const [x, z] = [a[0] + ux * along - uz * across, a[1] + uz * along + ux * across];
        // Where two roads are close, only one of them plants.
        const cell = square(Math.round(x * 2.8), Math.round(z * 2.8));
        if (taken.has(cell)) continue;
        taken.add(cell);
        if (!open(x, z)) continue;
        const key = square(Math.floor(x / CHUNK), Math.floor(z / CHUNK));
        let list = chunks.get(key);
        if (!list) chunks.set(key, (list = []));
        list.push(x, world.meshHeight(x, z), z);
      }
    }
  }
  const material = leafMaterial(tuft(), 0.6);
  const geometry = cards();
  const matrix = new THREE.Matrix4();
  const [turn, size, place] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()];
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  for (const list of chunks.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length / 3);
    for (let i = 0; i < list.length / 3; i++) {
      const scale = 0.55 + next() ** 2 * 0.95;
      turn.setFromAxisAngle(up, next() * Math.PI);
      place.fromArray(list, i * 3);
      place.y -= 0.02;
      mesh.setMatrixAt(
        i,
        matrix.compose(place, turn, size.set(scale, scale * (0.7 + next() * 0.6), scale)),
      );
      // Dry clumps grow together, among the green ones.
      const patch = Math.sin(place.x * 0.31 + 2) * Math.sin(place.z * 0.27) + (next() - 0.5) * 0.9;
      const dry = patch > 0.45 ? 0.75 + next() * 0.35 : next() ** 3 * 0.5;
      const light = 0.7 + next() * 0.75;
      mesh.setColorAt(i, tint.setRGB(light * (1 + dry * 0.5), light, light * (1 - dry * 0.5)));
    }
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

/** Draw only the grass that is near the camera. */
export function trimLawn(lawn: THREE.Object3D, eye: THREE.Vector3) {
  for (const mesh of lawn.children as THREE.InstancedMesh[]) {
    const { center, radius } = mesh.boundingSphere!;
    mesh.visible = center.distanceTo(eye) < SEEN + radius;
  }
}

function cards() {
  const [positions, normals, uvs, colors]: number[][] = [[], [], [], []];
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * Math.PI;
    const [c, s] = [Math.cos(angle) * 0.34, Math.sin(angle) * 0.34];
    const corners = [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 0],
      [1, 1],
      [-1, 1],
    ];
    for (const [side, high] of corners) {
      positions.push(c * side, high * 0.34, s * side);
      normals.push(0, 1, 0);
      uvs.push((side + 1) / 2, high);
      const light = 0.5 + high * 0.6;
      colors.push(light, light, light);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/** Scanned blades, leaning to both sides. */
function tuft() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 256];
  const draw = canvas.getContext('2d')!;
  const next = random(66);
  const sheet = cutout('blades');
  const kinds = sheet.width / CELL[0];
  for (let i = 0; i < 120; i++) {
    const high = 90 + next() * 150;
    const wide = 60 + next() * 45;
    const light = 0.75 + (i / 120) * 0.75;
    const dry = next() ** 2 * 0.6;
    const kind = Math.floor(next() * kinds) * CELL[0];
    draw.save();
    draw.translate(50 + next() * 412, 260);
    draw.rotate((next() - 0.5) * 0.9);
    draw.filter = `brightness(${light.toFixed(2)}) sepia(${dry.toFixed(2)})`;
    draw.drawImage(sheet, kind, 0, ...CELL, -wide / 2, -high, wide, high);
    draw.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
