import * as THREE from 'three';
import { shines } from './light/hour';

export type Line = { text: string; color?: string; size?: number };
type Options = {
  width: number;
  height: number;
  background: string;
  color?: string;
  font?: string;
  border?: string;
  glow?: number;
};

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** A board with lettering. Names are real; the lettering is ours, never a logo. */
export function signMaterial(
  lines: (string | Line)[],
  options: Options,
): THREE.MeshStandardMaterial {
  const key = JSON.stringify([lines, options]);
  const known = cache.get(key);
  if (known) return known;
  const scale = Math.min(160, 1024 / Math.max(options.width, options.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(options.width * scale);
  canvas.height = Math.round(options.height * scale);
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = options.background;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  if (options.border) {
    pen.strokeStyle = options.border;
    pen.lineWidth = canvas.height * 0.06;
    pen.strokeRect(0, 0, canvas.width, canvas.height);
  }
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  const rows = lines.map((line) => (typeof line === 'string' ? { text: line } : line));
  const total = rows.reduce((sum, row) => sum + (row.size ?? 1), 0);
  let y = canvas.height * 0.08;
  const room = canvas.height * 0.84;
  for (const row of rows) {
    const height = (room * (row.size ?? 1)) / total;
    const font = (size: number) =>
      `${options.font ?? "700 SIZEpx 'Segoe UI', sans-serif"}`.replace('SIZE', String(size));
    let size = height * 0.82;
    pen.font = font(size);
    const wide = pen.measureText(row.text).width;
    const limit = canvas.width * 0.92;
    if (wide > limit) size *= limit / wide;
    pen.font = font(size);
    pen.fillStyle = row.color ?? options.color ?? '#fff';
    pen.fillText(row.text, canvas.width / 2, y + height / 2);
    y += height;
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.6 });
  // Lit boxes shine; plain boards only give back the light of the street.
  material.emissiveMap = map;
  material.emissive.set(0xffffff);
  material.emissiveIntensity = options.glow ?? 0;
  shines(material, options.glow ? 1.1 : 0.12);
  cache.set(key, material);
  return material;
}

/** Black letters painted straight on a wall, aligned to the left. */
export function lettering(lines: readonly string[], width: number, height: number) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, Math.round((512 * height) / width)];
  const pen = canvas.getContext('2d')!;
  const row = canvas.height / lines.length;
  pen.font = `700 ${row * 0.78}px 'Segoe UI', sans-serif`;
  pen.textBaseline = 'middle';
  pen.fillStyle = '#17191b';
  lines.forEach((line, i) => pen.fillText(line, 6, row * (i + 0.5), 500));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8 });
}

/** A flat board whose face looks towards `heading`. `y` is its lower edge. */
export function board(
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  heading: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y + height / 2, z);
  mesh.rotation.y = Math.PI / 2 - heading;
  mesh.receiveShadow = true;
  return mesh;
}
