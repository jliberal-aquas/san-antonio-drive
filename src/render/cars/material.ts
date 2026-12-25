import * as THREE from 'three';
import { shines } from '../light/hour';
import type { Livery } from './livery';

/**
 * Lacquer, glass, plastic, chrome and lamps in one material. The red channel of the
 * surface map says where the colour of each car goes and where the clear coat is.
 */
export function carMaterial(livery: Livery) {
  const { color, surface, relief, glow } = livery.maps;
  const material = shines(
    new THREE.MeshPhysicalMaterial({
      map: color,
      roughnessMap: surface,
      metalnessMap: surface,
      roughness: 1,
      metalness: 1,
      clearcoat: 1,
      clearcoatMap: surface,
      clearcoatRoughness: 0.04,
      bumpMap: relief,
      bumpScale: 0.028,
      emissiveMap: glow,
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      envMapIntensity: 1.25,
    }),
    5,
  );
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `float painted = texture2D(roughnessMap, vRoughnessMapUv).r;
        vec3 lacquer = vec3(1.0);
        #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
          lacquer *= vColor.rgb;
        #endif
        diffuseColor.rgb += lacquer * painted;`,
    );
  };
  material.customProgramCacheKey = () => 'car';
  return material;
}
