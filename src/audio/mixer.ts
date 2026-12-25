import { clamp } from '../site/geometry';
import { REDLINE } from '../sim/engine';
import type { Simulation } from '../sim/simulation';

export type Source =
  'engine' | 'tyres' | 'wind' | 'road' | 'impact' | 'traffic' | 'ambience' | 'horn';

export type Levels = Record<Source, number>;

/** How loud each source is, from 0 to 1, read from what is happening on the road. */
export function levels({ car, traffic }: Simulation, horn: boolean): Levels {
  const pace = Math.abs(car.speed);
  const { rpm, load } = car.engine;
  let near = 0;
  for (const vehicle of traffic.vehicles) {
    const gap = Math.hypot(vehicle.x - car.x, vehicle.z - car.z, (vehicle.y - car.y) * 2);
    if (gap < 45) near = Math.max(near, (1 - gap / 45) ** 2 * (0.35 + vehicle.speed / 18));
  }
  return {
    engine: clamp(0.26 + (rpm / REDLINE) * 0.32 + load * 0.38, 0, 1),
    tyres: pace > 1.5 ? clamp((car.slide - 0.12) * 1.1, 0, 1) * Math.min(1, pace / 7) : 0,
    wind: clamp((pace / 42) ** 1.7, 0, 1),
    road: clamp(pace / 26, 0, 1) * 0.8,
    impact: clamp(car.impact / 7, 0, 1),
    traffic: clamp(near, 0, 1),
    // Birds and the far city are covered by speed.
    ambience: 0.5 * (1 - Math.min(0.75, pace / 28)),
    horn: horn ? 0.6 : 0,
  };
}
