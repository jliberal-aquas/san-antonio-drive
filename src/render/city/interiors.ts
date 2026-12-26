import { random } from '../../site/geometry';

/** Metres that one drawing covers: the back wall of a shop seen from the street. */
export const [WIDE, TALL] = [4.4, 2.55];

type Item = (x: number, base: number, next: () => number) => number;
type Trade = {
  /** The back wall, with its goods. */
  back: (pen: Brush) => void;
  /** What stands near the glass, over nothing. */
  front?: (pen: Brush) => void;
};

/** Draws in metres, from the top left corner. */
class Brush {
  constructor(
    readonly pen: CanvasRenderingContext2D,
    readonly next: () => number,
  ) {}

  box(color: string, x: number, y: number, w: number, h: number) {
    this.pen.fillStyle = color;
    this.pen.fillRect(x, y, w, h);
  }

  disc(color: string, x: number, y: number, r: number, ry = r) {
    this.pen.fillStyle = color;
    this.pen.beginPath();
    this.pen.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
    this.pen.fill();
  }

  ring(color: string, x: number, y: number, r: number, thick: number) {
    this.pen.strokeStyle = color;
    this.pen.lineWidth = thick;
    this.pen.beginPath();
    this.pen.arc(x, y, r, 0, Math.PI * 2);
    this.pen.stroke();
  }

  /** Painted wall, darker towards the floor. */
  wall(color: string) {
    this.box(color, 0, 0, WIDE, TALL);
    const shade = this.pen.createLinearGradient(0, 0, 0, TALL);
    shade.addColorStop(0, 'rgba(255,255,255,0.14)');
    shade.addColorStop(1, 'rgba(0,0,0,0.3)');
    this.pen.fillStyle = shade;
    this.pen.fillRect(0, 0, WIDE, TALL);
  }

  /** Boards full of goods: `item` draws one that stands on `base` and returns its width. */
  shelves(levels: readonly number[], item: Item, board = '#d9d4c8', from = 0.1, to = WIDE - 0.1) {
    for (const y of levels) {
      this.box('rgba(0,0,0,0.28)', from, y - 0.34, to - from, 0.34);
      for (let x = from + 0.03; x < to - 0.12;) x += item(x, y, this.next) + 0.012;
      this.box(board, from, y, to - from, 0.035);
      this.box('rgba(0,0,0,0.35)', from, y + 0.035, to - from, 0.03);
    }
    for (let x = from; x <= to + 0.01; x += (to - from) / 4)
      this.box(board, x - 0.015, levels[0] - 0.36, 0.03, TALL - levels[0] + 0.36);
  }

  counter(color: string, top: string, x: number, w: number, high = 1) {
    this.box(color, x, TALL - high, w, high);
    this.box('rgba(0,0,0,0.22)', x, TALL - high * 0.5, w, high * 0.5);
    this.box(top, x - 0.04, TALL - high - 0.05, w + 0.08, 0.06);
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)];
  }
}

const BRIGHT = ['#c8372d', '#e8b62c', '#2f6fb4', '#3c8f4a', '#e9e6dc', '#d8752b', '#7a3f8f'];
const packet =
  (colors: readonly string[], low = 0.12, high = 0.28) =>
  (b: Brush): Item =>
  (x, base, next) => {
    const [w, h] = [0.08 + next() * 0.1, low + next() * (high - low)];
    b.box(b.pick(colors), x, base - h, w, h);
    b.box('rgba(255,255,255,0.55)', x + w * 0.15, base - h * 0.7, w * 0.7, h * 0.22);
    return w;
  };
const bottle =
  (colors: readonly string[], tall = 0.29) =>
  (b: Brush): Item =>
  (x, base) => {
    const color = b.pick(colors);
    b.box(color, x, base - tall * 0.65, 0.075, tall * 0.65);
    b.box(color, x + 0.025, base - tall, 0.025, tall * 0.4);
    b.box('#efe6cf', x + 0.005, base - tall * 0.45, 0.065, tall * 0.22);
    return 0.08;
  };

function tyre(b: Brush, x: number, y: number, r: number) {
  b.disc('#141516', x, y, r);
  b.ring('#2f3133', x, y, r * 0.86, r * 0.07);
  b.ring('#232527', x, y, r * 0.7, r * 0.05);
  b.disc('#070808', x, y, r * 0.55);
}

function pot(b: Brush, x: number, high: number, green: string) {
  const top = TALL - 0.26;
  b.box('#a4552f', x - 0.14, top, 0.28, 0.26);
  b.box('#b9653b', x - 0.17, top - 0.02, 0.34, 0.07);
  for (let i = 0; i < 26; i++) {
    const [a, r] = [b.next() * Math.PI, b.next() ** 0.6];
    b.disc(
      i % 3 ? green : '#6fae4a',
      x + Math.cos(a) * r * high * 0.42,
      top - 0.08 - Math.sin(a) * r * high,
      0.07,
      0.04 + b.next() * 0.05,
    );
  }
}

function table(b: Brush, x: number, color: string) {
  b.box('#3a3431', x - 0.025, TALL - 0.72, 0.05, 0.7);
  b.box(color, x - 0.38, TALL - 0.76, 0.76, 0.05);
  for (const side of [-1, 1]) {
    b.box('#4d3527', x + side * 0.6 - 0.18, TALL - 0.46, 0.36, 0.05);
    b.box('#4d3527', x + side * 0.76 - 0.025, TALL - 0.92, 0.05, 0.92);
    b.box('#4d3527', x + side * 0.44 - 0.02, TALL - 0.44, 0.04, 0.44);
  }
}

function menu(b: Brush, color: string) {
  for (const x of [0.5, 1.75, 3]) {
    b.box(color, x, 0.25, 1.05, 0.6);
    for (let i = 0; i < 5; i++) {
      b.box('#f3ead2', x + 0.07, 0.34 + i * 0.09, 0.4 + b.next() * 0.25, 0.028);
      b.box('#f3c64a', x + 0.85, 0.34 + i * 0.09, 0.12, 0.028);
    }
  }
}

/** Trays behind glass, on a counter near the street. */
function showcase(b: Brush, goods: readonly string[]) {
  b.box('#e8e2d3', 0.35, TALL - 0.55, 2.2, 0.55);
  b.box('#2c2622', 0.35, TALL - 1.2, 2.2, 0.65);
  for (const y of [TALL - 0.9, TALL - 0.58])
    for (let x = 0.42; x < 2.4; x += 0.15) b.disc(b.pick(goods), x + 0.07, y, 0.07, 0.05);
  b.box('#cfd6d8', 0.33, TALL - 1.24, 2.24, 0.05);
  b.box('#cfd6d8', 0.33, TALL - 0.86, 2.24, 0.02);
}

/** What each trade keeps inside, by the word on its board. */
const TRADES: Record<string, Trade> = {
  FARMACIA: {
    back: (b) => {
      b.wall('#e9f0ec');
      b.shelves(
        [0.6, 0.95, 1.3, 1.65],
        packet(['#ffffff', '#dfe9f2', '#5fae8c', '#d9534a', '#5b8fc4', '#f0d264'], 0.08, 0.2)(b),
        '#ffffff',
      );
      b.counter('#dfe7e3', '#3f9a72', 0.6, 3.2);
      b.box('#1f9b5a', 2.12, 0.05, 0.16, 0.2);
      b.box('#1f9b5a', 2.05, 0.11, 0.3, 0.08);
    },
  },
  PANADERÍA: {
    back: (b) => {
      b.wall('#d9b27c');
      const loaf: Item = (x, base, next) => {
        const w = 0.16 + next() * 0.16;
        b.disc(b.pick(['#b9732d', '#c98a3f', '#9a5a22']), x + w / 2, base - 0.07, w / 2, 0.075);
        b.disc('rgba(255,226,160,0.4)', x + w / 2, base - 0.1, w / 3, 0.025);
        return w;
      };
      b.shelves([0.65, 1, 1.35], loaf, '#7a4a26');
      b.counter('#7b4b2b', '#e9dcc4', 0.3, 3.8);
    },
    front: (b) => showcase(b, ['#c98a3f', '#e3bb74', '#8c4a22', '#f1e3c8']),
  },
  FERRETERÍA: {
    back: (b) => {
      b.wall('#c9b27e');
      for (let x = 0.2; x < WIDE - 0.2; x += 0.2) {
        const long = 0.25 + b.next() * 0.35;
        const y = 0.2 + b.next() * 0.12;
        b.box(b.pick(['#8a5a30', '#2f3336', '#b3231e', '#d98a1f']), x, y, 0.035, long);
        b.box('#8f9599', x - 0.05, y + long - 0.04, 0.14, 0.07);
      }
      const can: Item = (x, base) => {
        b.box('#d5d8d9', x, base - 0.2, 0.17, 0.2);
        b.box(b.pick(BRIGHT), x, base - 0.16, 0.17, 0.11);
        return 0.17;
      };
      b.shelves([1.3, 1.62, 1.94, 2.28], can, '#6f7376');
    },
    front: (b) => {
      for (let i = 0; i < 5; i++) {
        b.box('#7c5730', 3.2 + i * 0.13, TALL - 1.45, 0.035, 1.4);
        b.box('#80868a', 3.13 + i * 0.13, TALL - 0.3, 0.16, 0.28);
      }
      for (let i = 0; i < 4; i++) b.box('#d8b21f', 0.4 + i * 0.03, TALL - 0.32 * (i + 1), 0.5, 0.3);
    },
  },
  REPUESTOS: {
    back: (b) => {
      b.wall('#b9c3cc');
      b.shelves(
        [0.6, 0.95, 1.3, 1.65, 2.0, 2.35],
        (x, base, next) =>
          next() < 0.25
            ? bottle(['#20252b', '#c22026', '#e2a51d'], 0.26)(b)(x, base, next)
            : packet(['#d9a441', '#1f4f9b', '#c8372d', '#efece2', '#8b6a44'], 0.12, 0.28)(b)(
                x,
                base,
                next,
              ),
        '#5b6266',
      );
    },
    front: (b) => {
      b.counter('#27425f', '#c9ced2', 0.5, 1.9, 0.95);
      for (const x of [3.2, 3.75]) {
        b.disc('#8b9094', x, TALL - 0.3, 0.25);
        b.ring('#5e6468', x, TALL - 0.3, 0.17, 0.04);
        b.disc('#33373a', x, TALL - 0.3, 0.08);
      }
    },
  },
  LICORERÍA: {
    back: (b) => {
      b.wall('#5b3a26');
      b.shelves(
        [0.5, 0.88, 1.26, 1.64, 2.02, 2.4],
        bottle(['#1f4a2a', '#5a2412', '#c98a2b', '#dfe5e2', '#30201a', '#8b1f22'])(b),
        '#8a5b34',
      );
    },
    front: (b) => {
      for (let i = 0; i < 3; i++)
        for (let k = 0; k < 3 - i; k++) {
          b.box('#b88a52', 0.5 + k * 0.5 + i * 0.25, TALL - 0.32 * (i + 1), 0.47, 0.3);
          b.box('#7d2a1c', 0.6 + k * 0.5 + i * 0.25, TALL - 0.32 * i - 0.22, 0.27, 0.1);
        }
    },
  },
  COPIAS: {
    back: (b) => {
      b.wall('#dfe3e6');
      b.shelves([0.6, 0.95], packet(['#ffffff', '#cfe0ee', '#f4d6cf', '#d5ead6'], 0.1, 0.24)(b));
      for (const x of [0.4, 1.75, 3.1]) {
        b.box('#d5d8d8', x, TALL - 1.05, 0.9, 1.05);
        b.box('#4b5054', x, TALL - 1.12, 0.9, 0.1);
        b.box('#8e9598', x + 0.08, TALL - 0.6, 0.74, 0.03);
        b.box('#8e9598', x + 0.08, TALL - 0.35, 0.74, 0.03);
        b.box('#3aa0d8', x + 0.6, TALL - 1.2, 0.2, 0.09);
      }
    },
    front: (b) => b.counter('#2f63a8', '#f1f1ee', 0.3, 1.7, 0.95),
  },
  AREPERA: {
    back: (b) => {
      b.wall('#e39a45');
      menu(b, '#3a211a');
      b.box('#c9cdce', 0.4, 1.05, 3.6, 0.45);
      b.box('#8e9496', 0.4, 1.36, 3.6, 0.03);
      b.counter('#b9431b', '#f0e6d2', 0.2, 4);
    },
    front: (b) => {
      table(b, 1, '#d9cbb0');
      table(b, 3.3, '#d9cbb0');
    },
  },
  PELUQUERÍA: {
    back: (b) => {
      b.wall('#d8c3dd');
      for (const x of [0.35, 1.7, 3.05]) {
        b.box('#f4f1ea', x - 0.04, 0.46, 1.08, 1.18);
        b.box('#9fb4bf', x, 0.5, 1, 1.1);
        b.box('rgba(255,255,255,0.4)', x + 0.12, 0.5, 0.16, 1.1);
        b.box('#f6f3ee', x - 0.04, 1.68, 1.08, 0.07);
      }
    },
    front: (b) => {
      for (const x of [0.9, 2.3, 3.6]) {
        b.box('#25262a', x - 0.26, TALL - 1.15, 0.52, 0.62);
        b.box('#33353a', x - 0.32, TALL - 0.6, 0.64, 0.14);
        b.box('#a5abaf', x - 0.04, TALL - 0.46, 0.08, 0.4);
        b.disc('#a5abaf', x, TALL - 0.04, 0.26, 0.04);
      }
    },
  },
  ÓPTICA: {
    back: (b) => {
      b.wall('#eef4f4');
      for (const x of [0.25, 1.65, 3.05]) {
        b.box('#cfe3e4', x, 0.3, 1.1, 1.6);
        for (let y = 0.45; y < 1.85; y += 0.2)
          for (let k = 0; k < 4; k++) {
            const color = b.pick(['#1c1e20', '#6d3b22', '#2f5f9b', '#a33b3b']);
            for (const lens of [0, 0.095])
              b.ring(color, x + 0.13 + k * 0.26 + lens, y, 0.036, 0.016);
          }
      }
      b.counter('#ffffff', '#0f7c86', 0.8, 2.8, 0.8);
    },
  },
  ZAPATERÍA: {
    back: (b) => {
      b.wall('#e6dccb');
      const shoe: Item = (x, base) => {
        const color = b.pick(['#1d1b1a', '#6b3d22', '#b98a5a', '#efeeea', '#b02a2a', '#2c4a7a']);
        b.box(color, x, base - 0.13, 0.11, 0.11);
        b.disc(color, x + 0.17, base - 0.05, 0.11, 0.05);
        b.box('#d8d2c5', x, base - 0.025, 0.28, 0.025);
        return 0.34;
      };
      b.shelves([0.5, 0.8, 1.1, 1.4, 1.7, 2.0], shoe, '#b08a5c');
    },
    front: (b) => {
      b.box('#8a3230', 1.3, TALL - 0.45, 1.8, 0.2);
      for (const x of [1.4, 2.9]) b.box('#3a2a22', x, TALL - 0.25, 0.06, 0.25);
    },
  },
  VIVERO: {
    back: (b) => {
      b.wall('#b7c7a4');
      for (const y of [1.0, 1.75]) {
        for (let x = 0.2; x < WIDE - 0.2; x += 0.3) {
          for (let i = 0; i < 12; i++)
            b.disc(
              b.pick(['#2e6b2f', '#4a8f3a', '#79b04e', '#d2497a', '#efc53a']),
              x + (b.next() - 0.5) * 0.3,
              y - 0.18 - b.next() * 0.3,
              0.05,
              0.05,
            );
          b.box('#a4552f', x - 0.08, y - 0.16, 0.16, 0.16);
        }
        b.box('#6d4a2d', 0, y, WIDE, 0.05);
      }
    },
    front: (b) => {
      for (const [x, high] of [
        [0.5, 0.9],
        [1.15, 0.6],
        [2.9, 0.7],
        [3.7, 1.15],
      ])
        pot(b, x, high, '#33702f');
    },
  },
  CAUCHERA: {
    back: (b) => {
      b.wall('#a9b2b8');
      for (const y of [0.42, 1.12])
        for (let x = 0.4; x < WIDE - 0.2; x += 0.6) {
          tyre(b, x, y, 0.29);
          b.box('#5d6367', x - 0.3, y + 0.29, 0.6, 0.04);
        }
      b.box('#b3231e', 0.3, TALL - 0.95, 1.1, 0.95);
      for (let i = 0; i < 4; i++) b.box('#d9dcdd', 0.36, TALL - 0.86 + i * 0.22, 0.98, 0.02);
      b.box('#33383c', 2.6, TALL - 0.75, 0.6, 0.75);
      b.disc('#e2a51d', 2.9, TALL - 0.95, 0.24);
    },
    front: (b) => {
      for (const x of [0.6, 3.75])
        for (let i = 0; i < 5; i++) {
          b.box('#17181a', x - 0.34, TALL - 0.2 * (i + 1), 0.68, 0.18);
          for (let k = 0; k < 9; k++)
            b.box('#2c2e30', x - 0.31 + k * 0.075, TALL - 0.2 * (i + 1) + 0.03, 0.02, 0.12);
        }
      tyre(b, 1.45, TALL - 0.33, 0.33);
    },
  },
  LIBRERÍA: {
    back: (b) => {
      b.wall('#8a6a48');
      const book: Item = (x, base, next) => {
        const [w, h] = [0.03 + next() * 0.035, 0.2 + next() * 0.11];
        b.box(
          b.pick(['#7a2b1f', '#22486b', '#2f5b3a', '#d8c79a', '#4a2f52', '#b9822f']),
          x,
          base - h,
          w,
          h,
        );
        b.box('rgba(255,236,190,0.6)', x, base - h * 0.75, w, 0.02);
        return w;
      };
      b.shelves([0.5, 0.88, 1.26, 1.64, 2.02, 2.4], book, '#6b4526');
    },
    front: (b) => {
      b.counter('#6b4526', '#8a5b34', 0.8, 2.6, 0.7);
      for (let i = 0; i < 9; i++)
        b.box(b.pick(BRIGHT), 0.95 + i * 0.27, TALL - 0.82 - b.next() * 0.12, 0.2, 0.2);
    },
  },
  CAFÉ: {
    back: (b) => {
      b.wall('#6e4a35');
      menu(b, '#1b1512');
      b.shelves(
        [1.28],
        (x, base) => {
          b.box('#f3efe6', x, base - 0.1, 0.1, 0.1);
          return 0.13;
        },
        '#a9794c',
        0.3,
        2.3,
      );
      b.box('#c4c9cb', 2.6, 1.08, 0.85, 0.45);
      b.box('#2b2d2f', 2.68, 1.3, 0.69, 0.2);
      b.counter('#3b241a', '#d3b58a', 0.2, 4);
    },
    front: (b) => {
      table(b, 1.05, '#c9a273');
      table(b, 3.35, '#c9a273');
    },
  },
  LAVANDERÍA: {
    back: (b) => {
      b.wall('#d5e8ee');
      for (const y of [0.55, 1.6])
        for (let x = 0.15; x < WIDE - 0.7; x += 0.83) {
          b.box('#f3f5f5', x, y, 0.78, 0.95);
          b.box('#b9c3c8', x, y, 0.78, 0.14);
          b.box('#2b88b8', x + 0.55, y + 0.04, 0.16, 0.06);
          b.disc('#aeb8bd', x + 0.39, y + 0.53, 0.29);
          b.disc('#26333b', x + 0.39, y + 0.53, 0.22);
          b.disc(b.pick(BRIGHT), x + 0.37, y + 0.62, 0.14, 0.08);
        }
    },
    front: (b) => {
      b.box('#e6eef0', 2.7, TALL - 0.55, 1.2, 0.06);
      for (const x of [2.75, 3.8]) b.box('#8f989c', x, TALL - 0.5, 0.05, 0.5);
      b.disc('#d8e6ea', 3.3, TALL - 0.63, 0.35, 0.12);
    },
  },
  ABASTO: {
    back: (b) => {
      b.wall('#e8dfc6');
      b.shelves(
        [0.55, 0.92, 1.29, 1.66, 2.03, 2.4],
        packet(BRIGHT, 0.14, 0.3)(b),
        '#cfc9ba',
        0.1,
        3.1,
      );
      b.box('#dfe6e8', 3.25, 0.3, 1, TALL - 0.3);
      b.box('#24333b', 3.32, 0.4, 0.86, TALL - 0.6);
      for (let y = 0.75; y < 2.3; y += 0.36)
        for (let x = 3.35; x < 4.1; x += 0.095)
          bottle(['#c22026', '#e2892b', '#3c8f4a', '#dfe5e2'], 0.24)(b)(x, y, b.next);
    },
    front: (b) => {
      for (const [k, color] of ['#e39a22', '#c8372d', '#7fae3c', '#f0d04a'].entries()) {
        const x = 0.3 + k * 0.72;
        b.box('#9a6b3a', x, TALL - 0.7, 0.66, 0.26);
        b.box('#5e4024', x, TALL - 0.44, 0.66, 0.44);
        for (let i = 0; i < 16; i++)
          b.disc(color, x + 0.07 + (i % 8) * 0.075, TALL - 0.72 - (i > 7 ? 0.06 : 0), 0.045);
      }
    },
  },
  RESTAURANTE: {
    back: (b) => {
      b.wall('#b98a62');
      for (const x of [0.35, 1.75, 3.15]) {
        b.box('#4a2c1c', x, 0.4, 0.9, 0.7);
        b.box(b.pick(['#7fa0b0', '#c9a14a', '#7c9a62']), x + 0.06, 0.46, 0.78, 0.58);
      }
      b.box('#5b2f22', 0, 1.35, WIDE, 0.06);
      b.box('#7a3f2c', 0, 1.41, WIDE, TALL - 1.41);
    },
    front: (b) => {
      table(b, 1, '#efe6d6');
      table(b, 3.3, '#efe6d6');
    },
  },
  'COMIDA RÁPIDA': {
    back: (b) => {
      b.wall('#e8c04a');
      menu(b, '#8d1b1b');
      b.box('#c9cdce', 0.3, 1.1, 3.8, 0.4);
      b.counter('#a01c1c', '#f3efe6', 0.2, 4);
    },
    front: (b) => {
      table(b, 1, '#d9372c');
      table(b, 3.3, '#d9372c');
    },
  },
  PIZZERÍA: {
    back: (b) => {
      b.wall('#e6d3ae');
      menu(b, '#1f4d2c');
      b.disc('#9a4a2f', 2.2, 1.5, 0.75, 0.6);
      b.box('#9a4a2f', 1.45, 1.5, 1.5, 0.5);
      b.disc('#1c1512', 2.2, 1.55, 0.42, 0.3);
      b.disc('#f09a2c', 2.2, 1.68, 0.3, 0.1);
      b.counter('#1f6b3b', '#efe6d6', 0.2, 4, 0.75);
    },
    front: (b) => {
      table(b, 1, '#c8372d');
      table(b, 3.4, '#c8372d');
    },
  },
  ROPA: {
    back: (b) => {
      b.wall('#e9e4da');
      const garment: Item = (x, base, next) => {
        const [w, h] = [0.07 + next() * 0.05, 0.6 + next() * 0.2];
        b.box(b.pick([...BRIGHT, '#23262b', '#8f7a66']), x, base + 0.04, w, h);
        return w;
      };
      for (const y of [0.45, 1.45]) {
        for (let x = 0.2; x < WIDE - 0.3;) x += garment(x, y, b.next) + 0.02;
        b.box('#8d9296', 0.15, y, WIDE - 0.3, 0.035);
      }
    },
    front: (b) => {
      // Two dummies with clothes.
      for (const [x, top, low] of [
        [0.95, '#b02a2a', '#23344f'],
        [3.4, '#2f6b63', '#e6ddcb'],
      ] as const) {
        b.disc('#dcc9b4', x, TALL - 1.68, 0.1, 0.13);
        b.box(top, x - 0.21, TALL - 1.52, 0.42, 0.62);
        b.box(low, x - 0.18, TALL - 0.92, 0.36, 0.72);
        b.box('#7d8286', x - 0.02, TALL - 0.2, 0.04, 0.18);
        b.disc('#7d8286', x, TALL - 0.03, 0.2, 0.03);
      }
    },
  },
  BANCO: {
    back: (b) => {
      b.wall('#d6dde4');
      b.box('#1c3f77', 0, 0.2, WIDE, 0.32);
      for (let x = 0.3; x < 4; x += 0.98) {
        b.box('#9fb4c2', x, 0.75, 0.86, 0.75);
        b.box('#f1f3f4', x + 0.3, 1.2, 0.26, 0.3);
      }
      b.counter('#8d6a48', '#eceae4', 0.2, 4, 1.05);
    },
    front: (b) => {
      for (const x of [0.7, 1.7, 2.7, 3.7]) {
        b.box('#b9bdc0', x - 0.02, TALL - 0.95, 0.04, 0.92);
        b.disc('#8c9195', x, TALL - 0.03, 0.15, 0.03);
      }
      b.box('#8d1f26', 0.7, TALL - 0.92, 3, 0.05);
    },
  },
  GIMNASIO: {
    back: (b) => {
      b.wall('#5b5f63');
      b.box('#93a5ae', 0.2, 0.4, WIDE - 0.4, 1.2);
      b.box('#f2c21b', 0, 0.22, WIDE, 0.08);
      for (const y of [1.75, 2.1]) {
        b.box('#202224', 0.3, y, 3.8, 0.05);
        for (let x = 0.4; x < 3.95; x += 0.32) {
          b.box('#17181a', x, y - 0.17, 0.08, 0.17);
          b.box('#a9adb0', x + 0.08, y - 0.11, 0.08, 0.05);
          b.box('#17181a', x + 0.16, y - 0.17, 0.08, 0.17);
        }
      }
    },
    front: (b) => {
      for (const x of [0.5, 2.6]) {
        b.box('#1b1c1e', x, TALL - 0.25, 1.35, 0.16);
        b.box('#33363a', x + 1.1, TALL - 1.3, 0.07, 1.1);
        b.box('#c8372d', x + 0.95, TALL - 1.38, 0.32, 0.16);
      }
    },
  },
  MASCOTAS: {
    back: (b) => {
      b.wall('#cfe8ea');
      b.shelves([0.6, 1], packet(BRIGHT, 0.12, 0.28)(b));
      for (let x = 0.25; x < 3.9; x += 0.68) {
        b.box(b.pick(['#c8372d', '#2f6fb4', '#e2a51d', '#3c8f4a']), x, 1.4, 0.56, 0.75);
        b.box('#f3efe4', x + 0.08, 1.55, 0.4, 0.22);
        b.disc('#7a5332', x + 0.28, 1.95, 0.11);
      }
      b.box('#8a8f92', 0.1, 2.17, WIDE - 0.2, 0.05);
    },
    front: (b) => {
      b.disc('#a33b3b', 0.95, TALL - 0.12, 0.42, 0.13);
      b.disc('#e9dcc4', 0.95, TALL - 0.17, 0.3, 0.07);
      b.box('#8d9599', 3.1, TALL - 0.7, 0.9, 0.05);
      for (let x = 3.1; x < 4.02; x += 0.1) b.box('#8d9599', x, TALL - 0.7, 0.02, 0.7);
    },
  },
  CELULARES: {
    back: (b) => {
      b.wall('#e6e8f1');
      for (const y of [0.35, 0.75, 1.15])
        for (let x = 0.3; x < 4; x += 0.21) {
          b.box(b.pick(['#1b1d22', '#2b2f86', '#d9dbe2', '#b84b6b', '#3f9aa8']), x, y, 0.14, 0.27);
          b.box('#9fc4e6', x + 0.02, y + 0.03, 0.1, 0.2);
        }
      b.counter('#d5dbe0', '#2b2f86', 0.3, 3.8, 0.95);
    },
    front: (b) => b.counter('#aebfc9', '#eef2f4', 0.4, 1.7, 0.9),
  },
  TALLER: {
    back: (b) => {
      b.wall('#9aa1a5');
      b.box('#2f4a6b', 0.25, 0.35, 2.1, 0.95);
      for (let i = 0; i < 16; i++) {
        const [x, y] = [0.35 + (i % 8) * 0.25, 0.42 + Math.floor(i / 8) * 0.45];
        b.box('#cfd3d5', x, y, 0.04, 0.2 + b.next() * 0.12);
        b.disc('#cfd3d5', x + 0.02, y, 0.05);
      }
      b.box('#b3231e', 2.8, TALL - 1.15, 1.2, 1.15);
      for (let i = 0; i < 5; i++) b.box('#e1e3e4', 2.87, TALL - 1.06 + i * 0.22, 1.06, 0.02);
      b.box('#54402f', 0.2, TALL - 0.9, 2.2, 0.08);
      for (const x of [0.25, 2.2]) b.box('#54402f', x, TALL - 0.82, 0.1, 0.82);
    },
    front: (b) => {
      tyre(b, 0.7, TALL - 0.33, 0.33);
      b.box('#1f4f9b', 3.4, TALL - 0.8, 0.5, 0.8);
    },
  },
  CARNICERÍA: {
    back: (b) => {
      b.wall('#eef0ee');
      b.box('#a9afb2', 0.2, 0.35, 4, 0.05);
      for (let x = 0.4; x < 4; x += 0.42) {
        const long = 0.5 + b.next() * 0.35;
        b.box('#8b9195', x + 0.13, 0.38, 0.02, 0.12);
        b.disc('#a5322f', x + 0.14, 0.5 + long / 2, 0.15, long / 2);
        b.disc('#e9c7b6', x + 0.1, 0.5 + long * 0.45, 0.04, long * 0.3);
      }
      b.counter('#f4f5f4', '#b01f26', 0.2, 4);
    },
    front: (b) => showcase(b, ['#a5322f', '#c4504a', '#e0a08e', '#8a2320']),
  },
  QUESOS: {
    back: (b) => {
      b.wall('#efe0b8');
      const wheel: Item = (x, base, next) => {
        const w = 0.24 + next() * 0.12;
        b.box(b.pick(['#f0cf6a', '#f6e7b0', '#d99a3a', '#f8f3e2']), x, base - 0.18, w, 0.18);
        return w;
      };
      b.shelves([0.6, 0.95, 1.3], wheel, '#8a5b34');
      b.counter('#8a5b34', '#f3ead2', 0.2, 4);
    },
    front: (b) => showcase(b, ['#f0cf6a', '#f6e7b0', '#c9706a', '#e8a48c']),
  },
  HOGAR: {
    back: (b) => {
      b.wall('#d8cdbd');
      b.box('#7a4a2b', 0.3, 0.5, 1.2, 1.6);
      b.box('#5b3620', 0.88, 0.55, 0.03, 1.5);
      b.box('#c9a14a', 1.9, 0.4, 0.9, 0.65);
      b.box('#7fa0b0', 1.96, 0.46, 0.78, 0.53);
      b.box('#e9e4d8', 3.2, 0.9, 0.9, 1.65);
      b.box('#b9bdc0', 3.9, 1.1, 0.04, 0.5);
    },
    front: (b) => {
      b.box('#8a3f3a', 1.4, TALL - 0.75, 1.7, 0.4);
      b.box('#a14c45', 1.3, TALL - 0.45, 1.9, 0.33);
      for (const x of [1.25, 3.05]) b.box('#7a3531', x, TALL - 0.6, 0.2, 0.5);
    },
  },
  ENVÍOS: {
    back: (b) => {
      b.wall('#e4dccb');
      const parcel: Item = (x, base, next) => {
        const [w, h] = [0.2 + next() * 0.22, 0.16 + next() * 0.17];
        b.box(b.pick(['#b98a55', '#a87642', '#caa06d']), x, base - h, w, h);
        b.box('#e6d3a8', x + w * 0.42, base - h, w * 0.14, h);
        return w;
      };
      b.shelves([0.55, 0.95, 1.35], parcel, '#7b8084');
      b.counter('#b3441e', '#efece2', 0.2, 4);
    },
    front: (b) => {
      for (const [x, y, w] of [
        [0.4, 0.45, 0.6],
        [0.5, 0.85, 0.42],
        [1.05, 0.38, 0.5],
      ]) {
        b.box('#b98a55', x, TALL - y, w, 0.4);
        b.box('#e6d3a8', x + w * 0.44, TALL - y, 0.06, 0.4);
      }
    },
  },
  CONSULTORIO: {
    back: (b) => {
      b.wall('#e3f0ef');
      b.box('#ffffff', 0.4, 0.4, 0.7, 0.9);
      b.box('#19706d', 0.7, 0.55, 0.1, 0.36);
      b.box('#19706d', 0.57, 0.68, 0.36, 0.1);
      b.box('#c9d8d8', 3.2, 0.45, 0.9, TALL - 0.45);
      b.disc('#8a9a9a', 3.32, 1.5, 0.04);
      b.counter('#ffffff', '#19706d', 1.4, 1.5);
    },
    front: (b) => {
      for (const x of [0.4, 0.95, 3.1, 3.65]) {
        b.box('#2f7f8c', x, TALL - 0.92, 0.45, 0.45);
        b.box('#2f7f8c', x, TALL - 0.46, 0.45, 0.07);
        for (const leg of [0.03, 0.38]) b.box('#8f989c', x + leg, TALL - 0.4, 0.04, 0.4);
      }
    },
  },
  JOYERÍA: {
    back: (b) => {
      b.wall('#3a3150');
      for (const x of [0.3, 1.65, 3]) {
        b.box('#d9cfb8', x, 0.4, 1.1, 1.05);
        for (let y = 0.55; y < 1.4; y += 0.26)
          for (let k = 0; k < 5; k++)
            b.ring(b.pick(['#e6b93c', '#d9dde0']), x + 0.14 + k * 0.2, y, 0.055, 0.018);
      }
      b.counter('#5b3f2c', '#e9e4d8', 0.3, 3.8, 0.8);
    },
    front: (b) => showcase(b, ['#e6b93c', '#d9dde0', '#f3e3a8']),
  },
  TIENDA: {
    back: (b) => {
      b.wall('#e6e1d6');
      b.shelves([0.55, 0.92, 1.29], packet(BRIGHT, 0.1, 0.3)(b), '#a08058');
      b.counter('#7f86b8', '#f0eee6', 0.4, 3.6);
    },
    front: (b) => {
      b.box('#a08058', 2.7, TALL - 0.6, 1.3, 0.06);
      for (const x of [2.75, 3.88]) b.box('#a08058', x, TALL - 0.55, 0.07, 0.55);
      for (let i = 0; i < 5; i++)
        b.box(b.pick(BRIGHT), 2.8 + i * 0.23, TALL - 0.82, 0.17, 0.16 + b.next() * 0.06);
    },
  },
};

/** Paint the inside of a trade over the whole canvas cell, `layer` 0 for the back and 1 for the front. */
export function drawInterior(
  pen: CanvasRenderingContext2D,
  trade: string,
  layer: 0 | 1,
  width: number,
  height: number,
) {
  const known = TRADES[trade];
  if (!known) throw new Error(`Trade without an interior: ${trade}`);
  pen.save();
  pen.scale(width / WIDE, height / TALL);
  pen.beginPath();
  pen.rect(0, 0, WIDE, TALL);
  pen.clip();
  const brush = new Brush(pen, random(trade.length * 97 + trade.charCodeAt(1)));
  if (layer === 0) known.back(brush);
  else known.front?.(brush);
  pen.restore();
}
