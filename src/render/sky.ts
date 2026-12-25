import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { bakeSky } from './light/clouds';
import { MOODS, SUN, type Hour } from './light/hour';
import { receiveLamps } from './light/lamps';

const vertex = `
varying vec3 vDirection;
void main() {
  vDirection = position;
  vec4 place = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
  gl_Position = place.xyww;
}`;

/** The baked sky, with a sun as bright as the real one. */
const fragment = `
varying vec3 vDirection;
uniform vec3 uSun;
uniform samplerCube uSky;
uniform vec3 uDisk;
void main() {
  vec3 dir = normalize(vDirection);
  vec3 color = textureCube(uSky, vec3(-dir.x, dir.yz)).rgb;
  float sun = max(dot(dir, uSun), 0.0);
  color += uDisk * smoothstep(0.99935, 0.9998, sun);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class SkyLight {
  private readonly csm: CSM | null;
  private readonly simple: THREE.DirectionalLight | null = null;
  private readonly dome: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly bounce = new THREE.HemisphereLight(0xbfd4ea, 0x8a8068);
  private readonly fog = new THREE.FogExp2(0);

  constructor(
    private readonly scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly detailed: boolean,
  ) {
    const uniforms = {
      uSun: { value: SUN },
      uSky: { value: null },
      uDisk: { value: MOODS.day.disk },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(10, 48, 32),
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1;
    scene.add(this.dome, this.bounce);
    scene.fog = this.fog;

    if (detailed) {
      this.csm = new CSM({
        maxFar: 340,
        cascades: 3,
        mode: 'practical',
        parent: scene,
        shadowMapSize: 2048,
        lightDirection: SUN.clone().negate(),
        lightFar: 1600,
        lightMargin: 420,
        camera,
      });
      this.csm.fade = true;
      // Each cascade has larger points than the one before: without more room, slopes get stripes.
      this.csm.lights.forEach(({ shadow }, i) => {
        shadow.bias = -0.00012 * (1 + i);
        shadow.normalBias = [0.04, 0.16, 0.5][i];
        // The first one holds what is near the eye, where a coarse edge looks like a saw.
        if (i === 0) shadow.mapSize.setScalar(4096);
        shadow.radius = [2.2, 1.6, 1][i];
        shadow.autoUpdate = false;
      });
    } else {
      this.csm = null;
      this.simple = new THREE.DirectionalLight();
      scene.add(this.simple, this.simple.target);
    }
    this.set('day');
  }

  /** Paint the sky of an hour and give its light to everything. */
  set(hour: Hour) {
    const { renderer, scene, detailed, csm } = this;
    const mood = MOODS[hour];
    SUN.set(...mood.toward).normalize();
    const { uniforms } = this.dome.material;
    (uniforms.uSky.value as THREE.Texture | null)?.dispose();
    uniforms.uSky.value = bakeSky(renderer, SUN, mood, detailed);
    uniforms.uDisk.value = mood.disk;

    const studio = new THREE.Scene();
    studio.add(this.dome.clone());
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment?.dispose();
    scene.environment = pmrem.fromScene(studio, 0.01, 0.1, 100).texture;
    scene.environmentIntensity = mood.sky;
    pmrem.dispose();
    // Light bounced by the ground and the walls, which the sky alone does not give.
    this.bounce.intensity = mood.bounce * (detailed ? 1 : 1.6);
    this.fog.color.set(mood.fog);
    this.fog.density = mood.thickness * (detailed ? 1 : 2);
    renderer.toneMappingExposure = mood.exposure * (detailed ? 1 : 0.9);
    csm?.lightDirection.copy(SUN).negate();
    for (const light of csm?.lights ?? [this.simple!]) {
      light.color.set(mood.light);
      light.intensity = mood.strength * (detailed ? 1 : 0.88);
    }
  }

  /** Call once after the scene is complete: every material must know the shadow cascades. */
  attach() {
    const seen = new Set<THREE.Material>();
    this.scene.traverse((object) => {
      const { material } = object as THREE.Mesh;
      if (object instanceof THREE.InstancedMesh)
        object.customDepthMaterial = instancedDepth(object);
      for (const item of Array.isArray(material) ? material : [material]) {
        if (!item || seen.has(item) || !(item instanceof THREE.MeshStandardMaterial)) continue;
        seen.add(item);
        const own = item.onBeforeCompile;
        this.csm?.setupMaterial(item);
        const cascades = item.onBeforeCompile;
        item.onBeforeCompile = (shader, renderer) => {
          own.call(item, shader, renderer);
          if (this.csm) cascades.call(item, shader, renderer);
          receiveLamps(shader);
        };
      }
    });
  }

  private frame = 0;

  update(focus: THREE.Vector3) {
    this.csm?.update();
    // The nearest shadows are drawn in every frame; the others take turns.
    this.csm?.lights.forEach(({ shadow }, i) => {
      shadow.needsUpdate = i === 0 || this.frame % 2 === i - 1;
    });
    this.frame++;
    if (this.simple) {
      this.simple.target.position.copy(focus);
      this.simple.position.copy(focus).addScaledVector(SUN, 200);
    }
  }

  resize() {
    this.csm?.updateFrustums();
  }
}

const depths = new Map<THREE.Texture | null, THREE.MeshDepthMaterial>();

/**
 * Three.js rebuilds its shadow program whenever one material alternates between
 * single and instanced meshes, so the instanced ones get their own.
 */
function instancedDepth(mesh: THREE.InstancedMesh): THREE.MeshDepthMaterial {
  const { map, alphaTest, side } = mesh.material as THREE.MeshStandardMaterial;
  const cut = alphaTest > 0 ? map : null;
  let material = depths.get(cut);
  if (!material) {
    material = new THREE.MeshDepthMaterial({ map: cut, alphaTest, side });
    depths.set(cut, material);
  }
  return material;
}
