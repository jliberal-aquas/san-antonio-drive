import * as THREE from 'three';
import type { Mood } from './hour';

const vertexShader = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
}`;

/** Sky with cumulus over the mountains, walked through step by step. */
const fragmentShader = /* glsl */ `
varying vec3 vDirection;
uniform vec3 uSun;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uRim; uniform vec3 uHalo;
uniform vec3 uLit; uniform vec3 uShade; uniform float uStars;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
const float LOW = 1.1;
const float HIGH = 2.3;
float density(vec3 p, bool fine) {
  float level = (p.y - LOW) / (HIGH - LOW);
  if (level < 0.0 || level > 1.0) return 0.0;
  float cover = noise(vec3(p.x * 0.23 + 3.0, 0.0, p.z * 0.23 + 8.0)) * 0.65 + noise(vec3(p.x * 0.6, 5.0, p.z * 0.6)) * 0.35;
  float shape = noise(p * 1.5) * 0.55 + noise(p * 3.2 + 7.0) * 0.28 + noise(p * 6.7 + 3.0) * 0.17;
  float round1 = smoothstep(0.0, 0.1, level) * (1.0 - smoothstep(0.25, 1.0, level));
  float value = shape * 0.62 + cover * 0.9 - 1.075 + round1 * 0.2 - level * 0.12;
  if (fine && value > -0.05) value -= (noise(p * 15.0) * 0.6 + noise(p * 31.0) * 0.4) * 0.13 - 0.04;
  return clamp(value * 7.0, 0.0, 1.0) * round1;
}
void main() {
  vec3 dir = normalize(vDirection);
  float up = max(dir.y, 0.0);
  float sun = max(dot(dir, uSun), 0.0);
  vec3 color = mix(uHorizon, uZenith, pow(up, 0.5));
  color = mix(color, uRim, pow(1.0 - up, 16.0) * 0.5);
  color += uHalo * (pow(sun, 8.0) * 0.1 + pow(sun, 90.0) * 0.35);
  if (uStars > 0.0 && dir.y > 0.0) {
    vec3 grid = dir * 260.0; vec3 id = floor(grid);
    float star = step(0.9965, hash(id * 1.7)) * smoothstep(0.42, 0.05, length(fract(grid) - 0.5));
    color += vec3(0.8, 0.88, 1.0) * star * (0.25 + 1.6 * pow(hash(id + 9.0), 6.0)) * uStars * smoothstep(0.03, 0.3, dir.y);
  }

  if (dir.y > 0.02) {
    float from = LOW / dir.y; float to = min(HIGH / dir.y, from + 7.0);
    float size = (to - from) / float(STEPS);
    float t = from + size * hash(dir * 913.7);
    float clear = 1.0; vec3 light = vec3(0.0);
    float phase = 0.55 + 0.45 * pow(sun, 3.0) + 1.6 * pow(sun, 24.0);
    for (int i = 0; i < STEPS; i++) {
      vec3 p = dir * t; float here = density(p, true);
      if (here > 0.01) {
        float shade = 0.0; float reach = 0.07;
        for (int k = 0; k < 5; k++) { shade += density(p + uSun * reach, false) * reach; reach *= 1.7; }
        float level = (p.y - LOW) / (HIGH - LOW);
        vec3 lit = uLit * phase * (exp(-shade * 5.5) + 0.34 * exp(-shade * 1.3));
        vec3 around = uShade * mix(0.72, 1.0, level);
        float pass = exp(-here * size * 11.0);
        light += clear * (1.0 - pass) * (lit + around * 0.62);
        clear *= pass;
        if (clear < 0.02) break;
      }
      t += size;
    }
    float haze = exp(-from * 0.06) * smoothstep(0.02, 0.12, dir.y);
    color = mix(color, color * clear + light, haze);
    // High, thin veil.
    vec2 q = dir.xz / (dir.y + 0.1);
    float veil = noise(vec3(q * vec2(1.4, 5.0), 2.0)) * noise(vec3(q * vec2(3.0, 9.0), 4.0));
    color = mix(color, uLit * 0.42, smoothstep(0.25, 0.7, veil) * 0.12 * clear * haze);
  }
  color = mix(color, uRim * vec3(0.54, 0.52, 0.44), smoothstep(0.0, -0.1, dir.y));
  gl_FragColor = vec4(color, 1.0);
}`;

/** The sky is computed once into six images: later it costs nothing. */
export function bakeSky(
  renderer: THREE.WebGLRenderer,
  sun: THREE.Vector3,
  mood: Mood,
  detailed: boolean,
) {
  const target = new THREE.WebGLCubeRenderTarget(detailed ? 1536 : 128, {
    type: THREE.HalfFloatType,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
  });
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(10, 48, 32),
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uSun: { value: sun },
        uZenith: { value: mood.zenith },
        uHorizon: { value: mood.horizon },
        uRim: { value: mood.rim },
        uHalo: { value: mood.halo },
        uLit: { value: mood.lit },
        uShade: { value: mood.shade },
        uStars: { value: mood.stars },
      },
      defines: { STEPS: detailed ? 56 : 14 },
      side: THREE.BackSide,
      depthTest: false,
    }),
  );
  const scene = new THREE.Scene().add(dome);
  const mapping = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  new THREE.CubeCamera(0.1, 50, target).update(renderer, scene);
  renderer.toneMapping = mapping;
  dome.geometry.dispose();
  dome.material.dispose();
  return target.texture;
}
