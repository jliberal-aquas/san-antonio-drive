import * as THREE from 'three';
import { random } from '../../site/geometry';
import type { Form } from './form';

/** What a drawn surface is made of. `paint` takes the colour of each car. */
type Finish = {
  color: string;
  paint?: boolean;
  rough?: number;
  metal?: number;
  /** Height over the body, in thousandths of a metre. */
  relief?: number;
  glow?: string;
};

// Its colour is added later: black leaves clean edges when the drawing is seen from far away.
const PAINT: Finish = { color: '#000000', paint: true, rough: 0.36, metal: 0.42 };
const GLASS: Finish = { color: '#07090b', rough: 0.03, metal: 0, relief: -2 };
const GLOSS: Finish = { color: '#0c0d0f', rough: 0.14, metal: 0 };
const PLASTIC: Finish = { color: '#1b1c1e', rough: 0.72, metal: 0 };
const VOID: Finish = { color: '#050506', rough: 0.9, metal: 0, relief: -8 };
const CHROME: Finish = { color: '#d7dadd', rough: 0.13, metal: 1, relief: 2 };
const PLATE: Finish = { color: '#eceff1', rough: 0.45, metal: 0.05, relief: 2 };
const LENS: Finish = { color: '#8f9aa3', rough: 0.08, metal: 0.75, relief: 1 };
const RED: Finish = { color: '#6d0a0d', rough: 0.1, metal: 0.1, relief: 2, glow: '#7a0a08' };
const RED_LINE: Finish = { color: '#ff3a2c', rough: 0.2, metal: 0, relief: 2, glow: '#ff2a18' };
const AMBER: Finish = { color: '#c86a12', rough: 0.15, metal: 0.1, relief: 1 };
const DAY: Finish = { color: '#ffffff', rough: 0.2, metal: 0, relief: 2, glow: '#dfeaff' };

type Point = readonly [number, number];
export type Side = 'side' | 'top' | 'front' | 'rear';
export type Swatch = 'paint' | 'plastic' | 'glass' | 'void' | 'chrome';

/** Drawings of a body from four sides, in metres, that dress its shell. */
export class Livery {
  readonly maps: {
    color: THREE.CanvasTexture;
    surface: THREE.CanvasTexture;
    relief: THREE.CanvasTexture;
    glow: THREE.CanvasTexture;
  };
  private readonly pens: CanvasRenderingContext2D[];
  private readonly scale: number;
  private readonly high: number;
  private readonly size: { width: number; height: number };

  constructor(
    private readonly form: Form,
    width: number,
  ) {
    const { shape, crown, half } = form;
    this.scale = width / shape.shell;
    this.high = crown + 0.06;
    const height = 4 * Math.ceil(((this.high * 2 + half) * this.scale) / 4);
    this.size = { width, height };
    this.pens = [0, 1, 2, 3].map((layer) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const pen = canvas.getContext('2d')!;
      pen.fillStyle = ['#000', 'rgb(255,92,107)', '#808080', '#000'][layer];
      pen.fillRect(0, 0, width, height);
      pen.lineJoin = pen.lineCap = 'round';
      return pen;
    });
    if (shape.box) this.drawBus();
    else this.drawCar();
    this.drawSwatches();
    this.mirrorEdges();
    const [color, surface, relief, glow] = this.pens.map(({ canvas }, layer) => {
      const texture = new THREE.CanvasTexture(canvas);
      if (layer === 0 || layer === 3) texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      return texture;
    });
    this.maps = { color, surface, relief, glow };
  }

  /** Repeat each half drawing beyond the middle of the car, so that no line shows there. */
  private mirrorEdges() {
    const { scale, high, form } = this;
    const strip = Math.floor(0.045 * scale);
    const middle = Math.round(high * scale);
    const [left, top] = [form.half + 0.05, high + form.half].map((value) =>
      Math.round(value * scale),
    );
    for (const pen of this.pens) {
      const { canvas } = pen;
      pen.restore();
      pen.setTransform(1, 0, 0, -1, 0, middle * 2);
      pen.drawImage(canvas, 0, middle, canvas.width, strip, 0, middle, canvas.width, strip);
      const tall = canvas.height - top;
      pen.setTransform(-1, 0, 0, 1, left * 2, 0);
      pen.drawImage(canvas, left, top, strip, tall, left, top, strip, tall);
    }
  }

  uv(side: Side, a: number, b: number): readonly [number, number] {
    const { scale, high, size, form } = this;
    const [x, y] = {
      side: () => [a, high - b],
      top: () => [a, high + Math.abs(b)],
      front: () => [Math.abs(a), high * 2 + form.half - b],
      rear: () => [form.half + 0.05 + Math.abs(a), high * 2 + form.half - b],
    }[side]();
    return [(x * scale) / size.width, 1 - (y * scale) / size.height];
  }

  swatch(name: Swatch): readonly [number, number] {
    const [x, y] = this.spot(name);
    return [
      (x + 0.04) * (this.scale / this.size.width),
      1 - ((y + 0.04) * this.scale) / this.size.height,
    ];
  }

  private spot(name: Swatch): Point {
    const order: Swatch[] = ['paint', 'plastic', 'glass', 'void', 'chrome'];
    return [
      this.form.half * 2 + 0.15 + order.indexOf(name) * 0.1,
      this.high + this.form.half + 0.05,
    ];
  }

  private drawSwatches() {
    const finishes = { paint: PAINT, plastic: PLASTIC, glass: GLASS, void: VOID, chrome: CHROME };
    for (const [name, finish] of Object.entries(finishes)) {
      const [x, y] = this.spot(name as Swatch);
      for (const pen of this.pens) {
        pen.restore();
        pen.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      }
      this.apply({ ...finish, relief: 0 }, (pen) => pen.fillRect(x, y, 0.08, 0.08));
    }
  }

  /** From here on, draw one side of the body: metres, with y upwards. */
  private open(side: Side) {
    const { scale, high, form } = this;
    const spots = { side: [0, high], top: [0, high], front: [0, 0], rear: [form.half + 0.05, 0] };
    const [x, y] = spots[side];
    const base = side === 'side' || side === 'top' ? y : high * 2 + form.half;
    const box = {
      side: [0, 0, form.shape.shell, high],
      top: [0, 0, form.shape.shell, form.half],
      front: [0, 0, form.half, high],
      rear: [0, 0, form.half, high],
    }[side];
    for (const pen of this.pens) {
      pen.restore();
      pen.save();
      const flip = side === 'top' ? 1 : -1;
      pen.setTransform(scale, 0, 0, scale * flip, x * scale, base * scale);
      pen.beginPath();
      pen.rect(box[0], box[1], box[2], box[3]);
      pen.clip();
    }
  }

  private apply(finish: Finish, draw: (pen: CanvasRenderingContext2D) => void) {
    const { color, paint = false, rough = 0.5, metal = 0, relief = 0, glow = '#000' } = finish;
    const level = Math.max(0, Math.min(255, 128 + relief * 9));
    const styles = [
      color,
      `rgb(${paint ? 255 : 0},${Math.round(rough * 255)},${Math.round(metal * 255)})`,
      `rgb(${level},${level},${level})`,
      glow,
    ];
    this.pens.forEach((pen, i) => {
      pen.fillStyle = pen.strokeStyle = styles[i];
      draw(pen);
    });
  }

  private area(points: readonly Point[], finish: Finish, soften = 0) {
    this.apply(finish, (pen) => {
      pen.beginPath();
      points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
      pen.closePath();
      pen.fill();
      if (soften > 0) {
        pen.lineWidth = soften;
        pen.stroke();
      }
    });
  }

  private line(points: readonly Point[], finish: Finish, width: number) {
    this.apply(finish, (pen) => {
      pen.beginPath();
      points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
      pen.lineWidth = width;
      pen.stroke();
    });
  }

  private disc(x: number, y: number, radius: number, finish: Finish) {
    this.apply(finish, (pen) => {
      pen.beginPath();
      pen.arc(x, y, radius, 0, Math.PI * 2);
      pen.fill();
    });
  }

  /** Gap between two panels: a dark groove with soft lips. */
  private seam(points: readonly Point[], width = 0.007) {
    this.line(points, { ...PAINT, relief: -0.5 }, width * 2.4);
    this.line(points, { color: '#0b0b0c', rough: 0.9, relief: -1.6 }, width);
  }

  private along(from: number, to: number, height: (x: number) => number, count = 24): Point[] {
    return Array.from({ length: count + 1 }, (_, i) => {
      const x = from + ((to - from) * i) / count;
      return [x, height(x)];
    });
  }

  /** Reflections of seats and people behind tinted glass. */
  private shadows(points: readonly Point[], seats: readonly Point[]) {
    const pen = this.pens[0];
    pen.save();
    pen.beginPath();
    points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
    pen.clip();
    pen.fillStyle = '#15191c';
    for (const [x, y] of seats) {
      pen.beginPath();
      pen.ellipse(x, y, 0.1, 0.14, 0, 0, Math.PI * 2);
      pen.fill();
      pen.fillRect(x - 0.17, y - 0.6, 0.34, 0.5);
    }
    pen.restore();
  }

  private dust(side: Side, to: number) {
    const next = random(11);
    const pen = this.pens[1];
    const color = this.pens[0];
    for (let i = 0; i < 260; i++) {
      const y = this.form.shape.sill + next() ** 2 * to;
      const x = next() * this.form.shape.shell;
      const size = 0.02 + next() * 0.1;
      pen.fillStyle = 'rgba(255,150,90,0.09)';
      color.fillStyle = 'rgba(170,150,125,0.035)';
      for (const layer of [pen, color]) {
        layer.beginPath();
        layer.ellipse(x, y, size * (side === 'side' ? 1.8 : 1), size, 0, 0, Math.PI * 2);
        layer.fill();
      }
    }
  }

  private drawCar() {
    const { form } = this;
    const { shape } = form;
    const { shell, doors, glass, sill, rugged, axles, wheel, screen, back } = shape;
    const belt = (x: number) => form.belt(x);
    const rail = (x: number) => form.rail(x)[0];

    // --- side -----------------------------------------------------------------
    this.open('side');
    this.dust('side', 0.3);
    const crease = (x: number) => belt(x) - 0.14 - 0.03 * Math.sin((x / shell) * Math.PI);
    this.line(this.along(0.5, shell - 0.3, crease), { ...PAINT, relief: 3 }, 0.035);
    this.line(
      this.along(0.5, shell - 0.3, (x) => crease(x) - 0.03),
      { ...PAINT, relief: -2.5 },
      0.026,
    );
    this.line(
      this.along(axles[0] + 0.5, axles[1] - 0.5, (x) => sill + 0.17 + (x - axles[0]) * 0.022),
      { ...PAINT, relief: 3.4 },
      0.05,
    );
    const lower = rugged ? PLASTIC : GLOSS;
    this.area(
      [
        ...this.along(axles[0], axles[1], () => sill + (rugged ? 0.13 : 0.05)),
        [axles[1], 0],
        [axles[0], 0],
      ],
      lower,
    );
    if (rugged) {
      for (const axle of axles) {
        this.disc(axle, wheel, wheel + 0.125, { ...PLASTIC, relief: 3 });
        this.disc(axle, wheel, wheel + 0.062, VOID);
      }
      this.area(
        [
          [0, 0],
          [axles[0], 0],
          [axles[0], sill + 0.13],
          [0, sill + 0.16],
        ],
        PLASTIC,
      );
      this.area(
        [
          [axles[1], 0],
          [shell, 0],
          [shell, sill + 0.18],
          [axles[1], sill + 0.13],
        ],
        PLASTIC,
      );
    }

    // Windows: one black frame with a pane for each door.
    const [from, to] = glass;
    const under = (x: number) => belt(x) + 0.012;
    const over = (x: number) => Math.max(under(x) + 0.004, rail(x) - 0.03);
    const frame = [...this.along(from, to, under), ...this.along(to, from, over)];
    this.area(frame, GLOSS, 0.03);
    this.line(
      this.along(from - 0.02, to, (x) => under(x) - 0.017),
      rugged ? GLOSS : CHROME,
      0.013,
    );
    const posts = [from, ...doors.slice(1), to];
    for (let i = 0; i < posts.length - 1; i++) {
      const a = posts[i] + (i ? 0.045 : 0.05);
      const b = posts[i + 1] - (i < posts.length - 2 ? 0.045 : 0.03);
      if (b - a < 0.12) continue;
      const pane = [
        ...this.along(a, b, (x) => under(x) + 0.012),
        ...this.along(b, a, (x) => Math.max(under(x) + 0.014, over(x) - 0.014)),
      ];
      this.area(pane, GLASS);
      this.shadows(pane, [[(a + b) / 2 + 0.12, belt(b) + 0.24]]);
    }

    // Doors, handles, fuel cap and side repeater.
    const high = (x: number) => belt(x) - 0.004;
    this.seam([
      [doors[0] + 0.03, sill + 0.09],
      [doors[0], sill + 0.3],
      [doors[0] + 0.02, high(doors[0])],
    ]);
    this.seam([
      [doors[1], sill + 0.09],
      [doors[1], high(doors[1])],
    ]);
    const last = doors[2];
    const clear = Math.min(last, axles[1] - wheel - 0.09);
    this.seam([
      [clear, sill + 0.09],
      [clear + 0.02, wheel + 0.18],
      [last, wheel + 0.42],
      [last + 0.05, high(last)],
    ]);
    this.seam([
      [doors[0] + 0.03, sill + 0.09],
      [clear, sill + 0.09],
    ]);
    for (const post of doors.slice(1)) {
      const y = belt(post) - 0.085;
      this.area(
        [
          [post - 0.23, y - 0.022],
          [post - 0.06, y - 0.022],
          [post - 0.06, y + 0.024],
          [post - 0.23, y + 0.024],
        ],
        { ...PAINT, relief: -5 },
        0.02,
      );
      this.line(
        [
          [post - 0.235, y + 0.006],
          [post - 0.055, y + 0.006],
        ],
        { ...PAINT, relief: 9 },
        0.026,
      );
    }
    const cap = axles[1] + 0.1;
    this.seam(
      [
        [cap, belt(cap) - 0.09],
        [cap + 0.15, belt(cap) - 0.09],
        [cap + 0.15, belt(cap) - 0.23],
        [cap, belt(cap) - 0.23],
        [cap, belt(cap) - 0.09],
      ],
      0.005,
    );

    // Bumpers meet the wings; the lamps wrap around the corners.
    const face = form.top(0);
    this.seam([
      [axles[0] - wheel - 0.06, wheel + 0.12],
      [0.34, face - 0.15],
      [0.3, face - 0.02],
    ]);
    this.seam([
      [axles[1] + wheel + 0.06, wheel + 0.14],
      [shell - 0.32, belt(shell - 0.3) - 0.24],
    ]);
    this.area(
      [
        [0, face - 0.14],
        [0.14, face - 0.135],
        [0.48, face - 0.012],
        [0.44, face + 0.03],
        [0.1, face - 0.02],
        [0, face - 0.045],
      ],
      GLOSS,
      0.01,
    );
    this.area(
      [
        [0, face - 0.125],
        [0.13, face - 0.12],
        [0.42, face - 0.006],
        [0.1, face - 0.036],
        [0, face - 0.055],
      ],
      LENS,
    );
    this.line(
      [
        [0, face - 0.12],
        [0.13, face - 0.115],
        [0.43, face - 0.004],
      ],
      DAY,
      0.011,
    );
    const boot = Math.min(belt(shell - 0.1), form.top(shell) + 0.02);
    this.area(
      [
        [shell, boot - 0.2],
        [shell - 0.2, boot - 0.17],
        [shell - 0.44, boot - 0.045],
        [shell - 0.36, boot - 0.012],
        [shell, boot - 0.045],
      ],
      RED,
      0.012,
    );
    this.line(
      [
        [shell, boot - 0.075],
        [shell - 0.2, boot - 0.066],
        [shell - 0.38, boot - 0.035],
      ],
      RED_LINE,
      0.014,
    );
    this.area(
      [
        [0.42, face - 0.2],
        [0.5, face - 0.2],
        [0.5, face - 0.185],
        [0.42, face - 0.185],
      ],
      AMBER,
    );

    // --- from above --------------------------------------------------------------
    this.open('top');
    const wide = (x: number) => form.rail(x)[1];
    const bonnet = screen[0] - 0.02;
    this.seam([...this.along(0.16, bonnet, (x) => wide(x) * 0.95), [bonnet, 0]]);
    this.seam([
      [0.1, 0],
      [0.12, wide(0.12) * 0.7],
      [0.16, wide(0.16) * 0.95],
    ]);
    this.line(
      this.along(0.2, bonnet - 0.1, (x) => 0.34 + x * 0.09),
      { ...PAINT, relief: 4 },
      0.06,
    );
    const pane = ([a, b]: readonly [number, number], rim: number, step: number) => {
      const shift = step * 0.02;
      this.area(
        [
          ...this.along(a - 0.02, b + 0.02, (x) => wide(x) * 0.985),
          [b + 0.02, -0.1],
          [a - 0.02, -0.1],
        ],
        GLOSS,
      );
      this.area(
        [
          ...this.along(a + rim + shift, b - rim, (x) => wide(x) * 0.93 - 0.02),
          [b - rim, -0.1],
          [a + rim, -0.1],
        ],
        GLASS,
      );
    };
    pane(screen, 0.05, 1);
    if (back[1] - back[0] > 0.3) pane(back, 0.04, 0);
    else
      this.area(
        [
          [back[0] - 0.01, 0],
          [back[0] - 0.01, wide(back[0]) * 0.97],
          [back[1], wide(back[1]) * 0.93],
          [back[1], 0],
        ],
        GLASS,
      );
    this.shadowsAbove(screen);
    this.line(
      [
        [screen[0] + 0.03, 0.1],
        [screen[0] + 0.1, 0.62],
      ],
      { color: '#0a0a0b', rough: 0.6, relief: 7 },
      0.018,
    );
    this.line(
      [
        [screen[0] + 0.02, 0],
        [screen[0] + 0.06, 0.35],
      ],
      { color: '#0a0a0b', rough: 0.6, relief: 7 },
      0.014,
    );
    if (!rugged && shell > 4) {
      const [a, b] = [screen[1] + 0.12, screen[1] + 0.72];
      this.area(
        [
          [a, 0],
          [a, 0.36],
          [b, 0.36],
          [b, 0],
        ],
        GLASS,
        0.02,
      );
    }
    if (rugged)
      this.line(
        this.along(screen[1] + 0.1, back[0] - 0.05, (x) => wide(x) * 0.93),
        { ...CHROME, rough: 0.35, relief: 9 },
        0.034,
      );
    if (shape.top.length > 14 && !rugged) {
      this.seam([
        [back[1] + 0.03, 0],
        [back[1] + 0.03, wide(back[1]) * 0.86],
        [shell - 0.04, wide(shell - 0.04) * 0.9],
      ]);
    }
    if (rugged && shell > 4.6) {
      // Load bed under a black cover.
      this.area(
        [
          [back[1] + 0.05, 0],
          [back[1] + 0.05, 0.72],
          [shell - 0.08, 0.72],
          [shell - 0.08, 0],
        ],
        { ...PLASTIC, relief: -6 },
      );
      for (let x = back[1] + 0.35; x < shell - 0.2; x += 0.36)
        this.line(
          [
            [x, 0],
            [x, 0.72],
          ],
          { ...PLASTIC, relief: -2 },
          0.03,
        );
    }

    this.drawFace(face);
    this.drawTail(boot);
  }

  private shadowsAbove(screen: readonly [number, number]) {
    const pen = this.pens[0];
    const fade = pen.createLinearGradient(screen[0], 0, screen[1], 0);
    fade.addColorStop(0, '#1d2326');
    fade.addColorStop(0.5, '#0a0d0f');
    fade.addColorStop(1, '#040506');
    pen.fillStyle = fade;
    pen.fillRect(
      screen[0] + 0.08,
      0,
      screen[1] - screen[0] - 0.14,
      this.form.rail(screen[0] + 0.3)[1] * 0.8,
    );
  }

  private drawFace(face: number) {
    const { sill, rugged } = this.form.shape;
    const wide = this.form.plan(0);
    this.open('front');
    this.area(
      [
        [0, sill - 0.1],
        [wide, sill - 0.1],
        [wide, sill + 0.03],
        [0, sill + 0.03],
      ],
      PLASTIC,
    );
    // Lower intake with its mesh, and a pocket on each side.
    const mouth: Point[] = [
      [0, sill + 0.05],
      [wide * 0.62, sill + 0.05],
      [wide * 0.55, sill + 0.17],
      [0, sill + 0.17],
    ];
    this.area(mouth, VOID, 0.02);
    for (let y = sill + 0.07; y < sill + 0.17; y += 0.03)
      this.line(
        [
          [0, y],
          [wide * 0.57, y],
        ],
        { ...GLOSS, relief: -2 },
        0.008,
      );
    this.area(
      [
        [wide * 0.7, sill + 0.07],
        [wide * 0.95, sill + 0.1],
        [wide * 0.97, sill + 0.24],
        [wide * 0.78, sill + 0.17],
      ],
      GLOSS,
      0.02,
    );
    this.disc(wide * 0.84, sill + 0.135, 0.028, LENS);
    // Grille.
    const [low, high] = rugged ? [face - 0.25, face - 0.05] : [face - 0.2, face - 0.055];
    const grille: Point[] = [
      [0, low],
      [wide * 0.4, low],
      [wide * 0.52, high],
      [0, high],
    ];
    this.area(grille, { ...CHROME, color: '#8c9196' }, 0.03);
    this.area(grille, VOID, 0.008);
    for (let y = low + 0.02; y < high; y += 0.026) {
      const reach = wide * (0.39 + (0.12 * (y - low)) / (high - low));
      this.line(
        [
          [0, y],
          [reach, y],
        ],
        { ...GLOSS, relief: 1 },
        0.011,
      );
    }
    for (let x = 0.03; x < wide * 0.5; x += 0.06)
      this.line(
        [
          [x, low + 0.01],
          [x + 0.02, high - 0.01],
        ],
        { ...GLOSS, relief: -1 },
        0.006,
      );
    this.disc(0, (low + high) / 2 + 0.01, 0.036, CHROME);
    // Lamps: dark housing, two projectors and a line of daylight.
    const lamp: Point[] = [
      [wide * 0.5, face - 0.12],
      [wide, face - 0.145],
      [wide, face - 0.03],
      [wide * 0.55, face - 0.055],
    ];
    this.area(lamp, GLOSS, 0.014);
    for (const x of [0.66, 0.82]) {
      this.disc(wide * x, face - 0.09, 0.034, { ...CHROME, relief: 0 });
      this.disc(wide * x, face - 0.09, 0.027, LENS);
      this.disc(wide * x - 0.006, face - 0.084, 0.012, { ...DAY, glow: '#8a93a0' });
    }
    this.line(
      [
        [wide * 0.53, face - 0.117],
        [wide * 0.9, face - 0.134],
        [wide, face - 0.13],
      ],
      DAY,
      0.012,
    );
    // Plate and seams.
    this.area(
      [
        [0, low - 0.075],
        [0.17, low - 0.075],
        [0.17, low - 0.005],
        [0, low - 0.005],
      ],
      PLATE,
      0.006,
    );
    this.seam(
      [
        [0, face - 0.028],
        [wide * 0.56, face - 0.03],
        [wide, face - 0.016],
      ],
      0.006,
    );
    this.line(
      [
        [wide * 0.6, sill + 0.24],
        [wide, sill + 0.27],
      ],
      { ...PAINT, relief: -4 },
      0.03,
    );
  }

  private drawTail(boot: number) {
    const { sill, shell } = this.form.shape;
    const wide = this.form.plan(shell);
    // The bumper starts higher than the sills.
    const foot = sill + 0.1;
    this.open('rear');
    this.area(
      [
        [0, 0],
        [wide, 0],
        [wide, foot + 0.12],
        [0, foot + 0.12],
      ],
      PLASTIC,
    );
    for (const x of [0.12, 0.26, 0.4])
      this.line(
        [
          [x, foot - 0.02],
          [x, foot + 0.09],
        ],
        { ...PLASTIC, relief: 7 },
        0.012,
      );
    this.area(
      [
        [wide * 0.62, foot + 0.03],
        [wide * 0.84, foot + 0.03],
        [wide * 0.82, foot + 0.085],
        [wide * 0.64, foot + 0.085],
      ],
      CHROME,
      0.014,
    );
    this.area(
      [
        [wide * 0.65, foot + 0.043],
        [wide * 0.81, foot + 0.043],
        [wide * 0.8, foot + 0.072],
        [wide * 0.66, foot + 0.072],
      ],
      VOID,
    );
    const lamp: Point[] = [
      [wide * 0.46, boot - 0.16],
      [wide, boot - 0.205],
      [wide, boot - 0.045],
      [wide * 0.42, boot - 0.055],
    ];
    this.area(lamp, { ...GLOSS, relief: -2 }, 0.02);
    this.area(lamp, RED);
    this.line(
      [
        [0, boot - 0.078],
        [wide * 0.5, boot - 0.078],
        [wide, boot - 0.075],
      ],
      RED_LINE,
      0.016,
    );
    this.line(
      [
        [wide * 0.5, boot - 0.138],
        [wide, boot - 0.172],
      ],
      RED_LINE,
      0.01,
    );
    this.area(
      [
        [wide * 0.62, boot - 0.125],
        [wide * 0.78, boot - 0.13],
        [wide * 0.78, boot - 0.1],
        [wide * 0.62, boot - 0.097],
      ],
      { ...LENS, color: '#c9cdd0' },
    );
    this.area(
      [
        [0, boot - 0.28],
        [0.3, boot - 0.28],
        [0.27, boot - 0.12],
        [0, boot - 0.12],
      ],
      { ...PAINT, relief: -5 },
      0.02,
    );
    this.area(
      [
        [0, boot - 0.25],
        [0.17, boot - 0.25],
        [0.17, boot - 0.17],
        [0, boot - 0.17],
      ],
      PLATE,
      0.006,
    );
    this.disc(0, boot - 0.1, 0.032, CHROME);
    this.seam([
      [0, sill + 0.29],
      [wide * 0.66, sill + 0.29],
      [wide * 0.75, boot - 0.18],
    ]);
    this.line(
      [
        [wide * 0.8, sill + 0.2],
        [wide * 0.97, sill + 0.2],
      ],
      { ...RED, relief: 1 },
      0.022,
    );
  }

  /** City bus: band of windows, folding doors and a tall windscreen. */
  private drawBus() {
    const { form } = this;
    const { shell, sill, glass, doors, axles, wheel } = form.shape;
    const [base, roof] = [form.belt(4), form.rail(4)[0]];
    this.open('side');
    this.dust('side', 0.8);
    this.area(
      [
        [0, 0.62],
        [shell, 0.62],
        [shell, 0.86],
        [0, 0.86],
      ],
      { color: '#2a5fa0', rough: 0.35, metal: 0.05 },
    );
    this.area(
      [
        [0, 0.9],
        [shell, 0.9],
        [shell, 0.96],
        [0, 0.96],
      ],
      { color: '#e0a321', rough: 0.35, metal: 0.05 },
    );
    this.area(
      [
        [0, 0],
        [shell, 0],
        [shell, sill + 0.05],
        [0, sill + 0.05],
      ],
      PLASTIC,
    );
    for (let x = 0.4; x < shell; x += 1.18)
      this.seam(
        [
          [x, sill],
          [x, base],
        ],
        0.009,
      );
    this.area(
      [
        [glass[0], base + 0.05],
        [glass[1], base + 0.05],
        [glass[1], roof - 0.22],
        [glass[0], roof - 0.22],
      ],
      GLOSS,
      0.05,
    );
    for (let x = glass[0] + 0.05; x < glass[1] - 0.3; x += 1.1) {
      const end = Math.min(x + 1.03, glass[1] - 0.04);
      const pane: Point[] = [
        [x, base + 0.08],
        [end, base + 0.08],
        [end, roof - 0.25],
        [x, roof - 0.25],
      ];
      this.area(pane, GLASS);
      this.shadows(pane, [
        [x + 0.3, base + 0.42],
        [x + 0.82, base + 0.38],
      ]);
      this.line(
        [
          [x, roof - 0.6],
          [end, roof - 0.6],
        ],
        { ...CHROME, rough: 0.4 },
        0.022,
      );
    }
    const [a, b] = doors;
    this.area(
      [
        [a, sill + 0.03],
        [b, sill + 0.03],
        [b, roof - 0.2],
        [a, roof - 0.2],
      ],
      GLOSS,
      0.03,
    );
    for (const [from, to] of [
      [a + 0.04, (a + b) / 2 - 0.03],
      [(a + b) / 2 + 0.03, b - 0.04],
    ]) {
      this.area(
        [
          [from, sill + 0.14],
          [to, sill + 0.14],
          [to, roof - 0.26],
          [from, roof - 0.26],
        ],
        GLASS,
      );
    }
    for (const axle of axles) this.disc(axle, wheel, wheel + 0.1, { ...PLASTIC, relief: 3 });

    this.open('top');
    for (const x of [2.2, 5.6])
      this.seam(
        [
          [x, 0],
          [x, 0.42],
          [x + 0.8, 0.42],
          [x + 0.8, 0],
        ],
        0.012,
      );
    this.area(
      [
        [3.6, 0],
        [3.6, 0.55],
        [4.9, 0.55],
        [4.9, 0],
      ],
      { color: '#d8d9d6', rough: 0.6, relief: 8 },
      0.04,
    );

    const wide = form.plan(0);
    this.open('front');
    this.area(
      [
        [0, 0],
        [wide, 0],
        [wide, sill + 0.06],
        [0, sill + 0.06],
      ],
      PLASTIC,
    );
    this.area(
      [
        [0, 0.62],
        [wide, 0.62],
        [wide, 0.86],
        [0, 0.86],
      ],
      { color: '#2a5fa0', rough: 0.35, metal: 0.05 },
    );
    this.area(
      [
        [0, base - 0.12],
        [wide * 0.97, base - 0.12],
        [wide * 0.9, 2.42],
        [0, 2.42],
      ],
      GLOSS,
      0.03,
    );
    this.area(
      [
        [0.012, base - 0.08],
        [wide * 0.92, base - 0.08],
        [wide * 0.86, 2.16],
        [0.012, 2.16],
      ],
      GLASS,
    );
    this.area(
      [
        [0, 2.22],
        [wide * 0.66, 2.22],
        [wide * 0.66, 2.38],
        [0, 2.38],
      ],
      { color: '#1c1206', rough: 0.2, glow: '#5a2c06' },
    );
    this.line(
      [
        [0.06, base - 0.06],
        [0.5, base + 0.34],
      ],
      { color: '#0a0a0b', rough: 0.6, relief: 7 },
      0.022,
    );
    this.area(
      [
        [wide * 0.56, 0.64],
        [wide * 0.95, 0.66],
        [wide * 0.95, 0.83],
        [wide * 0.58, 0.83],
      ],
      GLOSS,
      0.02,
    );
    for (const x of [0.66, 0.84]) {
      this.disc(wide * x, 0.745, 0.066, CHROME);
      this.disc(wide * x, 0.745, 0.052, LENS);
    }
    this.line(
      [
        [0, 0.98],
        [wide, 0.98],
      ],
      DAY,
      0.01,
    );
    this.area(
      [
        [0, sill + 0.09],
        [0.18, sill + 0.09],
        [0.18, sill + 0.18],
        [0, sill + 0.18],
      ],
      PLATE,
    );

    this.open('rear');
    this.area(
      [
        [0, 0],
        [wide, 0],
        [wide, sill + 0.08],
        [0, sill + 0.08],
      ],
      PLASTIC,
    );
    this.area(
      [
        [0, 1.6],
        [wide * 0.8, 1.6],
        [wide * 0.76, 2.3],
        [0, 2.3],
      ],
      GLASS,
      0.04,
    );
    for (let y = 0.7; y < 1.2; y += 0.06)
      this.line(
        [
          [0, y],
          [wide * 0.6, y],
        ],
        { ...PLASTIC, relief: -6 },
        0.022,
      );
    this.area(
      [
        [wide * 0.78, 0.66],
        [wide * 0.93, 0.66],
        [wide * 0.93, 1.24],
        [wide * 0.78, 1.24],
      ],
      RED,
      0.02,
    );
    this.line(
      [
        [wide * 0.86, 0.7],
        [wide * 0.86, 1.2],
      ],
      RED_LINE,
      0.02,
    );
    this.area(
      [
        [0, 0.5],
        [0.18, 0.5],
        [0.18, 0.59],
        [0, 0.59],
      ],
      PLATE,
    );
  }
}
