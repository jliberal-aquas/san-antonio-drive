import * as THREE from 'three';
import { shines } from '../light/hour';
import { inside, lengths, nearest, type Point } from '../../site/geometry';
import {
  CASTORES_LINES,
  PICACHO_STREETS,
  SIDEWALK,
  TOWN_CENTRE,
  TOWN_CLIMB,
  SOUTH_LINES,
  SOUTH_STREETS,
} from '../../site/roads';
import { Batch } from '../city/batch';
import { mural } from '../city/mural';
import { Wall, type Paint } from '../city/wall';
import { Fleet, PAINTS } from '../fleet';
import { MeshBuilder, type Vec } from '../mesh-builder';
import type { Registry } from '../registry';
import { board, signMaterial } from '../signs';
import type { ShapeName } from '../cars/form';
import type { Placement, Spot } from './placement';

const YELLOW = 0xe0a81c;
/** Side of the squares that make a car park. Terrain cells are four times larger. */
const TILE = 1.25;

const { main, loop, fraternidad } = CASTORES_LINES;
const CASTORES_STREETS = [main, loop, ...fraternidad];
const STUCCO: Paint = ['plaster', 0xeae5da];
const CAP: Paint = ['plaster', 0xb9b2a6];
const IRON: Paint = ['metal', 0x1c1c1e];
const RIB: Paint = ['metal', 0x3a3b3e];

/** Everything that people put beside the avenue. */
export class Furniture {
  readonly group = new THREE.Group();
  private readonly batch = new Batch();
  private readonly parked: {
    shape: ShapeName;
    color: number;
    x: number;
    z: number;
    heading: number;
    /** Height of a floor that is not the ground: a roof. */
    y?: number;
  }[] = [];

  constructor(
    private readonly place: Placement,
    private readonly registry: Registry,
  ) {}

  build(): THREE.Group {
    this.doubleLamps();
    this.trafficLights();
    this.shelters();
    this.walls();
    this.carParks();
    this.neighbourhood(CASTORES_STREETS, 'castores-house');
    this.place.aside(1511, () => {
      this.kerbside(PICACHO_STREETS);
      this.neighbourhood(PICACHO_STREETS, 'hill-house');
    });
    this.place.aside(1683, () => {
      this.kerbside([...TOWN_CENTRE, ...TOWN_CLIMB], 9);
      this.neighbourhood(TOWN_CLIMB, 'hill-house');
    });
    this.place.aside(2261, () => {
      this.kerbside(SOUTH_STREETS, 7);
      this.neighbourhood([SOUTH_LINES.polonias], 'hill-house');
    });
    this.utilityPoles();
    this.parkCars();
    this.group.add(this.batch.build());
    return this.group;
  }

  /** Dark pole on the median with two long arms that curve upwards. */
  private doubleLamps() {
    const { world } = this.place;
    const spots: { x: number; y: number; z: number; heading: number }[] = [];
    for (const median of world.medians) {
      const stations = lengths(median);
      let due = 9;
      for (let i = 1; i < median.length - 1; i++) {
        if (stations[i] < due) continue;
        const [x, z] = median[i];
        const [nx, nz] = median[i + 1];
        due = stations[i] + 30;
        const y = this.place.height(x, z);
        spots.push({ x, y, z, heading: Math.atan2(nz - z, nx - x) });
        this.registry.add('double-lamp', 'Poste de doble brazo', x, y, z, 11.9, {
          heading: Math.atan2(nz - z, nx - x),
        });
        this.place.take(x, z, 1);
      }
    }
    const pole = new MeshBuilder();
    const rings = [
      [0.17, 0],
      [0.14, 4],
      [0.1, 9.6],
    ];
    for (let k = 0; k < rings.length - 1; k++) {
      const [[r1, y1], [r2, y2]] = [rings[k], rings[k + 1]];
      for (let i = 0; i < 8; i++) {
        const [a, b] = [(i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2];
        pole.quad(
          [Math.cos(b) * r1, y1, Math.sin(b) * r1],
          [Math.cos(a) * r1, y1, Math.sin(a) * r1],
          [Math.cos(a) * r2, y2, Math.sin(a) * r2],
          [Math.cos(b) * r2, y2, Math.sin(b) * r2],
        );
      }
    }
    pole.box(0, 0, 0, 0.5, 0.35, 0.5);
    const lamps = new MeshBuilder();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const at = (t: number) => [9.4 + 2.3 * Math.sin(t * 1.35), side * 3.1 * t] as const;
        const [[y1, z1], [y2, z2]] = [at(i / 7), at((i + 1) / 7)];
        const r = 0.06;
        for (const turn of [-1, 1]) {
          const x = turn * r;
          const quad = [
            [x, y1 - r, z1],
            [x, y2 - r, z2],
            [x, y2 + r, z2],
            [x, y1 + r, z1],
          ] as [number, number, number][];
          if (turn * side > 0) quad.reverse();
          pole.quad(quad[0], quad[1], quad[2], quad[3]);
        }
        pole.box(0, (y1 + y2) / 2 + 0.02, (z1 + z2) / 2, 0.12, 0.05, Math.abs(z2 - z1) + 0.02);
      }
      pole.box(0, 11.62, side * 3.35, 0.28, 0.14, 0.75);
      lamps.box(0, 11.59, side * 3.38, 0.2, 0.03, 0.55);
    }
    const dark = new THREE.MeshStandardMaterial({
      color: 0x34383a,
      roughness: 0.5,
      metalness: 0.5,
    });
    const glass = shines(
      new THREE.MeshStandardMaterial({
        color: 0xe9e2cf,
        roughness: 0.2,
        emissive: 0xffb469,
        emissiveIntensity: 0,
      }),
      16,
    );
    for (const [builder, material] of [
      [pole, dark],
      [lamps, glass],
    ] as const) {
      const mesh = new THREE.InstancedMesh(builder.geometry(), material, spots.length);
      spots.forEach(({ x, y, z, heading }, i) =>
        mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationY(-heading).setPosition(x, y, z)),
      );
      mesh.castShadow = true;
      this.group.add(mesh);
    }
  }

  /** Lights that hang from a yellow lattice arm, with their crossing. */
  private trafficLights() {
    for (const [id, x] of [
      ['eastbound', -402],
      ['westbound', -352],
    ] as const) {
      const [spot] = this.place.verge(id, 2, 0.25, x - 2, x + 2);
      const { heading } = spot;
      const y = this.place.height(spot.x, spot.z);
      const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
      const metal = this.batch.at('metal', spot.x, spot.z).color(YELLOW);
      metal.box(spot.x, y, spot.z, 0.26, 6.3, 0.26, heading);
      const arm = 6.4;
      const at = (out: number): Point => [spot.x + uz * out, spot.z - ux * out];
      const beam = (out: number, up: number, tall: number, long: number, thick = 0.07) => {
        const [bx, bz] = at(out);
        metal.box(bx, y + up, bz, thick, tall, long, heading);
      };
      beam(arm / 2, 6.2, 0.08, arm);
      beam(arm / 2, 5.6, 0.08, arm);
      for (let out = 0.4; out < arm; out += 0.5) beam(out, 5.6, 0.65, 0.05, 0.05);
      for (const out of [2.6, 5.9]) {
        const [bx, bz] = at(out);
        const face = (up: number, color: number, tall: number, shift: number) =>
          this.batch
            .at('metal', spot.x, spot.z)
            .color(color)
            .box(
              bx - ux * shift,
              y + up,
              bz - uz * shift,
              0.14,
              tall,
              tall < 0.5 ? 0.2 : 0.36,
              heading,
            );
        face(4.45, 0x161718, 1.15, 0);
        face(5.22, 0x5a1010, 0.22, 0.06);
        face(4.89, 0x5e4a10, 0.22, 0.06);
        face(4.55, 0x20e06a, 0.22, 0.06);
        metal.color(YELLOW);
      }
      this.registry.add('traffic-light', 'Semáforo', spot.x, y, spot.z, 6.3);
      this.place.take(spot.x, spot.z, 1);
      // Zebra crossing just after the stop line.
      const road = this.place.road(id);
      const paint = this.batch.at('plaster', spot.x, spot.z).color(0xe6e5df);
      for (let out = -0.2; out < road.half * 2 - 0.4; out += 1) {
        const [cx, cz] = [
          spot.x + uz * (out + 1.4) + ux * 3.5,
          spot.z - ux * (out + 1.4) + uz * 3.5,
        ];
        paint.box(cx, this.place.height(cx, cz) - 0.02, cz, 3, 0.045, 0.5, heading);
      }
    }
  }

  /** Bus shelters: turquoise at El Picacho, royal blue at OPS. */
  private shelters() {
    const list: [string, number, number][] = [
      ['westbound', 246, 0x27a7a5],
      ['westbound', 452, 0x27458c],
      ['eastbound', 566, 0x27458c],
      ['westbound', -560, 0x27a7a5],
      ['eastbound', 120, 0x6d7478],
    ];
    for (const [id, x, color] of list) {
      const spot = this.place
        .verge(id, 3, SIDEWALK + 1, x - 40, x + 40)
        .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))
        .find((item) => this.place.free(item.x, item.z, 1.4, SIDEWALK + 0.6));
      if (!spot) continue;
      const { heading } = spot;
      const y = this.place.height(spot.x, spot.z);
      const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
      const at = (along: number, out: number): Point => [
        spot.x + ux * along - uz * out,
        spot.z + uz * along + ux * out,
      ];
      const concrete = this.batch.at('concrete', spot.x, spot.z).color(0xb3afa6);
      concrete.box(spot.x, y - 0.8, spot.z, 4.8, 0.88, 1.9, heading);
      const metal = this.batch.at('metal', spot.x, spot.z).color(color);
      for (const along of [-2.1, 2.1]) {
        for (const out of [-0.65, 0.65]) {
          const [px, pz] = at(along, out);
          metal.box(px, y, pz, 0.09, 2.5, 0.09, heading);
        }
      }
      const [rx, rz] = at(0, -0.15);
      metal.box(rx, y + 2.5, rz, 5, 0.2, 2.1, heading);
      const [bx, bz] = at(0, 0.66);
      metal.box(bx, y + 0.5, bz, 4.2, 0.06, 0.05, heading);
      metal.box(bx, y + 2.1, bz, 4.2, 0.4, 0.05, heading);
      this.batch
        .at('glass', spot.x, spot.z)
        .color(0x5b7076)
        .box(bx, y + 0.56, bz, 4.2, 1.5, 0.03, heading);
      const [sx, sz] = at(0, 0.35);
      metal.color(0x9b9d9e).box(sx, y + 0.5, sz, 3.4, 0.06, 0.38, heading);
      for (const along of [-1.4, 1.4]) {
        const [px, pz] = at(along, 0.35);
        metal.box(px, y, pz, 0.06, 0.5, 0.3, heading);
      }
      this.registry.add('bus-shelter', 'Parada', spot.x, y, spot.z, 2.7);
      this.place.take(spot.x, spot.z, 3);
    }
  }

  /**
   * Pieces of a wall behind the pavement, seen from the avenue. It stops where
   * a street, a building or a car park needs the space, and before the windows of a
   * shop when it is a `solid` wall as high as this.
   */
  private along(
    id: string,
    from: number,
    to: number,
    height: number,
    draw: (wall: Wall) => void,
    solid = height,
  ) {
    const spots = this.place.verge(id, 4, SIDEWALK + 0.5, from, to);
    let pieces = 0;
    for (let i = 0; i < spots.length - 1; i++) {
      const [a, b]: Spot[] = [spots[i], spots[i + 1]];
      if (b.station - a.station > 5) continue;
      const clear = [a, b].every((spot) => this.place.free(spot.x, spot.z, 0.25, SIDEWALK + 0.3));
      if (!clear) continue;
      const y = Math.min(this.place.height(a.x, a.z), this.place.height(b.x, b.z));
      const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
      if (this.hides(x, y + solid, z)) {
        // Drawn nowhere: what comes later gets the same random numbers.
        draw(new Wall(new Batch(), [b.x, b.z], [a.x, a.z], y));
        continue;
      }
      draw(new Wall(this.batch, [b.x, b.z], [a.x, a.z], y));
      this.registry.add('street-wall', 'Muro', x, y, z, solid);
      pieces++;
    }
    const middle = spots[Math.floor(spots.length / 2)];
    for (const spot of spots) this.place.take(spot.x, spot.z, 0.4);
    return pieces && middle
      ? { x: middle.x, z: middle.z, y: this.place.height(middle.x, middle.z), height }
      : null;
  }

  /** Whether a wall with its top at this point would stand before the windows of a shop. */
  private hides(x: number, top: number, z: number) {
    return [...this.registry.list('shop'), ...this.registry.list('closed-shop')].some((shop) => {
      const [c, s] = [Math.cos(shop.heading!), Math.sin(shop.heading!)];
      const [dx, dz] = [x - shop.x, z - shop.z];
      const out = dx * c + dz * s;
      return top > shop.y + 0.9 && out > 0 && out < 12 && Math.abs(dz * c - dx * s) < 5;
    });
  }

  private walls() {
    const { next } = this.place;
    const solid = (wall: Wall, paint: Paint, height: number, back = -0.22) => {
      wall.block(paint, 0, wall.length, -0.9, height, back, 0);
      wall.batch
        .at(paint[0], wall.a[0], wall.a[1])
        .color(paint[1])
        .quad(
          wall.point(wall.length, -0.9, back),
          wall.point(0, -0.9, back),
          wall.point(0, height, back),
          wall.point(wall.length, height, back),
        );
    };
    const triangles = (height: number) => (wall: Wall) => {
      solid(wall, ['plaster', 0xe8e6df], height);
      mural(wall, 0, wall.length, 0.06, height - 0.06, next);
    };
    /** Fat round letters of a spray can, with an outline. They spell nothing. */
    const spray = (height: number) => (wall: Wall) => {
      solid(wall, ['stone', 0x9d9a92], height);
      const blob = (color: number, u: number, v: number, w: number, h: number, out: number) => {
        const rim = (i: number) => {
          const turn = (i / 20) * Math.PI * 2;
          const swell = 1 + 0.13 * Math.sin(turn * 3 + u * 5) + 0.06 * Math.sin(turn * 5 + v);
          return [u + Math.cos(turn) * w * swell, v + Math.sin(turn) * h * swell, out] as const;
        };
        for (let i = 0; i < 20; i += 2) {
          wall.patch(['plaster', color], [[u, v, out], rim(i), rim(i + 1), rim(i + 2)]);
        }
      };
      const middle = height * 0.5;
      const tall = height * 0.3;
      const inks = [0x2554a8, 0xe3c22c, 0xc8452f, 0x2f8f6b, 0xb23a78];
      for (let u = 0.6; u < wall.length - 0.5; u += 0.72) {
        if (next() < 0.25) continue;
        const [v, layer] = [
          middle + (next() - 0.5) * 0.18,
          0.012 + (Math.round(u * 10) % 4) * 0.012,
        ];
        const ink = this.place.pick(inks);
        blob(0x1b1b1e, u, v, 0.46, tall + 0.07, layer);
        blob(ink, u, v, 0.39, tall, layer + 0.004);
        blob(0xe9e6dd, u - 0.13, v + tall * 0.45, 0.09, 0.06, layer + 0.008);
        blob(0x1b1b1e, u + 0.05, v - tall * 0.1, 0.08, tall * 0.28, layer + 0.008);
      }
    };
    const painted: [string, number, number, number, (wall: Wall) => void, string][] = [
      ['westbound', -52, 6, 2.1, triangles(2.1), 'Mural del complejo cultural'],
      ['westbound', 60, 150, 1.9, triangles(1.9), 'Mural geométrico'],
      ['eastbound', -60, -8, 1.6, triangles(1.6), 'Mural del elevado'],
      ['eastbound', 590, 650, 2.4, spray(2.4), 'Muro pintado de Rosalito'],
      ['westbound', 545, 600, 2.2, spray(2.2), 'Muro de piedra pintado'],
    ];
    for (const [id, from, to, height, draw, name] of painted) {
      const spot = this.along(id, from, to, height, draw);
      if (spot) this.registry.add('mural', name, spot.x, spot.y, spot.z, height);
    }

    // White wall lettered along the Don Blas stretch.
    const slogan = this.place.verge('eastbound', 3, SIDEWALK + 0.5, -470, -430);
    const white = this.along('eastbound', -480, -420, 1.7, (wall) =>
      solid(wall, ['plaster', 0xeeece6], 1.7),
    );
    if (white && slogan.length) {
      const spot = slogan[Math.floor(slogan.length / 2)];
      const [ux, uz] = [Math.cos(spot.heading), Math.sin(spot.heading)];
      const material = signMaterial(['24 HORAS TODO POR SAN ANTONIO'], {
        width: 9,
        height: 0.8,
        background: '#eeece6',
        color: '#24508f',
      });
      this.group.add(
        board(
          material,
          spot.x + uz * 0.22,
          this.place.height(spot.x, spot.z) + 0.5,
          spot.z - ux * 0.22,
          9,
          0.8,
          Math.atan2(-ux, uz),
        ),
      );
      this.registry.add('mural', 'Muro con consigna', white.x, white.y, white.z, 1.7);
    }

    const bars =
      (color: number, height: number, base?: Paint, low = 0.4) =>
      (wall: Wall) => {
        if (base) solid(wall, base, low);
        wall.railing(color, 0, wall.length, base ? low : 0, height - (base ? low : 0), -0.1, 0.14);
        for (const u of [0, wall.length / 2]) {
          wall.block(['metal', color], u, u + 0.07, 0, height + 0.05, -0.16, -0.08);
        }
      };
    /** The last number is the height of the solid part, under the bars. */
    const fences: [string, number, number, number, (wall: Wall) => void, string, number][] = [
      // Large grey stones with a green fence on top, before the OPS mall.
      [
        'westbound',
        352,
        402,
        3.1,
        bars(0x2f6b45, 3.1, ['stone', 0x8b8d8d], 1.9),
        'Muro de piedra con reja',
        1.9,
      ],
      [
        'westbound',
        425,
        500,
        2.4,
        bars(0x1c1c1e, 2.4, ['concrete', 0x9c9a94]),
        'Reja del centro comercial OPS',
        0.4,
      ],
      ['eastbound', 205, 282, 2.5, bars(0xc9a465, 2.5), 'Reja de Bosque Tamanaco', 0],
      [
        'eastbound',
        -215,
        -90,
        2.2,
        bars(0x1c1c1e, 2.2, ['concrete', 0x8e8b84]),
        'Reja de Los Castores',
        0.4,
      ],
      // Seen from above as a red line between the avenue and its lawn.
      [
        'eastbound',
        -366,
        -262,
        2.2,
        (wall) => solid(wall, ['brick', 0xb5674f], 2.2),
        'Muro de ladrillo de Los Castores',
        2.2,
      ],
      [
        'westbound',
        160,
        205,
        2.3,
        bars(0x5d6265, 2.3, ['brick', 0xc48b74], 0.8),
        'Reja de la casa de reposo',
        0.8,
      ],
    ];
    for (const [id, from, to, height, draw, name, solid] of fences) {
      const spot = this.along(id, from, to, height, draw, solid);
      if (spot) this.registry.add('fence', name, spot.x, spot.y, spot.z, height);
    }
  }

  /** Front walls with iron bars, gates and cars before the houses of a neighbourhood. */
  private neighbourhood(streets: readonly string[], kind: string) {
    const { next } = this.place;
    const houses = this.registry.list(kind);
    const lines = streets.flatMap((id) =>
      ([1, -1] as const).map((side) => ({
        side,
        spots: this.place.verge(id, 3.6, SIDEWALK + 0.4, -Infinity, Infinity, side),
      })),
    );
    for (const { side, spots } of lines) {
      for (let i = 0; i < spots.length - 1; i++) {
        const [a, b] = side > 0 ? [spots[i], spots[i + 1]] : [spots[i + 1], spots[i]];
        if (houses.every(({ x, z }) => Math.hypot(x - a.x, z - a.z) > 21)) continue;
        if (![a, b].every((spot) => this.place.free(spot.x, spot.z, 0.2, SIDEWALK + 0.2))) continue;
        const y = Math.min(this.place.height(a.x, a.z), this.place.height(b.x, b.z));
        const wall = new Wall(this.batch, [b.x, b.z], [a.x, a.z], y);
        const { length } = wall;
        const draw = next();
        // Between two streets that meet, the drive of a house would end on the other one.
        const ends = [0, length / 2, length].every((along) => {
          const [px, , pz] = wall.point(along, 0, -5.6);
          return this.place.world.network.hits(px, pz).every(({ margin }) => margin > SIDEWALK);
        });
        if (draw < 0.24 && ends) {
          // Drive with its gate open, and often a car.
          for (const u of [0, length - 0.32]) wall.block(STUCCO, u, u + 0.32, -0.9, 2.5, -0.32, 0);
          const corner = (u: number, d: number): Vec => {
            const [px, , pz] = wall.point(0.32 + (u / 4) * (length - 0.64), 0, -d * 0.7);
            return [px, this.place.height(px, pz) + 0.08, pz];
          };
          const slab = wall.batch.at('smooth', wall.a[0], wall.a[1]).color(0xaaa69d);
          for (let u = 0; u < 4; u++) {
            for (let d = 0; d < 8; d++)
              slab.quad(corner(u, d), corner(u + 1, d), corner(u + 1, d + 1), corner(u, d + 1));
          }
          const edge = [corner(-0.8, -1), corner(4.8, -1), corner(4.8, 9), corner(-0.8, 9)];
          this.registry.add('driveway', 'Entrada de carro', a.x, y, a.z, 0.1, {
            outline: edge.map(([px, , pz]) => [px, pz] as const),
          });
          const [x, , z] = wall.point(length / 2, 0, -3);
          const fits = [-1.8, 0, 1.8].every((along) => {
            const [px, , pz] = wall.point(length / 2, 0, -3 + along);
            return this.place.free(px, pz, 1.1, SIDEWALK + 0.2);
          });
          const parks = draw < 0.17 && fits;
          for (const d of [1, 3, 5]) {
            const [px, , pz] = wall.point(length / 2, 0, -d);
            this.place.take(px, pz, 1.3);
          }
          if (parks) this.park(x, z, wall.heading + (next() < 0.5 ? 0 : Math.PI));
        } else if (draw < 0.36) {
          wall.block(IRON, 0, length, 0.05, 2.2, -0.12, -0.05);
          for (let u = 0.2; u < length; u += 0.4) wall.face(RIB, u, u + 0.05, 0.1, 2.15, -0.04);
        } else {
          wall.block(STUCCO, 0, length, -0.9, 0.95, -0.2, 0);
          wall.block(CAP, 0, length, 0.95, 1.03, -0.25, 0.05);
          wall.railing(IRON[1], 0, length, 1.03, 1.15, -0.07, 0.14);
          wall.block(STUCCO, 0, 0.3, -0.9, 2.35, -0.3, 0.02);
        }
        this.registry.add('garden-wall', 'Muro de jardín', a.x, y, a.z, 2.2);
      }
      for (const spot of spots) this.place.take(spot.x, spot.z, 0.4);
    }
  }

  /** Cars on paved bays beside the climb, where the ground is almost level. */
  private kerbside(streets: readonly string[], every = 17) {
    const { next } = this.place;
    for (const id of streets) {
      for (const side of [1, -1] as const) {
        for (const spot of this.place.verge(
          id,
          every,
          SIDEWALK + 1.35,
          -Infinity,
          Infinity,
          side,
        )) {
          if (next() < 0.45 || !this.place.free(spot.x, spot.z, 1.9, SIDEWALK + 1.1)) continue;
          const [ux, uz] = [Math.cos(spot.heading), Math.sin(spot.heading)];
          const at = (along: number, out: number): Vec => {
            const [x, z] = [spot.x + ux * along - uz * out, spot.z + uz * along + ux * out];
            return [x, this.place.height(x, z) + 0.07, z];
          };
          const tilt = [-2, 2].map((along) => Math.abs(at(along, 0.9)[1] - at(along, -0.9)[1]));
          if (Math.max(...tilt) > 0.4) continue;
          const bay = this.batch.at('concrete', spot.x, spot.z).color(0xa8a49b);
          for (let i = -4; i < 4; i++) {
            for (let k = -2; k < 2; k++) {
              const [a, b, c, d] = [i * 0.7, (i + 1) * 0.7, k * 0.65, (k + 1) * 0.65];
              bay.quad(at(a, d), at(b, d), at(b, c), at(a, c));
            }
          }
          const edge = [at(-3.2, -1.7), at(3.2, -1.7), at(3.2, 1.7), at(-3.2, 1.7)];
          this.registry.add('driveway', 'Puesto junto a la acera', ...at(0, 0), 0.1, {
            outline: edge.map(([x, , z]) => [x, z] as const),
          });
          this.park(spot.x, spot.z, spot.heading + (side > 0 ? 0 : Math.PI));
        }
      }
    }
  }

  /** Asphalt that follows the ground inside the mapped car parks, with its stalls. */
  private carParks() {
    const { world } = this.place;
    const lots = world.data.areas.filter(
      ({ type, points }) => (type === 'parking' || type === 'mall_site') && points.length > 3,
    );
    const avenue = this.place.road('westbound').points;
    for (const { points, name, id } of lots) {
      const [x0, x1] = [Math.min(...points.map((p) => p[0])), Math.max(...points.map((p) => p[0]))];
      const [z0, z1] = [Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[1]))];
      const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      if (nearest(avenue, mx, mz).distance > 170) continue;
      const open = (x: number, z: number, room: number, fromRoad: number) =>
        inside(points, x, z) &&
        !this.place.indoors(x, z, room) &&
        world.network.hits(x, z).every((hit) => hit.margin > fromRoad);
      const grid = (value: number, origin: number) =>
        origin + Math.floor((value - origin) / TILE) * TILE;
      const { terrain } = world;
      let tiles = 0;
      for (let x = grid(x0, terrain.x0); x < x1; x += TILE) {
        for (let z = grid(z0, terrain.z0); z < z1; z += TILE) {
          if (!open(x + TILE / 2, z + TILE / 2, 0.2, SIDEWALK + 0.5)) continue;
          const at = (i: number, j: number) => {
            const [px, pz] = [x + i * TILE, z + j * TILE];
            return [px, world.meshHeight(px, pz) + 0.05, pz] as const;
          };
          const uv = [
            [x, z + TILE],
            [x + TILE, z + TILE],
            [x + TILE, z],
            [x, z],
          ] as const;
          this.batch
            .at('asphalt', x, z)
            .color(0xb9b8b4)
            .quad(at(0, 1), at(1, 1), at(1, 0), at(0, 0), uv);
          tiles++;
        }
      }
      if (tiles < 40) continue;
      const y = world.meshHeight(mx, mz);
      this.registry.add('parking', name ?? `Estacionamiento ${id}`, mx, y, mz, 0.05);
      this.stalls(points, open);
      // Nothing grows through the asphalt.
      for (let x = x0; x < x1; x += 2) {
        for (let z = z0; z < z1; z += 2) if (inside(points, x, z)) this.place.take(x, z, 1.5);
      }
    }
  }

  private stalls(
    points: readonly Point[],
    open: (x: number, z: number, room: number, fromRoad: number) => boolean,
  ) {
    const { next } = this.place;
    let best = 0;
    let turn = 0;
    points.forEach(([x, z], i) => {
      const [nx, nz] = points[(i + 1) % points.length];
      const size = Math.hypot(nx - x, nz - z);
      if (size > best) [best, turn] = [size, Math.atan2(nz - z, nx - x)];
    });
    const [ux, uz] = [Math.cos(turn), Math.sin(turn)];
    const [ox, oz] = points[0];
    const reach = 150;
    for (let row = -reach; row < reach; row += 16.5) {
      for (const shift of [0, 5]) {
        for (let along = -reach; along < reach; along += 2.6) {
          const across = row + shift;
          const x = ox + ux * along - uz * across;
          const z = oz + uz * along + ux * across;
          if (!inside(points, x, z)) continue;
          const corners = [-1.2, 1.2].flatMap((s) =>
            [-2.4, 2.4].map((d): Point => [x + ux * s - uz * d, z + uz * s + ux * d]),
          );
          if (!corners.every(([px, pz]) => open(px, pz, 0.6, SIDEWALK + 1))) continue;
          if (!this.place.free(x, z, 1.2, SIDEWALK + 1)) continue;
          const paint = this.batch.at('plaster', x, z).color(0xdedcd4);
          for (const side of [-1.3, 1.3]) {
            const [lx, lz] = [x + ux * side, z + uz * side];
            const [h1, h2] = [-2.3, 2.3].map((d) =>
              this.place.world.meshHeight(lx - uz * d, lz + ux * d),
            );
            paint.quad(
              [lx - uz * -2.3 - ux * 0.05, h1 + 0.075, lz + ux * -2.3 - uz * 0.05],
              [lx - uz * 2.3 - ux * 0.05, h2 + 0.075, lz + ux * 2.3 - uz * 0.05],
              [lx - uz * 2.3 + ux * 0.05, h2 + 0.075, lz + ux * 2.3 + uz * 0.05],
              [lx - uz * -2.3 + ux * 0.05, h1 + 0.075, lz + ux * -2.3 + uz * 0.05],
            );
          }
          if (next() < 0.46) {
            const heading =
              turn + Math.PI / 2 + (next() < 0.7 ? 0 : Math.PI) + (next() - 0.5) * 0.06;
            this.park(x, z, heading);
          }
        }
      }
    }
  }

  private park(x: number, z: number, heading: number, y?: number) {
    const shape = this.place.pick([
      'saloon',
      'saloon',
      'hatchback',
      'hatchback',
      'suv',
      'suv',
      'pickup',
    ] as const);
    this.parked.push({ shape, color: this.place.pick(PAINTS), x, z, heading, y });
    if (y === undefined) this.place.take(x, z, 1.9);
  }

  private parkCars() {
    for (const { x, y, z, heading } of this.registry.list('roof-spot'))
      this.park(x, z, heading!, y);
    const fleet = new Fleet(this.parked, false);
    this.parked.forEach(({ shape, x, z, heading, y: roof }, i) => {
      const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
      const at = (along: number, side: number) =>
        roof ?? this.place.height(x + ux * along - uz * side, z + uz * along + ux * side);
      const y = at(0, 0) + 0.05;
      const pitch = Math.atan2(at(1.3, 0) - at(-1.3, 0), 2.6);
      const roll = -Math.atan2(at(0, 0.7) - at(0, -0.7), 1.4);
      fleet.place(i, x, y, z, heading, pitch, roll);
      this.registry.add(
        roof === undefined ? 'parked-car' : 'roof-car',
        shape,
        x,
        y,
        z,
        shape === 'suv' || shape === 'pickup' ? 1.78 : 1.46,
      );
    });
    this.group.add(fleet.group);
  }

  /** Poles of the south side, with crossarms, transformers and sagging cables. */
  /** Short arm with a lamp over the street. */
  private streetLamp(x: number, y: number, z: number, heading: number) {
    const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
    const at = (out: number): Point => [x + uz * out, z - ux * out];
    const [mx, mz] = at(0.75);
    const metal = this.batch.at('metal', x, z).color(0x8b8f92);
    metal.box(mx, y + 7.3, mz, 0.06, 0.06, 1.5, heading);
    const [lx, lz] = at(1.6);
    metal.box(lx, y + 7.28, lz, 0.2, 0.1, 0.5, heading);
    this.registry.add('street-lamp', 'Farol', lx, y, lz, 7.2);
  }

  private utilityPoles() {
    const lines = [
      this.place.verge('eastbound', 34, SIDEWALK + 0.1),
      this.place.verge('westbound', 38, SIDEWALK + 0.1, 480, 705),
      ...[
        ...CASTORES_STREETS,
        ...PICACHO_STREETS,
        ...TOWN_CENTRE,
        ...TOWN_CLIMB,
        ...SOUTH_STREETS,
      ].map((id) => this.place.verge(id, 36, SIDEWALK + 0.1)),
    ];
    for (const line of lines) {
      let last: { x: number; y: number; z: number; heading: number } | null = null;
      line.forEach(({ x, z, heading }, i) => {
        if (!this.place.free(x, z, 0.2, SIDEWALK - 0.3)) return;
        const y = this.place.height(x, z);
        const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
        const wood = this.batch.at('concrete', x, z).color(0x9a9388);
        for (let k = 0; k < 4; k++)
          wood.box(x, y + k * 2.5, z, 0.28 - k * 0.035, 2.5, 0.28 - k * 0.035, heading);
        for (const up of [9.4, 8.5]) wood.box(x, y + up, z, 0.1, 0.12, 2.1, heading);
        if (i % 3 === 1) {
          const [tx, tz] = [x - ux * 0.42, z - uz * 0.42];
          this.batch
            .at('metal', x, z)
            .color(0x8b9092)
            .box(tx, y + 7, tz, 0.55, 1, 0.55, heading);
        }
        this.registry.add('utility-pole', 'Poste de electricidad', x, y, z, 10);
        // The avenue has lamps of its own; the other streets hang theirs from these poles.
        if (line !== lines[0] && line !== lines[1]) this.streetLamp(x, y, z, heading);
        this.place.take(x, z, 0.5);
        const here = { x, y, z, heading };
        if (last && Math.hypot(last.x - x, last.z - z) < 75) this.cables(last, here);
        last = here;
      });
    }
  }

  private cables(
    a: { x: number; y: number; z: number; heading: number },
    b: { x: number; y: number; z: number; heading: number },
  ) {
    const wires: [number, number, number][] = [
      [9.55, -0.95, 0.012],
      [9.55, 0, 0.012],
      [9.55, 0.95, 0.012],
      [8.65, -0.7, 0.014],
      [8.65, 0.7, 0.014],
      [7.4, 0.12, 0.035],
      [7.1, 0.1, 0.045],
    ];
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const black = this.batch.at('metal', a.x, a.z).color(0x121314);
    for (const [up, side, r] of wires) {
      const end = ({ x, y, z, heading }: typeof a) => [
        x - Math.sin(heading) * side,
        y + up,
        z + Math.cos(heading) * side,
      ];
      const [p, q] = [end(a), end(b)];
      const sag = span * (up > 8 ? 0.014 : 0.022);
      const at = (t: number) =>
        [
          p[0] + (q[0] - p[0]) * t,
          p[1] + (q[1] - p[1]) * t - 4 * sag * t * (1 - t),
          p[2] + (q[2] - p[2]) * t,
        ] as const;
      const [sx, sz] = [(-(q[2] - p[2]) / span) * r, ((q[0] - p[0]) / span) * r];
      for (let i = 0; i < 8; i++) {
        const [m, n] = [at(i / 8), at((i + 1) / 8)];
        const corners = [
          [0, r],
          [1, -r],
          [-1, -r],
        ];
        for (let k = 0; k < 3; k++) {
          const [[s1, v1], [s2, v2]] = [corners[k], corners[(k + 1) % 3]];
          black.quad(
            [m[0] + sx * s1, m[1] + v1, m[2] + sz * s1],
            [m[0] + sx * s2, m[1] + v2, m[2] + sz * s2],
            [n[0] + sx * s2, n[1] + v2, n[2] + sz * s2],
            [n[0] + sx * s1, n[1] + v1, n[2] + sz * s1],
          );
        }
      }
    }
    const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    this.registry.add('cable', 'Cables', x, this.place.height(x, z), z, 8.6);
  }
}
