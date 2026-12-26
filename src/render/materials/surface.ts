import * as THREE from 'three';
import { maps } from './bake';
import { SCANS } from './scans';

type Options = {
  color?: THREE.ColorRepresentation;
  /** Metres covered by one repeat, when it is not the real size of the scan. */
  metres?: number;
  normal?: number;
  rough?: number;
  metal?: number;
  /** Strength of the large, irregular stains that hide the repetition. */
  weather?: number;
  offset?: number;
  vertexColors?: boolean;
  side?: THREE.Side;
  /** Its v runs up from the pavement: rain streaks and dirt at the foot. */
  wall?: boolean;
  /** Concrete poured in panels: their joints and the holes of the ties. */
  formed?: boolean;
};

/** Surfaces without a grid: two turned copies are mixed, so the repeat is never seen. */
const LOOSE = new Set(['asphalt', 'asphalt-dark', 'concrete', 'plaster', 'grass']);

const VERTEX_COMMON = /* glsl */ `#include <common>
uniform float uRepeat;
varying vec3 vPlace;
varying vec2 vWall;`;

const VERTEX_UV = /* glsl */ `#include <uv_vertex>
vWall = vMapUv;
vMapUv *= uRepeat; vNormalMapUv *= uRepeat;`;

const VERTEX_PLACE = /* glsl */ `#include <project_vertex>
vec4 place = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  place = instanceMatrix * place;
#endif
vPlace = (modelMatrix * place).xyz;`;

const FRAGMENT_COMMON = /* glsl */ `#include <common>
uniform float uWeather;
varying vec3 vPlace;
varying vec2 vWall;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float blob(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
const mat2 TURN = mat2(0.68, 0.545, -0.545, 0.68);
vec4 detail;
/** Metres that the wall stands out at each point, besides the scan. */
float swell = 0.0;`;

const FRAGMENT_MAP = /* glsl */ `
vec4 sampledDiffuseColor = texture2D(map, vMapUv);
detail = texture2D(normalMap, vMapUv);
detail.xy = detail.xy * 2.0 - 1.0;
#ifdef LOOSE
  vec2 other = TURN * vMapUv + 0.37;
  vec4 colorB = texture2D(map, other);
  vec4 detailB = texture2D(normalMap, other);
  detailB.xy = (detailB.xy * 2.0 - 1.0) * TURN * 1.147;
  float share = blob(vPlace * 0.55) * 0.7 + blob(vPlace * 1.9) * 0.3;
  share = smoothstep(0.38, 0.62, share + (colorB.a - sampledDiffuseColor.a) * 0.35);
  sampledDiffuseColor = mix(sampledDiffuseColor, colorB, share);
  detail = mix(detail, detailB, share);
#endif
#ifdef GRASS
  // From afar the copies of the scan would line up in rows: there only its mean colour stays,
  // and clumps that never repeat, each size while it is larger than a pixel or two.
  vec3 stepX = dFdx(vPlace), stepY = dFdy(vPlace);
  float pixel = length(abs(stepX) + abs(stepY));
  float afar = smoothstep(0.02, 0.06, sqrt(length(stepX) * length(stepY)));
  // The blades of the scan without its clumps, which are what gives the copies away.
  vec3 blurred = mix(textureLod(map, vMapUv, 7.0).rgb, textureLod(map, other, 7.0).rgb, share);
  vec3 blades = clamp(sampledDiffuseColor.rgb / max(blurred, 0.004), 0.4, 1.9);
  float close = smoothstep(0.16, 0.03, pixel);
  blades = mix(vec3(1.0), blades, close);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, textureLod(map, vMapUv, 12.0).rgb * blades, afar);
  detail.zw = mix(detail.zw, textureLod(normalMap, vMapUv, 12.0).zw, afar);
  detail.xy *= 1.0 - afar * (1.0 - 0.3 * close);
  float clumps = (blob(vPlace * 7.0) - 0.5) * 0.8 * smoothstep(0.1, 0.03, pixel)
    + (blob(vPlace * 2.6 + 3.0) - 0.5) * smoothstep(0.3, 0.08, pixel)
    + (blob(vPlace * 0.9) - 0.5) * smoothstep(0.8, 0.25, pixel)
    + (blob(vPlace * 0.23 + 5.0) - 0.5) * smoothstep(3.5, 1.0, pixel)
    + (blob(vPlace * 0.061 + 11.0) - 0.5) * 0.9 + (blob(vPlace * 0.013 + 17.0) - 0.5) * 0.7;
  sampledDiffuseColor.rgb *= 1.0 + clumps * 0.7 * afar;
#endif
diffuseColor *= vec4(sampledDiffuseColor.rgb, 1.0);
float stain = blob(vPlace * 0.09) * 0.5 + blob(vPlace * vec3(0.7, 0.22, 0.7)) * 0.32 + blob(vPlace * vec3(3.1, 0.9, 3.1)) * 0.18;
diffuseColor.rgb *= 1.0 + uWeather * (stain - 0.53) * 1.5;
diffuseColor.rgb *= mix(vec3(1.0), vec3(1.04, 1.0, 0.93), uWeather * smoothstep(0.45, 0.75, blob(vPlace * 0.17 + 9.0)));
diffuseColor.rgb *= mix(1.0, detail.w, 0.65);
#ifdef WALL
  float run = blob(vPlace * vec3(2.3, 0.1, 2.3)) * 0.6 + blob(vPlace * vec3(6.1, 0.16, 6.1) + 4.0) * 0.4;
  float damp = smoothstep(0.5, 0.82, run) * smoothstep(0.3, 0.7, blob(vPlace * 0.12 + 20.0));
  float foot = smoothstep(1.3, 0.0, vWall.y + blob(vPlace * 1.4) * 0.8) * step(-0.5, vWall.y);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.59, 0.55), clamp(damp * 0.62 + foot * 0.5, 0.0, 0.85) * uWeather * 1.7);
  float metres = length(fwidth(vPlace));
  // The hand of the mason: the wall is never flat.
  float coarse = blob(vPlace * 2.3), fine = blob(vPlace * 9.0);
  swell = (coarse * 0.034 + fine * 0.008) * smoothstep(0.09, 0.02, metres);
  #ifdef PLASTER
    // Hair cracks, and places where the paint and its plaster fell and the mortar shows.
    float line = blob(vPlace * 0.9 + 3.0) + blob(vPlace * 4.3) * 0.3 + fine * 0.13 + blob(vPlace * 23.0) * 0.05 - 0.74;
    // Metres to the middle of the crack.
    float vein = abs(line) / max(fwidth(line) / metres, 0.25);
    float wide = 0.0022 + metres * 0.6;
    float crack = smoothstep(wide, wide * 0.3, vein) * (0.0022 / wide) * smoothstep(0.55, 0.7, blob(vPlace * 0.23 + 7.0));
    float worn = blob(vPlace * 0.75 + 31.0) * 0.62 + coarse * 0.2 + fine * 0.12 + blob(vPlace * 27.0) * 0.06 + foot * 0.09;
    // Only within reach of the splashes and of the people.
    worn -= smoothstep(3.0, 6.5, vWall.y) * 0.3;
    float bare = smoothstep(0.735, 0.75, worn);
    float rim = smoothstep(0.71, 0.735, worn) - bare;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.275, 0.24) * (0.55 + sampledDiffuseColor.g), bare * 0.9);
    diffuseColor.rgb *= (1.0 - rim * 0.22) * (1.0 - crack * 0.6);
    swell -= bare * 0.008 + crack * 0.004;
  #endif
  #ifdef FORMED
    vec2 panel = vec2(2.44, 1.22), at = (fract(vWall / panel) - 0.5) * panel;
    vec2 gap = panel * 0.5 - abs(at);
    float seam = smoothstep(0.014 + metres, 0.003, min(gap.x, gap.y)) * smoothstep(0.16, 0.03, metres);
    float tie = smoothstep(0.03 + metres * 0.5, 0.018, length(abs(at) - vec2(0.61, 0.33))) * smoothstep(0.05, 0.015, metres);
    float tone = hash3(vec3(floor(vWall / panel), 0.0));
    diffuseColor.rgb *= (0.93 + tone * 0.13) * (1.0 - seam * 0.42) * (1.0 - tie * 0.6);
    swell -= seam * 0.006 + tie * 0.012;
  #endif
#endif`;

/** Tilts the normal by the slope of `swell`. */
const FRAGMENT_SWELL = /* glsl */ `
#ifdef WALL
  vec3 alongX = dFdx(-vViewPosition), alongY = dFdy(-vViewPosition);
  vec3 r1 = cross(alongY, normal), r2 = cross(normal, alongX);
  float area = dot(alongX, r1);
  vec3 tilt = sign(area) * (dFdx(swell) * r1 + dFdy(swell) * r2);
  normal = normalize(abs(area) * normal - tilt);
#endif`;

/** A surface with its own relief. UVs are always in metres. */
export function surface(texture: string, options: Options = {}): THREE.MeshStandardMaterial {
  const { map, detail } = maps(texture);
  const material = new THREE.MeshStandardMaterial({
    map,
    normalMap: detail,
    color: options.color ?? 0xffffff,
    roughness: options.rough ?? 1,
    metalness: options.metal ?? 0,
    vertexColors: options.vertexColors ?? false,
    side: options.side ?? THREE.FrontSide,
  });
  const loose = LOOSE.has(texture);
  const { wall, formed } = options;
  // Only what has seen many years of rain loses its paint.
  const old = texture === 'plaster' && (options.weather ?? 0) > 0.4;
  if (loose) material.defines = { ...material.defines, LOOSE: '' };
  if (texture === 'grass') material.defines = { ...material.defines, GRASS: '' };
  if (wall) material.defines = { ...material.defines, WALL: '' };
  if (formed) material.defines = { ...material.defines, FORMED: '' };
  else if (old) material.defines = { ...material.defines, PLASTER: '' };
  material.normalScale.setScalar(options.normal ?? 1);
  if (options.offset) {
    material.polygonOffset = true;
    material.polygonOffsetFactor = material.polygonOffsetUnits = options.offset;
  }
  const repeat = 1 / (options.metres ?? SCANS[texture]);
  const weather = options.weather ?? 0.25;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRepeat = { value: repeat };
    shader.uniforms.uWeather = { value: weather };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_COMMON)
      .replace('#include <uv_vertex>', VERTEX_UV)
      .replace('#include <project_vertex>', VERTEX_PLACE);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_COMMON)
      .replace('#include <map_fragment>', FRAGMENT_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * detail.z;')
      .replace(
        '#include <normal_fragment_maps>',
        `vec2 slope = detail.xy * normalScale;
        normal = normalize(tbn * vec3(slope, sqrt(max(0.05, 1.0 - dot(detail.xy, detail.xy)))));
        ${FRAGMENT_SWELL}`,
      );
  };
  material.customProgramCacheKey = () =>
    `surface ${loose} ${texture === 'grass'} ${wall} ${formed} ${old}`;
  return material;
}

export const plain = (
  color: THREE.ColorRepresentation,
  roughness = 0.7,
  metalness = 0,
): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, metalness });
