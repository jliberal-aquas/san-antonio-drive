import type { World } from '../site/world';
import type { Car } from '../sim/car';
import { REDLINE } from '../sim/engine';

const element = (selector: string) => document.querySelector<HTMLElement>(selector)!;

/** Metres on another street before its name replaces the one on screen. */
const SETTLED = 10;
/** A longer way between two updates means that the car was put somewhere else. */
const JUMP = 6;

/** Speed, height above sea level, street name and local map. */
export class Hud {
  private readonly speed = element('[data-hud="speed"]');
  private readonly gear = element('[data-hud="gear"]');
  private readonly gearbox = element('[data-hud="gearbox"]');
  private readonly revs = element('[data-hud="revs"]');
  private readonly altitude = element('[data-hud="altitude"]');
  private readonly street = element('[data-hud="street"]');
  private readonly canvas = document.querySelector<HTMLCanvasElement>('#map')!;
  private readonly plan: HTMLCanvasElement;
  private readonly scale = 1.6;
  private last = { x: Infinity, z: Infinity };
  private crossed = 0;

  constructor(private readonly world: World) {
    this.plan = this.drawPlan();
  }

  private drawPlan() {
    const plan = document.createElement('canvas');
    const { x0, z0, columns, rows, cell } = this.world.terrain;
    plan.width = (columns - 1) * cell * this.scale;
    plan.height = (rows - 1) * cell * this.scale;
    const pen = plan.getContext('2d')!;
    pen.scale(this.scale, this.scale);
    pen.translate(-x0, -z0);
    pen.lineCap = pen.lineJoin = 'round';
    const trace = (points: readonly (readonly [number, number])[]) => {
      pen.beginPath();
      points.forEach(([x, z], i) => (i ? pen.lineTo(x, z) : pen.moveTo(x, z)));
    };
    pen.fillStyle = '#ffffff26';
    for (const building of this.world.buildings) {
      trace(building.outline);
      pen.closePath();
      pen.fill();
    }
    const colors = {
      street: '#8d97a088',
      ops: '#f1eee6',
      zone: '#f1eee6',
      avenue: '#f1eee6',
      ring: '#f1eee6',
      deck: '#ffc22e',
    };
    for (const road of [...this.world.network.roads, this.world.network.deck]) {
      pen.strokeStyle = colors[road.kind];
      pen.lineWidth = road.half * 2;
      trace(road.points);
      pen.stroke();
    }
    pen.fillStyle = '#ff6a3d';
    for (const closure of this.world.closures) {
      pen.beginPath();
      pen.arc(closure.x, closure.z, 2.6, 0, Math.PI * 2);
      pen.fill();
    }
    return plan;
  }

  /** Where streets touch, the nearest one changes at every metre: the name waits. */
  private nameStreet({ x, y, z }: Car) {
    const moved = Math.hypot(x - this.last.x, z - this.last.z);
    this.last = { x, z };
    const name = this.world.streetAt(x, z, y);
    this.crossed = name === this.street.textContent ? 0 : this.crossed + moved;
    if (this.crossed > SETTLED || moved > JUMP) {
      this.street.textContent = name;
      this.crossed = 0;
    }
  }

  update(car: Car) {
    this.speed.textContent = String(Math.round(Math.abs(car.speed) * 3.6));
    const { gear, rpm } = car.engine;
    this.gear.textContent = gear < 0 ? 'R' : String(gear);
    this.gearbox.hidden = !car.engine.manual;
    this.revs.style.transform = `scaleX(${Math.min(1, rpm / REDLINE).toFixed(3)})`;
    this.revs.classList.toggle('high', rpm > REDLINE * 0.88);
    this.altitude.textContent = String(Math.round(car.y));
    this.nameStreet(car);
    const pen = this.canvas.getContext('2d')!;
    const { width, height } = this.canvas;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.translate(width / 2, height * 0.62);
    pen.rotate(-car.heading - Math.PI / 2);
    const { x0, z0 } = this.world.terrain;
    pen.drawImage(this.plan, -(car.x - x0) * this.scale, -(car.z - z0) * this.scale);
    pen.setTransform(1, 0, 0, 1, width / 2, height * 0.62);
    pen.fillStyle = '#e5383b';
    pen.strokeStyle = '#fff';
    pen.lineWidth = 2;
    pen.beginPath();
    pen.moveTo(0, -10);
    pen.lineTo(7, 8);
    pen.lineTo(0, 4);
    pen.lineTo(-7, 8);
    pen.closePath();
    pen.fill();
    pen.stroke();
  }
}
