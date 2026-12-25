import * as THREE from 'three';
import type { Car } from '../sim/car';
import { REDLINE } from '../sim/engine';
import { glow } from './light/hour';
import { contactShadow } from './cars/contact';
import type { SportsCar } from './sports-car';

/** Radius for which the simulation counts the turns of the wheels. */
const WHEEL = 0.31;

export type CameraMode = 'chase' | 'hood' | 'cabin';

/** The player's car and the camera that follows it. */
export class PlayerView {
  readonly object = new THREE.Group();
  mode: CameraMode = 'chase';
  private readonly pivots: THREE.Group[] = [];
  private readonly shade = contactShadow({ shell: 3.95, width: 1.9 });
  private readonly eye = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly tilt = new THREE.Euler();
  private readonly turn = new THREE.Quaternion();
  private settled = false;
  private yaw = 0;
  private height = 0;
  private back = 0;
  private pace = 0;
  private time = 0;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly model: SportsCar,
  ) {
    this.object.name = 'my-car';
    this.object.add(model.body, this.shade);
    const wheels = new THREE.Group();
    wheels.name = 'my-wheels';
    this.object.add(wheels);
    for (const { hub, still, spin } of model.wheels) {
      const pivot = new THREE.Group();
      pivot.position.copy(hub);
      pivot.add(still, spin);
      this.pivots.push(pivot);
      wheels.add(pivot);
    }
  }

  nextCamera() {
    const modes: CameraMode[] = ['chase', 'cabin', 'hood'];
    this.mode = modes[(modes.indexOf(this.mode) + 1) % modes.length];
    this.settled = false;
  }

  /** What the paint, the glass and the chrome mirror. */
  reflect(texture: THREE.Texture) {
    for (const material of this.model.materials) material.envMap = texture;
  }

  update(car: Car, braking: boolean, dt: number) {
    const { object } = this;
    object.position.set(car.x, car.y, car.z);
    object.rotation.set(car.roll, -car.heading, car.pitch, 'YZX');
    this.lay(car);
    this.model.wheels.forEach(({ hub, radius, spin }, corner) => {
      const pivot = this.pivots[corner];
      pivot.rotation.y = corner < 2 ? -car.steer : 0;
      pivot.position.y = hub.y + car.suspension.travel[corner];
      spin.rotation.z = (-car.wheelTurn * WHEEL) / radius;
    });
    this.model.brake.emissiveIntensity = braking ? 9 : 1.4 + glow.value * 1.8;
    if (this.mode === 'cabin') this.model.show(Math.abs(car.speed) * 3.6, car.engine.rpm / REDLINE);
    this.model.steering.rotation.y = -car.steer * 5;
    // Seen from the seat, the tint of the glass would darken the whole street.
    this.model.glass.opacity = this.mode === 'cabin' ? 0.07 : 0.42;
    object.updateMatrixWorld();
    this.follow(car, dt);
  }

  /** The shade lies on the road. Tied to the body, it sank under the asphalt when the car squatted. */
  private lay({ x, z, heading, road }: Car) {
    const { object, shade } = this;
    object.updateMatrixWorld();
    shade.position.set(x, road.y, z);
    object.worldToLocal(shade.position);
    shade.quaternion
      .setFromEuler(this.tilt.set(road.roll, -heading, road.pitch, 'YZX'))
      .premultiply(this.turn.copy(object.quaternion).invert());
  }

  private follow(car: Car, dt: number) {
    const { camera } = this;
    if (this.mode !== 'chase') {
      const seat = this.mode === 'cabin' ? [-0.06, 0.895, 0] : [0.95, 0.985, 0];
      camera.position.set(seat[0], seat[1], seat[2]).applyMatrix4(this.object.matrixWorld);
      this.aim
        .set(seat[0] + 10, seat[1] - (this.mode === 'cabin' ? 0.9 : 0.55), seat[2])
        .applyMatrix4(this.object.matrixWorld);
      camera.up.set(0, 1, 0);
      camera.lookAt(this.aim);
      this.shake(car, dt);
      return;
    }
    // Taken to another place: the camera goes at once.
    if (Math.hypot(this.eye.x - car.x, this.eye.z - car.z) > 15) this.settled = false;
    const ease = (rate: number) => (this.settled ? 1 - Math.exp(-rate * dt) : 1);
    const pace = Math.abs(car.speed);
    // Look where the car goes, which in a drift is not where its nose points.
    const into = car.steer * Math.min(0.35, pace * 0.02);
    const goal = car.heading + THREE.MathUtils.clamp(car.drift * 0.7, -0.5, 0.5) + into;
    this.yaw += Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw)) * ease(6);
    const gain = dt > 0 && this.settled ? (car.speed - this.pace) / dt : 0;
    this.pace = car.speed;
    this.back += (THREE.MathUtils.clamp(gain * 0.09, -0.7, 0.8) - this.back) * ease(3);
    this.height += (car.y - this.height) * ease(12);
    const distance = 5.7 + Math.min(0.9, pace * 0.025) + this.back;
    this.eye.set(
      car.x - Math.cos(this.yaw) * distance,
      this.height + 1.72 - Math.sin(car.suspension.slope) * distance * 0.75,
      car.z - Math.sin(this.yaw) * distance,
    );
    this.settled = true;
    camera.position.copy(this.eye);
    this.aim.set(
      car.x + Math.cos(this.yaw) * 5,
      this.height + 0.85 + Math.sin(car.suspension.slope) * 4,
      car.z + Math.sin(this.yaw) * 5,
    );
    camera.lookAt(this.aim);
    this.shake(car, dt);
  }

  /** Speed opens the view; bumps and blows move it a little. */
  private shake(car: Car, dt: number) {
    const { camera } = this;
    this.time += dt;
    const pace = Math.abs(car.speed);
    const amount = 0.0009 * Math.min(1, pace / 50) ** 2 + car.impact * 0.0022 + car.slide * 0.0008;
    camera.rotateX(Math.sin(this.time * 41) * amount);
    camera.rotateZ(Math.sin(this.time * 33 + 1) * amount);
    const wide = (this.mode === 'chase' ? 52 : 55) + Math.min(20, pace * 0.4);
    if (Math.abs(camera.fov - wide) < 0.02) return;
    camera.fov += (wide - camera.fov) * (1 - Math.exp(-4 * dt));
    camera.updateProjectionMatrix();
  }
}
