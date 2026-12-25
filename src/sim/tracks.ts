import type { World } from '../site/world';
import { AXLES, type Car } from './car';

/** Metres between two points of a mark. */
const STEP = 0.22;
const MARKS = 4096;
const PUFFS = 640;
/** Seconds between two puffs of a wheel. */
const RHYTHM = 0.028;
/** Below this the tyres squeal, but leave nothing on the road. */
const QUIET = 0.35;

export type Mark = {
  /** Both ends of a short stripe on the road. */
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  /** Darkness, from 0 to 1. */
  strength: number;
};
export type Puff = {
  x: number;
  y: number;
  z: number;
  /** Metres per second with which the wheel throws it. */
  vx: number;
  vz: number;
  /** Second in which it was born. */
  born: number;
  strength: number;
};

/** What the tyres of my car leave behind when they slide: black stripes and smoke. */
export class Tracks {
  readonly marks: Mark[] = [];
  readonly puffs: Puff[] = [];
  /** How many there have been since the start. The lists keep the latest ones. */
  marked = 0;
  puffed = 0;
  time = 0;
  private readonly last: (readonly [number, number, number] | null)[] = [null, null, null, null];
  private readonly wait = [0, 0, 0, 0];

  constructor(private readonly world: World) {}

  clear() {
    this.last.fill(null);
  }

  step(dt: number, car: Car) {
    this.time += dt;
    const [ux, uz] = [Math.cos(car.heading), Math.sin(car.heading)];
    for (let wheel = 0; wheel < 4; wheel++) {
      const slide = car.skid[wheel < 2 ? 0 : 1];
      if (slide < QUIET) {
        this.last[wheel] = null;
        continue;
      }
      const along = wheel < 2 ? AXLES.front : -AXLES.rear;
      const across = wheel % 2 ? AXLES.track : -AXLES.track;
      const x = car.x + ux * along - uz * across;
      const z = car.z + uz * along + ux * across;
      const y = this.world.surface(x, z, car.y).height;
      const strength = (slide - QUIET) / (1 - QUIET);
      const last = this.last[wheel];
      const gone = last ? Math.hypot(x - last[0], z - last[2]) : 0;
      if (!last || gone > 3) this.last[wheel] = [x, y, z];
      else if (gone > STEP) {
        const here = [x, y, z] as const;
        this.marks[this.marked++ % MARKS] = { from: last, to: here, strength };
        this.last[wheel] = here;
      }
      this.wait[wheel] -= dt;
      if (this.wait[wheel] > 0 || strength < 0.2) continue;
      this.wait[wheel] = RHYTHM;
      // The smoke keeps some of the speed of the car.
      const vx = (ux * car.speed - uz * car.lateral) * 0.22;
      const vz = (uz * car.speed + ux * car.lateral) * 0.22;
      const born = this.time;
      this.puffs[this.puffed++ % PUFFS] = { x, y: y + 0.12, z, vx, vz, born, strength };
    }
  }
}

export const LIMITS = { marks: MARKS, puffs: PUFFS };
