import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/** Last touch, as in a film: crisp edges, warm light, cool shadow and a soft vignette. */
export function gradePass() {
  const pass = new ShaderPass(
    new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1, 1) } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uTexel;
        void main() {
          vec3 color = texture2D(tDiffuse, vUv).rgb;
          vec3 around = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb
            + texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
          color = clamp(color + (color - around * 0.25) * 0.32, 0.0, 1.0);
          float level = dot(color, vec3(0.2126, 0.7152, 0.0722));
          color = mix(vec3(level), color, 1.1);
          color += mix(vec3(-0.006, 0.0, 0.012), vec3(0.014, 0.006, -0.01), smoothstep(0.1, 0.75, level));
          color = mix(color, color * color * (3.0 - 2.0 * color), 0.18);
          vec2 q = vUv - 0.5;
          color *= 1.0 - smoothstep(0.28, 0.95, dot(q, q) * 2.0) * 0.3;
          gl_FragColor = vec4(color, 1.0);
        }`,
    }),
  );
  const resize = pass.setSize.bind(pass);
  pass.setSize = (width: number, height: number) => {
    resize(width, height);
    (pass.uniforms.uTexel.value as THREE.Vector2).set(1 / width, 1 / height);
  };
  return pass;
}
