import * as THREE from 'three';
import type { World } from '../site/world';
import { surface } from './materials/surface';
import { MeshBuilder } from './mesh-builder';
import type { Registry } from './registry';
import { board, signMaterial } from './signs';

/** Concrete barriers, drums and a notice on every street that is not built yet. */
export function buildRoadblocks(world: World, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const concrete = new MeshBuilder();
  const paint = new MeshBuilder();
  const posts = new MeshBuilder();
  const drums: THREE.Vector3[] = [];
  const notice = signMaterial(
    [{ text: 'VÍA CERRADA', size: 1.5 }, { text: 'Próxima zona del juego' }],
    { width: 2.4, height: 0.9, background: '#f08a1d', color: '#15191c', border: '#15191c' },
  );

  for (const { x, z, y, heading, half, name } of world.closures) {
    const [ux, uz] = [Math.cos(heading), Math.sin(heading)];
    const place = (along: number, across: number) =>
      [x + ux * along - uz * across, z + uz * along + ux * across] as const;
    const pieces = Math.max(2, Math.round((half * 2 + 1.2) / 2));
    const width = (half * 2 + 1.2) / pieces;
    for (let i = 0; i < pieces; i++) {
      const [px, pz] = place(0, (i - (pieces - 1) / 2) * width);
      const turned = heading + Math.PI / 2 + ((i % 2) - 0.5) * 0.08;
      concrete.box(px, y - 0.1, pz, width - 0.08, 0.35, 0.62, turned);
      concrete.box(px, y + 0.25, pz, width - 0.08, 0.7, 0.28, turned);
      for (let k = 0; k < 4; k++) {
        const shift = ((k - 1.5) * (width - 0.1)) / 4;
        paint.color(k % 2 ? 0xf2efe6 : 0xe5631b);
        const [sx, sz] = [px + Math.cos(turned) * shift, pz + Math.sin(turned) * shift];
        paint.box(sx, y + 0.5, sz, (width - 0.1) / 4, 0.32, 0.3, turned);
      }
    }
    for (const across of [-half + 0.6, half - 0.6]) {
      const [px, pz] = place(-0.95, across);
      drums.push(new THREE.Vector3(px, y, pz));
    }
    for (const across of [-0.9, 0.9]) {
      const [px, pz] = place(0.35, across);
      posts.box(px, y, pz, 0.08, 2.2, 0.08, heading);
    }
    const [bx, bz] = place(0.29, 0);
    group.add(board(notice, bx, y + 1.3, bz, 2.4, 0.9, heading + Math.PI));
    registry.add('roadblock', name, x, y, z, 0.95);
  }

  const drum = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.24, 0.29, 0.95, 16),
    surface('plaster', { color: 0xf06a1c, weather: 0.5 }),
    drums.length,
  );
  const bands = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.267, 0.278, 0.13, 16, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf6f4ec, roughness: 0.35 }),
    drums.length * 2,
  );
  const matrix = new THREE.Matrix4();
  drums.forEach(({ x, y, z }, i) => {
    drum.setMatrixAt(i, matrix.makeTranslation(x, y + 0.475, z));
    bands.setMatrixAt(i * 2, matrix.makeTranslation(x, y + 0.36, z));
    bands.setMatrixAt(i * 2 + 1, matrix.makeTranslation(x, y + 0.66, z));
  });
  for (const mesh of [drum, bands]) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  group.add(
    concrete.mesh(surface('concrete', { weather: 0.8 })),
    paint.mesh(surface('plaster', { vertexColors: true, weather: 0.7 })),
    posts.mesh(surface('sheet-metal', { color: 0x8b9094 })),
  );
  return group;
}
