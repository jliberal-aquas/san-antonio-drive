import * as THREE from 'three';

const STEP = 9;

/** What the player's car reflects: the street around it, drawn one side per frame. */
export class Surroundings {
  private readonly cube = new THREE.WebGLCubeRenderTarget(128, {
    type: THREE.HalfFloatType,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
  });
  private readonly eye = new THREE.CubeCamera(1.2, 420, this.cube);
  private readonly filter: THREE.PMREMGenerator;
  private ready: THREE.WebGLRenderTarget | null = null;
  private readonly seen = new THREE.Vector3(1e6, 0, 0);
  private face = 6;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly hidden: THREE.Object3D,
    private readonly use: (texture: THREE.Texture) => void,
  ) {
    this.filter = new THREE.PMREMGenerator(renderer);
  }

  /** The light changed: look around again. */
  forget() {
    this.seen.set(1e6, 0, 0);
  }

  update(place: THREE.Vector3) {
    if (this.face === 6) {
      if (this.seen.distanceTo(place) < STEP) return;
      this.seen.copy(place);
      this.eye.position.copy(place);
      this.eye.position.y += 1.1;
      this.eye.updateMatrixWorld(true);
      if (this.eye.coordinateSystem !== this.renderer.coordinateSystem) {
        this.eye.coordinateSystem = this.renderer.coordinateSystem;
        this.eye.updateCoordinateSystem();
      }
      this.face = 0;
    }
    const { renderer, scene } = this;
    const mapping = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    const shown = this.hidden.visible;
    this.hidden.visible = false;
    renderer.setRenderTarget(this.cube, this.face);
    renderer.clear();
    renderer.render(scene, this.eye.children[this.face] as THREE.PerspectiveCamera);
    this.hidden.visible = shown;
    renderer.setRenderTarget(null);
    renderer.toneMapping = mapping;
    this.face++;
    if (this.face === 6) {
      // Its type asks for a cube, but the generator returns and reuses a flat target.
      const again = this.ready as THREE.WebGLCubeRenderTarget | null;
      this.ready = this.filter.fromCubemap(this.cube.texture, again);
      this.use(this.ready.texture);
    }
  }
}
