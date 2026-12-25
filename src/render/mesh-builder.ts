import * as THREE from 'three';

export type Vec = readonly [number, number, number];
type Uv = readonly [number, number];

/** Collects flat faces and turns them into one mesh. */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private tint = new THREE.Color(1, 1, 1);
  private tinted = false;

  color(value: THREE.ColorRepresentation) {
    this.tint = new THREE.Color(value);
    this.tinted = true;
    return this;
  }

  triangle(a: Vec, b: Vec, c: Vec, ua: Uv, ub: Uv, uc: Uv) {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const size = Math.hypot(n[0], n[1], n[2]);
    if (size < 1e-9) return;
    this.positions.push(...a, ...b, ...c);
    this.uvs.push(...ua, ...ub, ...uc);
    for (let i = 0; i < 3; i++) {
      this.normals.push(n[0] / size, n[1] / size, n[2] / size);
      this.colors.push(this.tint.r, this.tint.g, this.tint.b);
    }
  }

  /** Corners in counter-clockwise order seen from the visible side. */
  quad(a: Vec, b: Vec, c: Vec, d: Vec, uv?: readonly [Uv, Uv, Uv, Uv]) {
    const width = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const height = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const [ua, ub, uc, ud] = uv ?? [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ];
    this.triangle(a, b, c, ua, ub, uc);
    this.triangle(a, c, d, ua, uc, ud);
  }

  /** Box centred on x and z, standing on `y`, turned by `heading` like a vehicle. */
  box(x: number, y: number, z: number, length: number, height: number, width: number, heading = 0) {
    const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
    const at = (along: number, up: number, across: number): Vec => [
      x + (ux * along * length) / 2 - (uz * across * width) / 2,
      y + up * height,
      z + (uz * along * length) / 2 + (ux * across * width) / 2,
    ];
    this.quad(at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1));
    this.quad(at(1, 0, -1), at(-1, 0, -1), at(-1, 1, -1), at(1, 1, -1));
    this.quad(at(1, 0, 1), at(1, 0, -1), at(1, 1, -1), at(1, 1, 1));
    this.quad(at(-1, 0, -1), at(-1, 0, 1), at(-1, 1, 1), at(-1, 1, -1));
    this.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1));
    this.quad(at(-1, 0, -1), at(1, 0, -1), at(1, 0, 1), at(-1, 0, 1));
  }

  get empty() {
    return this.positions.length === 0;
  }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    if (this.tinted)
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    return geometry;
  }

  mesh(material: THREE.Material, cast = true): THREE.Mesh {
    const mesh = new THREE.Mesh(this.geometry(), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    return mesh;
  }
}
