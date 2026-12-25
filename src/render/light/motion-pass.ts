import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

/** Share of a sixtieth of a second that the shutter stays open. */
const SHUTTER = 0.55;

/** What moves across the picture leaves a trail, except my own car. */
const TRAIL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform mat4 uUnproject;
uniform mat4 uBefore;
uniform mat4 uCar;
uniform float uOpen;
vec4 world(vec2 uv) { vec4 p = uUnproject * vec4(vec3(uv, textureLod(tDepth, uv, 0.0).x) * 2.0 - 1.0, 1.0); return p / p.w; }
float outside(vec4 p) { vec3 q = abs((uCar * p).xyz - vec3(0.0, 0.7, 0.0)); return step(1.0, max(max(q.x / 2.6, q.y / 0.95), q.z / 1.2)); }
void main() {
  vec4 color = texture2D(tDiffuse, vUv);
  vec4 here = world(vUv);
  vec4 before = uBefore * here;
  vec2 trail = (vUv - (before.xy / before.w * 0.5 + 0.5)) * uOpen;
  trail *= min(1.0, 0.035 / max(length(trail), 0.00001)) * outside(here);
  if (dot(trail, trail) < 0.0000003 || before.w <= 0.0) { gl_FragColor = color; return; }
  float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  float total = 1.0;
  for (int i = 0; i < 9; i++) {
    vec2 at = vUv + trail * ((float(i) + shift) / 8.0 - 0.5);
    float keep = outside(world(at));
    color += texture2D(tDiffuse, at) * keep;
    total += keep;
  }
  gl_FragColor = color / total;
}`;

export class MotionPass extends Pass {
  private readonly before = new THREE.Matrix4();
  private readonly now = new THREE.Matrix4();
  private readonly uniforms = {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uUnproject: { value: new THREE.Matrix4() },
    uBefore: { value: new THREE.Matrix4() },
    uCar: { value: new THREE.Matrix4() },
    uOpen: { value: 0 },
  };
  private readonly quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: TRAIL,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  private readonly eye = new THREE.Vector3(1e6);
  private readonly place = new THREE.Vector3();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly car: THREE.Object3D,
    depth: THREE.Texture,
  ) {
    super();
    this.uniforms.tDepth.value = depth;
  }

  override render(
    renderer: THREE.WebGLRenderer,
    write: THREE.WebGLRenderTarget,
    read: THREE.WebGLRenderTarget,
    dt: number,
  ) {
    const { camera, uniforms, now, before, place, eye } = this;
    now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    place.setFromMatrixPosition(camera.matrixWorld);
    // A camera that jumped to another place did not travel there.
    const jumped = place.distanceTo(eye) > 6;
    uniforms.uOpen.value = jumped || dt <= 0 ? 0 : Math.min(1, SHUTTER / 60 / dt);
    uniforms.uBefore.value.copy(before);
    uniforms.uUnproject.value.copy(now).invert();
    uniforms.uCar.value.copy(this.car.matrixWorld).invert();
    uniforms.tDiffuse.value = read.texture;
    before.copy(now);
    eye.copy(place);
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  override dispose() {
    this.quad.material.dispose();
    this.quad.dispose();
  }
}
