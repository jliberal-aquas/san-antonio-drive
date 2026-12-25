import type { Point } from '../site/geometry';

/** Only buildings: storeys and windows drawn, and the outline on the ground. */
type Detail = { floors?: number; windows?: number; outline?: readonly Point[] } & {
  /** Only buildings: metres that their walls go below the ground floor. */
  foot?: number;
  /** Only places that wait for something: where it looks. */
  heading?: number;
  /** Only signs: metres from one end to the other. */
  width?: number;
};

export type SceneObject = {
  kind: string;
  name: string;
  x: number;
  y: number;
  z: number;
  height: number;
} & Detail;

/** What has been placed in the scene, by kind. */
export class Registry {
  private readonly items: SceneObject[] = [];

  add(
    kind: string,
    name: string,
    x: number,
    y: number,
    z: number,
    height: number,
    detail: Detail = {},
  ) {
    this.items.push({ kind, name, x, y, z, height, ...detail });
  }

  list(kind: string) {
    return this.items.filter((item) => item.kind === kind);
  }
}
