import { existsSync, readFileSync } from 'node:fs';

type Outline = [number, number][];
export type MappedBuilding = {
  id: number;
  name: string | null;
  levels: string | number | null;
  outline: Outline;
  distance_to_avenue_m: number;
};

/** OpenStreetMap outlines, read straight from the measured data. */
export const mapped = JSON.parse(readFileSync('data/site-geometry.json', 'utf8')) as {
  buildings: MappedBuilding[];
  roads: { id: number; name: string | null; points: Outline }[];
  areas: { id: number; type: string; name: string | null; points: Outline }[];
};

export type SeenRoof = {
  id: number;
  color: string;
  use: string;
  floors: number | null;
  outline: Outline;
  name?: string;
  group?: string;
  corrects?: number;
};

/** Roofs read frame by frame from the satellite view. */
export const seenRoofs = (
  existsSync('data/roofs.json') ? JSON.parse(readFileSync('data/roofs.json', 'utf8')) : []
) as SeenRoof[];

export const centre = (outline: readonly (readonly [number, number])[]) => ({
  x: outline.reduce((sum, point) => sum + point[0], 0) / outline.length,
  z: outline.reduce((sum, point) => sum + point[1], 0) / outline.length,
});

export function inside(outline: readonly (readonly [number, number])[], x: number, z: number) {
  let result = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, zi] = outline[i];
    const [xj, zj] = outline[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) result = !result;
  }
  return result;
}

type Ring = readonly (readonly [number, number])[];

export const area = (outline: Ring) =>
  Math.abs(
    outline.reduce((sum, [x, z], i) => {
      const [nx, nz] = outline[(i + 1) % outline.length];
      return sum + x * nz - nx * z;
    }, 0) / 2,
  );

/** Smallest convex outline around another one. */
export function hull(outline: Ring): Ring {
  const points = [...outline].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Ring) => {
    const line: (readonly [number, number])[] = [];
    for (const point of list) {
      const turn = () => {
        const [a, b] = [line[line.length - 2], line[line.length - 1]];
        return (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
      };
      while (line.length > 1 && turn() <= 0) line.pop();
      line.push(point);
    }
    return line.slice(0, -1);
  };
  return [...half(points), ...half([...points].reverse())];
}
