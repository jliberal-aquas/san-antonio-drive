import { clamp, lerp, smoothstep } from '../../site/geometry';

/** Side view as [distance from the front, height] pairs, in metres. */
type Outline = readonly (readonly [number, number])[];

export type CarShape = {
  /** Length of the shell. The nose and the tail bulge a little beyond it. */
  shell: number;
  nose: number;
  tail: number;
  width: number;
  sill: number;
  wheel: number;
  axles: readonly [number, number];
  /** Centre line over bonnet, windscreen, roof and boot. */
  top: Outline;
  /** Lower edge of the side windows. */
  belt: Outline;
  /** Windscreen from its base to the roof, and rear window from the roof to its base. */
  screen: readonly [number, number];
  back: readonly [number, number];
  /** Width of the roof as a share of the body. */
  roof: number;
  /** Shut lines of the doors. */
  doors: readonly number[];
  /** Ends of the row of side windows. */
  glass: readonly [number, number];
  /** Black plastic along sills and arches. */
  rugged: boolean;
  box: boolean;
};

export const SHAPES = {
  saloon: {
    shell: 4.34,
    nose: 0.1,
    tail: 0.13,
    width: 1.78,
    sill: 0.22,
    wheel: 0.325,
    axles: [0.86, 3.41],
    top: [
      [0, 0.7],
      [0.1, 0.775],
      [0.5, 0.875],
      [1, 0.95],
      [1.28, 0.99],
      [1.6, 1.17],
      [1.95, 1.335],
      [2.2, 1.4],
      [2.55, 1.43],
      [2.95, 1.41],
      [3.3, 1.335],
      [3.65, 1.19],
      [3.92, 1.075],
      [4.1, 1.055],
      [4.28, 1.04],
      [4.34, 0.99],
    ],
    belt: [
      [0, 0.7],
      [1.2, 0.93],
      [2.4, 0.955],
      [3.5, 1],
      [4.34, 1.01],
    ],
    screen: [1.28, 2.04],
    back: [3.08, 3.88],
    roof: 0.69,
    doors: [1.33, 2.38, 3.3],
    glass: [1.52, 3.62],
    rugged: false,
    box: false,
  },
  hatchback: {
    shell: 3.82,
    nose: 0.09,
    tail: 0.1,
    width: 1.7,
    sill: 0.22,
    wheel: 0.305,
    axles: [0.78, 3.2],
    top: [
      [0, 0.74],
      [0.1, 0.825],
      [0.45, 0.925],
      [0.85, 0.99],
      [1.02, 1.025],
      [1.35, 1.24],
      [1.68, 1.41],
      [2, 1.475],
      [2.5, 1.49],
      [3.1, 1.455],
      [3.4, 1.41],
      [3.58, 1.25],
      [3.72, 1.04],
      [3.82, 0.93],
    ],
    belt: [
      [0, 0.74],
      [1, 0.96],
      [2.2, 0.985],
      [3.4, 1.06],
      [3.82, 1.08],
    ],
    screen: [1.02, 1.76],
    back: [3.42, 3.7],
    roof: 0.72,
    doors: [1.12, 2.12, 2.96],
    glass: [1.26, 3.38],
    rugged: false,
    box: false,
  },
  suv: {
    shell: 4.36,
    nose: 0.1,
    tail: 0.1,
    width: 1.84,
    sill: 0.31,
    wheel: 0.365,
    axles: [0.86, 3.52],
    top: [
      [0, 0.88],
      [0.08, 0.975],
      [0.5, 1.065],
      [0.95, 1.125],
      [1.2, 1.155],
      [1.5, 1.38],
      [1.8, 1.565],
      [2.1, 1.645],
      [2.7, 1.665],
      [3.5, 1.625],
      [3.92, 1.57],
      [4.1, 1.4],
      [4.25, 1.17],
      [4.36, 1.04],
    ],
    belt: [
      [0, 0.88],
      [1.2, 1.09],
      [2.6, 1.12],
      [3.7, 1.2],
      [4.36, 1.24],
    ],
    screen: [1.2, 1.9],
    back: [3.94, 4.22],
    roof: 0.74,
    doors: [1.28, 2.32, 3.22],
    glass: [1.44, 3.94],
    rugged: true,
    box: false,
  },
  pickup: {
    shell: 4.99,
    nose: 0.09,
    tail: 0.02,
    width: 1.84,
    sill: 0.37,
    wheel: 0.385,
    axles: [0.9, 4.02],
    top: [
      [0, 0.93],
      [0.08, 1.02],
      [0.5, 1.11],
      [1, 1.165],
      [1.25, 1.19],
      [1.6, 1.44],
      [1.92, 1.635],
      [2.2, 1.7],
      [2.8, 1.705],
      [3.15, 1.665],
      [3.27, 1.45],
      [3.37, 1.17],
      [3.6, 1.15],
      [4.9, 1.15],
      [4.99, 1.1],
    ],
    belt: [
      [0, 0.93],
      [1.2, 1.12],
      [3.2, 1.14],
      [4.99, 1.14],
    ],
    screen: [1.25, 2.02],
    back: [3.16, 3.34],
    roof: 0.74,
    doors: [1.36, 2.36, 3.2],
    glass: [1.5, 3.14],
    rugged: true,
    box: false,
  },
  bus: {
    shell: 8.29,
    nose: 0.08,
    tail: 0.03,
    width: 2.35,
    sill: 0.36,
    wheel: 0.44,
    axles: [1.75, 6.35],
    top: [
      [0, 2.6],
      [0.15, 2.78],
      [0.5, 2.87],
      [4, 2.89],
      [7.8, 2.87],
      [8.2, 2.8],
      [8.29, 2.65],
    ],
    belt: [
      [0, 1.36],
      [8.29, 1.36],
    ],
    screen: [0, 0],
    back: [8.29, 8.29],
    roof: 0.9,
    doors: [0.42, 1.22],
    glass: [0.3, 8.02],
    rugged: false,
    box: true,
  },
} as const satisfies Record<string, CarShape>;

export type ShapeName = keyof typeof SHAPES;

/** Smooth curve through the points that never overshoots them. */
export function curve(points: Outline): (x: number) => number {
  const n = points.length;
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === n - 1) return slopes[n - 2];
    const [a, b] = [slopes[i - 1], slopes[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (points[i + 1][0] < x) i++;
    const width = points[i + 1][0] - points[i][0];
    const t = (x - points[i][0]) / width;
    const [a, b] = [points[i][1], points[i + 1][1]];
    return (
      a * (1 + 2 * t) * (1 - t) ** 2 +
      tangents[i] * width * t * (1 - t) ** 2 +
      b * t * t * (3 - 2 * t) +
      tangents[i + 1] * width * t * t * (t - 1)
    );
  };
}

/** Heights and widths of a body at any distance from its front. */
export class Form {
  readonly half: number;
  /** Highest point of the roof. */
  readonly crown: number;
  private readonly topLine: (x: number) => number;
  private readonly beltLine: (x: number) => number;

  constructor(readonly shape: CarShape) {
    this.half = shape.width / 2;
    this.topLine = curve(shape.top);
    this.beltLine = curve(shape.belt);
    this.crown = Math.max(...shape.top.map(([, y]) => y));
  }

  top(x: number) {
    return this.topLine(x);
  }

  belt(x: number) {
    return Math.min(this.beltLine(x), this.top(x) - 0.05);
  }

  /** Half width seen from above. */
  plan(x: number) {
    const { shell, box } = this.shape;
    const [front, rear] = box ? [0.35, 0.2] : [0.95, 0.8];
    const [a, b] = box ? [0.09, 0.05] : [0.2, 0.2];
    const nose = (1 - clamp(x / front, 0, 1)) ** 2.3;
    const tail = (1 - clamp((shell - x) / rear, 0, 1)) ** 2.8;
    return this.half * (1 - a * nose - b * tail);
  }

  /** Edge between the side and the roof or the bonnet: height and half width. */
  rail(x: number): readonly [number, number] {
    const [top, belt] = [this.top(x), this.belt(x)];
    const rise = clamp((top - belt - 0.05) / (this.crown - belt - 0.05), 0, 1);
    const height = Math.max(belt + 0.014, top - lerp(0.032, this.shape.box ? 0.12 : 0.075, rise));
    return [height, this.plan(x) * lerp(0.85, this.shape.roof, smoothstep(0, 1, rise))];
  }

  arch(x: number) {
    const { wheel, axles, sill } = this.shape;
    const reach = wheel + 0.065;
    for (const axle of axles) {
      const gap = reach * reach - (x - axle) ** 2;
      if (gap > 0) return wheel + Math.sqrt(gap);
    }
    // The bumper lifts behind the wheels, which show below it.
    const behind = clamp((x - axles[1] - reach) / 0.04, 0, 1);
    return this.shape.box ? sill : sill + 0.1 * behind;
  }
}
