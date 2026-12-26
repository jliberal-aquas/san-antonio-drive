import { inside, nearest, type Point } from './geometry';
import type { OsmArea } from './site-data';

export type CarPark = { id: number; name: string | null; points: readonly Point[] };
type Boxed = CarPark & { ring: Point[]; box: readonly [number, number, number, number] };

/** The mapped car parks: inside them the ways between the stalls have neither kerb nor pavement. */
export class CarParks {
  readonly list: readonly Boxed[];

  constructor(areas: readonly OsmArea[]) {
    this.list = areas
      .filter(
        ({ type, points }) => (type === 'parking' || type === 'mall_site') && points.length > 3,
      )
      .map(({ id, name, points }) => {
        const [xs, zs] = [0, 1].map((axis) => points.map((point) => point[axis]));
        const box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as const;
        return { id, name, points, ring: [...points, points[0]], box };
      });
  }

  /** Metres to the edge of the car park that is there: negative outside all of them. */
  depth(x: number, z: number, reach = 3): number {
    let best = -Infinity;
    for (const { points, ring, box } of this.list) {
      if (x < box[0] - reach || x > box[1] + reach || z < box[2] - reach || z > box[3] + reach)
        continue;
      const gap = nearest(ring, x, z).distance;
      best = Math.max(best, inside(points, x, z) ? gap : -gap);
    }
    return best;
  }

  has(x: number, z: number): boolean {
    return this.list.some(
      ({ points, box }) =>
        x > box[0] && x < box[1] && z > box[2] && z < box[3] && inside(points, x, z),
    );
  }
}
