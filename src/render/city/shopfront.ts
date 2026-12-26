import * as THREE from 'three';
import { glow } from '../light/hour';
import { paint, TRADE_ROWS, TRADES } from './atlas';
import { drawInterior } from './interiors';

const COLUMNS = 4;
const [WIDTH, HEIGHT] = [768, 384];

/** Every trade in one picture: the back walls, or what stands near the glass. */
const sheet = (layer: 0 | 1) => {
  const map = paint(WIDTH * COLUMNS, HEIGHT * TRADE_ROWS, (pen) => {
    TRADES.forEach((trade, i) => {
      pen.save();
      pen.translate((i % COLUMNS) * WIDTH, Math.floor(i / COLUMNS) * HEIGHT);
      drawInterior(pen, trade, layer, WIDTH, HEIGHT);
      pen.restore();
    });
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
};

/**
 * What the drawing of a shop needs, kept in the place of its colour: trade (and a half more
 * for doors), width of the room, and height of the room with a number between 0 and 63 that
 * makes some shops brighter than others.
 */
export const shopData = (
  trade: number,
  door: boolean,
  width: number,
  height: number,
  luck: number,
) => new THREE.Color(trade + (door ? 0.5 : 0), width, height + Math.floor(luck * 64) * 8);

const VERTEX = /* glsl */ `#include <common>
attribute vec3 color;
flat varying vec3 vShop;
varying vec2 vPane;
varying vec3 vRay;`;

const VERTEX_RAY = /* glsl */ `#include <project_vertex>
vShop = color;
vPane = uv;
vec3 sight = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;
vec3 facing = normalize(mat3(modelMatrix) * objectNormal);
// Right along the glass, up, and into the shop.
vRay = vec3(dot(sight, cross(vec3(0.0, 1.0, 0.0), facing)), sight.y, -dot(sight, facing));`;

const FRAGMENT = /* glsl */ `#include <common>
flat varying vec3 vShop;
varying vec2 vPane;
varying vec3 vRay;
uniform sampler2D tBack;
uniform sampler2D tFront;
uniform float uEvening;
const float DEEP = 3.4;
const float NEAR = 0.75;
vec4 goods(sampler2D sheet, vec2 at, vec2 dx, vec2 dy) {
  float trade = floor(vShop.x);
  const vec2 cell = vec2(0.25, 1.0 / ${TRADE_ROWS}.0);
  vec2 corner = vec2(mod(trade, 4.0), ${TRADE_ROWS - 1}.0 - floor(trade / 4.0));
  return textureGrad(sheet, (corner + clamp(at, 0.006, 0.994)) * cell, dx * cell, dy * cell);
}
float bar(float at, float line, float half_) { return step(abs(at - line), half_); }`;

/** The room is not built: each point of the glass follows the sight until it meets a wall. */
const FRAGMENT_ROOM = /* glsl */ `
vec2 room = vec2(vShop.y, mod(vShop.z, 8.0));
float luck = floor(vShop.z / 8.0) / 64.0;
bool isDoor = fract(vShop.x) > 0.25;
vec3 ray = normalize(vRay);
ray.z = max(ray.z, 0.03);
ray.xy += vec2(ray.x < 0.0 ? -1e-4 : 1e-4, ray.y < 0.0 ? -1e-4 : 1e-4);
// At its edges the graphics card reads a little outside the glass, where there is no room.
vec3 start = vec3(clamp(vPane, vec2(0.0), room), 0.0);
vec3 reach = (vec3(ray.x > 0.0 ? room.x : 0.0, ray.y > 0.0 ? room.y : 0.0, DEEP) - start) / ray;
float far = max(0.0, min(reach.x, min(reach.y, reach.z)));
vec3 hit = start + ray * far;
float near = length(vRay);
vec2 dx = dFdx(vPane) / room, dy = dFdy(vPane) / room;
float grow = (near + far) / near;
vec3 inside_;
if (far >= reach.z) inside_ = goods(tBack, hit.xy / room, dx * grow, dy * grow).rgb;
else if (far >= reach.x)
  inside_ = goods(tBack, vec2(hit.z / DEEP * 0.7 + 0.02, hit.y / room.y), dx * grow, dy * grow).rgb * 0.75;
else if (ray.y < 0.0) {
  vec2 tile = abs(fract(hit.xz / 0.45) - 0.5);
  float joint = smoothstep(0.47, 0.49, max(tile.x, tile.y)) * smoothstep(40.0, 10.0, near);
  inside_ = mix(vec3(0.5, 0.46, 0.41), vec3(0.27, 0.25, 0.23), joint);
} else {
  float tube = bar(abs(hit.x - room.x * 0.5), room.x * 0.25, 0.09) * bar(hit.z, DEEP * 0.5, 1.2);
  inside_ = mix(vec3(0.62), vec3(3.0), tube);
}
float depth = hit.z;
float step_ = NEAR / ray.z;
if (step_ < far) {
  vec3 stand = start + ray * step_;
  float swell = (near + step_) / near;
  vec4 thing = goods(tFront, stand.xy / room, dx * swell, dy * swell);
  inside_ = mix(inside_, thing.rgb, thing.a);
  depth = mix(depth, NEAR, thing.a);
}
// By day the street lights the first metre; at night, the tubes light it all.
float day = 0.2 + 0.36 * exp(-depth * 0.75);
float cold = fract(luck * 17.0);
vec3 bulb = cold < 0.45 ? vec3(1.0, 0.8, 0.58) : vec3(0.88, 0.95, 1.0);
float lit = 0.75 + fract(luck * 7.0) * 0.35;
inside_ *= mix(vec3(day), bulb * lit, uEvening);
// Aluminium around the glass, and the handles of the door.
float edge = max(max(bar(vPane.x, 0.0, 0.05), bar(vPane.x, room.x, 0.05)), bar(vPane.x, room.x * 0.5, 0.04));
edge = max(edge, bar(vPane.x, room.x * 0.75, isDoor ? 0.045 : 0.022));
edge = max(edge, max(bar(vPane.y, room.y, 0.06), bar(vPane.y, 0.08, isDoor ? 0.1 : 0.14)));
edge = max(edge, bar(vPane.y, room.y * 0.83, 0.025));
if (!isDoor) edge = max(edge, bar(vPane.x, room.x * 0.25, 0.022));
float handle = isDoor ? bar(abs(vPane.x - room.x * 0.75), 0.1, 0.014) * bar(vPane.y, 1.05, 0.22) : 0.0;
diffuseColor.rgb = mix(mix(vec3(0.012), vec3(0.075, 0.08, 0.085), edge), vec3(0.6), handle);
float framed = max(edge, handle);`;

/** Glass with a shop behind it. Its walls, its floor and its goods move as the car goes by. */
export function shopMaterial(): THREE.Material {
  const [back, front] = [sheet(0), sheet(1)];
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      tBack: { value: back },
      tFront: { value: front },
      uEvening: glow,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX)
      .replace('#include <project_vertex>', VERTEX_RAY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT)
      .replace('#include <map_fragment>', FRAGMENT_ROOM)
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix(0.07, 0.45, framed);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += inside_ * (1.0 - framed);',
      );
  };
  material.customProgramCacheKey = () => 'shop';
  return material;
}
