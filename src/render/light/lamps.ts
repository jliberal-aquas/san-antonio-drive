import * as THREE from 'three';
import type { Simulation } from '../../sim/simulation';
import type { World } from '../../site/world';
import type { Registry } from '../registry';
import { glow } from './hour';

/** Metres covered by each point of the map of light. */
const CELL = 1.25;
const REACH = 26;
const BEAMS = 10;
const WARM = [1, 0.7, 0.4] as const;

const uniforms = {
  uGlow: glow,
  uLampMap: { value: null as THREE.Texture | null },
  /** West and north edges of the map, and its size inverted. */
  uLampPlace: { value: new THREE.Vector4() },
  /** Place of each beam and its reach; where it looks and how narrow it is; its colour. */
  uBeamFrom: { value: Array.from({ length: BEAMS }, () => new THREE.Vector4()) },
  uBeamWay: { value: Array.from({ length: BEAMS }, () => new THREE.Vector4(1, 0, 0, 0.9)) },
  uBeamTone: { value: Array.from({ length: BEAMS }, () => new THREE.Vector3()) },
};

const HEAD = /* glsl */ `
uniform float uGlow;
uniform sampler2D uLampMap;
uniform vec4 uLampPlace;
uniform vec4 uBeamFrom[${BEAMS}];
uniform vec4 uBeamWay[${BEAMS}];
uniform vec3 uBeamTone[${BEAMS}];
vec3 lampLight(vec3 at, vec3 n) {
  vec4 lamp = texture2D(uLampMap, (at.xz - uLampPlace.xy) * uLampPlace.zw);
  float up = at.y - lamp.a;
  vec3 sum = lamp.rgb * smoothstep(-2.0, -0.4, up) * (1.0 - smoothstep(4.0, 12.0, up)) * (0.42 + 0.58 * max(n.y, 0.0));
  for (int i = 0; i < ${BEAMS}; i++) {
    vec3 way = at - uBeamFrom[i].xyz;
    float far = length(way);
    if (far > uBeamFrom[i].w) continue;
    way /= max(far, 0.01);
    // Wide to the sides and strongest in the middle, down to the road at the bumper.
    float side = dot(way.xz, uBeamWay[i].xz) / max(length(way.xz) * length(uBeamWay[i].xz), 0.01);
    float cone = smoothstep(uBeamWay[i].w, mix(uBeamWay[i].w, 1.0, 0.75), side);
    cone *= (0.5 + 0.5 * smoothstep(0.88, 0.995, side)) * smoothstep(-0.95, -0.45, way.y);
    // Dipped headlights: they hardly light above their own height.
    float dip = mix(0.1, 1.0, 1.0 - smoothstep(0.0, 0.045, way.y - uBeamWay[i].y));
    float face = max(dot(n, -way), 0.0) * 0.8 + 0.12;
    float fade = 1.0 - smoothstep(0.55, 1.0, far / uBeamFrom[i].w);
    vec3 lit = uBeamTone[i] * cone * dip * face * fade / pow(far + 2.5, 1.35);
    // The road takes more light than a wall before it looks burnt.
    float most = mix(0.9, 3.0, smoothstep(0.5, 0.9, n.y));
    sum += lit * most / (most + max(lit.r, max(lit.g, lit.b)));
  }
  return sum;
}`;

const BODY = /* glsl */ `#include <lights_fragment_end>
if (uGlow > 0.0) {
  vec3 lampAt = cameraPosition - vViewPosition * mat3(viewMatrix);
  reflectedLight.directDiffuse += lampLight(lampAt, normal * mat3(viewMatrix)) * uGlow * BRDF_Lambert(material.diffuseContribution);
}`;

/** Teach a material to receive the lamps of the street and the headlights. */
export function receiveLamps(shader: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${HEAD}\nvoid main() {`)
    .replace('#include <lights_fragment_end>', BODY);
}

export type Lamp = { x: number; y: number; z: number; height: number; power: number };

/** Lamps at the end of the arms of each post, and on some of the poles of the narrow streets. */
export function streetLamps(registry: Registry): Lamp[] {
  const lamps: Lamp[] = [];
  for (const { x, y, z, heading = 0 } of registry.list('double-lamp')) {
    for (const side of [-1, 1]) {
      const [ox, oz] = [-Math.sin(heading) * side * 3.38, Math.cos(heading) * side * 3.38];
      lamps.push({ x: x + ox, y, z: z + oz, height: 11.55, power: 1300 });
    }
  }
  for (const { x, y, z, height } of registry.list('street-lamp'))
    lamps.push({ x, y, z, height, power: 800 });
  return lamps;
}

/**
 * Street lamps never move: their light is added once into a map seen from above, so
 * hundreds of them cost the same as one. Headlights move and are added one by one.
 */
export class Lamps {
  readonly halos: THREE.Points;
  private readonly near: { gap: number; index: number }[] = [];

  constructor(world: World, lamps: readonly Lamp[]) {
    const { terrain } = world;
    const [across, down] = [
      (terrain.columns - 1) * terrain.cell,
      (terrain.rows - 1) * terrain.cell,
    ];
    const [columns, rows] = [Math.ceil(across / CELL), Math.ceil(down / CELL)];
    const light = new Float32Array(columns * rows * 4);
    const best = new Float32Array(columns * rows);
    for (const { x, y, z, height, power } of lamps) {
      const [column, row] = [(x - terrain.x0) / CELL, (z - terrain.z0) / CELL];
      const reach = REACH / CELL;
      for (let r = Math.max(0, Math.ceil(row - reach)); r < Math.min(rows, row + reach); r++) {
        for (
          let c = Math.max(0, Math.ceil(column - reach));
          c < Math.min(columns, column + reach);
          c++
        ) {
          const away = Math.hypot(c + 0.5 - column, r + 0.5 - row) * CELL;
          if (away > REACH) continue;
          const slant = Math.hypot(away, height);
          const here = ((power * height) / slant ** 3) * (1 - (away / REACH) ** 2) ** 2;
          const i = r * columns + c;
          for (let k = 0; k < 3; k++) light[i * 4 + k] += here * WARM[k];
          if (here > best[i]) {
            best[i] = here;
            light[i * 4 + 3] = y;
          }
        }
      }
    }
    const map = new THREE.DataTexture(light, columns, rows, THREE.RGBAFormat, THREE.FloatType);
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    uniforms.uLampMap.value = map;
    uniforms.uLampPlace.value.set(terrain.x0, terrain.z0, 1 / (columns * CELL), 1 / (rows * CELL));
    this.halos = halos(lamps);
  }

  /** The headlights of my car and of the nearest vehicles, and my brake lights. */
  update({ car, traffic }: Simulation, braking: boolean) {
    if (glow.value === 0) return;
    const { uBeamFrom, uBeamWay, uBeamTone } = uniforms;
    let used = 0;
    const beam = (
      {
        x,
        y,
        z,
        heading,
        pitch,
      }: { x: number; y: number; z: number; heading: number; pitch: number },
      ahead: number,
      side: number,
      tone: readonly [number, number, number],
      reach: number,
      narrow: number,
    ) => {
      const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
      const back = Math.sign(ahead);
      uBeamFrom.value[used].set(
        x + ux * ahead - uz * side,
        y + 0.62 + Math.sin(pitch) * ahead,
        z + uz * ahead + ux * side,
        reach,
      );
      const tilt = Math.sin(pitch) * back - 0.03;
      const flat = Math.sqrt(1 - tilt * tilt) * back;
      uBeamWay.value[used].set(ux * flat, tilt, uz * flat, narrow);
      uBeamTone.value[used++].set(...tone);
    };
    const mine = { x: car.x, y: car.y, z: car.z, heading: car.heading, pitch: car.pitch };
    for (const side of [-0.62, 0.62]) beam(mine, 1.9, side, [1100, 1060, 990], 95, 0.58);
    beam(mine, -1.95, 0, braking ? [40, 2, 1.2] : [6, 0.35, 0.25], 14, 0.2);
    const { near } = this;
    near.length = 0;
    traffic.vehicles.forEach((vehicle, index) => {
      const gap = Math.hypot(vehicle.x - car.x, vehicle.z - car.z);
      if (gap < 170) near.push({ gap, index });
    });
    near.sort((a, b) => a.gap - b.gap);
    for (const { index } of near.slice(0, BEAMS - used)) {
      const vehicle = traffic.vehicles[index];
      beam(vehicle, vehicle.length / 2, 0, [800, 730, 600], 60, 0.64);
    }
    for (; used < BEAMS; used++) uBeamFrom.value[used].w = 0;
  }
}

/** The glare that the eye sees around each lamp. */
function halos(lamps: readonly Lamp[]) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      lamps.flatMap(({ x, y, z, height }) => [x, y + height, z]),
      3,
    ),
  );
  const material = new THREE.ShaderMaterial({
    uniforms: { uGlow: glow, uTall: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTall; varying float vFade;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * at;
        gl_PointSize = clamp(uTall * projectionMatrix[1][1] * 1.5 / -at.z, 3.0, 220.0);
        vFade = smoothstep(1400.0, 200.0, -at.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uGlow; varying float vFade;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float light = pow(max(0.0, 1.0 - r), 3.0) * 0.55 + smoothstep(0.22, 0.0, r) * 2.4;
        gl_FragColor = vec4(vec3(1.0, 0.7, 0.4) * light * uGlow * vFade, 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  points.name = 'lamp-halos';
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    material.uniforms.uTall.value =
      renderer.getCurrentViewport(new THREE.Vector4()).w || renderer.getSize(size).y;
  };
  return points;
}
