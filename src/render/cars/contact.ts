import * as THREE from 'three';
import type { CarShape } from './form';

/** Metres that the shade reaches around the car, where it is seen from behind and from the side. */
const REACH = 0.75;
const [WIDE, HIGH] = [256, 160];

let shared: THREE.MeshBasicMaterial | null = null;

/** The darkness under a car, that seats it on the road even when the sun is hidden. */
export function contactShadow({ shell, width }: Pick<CarShape, 'shell' | 'width'>): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(shell + REACH * 2, width + REACH * 2)
    .rotateX(-Math.PI / 2)
    .translate(0, 0.03, 0);
  shared ??= new THREE.MeshBasicMaterial({
    map: stain(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  return new THREE.Mesh(geometry, shared);
}

/** Black under the floor, and fading over the road around it. */
function stain() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [WIDE, HIGH];
  const pen = canvas.getContext('2d')!;
  const image = pen.createImageData(WIDE, HIGH);
  // Drawn for a car of 4.2 by 1.85 m: the others stretch it a little.
  const [long, across] = [2.1, 0.925];
  const corner = 0.45;
  for (let y = 0; y < HIGH; y++) {
    for (let x = 0; x < WIDE; x++) {
      const u = Math.abs(((x + 0.5) / WIDE) * 2 - 1) * (long + REACH) - long + corner;
      const v = Math.abs(((y + 0.5) / HIGH) * 2 - 1) * (across + REACH) - across + corner;
      const out = Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - corner;
      const near = THREE.MathUtils.clamp((REACH - 0.05 - out) / (REACH + 0.1), 0, 1);
      image.data[(y * WIDE + x) * 4 + 3] = near ** 1.7 * 238;
    }
  }
  pen.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
}
