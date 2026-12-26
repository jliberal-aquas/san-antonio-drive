import * as THREE from 'three';
import { densify, inside, type Point } from '../../site/geometry';
import {
  CASTORES_LINES,
  PICACHO_STREETS,
  SIDEWALK,
  TOWN_CENTRE,
  TOWN_CLIMB,
  SOUTH_STREETS,
} from '../../site/roads';
import type { World } from '../../site/world';
import type { Registry } from '../registry';
import { Furniture } from './furniture';
import { Placement } from './placement';
import { Garden, type SpeciesName } from './plants';

/** Northern edge of the ground around the avenue; behind it lies El Picacho. */
const AVENUE_NORTH = -540;
const AVENUE_SOUTH = 300;
/** East of here everything belongs to the town and to the climb by La Suiza. */
const TOWN_WEST = 960;
/** Room around the trunk, and scale limits, of the plants that grow by themselves. */
const WILD: readonly [SpeciesName, number, number, number, number][] = [
  // species, share, room, smallest and largest scale
  ['broadleaf', 0.6, 1.7, 0.75, 1.35],
  ['tall', 0.2, 1.4, 0.7, 1.2],
  ['clump-palm', 0.08, 1.3, 0.8, 1.3],
  ['shrub', 0.12, 0.7, 0.9, 1.9],
];

/** Smooth noise from 0 to 1, so that woods and clearings alternate. */
function patchiness(x: number, z: number): number {
  return (
    0.5 +
    0.25 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.027 - 0.4) +
    0.25 * Math.sin(x * 0.049 - z * 0.037)
  );
}

/**
 * West, north, east and south ends of the places where the satellite view shows crowns that touch,
 * between the avenue and Los Castores. Source: docs/research/satellite.md.
 */
const THICK: readonly [number, number, number, number][] = [
  [-619, 36, -576, 61],
  [-565, 47, -508, 63],
  [-508, 52, -443, 71],
  [-443, 53, -395, 91],
  [-414, 66, -384, 79],
  [-371, 59, -327, 77],
];

export function buildStreet(world: World, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const place = new Placement(world);
  // Nothing of the street stands on the square of the town.
  for (const { x, z, outline } of registry.list('square')) {
    place.take(x, z, 12);
    for (const [x, z] of outline!) place.take(x, z, 4);
  }
  const garden = new Garden(registry);
  for (const item of registry.list('church-door')) place.take(item.x, item.z, 7);
  for (const item of registry.list('landmark-part')) place.take(item.x, item.z, 3.6);
  for (const item of registry.list('roadblock')) place.take(item.x, item.z, 5);
  for (const item of registry.list('pylon')) place.take(item.x, item.z, 5);
  const floors = ['ops-plant', 'ops-court', 'pool', 'court'].flatMap((kind) => registry.list(kind));
  for (const { outline } of floors) {
    const [x, z] = [outline![0][0], outline![0][1]];
    for (let dx = -40; dx <= 40; dx += 2)
      for (let dz = -40; dz <= 40; dz += 2)
        if (inside(outline!, x + dx, z + dz)) place.take(x + dx, z + dz, 1.6);
  }
  for (const item of registry.list('gate')) place.take(item.x, item.z, 5);
  for (const item of registry.list('booth')) place.take(item.x, item.z, 4);
  const [station] = registry
    .list('landmark')
    .filter((item) => item.name === 'Estación de servicio');
  place.take(station.x, station.z, 22);

  const furniture = new Furniture(place, registry).build();
  // Nothing is planted on the floor before a shop, where it would also hide its sign.
  for (const { outline } of registry.list('forecourt')) {
    const [a, b, c, d] = outline!;
    const middle = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    for (const [x, z] of densify([middle(a, b), middle(c, d)], 2)) place.take(x, z, 3);
  }
  const grow = (
    name: SpeciesName,
    x: number,
    z: number,
    room: number,
    low: number,
    high: number,
  ) => {
    garden.plant(name, x, place.height(x, z), z, place.between(low, high), place.next() * 6.28);
    place.take(x, z, room);
  };

  // Roundabout of San Antonio: one dark conifer, trees on the south half, flowers at the edge.
  const [plaza, rosalito] = ['Redoma de San Antonio', 'Redoma de Rosalito'].map((name) =>
    registry.list('landmark').find((item) => item.name === name)!,
  );
  const island = (
    centre: { x: number; z: number; y: number },
    name: SpeciesName,
    turn: number,
    far: number,
    scale: number,
    room: number,
  ) => {
    const [x, z] = [centre.x + Math.cos(turn) * far, centre.z + Math.sin(turn) * far];
    if (!place.free(x, z, room, 0.5 + room)) return;
    garden.plant(name, x, centre.y - 0.1, z, scale, turn);
    place.take(x, z, room);
  };
  island(plaza, 'conifer', 1.9, 5.5, 0.85, 0.6);
  for (const [turn, far] of [
    [2.1, 9.4],
    [3.6, 7.6],
    [0.55, 9.6],
  ])
    island(plaza, 'broadleaf', turn, far, 0.62, 0.5);
  for (let k = 0; k < 44; k++) {
    island(plaza, k % 3 ? 'shrub' : 'flower-shrub', k * 0.143, 11.2, 0.62, 0.35);
    island(rosalito, k % 2 ? 'shrub' : 'flower-shrub', k * 0.143, 3.4 + (k % 3), 0.7, 0.35);
  }

  // Rows of royal palms: before the traffic light, before the overpass and at OPS.
  for (const [id, from, to] of [
    ['westbound', -590, -470],
    ['westbound', -345, -255],
    ['eastbound', -330, -250],
    ['westbound', 300, 352],
    ['westbound', 505, 560],
  ] as const) {
    for (const spot of place.verge(id, 8.5, SIDEWALK + 1.6, from, to)) {
      if (place.free(spot.x, spot.z, 0.7, SIDEWALK + 0.8))
        grow('royal-palm', spot.x, spot.z, 1.6, 0.85, 1.12);
    }
  }

  // Clipped shrubs behind the pavements.
  for (const id of ['eastbound', 'westbound']) {
    for (const spot of place.verge(id, 3.1, SIDEWALK + 1.3)) {
      if (patchiness(spot.x * 2, spot.z) < 0.5) continue;
      if (!place.free(spot.x, spot.z, 0.7, SIDEWALK + 0.6)) continue;
      grow(place.next() < 0.75 ? 'shrub' : 'flower-shrub', spot.x, spot.z, 0.7, 0.8, 1.15);
    }
  }

  // Woods and gardens near the avenue, lighter ones on the hills.
  const avenue = ['eastbound', 'westbound', 'ring-san-antonio', 'ring-rosalito'].flatMap((id) =>
    place.road(id).points.filter((_, i) => i % 4 === 0),
  );
  avenue.push(
    ...world
      .route('ops-up')
      .filter((_, i) => i % 8 === 0)
      .map(({ x, z }): Point => [x, z]),
  );
  const { main, loop, fraternidad } = CASTORES_LINES;
  const castores = [main, loop, ...fraternidad];
  avenue.push(...castores.flatMap((id) => place.road(id).points.filter((_, i) => i % 4 === 0)));
  // Trees and hedges between the pavements and the houses of a neighbourhood.
  const hedge = (id: string) => {
    for (const side of [1, -1] as const) {
      for (const spot of place.verge(id, 5, SIDEWALK + 2.4, -Infinity, Infinity, side)) {
        if (!place.free(spot.x, spot.z, 0.9)) continue;
        const draw = place.next();
        if (draw < 0.2) grow('broadleaf', spot.x, spot.z, 1.4, 0.6, 0.95);
        else if (draw < 0.3) grow('clump-palm', spot.x, spot.z, 1.2, 0.7, 1.1);
        else if (draw < 0.75)
          grow(draw < 0.6 ? 'shrub' : 'flower-shrub', spot.x, spot.z, 0.8, 0.9, 1.4);
      }
    }
  };
  castores.forEach(hedge);
  const { x0, z0, columns, rows, cell } = world.terrain;
  const [east, south] = [x0 + (columns - 1) * cell, z0 + (rows - 1) * cell];
  /** Plants that grow by themselves between two parallels. */
  const wild = (north: number, south: number, tries: number, west = x0, east = TOWN_WEST) => {
    for (let i = 0; i < tries; i++) {
      const x = west + 6 + place.next() * (east - west - 12);
      const z = north + 6 + place.next() * (south - north - 12);
      const away = Math.min(...avenue.map(([ax, az]) => Math.hypot(ax - x, az - z)));
      const wood = patchiness(x, z);
      if (away > 105) {
        if (wood > 0.34 && place.free(x, z, 2.6)) grow('canopy', x, z, 2.2, 0.75, 1.5);
        continue;
      }
      if (place.next() > wood * 1.5 - 0.15) continue;
      let draw = place.next();
      const [name, , room, low, high] = WILD.find(([, share]) => (draw -= share) < 0) ?? WILD[0];
      if (place.free(x, z, room)) grow(name, x, z, room, low, high);
    }
  };
  wild(AVENUE_NORTH, AVENUE_SOUTH, 15000);

  // Planters in front of the OPS mall.
  for (const { x, y, z } of registry.list('planter'))
    garden.plant(
      place.next() < 0.7 ? 'shrub' : 'flower-shrub',
      x,
      y,
      z,
      place.between(0.55, 0.85),
      place.next() * 6.28,
    );

  // The hill behind OPS is thick forest, up to the feet of the towers.
  const lots = world.data.areas.filter(({ type }) => type === 'parking');
  for (let i = 0; i < 9000; i++) {
    const [x, z] = [place.between(300, 860), place.between(-515, -150)];
    if (z > -185 - Math.max(0, x - 620) * 0.35) continue;
    if (lots.some(({ points }) => points.length > 2 && inside(points, x, z))) continue;
    if (!place.free(x, z, 1.5)) continue;
    const away = Math.min(...avenue.map(([ax, az]) => Math.hypot(ax - x, az - z)));
    if (away > 45) grow('forest', x, z, 1.5, 1.15, 2.1);
    else grow(place.next() < 0.6 ? 'broadleaf' : 'tall', x, z, 1.5, 0.8, 1.3);
  }

  // Behind El Picacho, last, so that the plants of the first zones stay where they were.
  place.aside(1512, () => {
    // Royal palms around the pool of Trébol Country, as in its photos.
    const [pool] = registry.list('pool');
    for (let k = 0; k < 14; k++) {
      const [turn, far] = [k * 0.449, 14 + (k % 3) * 3];
      const [x, z] = [pool.x + Math.cos(turn) * far, pool.z + Math.sin(turn) * far];
      if (place.free(x, z, 0.8)) grow('royal-palm', x, z, 1.4, 0.7, 1);
    }
    PICACHO_STREETS.forEach(hedge);
    for (const id of PICACHO_STREETS)
      avenue.push(...place.road(id).points.filter((_, i) => i % 8 === 0));
    wild(z0, AVENUE_NORTH, 12500);
  });
  place.aside(1683, () => {
    TOWN_CLIMB.forEach(hedge);
    avenue.length = 0;
    for (const id of [...TOWN_CENTRE, ...TOWN_CLIMB])
      avenue.push(...place.road(id).points.filter((_, i) => i % 8 === 0));
    wild(z0, AVENUE_SOUTH, 16000, TOWN_WEST, east);
  });

  place.aside(2261, () => {
    SOUTH_STREETS.forEach(hedge);
    avenue.length = 0;
    for (const id of SOUTH_STREETS)
      avenue.push(...place.road(id).points.filter((_, i) => i % 8 === 0));
    wild(AVENUE_SOUTH, south, 22000, x0, TOWN_WEST);
  });

  place.aside(2912, () => {
    for (const [west, north, east, south] of THICK) {
      for (let x = west; x < east; x += 3.6) {
        for (let z = north; z < south; z += 3.6) {
          const [px, pz] = [x + place.between(-1.2, 1.2), z + place.between(-1.2, 1.2)];
          const draw = place.next();
          const name = draw < 0.6 ? 'broadleaf' : draw < 0.85 ? 'tall' : 'clump-palm';
          if (place.free(px, pz, 1)) grow(name, px, pz, 1, 0.8, 1.35);
        }
      }
    }
  });

  for (const { x, y, z } of registry.list('square-tree'))
    garden.plant('broadleaf', x, y, z, place.between(1, 1.25), place.next() * 6.28);

  const plants = garden.build();
  furniture.name = 'furniture';
  plants.name = 'plants';
  group.add(furniture, plants);
  return group;
}
