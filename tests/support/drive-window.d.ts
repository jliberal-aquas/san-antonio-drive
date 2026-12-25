import type { Snapshot } from './drive';

type SceneObject = {
  kind: string;
  name: string;
  x: number;
  y: number;
  z: number;
  height: number;
  /** Only buildings: storeys and windows drawn, and the outline on the ground. */
  floors?: number;
  windows?: number;
  outline?: readonly (readonly [number, number])[];
  /** Metres that the walls go below the ground floor. */
  foot?: number;
  /** Only shops: where they look. */
  heading?: number;
  /** Only signs: metres from one end to the other. */
  width?: number;
};

type Vehicle = {
  kind: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  length: number;
  width: number;
  onDeck: boolean;
};

declare global {
  interface Window {
    /** Present only with ?test=1. It reads state and moves the clock; it never moves the car. */
    drive?: {
      snapshot(): Snapshot;
      /** What the body and the engine of my car are doing. Angles in radians, travel in metres. */
      motion(): {
        pitch: number;
        roll: number;
        gear: number;
        rpm: number;
        /** Compression of each spring from rest: front left, front right, rear left, rear right. */
        travel: number[];
        /** 0 while the tyres hold, 1 in a full slide. */
        slide: number;
        /** Angle between where the car looks and where it goes. */
        drift: number;
        /** Angle of the front wheels, positive to the right. */
        steer: number;
      };
      /** Loudness of each source right now, from 0 to 1. */
      sound(): Record<
        | 'engine'
        | 'tyres'
        | 'wind'
        | 'road'
        | 'impact'
        | 'traffic'
        | 'ambience'
        | 'horn'
        | 'master',
        number
      >;
      advance(seconds: number): void;
      route(name: string): { x: number; z: number }[];
      /** Height of the ground or of the street there. */
      ground(x: number, z: number): number;
      objects(kind: string): SceneObject[];
      /** Every other vehicle that moves. */
      traffic(): Vehicle[];
      /** Everybody on foot. */
      people(): { x: number; y: number; z: number; speed: number; height: number }[];
      /** Fixed camera: where it is and what it looks at. `null` returns to my car. */
      look(view: number[] | null): void;
      /** Hide or show one layer of the scene, to prove that it is drawn. */
      show(layer: string, visible: boolean): void;
      /** Same as pressing R, with another starting place. */
      restart(place: string): void;
    };
  }
}
