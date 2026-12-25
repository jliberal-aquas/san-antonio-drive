export type Point = readonly [number, number];

export const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (low: number, high: number, value: number) => {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Resample a line so that no step is longer than `step`, keeping every original corner. */
export function densify(points: readonly Point[], step: number, closed = false): Point[] {
  const source = closed ? [...points, points[0]] : points;
  const out: Point[] = [source[0]];
  for (let i = 1; i < source.length; i++) {
    const [ax, az] = source[i - 1];
    const [bx, bz] = source[i];
    const parts = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= parts; k++) out.push([lerp(ax, bx, k / parts), lerp(az, bz, k / parts)]);
  }
  return out;
}

/** Round the corners of a line without moving its ends (Chaikin). */
export function soften(points: readonly Point[], rounds: number): Point[] {
  let line = [...points];
  for (let round = 0; round < rounds; round++) {
    const next: Point[] = [line[0]];
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]];
      next.push([lerp(a[0], b[0], 0.25), lerp(a[1], b[1], 0.25)]);
      next.push([lerp(a[0], b[0], 0.75), lerp(a[1], b[1], 0.75)]);
    }
    next.push(line[line.length - 1]);
    line = next;
  }
  return line;
}

export function lengths(points: readonly Point[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    out.push(out[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return out;
}

export type Hit = { distance: number; side: number; index: number; t: number };

/** Closest point of a segment. `side` is positive to the right of the travel direction. */
export function hitSegment(a: Point, b: Point, x: number, z: number, index: number): Hit {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const square = dx * dx + dz * dz || 1e-9;
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / square, 0, 1);
  const px = x - a[0] - t * dx;
  const pz = z - a[1] - t * dz;
  const side = (dx * (z - a[1]) - dz * (x - a[0])) / Math.sqrt(square);
  return { distance: Math.hypot(px, pz), side, index, t };
}

/** Squared distance to a segment. Starting the game asks for it millions of times. */
export function squareTo(a: Point, b: Point, x: number, z: number): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const [ox, oz] = [x - a[0], z - a[1]];
  const t = Math.min(1, Math.max(0, (ox * dx + oz * dz) / (dx * dx + dz * dz || 1e-9)));
  const [px, pz] = [ox - t * dx, oz - t * dz];
  return px * px + pz * pz;
}

export function nearest(points: readonly Point[], x: number, z: number): Hit {
  let [least, index] = [Infinity, -1];
  for (let i = 0; i < points.length - 1; i++) {
    const square = squareTo(points[i], points[i + 1], x, z);
    if (square < least) [least, index] = [square, i];
  }
  if (index < 0) return { distance: Infinity, side: 0, index: 0, t: 0 };
  return hitSegment(points[index], points[index + 1], x, z, index);
}

export function inside(outline: readonly Point[], x: number, z: number): boolean {
  let result = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, zi] = outline[i];
    const [xj, zj] = outline[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) result = !result;
  }
  return result;
}

/** Repeatable random numbers: the same seed always builds the same street. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Spatial index of line segments. */
export class SegmentIndex<T> {
  private readonly cells = new Map<number, { owner: T; index: number }[]>();

  constructor(
    private readonly size: number,
    private readonly reach: number,
  ) {}

  private key(column: number, row: number) {
    return (column + 5000) * 10000 + row + 5000;
  }

  add(owner: T, points: readonly Point[]) {
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]];
      const cell = (value: number) => Math.floor(value / this.size);
      const x1 = cell(Math.max(a[0], b[0]) + this.reach);
      const z1 = cell(Math.max(a[1], b[1]) + this.reach);
      for (let c = cell(Math.min(a[0], b[0]) - this.reach); c <= x1; c++) {
        for (let r = cell(Math.min(a[1], b[1]) - this.reach); r <= z1; r++) {
          const key = this.key(c, r);
          const list = this.cells.get(key);
          if (list) list.push({ owner, index: i });
          else this.cells.set(key, [{ owner, index: i }]);
        }
      }
    }
  }

  /** Every segment closer than `reach`, and possibly a few farther ones. */
  at(x: number, z: number) {
    return this.cells.get(this.key(Math.floor(x / this.size), Math.floor(z / this.size))) ?? [];
  }
}

/** Turn the corners of a mapped line into the curve a car can follow. */
export function rounded(points: readonly Point[], passes: number): Point[] {
  let line = densify(points, 2);
  for (let pass = 0; pass < passes; pass++) {
    line = line.map((point, i) => {
      if (i === 0 || i === line.length - 1) return point;
      const [a, b] = [line[i - 1], line[i + 1]];
      return [(a[0] + 2 * point[0] + b[0]) / 4, (a[1] + 2 * point[1] + b[1]) / 4];
    });
  }
  return line;
}

/** Outlines sorted by squares of ground, to find the few that stand near a place. */
export class OutlineIndex<T extends { outline: readonly Point[] }> {
  private readonly cells = new Map<string, T[]>();

  /** `reach` is the farthest from an outline at which it is still found. */
  constructor(
    items: readonly T[],
    reach: number,
    private readonly cell = 24,
  ) {
    for (const item of items) {
      const [xs, zs] = [0, 1].map((axis) => item.outline.map((point) => point[axis]));
      const at = (value: number) => Math.floor(value / cell);
      for (let i = at(Math.min(...xs) - reach); i <= at(Math.max(...xs) + reach); i++) {
        for (let j = at(Math.min(...zs) - reach); j <= at(Math.max(...zs) + reach); j++) {
          const key = `${i}/${j}`;
          const list = this.cells.get(key);
          if (list) list.push(item);
          else this.cells.set(key, [item]);
        }
      }
    }
  }

  near(x: number, z: number): readonly T[] {
    return this.cells.get(`${Math.floor(x / this.cell)}/${Math.floor(z / this.cell)}`) ?? [];
  }
}

const turned = (outline: readonly Point[]) =>
  outline.reduce((sum, [x, z], i) => {
    const [nx, nz] = outline[(i + 1) % outline.length];
    return sum + x * nz - nx * z;
  }, 0) / 2;

/** Square metres inside an outline. */
export const area = (outline: readonly Point[]) => Math.abs(turned(outline));

/** The same outline without a repeated end, and always turning the same way. */
export function clockwise(outline: readonly Point[]): Point[] {
  const open = [...outline];
  const [first, last] = [open[0], open[open.length - 1]];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05) open.pop();
  return turned(open) > 0 ? open.reverse() : open;
}

/** Rectangle whose first side looks towards `heading`. */
export function rectangle(
  x: number,
  z: number,
  width: number,
  depth: number,
  heading: number,
): Point[] {
  const [nx, nz] = [Math.cos(heading), Math.sin(heading)];
  const at = (u: number, d: number): Point => [x + nz * u + nx * d, z - nx * u + nz * d];
  const [w, d] = [width / 2, depth / 2];
  return [at(-w, d), at(w, d), at(w, -d), at(-w, -d)];
}
