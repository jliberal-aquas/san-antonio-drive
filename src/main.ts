import './style.css';
import { levels } from './audio/mixer';
import { Sound } from './audio/sound';
import { loadScans } from './render/materials/scans';
import { loadSportsCar } from './render/sports-car';
import { View, type Quality } from './render/view';
import { siteData } from './site/site-data';
import { World } from './site/world';
import { Simulation } from './sim/simulation';
import { Hud } from './ui/hud';
import { Input } from './ui/input';

const query = new URLSearchParams(location.search);
const testing = query.get('test') === '1';
const quality: Quality = query.get('quality') === 'low' ? 'low' : 'high';

const world = new World(siteData);
const simulation = new Simulation(world);
const home = query.get('start') ?? 'san-antonio';
simulation.start(home);
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const button = document.querySelector<HTMLButtonElement>('#drive')!;
const [sportsCar] = await Promise.all([loadSportsCar(), loadScans()]).catch((error: unknown) => {
  document.body.dataset.state = 'failed';
  button.disabled = false;
  button.textContent = 'No se pudo cargar el carro. Reintentar';
  button.addEventListener('click', () => location.reload());
  throw error;
});
const view = new View(simulation, canvas, quality, sportsCar);
const hours = { dia: 'day', atardecer: 'dusk', noche: 'night' } as const;
view.setHour(hours[query.get('hora') as keyof typeof hours] ?? 'day');
const hud = new Hud(world);
const sound = new Sound(simulation);
const input = new Input({
  KeyC: () => view.player.nextCamera(),
  KeyM: () => (sound.muted = !sound.muted),
  KeyE: () => simulation.car.engine.shift(1),
  KeyQ: () => simulation.car.engine.shift(-1),
  KeyN: () => view.nextHour(),
  KeyT: () => (simulation.car.engine.manual = !simulation.car.engine.manual),
  KeyR: () => simulation.start(home),
  Escape: () => {
    const { state } = document.body.dataset;
    if (state !== 'ready') setState(state === 'driving' ? 'paused' : 'driving');
  },
});

function setState(state: 'ready' | 'driving' | 'paused') {
  document.body.dataset.state = state;
  button.disabled = false;
  button.textContent = state === 'paused' ? 'Seguir manejando' : 'Manejar';
}
button.addEventListener('click', () => {
  setState('driving');
  sound.start();
  button.blur();
});

window.addEventListener('blur', () => {
  if (!testing && document.body.dataset.state === 'driving') setState('paused');
});

function advance(seconds: number) {
  // Read the keys often enough for a key press to act within a few hundredths of a second.
  for (let left = seconds; left > 1e-9; left -= 0.025) {
    simulation.controls = input.read();
    simulation.advance(Math.min(0.025, left));
  }
}

if (testing) {
  window.drive = {
    snapshot() {
      const { x, y, z, heading, speed, onDeck } = simulation.car;
      return { x, y, z, heading, speed, onDeck };
    },
    motion() {
      const { pitch, roll, slide, drift, steer, suspension, engine } = simulation.car;
      const { gear, rpm } = engine;
      return { pitch, roll, gear, rpm, slide, drift, steer, travel: [...suspension.travel] };
    },
    sound: () => ({ ...levels(simulation, input.pressed('KeyH')), master: sound.loudness }),
    advance(seconds) {
      advance(seconds);
      hud.update(simulation.car);
    },
    route: (name) => world.route(name),
    ground: (x, z) => world.surface(x, z, -Infinity).height,
    objects: (kind) => view.registry.list(kind),
    traffic: () =>
      simulation.traffic.vehicles.map(
        ({ kind, x, y, z, heading, speed, length, width, onDeck }) => ({
          kind,
          x,
          y,
          z,
          heading,
          speed,
          length,
          width,
          onDeck,
        }),
      ),
    people: () =>
      simulation.people.everyone.map(({ x, y, z, speed, height }) => ({ x, y, z, speed, height })),
    look: (place) => (view.free = place),
    show(layer, visible) {
      view.scene.getObjectByName(layer)!.visible = visible;
    },
    restart(place) {
      simulation.start(place);
      hud.update(simulation.car);
    },
  };
}

document.addEventListener('visibilitychange', () => sound.rest(document.hidden));
// Every texture was painted by the graphics card: if it forgets them, start again.
view.renderer.domElement.addEventListener('webglcontextrestored', () => location.reload());

let last = performance.now();
view.renderer.setAnimationLoop((now) => {
  // After a long start the first frame brings an hour older than the clock.
  const elapsed = Math.min(0.1, Math.max(0, now - last) / 1000);
  if (testing && now - last < 400) return;
  last = now;
  input.poll();
  if (!testing && document.body.dataset.state === 'driving') advance(elapsed);
  hud.update(simulation.car);
  sound.update(input.pressed('KeyH'), document.body.dataset.state === 'driving');
  view.draw(elapsed);
});
hud.update(simulation.car);
setState('ready');

if (import.meta.env.DEV && query.get('look') === '1') {
  void import('./dev-look').then(({ installLook }) => installLook(simulation, view));
}
