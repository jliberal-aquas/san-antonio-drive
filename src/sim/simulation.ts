import type { World } from '../site/world';
import { Car, type Controls } from './car';
import { People } from './people';
import { Tracks } from './tracks';
import { Traffic } from './traffic';

const TICK = 1 / 120;

/** Everything that moves, advanced in fixed steps so that a drive is repeatable. */
export class Simulation {
  readonly car: Car;
  readonly traffic: Traffic;
  readonly people: People;
  readonly tracks: Tracks;
  controls: Controls = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  private pending = 0;

  constructor(readonly world: World) {
    this.car = new Car(world);
    this.traffic = new Traffic(world);
    this.people = new People(world);
    this.tracks = new Tracks(world);
  }

  start(place: string) {
    const { x, z, heading } = this.world.spawn(place);
    this.car.place(x, z, heading);
    this.traffic.reset(this.car);
    this.people.reset();
    this.tracks.clear();
  }

  advance(seconds: number) {
    this.pending += seconds;
    while (this.pending >= TICK) {
      this.pending -= TICK;
      this.tick(TICK);
    }
  }

  private tick(dt: number) {
    this.car.step(dt, this.controls);
    this.tracks.step(dt, this.car);
    this.traffic.step(dt, this.car);
    this.people.step(dt, this.car);
  }
}
