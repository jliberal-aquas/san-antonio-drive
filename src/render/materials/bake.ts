import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { forgetScans, scan, SCANS } from './scans';

/** `map` keeps the height in its alpha; `detail` the slopes, the roughness and the hollows. */
export type Maps = { map: THREE.Texture; detail: THREE.Texture };

let renderer: THREE.WebGLRenderer | null = null;
let small = false;
const cache = new Map<string, Maps>();

export function setBaker(owner: THREE.WebGLRenderer, reduced: boolean) {
  renderer = owner;
  small = reduced;
  cache.clear();
}

/** Give back the memory that only the preparation needs. */
export const restBaker = forgetScans;

/** The files have three channels: the fourth comes from how dark each point is. */
const painter = new THREE.ShaderMaterial({
  depthTest: false,
  uniforms: {
    tColor: { value: null as THREE.Texture | null },
    tDetail: { value: null as THREE.Texture | null },
    uDetail: { value: false },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tColor; uniform sampler2D tDetail; uniform bool uDetail;
    float light(vec3 c) { return sqrt(dot(c, vec3(0.3, 0.6, 0.1))); }
    void main() {
      vec3 color = texture2D(tColor, vUv).rgb;
      float own = light(color), around = light(textureLod(tColor, vUv, 5.0).rgb);
      float height = clamp(0.5 + (own - around) * 1.6, 0.0, 1.0);
      if (!uDetail) { gl_FragColor = vec4(color, height); return; }
      gl_FragColor = vec4(texture2D(tDetail, vUv).rgb, smoothstep(-0.1, 0.5, height));
    }`,
});

export function maps(name: string): Maps {
  const known = cache.get(name);
  if (known) return known;
  if (!(name in SCANS)) throw new Error(`Unknown texture: ${name}`);
  if (!renderer) throw new Error('Call setBaker before asking for textures');
  const color = scan(name, 'color');
  const size = small ? 256 : (color.image as HTMLImageElement).width;
  painter.uniforms.tColor.value = color;
  painter.uniforms.tDetail.value = scan(name, 'detail');
  const before = renderer.getRenderTarget();
  const quad = new FullScreenQuad(painter);
  const [map, detail] = [false, true].map((second) => {
    const target = new THREE.WebGLRenderTarget(size, size, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      anisotropy: renderer!.capabilities.getMaxAnisotropy(),
    });
    if (!second) target.texture.colorSpace = THREE.SRGBColorSpace;
    painter.uniforms.uDetail.value = second;
    renderer!.setRenderTarget(target);
    quad.render(renderer!);
    return target.texture;
  });
  quad.dispose();
  renderer.setRenderTarget(before);
  const result = { map, detail };
  cache.set(name, result);
  return result;
}
