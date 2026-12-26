import { nearest, type Point } from './geometry';
import { SOUTH_STREETS, TOWN_CENTRE, type RoadNetwork } from './roads';

const known = new WeakMap<RoadNetwork, (readonly Point[])[]>();

/** The avenue and the streets of the town: buildings show their front to the nearest one. */
export function mainStreets(network: RoadNetwork): readonly (readonly Point[])[] {
  let lines = known.get(network);
  if (!lines) {
    const ids = new Set(['westbound', ...TOWN_CENTRE, ...SOUTH_STREETS]);
    lines = network.roads.filter(({ id }) => ids.has(id)).map(({ points }) => points);
    known.set(network, lines);
  }
  return lines;
}

/** Whether a wall, from `a` to `b` and looking to `heading`, is the face that a building shows. */
export function isFront(network: RoadNetwork, a: Point, b: Point, heading: number): boolean {
  const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const { near, points } = mainStreets(network)
    .map((line) => ({ points: line, near: nearest(line, mx, mz) }))
    .reduce((best, item) => (item.near.distance < best.near.distance ? item : best));
  const [p, q] = [points[near.index], points[near.index + 1]];
  const toward = Math.atan2(p[1] + (q[1] - p[1]) * near.t - mz, p[0] + (q[0] - p[0]) * near.t - mx);
  return Math.cos(toward - heading) > 0.6;
}
