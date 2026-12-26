import * as THREE from 'three';
import type { Building } from '../../site/buildings';
import { nearest, type Point, rectangle } from '../../site/geometry';
import type { World } from '../../site/world';
import { surface } from '../materials/surface';
import type { Registry } from '../registry';
import { board, signMaterial, type Line } from '../signs';
import type { Batch } from './batch';
import {
  cap,
  centroid,
  edges,
  facade,
  flatRoof,
  groundFloor,
  longest,
  rowsOf,
  variation,
  type Look,
} from './facade';
import { mural } from './mural';
import { Wall, type Paint } from './wall';

const WHITE: Paint = ['plaster', 0xf1efe8];
const GREY: Paint = ['plaster', 0xa2a29c];
const CLAY: Paint = ['tiles', 0xffffff];

/** The pieces that only exist once. */
export class Landmarks {
  readonly group = new THREE.Group();

  constructor(
    private readonly world: World,
    private readonly batch: Batch,
    private readonly registry: Registry,
  ) {}

  private part(name: string, x: number, y: number, z: number, height: number) {
    this.registry.add('landmark-part', name, x, y, z, height);
  }

  mark(name: string, x: number, y: number, z: number, height: number) {
    this.registry.add('landmark', name, x, y, z, height);
  }

  private notice(
    lines: (string | Line)[],
    options: Parameters<typeof signMaterial>[1],
    x: number,
    y: number,
    z: number,
    heading: number,
  ) {
    this.group.add(
      board(signMaterial(lines, options), x, y, z, options.width, options.height, heading),
    );
  }

  private solid(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  private ring(id: string) {
    const road = this.world.network.roads.find((item) => item.id === id)!;
    const [x, z] = centroid(road.points.slice(0, -1));
    const radius =
      Math.min(...road.points.map((point) => Math.hypot(point[0] - x, point[1] - z))) - road.half;
    return { x, z, radius, y: road.heights[0] + 0.3 };
  }

  /** Chapel, bell tower, fountain, sign and miniature colonial houses. */
  sanAntonio() {
    const { x, z, y, radius } = this.ring('ring-san-antonio');
    const { batch } = this;
    const at = (turn: number, far: number): Point => [
      x + Math.cos(turn) * radius * far,
      z + Math.sin(turn) * radius * far,
    ];
    const facing = Math.PI * 1.25;
    // Bell tower.
    const [tx, tz] = at(0.35, 0.36);
    const tower = rectangle(tx, tz, 1.8, 1.8, facing);
    for (const [a, b] of edges(tower)) {
      const wall = new Wall(batch, a, b, y);
      wall.face(WHITE, 0, 0.45, -0.5, 5);
      wall.face(WHITE, 1.35, 1.8, -0.5, 5);
      wall.face(WHITE, 0.45, 1.35, -0.5, 3.1);
      wall.face(WHITE, 0.45, 1.35, 4.5, 5);
      wall.reveal(GREY, 0.45, 1.35, 3.1, 4.5, -0.5);
      wall.face(['plaster', 0x2d3236], 0.45, 1.35, 3.1, 4.5, -0.5);
      wall.block(GREY, 0.35, 0.45, 3, 4.6, 0, 0.05);
      wall.block(GREY, 1.35, 1.45, 3, 4.6, 0, 0.05);
      wall.face(['glass', 0x2f62b8], 0.7, 1.1, 2.1, 2.75, 0.02);
      wall.block(GREY, 0, 1.8, 4.92, 5.05, 0, 0.1);
    }
    this.pyramid(tower, y + 5.05, 0.85, 1.15);
    const iron = batch.at('metal', tx, tz).color(0x1b1b1c);
    iron.box(tx, y + 5.8, tz, 0.05, 0.75, 0.05);
    iron.box(tx, y + 6.25, tz, 0.05, 0.05, 0.42, facing);
    this.part('Campanario', tx, y, tz, 6.5);

    // Chapel beside it.
    const [sx, sz] = [Math.sin(facing), -Math.cos(facing)];
    const [cx, cz] = [
      tx + sx * 2.5 - Math.cos(facing) * 0.6,
      tz + sz * 2.5 - Math.sin(facing) * 0.6,
    ];
    const chapel = rectangle(cx, cz, 3.1, 3.2, facing);
    edges(chapel).forEach(([a, b], i) => {
      const wall = new Wall(batch, a, b, y);
      if (i !== 0) {
        wall.face(WHITE, 0, wall.length, -0.5, 2.3);
        return;
      }
      wall.face(WHITE, 0, 1, -0.5, 2.3);
      wall.face(WHITE, 2.1, 3.1, -0.5, 2.3);
      wall.face(WHITE, 1, 2.1, 1.95, 2.3);
      wall.window('door', 1, 2.1, 0, 1.95, -0.12, 0xd98f7a);
      wall.block(GREY, 0, 0.22, -0.5, 2.4, 0, 0.1);
      wall.block(GREY, 2.88, 3.1, -0.5, 2.4, 0, 0.1);
      wall.block(GREY, 0.88, 1, 0, 2.05, 0, 0.08);
      wall.block(GREY, 2.1, 2.22, 0, 2.05, 0, 0.08);
      wall.block(GREY, 0.88, 2.22, 1.95, 2.07, 0, 0.08);
      wall.block(GREY, 0, 3.1, 2.28, 2.42, 0, 0.14);
      for (let k = 0; k < 13; k++)
        wall.block(WHITE, 0.2 + k * 0.21, 0.3 + k * 0.21, 2.16, 2.26, 0, 0.09);
    });
    this.gable(chapel, y + 2.4, 0.95, CLAY, WHITE);
    this.part('Capilla', cx, y, cz, 3.4);

    // Fountain: paved apron, basin, raised trough with white discs and one tall jet.
    const [fx, fz] = at(facing, 0.3);
    const concrete = surface('concrete', { color: 0xc9c3b6, weather: 0.6 });
    this.solid(
      new THREE.CylinderGeometry(3.5, 3.6, 0.3, 8),
      surface('pavers', { color: 0xe7a48e }),
      fx,
      y + 0.05,
      fz,
    );
    const profile = [
      [2.7, 0],
      [2.7, 0.55],
      [2.45, 0.55],
      [2.45, 0.2],
      [1.15, 0.2],
      [1.15, 0.75],
      [0.95, 0.75],
      [0.95, 0.5],
      [0, 0.5],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    const bowl = surface('concrete', { color: 0xb9b3a5, side: THREE.DoubleSide });
    this.solid(new THREE.LatheGeometry(profile, 24), bowl, fx, y + 0.2, fz);
    const water = new THREE.MeshStandardMaterial({
      color: 0x3d6f78,
      roughness: 0.06,
      metalness: 0.25,
    });
    this.solid(
      new THREE.CylinderGeometry(2.45, 2.45, 0.04, 24),
      water,
      fx,
      y + 0.6,
      fz,
    ).castShadow = false;
    this.solid(
      new THREE.CylinderGeometry(0.95, 0.95, 0.04, 20),
      water,
      fx,
      y + 0.86,
      fz,
    ).castShadow = false;
    const discs = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10),
      concrete,
      26,
    );
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < 26; i++) {
      const turn = (i / 26) * Math.PI * 2;
      matrix.makeRotationFromEuler(new THREE.Euler(0, -turn, Math.PI / 2));
      matrix.setPosition(fx + Math.cos(turn) * 1.16, y + 0.72, fz + Math.sin(turn) * 1.16);
      discs.setMatrixAt(i, matrix);
    }
    this.group.add(discs);
    const spray = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.solid(new THREE.ConeGeometry(0.17, 3.3, 10, 1, true), spray, fx, y + 2.5, fz).castShadow =
      false;
    this.solid(new THREE.SphereGeometry(0.26, 10, 8), spray, fx, y + 3.9, fz).castShadow = false;
    this.part('Fuente', fx, y, fz, 4);

    // Sign of the municipality, towards the avenue.
    const [lx, lz] = at(-0.75, 0.74);
    const out = Math.atan2(lz - z, lx - x);
    for (const side of [-1.45, 1.45]) {
      const [px, pz] = [lx + Math.sin(out) * side, lz - Math.cos(out) * side];
      batch
        .at('plaster', px, pz)
        .color(0xf1efe8)
        .box(px, y - 0.3, pz, 0.35, 1.5, 0.3, out);
    }
    batch
      .at('plaster', lx, lz)
      .color(0xf4f2ec)
      .box(lx, y + 0.35, lz, 0.18, 0.62, 2.6, out);
    this.notice(
      ['Los Salias'],
      { width: 2.4, height: 0.56, background: '#f4f2ec', color: '#3a3c3f' },
      lx + Math.cos(out) * 0.1,
      y + 0.38,
      lz + Math.sin(out) * 0.1,
      out,
    );
    this.part('Letrero Los Salias', lx, y, lz, 1.2);

    // Miniature houses with their fronts outwards.
    const houses: [string, number, number, number, number, number][] = [
      ['Casita amarilla', 1.35, 0.68, 5.2, 3.1, 0xe3cf6a],
      ['Casita azul', 2.75, 0.66, 5.8, 2.6, 0x1fa3b8],
      ['Casita ocre', 4.9, 0.7, 4.2, 2.7, 0xe0b04c],
    ];
    for (const [name, turn, far, width, tall, color] of houses) {
      const [hx, hz] = at(turn, far);
      const house = rectangle(hx, hz, width, 2.4, turn);
      const paint: Paint = ['plaster', color];
      edges(house).forEach(([a, b], i) => {
        const wall = new Wall(batch, a, b, y);
        wall.face(paint, 0, wall.length, -0.5, tall);
        if (i !== 0) return;
        for (const u of [width * 0.32, width * 0.66]) {
          wall.window('door', u - 0.38, u + 0.38, 0, 2, 0.03);
          wall.block(WHITE, u - 0.5, u - 0.38, 0, 2.1, 0, 0.06);
          wall.block(WHITE, u + 0.38, u + 0.5, 0, 2.1, 0, 0.06);
          wall.block(WHITE, u - 0.5, u + 0.5, 2, 2.12, 0, 0.06);
        }
        wall.block(['plaster', 0x7b3b2b], 0, width, -0.3, 0.45, 0, 0.03);
      });
      this.gable(house, y + tall, 0.8, CLAY, paint, 0.4, false);
      this.part(name, hx, y, hz, tall + 0.8);
    }
    this.mark('Redoma de San Antonio', x, y, z, 6.5);
  }

  /**
   * Two tapered steel panels that lean on each other, pierced with stars and circles,
   * with a yellow collar and two horns, as in the 2024 video. Its size is estimated.
   */
  rosalito() {
    const { x, z, y } = this.ring('ring-rosalito');
    const base = this.batch.at('concrete', x, z).color(0xd8d4c8);
    base.box(x, y - 0.3, z, 3.6, 0.9, 1.7, -0.9);
    const steel = (color: number) =>
      new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, metalness: 0.1, clearcoat: 0.5 });
    const sculpture = new THREE.Group();
    sculpture.position.set(x, y + 0.6, z);
    sculpture.rotation.y = 0.9 + Math.PI;
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      sculpture.add(mesh);
      return mesh;
    };
    const holes = [
      { at: [0, 0.75], size: 0.26, star: false },
      { at: [0.05, 1.5], size: 0.3, star: true },
      { at: [-0.04, 2.25], size: 0.17, star: false },
      { at: [0.02, 2.85], size: 0.2, star: true },
    ];
    for (const [side, color] of [
      [-1, 0xb5302f],
      [1, 0x2fa0d0],
    ]) {
      const panel = new THREE.Shape();
      panel.moveTo(-0.72, 0).lineTo(0.72, 0).lineTo(0.3, 3.7).lineTo(-0.3, 3.7).closePath();
      for (const { at, size, star } of holes) {
        const hole = new THREE.Path();
        const corners = star ? 10 : 24;
        for (let k = 0; k <= corners; k++) {
          const turn = (k / corners) * Math.PI * 2 + Math.PI / 2;
          const reach = star && k % 2 ? size * 0.45 : size;
          const point = [at[0] + Math.cos(turn) * reach, at[1] + Math.sin(turn) * reach] as const;
          if (k) hole.lineTo(...point);
          else hole.moveTo(...point);
        }
        panel.holes.push(hole);
      }
      const plate = new THREE.ExtrudeGeometry(panel, {
        depth: 0.05,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 2,
      });
      const mesh = add(plate, steel(color));
      mesh.position.x = side * 0.78;
      mesh.rotation.z = side * 0.17;
      const horn = new THREE.CatmullRomCurve3(
        [
          [0.12, 3.75],
          [0.22, 4.3],
          [0.62, 4.75],
          [1.12, 4.7],
          [1.22, 4.32],
          [0.98, 4.18],
        ].map(([across, up]) => new THREE.Vector3(across * side, up, 0.02)),
      );
      add(new THREE.TubeGeometry(horn, 48, 0.075, 12), steel(color));
    }
    const collar = add(new THREE.TorusGeometry(0.36, 0.13, 14, 36), steel(0xe6b01f));
    collar.position.y = 3.6;
    collar.rotation.x = Math.PI / 2;
    this.group.add(sculpture);
    this.part('Escultura de Rosalito', x, y, z, 5.4);
    this.mark('Redoma de Rosalito', x, y, z, 5.4);
  }

  /** Double-leg totem with a maroon head. The real one carries a trademark; this one, the place name. */
  totem() {
    const [x, z] = this.freeSpot(-287, 8, 3.5);
    const y = this.world.meshHeight(x, z);
    const legs = this.batch.at('concrete', x, z).color(0xc4c5b0);
    for (const side of [-0.62, 0.62]) legs.box(x + side, y - 1, z, 0.6, 16.6, 0.9);
    for (let v = 2; v < 15; v += 2.2) legs.box(x, y + v, z, 0.7, 0.18, 0.5);
    const head = this.solid(
      new THREE.SphereGeometry(1, 28, 18),
      new THREE.MeshStandardMaterial({ color: 0x8e2233, roughness: 0.4 }),
      x,
      y + 16.4,
      z,
    );
    head.scale.set(0.55, 1.45, 2.7);
    const words = { width: 3.6, height: 1.5, background: '#8e2233', color: '#ffffff' };
    for (const heading of [0, Math.PI])
      this.notice(
        [{ text: 'Los Altos', size: 1.6 }, 'CENTRO COMERCIAL'],
        words,
        x + Math.cos(heading) * 0.56,
        y + 15.7,
        z,
        heading,
      );
    this.part('Tótem', x, y, z, 17.9);
    this.mark('Tótem de Los Altos', x, y, z, 17.9);
  }

  /** Nearest place to a point that keeps `room` metres of distance to every road. */
  freeSpot(x: number, z: number, room: number): Point {
    for (let far = 0; far < 60; far += 1.5) {
      for (let k = 0; k < 24; k++) {
        const [px, pz] = [x + Math.cos(k * 0.262) * far, z + Math.sin(k * 0.262) * far];
        const free =
          this.world.network.hits(px, pz).every((hit) => hit.margin > room) &&
          this.world.buildings.every(
            ({ outline }) =>
              Math.abs(outline[0][0] - px) > 200 ||
              nearest([...outline, outline[0]], px, pz).distance > room,
          );
        if (free) return [px, pz];
      }
    }
    return [x, z];
  }

  /** Petrol station: long red canopy with white stripes on red columns. */
  petrolStation() {
    const avenue = this.world.network.roads.find((road) => road.id === 'westbound')!;
    const hit = nearest(avenue.points, -648, 8);
    const [a, b] = [avenue.points[hit.index], avenue.points[hit.index + 1]];
    const heading = Math.atan2(a[1] - b[1], a[0] - b[0]);
    // To the north of the avenue.
    const [nx, nz] = [Math.sin(heading), -Math.cos(heading)];
    const [x, z] = [a[0] + nx * 19, a[1] + nz * 19];
    const at = (along: number, across: number): Point => [
      x + Math.cos(heading) * along + nx * across,
      z + Math.sin(heading) * along + nz * across,
    ];
    const corners = [-18, 0, 18].flatMap((along) => [at(along, -9), at(along, 0), at(along, 9)]);
    const y = Math.max(...corners.map((corner) => this.world.meshHeight(...corner))) + 0.12;
    const slab = this.batch.at('concrete', x, z).color(0xb5b2aa);
    slab.box(x, y - 4, z, 40, 4, 20, heading);
    const red = this.batch.at('plaster', x, z);
    red.color(0xc4342b).box(x, y + 4.6, z, 34, 0.95, 10, heading);
    red.color(0xf6f4ee);
    for (const level of [4.78, 5.2]) red.box(x, y + level, z, 34.06, 0.12, 10.06, heading);
    red.box(x, y + 4.56, z, 33.6, 0.05, 9.6, heading);
    for (const along of [-13, -4.4, 4.4, 13]) {
      const [cx, cz] = at(along, 0);
      this.batch.at('metal', x, z).color(0xb3262b).box(cx, y, cz, 0.5, 4.6, 0.5, heading);
      slab.color(0xd6d3ca).box(cx, y, cz, 5, 0.2, 1.3, heading);
      for (const shift of [-1.5, 1.5]) {
        const [px, pz] = at(along + shift, 0);
        this.batch
          .at('metal', x, z)
          .color(0xe9e9e6)
          .box(px, y + 0.2, pz, 0.8, 1.75, 0.55, heading);
        this.batch
          .at('metal', x, z)
          .color(0xc4342b)
          .box(px, y + 1.6, pz, 0.82, 0.36, 0.57, heading);
        this.batch
          .at('glass', x, z)
          .color(0x202a30)
          .box(px, y + 1.15, pz, 0.5, 0.32, 0.6, heading);
      }
      this.part('Surtidor', cx, y, cz, 4.6);
    }
    this.part('Marquesina', x, y, z, 5.55);
    this.mark('Estación de servicio', x, y, z, 5.55);
  }

  /** Two storeys behind exposed columns, triangular murals and folded concrete teeth. */
  losAltos(building: Building) {
    const { outline, id } = building;
    const { batch } = this;
    const next = variation(id);
    const y = building.y;
    const look: Look = {
      wall: ['plaster', 0xc9c9c4],
      accent: ['concrete', 0xa5a7a8],
      windows: ['louvre', 'dark'],
      floor: 3.4,
    };
    const ground = 4;
    const top = 11;
    let windows = 0;
    const bay = (wall: Wall) => Math.round(wall.length / 7.5);
    const walls = edges(outline).map(([a, b]) => new Wall(batch, a, b, y));
    const south = walls.filter((wall) => Math.sin(wall.heading) > 0.5 && wall.length >= 12);
    // The shops keep the pace of the columns, so that none hides a sign.
    const rows = rowsOf(this.world, building.id, south, (wall) => bay(wall) * 2);
    for (const wall of walls) {
      wall.face(['concrete', 0xaaa69b], 0, wall.length, -6, 0);
      if (!south.includes(wall)) {
        groundFloor(wall, 'plain', look, ground, next);
        mural(wall, 0, wall.length, ground, 7.6, next);
        wall.face(look.wall, 0, wall.length, 7.6, top);
      } else {
        const bays = bay(wall);
        groundFloor(wall, 'shops', look, ground, next, { row: rows.get(wall), pairs: true });
        const w = wall.length / bays;
        for (let i = 0; i < bays; i++) {
          mural(wall, i * w + 0.35, (i + 1) * w - 0.35, ground, 8.1, next);
          wall.block(['concrete', 0x9b9d9f], i * w - 0.35, i * w + 0.35, 0, top, 0, 0.55);
          for (let k = 0; k < 3; k++) {
            const s = (w - 0.7) / 3;
            wall.window(
              k === 1 ? 'louvre' : 'dark',
              i * w + 0.35 + s * k,
              i * w + 0.35 + s * (k + 1),
              8.1,
              9.6,
              0.02,
            );
          }
          wall.face(look.wall, i * w, (i + 1) * w, 9.6, top);
        }
        // Folded canopy: one tooth every 2.5 m.
        const teeth = Math.round(wall.length / 2.5);
        const t = wall.length / teeth;
        for (let i = 0; i < teeth; i++) {
          const [u0, um, u1] = [i * t, (i + 0.5) * t, (i + 1) * t];
          if (i > teeth * 0.74) {
            barrel(wall, u0, u1);
            continue;
          }
          const concrete: Paint = ['concrete', 0xb7b9ba];
          wall.patch(concrete, [
            [u0, 9.9, 0],
            [u0, 9.9, 1.6],
            [um, 11.1, 1.6],
            [um, 11.1, 0],
          ]);
          wall.patch(concrete, [
            [um, 11.1, 0],
            [um, 11.1, 1.6],
            [u1, 9.9, 1.6],
            [u1, 9.9, 0],
          ]);
          wall.patch(concrete, [
            [u0, 9.9, 1.6],
            [u1, 9.9, 1.6],
            [um, 11.1, 1.6],
            [um, 11.1, 1.6],
          ]);
          wall.patch(concrete, [
            [u0, 9.88, 0],
            [u1, 9.88, 0],
            [u1, 9.88, 1.6],
            [u0, 9.88, 1.6],
          ]);
        }
        const [sx, , sz] = wall.point(wall.length * 0.3, 0, 0.66);
        this.notice(
          ['SUPERMERCADO', { text: 'LOS ALTOS', size: 1.4 }],
          { width: 9, height: 2.6, background: '#8e2233', color: '#ffffff' },
          sx,
          y + 5.1,
          sz,
          wall.heading,
        );
        const [ex, , ez] = wall.point(wall.length * 0.72, 0, 1.36);
        this.notice(
          ['ESTACIONAMIENTO'],
          { width: 6, height: 0.7, background: '#2f7f86', color: '#ffffff' },
          ex,
          y + 3.55,
          ez,
          wall.heading,
        );
      }
      windows += wall.windows;
    }
    cap(batch, ['sheet', 0x9fb59b], outline, y + top);
    const [x, z] = centroid(outline);
    const [p, q] = longest(outline);
    const heading = Math.atan2(q[1] - p[1], q[0] - p[0]);
    for (let i = -4; i <= 4; i++) {
      const [sx, sz] = [x + Math.cos(heading) * i * 13, z + Math.sin(heading) * i * 13];
      batch
        .at('sheet', sx, sz)
        .color(0x8fae8c)
        .box(sx, y + top, sz, 6, 1.7, 26, heading);
      batch
        .at('glass', sx, sz)
        .color(0x5f7c88)
        .box(
          sx + Math.cos(heading) * 3.02,
          y + top + 0.2,
          sz + Math.sin(heading) * 3.02,
          0.06,
          1.3,
          25.6,
          heading,
        );
    }
    this.registry.add('building', String(id), x, y, z, top + 1.7, { floors: 2, windows, outline });
    this.mark('Centro Comercial Los Altos', x, y, z, top + 1.7);
  }

  /** Curved glass drum, terracotta wings and cream crown in front of the Rosalito roundabout. */
  plaza(building: Building) {
    const { outline, y, id } = building;
    const { batch } = this;
    const next = variation(id);
    const look: Look = {
      wall: ['plaster', 0xc05c47],
      accent: ['plaster', 0x8a3d2f],
      parapet: ['plaster', 0xe6e0d0],
      windows: ['dark', 'dark', 'barred', 'blinds'],
      floor: 3.3,
    };
    const top = 3.2 + look.floor * 3;
    let windows = 0;
    const walls = edges(outline).map(([a, b]) => new Wall(batch, a, b, y));
    const fronts = walls.filter(({ heading, length }) => Math.sin(heading) < 0.35 && length >= 3);
    const rows = rowsOf(this.world, id, fronts);
    for (const wall of walls) {
      wall.face(['plaster', 0x7a2c28], 0, wall.length, -6, 0.2);
      const front = Math.sin(wall.heading) < 0.35;
      groundFloor(wall, front ? 'shops' : 'blank', look, 3.2, next, { row: rows.get(wall) });
      facade(wall, front ? 'WW_' : '_w_', look, 3, 3.2, next, front);
      if (front) {
        for (const v of [3.4, 6.35])
          wall.block(
            ['plaster', 0x1e4f9e],
            wall.length * 0.1,
            wall.length * 0.8,
            v,
            v + 0.55,
            0.05,
            0.2,
          );
        for (let i = 0; i < wall.length / 0.5 - 1; i++)
          for (let k = 0; k < 2; k++)
            if ((i + k) % 2)
              wall.face(
                ['plaster', 0x2a5fb2],
                i * 0.5,
                i * 0.5 + 0.5,
                top - 0.9 + k * 0.45,
                top - 0.45 + k * 0.45,
                0.02,
              );
      }
      windows += wall.windows;
    }
    flatRoof(batch, outline, y + top, look, next, { rooms: 1, parapet: 1 });
    // The corner that looks at the roundabout.
    const island = this.ring('ring-rosalito');
    const corner = outline.reduce((best, point) =>
      Math.hypot(point[0] - island.x, point[1] - island.z) <
      Math.hypot(best[0] - island.x, best[1] - island.z)
        ? point
        : best,
    );
    const [mx, mz] = centroid(outline);
    const back = Math.hypot(mx - corner[0], mz - corner[1]);
    const [dx, dz] = [
      corner[0] + ((mx - corner[0]) / back) * 3.4,
      corner[1] + ((mz - corner[1]) / back) * 3.4,
    ];
    const glass = new THREE.MeshStandardMaterial({
      // Smoky brown glass.
      color: 0x2c2520,
      roughness: 0.07,
      metalness: 0.7,
    });
    const cream = surface('plaster', { color: 0xe6e0d0 });
    this.solid(new THREE.CylinderGeometry(5, 5, 7.6, 40), glass, dx, y + 3.4 + 3.8, dz);
    this.solid(new THREE.CylinderGeometry(5.25, 5.25, 0.5, 40), cream, dx, y + 3.3, dz);
    this.solid(new THREE.CylinderGeometry(5.35, 5.35, 1.2, 40), cream, dx, y + 11.6, dz);
    this.solid(new THREE.CylinderGeometry(3.3, 3.3, 2.8, 32), glass, dx, y + 13.6, dz);
    this.solid(new THREE.CylinderGeometry(3.6, 3.6, 0.3, 32), cream, dx, y + 15.1, dz);
    const black = batch.at('metal', dx, dz).color(0x0e0e10);
    for (let i = 0; i < 26; i++) {
      const turn = (i / 26) * Math.PI * 2;
      black.box(
        dx + Math.cos(turn) * 5.02,
        y + 3.5,
        dz + Math.sin(turn) * 5.02,
        0.1,
        7.5,
        0.1,
        turn,
      );
    }
    for (let k = 1; k < 5; k++) {
      const hoop = this.solid(
        new THREE.TorusGeometry(5.03, 0.045, 5, 48),
        new THREE.MeshStandardMaterial({ color: 0x0e0e10 }),
        dx,
        y + 3.5 + k * 1.52,
        dz,
      );
      hoop.rotation.x = Math.PI / 2;
    }
    const outward = Math.atan2(corner[1] - mz, corner[0] - mx);
    const [px, pz] = [dx + Math.cos(outward) * 3.9, dz + Math.sin(outward) * 3.9];
    this.solid(
      new THREE.CylinderGeometry(0.36, 0.36, 3.3, 20),
      surface('stone', { color: 0xd8c9a8 }),
      px,
      y + 1.6,
      pz,
    );
    // Turquoise awning and the tall lime sign beside the drum.
    const wing = batch.at('plaster', dx, dz).color(0x1fb5c4);
    wing.box(
      dx + Math.cos(outward + 0.95) * 5.6,
      y + 3.45,
      dz + Math.sin(outward + 0.95) * 5.6,
      1.5,
      0.4,
      4.6,
      outward + 0.95,
    );
    this.notice(
      ['P', 'L', 'A', 'Z', 'A'],
      { width: 1.1, height: 5.6, background: '#c6d63a', color: '#1d2a18' },
      dx + Math.cos(outward - 0.85) * 5.5,
      y + 7.6,
      dz + Math.sin(outward - 0.85) * 5.5,
      outward - 0.85,
    );
    this.part('Columna redonda', px, y, pz, 3.3);
    this.part('Tambor de vidrio', dx, y, dz, 15.2);
    this.notice(
      ['C.C. SAN ANTONIO', 'PLAZA'],
      { width: 5.4, height: 1.5, background: '#a8603f', color: '#1c1a18' },
      dx + Math.cos(outward) * 5.45,
      y + 10.9,
      dz + Math.sin(outward) * 5.45,
      outward,
    );
    const [x, z] = centroid(outline);
    this.registry.add('building', String(id), x, y, z, 15.2, { floors: 4, windows, outline });
    this.mark('Centro Comercial San Antonio Plaza', x, y, z, 15.2);
  }

  /** White gabled hall with a navy band. */
  theatre(building: Building) {
    const { y, id } = building;
    const [x, z] = centroid(building.outline);
    const [p, q] = longest(building.outline);
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const along = Math.atan2(q[1] - p[1], q[0] - p[0]);
    // The gable looks at the avenue forecourt, on the west side.
    const heading = Math.cos(along) > 0 ? along + Math.PI : along;
    const hall = rectangle(x, z, 16, long, heading);
    let windows = 0;
    edges(hall).forEach(([a, b], i) => {
      const wall = new Wall(this.batch, a, b, y);
      wall.face(['concrete', 0xaaa69b], 0, wall.length, -5, 0);
      wall.face(WHITE, 0, wall.length, 0, 6.5);
      wall.face(['plaster', 0x15255a], 0, wall.length, 3.5, 4.8, 0.02);
      if (i === 0) {
        for (let k = 0; k < 2; k++)
          wall.window('glassdoor', 5.6 + k * 1.7, 7.3 + k * 1.7, 0, 2.9, 0.03);
        wall.window('dark', 11.8, 14, 2.4, 3, 0.03);
        const [sx, , sz] = wall.point(8, 0, 0.05);
        this.notice(
          [{ text: 'TEATRO MUNICIPAL LOS SALIAS', size: 1.3 }, '“UN ESPACIO PARA LA LIBERTAD”'],
          { width: 13, height: 1.2, background: '#15255a', color: '#ffffff' },
          sx,
          y + 3.55,
          sz,
          wall.heading,
        );
      } else {
        for (let u = 4; u < wall.length - 2; u += 5) wall.window('dark', u, u + 2, 5.1, 5.8, 0.03);
      }
      windows += wall.windows;
    });
    this.gable(hall, y + 6.5, 2.6, ['sheet', 0xb9bdc0], WHITE, 0.7, true);
    this.registry.add('building', String(id), x, y, z, 9.1, { floors: 1, windows, outline: hall });
    this.mark('Teatro Municipal', x, y, z, 9.1);
  }

  /** Four-slope roof over a square plan. */
  private pyramid(plan: readonly Point[], y: number, rise: number, scale: number) {
    const [cx, cz] = centroid(plan);
    const builder = this.batch.at('tiles', cx, cz).color(0xffffff);
    for (const [a, b] of edges(plan)) {
      const out = ([x, z]: Point): [number, number, number] => [
        cx + (x - cx) * scale,
        y,
        cz + (z - cz) * scale,
      ];
      const width = Math.hypot(b[0] - a[0], b[1] - a[1]) * scale;
      builder.triangle(
        out(a),
        out(b),
        [cx, y + rise, cz],
        [0, 0],
        [width, 0],
        [width / 2, width * 0.7],
      );
    }
  }

  /** Two slopes. The triangle is over the first wall, or over its neighbours. */
  private gable(
    plan: readonly Point[],
    y: number,
    rise: number,
    roof: Paint,
    wall: Paint,
    eave = 0.25,
    overFirst = true,
  ) {
    const [a, b, c, d] = plan;
    const [cx, cz] = centroid(plan);
    const lerp = (p: Point, q: Point, t: number): Point => [
      p[0] + (q[0] - p[0]) * t,
      p[1] + (q[1] - p[1]) * t,
    ];
    const [f0, f1, b1, b0] = overFirst ? [a, b, c, d] : [b, c, d, a];
    const [t0, t1] = [lerp(f0, f1, 0.5), lerp(b0, b1, 0.5)];
    const ends = this.batch.at(wall[0], cx, cz).color(wall[1]);
    const width = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]);
    const up = (p: Point, v: number): [number, number, number] => [p[0], y + v, p[1]];
    ends.triangle(up(f0, 0), up(f1, 0), up(t0, rise), [0, 0], [width, 0], [width / 2, rise]);
    ends.triangle(up(b1, 0), up(b0, 0), up(t1, rise), [0, 0], [width, 0], [width / 2, rise]);
    const [rx, rz] = [t0[0] - t1[0], t0[1] - t1[1]];
    const length = Math.hypot(rx, rz) || 1;
    const [ex, ez] = [(rx / length) * eave, (rz / length) * eave];
    const [sx, sz] = [((f1[0] - f0[0]) / width) * eave, ((f1[1] - f0[1]) / width) * eave];
    const drop = (rise / (width / 2)) * eave;
    const slope = Math.hypot(width / 2, rise) + eave;
    const tiles = this.batch.at(roof[0], cx, cz).color(roof[1]);
    const lift = 0.06;
    const uv = [
      [0, 0],
      [length, 0],
      [length, slope],
      [0, slope],
    ] as const;
    tiles.quad(
      [f1[0] + sx + ex, y - drop + lift, f1[1] + sz + ez],
      [b1[0] + sx - ex, y - drop + lift, b1[1] + sz - ez],
      [t1[0] - ex, y + rise + lift, t1[1] - ez],
      [t0[0] + ex, y + rise + lift, t0[1] + ez],
      [uv[0], uv[1], uv[2], uv[3]],
    );
    tiles.quad(
      [b0[0] - sx - ex, y - drop + lift, b0[1] - sz - ez],
      [f0[0] - sx + ex, y - drop + lift, f0[1] - sz + ez],
      [t0[0] + ex, y + rise + lift, t0[1] + ez],
      [t1[0] - ex, y + rise + lift, t1[1] - ez],
      [uv[0], uv[1], uv[2], uv[3]],
    );
  }

  /** Extra pieces on buildings that already follow a style. */
  signs(buildings: ReadonlyMap<number, Building>, heights: ReadonlyMap<number, number>) {
    const front = (id: number) => {
      const building = buildings.get(id)!;
      const avenue = this.world.network.roads.find((road) => road.id === 'westbound')!.points;
      const walls = edges(building.outline).map(([a, b]) => new Wall(this.batch, a, b, building.y));
      const score = (wall: Wall) => {
        const [x, , z] = wall.point(wall.length / 2, 0, 4);
        return nearest(avenue, x, z).distance - Math.min(wall.length, 25) * 0.5;
      };
      return walls.reduce((best, wall) => (score(wall) < score(best) ? wall : best));
    };
    const hang = (
      id: number,
      lines: (string | Line)[],
      width: number,
      height: number,
      v: number,
      d: number,
      background: string,
      color: string,
    ) => {
      const wall = front(id);
      const [x, y, z] = wall.point(wall.length / 2, v, d);
      this.notice(lines, { width, height, background, color }, x, y, z, wall.heading);
    };
    const place = (name: string, ...ids: number[]) => {
      const spots = ids.map((id) => centroid(buildings.get(id)!.outline));
      const [x, z] = centroid(spots);
      this.mark(
        name,
        x,
        buildings.get(ids[0])!.y,
        z,
        Math.max(...ids.map((id) => heights.get(id)!)),
      );
    };
    // Deep canopy of smooth rust-brown render over beige stone columns.
    const office = front(525928368);
    office.block(['plaster', 0x9c6650], 0, office.length, 4, 5.5, 0, 1.6);
    for (let u = 0.6; u < office.length; u += (office.length - 1.2) / 5)
      office.block(['stone', 0xf0e0c4], u - 0.4, u + 0.4, 0, 4, 0.5, 1.3);
    hang(525928368, ['OFICENTRO EL PICACHO'], 13, 1, 4.75, 1.64, '#8a5a45', '#fff6e0');
    place('Oficentro El Picacho', 525928368);
    place('Residencias Bosque Tamanaco', 525910974, 525910975);
    hang(352614334, ['CENTRO COMERCIAL DON BLAS'], 12, 0.9, 6.1, 1.25, '#f3efe2', '#7b2d20');
    place('Centro Comercial Don Blas', 382677838, 352614334, 382677858);
    hang(330285700, ['BOMBEROS DE SAN ANTONIO'], 14, 1, 4.4, 1.4, '#d6d1c5', '#c1251c');
    hang(384320733, ['COMPLEJO CULTURAL Y DEPORTIVO'], 13, 1, 6, 0.2, '#f3f3ef', '#15255a');
    hang(
      820001646,
      ['UNIDAD EDUCATIVA NACIONAL', 'MIGUEL JOSÉ SANZ'],
      9,
      1.4,
      3.6,
      0.25,
      '#f4f4f0',
      '#20242a',
    );
    hang(382677827, ['ZONA COMERCIAL LOS CASTORES'], 12, 0.9, 11.4, 0.15, '#a34e3a', '#fff4e6');
    hang(1, ['AMBULATORIO', 'ROSARIO MILANO'], 6, 1.2, 2.5, 1.4, '#efe3c2', '#7a2b1f');
    hang(2, ['U.E. DR. JOSÉ MANUEL SISO MARTÍNEZ'], 14, 0.8, 5.4, 0.2, '#f4f4f0', '#b3231e');
    hang(3, ['SATMIR'], 3.4, 0.8, 3.1, 0.2, '#f4f4f0', '#1e4f9e');
    hang(5, ['EL GALPÓN'], 7, 1, 4.6, 0.2, '#26282b', '#f2c21b');
    hang(6, ['LA FRUTERÍA'], 5, 0.8, 2.9, 1.45, '#2f7d3a', '#fff6e0');
    // Colour blocks along the roof of the bank.
    const bank = front(341476707);
    const colors = [0xc8413c, 0x2b62b0, 0x2a8d8f, 0xe88a2c, 0x7a4a94];
    const count = Math.round(bank.length / 3);
    for (let i = 0; i < count; i++) {
      const w = bank.length / count;
      bank.block(['plaster', colors[i % colors.length]], i * w, (i + 1) * w, 7, 7.95, 0.05, 0.35);
    }
    const [bx, by, bz] = bank.point(bank.length / 2, 5.8, 0.4);
    this.notice(
      ['BANCO'],
      { width: 6, height: 1, background: '#ffffff', color: '#b3231e' },
      bx,
      by,
      bz,
      bank.heading,
    );
  }

  overpass() {
    const [deck] = this.registry.list('overpass');
    this.mark(deck.name, deck.x, deck.y, deck.z, deck.height);
  }
}

/** Rounded canopy of the east part of Los Altos. */
function barrel(wall: Wall, u0: number, u1: number) {
  const paint: Paint = ['concrete', 0xbdbcb4];
  const [middle, radius, pieces] = [(u0 + u1) / 2, (u1 - u0) / 2, 10];
  const at = (k: number, reach: number): [number, number] => {
    const turn = Math.PI * (1 - k / pieces);
    return [middle + Math.cos(turn) * reach, 9.8 + Math.sin(turn) * reach];
  };
  for (let k = 0; k < pieces; k++) {
    const [[a, va], [b, vb]] = [at(k, radius), at(k + 1, radius)];
    const [[c, vc], [d, vd]] = [at(k, radius * 0.86), at(k + 1, radius * 0.86)];
    wall.patch(paint, [
      [a, va, 2],
      [b, vb, 2],
      [b, vb, 0],
      [a, va, 0],
    ]);
    wall.patch(paint, [
      [c, vc, 2],
      [d, vd, 2],
      [b, vb, 2],
      [a, va, 2],
    ]);
    wall.patch(paint, [
      [c, vc, 0],
      [d, vd, 0],
      [d, vd, 2],
      [c, vc, 2],
    ]);
  }
}
