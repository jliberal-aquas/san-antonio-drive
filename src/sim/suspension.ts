import { clamp } from '../site/geometry';

/** Front left, front right, rear left, rear right. */
export type Corners = [number, number, number, number];

const GRAVITY = 9.81;
const SPRING = 36_000;
const BUMP = 2_500;
const REBOUND = 3_900;
const ANTI_ROLL = 12_000;
/** Compression at which the rubber stop starts to work, and its stiffness. */
const STOP = 0.09;
const STOP_SPRING = 160_000;
const DROOP = -0.11;
const PITCH_INERTIA = 1_450;
const ROLL_INERTIA = 520;
/** Height of the centre of mass over the road. */
const MASS_HEIGHT = 0.48;

/** Most that the body leans away from the road under it. A step never turns the car over. */
const LEAN = 0.35;

type Shape = { mass: number; front: number; rear: number; track: number };

/** Height and tilt of the plane that four points of the road make. */
export function plane([fl, fr, rl, rr]: Corners, { front, rear, track }: Omit<Shape, 'mass'>) {
  return {
    y: (fl + fr + rl + rr) / 4,
    pitch: Math.atan2((fl + fr - rl - rr) / 2, front + rear),
    roll: Math.atan2((fl + rl - fr - rr) / 2, track * 2),
  };
}

/** The body rides on four springs with dampers. Weight moves between them. */
export class Suspension {
  /** Height of the body when its springs are at rest, on world axes. */
  y = 0;
  pitch = 0;
  roll = 0;
  /** Compression from rest. Positive when the wheel goes into the body. */
  readonly travel: Corners = [0, 0, 0, 0];
  /** Newtons on each tyre. */
  readonly load: Corners = [0, 0, 0, 0];
  /** Tyres are round and soft: they do not feel a kerb as a step. */
  private readonly ground: Corners = [0, 0, 0, 0];
  private readonly corners: { along: number; across: number; share: number }[];
  private rise = 0;
  private pitchRate = 0;
  private rollRate = 0;

  constructor(private readonly shape: Shape) {
    const { mass, front, rear, track } = shape;
    const base = front + rear;
    this.corners = [
      { along: front, across: -track, share: rear },
      { along: front, across: track, share: rear },
      { along: -rear, across: -track, share: front },
      { along: -rear, across: track, share: front },
    ].map((corner) => ({ ...corner, share: (corner.share / base / 2) * mass * GRAVITY }));
  }

  get slope() {
    return plane(this.ground, this.shape).pitch;
  }

  /** Tilt of the road across the car. */
  private get camber() {
    return plane(this.ground, this.shape).roll;
  }

  rest(ground: Corners) {
    this.ground.splice(0, 4, ...ground);
    Object.assign(this, plane(ground, this.shape));
    this.rise = this.pitchRate = this.rollRate = 0;
    this.travel.fill(0);
    this.corners.forEach(({ share }, i) => (this.load[i] = share));
  }

  /** `forward` and `right` are the accelerations that the tyres give to the car. */
  step(dt: number, ground: Corners, pace: number, forward: number, right: number) {
    const { mass } = this.shape;
    const follow = 1 - Math.exp(-(22 + pace * 3.2) * dt);
    let lift = 0;
    let pitching = forward * mass * MASS_HEIGHT;
    let rolling = -right * mass * MASS_HEIGHT;
    const before: Corners = [...this.travel];
    this.corners.forEach(({ along, across }, i) => {
      const speed = (ground[i] - this.ground[i]) * follow;
      this.ground[i] += speed;
      const body = this.y + along * Math.sin(this.pitch) - across * Math.sin(this.roll);
      this.travel[i] = Math.max(DROOP, this.ground[i] - body);
    });
    this.corners.forEach(({ along, across, share }, i) => {
      const travel = this.travel[i];
      const speed = clamp((travel - before[i]) / dt, -3, 3);
      const twin = this.travel[i ^ 1];
      let force = share + SPRING * travel + (speed > 0 ? BUMP : REBOUND) * speed;
      force += ANTI_ROLL * (travel - twin);
      if (travel > STOP) force += STOP_SPRING * (travel - STOP);
      this.load[i] = travel <= DROOP ? 0 : Math.max(0, force);
      lift += this.load[i];
      pitching += this.load[i] * along;
      rolling -= this.load[i] * across;
    });
    this.rise += (lift / mass - GRAVITY) * dt;
    this.y += this.rise * dt;
    this.pitchRate += (pitching / PITCH_INERTIA) * dt;
    this.pitch += this.pitchRate * dt;
    this.rollRate += (rolling / ROLL_INERTIA) * dt;
    this.roll += this.rollRate * dt;
    const pitch = clamp(this.pitch, this.slope - LEAN, this.slope + LEAN);
    if (pitch !== this.pitch) this.pitchRate = 0;
    this.pitch = pitch;
    const roll = clamp(this.roll, this.camber - LEAN, this.camber + LEAN);
    if (roll !== this.roll) this.rollRate = 0;
    this.roll = roll;
    // Never let the body sink into the road.
    const mean = plane(this.ground, this.shape).y;
    if (this.y < mean - 0.13) {
      this.y = mean - 0.13;
      this.rise = Math.max(0, this.rise);
    }
  }
}
