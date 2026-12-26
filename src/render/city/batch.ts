import * as THREE from 'three';
import { plain, surface } from '../materials/surface';
import { MeshBuilder } from '../mesh-builder';
import { furnish, signAtlasMaterial, windowMaterial } from './atlas';
import { shopMaterial } from './shopfront';

const CHUNK = 260;

const makers = {
  plaster: () => surface('plaster', { vertexColors: true, weather: 0.55, normal: 1.6, wall: true }),
  brick: () => surface('brick', { vertexColors: true, weather: 0.5, normal: 1.4, wall: true }),
  concrete: () =>
    surface('concrete', { vertexColors: true, weather: 0.7, normal: 1.5, wall: true }),
  /** Painted concrete: even, with faint stains only. */
  smooth: () => surface('plaster', { vertexColors: true, weather: 0.2, wall: true }),
  /** Fair-faced concrete, as it came out of its panels. */
  formed: () =>
    surface('concrete', {
      // The scan is of an old, brownish floor: walls are lighter and grey.
      color: new THREE.Color(1.72, 1.73, 1.86),
      vertexColors: true,
      weather: 0.35,
      normal: 1.2,
      wall: true,
      formed: true,
    }),
  stone: () => surface('stone', { vertexColors: true, weather: 0.5 }),
  tiles: () => surface('clay-tiles', { vertexColors: true, weather: 0.6 }),
  sheet: () => surface('sheet-metal', { vertexColors: true, weather: 0.5 }),
  asphalt: () => surface('asphalt', { vertexColors: true, weather: 0.5 }),
  grass: () => surface('grass', { vertexColors: true, weather: 0.6 }),
  metal: () => {
    const material = plain(0xffffff, 0.5, 0.35);
    material.vertexColors = true;
    return material;
  },
  glass: () => {
    const material = plain(0xffffff, 0.08, 0.55);
    material.vertexColors = true;
    return material;
  },
  window: windowMaterial,
  shop: shopMaterial,
  sign: signAtlasMaterial,
} satisfies Record<string, () => THREE.Material>;

export type Stuff = keyof typeof makers;

const shared = new Map<Stuff, THREE.Material>();
export function stuff(name: Stuff): THREE.Material {
  let material = shared.get(name);
  if (!material) shared.set(name, (material = makers[name]()));
  return material;
}

/** A shop on the street: what it sells, or whether its shutter is down, and where it looks. */
export type Shop = {
  trade: string;
  closed: boolean;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Metres of glass or shutter, and how far it stands behind the face of the wall. */
  width: number;
  recess: number;
};

/** Static geometry gathered by material and by district, so that far districts can be skipped. */
export class Batch {
  readonly shops: Shop[] = [];
  /** The boards with a name, to know that each one has its shop. */
  readonly boards: (Omit<Shop, 'closed' | 'recess'> & { height: number })[] = [];
  private readonly builders = new Map<string, { name: Stuff; builder: MeshBuilder }>();

  at(name: Stuff, x: number, z: number): MeshBuilder {
    const key = `${name}/${Math.floor(x / CHUNK)}/${Math.floor(z / CHUNK)}`;
    let entry = this.builders.get(key);
    if (!entry) this.builders.set(key, (entry = { name, builder: new MeshBuilder() }));
    return entry.builder;
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    for (const { name, builder } of this.builders.values()) {
      if (builder.empty) continue;
      const mesh = builder.mesh(stuff(name), name !== 'sign');
      if (name === 'window') furnish(mesh.geometry);
      group.add(mesh);
    }
    return group;
  }
}
