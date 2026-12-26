import { area, clockwise, clamp, densify, inside, nearest, type Point } from './geometry';
import { SIDEWALK, type Road, type RoadNetwork } from './roads';
import { isFront } from './fronts';
import { isCentre, shopsIn } from './shops';
import type { SiteData } from './site-data';
import { ROOFS, type RoofColor, type RoofUse } from './roofs';

export type Building = {
  id: number;
  name: string | null;
  levels: number | null;
  /** Corners in the order that leaves the building behind each wall. */
  outline: Point[];
  /** Height of its ground floor. */
  y: number;
  /** Seen from above, but missing in OpenStreetMap. */
  unmapped: boolean;
  /** Estate of an unmapped building. */
  group?: string;
  /** What is seen from above: only unmapped buildings. */
  roof?: RoofColor;
  use?: RoofUse;
};

/** Room between a wall and the asphalt of a road that can be driven. */
const CLEARANCE = SIDEWALK + 0.25;
/** Farthest a building may leave its mapped place; past it, it shrinks instead. */
const REACH = 13;
/** The same for a roof seen from above, whose place is known better than that of its street. */
const ROOF_REACH = 4;

/** A roof that keeps less of its size lies on a street of the map: one of them is out of place. */
const LEAST = 0.3;
/** Metres that a corner has to stick out to be built. */
const BUMP = 0.35;
/** Nor is one built whose middle ends this far from where it is seen: half of it is street. */
const astray = (outline: readonly Point[]) => Math.max(8, Math.sqrt(area(outline)) * 0.3);

const middle = (outline: readonly Point[]): Point => [
  outline.reduce((sum, point) => sum + point[0], 0) / outline.length,
  outline.reduce((sum, point) => sum + point[1], 0) / outline.length,
];

/**
 * Mapped outlines, moved the few metres needed to leave the roads free: OSM
 * draws the towers of OPS up to 3 m from the centreline of their own road.
 */
export function placeBuildings(
  data: SiteData,
  network: RoadNetwork,
  isOpen: (road: Road) => boolean,
): Building[] {
  const seen = new Map(ROOFS.filter((roof) => roof.corrects).map((roof) => [roof.corrects, roof]));
  const mapped = data.buildings.map((item) => ({
    ...item,
    outline: seen.get(item.id)?.outline ?? item.outline,
    seen: undefined,
  }));
  const extra = ROOFS.filter((roof) => !roof.corrects).map((roof) => ({
    id: roof.id,
    name: roof.name ?? null,
    levels: roof.floors,
    outline: roof.outline,
    seen: roof,
  }));
  const built: Placed[] = [];
  const [everyRoad, open] = [axesOf(network.roads), axesOf(network.roads.filter(isOpen))];
  return [...mapped, ...extra].flatMap(({ id, name, levels, outline, seen: roof }) => {
    // These leave the closed streets free too: from above I see that they do.
    const placed = roof
      ? plain(clear(clockwise(outline), network, () => true, everyRoad, ROOF_REACH, cut))
      : clear(clockwise(outline), network, isOpen, open, REACH, shrink);
    if (roof && !roof.name && area(placed) < area(outline) * LEAST) return [];
    const [from, to] = [middle(outline), middle(placed)];
    if (roof && !roof.name && Math.hypot(to[0] - from[0], to[1] - from[1]) > astray(placed))
      return [];
    const box = bounds(placed);
    if (roof && !roof.name && built.some((other) => covers(other, { box, outline: placed })))
      return [];
    built.push({ box, outline: placed });
    const samples = [...densify(placed, 6, true), middle(placed)]
      .map(([x, z]) => network.ground(x, z))
      .sort((a, b) => a - b);
    return {
      id,
      name,
      levels: levels === null ? null : Number(levels),
      outline: placed,
      y: atStreet(id, placed, samples[Math.floor(samples.length * 0.45)], network),
      unmapped: roof !== undefined,
      group: roof?.group,
      roof: roof?.color,
      use: roof?.use,
    };
  });
}

const bounds = (outline: readonly Point[]) => [
  ...[0, 1].map((axis) => Math.min(...outline.map((point) => point[axis]))),
  ...[0, 1].map((axis) => Math.max(...outline.map((point) => point[axis]))),
];

type Placed = { box: number[]; outline: readonly Point[] };

/** Whether two buildings share more than half of the smaller one: the streets pushed them there. */
function covers(a: Placed, b: Placed): boolean {
  const [left, top] = [0, 1].map((i) => Math.max(a.box[i], b.box[i]));
  const [right, bottom] = [2, 3].map((i) => Math.min(a.box[i], b.box[i]));
  const half = Math.min(area(a.outline), area(b.outline)) / 2;
  if (right <= left || bottom <= top || (right - left) * (bottom - top) < half) return false;
  let shared = 0;
  for (let x = left + 0.25; x < right; x += 0.5) {
    for (let z = top + 0.25; z < bottom; z += 0.5)
      if (inside(a.outline, x, z) && inside(b.outline, x, z)) shared += 0.25;
  }
  return shared > half;
}

/** A building beside the avenue opens at its level; the hill behind it was cut to fit. */
function atStreet(id: number, outline: readonly Point[], y: number, network: RoadNetwork): number {
  // One with shops opens at the level of the ground before them.
  if (isCentre(id) || shopsIn(id).length) {
    const heights = outline
      .flatMap((a, i) => {
        const b = outline[(i + 1) % outline.length];
        const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const [nx, nz] = [(a[1] - b[1]) / size, (b[0] - a[0]) / size];
        if (size < 3 || !isFront(network, a, b, Math.atan2(nz, nx))) return [];
        return densify([a, b], 3).map(([x, z]) => network.ground(x + nx * 2.5, z + nz * 2.5));
      })
      .sort((a, b) => a - b);
    if (heights.length) {
      const level = heights[heights.length >> 1];
      return clamp(y, level, level + 0.3);
    }
  }
  const isAvenue = (road: Road) => road.kind === 'avenue' || road.kind === 'ring';
  const street = densify(outline, 6, true)
    .flatMap(([x, z]) => network.hits(x, z, isAvenue))
    .reduce<{ margin: number; height: number } | null>(
      (best, hit) => (!best || hit.margin < best.margin ? hit : best),
      null,
    );
  return street ? clamp(y, street.height - 0.6, street.height + 1) : y;
}

/** A point in the middle of a road, with the direction across it. */
type Axis = { x: number; z: number; half: number; across: Point };

const axesOf = (roads: readonly Road[]): Axis[] =>
  roads.flatMap(({ points, half }) =>
    points.map(([x, z], i) => {
      const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return { x, z, half, across: [(a[1] - b[1]) / size, (b[0] - a[0]) / size] };
    }),
  );

function clear(
  outline: Point[],
  network: RoadNetwork,
  isOpen: (road: Road) => boolean,
  axes: readonly Axis[],
  reach: number,
  yieldTo: (outline: Point[], conflict: Conflict) => Point[],
): Point[] {
  let placed = outline;
  const [hx, hz] = middle(outline);
  const [xs, zs] = [0, 1].map((axis) => outline.map((point) => point[axis]));
  const [left, right] = [Math.min(...xs) - reach, Math.max(...xs) + reach];
  const [top, bottom] = [Math.min(...zs) - reach, Math.max(...zs) + reach];
  // Only these can end up inside it, wherever it moves.
  const within = axes.filter(({ x, z }) => x > left && x < right && z > top && z < bottom);
  for (let pass = 0; pass < 70; pass++) {
    const conflict = worst(placed, network, isOpen, within);
    if (!conflict) return placed;
    const [cx, cz] = middle(placed);
    if (pass < 40 && Math.hypot(cx - hx, cz - hz) < reach - 1) {
      const { x, z, depth } = conflict;
      const size = Math.hypot(x, z) || 1;
      const step = Math.min(1.2, depth + 0.05);
      placed = placed.map(([px, pz]) => [px + (x / size) * step, pz + (z / size) * step]);
    } else {
      placed = yieldTo(placed, conflict);
      if (placed.length < 3) return placed;
    }
  }
  return placed;
}

const shrink = (outline: Point[]): Point[] => {
  const [cx, cz] = middle(outline);
  return outline.map(([x, z]) => [cx + (x - cx) * 0.975, cz + (z - cz) * 0.975]);
};

/** Without the corners that hardly stick out of a wall: several cuts beside a bend leave them. */
function plain(outline: Point[]): Point[] {
  const kept = [...outline];
  for (let i = kept.length - 1; i >= 0 && kept.length > 4; i--) {
    const [a, b] = [kept.at(i - 1)!, kept[(i + 1) % kept.length]];
    const [p, whole] = [kept[i], area(kept)];
    const out = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0]));
    if (out / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) > BUMP) continue;
    const rest = kept.filter((_, k) => k !== i);
    // An inner corner stays: without it the wall would come back over the street. So does one
    // that matters in a small hut.
    if (area(rest) <= whole && area(rest) > whole * 0.99) kept.splice(i, 1);
  }
  return kept;
}

/** Square metres of roof that make it worth bending a wall. */
const WING = 15;
/** Directions in which a wall can face the street that cuts it. */
const FACINGS = Array.from({ length: 24 }, (_, i): Point => [
  Math.cos((i * Math.PI) / 12),
  Math.sin((i * Math.PI) / 12),
]);

/**
 * Takes away only what lies on the street, with the straight wall that keeps most of the roof:
 * along the street, or across it where the street ends or turns away.
 */
function cut(outline: Point[], conflict: Conflict): Point[] {
  const { road, across, room } = conflict;
  const wall = [across, [-across[0], -across[1]] as Point, ...FACINGS]
    .map((facing) => beyond(outline, road, facing, room + 0.03))
    .reduce((best, kept) => (area(kept) > area(best) ? kept : best));
  // A straight wall would take a whole wing of some roofs: there only the near wall moves.
  const moved = dent(outline, conflict);
  // Where the street runs under the roof, there is no near wall to move.
  const under = inside(outline, road[0], road[1]) || area(moved) >= area(outline);
  return !under && area(moved) > area(wall) + WING ? moved : wall;
}

/** Moves back the stretch of wall beside a point of the street, and leaves the others. */
function dent(outline: Point[], { x, z, road, across, room }: Conflict): Point[] {
  const side = Math.sign(x * across[0] + z * across[1]);
  const [, ...points] = densify(outline, 2, true);
  const wall = points.map((point): Point => {
    const [dx, dz] = [point[0] - road[0], point[1] - road[1]];
    const away = (dx * across[0] + dz * across[1]) * side;
    const along = Math.abs(dx * across[1] - dz * across[0]);
    const step = room + 0.03 - away;
    if (away < 0 || step <= 0 || along > room) return point;
    return [point[0] + across[0] * side * step, point[1] + across[1] * side * step];
  });
  // Without the points that lie on a straight wall.
  return wall.filter((point, i) => {
    const [a, b] = [wall.at(i - 1)!, wall[(i + 1) % wall.length]];
    const bend = (point[0] - a[0]) * (b[1] - a[1]) - (point[1] - a[1]) * (b[0] - a[0]);
    return Math.abs(bend) > 0.02;
  });
}

/** What remains of an outline farther than `room` from a point, in one direction. */
function beyond(outline: Point[], from: Point, facing: Point, room: number): Point[] {
  const depth = ([x, z]: Point) => (x - from[0]) * facing[0] + (z - from[1]) * facing[1] - room;
  return outline.flatMap((a, i): Point[] => {
    const b = outline[(i + 1) % outline.length];
    const [p, q] = [depth(a), depth(b)];
    const kept: Point[] = p >= 0 ? [a] : [];
    if (p < 0 === q < 0) return kept;
    const t = p / (p - q);
    return [...kept, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]];
  });
}

type Conflict = {
  /** Direction that undoes the overlap, and how deep it is. */
  x: number;
  z: number;
  depth: number;
  /** Nearest point of the road, the direction across it and the room it needs there. */
  road: Point;
  across: Point;
  room: number;
};

/** Deepest overlap with a road and the direction that undoes it. */
function worst(
  outline: readonly Point[],
  network: RoadNetwork,
  isOpen: (road: Road) => boolean,
  within: readonly Axis[],
): Conflict | null {
  let deepest: Conflict | null = null;
  const keep = (conflict: Conflict) => {
    if (conflict.depth > 0.02 && conflict.depth > (deepest?.depth ?? 0)) deepest = conflict;
  };
  for (const [x, z] of densify(outline, 2, true)) {
    for (const { road, margin, index, t } of network.hits(x, z, isOpen)) {
      const [a, b] = [road.points[index], road.points[index + 1]];
      const [px, pz] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      keep({
        x: x - px,
        z: z - pz,
        depth: CLEARANCE - margin,
        road: [px, pz],
        across: [(a[1] - b[1]) / size, (b[0] - a[0]) / size],
        room: road.half + CLEARANCE,
      });
    }
  }
  const [cx, cz] = middle(outline);
  const closed = [...outline, outline[0]];
  for (const { x, z, half, across } of within) {
    if (!inside(outline, x, z)) continue;
    const room = half + CLEARANCE;
    const depth = nearest(closed, x, z).distance + room;
    keep({ x: cx - x, z: cz - z, depth, road: [x, z], across, room });
  }
  return deepest;
}
