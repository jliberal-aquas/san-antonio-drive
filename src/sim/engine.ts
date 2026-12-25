import { clamp } from '../site/geometry';

const RATIOS = [3.1, 2.1, 1.55, 1.18, 0.94, 0.76];
const REVERSE = 3.1;
const FINAL = 3.7;
const WHEEL = 0.31;
const IDLE = 900;
/** Revolutions per minute at which the engine cuts the fuel. */
export const REDLINE = 7600;
/** Newton metres at each thousand revolutions, a turbocharged six of 300 kW. */
const TORQUE = [150, 240, 360, 430, 455, 455, 440, 395, 300];
const SHIFT = 0.12;

/** Petrol engine with a double-clutch gearbox of six speeds, automatic or by hand. */
export class Engine {
  rpm = IDLE;
  /** -1 in reverse, 1 to 6 forwards. */
  gear = 1;
  /** 0 with the pedal released, 1 at full power. */
  load = 0;
  /** The driver chooses the gear. */
  manual = false;
  private shifting = 0;
  private held = 0;
  private pace = 0;

  reset() {
    this.rpm = IDLE;
    this.gear = 1;
    this.load = this.shifting = this.held = this.pace = 0;
  }

  /** Change one gear up or down by hand. A gear that would break the engine does not enter. */
  shift(by: 1 | -1) {
    this.manual = true;
    const next = this.gear + by;
    if (this.gear < 1 || next < 1 || next > RATIOS.length) return;
    if (this.spin(next) < REDLINE) this.change(by);
  }

  /** Newtons at the driven wheels. */
  step(dt: number, speed: number, throttle: number, reversing: boolean): number {
    this.pace = Math.abs(speed);
    this.shifting = Math.max(0, this.shifting - dt);
    this.held += dt;
    if (reversing) this.gear = -1;
    else if (this.gear === -1) this.gear = 1;
    if (this.gear > 0 && this.shifting === 0 && !this.manual) {
      const up = 2700 + throttle * 4500;
      const down = 1250 + throttle * 2500;
      const { gear } = this;
      if (gear < RATIOS.length && this.spin(gear) > up && this.held > 0.35) this.change(1);
      else if (gear > 1 && this.spin(gear - 1) < up - 900 && this.spin(gear) < down)
        this.change(-1);
    }
    // The clutch slips when the car starts to move.
    const slip = this.pace < 9 ? IDLE + throttle * 3000 : IDLE;
    const spin = this.spin(this.gear);
    const target = clamp(Math.max(slip, spin), IDLE, REDLINE);
    this.rpm += (target - this.rpm) * (1 - Math.exp(-(this.shifting > 0 ? 24 : 18) * dt));
    const cut = this.shifting > 0 || spin > REDLINE;
    this.load += ((cut ? 0 : throttle) - this.load) * (1 - Math.exp(-20 * dt));
    const at = clamp(this.rpm / 1000, 0, TORQUE.length - 1.001);
    const low = Math.floor(at);
    const torque = TORQUE[low] + (TORQUE[low + 1] - TORQUE[low]) * (at - low);
    return (torque * this.load * this.ratio(this.gear) * 0.9) / WHEEL;
  }

  /** Revolutions that the road asks from the engine in a gear. */
  private spin(gear: number) {
    return (this.pace / WHEEL) * this.ratio(gear) * (30 / Math.PI);
  }

  private ratio(gear: number) {
    return (gear < 0 ? REVERSE : RATIOS[gear - 1]) * FINAL;
  }

  private change(by: number) {
    this.gear += by;
    this.shifting = SHIFT;
    this.held = 0;
  }
}
