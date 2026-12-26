import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Simulation } from '../sim/simulation';
import { setCarDetail } from './cars/car-parts';
import { buildCity } from './city/city-view';
import { Crowd } from './crowd';
import { Fleet, PAINTS } from './fleet';
import { buildFarLand } from './far-land';
import { buildGround } from './ground-view';
import { buildOpsGate } from './ops-gate-view';
import { buildOverpass } from './overpass-view';
import { PlayerView } from './player-view';
import { Registry } from './registry';
import { buildRoadblocks } from './roadblock-view';
import type { SportsCar } from './sports-car';
import { SkyLight } from './sky';
import { buildLawn, trimLawn } from './street/lawn';
import { breeze } from './street/plants';
import { buildStreet } from './street/street-view';
import { gradePass } from './light/grade-pass';
import { glow, HOURS, MOODS, shine, SUN, type Hour } from './light/hour';
import { Effects } from './effects';
import { Lamps, streetLamps } from './light/lamps';
import { MotionPass } from './light/motion-pass';
import { ScenePass } from './light/scene-pass';
import { Surroundings } from './light/surroundings';
import { restBaker, setBaker } from './materials/bake';

export type Quality = 'low' | 'high';

/** Draws the simulation. It never changes it. */
export class View {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.12, 2600);
  readonly renderer: THREE.WebGLRenderer;
  readonly player: PlayerView;
  readonly registry = new Registry();
  private readonly composer: EffectComposer | null = null;
  private readonly sky: SkyLight;
  private readonly surroundings: Surroundings | null = null;
  private readonly picture: ScenePass | null = null;
  private readonly bloom: UnrealBloomPass | null = null;
  private readonly lamps: Lamps;
  private readonly effects: Effects;
  hour: Hour = 'day';
  /** Fixed camera (position and target), only for development views. */
  free: number[] | null = null;
  private readonly fleet: Fleet;
  private readonly crowd: Crowd;
  private readonly lawn: THREE.Group | null = null;

  constructor(
    private readonly simulation: Simulation,
    canvas: HTMLCanvasElement,
    quality: Quality,
    sportsCar: SportsCar,
  ) {
    const high = quality === 'high';
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !high,
      powerPreference: 'high-performance',
    });
    const { renderer, scene, camera } = this;
    renderer.setPixelRatio(high ? Math.min(window.devicePixelRatio, 1.5) : 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = high;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    setBaker(renderer, !high);
    setCarDetail(!high);

    this.sky = new SkyLight(scene, camera, renderer, high);
    this.player = new PlayerView(camera, sportsCar);
    const { world } = simulation;
    const ground = buildGround(world);
    scene.add(
      ground.group,
      buildFarLand(world, this.registry),
      buildOverpass(world, this.registry),
      buildOpsGate(world, this.registry),
      buildRoadblocks(world, this.registry),
      this.player.object,
    );

    const city = buildCity(world, this.registry);
    city.name = 'buildings';
    scene.add(city);
    scene.add(buildStreet(world, this.registry));
    if (high) {
      const drives = ['driveway', 'forecourt'].flatMap((kind) =>
        this.registry.list(kind).map(({ outline }) => outline!),
      );
      this.lawn = buildLawn(world, [...drives, ...ground.raised]);
      scene.add(this.lawn);
    }
    const { vehicles } = simulation.traffic;
    this.fleet = new Fleet(
      vehicles.map(({ kind, color }) => ({
        shape: kind,
        color: kind === 'bus' ? 0xeceae2 : PAINTS[color % PAINTS.length],
      })),
      true,
    );
    this.crowd = new Crowd(simulation.people.everyone);
    this.fleet.group.name = 'traffic';
    this.crowd.group.name = 'people';
    scene.add(this.fleet.group, this.crowd.group);

    this.lamps = new Lamps(world, streetLamps(this.registry));
    this.effects = new Effects(simulation.tracks);
    scene.add(this.lamps.halos, this.effects.group);

    if (high) {
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
      this.composer = new EffectComposer(renderer, target);
      this.picture = new ScenePass(scene, camera, SUN);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.6, 1.1);
      this.composer.addPass(this.picture);
      this.composer.addPass(new MotionPass(camera, this.player.object, this.picture.depth));
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.composer.addPass(new SMAAPass());
      this.composer.addPass(gradePass());
      this.surroundings = new Surroundings(renderer, scene, this.player.object, (texture) =>
        this.player.reflect(texture),
      );
    }
    restBaker();
    this.sky.attach();
    this.setHour('day');
    if (this.picture) this.picture.prepare(renderer);
    else renderer.compile(scene, camera);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** Daylight, sunset or night. */
  setHour(hour: Hour) {
    const mood = MOODS[hour];
    if (hour !== this.hour) this.sky.set(hour);
    this.hour = hour;
    glow.value = mood.lamps;
    shine(this.scene, mood.lamps);
    this.lamps.halos.visible = mood.lamps > 0;
    this.effects.light(mood.smoke);
    this.picture?.breathe(mood);
    if (this.bloom) this.bloom.strength = mood.bloom;
    this.surroundings?.forget();
  }

  nextHour() {
    this.setHour(HOURS[(HOURS.indexOf(this.hour) + 1) % HOURS.length]);
  }

  private resize() {
    const [width, height] = [window.innerWidth, window.innerHeight];
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(width, height);
    this.sky.resize();
  }

  draw(dt: number) {
    breeze.value += dt;
    const { car, controls } = this.simulation;
    const braking = (controls.brake > 0 && car.speed > -0.2) || controls.handbrake;
    this.player.update(car, braking, dt);
    this.effects.update();
    this.lamps.update(this.simulation, braking);
    this.simulation.traffic.vehicles.forEach(({ x, y, z, heading, pitch, wheelTurn }, i) =>
      this.fleet.place(i, x, y, z, heading, pitch, 0, wheelTurn),
    );
    this.fleet.commit();
    this.crowd.update();
    if (this.free) {
      this.camera.position.fromArray(this.free);
      this.camera.lookAt(this.free[3], this.free[4], this.free[5]);
      this.camera.fov = 55;
      this.camera.updateProjectionMatrix();
    }
    if (this.lawn) trimLawn(this.lawn, this.camera.position);
    this.sky.update(this.player.object.position);
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    this.surroundings?.update(this.player.object.position);
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
