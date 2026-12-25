import { clamp } from '../site/geometry';

const GRAVITY = 9.81;
/** Share of the weight that a warm tyre holds on dry asphalt. */
export const GRIP = 1.22;
/** Slip angle, in radians, at which a tyre gives the most. Beyond it the car slides. */
export const BEST_SLIP = 0.12;
const SHAPE = 1.5;
const RISE = Math.tan(Math.PI / (2 * SHAPE)) / BEST_SLIP;

/** Side force for a slip angle, as a share of the most that the tyre gives. */
export const bite = (slip: number) => Math.sin(SHAPE * Math.atan(RISE * slip));

export type Axle = {
  /** Newtons along the car and across it. */
  along: number;
  across: number;
  /** How far the pedals ask for more than the tyres can give: 0 while they roll. */
  spin: number;
};

/** Most that two tyres hold. A loaded tyre holds more, but not in proportion. */
export function hold(loads: readonly [number, number], usual: number, grip: number): number {
  return loads.reduce(
    (sum, load) => sum + grip * load * clamp(1.1 - (0.1 * load) / usual, 0.82, 1.08),
    0,
  );
}

/**
 * What an axle gives when it pushes or brakes and turns at the same time: the grip is
 * shared, so a wheel at full power hardly holds the side.
 */
export function axle(most: number, slip: number, wanted: number): Axle {
  if (most < 1) return { along: 0, across: 0, spin: 0 };
  const along = clamp(wanted, -most, most);
  const share = along / most;
  const left = Math.sqrt(1 - 0.9 * share * share);
  const spin = Math.max(0, Math.abs(wanted) / most - 1);
  return { along, across: -most * bite(slip) * left, spin };
}

/** Front-wheel angle that asks for all the grip at a speed, and not for much more. */
export function lock(pace: number, wheelbase: number): number {
  const bend = Math.atan((wheelbase * GRIP * GRAVITY * 0.92) / Math.max(1, pace * pace));
  return Math.min(0.71, bend + BEST_SLIP * 0.85);
}
