import * as THREE from 'three';
import type { VehicleKind } from '../sim/traffic';
import { BIKE, bikeParts } from './bike-model';
import { contactShadow } from './cars/contact';
import { carParts } from './cars/car-parts';
import { SHAPES } from './cars/form';
import { vehicleMaterials } from './cars/trim';
import { wheelGeometry } from './cars/wheels';

/** Paint seen on the avenue: mostly white, silver, grey and dark, with a few reds and blues. */
export const PAINTS = [
  0xe9e9e6, 0xe9e9e6, 0xb9bdc0, 0xb9bdc0, 0x7f858a, 0x3a3e42, 0x1b1c1f, 0x7d1d20, 0x24406f,
  0xb8a98a, 0x2f5a45, 0x5f1f2b,
];

type Member = { shape: VehicleKind; color: number };

type Slot = { meshes: THREE.InstancedMesh[]; wheels: THREE.InstancedMesh[]; index: number };

/** Radius of the wheels and where they stand, seen from the middle of the axles. */
function wheelPlan(shape: VehicleKind): { radius: number; spots: [number, number][] } {
  if (shape === 'motorbike') {
    return { radius: BIKE.wheel, spots: BIKE.axles.map((along) => [along, 0]) };
  }
  const { axles, width, wheel } = SHAPES[shape];
  const [middle, side] = [(axles[1] - axles[0]) / 2, width / 2 - 0.125];
  return {
    radius: wheel,
    spots: [
      [middle, side],
      [middle, -side],
      [-middle, side],
      [-middle, -side],
    ],
  };
}

/** Many vehicles, drawn together by body. */
export class Fleet {
  readonly group = new THREE.Group();
  private readonly slots: Slot[] = [];

  constructor(
    private readonly members: readonly Member[],
    moving: boolean,
  ) {
    // Own copies: a moving fleet and a parked one take different programs.
    const { glass, dark, lamp, tail, tyre, rim } = vehicleMaterials;
    const materials = {
      paint: vehicleMaterials.paint(0xffffff),
      glass: glass.clone(),
      dark: dark.clone(),
      lamp: lamp.clone(),
      tail: tail.clone(),
      tyre: tyre.clone(),
      rim: rim.clone(),
    };
    for (const shape of new Set(members.map((member) => member.shape))) {
      const own = members.filter((member) => member.shape === shape);
      const make = (geometry: THREE.BufferGeometry, item: THREE.Material, count: number) => {
        const mesh = new THREE.InstancedMesh(geometry, item, count);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (moving) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(mesh);
        return mesh;
      };
      const meshes: THREE.InstancedMesh[] = [];
      if (shape === 'motorbike') {
        for (const [part, geometry] of Object.entries(bikeParts()))
          meshes.push(make(geometry, materials[part as keyof typeof materials], own.length));
      } else {
        const { body: shell, material } = carParts(shape);
        meshes.push(make(shell, material, own.length));
        const stain = contactShadow(SHAPES[shape]);
        const under = make(stain.geometry, stain.material as THREE.Material, own.length);
        under.castShadow = under.receiveShadow = false;
        meshes.push(under);
      }
      // The first mesh is the painted one.
      own.forEach(({ color }, i) => meshes[0].setColorAt(i, new THREE.Color(color)));
      const { radius, spots } = wheelPlan(shape);
      const round = wheelGeometry(radius, shape === 'motorbike' ? 0.1 : 0.2);
      const wheels = [
        make(round.tyre, materials.tyre, own.length * spots.length),
        make(round.rim, materials.rim, own.length * spots.length),
      ];
      members.forEach((member, i) => {
        if (member.shape === shape) this.slots[i] = { meshes, wheels, index: own.indexOf(member) };
      });
    }
  }

  /** Stands a vehicle on the ground plane given by its pitch and roll. */
  place(
    i: number,
    x: number,
    y: number,
    z: number,
    heading: number,
    pitch = 0,
    roll = 0,
    spin = 0,
  ) {
    const { meshes, wheels, index } = this.slots[i];
    body.makeRotationFromEuler(euler.set(roll, -heading, pitch, 'YZX')).setPosition(x, y, z);
    for (const mesh of meshes) mesh.setMatrixAt(index, body);
    const { radius, spots } = wheelPlan(this.members[i].shape);
    spots.forEach(([along, side], k) => {
      wheel.makeRotationZ(-spin).setPosition(along, radius, side);
      wheel.premultiply(body);
      for (const mesh of wheels) mesh.setMatrixAt(index * spots.length + k, wheel);
    });
  }

  commit() {
    for (const { meshes, wheels } of this.slots) {
      for (const mesh of [...meshes, ...wheels]) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

const body = new THREE.Matrix4();
const wheel = new THREE.Matrix4();
const euler = new THREE.Euler();
