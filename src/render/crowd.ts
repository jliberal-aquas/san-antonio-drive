import * as THREE from 'three';
import type { Person } from '../sim/people';

const SKIN = [0xc68e68, 0xa8714d, 0x8a5a3c, 0xd9a883, 0x6d4530];
const SHIRTS = [
  0xf1efe9, 0x2b4d86, 0xb23a34, 0x2f2f33, 0x5f8a5b, 0xe0b23e, 0x8f9aa3, 0xd98b9a, 0x6a4a86,
  0x3f8f92,
];
const TROUSERS = [0x2a3650, 0x1f2024, 0x4a5568, 0x6e6250, 0x3a4660, 0x8a8172];
const HAIR = [0x17120f, 0x2a1c14, 0x3b2a1f, 0x5b5652];

/** Turned profile with a slightly flattened depth. */
function rounded(profile: readonly (readonly [number, number])[], depth = 1) {
  const points = profile.map(([radius, height]) => new THREE.Vector2(radius, height));
  return new THREE.LatheGeometry(points, 12).scale(depth, 1, 1);
}

/** Limb that hangs from its joint at the origin. */
const limb = (top: number, bottom: number, length: number) =>
  rounded([
    [0, -length - bottom * 0.6],
    [bottom * 0.8, -length - bottom * 0.3],
    [bottom, -length],
    [top, -length * 0.25],
    [top * 0.9, 0.01],
    [0, top * 0.6],
  ]);

/** Measures of a person one metre and seventy tall. */
const HIP = 0.88;
const KNEE = 0.43;
const SHOULDER = 1.4;

const PARTS = {
  torso: () =>
    rounded(
      [
        [0, 0.84],
        [0.155, 0.86],
        [0.165, 0.95],
        [0.145, 1.08],
        [0.18, 1.28],
        [0.185, 1.38],
        [0.11, 1.45],
        [0.055, 1.47],
        [0.05, 1.52],
        [0, 1.52],
      ],
      0.62,
    ),
  head: () =>
    new THREE.SphereGeometry(0.105, 14, 12).scale(1.05, 1.25, 0.9).translate(0.01, 1.61, 0),
  hair: () =>
    new THREE.SphereGeometry(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)
      .scale(1.05, 1.2, 0.95)
      .rotateZ(0.35)
      .translate(-0.012, 1.625, 0),
  mane: () =>
    rounded([
      [0, 1.36],
      [0.09, 1.38],
      [0.105, 1.5],
      [0.1, 1.64],
      [0, 1.7],
    ]).translate(-0.05, 0, 0),
  bag: () => new THREE.BoxGeometry(0.15, 0.42, 0.3).translate(-0.2, 1.2, 0),
  upperArm: () => limb(0.052, 0.042, 0.27),
  forearm: () => limb(0.04, 0.032, 0.25),
  thigh: () => limb(0.09, 0.062, KNEE),
  shin: () => limb(0.06, 0.042, KNEE - 0.06),
  shoe: () => new THREE.BoxGeometry(0.25, 0.075, 0.095).translate(0.05, -0.41, 0),
} as const;

type PartName = keyof typeof PARTS;
const PAIRED: readonly PartName[] = ['upperArm', 'forearm', 'thigh', 'shin', 'shoe'];

/** People made of moving parts, drawn together part by part. */
export class Crowd {
  readonly group = new THREE.Group();
  private readonly meshes = {} as Record<PartName, THREE.InstancedMesh>;

  constructor(private readonly people: readonly Person[]) {
    for (const name of Object.keys(PARTS) as PartName[]) {
      const count = people.length * (PAIRED.includes(name) ? 2 : 1);
      const material = new THREE.MeshStandardMaterial({
        roughness: name === 'hair' || name === 'mane' ? 0.6 : 0.85,
      });
      const mesh = new THREE.InstancedMesh(PARTS[name](), material, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.meshes[name] = mesh;
      this.group.add(mesh);
    }
    people.forEach((person, i) => this.dress(person, i));
    this.update();
  }

  private dress({ look }: Person, i: number) {
    const color = new THREE.Color();
    const from = (list: readonly number[], shift: number) =>
      list[Math.floor(look / shift) % list.length];
    const paint = (name: PartName, value: number) => {
      const twice = PAIRED.includes(name) ? 2 : 1;
      for (let k = 0; k < twice; k++) this.meshes[name].setColorAt(i * twice + k, color.set(value));
    };
    const [skin, shirt, trousers, hair] = [
      from(SKIN, 1),
      from(SHIRTS, 7),
      from(TROUSERS, 97),
      from(HAIR, 991),
    ];
    paint('torso', shirt);
    paint('upperArm', shirt);
    paint('forearm', skin);
    paint('head', skin);
    paint('hair', hair);
    paint('mane', hair);
    paint('thigh', trousers);
    paint('shin', trousers);
    paint('shoe', from([0x1c1c1e, 0xe6e6e2, 0x4a3628], 13));
    paint('bag', from([0x22262c, 0x7a2f35, 0x35506e], 17));
  }

  update() {
    this.people.forEach((person, i) => {
      const { x, y, z, heading, height, stride, speed, look } = person;
      const walking = speed > 0 ? 1 : 0;
      const phase = (stride / (height * 0.82)) * Math.PI * 2;
      const lift = walking * Math.abs(Math.cos(phase)) * 0.025;
      root.makeRotationY(-heading).scale(size.setScalar(height / 1.72));
      root.setPosition(x, y + lift, z);
      for (const name of ['torso', 'head', 'hair', 'mane', 'bag'] as const) {
        const worn =
          name === 'mane' ? look % 2 === 0 : name === 'bag' ? Math.floor(look / 3) % 4 === 0 : true;
        this.meshes[name].setMatrixAt(i, worn ? root : hidden);
      }
      for (const [k, side] of [
        [0, 1],
        [1, -1],
      ]) {
        const swing = Math.sin(phase) * side * walking;
        const hip = swing * 0.48;
        const bend = -Math.max(0, Math.cos(phase) * -side) * 0.95 * walking - 0.05;
        joint
          .makeRotationZ(hip)
          .setPosition(0, HIP, side * 0.085)
          .premultiply(root);
        this.meshes.thigh.setMatrixAt(i * 2 + k, joint);
        joint.multiply(local.makeRotationZ(bend).setPosition(0, -KNEE, 0));
        this.meshes.shin.setMatrixAt(i * 2 + k, joint);
        this.meshes.shoe.setMatrixAt(i * 2 + k, joint);
        joint
          .makeRotationFromEuler(euler.set(side * -0.09, 0, -swing * 0.5))
          .setPosition(0, SHOULDER - 0.03, side * 0.205)
          .premultiply(root);
        this.meshes.upperArm.setMatrixAt(i * 2 + k, joint);
        joint.multiply(local.makeRotationZ(0.22 + walking * 0.2).setPosition(0, -0.27, 0));
        this.meshes.forearm.setMatrixAt(i * 2 + k, joint);
      }
    });
    for (const mesh of Object.values(this.meshes)) mesh.instanceMatrix.needsUpdate = true;
  }
}

const root = new THREE.Matrix4();
const joint = new THREE.Matrix4();
const local = new THREE.Matrix4();
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
const size = new THREE.Vector3();
const euler = new THREE.Euler();
