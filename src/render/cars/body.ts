import * as THREE from 'three';
import { lerp } from '../../site/geometry';
import type { Form } from './form';
import type { Livery, Side } from './livery';

type Vec = [number, number, number];
/** Pieces of each stretch of a cross section, from the sill to the centre of the roof. */
const ROWS = [1, 3, 3, 2, 3, 5, 3, 4];
/** Rows below this one are drawn from the side; the others from above. */
const RAIL = ROWS.slice(0, 6).reduce((sum, count) => sum + count, 0);
const CAPS = [1, 0.95, 0.84, 0.62, 0.32, 0];

/** One continuous shell that faces +x, centred between its axles, with its wheels on y = 0. */
export function carBody(form: Form, livery: Livery, columns: number): THREE.BufferGeometry {
  const { shape } = form;
  const { shell, axles, wheel, sill } = shape;
  const middle = (axles[0] + axles[1]) / 2;
  const stations = stationsOf(form, columns);
  const sections = stations.map((x) => section(form, x));
  const rows = sections[0].length;

  // Shared vertices give one smooth skin.
  const points: Vec[] = [];
  const add = (point: Vec) => points.push(point) - 1;
  const grid = sections.map((line, i) =>
    [1, -1].map((side) =>
      line.map(([y, z], row) =>
        side < 0 && row === rows - 1 ? -1 : add([middle - stations[i], y, z * side]),
      ),
    ),
  );
  for (const [right, left] of grid) left[rows - 1] = right[rows - 1];

  const faces: { corners: number[]; side: Side }[] = [];
  const quad = (a: number, b: number, c: number, d: number, side: Side) =>
    faces.push({ corners: [a, b, c], side }, { corners: [a, c, d], side });
  for (let i = 0; i < grid.length - 1; i++) {
    for (let row = 0; row < rows - 1; row++) {
      const side: Side = row < RAIL ? 'side' : 'top';
      const [r1, r2] = [grid[i][0], grid[i + 1][0]];
      quad(r2[row], r1[row], r1[row + 1], r2[row + 1], side);
      const [l1, l2] = [grid[i][1], grid[i + 1][1]];
      quad(l1[row], l2[row], l2[row + 1], l1[row + 1], side);
    }
  }
  for (const end of ['front', 'rear'] as const) {
    const i = end === 'front' ? 0 : grid.length - 1;
    // The face also closes underneath, down to the middle of the bumper.
    const line: [number, number][] = [[sections[i][0][0], 0], ...sections[i]];
    const x = middle - stations[i];
    const bulge = end === 'front' ? shape.nose : -shape.tail;
    const centre = (line[0][0] + line[rows][0]) / 2;
    const rings = CAPS.map((share, level) =>
      level === 0
        ? grid[i].map((side) => [add([x, line[0][0], 0]), ...side])
        : [1, -1].map((side) =>
            line.map(([y, z]) =>
              add([x + bulge * (1 - share ** 2.4), lerp(centre, y, share), z * share * side]),
            ),
          ),
    );
    for (let level = 0; level < rings.length - 1; level++) {
      for (let row = 0; row < rows; row++) {
        for (const hand of [0, 1]) {
          const [outer, inner] = [rings[level][hand], rings[level + 1][hand]];
          const corners = [outer[row], inner[row], inner[row + 1], outer[row + 1]];
          if ((end === 'front') !== (hand === 0)) corners.reverse();
          quad(corners[0], corners[1], corners[2], corners[3], end);
        }
      }
    }
  }

  const out = new Output();
  const normals = smooth(points, faces);
  const uv = (point: Vec, side: Side) => {
    const x = middle - point[0];
    if (side === 'side') return livery.uv('side', x, point[1]);
    if (side === 'top') return livery.uv('top', x, point[2]);
    return livery.uv(side, point[2], point[1]);
  };
  for (const { corners, side } of faces) {
    for (const index of corners) out.add(points[index], normals[index], uv(points[index], side));
  }

  // Wheel wells and the floor.
  const black = livery.swatch('void');
  const reach = wheel + 0.065;
  for (const axle of axles) {
    for (let k = 0; k < 16; k++) {
      const [a, b] = [(k / 16) * Math.PI, ((k + 1) / 16) * Math.PI];
      const at = (angle: number, depth: number, hand: number): Vec => [
        middle - axle + Math.cos(angle) * reach,
        wheel + Math.sin(angle) * reach,
        hand * (form.plan(axle) * 0.965 - depth),
      ];
      out.quad([at(b, 0, 1), at(a, 0, 1), at(a, 0.4, 1), at(b, 0.4, 1)], black);
      out.quad([at(a, 0, -1), at(b, 0, -1), at(b, 0.4, -1), at(a, 0.4, -1)], black);
    }
  }
  const floor = (x: number, z: number): Vec => [middle - x, sill + 0.03, z];
  const inner = form.half - 0.36;
  out.quad([floor(shell, inner), floor(shell, -inner), floor(0, -inner), floor(0, inner)], black);
  // The wells close towards the middle of the car, without reaching the low nose.
  const [ahead, behind] = [axles[0] - reach, axles[1] + reach];
  for (const hand of [1, -1]) {
    const wall = (x: number, y: number): Vec => [middle - x, y, hand * inner];
    const corners = [
      wall(behind, sill),
      wall(ahead, sill),
      wall(ahead, wheel + reach),
      wall(behind, wheel + reach),
    ];
    out.quad(hand > 0 ? corners : corners.reverse(), black);
  }
  mirrors(form, livery, out, middle);
  return out.geometry();
}

function stationsOf(form: Form, columns: number): number[] {
  const { shell, axles, wheel, screen, back } = form.shape;
  const reach = wheel + 0.065;
  const list = Array.from({ length: columns + 1 }, (_, i) => (i / columns) * shell);
  for (const axle of axles) {
    for (let k = 0; k <= 14; k++) list.push(axle - Math.cos((k / 14) * Math.PI) * reach * 0.9995);
    list.push(axle - reach * 1.002, axle + reach * 1.002);
  }
  list.push(0.03, 0.07, 0.12, shell - 0.03, shell - 0.08, ...screen, ...back);
  const sorted = list.filter((x) => x >= 0 && x <= shell).sort((a, b) => a - b);
  return sorted.filter((x, i) => i === 0 || x - sorted[i - 1] > 0.0004);
}

/** Half of a cross section: height and half width of each row. */
function section(form: Form, x: number): [number, number][] {
  const w = form.plan(x);
  const [low, belt, top] = [form.arch(x), form.belt(x), form.top(x)];
  const [edge, wide] = form.rail(x);
  const arched = low > form.shape.sill + 0.01;
  const flare = arched ? 0.012 : 0;
  const keys: [number, number][] = [
    [low, w * (arched ? 0.985 : 0.94) + flare],
    [Math.min(lerp(low, belt, 0.3), low + 0.09), w * 0.985 + flare],
    [lerp(low, belt, 0.46), w * 0.992 + flare * 0.7],
    [lerp(low, belt, 0.76), w],
    [Math.max(lerp(low, belt, 0.8), belt - 0.075), w * 0.988],
    [belt, form.shape.box ? w * 0.985 : w * 0.935],
    [edge, wide],
    [lerp(edge, top, 0.62), wide * 0.72],
    [top, 0],
  ];
  const line: [number, number][] = [];
  for (let i = 0; i < ROWS.length; i++) {
    const [a, b] = [keys[i], keys[i + 1]];
    const [before, after] = [keys[Math.max(0, i - 1)], keys[Math.min(keys.length - 1, i + 2)]];
    // The top is flat across the middle of the car.
    const next = i === ROWS.length - 1 ? ([a[0], -a[1]] as const) : after;
    for (let k = 0; k < ROWS[i]; k++) {
      const t = k / ROWS[i];
      line.push([bend(before[0], a[0], b[0], next[0], t), bend(before[1], a[1], b[1], next[1], t)]);
    }
  }
  line.push([top, 0]);
  return line;
}

function bend(a: number, b: number, c: number, d: number, t: number) {
  const [m, n] = [(c - a) * 0.3, (d - b) * 0.3];
  const [t2, t3] = [t * t, t * t * t];
  return b * (2 * t3 - 3 * t2 + 1) + m * (t3 - 2 * t2 + t) + c * (3 * t2 - 2 * t3) + n * (t3 - t2);
}

function smooth(points: readonly Vec[], faces: readonly { corners: number[] }[]): Vec[] {
  const sums = points.map((): Vec => [0, 0, 0]);
  for (const { corners } of faces) {
    const [a, b, c] = corners.map((index) => points[index]);
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const index of corners) for (let k = 0; k < 3; k++) sums[index][k] += normal[k];
  }
  return sums.map(([x, y, z]) => {
    const size = Math.hypot(x, y, z) || 1;
    return [x / size, y / size, z / size];
  });
}

function mirrors(form: Form, livery: Livery, out: Output, middle: number) {
  const { screen, box } = form.shape;
  const x = box ? 0.05 : screen[0] + 0.36;
  const y = box ? 2.1 : form.belt(x) + 0.085;
  const reach = box ? form.half + 0.14 : form.plan(x) + 0.075;
  const size: Vec = box ? [0.07, 0.2, 0.11] : [0.075, 0.068, 0.118];
  for (const hand of [1, -1]) {
    const ball = new THREE.SphereGeometry(1, 14, 10).toNonIndexed();
    const place = ball.getAttribute('position');
    for (let i = 0; i < place.count; i++) {
      // A rounded box: flat behind, where the glass is.
      const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.55;
      const [px, py, pz] = [round(place.getX(i)), round(place.getY(i)), round(place.getZ(i))];
      const normal = new THREE.Vector3(place.getX(i), place.getY(i), place.getZ(i)).normalize();
      const at: Vec = [
        middle - x + Math.max(-0.45, px) * size[0],
        y + py * size[1],
        hand * reach + pz * size[2],
      ];
      out.add(at, normal.toArray(), livery.swatch(px < -0.45 ? 'chrome' : 'paint'));
    }
    const arm = (along: number, up: number, z: number): Vec => [
      middle - x + along,
      y + up,
      hand * z,
    ];
    const [near, far] = [reach - 0.18, reach - 0.06];
    const plate = [
      arm(-0.03, -0.055, near),
      arm(0.04, -0.055, near),
      arm(0.04, -0.03, far),
      arm(-0.03, -0.03, far),
    ];
    out.quad(plate, livery.swatch('plastic'));
    out.quad([...plate].reverse(), livery.swatch('plastic'));
  }
}

/** Collects triangles with their own normals. */
class Output {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];

  add(point: Vec, normal: Vec, uv: readonly [number, number]) {
    this.positions.push(...point);
    this.normals.push(...normal);
    this.uvs.push(...uv);
  }

  quad(corners: Vec[], uv: readonly [number, number]) {
    const [a, b, c, d] = corners.map((corner) => new THREE.Vector3(...corner));
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize().toArray();
    for (const point of [a, b, c, a, c, d]) this.add(point.toArray(), normal, uv);
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    return geometry;
  }
}
