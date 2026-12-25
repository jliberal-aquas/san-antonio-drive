import * as THREE from 'three';
import { glow, SUN } from '../light/hour';
import { random } from '../../site/geometry';
import type { Registry } from '../registry';
import { CELL, cutout } from '../materials/scans';
import { surface } from '../materials/surface';
import { MeshBuilder, type Vec } from '../mesh-builder';

const CHUNK = 240;
/** Seconds, for the breeze. */
export const breeze = { value: 0 };

function leafTexture(paint: (draw: CanvasRenderingContext2D) => void, width = 256, height = 256) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  paint(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * Leaves are lit as one rounded crown, whichever side of a card is seen. They let the
 * sun through when it is behind them, and the breeze moves them.
 */
export function leafMaterial(map: THREE.Texture, sway = 0.05) {
  const material = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.95,
    envMapIntensity: 0.4,
    alphaTest: 0.4,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = breeze;
    shader.uniforms.uSunward = { value: SUN };
    shader.uniforms.uDark = glow;
    shader.uniforms.uSway = { value: sway };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uSway;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float gust = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23;
          float free = smoothstep(0.0, 3.0, transformed.y) * uSway;
          transformed.x += (sin(uTime * 1.3 + gust) + sin(uTime * 3.1 + gust + transformed.y + transformed.z * 2.0) * 0.35) * free;
          transformed.z += (cos(uTime * 1.1 + gust) + sin(uTime * 3.7 + gust + transformed.x * 2.0) * 0.35) * free;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uSunward;\nuniform float uDark;',
      )
      .replace(
        '#include <normal_fragment_begin>',
        THREE.ShaderChunk.normal_fragment_begin.replace(
          /float faceDirection = [^;]+;/,
          'float faceDirection = 1.0;',
        ),
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 sunward = normalize((viewMatrix * vec4(uSunward, 0.0)).xyz);
        float through = pow(max(0.0, dot(normalize(-vViewPosition), sunward)), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 1.05, 0.35) * (0.035 + through * 0.45) * pow(1.0 - uDark, 2.0);`,
      );
  };
  material.customProgramCacheKey = () => 'leaves';
  return material;
}

/** Twigs that cross each other, with scanned leaves on both sides of each. */
function spray(
  seed: number,
  leaf: 'leaves-long' | 'leaves-broad',
  { size, count, tint, flower }: { size: number; count: number; tint: string; flower?: string },
) {
  const side = 1024;
  const middle = side / 2;
  const arms = 9;
  return leafTexture(
    (draw) => {
      const next = random(seed);
      const sheet = cutout(leaf);
      const kinds = sheet.width / CELL[0];
      const place = (x: number, y: number, turn: number, long: number, light: number) => {
        // Most leaves are healthy: the sick ones of the scan are rare.
        let kind = Math.floor(next() * kinds);
        if (leaf === 'leaves-long' && (kind === 0 || kind === 3) && next() < 0.8) kind = 4;
        draw.save();
        draw.translate(x, y);
        draw.rotate(turn);
        draw.scale(0.72 + next() * 0.28, 1);
        draw.filter = `brightness(${light.toFixed(2)})`;
        draw.drawImage(sheet, kind * CELL[0], 0, ...CELL, -long / 4, -long, long / 2, long);
        draw.restore();
      };
      for (let layer = 0; layer < 3; layer++) {
        for (let arm = 0; arm < arms; arm++) {
          const way = ((arm + layer * 0.37) / arms) * Math.PI * 2 + (next() - 0.5) * 0.5;
          const reach = side * (0.32 - layer * 0.04) * (0.75 + next() * 0.35);
          const [ux, uy] = [Math.cos(way), Math.sin(way)];
          // Each twig is born at a place of its own: from one point they would look like a star.
          const [ox, oy] = [0, 1].map(() => middle + (next() - 0.5) * side * 0.3);
          draw.strokeStyle = '#4a3b27';
          draw.lineWidth = 6 - layer;
          draw.beginPath();
          draw.moveTo(ox, oy);
          draw.lineTo(ox + ux * reach, oy + uy * reach);
          draw.stroke();
          const leaves = Math.round(count / arms / 3);
          for (let i = 0; i <= leaves; i++) {
            const far = reach * (0.18 + (0.82 * i) / leaves);
            const hand = i === leaves ? 0 : i % 2 ? 0.95 : -0.95;
            const turn = way + Math.PI / 2 + hand + (next() - 0.5) * 0.5;
            const long = size * (0.75 + next() * 0.4);
            place(ox + ux * far, oy + uy * far, turn, long, 0.5 + layer * 0.2 + next() * 0.25);
          }
        }
      }
      for (let i = 0; flower && i < 26; i++) {
        const [turn, far] = [next() * Math.PI * 2, Math.sqrt(next()) * side * 0.4];
        const [x, y] = [middle + Math.cos(turn) * far, middle + Math.sin(turn) * far];
        draw.fillStyle = flower;
        for (let petal = 0; petal < 5; petal++) {
          const way = (petal / 5) * Math.PI * 2 + turn;
          draw.beginPath();
          draw.ellipse(x + Math.cos(way) * 13, y + Math.sin(way) * 13, 14, 9, way, 0, 7);
          draw.fill();
        }
      }
      draw.globalCompositeOperation = 'source-atop';
      draw.fillStyle = tint;
      draw.fillRect(0, 0, side, side);
    },
    side,
    side,
  );
}

const frondTexture = () =>
  leafTexture(
    (draw) => {
      const next = random(5);
      for (let i = 0; i < 74; i++) {
        const u = 8 + (i / 74) * 240;
        const reach = 60 * Math.sin(Math.min(1, (i + 6) / 22) * 1.57) * (1 - (i / 80) ** 3);
        for (const side of [-1, 1]) {
          draw.strokeStyle = ['#4d6b2a', '#5f7f33', '#3f5a24', '#76913f'][Math.floor(next() * 4)];
          draw.lineWidth = 3.4;
          draw.beginPath();
          draw.moveTo(u, 64);
          draw.quadraticCurveTo(
            u + 12,
            64 + side * reach * 0.6,
            u + 20 + next() * 8,
            64 + side * reach,
          );
          draw.stroke();
        }
      }
      draw.strokeStyle = '#8c9a55';
      draw.lineWidth = 4;
      draw.beginPath();
      draw.moveTo(0, 64);
      draw.lineTo(250, 64);
      draw.stroke();
    },
    256,
    128,
  );

type Lobe = readonly [x: number, y: number, z: number, radius: number, height: number];

/** Cards spread over rounded lobes, with normals and shade of a solid crown. */
function crown(seed: number, lobes: readonly Lobe[], perLobe: number, card: number) {
  const next = random(seed);
  const builder = new MeshBuilder();
  const normals: number[] = [];
  const colors: number[] = [];
  const low = Math.min(...lobes.map((lobe) => lobe[1] - lobe[4]));
  const high = Math.max(...lobes.map((lobe) => lobe[1] + lobe[4]));
  for (const [cx, cy, cz, radius, height] of lobes) {
    for (let i = 0; i < perLobe; i++) {
      const up = 1 - (2 * (i + 0.5)) / perLobe;
      const turn = i * 2.39996 + next() * 0.5;
      const flat = Math.sqrt(1 - up * up);
      const n = new THREE.Vector3(Math.cos(turn) * flat, up, Math.sin(turn) * flat);
      // Some twigs stay inside and some stick out: the outline is never round.
      const far = 0.5 + next() ** 0.8 * 0.66;
      const [x, y, z] = [cx + n.x * radius * far, cy + n.y * height * far, cz + n.z * radius * far];
      const facing = n.clone().add(new THREE.Vector3(next() - 0.5, next() - 0.2, next() - 0.5));
      const side = new THREE.Vector3(0.3, 1, 0.2).cross(facing).normalize();
      const rise = facing.clone().cross(side).normalize();
      const size = (card * (1.2 - far * 0.42 + next() * 0.4)) / 2;
      const at = (u: number, v: number): Vec => [
        x + (side.x * u + rise.x * v) * size,
        y + (side.y * u + rise.y * v) * size,
        z + (side.z * u + rise.z * v) * size,
      ];
      builder.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]);
      const deep = 0.55 + 0.45 * Math.min(1, far);
      // Tips in the sun and hollows in the shade: the eye reads the branches in that contrast.
      const light =
        (0.62 + 0.95 * ((y - low) / (high - low))) * deep ** 1.6 * (0.8 + next() * 0.55);
      // Lit as part of the whole crown, and a little as part of its own branch.
      const soft = new THREE.Vector3(x, (y - (low + high) / 2) * 1.2, z)
        .normalize()
        .multiplyScalar(0.8)
        .add(n)
        .add(new THREE.Vector3(0, 0.45, 0))
        .normalize();
      for (let k = 0; k < 6; k++) {
        normals.push(soft.x, soft.y, soft.z);
        colors.push(light, light, light);
      }
    }
  }
  const geometry = builder.geometry();
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/** Tapered limbs as [from, to, radius at the start, radius at the end]. */
function limbs(list: readonly (readonly [Vec, Vec, number, number])[], sides = 7) {
  const builder = new MeshBuilder();
  for (const [from, to, r1, r2] of list) {
    const axis = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const length = axis.length();
    axis.normalize();
    const side = new THREE.Vector3(axis.y, -axis.x, 0.01).normalize();
    const other = axis.clone().cross(side);
    const at = (base: Vec, turn: number, r: number): Vec => [
      base[0] + (side.x * Math.cos(turn) + other.x * Math.sin(turn)) * r,
      base[1] + (side.y * Math.cos(turn) + other.y * Math.sin(turn)) * r,
      base[2] + (side.z * Math.cos(turn) + other.z * Math.sin(turn)) * r,
    ];
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const [u, v] = [(i / sides) * 2, ((i + 1) / sides) * 2];
      builder.quad(at(from, a, r1), at(from, b, r1), at(to, b, r2), at(to, a, r2), [
        [u, 0],
        [v, 0],
        [v, length],
        [u, length],
      ]);
    }
  }
  return builder.geometry();
}

/** Arched palm leaves, folded along their rib. */
function fronds(
  leaves: readonly { from: Vec; turn: number; tilt: number; length: number; width: number }[],
) {
  const builder = new MeshBuilder();
  const colors: number[] = [];
  const steps = 5;
  for (const { from, turn, tilt, length, width } of leaves) {
    const spine: Vec[] = [];
    let [out, up, angle] = [0, 0, tilt];
    for (let i = 0; i <= steps; i++) {
      spine.push([from[0] + Math.cos(turn) * out, from[1] + up, from[2] + Math.sin(turn) * out]);
      out += (Math.cos(angle) * length) / steps;
      up += (Math.sin(angle) * length) / steps;
      angle -= 0.34;
    }
    for (let i = 0; i < steps; i++) {
      for (const side of [-1, 1]) {
        const edge = ([x, y, z]: Vec): Vec => [
          x - Math.sin(turn) * side * width,
          y - width * 0.45,
          z + Math.cos(turn) * side * width,
        ];
        const [p, q] = [spine[i], spine[i + 1]];
        const v = 0.5 + side * 0.5;
        const [u1, u2] = [i / steps, (i + 1) / steps];
        builder.quad(p, q, edge(q), edge(p), [
          [u1, 0.5],
          [u2, 0.5],
          [u2, v],
          [u1, v],
        ]);
        for (let k = 0; k < 6; k++) colors.push(1, 1, 1);
      }
    }
  }
  const geometry = builder.geometry();
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) {
    if (normal.getY(i) < 0) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

const royal = () => {
  const next = random(12);
  return Array.from({ length: 17 }, (_, i) => ({
    from: [0, 10.1, 0] as Vec,
    turn: i * 2.39996,
    tilt: 1.25 - (i / 17) * 1.15 + next() * 0.12,
    length: 3.5 + next() * 0.5,
    width: 0.55,
  }));
};
const STEMS: readonly Vec[] = [
  [0, 0, 0],
  [0.4, 0, 0.2],
  [-0.35, 0, 0.3],
  [0.1, 0, -0.42],
  [-0.3, 0, -0.25],
];
const clump = () => {
  const next = random(31);
  return STEMS.flatMap(([x, , z], stem) =>
    Array.from({ length: 7 }, (_, i) => ({
      from: [x * 2, 1.5 + (stem % 3) * 0.5, z * 2] as Vec,
      turn: i * 2.39996 + stem,
      tilt: 1.35 - (i / 7) * 0.8,
      length: 2 + next() * 0.7,
      width: 0.36,
    })),
  );
};

const LEAVES = {
  broad: () =>
    leafMaterial(spray(3, 'leaves-long', { size: 104, count: 430, tint: 'rgba(44,72,20,0.4)' })),
  fine: () =>
    leafMaterial(spray(8, 'leaves-long', { size: 88, count: 500, tint: 'rgba(62,88,26,0.34)' })),
  needles: () =>
    leafMaterial(spray(15, 'leaves-long', { size: 90, count: 380, tint: 'rgba(18,36,20,0.62)' })),
  small: () =>
    leafMaterial(spray(27, 'leaves-long', { size: 84, count: 520, tint: 'rgba(30,50,14,0.4)' })),
  bloom: () =>
    leafMaterial(
      spray(21, 'leaves-broad', {
        size: 88,
        count: 460,
        tint: 'rgba(24,44,10,0.45)',
        flower: '#f0b51e',
      }),
    ),
  frond: () => leafMaterial(frondTexture(), 0.09),
} as const;

type Species = {
  kind: string;
  /** Height at scale 1. */
  height: number;
  leaves: keyof typeof LEAVES;
  crown: () => THREE.BufferGeometry;
  trunk?: () => THREE.BufferGeometry;
  bark?: number;
  /** Pale, even trunk of the palms. */
  smooth?: boolean;
  /** Far plants are lighter to draw and cast no shadow. */
  far?: boolean;
  /** Share of light that its leaves return. */
  shade?: number;
};

const CANOPY = {
  kind: 'canopy',
  height: 7.5,
  leaves: 'broad',
  crown: () =>
    crown(
      9,
      [
        [0, 4.4, 0, 2.5, 2.4],
        [1.8, 3.4, 0.8, 2, 1.8],
        [-1.6, 3.2, -0.8, 2, 1.8],
      ],
      14,
      2.7,
    ),
  far: true,
  shade: 0.6,
} as const satisfies Species;

const SPECIES = {
  broadleaf: {
    kind: 'tree',
    height: 7.4,
    leaves: 'broad',
    crown: () =>
      crown(
        1,
        [
          [0.1, 6.1, 0.1, 1.3, 0.95],
          [1.2, 5.6, 0.5, 1.15, 0.8],
          [-1.1, 5.7, 0.6, 1.2, 0.85],
          [0.3, 5.5, -1.3, 1.2, 0.8],
          [2.2, 4.7, -0.2, 1.05, 0.65],
          [-2.1, 4.8, -0.3, 1.05, 0.7],
          [0.9, 4.6, 1.8, 1.1, 0.65],
          [-0.9, 4.5, 1.9, 0.95, 0.6],
          [-1, 4.6, -1.9, 1.05, 0.65],
          [1.3, 4.4, -1.8, 1, 0.6],
          [0, 4.9, 0, 1.4, 0.8],
        ],
        38,
        1.05,
      ),
    trunk: () =>
      limbs([
        [[0, -0.6, 0], [0.05, 2.9, 0], 0.24, 0.16],
        [[0.05, 2.8, 0], [1.3, 4.8, 0.4], 0.12, 0.05],
        [[0.05, 2.8, 0], [-1.1, 4.9, 0.7], 0.12, 0.05],
        [[0.05, 2.8, 0], [0.2, 5.6, -0.6], 0.13, 0.05],
      ]),
    bark: 0xd8c2a6,
  },
  tall: {
    kind: 'tree',
    height: 13.4,
    leaves: 'fine',
    crown: () =>
      crown(
        2,
        [
          [0.1, 12.3, 0, 1, 1],
          [0.7, 11.1, 0.5, 1.15, 0.85],
          [-0.8, 10.8, -0.3, 1.2, 0.9],
          [0.2, 9.9, -0.9, 1.2, 0.8],
          [1.4, 9.3, 0.3, 1.1, 0.7],
          [-1.3, 9, 0.7, 1.2, 0.75],
          [0.1, 8.5, 1.2, 1.05, 0.65],
          [-0.9, 7.6, -1.1, 1.15, 0.65],
          [1.2, 7.3, -0.8, 1.05, 0.6],
          [-0.2, 6.4, 0.5, 0.95, 0.55],
        ],
        36,
        1.05,
      ),
    trunk: () =>
      limbs([
        [[0, -0.6, 0], [0.1, 6, 0], 0.26, 0.17],
        [[0.1, 6, 0], [0, 11.5, 0], 0.17, 0.05],
      ]),
    bark: 0xf0e2cc,
  },
  conifer: {
    kind: 'tree',
    height: 10,
    leaves: 'needles',
    crown: () =>
      crown(
        4,
        [0, 1, 2, 3, 4, 5].map((i): Lobe => [0, 1.9 + i * 1.45, 0, 2.3 - i * 0.37, 1.05]),
        52,
        1.05,
      ),
    trunk: () => limbs([[[0, -0.6, 0], [0, 9, 0], 0.24, 0.04]]),
    bark: 0xa98a6c,
  },
  'royal-palm': {
    kind: 'royal-palm',
    height: 12.4,
    leaves: 'frond',
    crown: () => fronds(royal()),
    trunk: () =>
      limbs(
        [
          [[0, -0.6, 0], [0, 1.2, 0], 0.3, 0.25],
          [[0, 1.2, 0], [0, 5, 0], 0.25, 0.27],
          [[0, 5, 0], [0, 8.7, 0], 0.27, 0.17],
          [[0, 8.7, 0], [0, 10.2, 0], 0.18, 0.1],
        ],
        10,
      ),
    bark: 0xd8d2c4,
    smooth: true,
  },
  'clump-palm': {
    kind: 'tree',
    height: 4.3,
    leaves: 'frond',
    crown: () => fronds(clump()),
    trunk: () =>
      limbs(
        STEMS.map(
          ([x, , z], i) => [[x, -0.4, z], [x * 2, 1.6 + (i % 3) * 0.5, z * 2], 0.06, 0.04] as const,
        ),
        5,
      ),
    bark: 0xd2dc90,
  },
  shrub: {
    kind: 'shrub',
    height: 1.15,
    leaves: 'small',
    crown: () => crown(6, [[0, 0.5, 0, 0.75, 0.6]], 62, 0.56),
  },
  'flower-shrub': {
    kind: 'shrub',
    height: 1.15,
    leaves: 'bloom',
    crown: () => crown(7, [[0, 0.5, 0, 0.75, 0.6]], 62, 0.56),
  },
  canopy: CANOPY,
  /** The same trees in a dense, dark forest. */
  forest: { ...CANOPY, shade: 0.26 },
} as const satisfies Record<string, Species>;

export type SpeciesName = keyof typeof SPECIES;

/** Gathers plants and draws each species of each district in one go. */
export class Garden {
  private readonly plants = new Map<string, { name: SpeciesName; list: THREE.Matrix4[] }>();

  constructor(private readonly registry: Registry) {}

  plant(name: SpeciesName, x: number, y: number, z: number, scale: number, turn: number) {
    const key = `${name}/${Math.floor(x / CHUNK)}/${Math.floor(z / CHUNK)}`;
    let entry = this.plants.get(key);
    if (!entry) this.plants.set(key, (entry = { name, list: [] }));
    const wide = scale * (0.9 + (turn % 1) * 0.25);
    entry.list.push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y - 0.05, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
        new THREE.Vector3(wide, scale, wide),
      ),
    );
    const { kind, height } = SPECIES[name];
    this.registry.add(kind, name, x, y, z, height * scale);
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    const leaves = new Map<string, THREE.Material>();
    const shapes = new Map<SpeciesName, THREE.BufferGeometry[]>();
    const barks = new Map<number, THREE.Material>();
    const tint = new THREE.Color();
    const next = random(77);
    for (const { name, list } of this.plants.values()) {
      const species: Species = SPECIES[name];
      if (!leaves.has(species.leaves)) leaves.set(species.leaves, LEAVES[species.leaves]());
      if (!shapes.has(name)) {
        shapes.set(name, [species.crown(), ...(species.trunk ? [species.trunk()] : [])]);
      }
      const bark = species.bark ?? 0;
      if (!barks.has(bark)) {
        const skin = species.smooth ? 'concrete' : 'bark';
        barks.set(bark, surface(skin, { color: bark, normal: 1.4 }));
      }
      shapes.get(name)!.forEach((geometry, part) => {
        const material = part ? barks.get(bark)! : leaves.get(species.leaves)!;
        const mesh = new THREE.InstancedMesh(geometry, material, list.length);
        list.forEach((matrix, i) => {
          mesh.setMatrixAt(i, matrix);
          const light = (0.78 + next() * 0.42) * (species.shade ?? 1);
          if (!part)
            mesh.setColorAt(i, tint.setRGB(light * (0.92 + next() * 0.22), light, light * 0.86));
        });
        mesh.castShadow = !species.far;
        mesh.receiveShadow = !species.far;
        mesh.computeBoundingSphere();
        group.add(mesh);
      });
    }
    return group;
  }
}
