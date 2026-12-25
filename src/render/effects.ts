import * as THREE from 'three';
import { LIMITS, type Tracks } from '../sim/tracks';

/** Half of the width of the stripe that a tyre leaves, in metres. */
const HALF = 0.13;
/** Seconds that a puff of smoke lives. */
const LIFE = 2.4;

/** Black stripes on the road and smoke behind the tyres. */
export class Effects {
  readonly group = new THREE.Group();
  private readonly marks = new THREE.BufferGeometry();
  private readonly smoke = new THREE.InstancedBufferGeometry();
  private readonly time = { value: 0 };
  private readonly tone = { value: new THREE.Color() };
  private marked = 0;
  private puffed = 0;

  constructor(private readonly tracks: Tracks) {
    this.group.name = 'skids';
    const { marks, smoke } = this;
    marks.setAttribute('position', moving(LIMITS.marks * 4, 3));
    marks.setAttribute('color', moving(LIMITS.marks * 4, 4));
    const order = Array.from({ length: LIMITS.marks }, (_, i) =>
      [0, 2, 1, 1, 2, 3].map((corner) => i * 4 + corner),
    ).flat();
    marks.setIndex(order);
    marks.setDrawRange(0, 0);
    const rubber = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    const stripes = new THREE.Mesh(marks, rubber);
    stripes.name = 'tyre-marks';

    const card = new THREE.PlaneGeometry(1, 1);
    smoke.setIndex(card.index);
    smoke.setAttribute('position', card.getAttribute('position'));
    smoke.setAttribute('uv', card.getAttribute('uv'));
    const instanced = (size: number) =>
      new THREE.InstancedBufferAttribute(new Float32Array(LIMITS.puffs * size), size);
    smoke.setAttribute('place', instanced(4));
    smoke.setAttribute('way', instanced(3));
    smoke.instanceCount = 0;
    const cloud = new THREE.Mesh(
      smoke,
      new THREE.ShaderMaterial({
        uniforms: { uTime: this.time, uTone: this.tone },
        vertexShader: SMOKE_VERTEX,
        fragmentShader: SMOKE_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    cloud.name = 'tyre-smoke';
    cloud.renderOrder = 3;
    for (const mesh of [stripes, cloud]) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  /** Colour of the smoke: that of the light of the hour. */
  light(colour: readonly [number, number, number]) {
    this.tone.value.setRGB(...colour);
  }

  update() {
    const { tracks, marks, smoke } = this;
    this.time.value = tracks.time;
    this.marked = catchUp(this.marked, tracks.marked, LIMITS.marks, (i) => {
      const { from, to, strength } = tracks.marks[i];
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      const size = Math.hypot(dx, dz) || 1;
      const [ox, oz] = [(-dz / size) * HALF, (dx / size) * HALF];
      const place = marks.getAttribute('position') as THREE.BufferAttribute;
      const color = marks.getAttribute('color') as THREE.BufferAttribute;
      [from, to].forEach(([x, y, z], end) => {
        for (const side of [0, 1]) {
          const sign = side ? 1 : -1;
          place.setXYZ(i * 4 + end * 2 + side, x + ox * sign, y + 0.03, z + oz * sign);
          color.setXYZW(i * 4 + end * 2 + side, 0.012, 0.012, 0.013, 0.15 + strength * 0.42);
        }
      });
      place.needsUpdate = color.needsUpdate = true;
    });
    marks.setDrawRange(0, Math.min(tracks.marked, LIMITS.marks) * 6);
    this.puffed = catchUp(this.puffed, tracks.puffed, LIMITS.puffs, (i) => {
      const { x, y, z, vx, vz, born, strength } = tracks.puffs[i];
      const place = smoke.getAttribute('place') as THREE.InstancedBufferAttribute;
      const way = smoke.getAttribute('way') as THREE.InstancedBufferAttribute;
      place.setXYZW(i, x, y, z, born);
      way.setXYZ(i, vx, vz, strength);
      place.needsUpdate = way.needsUpdate = true;
    });
    smoke.instanceCount = Math.min(tracks.puffed, LIMITS.puffs);
  }
}

const moving = (count: number, size: number) =>
  new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);

/** Copy only what is new since the last picture. Returns the new count. */
function catchUp(done: number, now: number, room: number, copy: (slot: number) => void): number {
  for (let i = Math.max(done, now - room); i < now; i++) copy(i % room);
  return now;
}

const SMOKE_VERTEX = /* glsl */ `
attribute vec4 place; attribute vec3 way;
uniform float uTime;
varying vec2 vUv; varying float vAlpha; varying float vSeed;
void main() {
  float age = uTime - place.w;
  float share = age / ${LIFE.toFixed(1)};
  vUv = uv; vSeed = fract(place.w * 37.0 + place.x * 3.1 + place.z * 1.7);
  if (share < 0.0 || share > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float size = 0.35 + 3.0 * sqrt(share) * (0.6 + way.z * 0.7);
  // The air stops it soon; then it only rises.
  float gone = (1.0 - exp(-2.6 * age)) / 2.6;
  vec3 at = vec3(place.x + way.x * gone + (vSeed - 0.5) * age * 0.7, place.y + size * 0.32 + age * 0.55, place.z + way.y * gone);
  float turn = vSeed * 6.283 + age * (vSeed - 0.5) * 1.4;
  vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * size;
  vec4 seen = viewMatrix * vec4(at, 1.0);
  seen.xy += corner;
  gl_Position = projectionMatrix * seen;
  vAlpha = way.z * 0.34 * smoothstep(0.0, 0.05, share) * pow(1.0 - share, 1.6) * smoothstep(0.4, 1.6, -seen.z);
}`;

const SMOKE_FRAGMENT = /* glsl */ `
uniform vec3 uTone;
varying vec2 vUv; varying float vAlpha; varying float vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
void main() {
  vec2 at = vUv * 2.0 - 1.0;
  vec2 grain = vUv * 3.0 + vSeed * 40.0;
  float wisps = noise(grain) * 0.6 + noise(grain * 2.3) * 0.3 + noise(grain * 5.1) * 0.1;
  float body = smoothstep(1.0, 0.15, length(at) + (0.5 - wisps) * 0.55);
  gl_FragColor = vec4(uTone * (0.78 + 0.22 * vUv.y + 0.12 * wisps), body * vAlpha);
}`;
