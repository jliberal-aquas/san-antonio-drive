import raw from '../../data/shops.json' with { type: 'json' };
import type { Point } from './geometry';

/** A business found on Google Maps. Sources and method: docs/research/shops.md. */
export type KnownShop = {
  trade: string;
  /** The mark on the map, in metres from the origin. */
  x: number;
  z: number;
  /** The building it is in. */
  building: number;
};

const known = new Map<number, KnownShop[]>();
for (const shop of raw as KnownShop[])
  known.set(shop.building, [...(known.get(shop.building) ?? []), shop]);

export const shopsIn = (building: number): readonly KnownShop[] => known.get(building) ?? [];

/**
 * Buildings that are shopping centres: a unit whose business is not known has its shutter down
 * there. Anywhere else, what is not known to be a shop is a plain wall.
 */
const CENTRES = new Set([
  // Don Blas, Los Altos, El Picacho, OPS and San Antonio Plaza.
  382677838, 352614334, 382677858, 382677842, 525928368, 820001891, 469589631,
  // Los Castores and Don Silverio Zabala.
  382677827, 382677848, 382677860, 382677864, 429958870, 525920889,
  // Bosque Tamanaco, Residencias San Antonio and San Antonio 93.
  2146, 15500, 15501, 525966954,
  // The town: Doña Adela, Marzi and Sol de San Antonio.
  1216, 526032294, 526031927,
  // Beside the Panamericana: Las Rosas Azules, La Oveja Negra, Sena and Capodimonte.
  353040105, 353040106, 353040107, 375232945,
  // San Nicobari and Tony.
  50170, 50220,
  // Cristo Rey, La Gonzalera, La Morita and Las Polonias.
  341475747, 276533040, 60020, 526897387, 526897386, 526897388,
]);
export const isCentre = (building: number) => CENTRES.has(building);

/**
 * Gives each shop the free place nearest to its mark, the nearest pairs first.
 * Those that do not fit are left out: a centre has more floors than its front.
 */
export function settle(shops: readonly KnownShop[], places: readonly Point[]): (string | null)[] {
  const trades = places.map((): string | null => null);
  const pairs = shops
    .flatMap(({ x, z }, shop) =>
      places.map(([px, pz], place) => ({ shop, place, gap: Math.hypot(px - x, pz - z) })),
    )
    .sort((a, b) => a.gap - b.gap);
  const settled = new Set<number>();
  for (const { shop, place } of pairs) {
    if (settled.has(shop) || trades[place] !== null) continue;
    trades[place] = shops[shop].trade;
    settled.add(shop);
  }
  return trades;
}
