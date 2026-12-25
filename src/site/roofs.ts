import raw from '../../data/roofs.json' with { type: 'json' };
import type { Point } from './geometry';

export type RoofColor = 'clay' | 'brown' | 'gray' | 'white' | 'green' | 'red' | 'blue' | 'dark';
export type RoofUse =
  'house' | 'block' | 'tower' | 'shop' | 'shed' | 'school' | 'church' | 'hut' | 'ops-tower';

/** A roof that is seen from above, read frame by frame. Sources: docs/research/satellite.md. */
export type Roof = {
  id: number;
  color: RoofColor;
  use: RoofUse;
  /** Read from shadows and leaning walls; null when they do not tell. */
  floors: number | null;
  outline: Point[];
  /** Only the roofs that have a name of their own, or that belong to an estate. */
  name?: string;
  group?: string;
  /** The building of OpenStreetMap whose outline this one corrects. */
  corrects?: number;
};

export const ROOFS = raw as unknown as readonly Roof[];
