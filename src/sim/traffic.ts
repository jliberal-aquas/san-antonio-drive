import { clamp, random, smoothstep, type Point } from '../site/geometry';
import { HALF_WIDTH, type World } from '../site/world';
import type { Car } from './car';

export type VehicleKind = 'saloon' | 'hatchback' | 'suv' | 'pickup' | 'bus' | 'motorbike';

/** Outer sizes in metres and the pace each kind likes. */
export const SIZES: Record<VehicleKind, { length: number; width: number; pace: number }> = {
  saloon: { length: 4.5, width: 1.78, pace: 13 },
  hatchback: { length: 3.95, width: 1.7, pace: 13 },
  suv: { length: 4.5, width: 1.84, pace: 12.6 },
  pickup: { length: 5.1, width: 1.84, pace: 12.2 },
  bus: { length: 8.4, width: 2.35, pace: 11.4 },
  motorbike: { length: 2, width: 0.75, pace: 13.6 },
};

/** Mix read by eye from the street videos. */
const MIX: readonly VehicleKind[] = [
  'saloon',
  'hatchback',
  'suv',
  'saloon',
  'motorbike',
  'bus',
  'hatchback',
  'saloon',
  'suv',
  'pickup',
  'motorbike',
  'saloon',
];

const STEP = 2;
const LANE = 1.68;
const LOOKAHEAD = 26;
/** Drivers decide ten times per second. */
const DECIDE = 12;

type PathPoint = {
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  /** Fastest comfortable speed for the bend. */
  limit: number;
  /** Both lanes run through the same space here, or are about to. */
  shared: boolean;
  onDeck: boolean;
};

type Body = {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  length: number;
  width: number;
};

export type Vehicle = Body & {
  kind: VehicleKind;
  color: number;
  pitch: number;
  onDeck: boolean;
  wheelTurn: number;
  braking: boolean;
  path: PathPoint[];
  s: number;
  pace: number;
  push: number;
};

/** Closed line through both roundabouts, `lane` metres to the right of each carriageway. */
function closedPath(world: World, there: string, back: string, lane: number): PathPoint[] {
  const line = [...world.route(there), ...world.route(back)].map(({ x, z }): Point => [x, z]);
  let points = resample(line);
  for (let k = 0; k < 6; k++) points = relax(points);
  const main = ['eastbound', 'westbound'].map((id) =>
    world.network.roads.find((road) => road.id === id)!,
  );
  let weight: number[] = points.map(([x, z]) => {
    if (world.network.onDeck(x, z).over) return 0;
    const ring = world.network.hits(x, z, (road) => road.kind === 'ring');
    if (ring.some((hit) => hit.margin < 4)) return 0;
    return world.network.hits(x, z, (road) => main.includes(road)).some((hit) => hit.margin < -2)
      ? 1
      : 0;
  });
  // A gentle change of lane: about forty metres long.
  const count = points.length;
  weight = weight.map((_, i) => {
    let low = 1;
    for (let k = -8; k <= 8; k++) low = Math.min(low, weight[(i + k + count) % count]);
    return low;
  });
  for (let pass = 0; pass < 3; pass++) {
    weight = weight.map((_, i) => {
      let sum = 0;
      for (let k = -4; k <= 4; k++) sum += weight[(i + k + count) % count];
      return sum / 9;
    });
  }
  const moved = points.map(([x, z], i): Point => {
    const [a, b] = [points[(i + count - 1) % count], points[(i + 1) % count]];
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const out = lane * weight[i];
    return [x - ((b[1] - a[1]) / size) * out, z + ((b[0] - a[0]) / size) * out];
  });
  const final = resample(moved);
  return describe(world, final);
}

/** A route that ends where it starts, already in its lane. */
function round(world: World, name: string): PathPoint[] {
  let points = resample(world.route(name).map(({ x, z }): Point => [x, z]));
  for (let k = 0; k < 3; k++) points = relax(points);
  return describe(world, resample(points), true);
}

/** Vehicles on each path: both lanes of the avenue, the way round the square and the south. */
const COUNTS = [19, 15, 9, 10];
/** The town is slower than the avenue. */
const TOWN_PACE = 0.62;

function resample(line: readonly Point[]): Point[] {
  const closed = [...line, line[0]];
  const total = closed.reduce(
    (sum, [x, z], i) => (i ? sum + Math.hypot(x - closed[i - 1][0], z - closed[i - 1][1]) : 0),
    0,
  );
  const count = Math.round(total / STEP);
  const gap = total / count;
  const result: Point[] = [];
  let i = 0;
  let passed = 0;
  for (let k = 0; k < count; k++) {
    const goal = k * gap;
    for (;;) {
      const size = Math.hypot(closed[i + 1][0] - closed[i][0], closed[i + 1][1] - closed[i][1]);
      if (passed + size >= goal && size > 0) {
        const t = (goal - passed) / size;
        result.push([
          closed[i][0] + (closed[i + 1][0] - closed[i][0]) * t,
          closed[i][1] + (closed[i + 1][1] - closed[i][1]) * t,
        ]);
        break;
      }
      passed += size;
      i++;
    }
  }
  return result;
}

const relax = (points: readonly Point[]): Point[] =>
  points.map(([x, z], i) => {
    const [a, b] = [
      points[(i + points.length - 1) % points.length],
      points[(i + 1) % points.length],
    ];
    return [(a[0] + b[0] + 2 * x) / 4, (a[1] + b[1] + 2 * z) / 4];
  });

function describe(world: World, points: readonly Point[], twoLanes = false): PathPoint[] {
  const count = points.length;
  const at = (i: number) => points[(i + count) % count];
  let y = world.surface(points[0][0], points[0][1], -Infinity).height;
  const ground = points.map(([x, z]) => {
    const surface = world.surface(x, z, y + 0.4);
    y = surface.height;
    return surface;
  });
  const bend = points.map((_, i) => {
    const [a, b, c] = [at(i - 3), at(i), at(i + 3)];
    const [h1, h2] = [Math.atan2(b[1] - a[1], b[0] - a[0]), Math.atan2(c[1] - b[1], c[0] - b[0])];
    const turn = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)));
    return Math.max(3.6, Math.sqrt(2.1 / Math.max(turn / (3 * STEP), 1e-4)));
  });
  // Slow down in good time before a bend.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = count - 1; i >= 0; i--) {
      bend[i] = Math.min(bend[i], Math.sqrt(bend[(i + 1) % count] ** 2 + 2 * 1.5 * STEP));
    }
  }
  const main = ['eastbound', 'westbound'].map((id) =>
    world.network.roads.find((road) => road.id === id)!,
  );
  const single = points.map(([x, z], i) => {
    if (ground[i].deck) return true;
    // Both directions of the town keep their own side: they only meet at the roundabout.
    if (twoLanes) {
      const ring = world.network.hits(x, z, (road) => road.kind === 'ring');
      return ring.some((hit) => hit.margin < 4);
    }
    const hit = world.network
      .hits(x, z, (road) => main.includes(road))
      .sort((a, b) => a.margin - b.margin)[0];
    const fromCentre = hit ? hit.margin + hit.road.half : Infinity;
    return Math.abs(fromCentre - LANE) > 0.6;
  });
  return points.map(([x, z], i) => {
    const [a, b] = [at(i - 1), at(i + 1)];
    let shared = false;
    for (let k = -6; k <= 14; k++) shared ||= single[(i + k + count) % count];
    const rise = ground[(i + 1) % count].height - ground[(i + count - 1) % count].height;
    return {
      x,
      z,
      y: ground[i].height,
      heading: Math.atan2(b[1] - a[1], b[0] - a[0]),
      pitch: Math.atan2(rise, Math.hypot(b[0] - a[0], b[1] - a[1])),
      limit: bend[i],
      shared,
      onDeck: ground[i].deck,
    };
  });
}

/** Everyone else on the avenue: they keep their lane, their distance and away from the player. */
export class Traffic {
  readonly vehicles: Vehicle[] = [];
  private readonly paths: PathPoint[][];
  private ticks = 0;

  constructor(world: World) {
    this.paths = [
      closedPath(world, 'eastbound', 'westbound', LANE),
      closedPath(world, 'eastbound-deck', 'westbound-deck', -LANE),
      round(world, 'town-square'),
      round(world, 'south-loop'),
    ];
    const next = random(2026);
    let turn = 0;
    this.paths.forEach((path, lane) => {
      for (let i = 0; i < COUNTS[lane]; i++) {
        const drawn = MIX[turn++ % MIX.length];
        // Buses are taller than the 2.60 m limit of the overpass.
        const kind = lane && drawn === 'bus' ? 'suv' : drawn;
        const { length, width, pace } = SIZES[kind];
        this.vehicles.push({
          kind,
          length,
          width,
          color: Math.floor(next() * 1e6),
          path,
          pace: pace * (0.97 + next() * 0.1) * (lane >= 2 ? TOWN_PACE : 1),
          s: 0,
          x: 0,
          y: 0,
          z: 0,
          heading: 0,
          pitch: 0,
          speed: 0,
          push: 0,
          onDeck: false,
          wheelTurn: 0,
          braking: false,
        });
      }
    });
  }

  /** Spread everybody evenly, away from the place where the player starts. */
  reset(player: Car) {
    this.ticks = 0;
    for (const path of this.paths) {
      const own = this.vehicles.filter((vehicle) => vehicle.path === path);
      const free = path
        .map((point, index) => ({ point, index }))
        .filter(
          ({ point }) => Math.hypot(point.x - player.x, point.z - player.z) > 30 && !point.shared,
        );
      own.forEach((vehicle, i) => {
        const { point, index } = free[Math.floor(((i + 0.5) / own.length) * free.length)];
        vehicle.s = index * STEP;
        vehicle.speed = Math.min(vehicle.pace, point.limit) * 0.8;
        vehicle.push = 0;
        this.pose(vehicle);
      });
    }
  }

  step(dt: number, player: Car) {
    if (this.ticks++ % DECIDE === 0) this.decide(player);
    for (const vehicle of this.vehicles) {
      const total = vehicle.path.length * STEP;
      vehicle.speed = Math.max(0, vehicle.speed + vehicle.push * dt);
      vehicle.s = (vehicle.s + vehicle.speed * dt) % total;
      vehicle.wheelTurn += (vehicle.speed / 0.31) * dt;
      vehicle.braking = vehicle.push < -0.6 || vehicle.speed < 0.05;
      this.pose(vehicle);
    }
    this.collide(player);
  }

  private pose(vehicle: Vehicle) {
    const { path } = vehicle;
    const along = vehicle.s / STEP;
    const i = Math.floor(along) % path.length;
    const t = along - Math.floor(along);
    const [a, b] = [path[i], path[(i + 1) % path.length]];
    vehicle.x = a.x + (b.x - a.x) * t;
    vehicle.y = a.y + (b.y - a.y) * t;
    vehicle.z = a.z + (b.z - a.z) * t;
    const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
    vehicle.heading = a.heading + turn * t;
    vehicle.pitch = a.pitch + (b.pitch - a.pitch) * t;
    vehicle.onDeck = a.onDeck;
  }

  /** Intelligent Driver Model: free road, minus what the nearest obstacle ahead demands. */
  private decide(player: Car) {
    const me: Body = {
      x: player.x,
      y: player.y,
      z: player.z,
      heading: player.heading,
      speed: player.speed,
      length: 4.4,
      width: 1.75,
    };
    for (const vehicle of this.vehicles) {
      const { path, speed } = vehicle;
      const here = path[Math.floor(vehicle.s / STEP) % path.length];
      const wanted = Math.min(vehicle.pace, here.limit);
      const free =
        speed > wanted ? -2.2 * (1 - wanted / speed) * 4 : 1.7 * (1 - (speed / wanted) ** 4);
      let push = free;
      for (const other of [me, ...this.vehicles]) {
        if (other === vehicle) continue;
        const [dx, dz] = [other.x - vehicle.x, other.z - vehicle.z];
        if (dx * dx + dz * dz > 2700) continue;
        const ahead = this.ahead(vehicle, other, other === me);
        if (!ahead) continue;
        const gap = ahead.gap - 0.2;
        const closing = speed - ahead.speed;
        const room =
          1.9 + Math.max(0, speed * 1.25 + (speed * closing) / (2 * Math.sqrt(1.7 * 2.4)));
        const need = gap < 0.4 ? 9 : 1.7 * (room / gap) ** 2;
        push = Math.min(push, Math.min(free, 1.7) - need);
      }
      vehicle.push = clamp(push, -8.5, 1.7);
    }
  }

  /** Gap to a body that stands or runs in the space this vehicle is going to use. */
  private ahead(vehicle: Vehicle, other: Body, isPlayer: boolean) {
    const { path } = vehicle;
    const from = Math.floor(vehicle.s / STEP);
    let best = Infinity;
    let index = 0;
    for (let k = 0; k <= LOOKAHEAD; k++) {
      const point = path[(from + k) % path.length];
      const distance = (point.x - other.x) ** 2 + (point.z - other.z) ** 2;
      if (distance < best) [best, index] = [distance, k];
    }
    const point = path[(from + index) % path.length];
    if (Math.abs(point.y - other.y) > 2.5) return null;
    const [ux, uz] = [Math.cos(point.heading), Math.sin(point.heading)];
    const [dx, dz] = [other.x - point.x, other.z - point.z];
    const shift = dx * ux + dz * uz;
    if (Math.abs(shift) > STEP * 1.5) return null;
    const along = (from + index) * STEP - vehicle.s + shift;
    if (along <= 0) return null;
    const side = Math.abs(dz * ux - dx * uz);
    const turn = Math.cos(other.heading - point.heading);
    const wide = Math.abs(Math.sin(other.heading - point.heading)) * other.length * 0.5;
    const touching = (vehicle.width + other.width * Math.abs(turn)) / 2 + wide + 0.35;
    // Where two lanes become one, whoever is behind lets the other go first.
    const merging = point.shared && turn > 0.5 && !(isPlayer && side > 2.2) ? 3.7 : 0;
    if (side > Math.max(touching, merging)) return null;
    const reach =
      (Math.abs(turn) * other.length +
        Math.abs(Math.sin(other.heading - point.heading)) * other.width) /
      2;
    return { gap: along - vehicle.length / 2 - reach, speed: Math.max(0, other.speed * turn) };
  }

  /** Vehicles are solid: the player's car is pushed out and both lose speed. */
  private collide(player: Car) {
    for (const vehicle of this.vehicles) {
      const [dx, dz] = [player.x - vehicle.x, player.z - vehicle.z];
      if (dx * dx + dz * dz > 64 || Math.abs(player.y - vehicle.y) > 2) continue;
      const [ux, uz] = [Math.cos(vehicle.heading), Math.sin(vehicle.heading)];
      for (const offset of [1.3, 0, -1.3]) {
        const px = player.x + Math.cos(player.heading) * offset - vehicle.x;
        const pz = player.z + Math.sin(player.heading) * offset - vehicle.z;
        const [along, across] = [px * ux + pz * uz, -px * uz + pz * ux];
        const [cx, cz] = [
          clamp(along, -vehicle.length / 2, vehicle.length / 2),
          clamp(across, -vehicle.width / 2, vehicle.width / 2),
        ];
        const [ex, ez] = [along - cx, across - cz];
        const gap = Math.hypot(ex, ez);
        const depth = HALF_WIDTH - gap;
        if (depth <= 0) continue;
        // Out through the nearest side.
        const [nx, nz] = gap > 1e-3 ? [ex / gap, ez / gap] : [0, across < 0 ? -1 : 1];
        player.shove((nx * ux - nz * uz) * depth, (nx * uz + nz * ux) * depth, offset);
        vehicle.speed *= 1 - smoothstep(0, 0.2, depth) * 0.5;
      }
    }
  }
}
