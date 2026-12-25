import * as THREE from 'three';

export const HOURS = ['day', 'dusk', 'night'] as const;
export type Hour = (typeof HOURS)[number];

type Colour = readonly [number, number, number];

export type Mood = {
  /** Towards the sun, or towards the moon at night. */
  toward: Colour;
  light: THREE.ColorRepresentation;
  strength: number;
  /** How much the sky and the walls around give back. */
  sky: number;
  bounce: number;
  exposure: number;
  fog: THREE.ColorRepresentation;
  thickness: number;
  /** Far away: the colour of the air, and of the air around the sun. */
  haze: Colour;
  glare: Colour;
  veil: number;
  bloom: number;
  /** 0 with the street lamps off, 1 with all the lights on. */
  lamps: number;
  zenith: Colour;
  horizon: Colour;
  rim: Colour;
  halo: Colour;
  /** Light and shade on the clouds. */
  lit: Colour;
  shade: Colour;
  stars: number;
  /** Colour of the smoke and the dust. */
  smoke: Colour;
  /** Brightness of the disk of the sun or of the moon. */
  disk: Colour;
};

export const MOODS: Record<Hour, Mood> = {
  day: {
    toward: [-0.56, 0.64, 0.48],
    light: 0xfff9f3,
    strength: 5.8,
    sky: 0.95,
    bounce: 0.18,
    exposure: 1,
    fog: 0x9fb9d6,
    thickness: 0.00016,
    haze: [0.36, 0.52, 0.76],
    glare: [0.95, 0.8, 0.6],
    veil: 0.34,
    bloom: 0.16,
    lamps: 0,
    zenith: [0.05, 0.2, 0.66],
    horizon: [0.36, 0.62, 1.0],
    rim: [0.74, 0.84, 0.95],
    halo: [1.0, 0.8, 0.52],
    lit: [2.5, 2.35, 2.12],
    shade: [0.86, 0.98, 1.12],
    stars: 0,
    smoke: [0.95, 0.95, 0.97],
    disk: [22, 20.5, 17.6],
  },
  dusk: {
    toward: [-0.9, 0.2, 0.39],
    light: 0xff9a4d,
    strength: 4.4,
    sky: 0.85,
    bounce: 0.16,
    exposure: 1.0,
    fog: 0xc79a86,
    thickness: 0.00024,
    haze: [0.5, 0.42, 0.5],
    glare: [1.7, 0.86, 0.36],
    veil: 0.62,
    bloom: 0.26,
    lamps: 0.7,
    zenith: [0.07, 0.13, 0.36],
    horizon: [0.72, 0.42, 0.34],
    rim: [1.25, 0.6, 0.27],
    halo: [2.0, 0.85, 0.3],
    lit: [2.7, 1.25, 0.62],
    shade: [0.42, 0.36, 0.5],
    stars: 0.05,
    smoke: [0.92, 0.66, 0.52],
    disk: [26, 13, 5],
  },
  night: {
    toward: [-0.45, 0.62, 0.64],
    light: 0x9db8ff,
    strength: 0.62,
    sky: 1.7,
    bounce: 0.06,
    exposure: 1.4,
    fog: 0x0c111c,
    thickness: 0.0006,
    haze: [0.02, 0.026, 0.042],
    glare: [0.03, 0.035, 0.05],
    veil: 0.7,
    bloom: 0.34,
    lamps: 1,
    zenith: [0.004, 0.007, 0.02],
    horizon: [0.016, 0.02, 0.036],
    rim: [0.075, 0.052, 0.036],
    halo: [0.03, 0.035, 0.05],
    lit: [0.085, 0.095, 0.125],
    shade: [0.03, 0.026, 0.03],
    stars: 1,
    smoke: [0.17, 0.155, 0.15],
    disk: [2.6, 2.7, 2.9],
  },
};

/** Direction of the light. Everything that needs it keeps this same vector. */
export const SUN = new THREE.Vector3(...MOODS.day.toward).normalize();
/** Share of the lamps that are lit, for every material. */
export const glow = { value: 0 };

/** A material that shines more when the lamps are lit. */
export function shines<T extends THREE.MeshStandardMaterial>(material: T, night: number): T {
  material.userData.night = night;
  return material;
}

/** Give each lamp, sign and headlight of the scene its strength for the hour. */
export function shine(scene: THREE.Object3D, lamps: number) {
  const seen = new Set<THREE.Material>();
  scene.traverse((object) => {
    const { material } = object as THREE.Mesh;
    for (const item of Array.isArray(material) ? material : [material]) {
      if (!item || seen.has(item) || item.userData.night === undefined) continue;
      seen.add(item);
      const lamp = item as THREE.MeshStandardMaterial;
      const day = (lamp.userData.day ??= lamp.emissiveIntensity) as number;
      lamp.emissiveIntensity = day + ((lamp.userData.night as number) - day) * lamps;
    }
  });
}
