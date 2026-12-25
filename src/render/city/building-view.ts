import type { Building } from '../../site/buildings';
import { nearest, type Point } from '../../site/geometry';
import { SOUTH_STREETS, TOWN_CENTRE } from '../../site/roads';
import type { World } from '../../site/world';
import type { Registry } from '../registry';
import type { Batch } from './batch';
import {
  centroid,
  edges,
  facade,
  flatRoof,
  groundFloor,
  inSight,
  pitchedRoof,
  variation,
} from './facade';
import type { Style } from './styles';
import { Wall } from './wall';

const known = new WeakMap<World, (readonly Point[])[]>();

/** The avenue and the streets of the town: buildings show their front to the nearest one. */
export function streetsOf(world: World): readonly (readonly Point[])[] {
  let lines = known.get(world);
  if (!lines) {
    const ids = new Set(['westbound', ...TOWN_CENTRE, ...SOUTH_STREETS]);
    lines = world.network.roads.filter(({ id }) => ids.has(id)).map(({ points }) => points);
    known.set(world, lines);
  }
  return lines;
}

/** Any building described by a style. Returns its height. */
export function buildStyled(
  world: World,
  batch: Batch,
  building: Building,
  style: Style,
  registry: Registry,
): number {
  const { outline, y, id } = building;
  const next = variation(id);
  const streets = streetsOf(world);
  const foot = world.footing(outline, y);
  let windows = 0;
  for (const [a, b] of edges(outline)) {
    const wall = new Wall(batch, a, b, y);
    const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const { near, points } = streets
      .map((line) => ({ points: line, near: nearest(line, mx, mz) }))
      .reduce((best, item) => (item.near.distance < best.near.distance ? item : best));
    const [p, q] = [points[near.index], points[near.index + 1]];
    const toward = Math.atan2(
      p[1] + (q[1] - p[1]) * near.t - mz,
      p[0] + (q[0] - p[0]) * near.t - mx,
    );
    const front = Math.cos(toward - wall.heading) > 0.6;
    const look = front || !style.sideWall ? style.look : { ...style.look, wall: style.sideWall };
    wall.face(['concrete', 0xaaa69b], 0, wall.length, -foot, 0);
    const base = style.base === 'shops' && !front ? 'plain' : style.base;
    groundFloor(wall, base, look, style.baseHeight, next, { seen: inSight(world, wall) });
    if (style.floors) {
      facade(
        wall,
        front ? style.front : style.side,
        look,
        style.floors,
        style.baseHeight,
        next,
        base === 'shops',
      );
    }
    windows += wall.windows;
  }
  const top = style.baseHeight + style.floors * style.look.floor;
  let height = top;
  if (style.roof === 'flat') {
    flatRoof(batch, outline, y + top, style.look, next, {
      rooms: style.rooms ?? 1,
      roof: style.roofPaint,
    });
    height += style.rooms === 0 ? 0.9 : 3.4;
  } else {
    const rise = style.rise ?? 2;
    const fallback = style.roof === 'tiles' ? 'tiles' : 'sheet';
    pitchedRoof(batch, style.roofPaint ?? [fallback, 0xffffff], outline, y + top, rise);
    height += rise;
  }
  const [x, z] = centroid(outline);
  const kind = building.unmapped ? 'unmapped-building' : 'building';
  const kinds = [kind, building.group, style.shop && 'town-shop'];
  for (const each of kinds.filter((name) => name !== undefined && name !== false))
    registry.add(each, (building.unmapped && building.name) || String(id), x, y, z, height, {
      floors: style.floors + 1,
      windows,
      outline,
      foot,
    });
  return height;
}
