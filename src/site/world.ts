import { placeBuildings, type Building } from './buildings';
import {
  densify,
  hitSegment,
  inside,
  nearest,
  OutlineIndex,
  SegmentIndex,
  smoothstep,
  type Point,
} from './geometry';
import { Relief } from './relief';
import {
  isSideStreet,
  KERB,
  OVERPASS,
  RoadNetwork,
  SIDEWALK,
  type Road,
  type RoadHit,
} from './roads';
import { buildRoute, type Place } from './routes';
import type { SiteData } from './site-data';

export type Surface = { height: number; deck: boolean };
export type Push = { x: number; z: number };
export type Closure = {
  x: number;
  z: number;
  y: number;
  heading: number;
  half: number;
  name: string;
};
export type Pier = { x: number; z: number; y: number; top: number; heading: number };

const CELL = 5;
/** How far a car centre may go past the edge of the asphalt: its side then touches the wall. */
const SHOULDER = 1.1;
/** Farthest from a building at which it still levels the ground. */
const LEVELLED = 12;
/** Steepest rise of the ground mesh beside a road. */
const BANK = 0.3;
/** Length of side street that stays open before its closure. */
const MOUTH = 14;

/** From the middle of the player's car to the outer face of its tyres. */
export const HALF_WIDTH = 1.07;
/** Outer edges of the wheels from the middle of the player's car. */
const WHEELS = [
  [1.6, HALF_WIDTH],
  [1.6, -HALF_WIDTH],
  [-1.6, HALF_WIDTH],
  [-1.6, -HALF_WIDTH],
] as const;

/** The site as the simulation sees it: heights, drivable space and limits. */
export class World {
  readonly network: RoadNetwork;
  readonly relief: Relief;
  readonly closures: Closure[] = [];
  readonly piers: Pier[] = [];
  readonly buildings: Building[];
  /** Median barrier pieces of the avenue. */
  readonly medians: Point[][] = [];
  readonly terrain: {
    x0: number;
    z0: number;
    columns: number;
    rows: number;
    cell: number;
    heights: Float32Array;
  };
  private readonly drivable = new Set<Road>();
  private readonly mouths: Road[] = [];
  private readonly barriers = new SegmentIndex<Point[]>(8, 3);

  constructor(readonly data: SiteData) {
    this.relief = new Relief(data.terrain);
    this.network = new RoadNetwork(data, this.relief);
    for (const road of this.network.roads) if (road.kind !== 'street') this.drivable.add(road);
    this.openMouths();
    this.buildMedians();
    this.placePiers();
    this.buildings = placeBuildings(data, this.network, this.isMain);
    this.terrain = this.buildTerrain();
  }

  private isMain = (road: Road) => this.drivable.has(road);

  private mainMargin(x: number, z: number) {
    return this.network
      .hits(x, z, this.isMain)
      .reduce((low, hit) => Math.min(low, hit.margin), Infinity);
  }

  /** Side streets stay open for a few metres and then get a closure. */
  private openMouths() {
    for (const road of this.network.roads) {
      if (road.kind !== 'street') continue;
      const margins = road.points.map(([x, z]) => this.mainMargin(x, z));
      let i = 0;
      while (i < margins.length) {
        if (margins[i] > 0.6) {
          i++;
          continue;
        }
        let from = i;
        while (i < margins.length && margins[i] <= 0.6) i++;
        let to = i - 1;
        const [first, last] = [from, to];
        const open = (index: number, origin: number) =>
          margins[index] < 10 && Math.abs(road.stations[index] - road.stations[origin]) <= MOUTH;
        while (from > 0 && open(from - 1, first)) from--;
        while (to < margins.length - 1 && open(to + 1, last)) to++;
        if (to === from) continue;
        this.mouths.push({
          ...road,
          id: `${road.id}-mouth-${from}`,
          points: road.points.slice(from, to + 1),
          heights: road.heights.slice(from, to + 1),
          stations: road.stations.slice(from, to + 1),
        });
        if (from < first) this.close(road, from, from + 1);
        if (to > last) this.close(road, to, to - 1);
      }
    }
  }

  private close(road: Road, end: number, before: number) {
    const [x, z] = road.points[end];
    if (this.mainMargin(x, z) < 2.5) return;
    if (this.closures.some((other) => Math.hypot(other.x - x, other.z - z) < 4)) return;
    const [bx, bz] = road.points[before];
    this.closures.push({
      x,
      z,
      y: road.heights[end],
      heading: Math.atan2(z - bz, x - bx),
      half: road.half,
      name: road.name,
    });
  }

  private buildMedians() {
    const [east, west] = ['eastbound', 'westbound'].map((id) =>
      this.network.roads.find((road) => road.id === id)!,
    );
    let run: Point[] = [];
    const flush = () => {
      if (run.length > 1) {
        this.medians.push(run);
        this.barriers.add(run, run);
      }
      run = [];
    };
    for (const [x, z] of east.points) {
      const hit = nearest(west.points, x, z);
      const [a, b] = [west.points[hit.index], west.points[hit.index + 1]];
      const mx = (x + a[0] + (b[0] - a[0]) * hit.t) / 2;
      const mz = (z + a[1] + (b[1] - a[1]) * hit.t) / 2;
      const deck = this.network.onDeck(mx, mz);
      // The lane that joins the avenue runs along the median: it does not cross it.
      const crosses = (road: Road) => isSideStreet(road) && road.id !== 'castores-exit-turn';
      const crossing = this.network.hits(mx, mz, crosses).some((h) => h.margin < 1.5);
      const ring = this.network
        .hits(mx, mz, (road) => road.kind === 'ring')
        .some((h) => h.margin < 3);
      if (deck.over || crossing || ring || hit.distance > 14) flush();
      else run.push([mx, mz]);
    }
    flush();
  }

  /** Even spacing, moved when a pier would stand on a crossing street. */
  private placePiers() {
    const { deck, deckGround } = this.network;
    const total = deck.stations[deck.stations.length - 1];
    const first = OVERPASS.solid + OVERPASS.span;
    for (let s = first; s < total - OVERPASS.solid - 8; s += OVERPASS.span) {
      const free = deck.points
        .map(([x, z], index) => ({ x, z, index, shift: Math.abs(deck.stations[index] - s) }))
        .filter(({ x, z, shift }) => {
          const streets = this.network.hits(x, z, isSideStreet);
          return shift < 10 && streets.every((hit) => hit.margin > 1.8);
        })
        .sort((a, b) => a.shift - b.shift)[0];
      if (!free) continue;
      const { x, z, index } = free;
      const [nx, nz] = deck.points[index + 1];
      const heading = Math.atan2(nz - z, nx - x);
      this.piers.push({ x, z, y: deckGround[index], top: deck.heights[index], heading });
    }
  }

  private buildTerrain() {
    const around = new OutlineIndex(this.buildings, LEVELLED);
    const { x0, z0, step, columns, rows } = this.data.terrain;
    const across = ((columns - 1) * step) / CELL + 1;
    const down = ((rows - 1) * step) / CELL + 1;
    const heights = new Float32Array(across * down);
    for (let r = 0; r < down; r++) {
      for (let c = 0; c < across; c++) {
        const [x, z] = [x0 + c * CELL, z0 + r * CELL];
        // The floor of a car park lies over the ground, which needs no room for its ways.
        const hits = this.network.streets(x, z);
        const road = this.network.blend(hits);
        // Keep the coarse ground mesh below the asphalt and the pavements. On a steep bank it
        // rises slowly from each road, or its large triangles would cover the kerb.
        const sink = road && road.margin < SIDEWALK + 0.4 ? 0.35 : 0;
        const bank = hits.reduce(
          (low, hit) => Math.min(low, hit.height + Math.max(0, hit.margin - SIDEWALK - 0.4) * BANK),
          Infinity,
        );
        const free = hits.every(({ margin }) => margin > CELL * 2);
        const height = this.levelled(x, z, road?.margin ?? Infinity, around.near(x, z));
        heights[r * across + c] = (free ? height : Math.min(height, bank)) - sink;
      }
    }
    return { x0, z0, columns: across, rows: down, cell: CELL, heights };
  }

  /** Natural ground, made level under and around each building. */
  private levelled(
    x: number,
    z: number,
    roadMargin: number,
    buildings: readonly Building[],
  ): number {
    const natural = this.network.ground(x, z);
    let height = natural;
    let strongest = 0;
    for (const { outline, y } of buildings) {
      const gap = inside(outline, x, z) ? 0 : nearest([...outline, outline[0]], x, z).distance;
      const pull =
        (1 - smoothstep(3, LEVELLED, gap)) * smoothstep(SIDEWALK, SIDEWALK + 5, roadMargin);
      if (pull <= strongest) continue;
      strongest = pull;
      height = natural + (y - 0.12 - natural) * pull;
    }
    return height;
  }

  /** Height of the ground mesh, away from the roads. */
  meshHeight(x: number, z: number): number {
    const { x0, z0, columns, rows, cell, heights } = this.terrain;
    const column = Math.min(columns - 1.001, Math.max(0, (x - x0) / cell));
    const row = Math.min(rows - 1.001, Math.max(0, (z - z0) / cell));
    const [c, r] = [Math.floor(column), Math.floor(row)];
    const [u, v] = [column - c, row - r];
    const at = (i: number, j: number) => heights[(r + j) * columns + c + i];
    return u + v <= 1
      ? at(0, 0) + (at(1, 0) - at(0, 0)) * u + (at(0, 1) - at(0, 0)) * v
      : at(1, 1) + (at(0, 1) - at(1, 1)) * (1 - u) + (at(1, 0) - at(1, 1)) * (1 - v);
  }

  /** Metres that the walls of a building go below its floor `y`, so that no slope shows a gap. */
  footing(outline: readonly Point[], y: number): number {
    const lowest = densify(outline, 2, true).map(([x, z]) => this.meshHeight(x, z));
    return Math.max(6, y - Math.min(...lowest) + 0.5);
  }

  /** Whether a street, and not a way between stalls, is there or beside. */
  private onStreet(x: number, z: number): boolean {
    return this.network.streets(x, z).some(({ margin }) => margin <= SIDEWALK);
  }

  /** Floor of a car park: level with the streets beside it, and then over the ground mesh. */
  lotHeight(x: number, z: number): number {
    const mesh = this.meshHeight(x, z) + 0.05;
    const road = this.network.blend(this.network.streets(x, z));
    if (!road) return mesh;
    const near = 1 - smoothstep(SIDEWALK, 9, road.margin);
    return Math.max(mesh, mesh + (road.height + 0.024 - mesh) * near);
  }

  /** What a wheel touches. `y` tells the level: on the overpass or below it. */
  surface(x: number, z: number, y: number): Surface {
    const deck = this.network.onDeck(x, z);
    if (deck.over && y > deck.height - 0.8) return { height: deck.height, deck: true };
    const road = this.network.blend(this.network.hits(x, z));
    if (
      this.network.carParks.has(x, z) &&
      !(road && road.margin <= SIDEWALK && this.onStreet(x, z))
    )
      return { height: this.lotHeight(x, z), deck: false };
    if (!road || road.margin > SIDEWALK) return { height: this.meshHeight(x, z), deck: false };
    const kerb = KERB * Math.min(1, Math.max(0, road.margin / 0.2));
    return { height: road.height + kerb, deck: false };
  }

  /** Correction that keeps a disc of a vehicle inside the drivable space, or null. */
  limit(x: number, z: number, y: number, radius: number): Push | null {
    let px = x;
    let pz = z;
    const deck = this.network.onDeck(x, z);
    const raised = deck.height - deck.ground;
    const { stations } = this.network.deck;
    const s = stations[deck.index];
    const closed = Math.min(s, stations[stations.length - 1] - s) <= OVERPASS.solid;
    if (deck.over && y > deck.height - 0.8 && raised > 0.25) {
      const room = OVERPASS.half - 0.25 - radius;
      if (Math.abs(deck.side) <= room) return null;
      const extra = (Math.abs(deck.side) - room) * Math.sign(deck.side);
      const [a, b] = [
        this.network.deck.points[deck.index],
        this.network.deck.points[deck.index + 1],
      ];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { x: ((b[1] - a[1]) / size) * extra, z: (-(b[0] - a[0]) / size) * extra };
    }
    if (raised > 0.35 && closed && deck.distance < OVERPASS.half + radius) {
      const [a, b] = [
        this.network.deck.points[deck.index],
        this.network.deck.points[deck.index + 1],
      ];
      const cx = a[0] + (b[0] - a[0]) * deck.t;
      const cz = a[1] + (b[1] - a[1]) * deck.t;
      const size = deck.distance || 1;
      const out = OVERPASS.half + radius - deck.distance;
      px += ((x - cx) / size) * out;
      pz += ((z - cz) / size) * out;
    }
    for (const { owner, index } of this.barriers.at(px, pz)) {
      const [a, b] = [owner[index], owner[index + 1]];
      const hit = hitSegment(a, b, px, pz, index);
      const room = radius + 0.2;
      if (hit.distance >= room) continue;
      const cx = a[0] + (b[0] - a[0]) * hit.t;
      const cz = a[1] + (b[1] - a[1]) * hit.t;
      const size = hit.distance || 1;
      px += ((px - cx) / size) * (room - hit.distance);
      pz += ((pz - cz) / size) * (room - hit.distance);
    }
    for (const pier of this.piers) {
      const gap = Math.hypot(px - pier.x, pz - pier.z);
      const room = radius + 1.1;
      if (gap >= room || gap === 0) continue;
      px += ((px - pier.x) / gap) * (room - gap);
      pz += ((pz - pier.z) / gap) * (room - gap);
    }
    for (const closure of this.closures) {
      const [ux, uz] = [Math.cos(closure.heading), Math.sin(closure.heading)];
      const along = (px - closure.x) * ux + (pz - closure.z) * uz;
      const across = Math.abs(-(px - closure.x) * uz + (pz - closure.z) * ux);
      const reach = along + radius + 1.4;
      if (reach > 0 && along < 3 && across < closure.half + 1) {
        px -= ux * reach;
        pz -= uz * reach;
      }
    }
    // The foot of a ramp lies between both carriageways: it is drivable too.
    const onRamp = deck.over && y > deck.height - 0.8;
    const best = onRamp ? null : this.closestDrivable(px, pz);
    if (best && best.margin > SHOULDER) {
      const [a, b] = [best.road.points[best.index], best.road.points[best.index + 1]];
      const cx = a[0] + (b[0] - a[0]) * best.t;
      const cz = a[1] + (b[1] - a[1]) * best.t;
      const size = Math.hypot(px - cx, pz - cz) || 1;
      const back = best.margin - SHOULDER;
      px -= ((px - cx) / size) * back;
      pz -= ((pz - cz) / size) * back;
    }
    return px === x && pz === z ? null : { x: px - x, z: pz - z };
  }

  private closestDrivable(x: number, z: number): RoadHit | null {
    let best: RoadHit | null = null;
    for (const hit of this.network.hits(x, z, this.isMain)) {
      if (!best || hit.margin < best.margin) best = hit;
    }
    for (const road of this.mouths) {
      const [a, b] = [road.points[0], road.points[road.points.length - 1]];
      if (Math.min(Math.hypot(a[0] - x, a[1] - z), Math.hypot(b[0] - x, b[1] - z)) > 60) continue;
      const hit = nearest(road.points, x, z);
      const margin = hit.distance - road.half;
      if (!best || margin < best.margin) best = { ...hit, road, margin, height: 0 };
    }
    return best;
  }

  /** Name shown to the player. */
  streetAt(x: number, z: number, y: number): string {
    const deck = this.network.onDeck(x, z);
    if (deck.over && y > deck.height - 0.8 && deck.height - deck.ground > 0.3)
      return this.network.deck.name;
    const best = this.closestDrivable(x, z);
    return best && best.margin <= SHOULDER + 0.2 ? best.road.name : 'Fuera de la vía';
  }

  /** Lines a driver would follow, in travel order. */
  route(name: string): Place[] {
    return buildRoute(this.data, this.network, name);
  }

  spawn(name: string): Place & { heading: number } {
    if (name === 'overpass') {
      const route = this.route('eastbound-deck');
      const middle = this.network.deck.points[Math.floor(this.network.deck.points.length / 2)];
      const index = nearest(
        route.map(({ x, z }): Point => [x, z]),
        ...middle,
      ).index;
      return this.facing(route[index], route[index + 1]);
    }
    const block = this.closures[Number(name.match(/^roadblock-(\d+)$/)?.[1] ?? -1)];
    if (block) {
      const [ux, uz] = [Math.cos(block.heading), Math.sin(block.heading)];
      return { x: block.x - ux * 7, z: block.z - uz * 7, heading: block.heading };
    }
    const starts: Record<string, string> = {
      rosalito: 'westbound',
      ops: 'ops-up',
      'ops-top': 'ops-down',
      castores: 'castores-in',
      picacho: 'picacho-up',
      marianitas: 'picacho-down',
      panamericana: 'picacho-back',
      pueblo: 'town-square',
      suiza: 'town-up',
      faro: 'town-down',
      gonzalera: 'south-polonias',
      polonias: 'south-polonias-back',
      morita: 'south-morita-back',
    };
    const route = this.route(starts[name] ?? 'eastbound');
    if (name === 'ops-top') return this.facing(route[0], route[1]);
    // At the towers, at Los Castores and below El Picacho, inside the entry: on the avenue it would close a lane.
    const gate = route.findIndex(({ x, z }) => z > 100 && x < -395);
    const foot = route.findIndex(({ x, z }) => z < -60 && x > 280 && x < 310);
    const fork = route.findIndex(({ x, z }) => z < -420 && x > 1280);
    const mall = route.findIndex(({ x, z }) => z > 190 && x > -200 && x < -100);
    // At Rosalito, where the ring leaves room for the traffic to pass beside my car.
    const places: Record<string, number> = {
      ops: 20,
      castores: gate,
      rosalito: 2,
      picacho: foot,
      suiza: fork,
      gonzalera: mall,
    };
    const first = places[name] ?? 0;
    const { x, z, heading } = this.facing(route[first], route[first + 1]);
    // Stopped beside the kerb, so that the traffic can pass, with its four wheels on the road.
    const beside = (aside: number) => ({
      x: x - Math.sin(heading) * aside,
      z: z + Math.cos(heading) * aside,
      heading,
    });
    const onRoad = (place: Place) =>
      WHEELS.every(([along, across]) =>
        this.network
          .hits(
            place.x + Math.cos(heading) * along - Math.sin(heading) * across,
            place.z + Math.sin(heading) * along + Math.cos(heading) * across,
          )
          .some((hit) => hit.margin < -0.02),
      );
    for (let aside = 2.6; aside > -2.6; aside -= 0.05) {
      if (onRoad(beside(aside))) return beside(aside);
    }
    return beside(0);
  }

  private facing(from: Place, to: Place) {
    return { ...from, heading: Math.atan2(to.z - from.z, to.x - from.x) };
  }
}
