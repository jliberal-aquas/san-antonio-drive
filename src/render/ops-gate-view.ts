import * as THREE from 'three';
import type { World } from '../site/world';
import { frames } from './ground-view';
import { plain, surface } from './materials/surface';
import { MeshBuilder } from './mesh-builder';
import type { Registry } from './registry';

/** Open gate and guard booth on the private road to the towers, as photographed in 2017. */
export function buildOpsGate(world: World, registry: Registry): THREE.Group {
  const group = new THREE.Group();
  const road = world.network.roads.find((item) => item.id === '167194632-0');
  if (!road) return group;
  const i = road.stations.findIndex((station) => station > 14);
  const frame = frames(road.points, false, road.stations)[i];
  const heading = Math.atan2(-frame.rx, frame.rz);
  const y = road.heights[i] + 0.1;
  const place = (along: number, across: number) =>
    [
      frame.x + Math.cos(heading) * along + frame.rx * across,
      frame.z + Math.sin(heading) * along + frame.rz * across,
    ] as const;

  const walls = new MeshBuilder();
  const bars = new MeshBuilder();
  const glass = new MeshBuilder();
  const roof = new MeshBuilder();
  const side = road.half + 2.7;
  const [bx, bz] = place(0, side + 0.4);
  walls.box(bx, y - 1, bz, 3.2, 3.8, 2.4, heading);
  roof.box(bx, y + 2.8, bz, 3.9, 0.22, 3.1, heading);
  glass.box(bx, y + 1.05, bz, 3.24, 1, 1.5, heading);
  glass.box(bx, y + 1.05, bz, 2, 1, 2.44, heading);
  const [px, pz] = place(0, -side + 0.5);
  walls.box(px, y - 1, pz, 0.6, 4.2, 0.6, heading);
  // Both leaves stand open, parallel to the road.
  for (const across of [side - 1.05, -side + 0.5]) {
    for (let k = 0; k <= 24; k++) {
      const [x, z] = place(2 + k * 0.13, across);
      bars.box(x, y + 0.05, z, 0.035, 2.5 + Math.sin((k / 24) * Math.PI) * 0.4, 0.035, heading);
    }
    for (const level of [0.12, 1.3, 2.4]) {
      const [x, z] = place(3.56, across);
      bars.box(x, y + level, z, 3.2, 0.07, 0.06, heading);
    }
  }
  group.add(
    walls.mesh(surface('plaster', { color: 0xe6e2d8, weather: 0.6 })),
    bars.mesh(plain(0x1b1b1d, 0.6, 0.4)),
    glass.mesh(plain(0x1a2227, 0.1, 0.3)),
    roof.mesh(surface('concrete')),
  );
  registry.add('gate', 'Entrada a las torres OPS', bx, y, bz, 2.9);
  return group;
}
