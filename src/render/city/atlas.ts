import * as THREE from 'three';
import { random } from '../../site/geometry';
import { glow, shines } from '../light/hour';

const CELL = 256;
/** Pixels per drawing unit. */
const SHARP = 2;

/** Window types drawn in the atlas, in reading order. */
export const WINDOWS = [
  'sliding',
  'dark',
  'barred',
  'grille',
  'curtain',
  'blinds',
  'shutter',
  'pane',
  'louvre',
  'door',
  'glassdoor',
] as const;
export type WindowKind = (typeof WINDOWS)[number];
const COLUMNS = 4;
const ROWS = 3;

const inset = 0.004;
const cell = (index: number, columns: number, rows: number) => {
  const [c, r] = [index % columns, Math.floor(index / columns)];
  return {
    u0: c / columns + inset,
    u1: (c + 1) / columns - inset,
    v0: 1 - (r + 1) / rows + inset,
    v1: 1 - r / rows - inset,
  };
};
export const windowCell = (kind: (typeof WINDOWS)[number]) =>
  cell(WINDOWS.indexOf(kind), COLUMNS, ROWS);

export function paint(
  width: number,
  height: number,
  draw: (pen: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 8;
  return map;
}

/** Glass is dark and shiny; frames, bars and curtains are pale and rough. */
export function windowMaterial(): THREE.Material {
  const layers = [false, true].map((rough) =>
    paint(CELL * COLUMNS * SHARP, CELL * ROWS * SHARP, (pen) => {
      pen.scale(SHARP, SHARP);
      WINDOWS.forEach((kind, i) => {
        pen.save();
        pen.translate((i % COLUMNS) * CELL, Math.floor(i / COLUMNS) * CELL);
        pen.beginPath();
        pen.rect(0, 0, CELL, CELL);
        pen.clip();
        drawWindow(pen, kind, rough);
        pen.restore();
      });
    }),
  );
  layers[0].colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({
    map: layers[0],
    roughnessMap: layers[1],
    metalnessMap: layers[1],
    roughness: 1,
    metalness: 0.75,
    vertexColors: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uEvening = glow;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float room;\nvarying float vRoom;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoom = room;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vRoom;\nuniform float uEvening;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uEvening > 0.0 && vRoom > 0.0) {
          // Somebody is at home behind some of the windows: warm bulbs, white tubes, a television.
          float lit = step(vRoom, 0.4 * uEvening);
          float kind = fract(vRoom * 57.3), power = 0.35 + fract(vRoom * 91.7) * 0.9;
          vec3 bulb = kind < 0.62 ? vec3(1.0, 0.66, 0.34) : kind < 0.93 ? vec3(0.86, 0.93, 1.0) : vec3(0.35, 0.5, 1.0);
          float pane = texture2D(metalnessMap, vMetalnessMapUv).b;
          float high = fract(vMapUv.y * 3.0), fall = 0.3 + 1.1 * high * high;
          totalEmissiveRadiance += lit * power * bulb * mix(sampledDiffuseColor.rgb * 0.5, vec3(0.5) + sampledDiffuseColor.rgb, pane) * fall;
        }`,
      );
  };
  material.customProgramCacheKey = () => 'window';
  return material;
}

/** What does not let the light of the room out. */
const SOLID = (['shutter', 'door', 'louvre'] as const).map(windowCell);

/** Gives every window a number of its own between 0 and 1: it decides who has the light on. */
export function furnish(geometry: THREE.BufferGeometry) {
  const place = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const rooms = new Float32Array(place.count);
  // A window is two triangles: six points.
  for (let i = 0; i + 5 < place.count; i += 6) {
    // The first and the third point are opposite corners.
    const [u, v] = [(uv.getX(i) + uv.getX(i + 2)) / 2, (uv.getY(i) + uv.getY(i + 2)) / 2];
    const solid = SOLID.some(({ u0, u1, v0, v1 }) => u >= u0 && u < u1 && v >= v0 && v < v1);
    rooms.fill(solid ? 0 : chance(place.getX(i), place.getY(i), place.getZ(i)), i, i + 6);
  }
  geometry.setAttribute('room', new THREE.BufferAttribute(rooms, 1));
}

/** A number between 0 and 1 that belongs to a place. */
export function chance(x: number, y: number, z: number) {
  const wave = Math.sin(x * 12.99 + y * 78.23 + z * 37.72) * 43758.55;
  return 0.001 + (wave - Math.floor(wave)) * 0.998;
}

function drawWindow(pen: CanvasRenderingContext2D, kind: (typeof WINDOWS)[number], rough: boolean) {
  const S = CELL;
  const next = random(kind.length * 31 + 5);
  // In the technical layer green is roughness and blue is metalness.
  const matte = 'rgb(0,190,0)';
  const shiny = 'rgb(0,22,235)';
  const fill = (color: string, x: number, y: number, w: number, h: number, glass = false) => {
    pen.fillStyle = rough ? (glass ? shiny : matte) : color;
    pen.fillRect(x, y, w, h);
  };
  const glass = (x: number, y: number, w: number, h: number) => {
    if (rough) return fill('', x, y, w, h, true);
    const shade = pen.createLinearGradient(x, y, x + w * 0.4, y + h);
    shade.addColorStop(0, '#5c6d78');
    shade.addColorStop(0.45, '#28323a');
    shade.addColorStop(1, '#151b20');
    pen.fillStyle = shade;
    pen.fillRect(x, y, w, h);
  };
  const frame = (color: string, width: number, leaves: number) => {
    fill(color, 0, 0, S, width);
    fill(color, 0, S - width, S, width);
    for (let i = 0; i <= leaves; i++) {
      const x = i === 0 ? 0 : i === leaves ? S - width : (S / leaves) * i - width / 2;
      fill(color, x, 0, width, S);
    }
  };
  glass(0, 0, S, S);
  switch (kind) {
    case 'sliding':
      frame('#b9bcbc', 11, 2);
      break;
    case 'dark':
      frame('#26282a', 12, 2);
      break;
    case 'barred':
      frame('#c4c4be', 10, 2);
      for (let y = 22; y < S; y += 26) fill('#e6e4dc', 0, y, S, 5);
      for (const x of [60, 194]) fill('#e6e4dc', x, 0, 5, S);
      break;
    case 'grille':
      frame('#3a3b3c', 10, 2);
      for (let k = 20; k < S; k += 30) {
        fill('#17181a', k, 0, 5, S);
        fill('#17181a', 0, k, S, 5);
      }
      break;
    case 'curtain':
      for (let x = 12; x < S - 12; x += 8) {
        const tone = 172 + Math.sin(x * 0.42) * 22 + next() * 12;
        fill(`rgb(${tone},${tone * 0.95},${tone * 0.84})`, x, 12, 8, x < 150 ? S : S * 0.3);
      }
      frame('#a8aaa8', 11, 2);
      break;
    case 'blinds':
      for (let y = 12; y < S * 0.72; y += 11) fill('#b8b7ae', 12, y, S - 24, 8);
      frame('#46484a', 11, 2);
      break;
    case 'shutter':
      for (let y = 0; y < S; y += 9) {
        const tone = 150 + (y % 18 ? 18 : 0);
        fill(`rgb(${tone},${tone + 2},${tone + 4})`, 0, y, S, 7);
        fill('#6c6f72', 0, y + 7, S, 2);
      }
      break;
    case 'pane':
      frame('#101113', 6, 1);
      break;
    case 'louvre':
      for (let y = 8; y < S; y += 20) fill('#8d9296', 6, y, S - 12, 8);
      frame('#5d6164', 8, 1);
      break;
    case 'door':
      fill('#4a2f24', 0, 0, S, S);
      for (const [x, y] of [
        [28, 24],
        [142, 24],
        [28, 138],
        [142, 138],
      ])
        fill('#5d3d2f', x, y, 86, 92);
      fill('#caa24a', 122, 126, 12, 12);
      break;
    case 'glassdoor':
      frame('#1c1e20', 12, 2);
      fill('#c9cbcb', 112, 110, 6, 60);
      fill('#c9cbcb', 138, 110, 6, 60);
      break;
  }
}

/** Generic shop boards. The words are trades, not brands. */
const BOARDS: readonly (readonly [string, string, string])[] = [
  ['FARMACIA', '#f4f3ee', '#b3231e'],
  ['PANADERÍA', '#7d2a1c', '#f7e6c0'],
  ['FERRETERÍA', '#f2c21b', '#15181b'],
  ['REPUESTOS', '#14479b', '#ffffff'],
  ['LICORERÍA', '#1d5a35', '#f3dc62'],
  ['COPIAS', '#f3f3f3', '#1e58a8'],
  ['AREPERA', '#d8571e', '#fff6e0'],
  ['PELUQUERÍA', '#5e2a73', '#ffffff'],
  ['ÓPTICA', '#0f7c86', '#ffffff'],
  ['ZAPATERÍA', '#26282b', '#f2f2f2'],
  ['VIVERO', '#2f7d3a', '#ffffff'],
  ['CAUCHERA', '#1f5fae', '#ffd93b'],
  ['LIBRERÍA', '#ece4cf', '#7a2b1f'],
  ['CAFÉ', '#3b241a', '#f0d9b0'],
  ['LAVANDERÍA', '#dff1f7', '#1870a5'],
  ['ABASTO', '#c22026', '#ffffff'],
  ['RESTAURANTE', '#7b1f24', '#f8ead0'],
  ['COMIDA RÁPIDA', '#f0b323', '#a01c1c'],
  ['PIZZERÍA', '#1f6b3b', '#ffffff'],
  ['ROPA', '#f1ede6', '#2a2a2c'],
  ['BANCO', '#1c3f77', '#ffffff'],
  ['GIMNASIO', '#1d1e20', '#f2c21b'],
  ['MASCOTAS', '#2f9fb0', '#ffffff'],
  ['CELULARES', '#2b2f86', '#ffffff'],
  ['TALLER', '#d2d4d5', '#17396b'],
  ['CARNICERÍA', '#ffffff', '#b01f26'],
  ['QUESOS', '#f3dc8a', '#5a3a12'],
  ['HOGAR', '#8a5b34', '#ffffff'],
  ['ENVÍOS', '#e8e2d2', '#b3441e'],
  ['CONSULTORIO', '#e6f2f1', '#19706d'],
  ['JOYERÍA', '#1f1a2b', '#e6c66a'],
  ['TIENDA', '#d9d5ca', '#3b3f8a'],
];
const COLUMNS_OF_SIGNS = 4;
/** Rows of the pictures with something for each trade, four in a row. */
export const TRADE_ROWS = BOARDS.length / COLUMNS_OF_SIGNS;
export const TRADES = BOARDS.map(([word]) => word);
export function tradeIndex(trade: string): number {
  const index = TRADES.indexOf(trade);
  if (index < 0) throw new Error(`Trade without a board: ${trade}`);
  return index;
}
export const signCell = (index: number) => cell(index, COLUMNS_OF_SIGNS, TRADE_ROWS);

export function signAtlasMaterial(): THREE.Material {
  const [w, h] = [256, 64];
  const map = paint(w * COLUMNS_OF_SIGNS, h * TRADE_ROWS, (pen) => {
    BOARDS.forEach(([text, background, color], i) => {
      const [x, y] = [(i % COLUMNS_OF_SIGNS) * w, Math.floor(i / COLUMNS_OF_SIGNS) * h];
      pen.fillStyle = background;
      pen.fillRect(x, y, w, h);
      pen.fillStyle = color;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.font = "800 38px 'Segoe UI', sans-serif";
      pen.fillText(text, x + w / 2, y + h / 2 + 3, w - 24);
    });
  });
  map.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.55,
    vertexColors: true,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0,
  });
  return shines(board, 0.75);
}
