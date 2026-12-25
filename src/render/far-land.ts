import * as THREE from 'three';
import raw from '../../data/far-relief.json' with { type: 'json' };
import type { World } from '../site/world';
import { surface } from './materials/surface';
import type { Registry } from './registry';

/** How far this coarse land goes under the detailed one, so that no gap shows between them. */
const UNDER = 14;
/** Metres of the border where it goes from its own height to that of the detailed land. */
const BLEND = 260;

/** The mountains around the map: real heights every 120 m, without streets or houses. */
export function buildFarLand(world: World, registry: Registry): THREE.Mesh {
  const { x0, z0, step, columns, rows, heights } = raw;
  const { terrain } = world;
  const [east, south] = [
    terrain.x0 + (terrain.columns - 1) * terrain.cell,
    terrain.z0 + (terrain.rows - 1) * terrain.cell,
  ];
  /** Metres outside the detailed land; negative inside it. */
  const outside = (x: number, z: number) =>
    Math.max(terrain.x0 - x, x - east, terrain.z0 - z, z - south);
  const positions = new Float32Array(columns * rows * 3);
  const uvs = new Float32Array(columns * rows * 2);
  heights.forEach((height, i) => {
    const [x, z] = [x0 + (i % columns) * step, z0 + Math.floor(i / columns) * step];
    const away = outside(x, z);
    const edge = world.meshHeight(
      Math.min(Math.max(x, terrain.x0), east),
      Math.min(Math.max(z, terrain.z0), south),
    );
    const share = Math.min(1, Math.max(0, away / BLEND));
    const y = away <= 0 ? edge - UNDER : edge + (height - edge) * share - 1;
    positions.set([x, y, z], i * 3);
    uvs.set([x, z], i * 2);
  });
  const index: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const [x, z] = [x0 + c * step, z0 + r * step];
      const corners = [0, step].flatMap((a) => [0, step].map((b) => outside(x + a, z + b)));
      if (Math.max(...corners) <= 0) continue;
      const i = r * columns + c;
      index.push(i, i + columns, i + 1, i + 1, i + columns, i + columns + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geometry,
    surface('grass', { metres: 40, weather: 0.9, color: 0x8fa876 }),
  );
  mesh.name = 'far-land';
  const [right, bottom] = [x0 + (columns - 1) * step, z0 + (rows - 1) * step];
  registry.add('far-land', 'Montañas alrededor del mapa', 0, Math.min(...heights), 0, 0, {
    outline: [
      [x0, z0],
      [right, z0],
      [right, bottom],
      [x0, bottom],
    ],
  });
  return mesh;
}
