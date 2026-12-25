import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { shines } from './light/hour';
import modelUrl from '../assets/sports-car.glb?url';

/** The model is a wide concept car: this makes it as wide as a real sports car. */
const SCALE = 0.9;
/** How far the wheels come out, and how high the body rides over them, in metres. */
const STANCE = 0.06;
const LIFT = 0.015;
const PAINT = 0xa80c02;
/** The simulation carries the front axle 1.2 m ahead and the rear one 1.35 m behind. */
const SHIFT = -0.075;

export type SportsCar = {
  body: THREE.Group;
  /** Front left, front right, rear left, rear right: centre of each wheel and what turns. */
  wheels: { hub: THREE.Vector3; radius: number; still: THREE.Group; spin: THREE.Group }[];
  /** The steering wheel turns about its own column, which is its local y axis. */
  steering: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  brake: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  /** Speed in km/h and engine turns, from 0 to 1, on the dashboard. */
  show(speed: number, turns: number): void;
};

/** Upholstery and linings that come almost black: from the seat they would be a hole. */
const INSIDE = new Set(['', 'Interior 1', 'Interior 2', 'Panel Sides']);

const WHEELS = ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'];

/** Join the meshes that share a material, so that the car is a few draws and not a hundred. */
function join(meshes: readonly THREE.Mesh[], frame: THREE.Matrix4): THREE.Group {
  const group = new THREE.Group();
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const mesh of meshes) {
    const geometry = mesh.geometry.clone();
    const count = geometry.getAttribute('position').count;
    for (const name of Object.keys(geometry.attributes))
      if (!['position', 'normal', 'uv', 'uv1'].includes(name)) geometry.deleteAttribute(name);
    for (const name of ['uv', 'uv1'])
      if (!geometry.hasAttribute(name))
        geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(frame, mesh.matrixWorld));
    const material = mesh.material as THREE.Material;
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), geometry]);
  }
  for (const [material, geometries] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
    // What is inside would not change the shadow.
    mesh.castShadow = /^(Paint|Tire)/.test(material.name);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** Same look, without the effects that would draw the whole street again. */
function finish(material: THREE.MeshPhysicalMaterial) {
  material.envMapIntensity = 1.2;
  if (material.name === 'Glass') {
    material.transmission = 0;
    material.transparent = true;
    material.color.set(0x0a0d0f);
    material.opacity = 0.42;
    material.metalness = 0.1;
    material.depthWrite = false;
  } else if (material.name === 'License') {
    material.map = null;
    material.color.set(0xd9d8d0);
  } else if (material.name.startsWith('Paint 1')) {
    material.color.set(PAINT);
    material.metalness = 0.35;
    material.roughness = 0.5;
    material.envMapIntensity = 0.85;
    material.clearcoatRoughness = 0.03;
  } else if (INSIDE.has(material.name)) {
    material.color.set(0x1d1e21);
  } else if (material.name === 'Rim1') {
    material.color.set(0x6d7075);
    material.metalness = 0.9;
    material.roughness = 0.42;
  } else if (material.name === 'Headlight') {
    material.emissiveIntensity = 2.2;
    shines(material, 14);
  }
}

/** Wing, diffuser and exhausts, which the concept car does not have. */
function racingKit(brake: THREE.Material): THREE.Group {
  const kit = new THREE.Group();
  const carbon = new THREE.MeshPhysicalMaterial({
    color: 0x0c0d0f,
    roughness: 0.42,
    metalness: 0.3,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.22, metalness: 1 });
  const soot = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: THREE.Vector3Tuple,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.castShadow = true;
    kit.add(mesh);
    return mesh;
  };
  // The blade is a thin aerofoil, thicker in front, a little nose down.
  const section = new THREE.Shape();
  section.moveTo(0.15, 0);
  section.quadraticCurveTo(0.14, 0.03, 0.04, 0.03);
  section.quadraticCurveTo(-0.08, 0.026, -0.17, 0.052);
  section.quadraticCurveTo(-0.06, -0.006, 0.04, -0.012);
  section.quadraticCurveTo(0.14, -0.014, 0.15, 0);
  const span = 1.62;
  const blade = new THREE.ExtrudeGeometry(section, { depth: span, bevelEnabled: false });
  add(blade, carbon, [-1.72, 1.06, -span / 2]);
  for (const side of [-1, 1]) {
    add(new RoundedBoxGeometry(0.36, 0.15, 0.016, 2, 0.007), carbon, [-1.73, 1.05, side * 0.81]);
    add(new RoundedBoxGeometry(0.13, 0.2, 0.018, 2, 0.008), carbon, [
      -1.66,
      0.96,
      side * 0.42,
    ]).rotation.z = -0.35;
    const pipe = add(new THREE.CylinderGeometry(0.052, 0.052, 0.2, 28, 1, true), steel, [
      -1.86,
      0.3,
      side * 0.5,
    ]);
    steel.side = THREE.DoubleSide;
    pipe.rotation.z = Math.PI / 2;
    add(new THREE.CircleGeometry(0.05, 28), soot, [-1.87, 0.3, side * 0.5]).rotation.y =
      -Math.PI / 2;
  }
  // Third brake light, along the edge of the wing.
  add(new RoundedBoxGeometry(0.02, 0.022, 1.1, 2, 0.008), brake, [-1.89, 1.106, 0]);
  for (let i = -3; i <= 3; i++)
    add(new RoundedBoxGeometry(0.42, 0.1, 0.03, 2, 0.006), carbon, [-1.62, 0.16, i * 0.17]);
  return kit;
}

/** Letters on the rear plate, which comes blank. The number is invented. */
function plate(blank: THREE.BufferGeometry) {
  blank.computeBoundingBox();
  const { min, max } = blank.boundingBox!;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 128];
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#e4e3dc';
  pen.fillRect(0, 0, 512, 128);
  pen.strokeStyle = pen.fillStyle = '#16181c';
  pen.lineWidth = 6;
  pen.strokeRect(6, 6, 500, 116);
  pen.textAlign = 'center';
  pen.font = '700 24px Bahnschrift, Arial, sans-serif';
  pen.fillText('SAN ANTONIO', 256, 34);
  pen.font = '800 84px Bahnschrift, "Arial Narrow", Arial, sans-serif';
  pen.fillText('SAD 2026', 256, 108, 440);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const letters = new THREE.Mesh(
    new THREE.PlaneGeometry(max.z - min.z, max.y - min.y),
    new THREE.MeshStandardMaterial({ map, roughness: 0.5 }),
  );
  letters.position.set(min.x - 0.006, (min.y + max.y) / 2, (min.z + max.z) / 2);
  letters.rotation.y = -Math.PI / 2;
  letters.receiveShadow = true;
  return letters;
}

/** The model paints a dashboard that is always at rest: draw its speed and its turns again. */
function dashboard(material: THREE.MeshStandardMaterial) {
  const rest = material.emissiveMap!;
  const picture = rest.image as ImageBitmap;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [picture.width, picture.height];
  const pen = canvas.getContext('2d')!;
  pen.drawImage(picture, 0, 0);
  const live = rest.clone();
  live.source = new THREE.TextureSource(canvas);
  // It changes while I drive: without smaller copies it reaches the graphics card at once.
  live.generateMipmaps = false;
  live.minFilter = THREE.LinearFilter;
  live.needsUpdate = true;
  material.emissiveMap = live;
  let shown = '';
  return (speed: number, turns: number) => {
    const bars = Math.round(Math.min(1, turns) * 10);
    const text = String(Math.round(speed));
    if (shown === `${text}/${bars}`) return;
    shown = `${text}/${bars}`;
    pen.fillStyle = '#000';
    pen.fillRect(462, 36, 270, 162);
    pen.fillRect(258, 33, 68, 170);
    pen.fillStyle = pen.strokeStyle = '#fff';
    pen.lineWidth = 3;
    for (let i = 0; i < 10; i++) {
      if (i < bars) pen.fillRect(258, 187 - i * 17, 68, 15);
      else pen.strokeRect(260, 188.5 - i * 17, 64, 12);
    }
    pen.font = '800 168px Bahnschrift, "Arial Narrow", Arial, sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(text, 597, 122, 262);
    live.needsUpdate = true;
  };
}

export async function loadSportsCar(): Promise<SportsCar> {
  const { scene } = await new GLTFLoader().loadAsync(modelUrl);
  scene.scale.multiplyScalar(SCALE);
  scene.updateMatrixWorld(true);
  const tyres = WHEELS.map((name) => {
    const wheel = scene.getObjectByName(name)!;
    const box = new THREE.Box3();
    const axle = new THREE.Vector3();
    wheel.traverse((part) => {
      const { material } = part as THREE.Mesh;
      if (material && (material as THREE.Material).name.startsWith('Tire')) {
        box.expandByObject(part, true);
        axle.setFromMatrixColumn(part.matrixWorld, 0).normalize();
      }
    });
    return {
      axle,
      centre: box.getCenter(new THREE.Vector3()),
      radius: (box.max.y - box.min.y) / 2,
    };
  });
  const [fl, fr, rl, rr] = tyres.map(({ centre }) => centre);
  const front = fl.clone().add(fr).multiplyScalar(0.5);
  const rear = rl.clone().add(rr).multiplyScalar(0.5);
  const ahead = front.clone().sub(rear).setY(0).normalize();
  const middle = front.clone().add(rear).multiplyScalar(0.5);
  middle.y -= (tyres[0].radius + tyres[2].radius) / 2;
  // The game's cars look along x and stand on y = 0.
  const frame = new THREE.Matrix4()
    .makeTranslation(SHIFT, 0, 0)
    .multiply(new THREE.Matrix4().makeRotationY(Math.atan2(ahead.z, ahead.x)))
    .multiply(new THREE.Matrix4().makeTranslation(middle.negate()));

  const materials = new Set<THREE.MeshPhysicalMaterial>();
  const meshes: THREE.Mesh[] = [];
  scene.traverse((part) => {
    if (part instanceof THREE.Mesh) {
      meshes.push(part);
      materials.add(part.material as THREE.MeshPhysicalMaterial);
    }
  });
  materials.forEach(finish);
  const within = (part: THREE.Object3D, name: string): boolean =>
    part.name === name || (part.parent !== null && within(part.parent, name));

  const wheels = tyres.map(({ axle, centre, radius }, i) => {
    const hub = centre.applyMatrix4(frame);
    // The model comes with the front wheels turned: put every axle straight.
    axle.transformDirection(frame);
    const straight = new THREE.Quaternion().setFromUnitVectors(
      axle,
      new THREE.Vector3(0, 0, Math.sign(axle.z)),
    );
    const local = new THREE.Matrix4()
      .makeRotationFromQuaternion(straight)
      .multiply(new THREE.Matrix4().makeTranslation(hub.clone().negate()))
      .multiply(frame);
    // Wide stance: the tyres come out to the edge of the body.
    hub.z += Math.sign(hub.z) * STANCE;
    const own = meshes.filter((mesh) => within(mesh, WHEELS[i]));
    const pads = own.filter((mesh) => (mesh.material as THREE.Material).name === 'Brake');
    return {
      hub,
      radius,
      still: join(pads, local),
      spin: join(
        own.filter((mesh) => !pads.includes(mesh)),
        local,
      ),
    };
  });

  const column = scene.getObjectByName('InteriorSteeringCylinder')!;
  const seat = new THREE.Matrix4().multiplyMatrices(frame, column.matrixWorld);
  const turning = meshes.filter((mesh) => within(mesh, 'InteriorSteeringCylinder'));
  const steering = new THREE.Group();
  const rim = join(turning, new THREE.Matrix4().copy(seat).invert().multiply(frame));
  const holder = new THREE.Group();
  // It also comes turned: level its spokes.
  const [across, up] = [0, 2].map((axis) => new THREE.Vector3().setFromMatrixColumn(seat, axis).y);
  seat.multiply(new THREE.Matrix4().makeRotationY(Math.atan2(across, up)));
  holder.applyMatrix4(seat);
  holder.add(steering.add(rim));

  const body = join(
    meshes.filter((mesh) => !turning.includes(mesh) && !WHEELS.some((name) => within(mesh, name))),
    frame,
  );
  body.add(holder);
  const brake = [...materials].find(({ name }) => name === 'Brakelight')!;
  const kit = racingKit(brake);
  body.add(kit);
  kit.traverse((part) => {
    if (part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial)
      materials.add(part.material as THREE.MeshPhysicalMaterial);
  });
  const blank = body.children.find(
    (part) => ((part as THREE.Mesh).material as THREE.Material | undefined)?.name === 'License',
  ) as THREE.Mesh;
  body.add(plate(blank.geometry));
  body.position.y = LIFT;
  const glass = [...materials].find(({ name }) => name === 'Glass')!;
  const show = dashboard([...materials].find(({ name }) => name === 'Dashboard')!);
  return { body, wheels, steering, materials: [...materials], brake, glass, show };
}
