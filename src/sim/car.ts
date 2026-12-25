import { clamp } from '../site/geometry';
import { HALF_WIDTH, type World } from '../site/world';
import { Engine } from './engine';
import { plane, Suspension, type Corners } from './suspension';
import { axle, BEST_SLIP, GRIP, hold, lock } from './tyres';

export type Controls = {
  throttle: number;
  brake: number;
  /** From -1, left, to 1, right. */
  steer: number;
  handbrake: boolean;
  /** The values come from sticks and triggers, which already move little by little. */
  analog?: boolean;
};

const GRAVITY = 9.81;
const FRONT = 1.2;
const REAR = 1.35;
const WHEELBASE = FRONT + REAR;
const TRACK = 0.75;
/** Where the wheels stand, from the middle of the car. */
export const AXLES = { front: FRONT, rear: REAR, track: TRACK };
const MASS = 1280;
const YAW_INERTIA = 1850;
/** Share of the engine that goes to the front wheels, and of the brakes. */
const PULL = 0.3;
const BITE = 0.62;
/** Most that the brakes ask, in metres per second squared: the tyres decide the rest. */
const BRAKES = 14;
/** The air presses the car down: newtons for each square metre per second. */
const DOWNFORCE = 0.9;
/** Below this speed the car just follows its front wheels. */
const CRAWL = 2;
/** From this drift angle on, the electronics let the driver play with the throttle. */
const DRIFT = 0.13;

/** A sports car: springs, gearbox, and tyres that share their grip between turning and pushing. */
export class Car {
  x = 0;
  z = 0;
  heading = 0;
  /** Metres per second along the car. Negative in reverse. */
  speed = 0;
  steer = 0;
  wheelTurn = 0;
  onDeck = false;
  /** 0 while the tyres hold, 1 in a full slide. */
  slide = 0;
  /** The same for each axle: front and rear. */
  readonly skid: [number, number] = [0, 0];
  /** Strength of the last contact in metres per second. It fades in a moment. */
  impact = 0;
  readonly engine = new Engine();
  readonly suspension = new Suspension({ mass: MASS, front: FRONT, rear: REAR, track: TRACK });
  /** Metres per second to the right. */
  lateral = 0;
  private yawRate = 0;
  private throttle = 0;
  private brake = 0;
  /** The steering wheel, from -1 to 1. */
  private wheel = 0;

  constructor(private readonly world: World) {}

  get y() {
    return this.suspension.y;
  }
  get pitch() {
    return this.suspension.pitch;
  }
  get roll() {
    return this.suspension.roll;
  }
  /** The road under the car: it stays still while the body leans on its springs. */
  get road() {
    return plane(this.ground(), { front: FRONT, rear: REAR, track: TRACK });
  }
  /** Angle between where the car looks and where it goes. */
  get drift() {
    return Math.abs(this.speed) > 4 ? Math.atan2(this.lateral, Math.abs(this.speed)) : 0;
  }

  /** Put the car down on the highest level of a place. */
  place(x: number, z: number, heading: number) {
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.speed = this.lateral = this.yawRate = this.steer = this.wheel = 0;
    this.throttle = this.brake = this.slide = this.impact = 0;
    this.skid.fill(0);
    this.engine.reset();
    this.suspension.y = this.world.surface(x, z, Infinity).height;
    this.suspension.rest(this.ground());
  }

  step(dt: number, controls: Controls) {
    const pace = Math.abs(this.speed);
    this.impact *= Math.exp(-7 * dt);
    this.press(dt, controls);

    const reversing = controls.brake > 0 && this.speed < 0.4 && controls.throttle === 0;
    const forwards = controls.throttle > 0 && this.speed > -0.4;
    let pedal = forwards ? this.throttle : 0;
    if (reversing) pedal = this.speed > -8 ? this.brake * 0.5 : 0;
    const push = this.engine.step(dt, this.speed, pedal, reversing || this.speed < -0.4);
    let braking = reversing ? 0 : this.brake * BRAKES;
    if (controls.throttle > 0 && this.speed <= -0.4) braking = BRAKES;

    const pull = this.move(dt, reversing ? -push : push, braking, pedal, controls.handbrake);
    const [ux, uz] = [Math.cos(this.heading), Math.sin(this.heading)];
    this.x += (ux * this.speed - uz * this.lateral) * dt;
    this.z += (uz * this.speed + ux * this.lateral) * dt;
    this.wheelTurn += (this.speed / 0.31) * dt;
    this.stayInside();
    this.suspension.step(dt, this.ground(), pace, pull.forward, pull.right);
  }

  /** A key is all or nothing: the pedals and the steering wheel take a moment to follow it. */
  private press(dt: number, controls: Controls) {
    const pace = Math.abs(this.speed);
    const follow = (now: number, goal: number, down: number, up: number) =>
      now + clamp(goal - now, -up * dt, down * dt);
    this.throttle = follow(this.throttle, controls.throttle, 6, 10);
    this.brake = follow(this.brake, controls.brake, 7, 12);
    const goal = clamp(controls.steer, -1, 1);
    const returning = Math.abs(goal) < Math.abs(this.wheel) || goal * this.wheel < 0;
    const hands = controls.analog ? 14 : (returning ? 8 : 4.6) / (1 + pace / 25);
    this.wheel += clamp(goal - this.wheel, -hands * dt, hands * dt);
    // The first half of the turn is gentle, to correct without zigzags.
    const turn = this.wheel * (0.75 + 0.25 * Math.abs(this.wheel));
    // The driver turns into the slide, once there is one.
    const away = Math.sign(this.drift) * clamp(Math.abs(this.drift) - 0.06, 0, 0.5);
    const against = away * Math.sign(this.speed) * 0.9;
    this.steer = clamp(turn * lock(pace, WHEELBASE) + against, -0.72, 0.72);
  }

  /** Everything that the four tyres do. Returns the accelerations that the springs feel. */
  private move(dt: number, push: number, braking: number, pedal: number, handbrake: boolean) {
    const pace = Math.abs(this.speed);
    const way = Math.sign(this.speed) || 1;
    const { load } = this.suspension;
    const usual = (MASS * GRAVITY) / WHEELBASE / 2;
    const air = (DOWNFORCE * pace * pace) / 2;
    const firm = GRIP * air;
    const front = hold([load[0], load[1]], usual * REAR, GRIP) + firm;
    const rear = hold([load[2], load[3]], usual * FRONT, GRIP * 1.07) + firm;
    const loose = Math.max(this.lateral, -this.lateral) > 0.5 && Math.abs(this.drift) > DRIFT;

    // Brakes that never lock, and power that never spins the wheels unless the car is drifting.
    const stop = MASS * braking;
    const brakes = [Math.min(stop * BITE, front * 0.96), Math.min(stop * (1 - BITE), rear * 0.86)];
    if (handbrake) brakes[1] = rear * 0.62;
    // Straight on it is one more brake; in a bend it only lets the tail go.
    if (handbrake && !loose && Math.abs(this.wheel) < 0.15)
      brakes[0] = Math.max(brakes[0], front * 0.68);
    const traction = loose || handbrake ? 1.25 : 0.9;
    const power = [
      clamp(push * PULL, -front * 0.8, front * 0.8),
      clamp(push * (1 - PULL), -rear * traction, rear * traction),
    ];
    const slips = [
      Math.atan2(this.lateral + FRONT * this.yawRate, Math.max(pace, CRAWL)) - this.steer * way,
      Math.atan2(this.lateral - REAR * this.yawRate, Math.max(pace, CRAWL)),
    ];
    const moving = pace > 0.3 ? way : 0;
    const nose = axle(front, slips[0], power[0] - brakes[0] * moving);
    const tail = axle(rear * (handbrake ? 0.6 : 1), slips[1], power[1] - brakes[1] * moving);

    const coasting = pedal === 0 ? 0.25 + this.engine.rpm * 0.0001 : 0;
    // Once it stands still, it stays there until somebody touches a pedal, also on a slope.
    const parked = pedal === 0 && pace < 0.5 ? 6 : 0;
    const resistance = 0.13 + parked + coasting + 0.00042 * pace * pace;
    const drive = (power[0] + power[1]) / MASS;
    const slowing = Math.min(braking > 0 || handbrake ? 40 : 0, (brakes[0] + brakes[1]) / MASS);
    const before = this.speed;
    // The front wheels also push back when they are turned.
    const drag = pace > CRAWL ? (nose.across * Math.sin(this.steer)) / MASS : 0;
    const swing = pace > CRAWL ? this.lateral * this.yawRate : 0;
    this.speed += (drive - drag + swing - GRAVITY * Math.sin(this.suspension.slope)) * dt;
    const most = (slowing + resistance) * dt;
    const lost = clamp(this.speed, -most, most);
    this.speed -= lost;
    const forward = pace > 0.05 || drive !== 0 ? drive - lost / dt : (this.speed - before) / dt;

    const right = this.turn(dt, nose.across * Math.cos(this.steer), tail.across, loose, handbrake);
    this.feel(dt, slips, [nose.spin, tail.spin], handbrake, braking);
    this.heading += this.yawRate * dt;
    return { forward, right };
  }

  private turn(dt: number, front: number, rear: number, loose: boolean, handbrake: boolean) {
    const pace = Math.abs(this.speed);
    const rolling = clamp((pace - CRAWL) / 2, 0, 1);
    const right = (front + rear) / MASS;
    if (rolling > 0) {
      this.lateral += (right - this.yawRate * this.speed) * dt;
      this.yawRate += ((front * FRONT - rear * REAR) / YAW_INERTIA) * dt;
      // The electronics calm the nose, never the bend itself. They let go in a drift.
      const calm = handbrake ? 0.2 : loose ? 1.3 : 8;
      this.yawRate += (right / this.speed - this.yawRate) * (1 - Math.exp(-calm * dt));
    }
    if (rolling === 1) return right;
    // Parking: the car follows its front wheels, without slides.
    const yaw = (this.speed * Math.tan(this.steer)) / WHEELBASE;
    const ease = (1 - Math.exp(-14 * dt)) * (1 - rolling);
    this.yawRate += (yaw - this.yawRate) * ease;
    this.lateral += (yaw * REAR * 0.2 - this.lateral) * ease;
    return right * rolling + yaw * this.speed * (1 - rolling);
  }

  /** How much each axle slides, for the smoke, the marks and the screech. */
  private feel(
    dt: number,
    slips: readonly number[],
    spins: readonly number[],
    handbrake: boolean,
    braking: number,
  ) {
    const pace = Math.abs(this.speed);
    for (const i of [0, 1]) {
      let goal =
        clamp((Math.abs(slips[i]) - BEST_SLIP * 0.85) / 0.14, 0, 1) * clamp(pace - 2, 0, 1);
      goal = Math.max(goal, clamp(spins[i] * 3, 0, 1));
      if (i === 1 && handbrake && pace > 2) goal = Math.max(goal, 0.6);
      if (braking > BRAKES * 0.9 && pace > 7) goal = Math.max(goal, 0.25);
      this.skid[i] += (goal - this.skid[i]) * (1 - Math.exp(-14 * dt));
    }
    this.slide = Math.max(this.skid[0], this.skid[1]);
  }

  private stayInside() {
    for (const offset of [1.25, -1.25]) {
      const [ux, uz] = [Math.cos(this.heading), Math.sin(this.heading)];
      const push = this.world.limit(this.x + ux * offset, this.z + uz * offset, this.y, HALF_WIDTH);
      if (push) this.shove(push.x, push.z, offset);
    }
  }

  /** Move out of an obstacle and lose the speed that went into it. */
  shove(dx: number, dz: number, offset = 0) {
    const size = Math.hypot(dx, dz);
    if (size < 1e-6) return;
    this.x += dx;
    this.z += dz;
    const [nx, nz] = [dx / size, dz / size];
    const [ux, uz] = [Math.cos(this.heading), Math.sin(this.heading)];
    const into =
      (ux * this.speed - uz * this.lateral) * nx + (uz * this.speed + ux * this.lateral) * nz;
    if (into >= 0) return;
    this.impact = Math.max(this.impact, -into);
    const change = -into * 1.15;
    this.speed += change * (nx * ux + nz * uz);
    this.speed *= 0.995;
    this.lateral += change * (-nx * uz + nz * ux);
    this.yawRate += clamp((offset * change * (-nx * uz + nz * ux)) / 3.5, -0.5, 0.5);
  }

  /** Height of the road under each wheel, with the grain that the springs feel. */
  private ground(): Corners {
    const [ux, uz] = [Math.cos(this.heading), Math.sin(this.heading)];
    let decks = 0;
    const wheel = (along: number, across: number) => {
      const x = this.x + ux * along - uz * across;
      const z = this.z + uz * along + ux * across;
      const { height, deck } = this.world.surface(x, z, this.y);
      if (deck) decks++;
      const grain = Math.sin(x * 1.9 + z * 0.7) * Math.sin(z * 2.3 - x * 0.4);
      return height + grain * 0.0035;
    };
    const wheels: Corners = [
      wheel(FRONT, -TRACK),
      wheel(FRONT, TRACK),
      wheel(-REAR, -TRACK),
      wheel(-REAR, TRACK),
    ];
    this.onDeck = decks > 2;
    return wheels;
  }
}
