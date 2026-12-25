import type { SiteData } from './site-data';

/**
 * Bare-earth approximation of the Copernicus grid. The source is a 30 m surface
 * model that includes roofs and trees; a morphological opening removes the
 * features narrower than two cells and a blur removes the steps.
 */
export class Relief {
  private readonly heights: Float64Array;
  private readonly columns: number;
  private readonly rows: number;

  constructor(private readonly grid: SiteData['terrain']) {
    this.columns = grid.columns;
    this.rows = grid.rows;
    let heights = Float64Array.from(grid.heights);
    heights = this.window(heights, (values) => Math.min(...values));
    heights = this.window(heights, (values) => Math.max(...values));
    for (let pass = 0; pass < 2; pass++) {
      heights = this.window(heights, (values) => values.reduce((a, b) => a + b) / values.length);
    }
    this.heights = heights;
  }

  private window(source: Float64Array, reduce: (values: number[]) => number) {
    const out = new Float64Array(source.length);
    for (let row = 0; row < this.rows; row++) {
      for (let column = 0; column < this.columns; column++) {
        const values = [];
        for (let r = Math.max(0, row - 1); r <= Math.min(this.rows - 1, row + 1); r++) {
          for (let c = Math.max(0, column - 1); c <= Math.min(this.columns - 1, column + 1); c++) {
            values.push(source[r * this.columns + c]);
          }
        }
        out[row * this.columns + column] = reduce(values);
      }
    }
    return out;
  }

  at(x: number, z: number): number {
    const { x0, z0, step } = this.grid;
    const column = Math.min(this.columns - 1.001, Math.max(0, (x - x0) / step));
    const row = Math.min(this.rows - 1.001, Math.max(0, (z - z0) / step));
    const c = Math.floor(column);
    const r = Math.floor(row);
    const [u, v] = [column - c, row - r];
    const value = (i: number, j: number) => this.heights[(r + j) * this.columns + c + i];
    return (
      (value(0, 0) * (1 - u) + value(1, 0) * u) * (1 - v) +
      (value(0, 1) * (1 - u) + value(1, 1) * u) * v
    );
  }
}

/**
 * Smooth road profile: follow the ground loosely, honour fixed heights exactly.
 * `length` is how many metres of road the smoothing spans.
 */
export function profile(
  ground: readonly number[],
  fixed: ReadonlyMap<number, number>,
  step: number,
  length: number,
): number[] {
  const pull = (step / length) ** 2;
  const heights = [...ground];
  for (const [index, height] of fixed) heights[index] = height;
  const last = heights.length - 1;
  // Solve the tridiagonal system h - (h[i-1] - 2h + h[i+1]) / pull = ground.
  const upper = new Array<number>(heights.length).fill(0);
  const right = new Array<number>(heights.length).fill(0);
  for (let i = 0; i <= last; i++) {
    const pinned = fixed.get(i);
    if (pinned !== undefined) {
      right[i] = pinned;
      continue;
    }
    const neighbours = (i > 0 ? 1 : 0) + (i < last ? 1 : 0);
    const divisor = pull + neighbours - (i > 0 ? upper[i - 1] : 0);
    upper[i] = i < last ? 1 / divisor : 0;
    right[i] = (pull * ground[i] + (i > 0 ? right[i - 1] : 0)) / divisor;
  }
  heights[last] = right[last];
  for (let i = last - 1; i >= 0; i--) heights[i] = right[i] + upper[i] * heights[i + 1];
  return heights;
}
