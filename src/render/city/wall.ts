import type { Point } from '../../site/geometry';
import type { Vec } from '../mesh-builder';
import { chance, signCell, SIGNS, tradeOf, windowCell, type WindowKind } from './atlas';
import type { Batch, Stuff } from './batch';
import { shopData } from './shopfront';

export type Paint = readonly [Stuff, number];

/**
 * One straight wall seen from outside: `u` runs left to right, `v` upwards from
 * the ground floor and `d` outwards.
 */
export class Wall {
  readonly length: number;
  windows = 0;
  private readonly ux: number;
  private readonly uz: number;
  private readonly nx: number;
  private readonly nz: number;

  constructor(
    readonly batch: Batch,
    readonly a: Point,
    readonly b: Point,
    readonly y: number,
  ) {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    this.length = Math.hypot(dx, dz) || 1e-6;
    [this.ux, this.uz] = [dx / this.length, dz / this.length];
    [this.nx, this.nz] = [-this.uz, this.ux];
  }

  /** Direction in which the wall looks. */
  get heading() {
    return Math.atan2(this.nz, this.nx);
  }

  point(u: number, v: number, d = 0): Vec {
    return [
      this.a[0] + this.ux * u + this.nx * d,
      this.y + v,
      this.a[1] + this.uz * u + this.nz * d,
    ];
  }

  private builder([name, color]: Paint) {
    return this.batch.at(name, this.a[0], this.a[1]).color(color);
  }

  /** Face that looks outwards. */
  face(paint: Paint, u0: number, u1: number, v0: number, v1: number, d = 0) {
    if (u1 - u0 < 1e-3 || v1 - v0 < 1e-3) return;
    this.builder(paint).quad(
      this.point(u0, v0, d),
      this.point(u1, v0, d),
      this.point(u1, v1, d),
      this.point(u0, v1, d),
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ],
    );
  }

  /** Any four corners given as [u, v, d], counter-clockwise from the visible side. */
  patch(paint: Paint, corners: readonly [Vec, Vec, Vec, Vec]) {
    const [a, b, c, d] = corners.map(([u, v, out]) => this.point(u, v, out));
    this.builder(paint).quad(a, b, c, d);
  }

  /** Volume that sticks out from depth `d0` to `d1`. Its back is not drawn. */
  block(paint: Paint, u0: number, u1: number, v0: number, v1: number, d0: number, d1: number) {
    if (u1 - u0 < 1e-3 || v1 - v0 < 1e-3) return;
    this.face(paint, u0, u1, v0, v1, d1);
    this.patch(paint, [
      [u0, v0, d0],
      [u0, v0, d1],
      [u0, v1, d1],
      [u0, v1, d0],
    ]);
    this.patch(paint, [
      [u1, v0, d1],
      [u1, v0, d0],
      [u1, v1, d0],
      [u1, v1, d1],
    ]);
    this.patch(paint, [
      [u0, v1, d1],
      [u1, v1, d1],
      [u1, v1, d0],
      [u0, v1, d0],
    ]);
    this.patch(paint, [
      [u0, v0, d0],
      [u1, v0, d0],
      [u1, v0, d1],
      [u0, v0, d1],
    ]);
  }

  /** The sides of an opening that goes in from the wall plane to depth `d`. */
  reveal(paint: Paint, u0: number, u1: number, v0: number, v1: number, d: number, from = 0) {
    this.patch(paint, [
      [u0, v0, from],
      [u0, v0, d],
      [u0, v1, d],
      [u0, v1, from],
    ]);
    this.patch(paint, [
      [u1, v0, d],
      [u1, v0, from],
      [u1, v1, from],
      [u1, v1, d],
    ]);
    this.patch(paint, [
      [u0, v1, d],
      [u1, v1, d],
      [u1, v1, from],
      [u0, v1, from],
    ]);
    this.patch(paint, [
      [u0, v0, from],
      [u1, v0, from],
      [u1, v0, d],
      [u0, v0, d],
    ]);
  }

  window(
    kind: WindowKind,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    d: number,
    tint = 0xffffff,
  ) {
    if (kind === 'shop') {
      const trade = Math.floor(chance(...this.point(u0, v0, d)) * SIGNS);
      return this.pane(trade, false, u0, u1, v0, v1, d, [u0, u1]);
    }
    const { u0: s0, u1: s1, v0: t0, v1: t1 } = windowCell(kind);
    this.windows++;
    this.builder(['window', tint]).quad(
      this.point(u0, v0, d),
      this.point(u1, v0, d),
      this.point(u1, v1, d),
      this.point(u0, v1, d),
      [
        [s0, t0],
        [s1, t0],
        [s1, t1],
        [s0, t1],
      ],
    );
  }

  /** Glass between `u0` and `u1` before a shop that goes from `room[0]` to `room[1]`. */
  private pane(
    trade: number,
    door: boolean,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    d: number,
    room: readonly [number, number],
  ) {
    this.windows++;
    const luck = chance(...this.point(room[0], v0, d));
    const [left, right, high] = [u0 - room[0], u1 - room[0], v1 - v0];
    this.batch
      .at('shop', this.a[0], this.a[1])
      .color(shopData(trade, door, room[1] - room[0], high, luck))
      .quad(
        this.point(u0, v0, d),
        this.point(u1, v0, d),
        this.point(u1, v1, d),
        this.point(u0, v1, d),
        [
          [left, 0],
          [right, 0],
          [right, high],
          [left, high],
        ],
      );
  }

  /** A shop in two halves: glass and perhaps a door, or its shutter down. */
  shop(
    trade: number,
    state: 'window' | 'door' | 'closed',
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    d: number,
    tint = 0xffffff,
  ) {
    const middle = (u0 + u1) / 2;
    if (state === 'closed') {
      this.window('shutter', u0, middle, v0, v1, d, tint);
      this.window('shutter', middle, u1, v0, v1, d, tint);
    } else {
      this.pane(trade, false, u0, middle, v0, v1, d, [u0, u1]);
      this.pane(trade, state === 'door', middle, u1, v0, v1, d, [u0, u1]);
    }
    const [x, y, z] = this.point(middle, v0, d);
    const { heading } = this;
    this.batch.shops.push({ trade: tradeOf(trade), closed: state === 'closed', x, y, z, heading });
  }

  sign(index: number, u0: number, u1: number, v0: number, v1: number, d: number) {
    const { u0: s0, u1: s1, v0: t0, v1: t1 } = signCell(index);
    const [x, y, z] = this.point((u0 + u1) / 2, (v0 + v1) / 2, d);
    this.batch.boards.push({
      trade: tradeOf(index),
      x,
      y,
      z,
      heading: this.heading,
      width: u1 - u0,
    });
    this.block(['metal', 0x2b2d30], u0, u1, v0, v1, d - 0.12, d - 0.01);
    this.builder(['sign', 0xffffff]).quad(
      this.point(u0, v0, d),
      this.point(u1, v0, d),
      this.point(u1, v1, d),
      this.point(u0, v1, d),
      [
        [s0, t0],
        [s1, t0],
        [s1, t1],
        [s0, t1],
      ],
    );
  }

  /** Row of thin bars with a rail on top and bottom. */
  railing(
    color: number,
    u0: number,
    u1: number,
    v: number,
    height: number,
    d: number,
    spacing = 0.16,
  ) {
    const metal: Paint = ['metal', color];
    this.block(metal, u0, u1, v + height - 0.05, v + height, d - 0.05, d);
    this.block(metal, u0, u1, v + 0.06, v + 0.1, d - 0.04, d);
    const count = Math.max(1, Math.round((u1 - u0) / spacing));
    for (let i = 0; i <= count; i++) {
      const u = u0 + ((u1 - u0) * i) / count;
      this.face(metal, u - 0.012, u + 0.012, v + 0.1, v + height - 0.05, d - 0.02);
    }
  }
}
