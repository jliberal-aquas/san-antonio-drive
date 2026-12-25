import * as THREE from 'three';
import { shines } from '../light/hour';

/** Materials of motorbikes and wheels. */
export const vehicleMaterials = {
  paint: (color: THREE.ColorRepresentation) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.38,
      metalness: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x10161a,
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1,
  }),
  dark: new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.75 }),
  lamp: shines(
    new THREE.MeshStandardMaterial({
      color: 0xf4f6f8,
      roughness: 0.12,
      metalness: 0.4,
      emissive: 0xfff4dd,
      emissiveIntensity: 0.25,
    }),
    9,
  ),
  tail: shines(
    new THREE.MeshStandardMaterial({
      color: 0x9c0f12,
      roughness: 0.25,
      emissive: 0xff1a10,
      emissiveIntensity: 0.25,
    }),
    3,
  ),
  tyre: new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.95 }),
  rim: new THREE.MeshStandardMaterial({
    color: 0xc9ccd0,
    roughness: 0.24,
    metalness: 0.95,
    vertexColors: true,
  }),
};
