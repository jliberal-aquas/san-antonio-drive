import type { Wall } from './wall';

/** Mural colours of the avenue, read by eye. */
const MURAL = [0x24508f, 0x4c9bcb, 0x2f7f86, 0xd9be45, 0xd5806a, 0xb9bcbd, 0x7f878c];

/** Flat triangles with alternating apexes, in the colours of the avenue. */
export function mural(
  wall: Wall,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  next: () => number,
  d = 0.01,
) {
  const count = Math.max(1, Math.round((u1 - u0) / 2.6));
  const w = (u1 - u0) / count;
  const color = () => MURAL[Math.floor(next() * MURAL.length)];
  wall.face(['plaster', color()], u0, u1, v0, v1, d);
  for (let i = 0; i < count; i++) {
    const [a, m, b] = [u0 + i * w, u0 + (i + next() * 0.6 + 0.2) * w, u0 + (i + 1) * w];
    wall.patch(
      ['plaster', color()],
      [
        [a, v0, d + 0.012],
        [b, v0, d + 0.012],
        [m, v1, d + 0.012],
        [m, v1, d + 0.012],
      ],
    );
    wall.patch(
      ['plaster', color()],
      [
        [a, v1, d + 0.008],
        [a, v0, d + 0.008],
        [a + w * 0.7, v1, d + 0.008],
        [a, v1, d + 0.008],
      ],
    );
  }
}
