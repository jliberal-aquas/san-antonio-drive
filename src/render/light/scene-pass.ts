import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import type { Mood } from './hour';

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DEPTH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform mat4 uInverse;
uniform vec2 uRange;
float away(vec2 uv) { float z = textureLod(tDepth, uv, 0.0).x * 2.0 - 1.0; return 2.0 * uRange.x * uRange.y / (uRange.y + uRange.x - z * (uRange.y - uRange.x)); }
vec3 place(vec2 uv) { vec4 p = uInverse * vec4(vec3(uv, textureLod(tDepth, uv, 0.0).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;

/** How much sky each point sees: corners, joints and the ground under the cars get darker. */
const OCCLUSION = /* glsl */ `
${DEPTH}
uniform float uScale;
void main() {
  float depth = textureLod(tDepth, vUv, 0.0).x;
  if (depth >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = place(vUv);
  vec3 left = p - place(vUv - vec2(uTexel.x, 0.0)), right = place(vUv + vec2(uTexel.x, 0.0)) - p;
  vec3 down = p - place(vUv - vec2(0.0, uTexel.y)), upper = place(vUv + vec2(0.0, uTexel.y)) - p;
  vec3 n = normalize(cross(abs(left.z) < abs(right.z) ? left : right, abs(down.z) < abs(upper.z) ? down : upper));
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float sum = 0.0;
  for (int ring = 0; ring < 2; ring++) {
    float radius = ring == 0 ? 0.45 : 1.9;
    float reach = min(radius * uScale / -p.z, 0.22);
    float part = 0.0;
    for (int i = 0; i < 9; i++) {
      float a = turn + float(i) * 2.399963; float r = sqrt((float(i) + 0.5) / 9.0) * reach;
      vec3 v = place(vUv + vec2(cos(a) * uTexel.x / uTexel.y, sin(a)) * r) - p;
      float d = length(v);
      part += max(0.0, dot(n, v) / (d + 0.0001) - 0.06) * smoothstep(1.0, 0.2, d / (radius * 1.3));
    }
    sum += part / 9.0 * (ring == 0 ? 1.0 : 1.15);
  }
  gl_FragColor = vec4(clamp(1.0 - sum * 1.55, 0.0, 1.0), 0.0, 0.0, 1.0);
}`;

const BLUR = /* glsl */ `
${DEPTH}
uniform sampler2D tRough;
uniform vec2 uWay;
void main() {
  float middle = away(vUv); float sum = 0.0; float total = 0.0;
  for (int i = -4; i <= 4; i++) {
    vec2 at = vUv + uWay * float(i);
    float w = exp(-float(i * i) * 0.09) * max(0.0, 1.0 - abs(away(at) - middle) / (0.04 * middle + 0.05));
    sum += textureLod(tRough, at, 0.0).x * w; total += w;
  }
  gl_FragColor = vec4(total > 0.0 ? sum / total : texture2D(tRough, vUv).x);
}`;

/** Joins the picture with its occlusion, the morning haze and the glow around the sun. */
const JOIN = /* glsl */ `
${DEPTH}
uniform sampler2D tScene;
uniform sampler2D tShade;
uniform vec3 uSunView;
uniform vec3 uHaze;
uniform vec3 uGlare;
uniform float uVeil;
void main() {
  vec3 color = texture2D(tScene, vUv).rgb;
  float depth = textureLod(tDepth, vUv, 0.0).x;
  if (depth < 1.0) {
    float shade = texture2D(tShade, vUv).x;
    float far = away(vUv);
    shade = mix(shade, 1.0, smoothstep(90.0, 220.0, far));
    // Light that bounces keeps the dark corners from turning grey.
    float bright = dot(color, vec3(0.3, 0.6, 0.1));
    color *= mix(vec3(1.0), mix(vec3(shade), pow(vec3(shade), vec3(0.86, 0.95, 1.05)), 0.7), mix(1.0, 0.55, smoothstep(0.3, 1.2, bright)));
    float haze = 1.0 - exp(-max(0.0, far - 60.0) * 0.0005);
    float toward = max(0.0, dot(normalize(place(vUv)), uSunView));
    color = mix(color, mix(uHaze, uGlare, pow(toward, 6.0)), haze * uVeil);
  }
  gl_FragColor = vec4(color, 1.0);
}`;

/** Draws the scene and lights what the shadow maps miss. */
export class ScenePass extends Pass {
  private readonly picture: THREE.WebGLRenderTarget;
  private readonly half = [0, 1].map(
    () => new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, depthBuffer: false }),
  );
  private readonly common = {
    tDepth: { value: null as THREE.Texture | null },
    uTexel: { value: new THREE.Vector2() },
    uInverse: { value: new THREE.Matrix4() },
    uRange: { value: new THREE.Vector2() },
  };
  private readonly rough = { value: null as THREE.Texture | null };
  private readonly way = { value: new THREE.Vector2() };
  private readonly scale = { value: 1 };
  private readonly sunView = { value: new THREE.Vector3() };
  private readonly air = {
    uHaze: { value: new THREE.Vector3() },
    uGlare: { value: new THREE.Vector3() },
    uVeil: { value: 0 },
  };
  private readonly shade: FullScreenQuad;
  private readonly blur: FullScreenQuad;
  private readonly join: FullScreenQuad;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    private readonly sun: THREE.Vector3,
  ) {
    super();
    this.needsSwap = false;
    this.picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.picture.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
    this.common.tDepth.value = this.picture.depthTexture;
    const quad = (fragmentShader: string, own: Record<string, THREE.IUniform>) =>
      new FullScreenQuad(
        new THREE.ShaderMaterial({
          vertexShader,
          fragmentShader,
          uniforms: { ...this.common, ...own },
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        }),
      );
    this.shade = quad(OCCLUSION, { uScale: this.scale });
    this.blur = quad(BLUR, { tRough: this.rough, uWay: this.way });
    this.join = quad(JOIN, {
      tScene: { value: this.picture.texture },
      tShade: { value: this.half[0].texture },
      uSunView: this.sunView,
      ...this.air,
    });
  }

  /** How far each point of the last picture was. */
  get depth(): THREE.Texture {
    return this.picture.depthTexture!;
  }

  /** Colour and thickness of the air between the camera and the mountains. */
  breathe({ haze, glare, veil }: Mood) {
    this.air.uHaze.value.set(...haze);
    this.air.uGlare.value.set(...glare);
    this.air.uVeil.value = veil;
  }

  /** Send every material to compile at once, for the kind of picture that this pass draws. */
  prepare(renderer: THREE.WebGLRenderer) {
    renderer.setRenderTarget(this.picture);
    renderer.compile(this.scene, this.camera);
    const own = new THREE.Scene();
    for (const { material } of [this.shade, this.blur, this.join]) {
      own.add(new THREE.Mesh(new THREE.PlaneGeometry(), material));
    }
    renderer.compile(own, this.camera);
    renderer.setRenderTarget(null);
  }

  override setSize(width: number, height: number) {
    this.picture.setSize(width, height);
    for (const target of this.half) target.setSize(width >> 1, height >> 1);
    this.common.uTexel.value.set(1 / width, 1 / height);
  }

  override render(
    renderer: THREE.WebGLRenderer,
    _write: THREE.WebGLRenderTarget,
    read: THREE.WebGLRenderTarget,
  ) {
    const { camera, common } = this;
    renderer.setRenderTarget(this.picture);
    renderer.clear();
    renderer.render(this.scene, camera);
    common.uInverse.value.copy(camera.projectionMatrixInverse);
    common.uRange.value.set(camera.near, camera.far);
    this.scale.value = 0.5 / Math.tan((camera.fov * Math.PI) / 360);
    this.sunView.value.copy(this.sun).transformDirection(camera.matrixWorldInverse);

    const [first, second] = this.half;
    const draw = (quad: FullScreenQuad, target: THREE.WebGLRenderTarget) => {
      renderer.setRenderTarget(target);
      quad.render(renderer);
    };
    draw(this.shade, first);
    const texel = common.uTexel.value;
    this.rough.value = first.texture;
    this.way.value.set(texel.x * 2, 0);
    draw(this.blur, second);
    this.rough.value = second.texture;
    this.way.value.set(0, texel.y * 2);
    draw(this.blur, first);
    draw(this.join, read);
  }

  override dispose() {
    this.picture.dispose();
    for (const target of this.half) target.dispose();
    for (const quad of [this.shade, this.blur, this.join]) quad.dispose();
  }
}
