import { clamp, random } from '../site/geometry';
import {
  CASTORES_LINES,
  PICACHO_STREETS,
  SIDEWALK,
  SOUTH_STREETS,
  TOWN_CENTRE,
  TOWN_CLIMB,
} from '../site/roads';
import type { World } from '../site/world';
import type { Car } from './car';

type WalkPoint = {
  x: number;
  z: number;
  y: number;
  /** Ground where people step back to: the pavement ends just before it. */
  low: number;
  heading: number;
};
/** A stretch of pavement between two side streets. */
type Walk = { points: WalkPoint[]; pace: number };

export type Person = {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Metres per second. Zero for somebody who waits. */
  speed: number;
  height: number;
  /** Metres walked, which move arms and legs. */
  stride: number;
  look: number;
  walk: Walk;
  s: number;
  direction: 1 | -1;
  /** Metres from the kerb now, and where this person prefers to walk. */
  out: number;
  lane: number;
};

const STEP = 2;
/** As far from the kerb as people step back from a car. Its side reaches 2.1 m at most. */
const REFUGE = 2.4;
/** Estimated from the bus stops seen in the videos. */
const STOPS: readonly [string, number][] = [
  ['westbound', 246],
  ['westbound', 452],
  ['eastbound', 566],
  ['westbound', -560],
  ['eastbound', 120],
];

export class People {
  readonly everyone: Person[] = [];
  private readonly walks: Walk[] = [];
  private readonly start: Person[];

  constructor(world: World) {
    const next = random(1810);
    for (const id of ['eastbound', 'westbound']) this.layWalks(world, id, next);
    const total = this.walks.reduce((sum, walk) => sum + walk.points.length, 0);
    for (const walk of this.walks) {
      const groups = Math.max(1, Math.round((walk.points.length / total) * 38));
      for (let i = 0; i < groups; i++) {
        const direction = next() < 0.5 ? 1 : -1;
        const s = ((i + 0.2 + next() * 0.6) / groups) * (walk.points.length - 1) * STEP;
        const pair = next() < 0.4;
        this.add(walk, s, direction, 0, false, next);
        if (pair) this.add(walk, s, direction, 1, next() < 0.3, next);
      }
    }
    for (const [id, x] of STOPS) this.addWaiting(world, id, x, next);
    const { main, loop, fraternidad } = CASTORES_LINES;
    this.addNeighbours(world, [main, loop, ...fraternidad], 45, 306);
    this.addNeighbours(world, PICACHO_STREETS, 70, 1511);
    this.addNeighbours(world, TOWN_CENTRE, 7, 1683);
    this.addNeighbours(world, TOWN_CLIMB, 80, 1684);
    this.addNeighbours(world, SOUTH_STREETS, 26, 2261);
    this.start = this.everyone.map((person) => ({ ...person }));
  }

  /** A few people on the pavements of a neighbourhood: one for every `share` steps. */
  private addNeighbours(world: World, streets: readonly string[], share: number, seed: number) {
    const next = random(seed);
    const known = this.walks.length;
    for (const id of streets) this.layWalks(world, id, next);
    for (const walk of this.walks.slice(known)) {
      const count = Math.ceil(walk.points.length / share);
      for (let i = 0; i < count; i++) {
        const s = ((i + next()) / count) * (walk.points.length - 1) * STEP;
        this.add(walk, s, next() < 0.5 ? 1 : -1, 0, next() < 0.2, next);
      }
    }
  }

  reset() {
    this.everyone.forEach((person, i) => Object.assign(person, this.start[i]));
  }

  private layWalks(world: World, id: string, next: () => number) {
    const road = world.network.roads.find((item) => item.id === id)!;
    let points: WalkPoint[] = [];
    const flush = () => {
      if (points.length > 12) this.walks.push({ points, pace: 1.05 + next() * 0.35 });
      points = [];
    };
    const { stations, half } = road;
    let i = 0;
    for (let s = 0; s < stations[stations.length - 1]; s += STEP) {
      while (stations[i + 1] < s) i++;
      const [a, b] = [road.points[i], road.points[i + 1]];
      const size = stations[i + 1] - stations[i];
      const t = (s - stations[i]) / size;
      const [ux, uz] = [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
      const [x, z] = [a[0] + (b[0] - a[0]) * t - uz * half, a[1] + (b[1] - a[1]) * t + ux * half];
      const [mx, mz] = [x - uz * 1.3, z + ux * 1.3];
      const crossing = world.network
        .hits(mx, mz, (other) => other !== road)
        .some((hit) => hit.margin < 1.6);
      if (crossing) flush();
      else {
        const y = world.surface(mx, mz, -Infinity).height;
        const low = world.surface(x - uz * REFUGE, z + ux * REFUGE, -Infinity).height;
        points.push({ x, z, y, low, heading: Math.atan2(uz, ux) });
      }
    }
    flush();
  }

  private add(
    walk: Walk,
    s: number,
    direction: 1 | -1,
    place: number,
    child: boolean,
    next: () => number,
  ) {
    const lane = direction > 0 ? 1.52 + place * 0.36 : 1.08 - place * 0.38;
    const person: Person = {
      x: 0,
      y: 0,
      z: 0,
      heading: 0,
      speed: walk.pace,
      height: child ? 1.15 + next() * 0.25 : 1.56 + next() * 0.24,
      stride: next() * 2,
      look: Math.floor(next() * 1e6),
      walk,
      s,
      direction,
      out: lane,
      lane,
    };
    this.everyone.push(person);
    this.pose(person, 1);
  }

  private addWaiting(world: World, id: string, x: number, next: () => number) {
    const road = world.network.roads.find((item) => item.id === id)!;
    const near = this.walks
      .flatMap((walk) => walk.points.map((point, index) => ({ walk, point, index })))
      .filter(({ point }) =>
        world.network
          .hits(point.x, point.z, (item) => item === road)
          .some((hit) => Math.abs(hit.margin) < 0.3),
      )
      .sort((a, b) => Math.abs(a.point.x - x) - Math.abs(b.point.x - x))[0];
    if (!near) return;
    const count = 2 + Math.floor(next() * 2);
    for (let i = 0; i < count; i++) {
      const s = clamp((near.index + i * 0.45) * STEP, 0, (near.walk.points.length - 1) * STEP);
      this.add(near.walk, s, 1, 0, false, next);
      const person = this.everyone[this.everyone.length - 1];
      person.speed = 0;
      person.out = person.lane = REFUGE - 0.05;
      this.pose(person, 1);
      // Look at the road, each one a little differently.
      person.heading = near.point.heading - Math.PI / 2 + (next() - 0.5) * 1.2;
    }
  }

  step(dt: number, car: Car) {
    for (const person of this.everyone) {
      const [dx, dz] = [person.x - car.x, person.z - car.z];
      const near = dx * dx + dz * dz < 64 && Math.abs(person.y - car.y) < 2;
      const alarmed = near && Math.abs(car.speed) > 0.3;
      const goal = near ? REFUGE : person.lane;
      person.out += clamp(goal - person.out, -dt * 0.5, dt * (alarmed ? 3.2 : 1));
      if (person.speed === 0) {
        this.settle(person);
        continue;
      }
      const end = (person.walk.points.length - 1) * STEP;
      person.s += person.speed * person.direction * dt;
      person.stride += person.speed * dt;
      if (person.s <= 0 || person.s >= end) {
        person.s = clamp(person.s, 0, end);
        person.direction = person.direction > 0 ? -1 : 1;
        // Everybody keeps to the right of those who come the other way.
        person.lane = person.direction > 0 ? 1.52 : 1.08;
      }
      this.pose(person, 1 - Math.exp(-7 * dt));
    }
  }

  private settle(person: Person) {
    const { x, y, z } = this.spot(person);
    person.x = x;
    person.y = y;
    person.z = z;
  }

  private spot({ walk, s, out }: Person) {
    const along = clamp(s / STEP, 0, walk.points.length - 1.001);
    const i = Math.floor(along);
    const [a, b] = [walk.points[i], walk.points[i + 1]];
    const t = along - i;
    return {
      x: a.x + (b.x - a.x) * t - Math.sin(a.heading) * out,
      z: a.z + (b.z - a.z) * t + Math.cos(a.heading) * out,
      y: out < SIDEWALK - 0.1 ? a.y + (b.y - a.y) * t : a.low + (b.low - a.low) * t,
      heading: a.heading,
    };
  }

  private pose(person: Person, ease: number) {
    const { x, y, z, heading } = this.spot(person);
    Object.assign(person, { x, y, z });
    const goal = person.direction > 0 ? heading : heading + Math.PI;
    const turn = Math.atan2(Math.sin(goal - person.heading), Math.cos(goal - person.heading));
    person.heading += turn * ease;
  }
}
