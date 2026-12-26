import type { Building } from '../../site/buildings';
import { isFront } from '../../site/fronts';
import { isCentre, shopsIn } from '../../site/shops';
import type { World } from '../../site/world';
import type { Registry } from '../registry';
import type { Batch } from './batch';
import {
  centroid,
  edges,
  facade,
  flatRoof,
  groundFloor,
  pitchedRoof,
  rowsOf,
  variation,
} from './facade';
import type { Style } from './styles';
import { walkway } from './walkway';
import { Wall } from './wall';

const SHOP_HEIGHT = 3.6;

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
  const foot = world.footing(outline, y);
  let windows = 0;
  // A row of shops needs somebody known in the building, unless it is a shopping centre.
  const trading = style.base !== 'parking' && (isCentre(id) || shopsIn(id).length > 0);
  // Above the glass there has to be room for the board.
  const baseHeight = trading ? Math.max(style.baseHeight, SHOP_HEIGHT) : style.baseHeight;
  const walls = edges(outline).map(([a, b]) => new Wall(batch, a, b, y));
  const fronts = walls.filter(({ a, b, heading }) => isFront(world.network, a, b, heading));
  const rows = rowsOf(world, id, trading ? fronts.filter(({ length }) => length >= 3) : []);
  for (const wall of walls) {
    const front = fronts.includes(wall);
    const look = front || !style.sideWall ? style.look : { ...style.look, wall: style.sideWall };
    wall.face(['concrete', 0xaaa69b], 0, wall.length, -foot, 0);
    const row = rows.get(wall);
    const base = row?.some((trade) => trade !== undefined) ? 'shops' : style.base;
    groundFloor(wall, base, look, baseHeight, next, { row });
    if (row) walkway(world, wall, row);
    if (style.floors) {
      facade(
        wall,
        front ? style.front : style.side,
        look,
        style.floors,
        baseHeight,
        next,
        base === 'shops',
      );
    }
    windows += wall.windows;
  }
  const top = baseHeight + style.floors * style.look.floor;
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
  const kinds = [kind, building.group];
  for (const each of kinds.filter((name) => name !== undefined))
    registry.add(each, (building.unmapped && building.name) || String(id), x, y, z, height, {
      floors: style.floors + 1,
      windows,
      outline,
      foot,
    });
  return height;
}
