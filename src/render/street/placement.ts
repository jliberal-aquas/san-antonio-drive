import { inside, nearest, OutlineIndex, random, type Point } from '../../site/geometry';
import { SIDEWALK, type Road } from '../../site/roads';
import type { World } from '../../site/world';

export type Spot = {
  x: number;
  z: number;
  /** Direction of travel beside this spot. */
  heading: number;
  /** Metres from the start of the road. */
  station: number;
};

const CELL = 6;
/** Largest radius for which a wall is looked for. */
const WIDEST = 8;

/** Finds free ground beside the roads and remembers what is taken. */
export class Placement {
  next = random(4711);
  private readonly taken = new Map<string, { x: number; z: number; radius: number }[]>();
  private readonly walls: OutlineIndex<{ outline: Point[] }>;

  constructor(readonly world: World) {
    const rings = world.buildings.map(({ outline }) => ({ outline: [...outline, outline[0]] }));
    this.walls = new OutlineIndex(rings, WIDEST);
  }

  /** Works with its own series of random numbers, so that what comes later does not change. */
  aside(seed: number, work: () => void) {
    const own = this.next;
    this.next = random(seed);
    work();
    this.next = own;
  }

  road(id: string): Road {
    return this.world.network.roads.find((road) => road.id === id)!;
  }

  between(low: number, high: number) {
    return low + this.next() * (high - low);
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)];
  }

  height(x: number, z: number) {
    return this.world.surface(x, z, -Infinity).height;
  }

  take(x: number, z: number, radius: number) {
    const reach = Math.ceil(radius / CELL);
    const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        const key = `${cx + i}/${cz + j}`;
        const list = this.taken.get(key);
        if (list) list.push({ x, z, radius });
        else this.taken.set(key, [{ x, z, radius }]);
      }
    }
  }

  /** Whether a disc is clear of buildings, roads (with their pavements) and everything placed. */
  free(x: number, z: number, radius: number, fromRoad = SIDEWALK + 0.4 + radius): boolean {
    const near = this.taken.get(`${Math.floor(x / CELL)}/${Math.floor(z / CELL)}`) ?? [];
    if (near.some((item) => Math.hypot(item.x - x, item.z - z) < item.radius + radius)) {
      return false;
    }
    if (this.world.network.hits(x, z).some((hit) => hit.margin < fromRoad)) return false;
    if (this.world.network.onDeck(x, z).distance < 7) return false;
    return !this.indoors(x, z, radius);
  }

  indoors(x: number, z: number, radius: number): boolean {
    return this.walls
      .near(x, z)
      .some(({ outline }) => inside(outline, x, z) || nearest(outline, x, z).distance < radius);
  }

  /**
   * Spots along the right-hand side of a road, `out` metres from the edge of the asphalt.
   * With `side` -1, along its left-hand side.
   */
  verge(
    id: string,
    every: number,
    out: number,
    from = -Infinity,
    to = Infinity,
    side: 1 | -1 = 1,
  ): Spot[] {
    const { points, stations, half } = this.road(id);
    const spots: Spot[] = [];
    let i = 0;
    for (let s = every / 2; s < stations[stations.length - 1]; s += every) {
      while (stations[i + 1] < s) i++;
      const [a, b] = [points[i], points[i + 1]];
      const size = stations[i + 1] - stations[i];
      const t = (s - stations[i]) / size;
      const [ux, uz] = [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
      const x = a[0] + (b[0] - a[0]) * t - uz * (half + out) * side;
      const z = a[1] + (b[1] - a[1]) * t + ux * (half + out) * side;
      if (x < from || x > to) continue;
      spots.push({ x, z, heading: Math.atan2(uz, ux), station: s });
    }
    return spots;
  }
}
