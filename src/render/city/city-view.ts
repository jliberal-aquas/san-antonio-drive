import * as THREE from 'three';
import type { Building } from '../../site/buildings';
import { nearest } from '../../site/geometry';
import type { World } from '../../site/world';
import type { Registry } from '../registry';
import { Batch } from './batch';
import { mainStreets } from '../../site/fronts';
import { buildStyled } from './building-view';
import { paveFronts } from './forecourts';
import { Landmarks } from './landmarks-view';
import { buildCastoresGate, buildHouse, isCastoresHouse, isClose } from './castores-view';
import { buildOpsGrounds } from './ops-grounds';
import { buildOpsMall } from './ops-mall';
import { buildOpsTower } from './ops-towers';
import { buildPicachoGrounds } from './picacho-grounds';
import { buildPylons } from './pylons';
import { styleOf, townStyle } from './styles';
import { buildChurch, buildSquare, CHURCH } from './town-view';
import { centroid } from './facade';

const OPS_MALL = 820001891;
/** Mapped as a second outline over the same building. */
const OPS_TERRACE = 820001892;
const LOS_ALTOS = 382677842;
const PLAZA = 469589631;
const THEATRE = 525874546;
/** Places of the south that people know by name. */
const SOUTH: Record<number, string> = {
  276533040: 'Centro Comercial La Gonzalera',
  60020: 'Centro Comercial La Morita',
  800803731: 'Parroquia La Sagrada Familia',
  526897376: 'Colegio Mater Dei',
  526897387: 'Centro Comercial Las Polonias',
};

const at = (outline: Building['outline'], y: number): [number, number, number] => {
  const [x, z] = centroid(outline);
  return [x, y, z];
};

/** Whether a building opens on the streets of the town. */
const isTown = (world: World, { outline }: Building) => {
  const [x, z] = centroid(outline);
  return x > 760 && mainStreets(world.network).some((line) => nearest(line, x, z).distance < 26);
};

/** Every building of the map. */
export function buildCity(world: World, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const batch = new Batch();
  const landmarks = new Landmarks(world, batch, registry);
  const heights = new Map<number, number>();
  for (const building of world.buildings) {
    const [x, z] = centroid(building.outline);
    if (/^Torre \d$/.test(building.name ?? '')) {
      buildOpsTower(batch, building, registry);
      registry.add('ops-tower-site', building.name!, x, world.meshHeight(x, z), z, 0);
    } else if (building.id === OPS_MALL) {
      group.add(buildOpsMall(world, batch, building, registry));
      landmarks.mark('Centro Comercial OPS', x, building.y, z, 13.1);
    } else if (building.id === CHURCH) buildChurch(batch, building, registry);
    else if (building.id === LOS_ALTOS) landmarks.losAltos(building);
    else if (building.id === PLAZA) landmarks.plaza(building);
    else if (building.id === THEATRE) landmarks.theatre(building);
    else if (isTown(world, building))
      heights.set(building.id, buildStyled(world, batch, building, townStyle(building), registry));
    else if (building.use === 'house' && isClose(world, building)) {
      const estate = isCastoresHouse(building) ? 'castores-house' : 'hill-house';
      buildHouse(world, batch, building, registry, ['unmapped-building', estate]);
    } else if (!building.unmapped && isCastoresHouse(building))
      buildHouse(world, batch, building, registry);
    else if (building.id !== OPS_TERRACE)
      heights.set(building.id, buildStyled(world, batch, building, styleOf(building), registry));
  }
  for (const { id, outline, y } of world.buildings) {
    const known = SOUTH[id];
    if (known) landmarks.mark(known, ...at(outline, y), heights.get(id)!);
  }
  landmarks.signs(new Map(world.buildings.map((item) => [item.id, item])), heights);
  landmarks.sanAntonio();
  landmarks.rosalito();
  landmarks.totem();
  landmarks.petrolStation();
  landmarks.overpass();
  group.add(buildCastoresGate(world, batch, registry));
  buildOpsGrounds(world, batch, registry);
  buildPicachoGrounds(world, batch, registry);
  group.add(buildSquare(world, batch, registry));
  for (const { trade, closed, x, y, z, heading } of batch.shops)
    registry.add(closed ? 'closed-shop' : 'shop', trade, x, y, z, 2.6, { heading });
  for (const { trade, x, y, z, heading, width, height } of batch.boards)
    registry.add('shop-sign', trade, x, y, z, height, { heading, width });
  for (const outline of paveFronts(world, batch)) {
    const [x, z] = centroid(outline);
    registry.add(
      'forecourt',
      'Piso frente a un local',
      x,
      world.surface(x, z, -Infinity).height,
      z,
      0.1,
      {
        outline,
      },
    );
  }
  group.add(batch.build(), landmarks.group, buildPylons(world, registry));
  return group;
}
