import type { Controls } from '../sim/car';

const KEYS: Record<string, 'up' | 'down' | 'left' | 'right' | 'stop'> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'stop',
};

/** Buttons of a standard gamepad that do the same as a key, once per press. */
const BUTTONS: Record<number, string> = { 2: 'KeyQ', 1: 'KeyE', 3: 'KeyC', 8: 'KeyR', 9: 'Escape' };
/** Sticks never rest exactly in the middle. */
const REST = 0.12;

/** Keyboard and gamepad. `actions` run once per key press. */
export class Input {
  private readonly held = new Set<string>();
  private readonly down = new Set<string>();
  private readonly clicked = new Set<number>();

  constructor(private readonly actions: Record<string, () => void>) {
    window.addEventListener('keydown', (event) => {
      this.down.add(event.code);
      if (KEYS[event.code]) {
        event.preventDefault();
        this.held.add(event.code);
      } else if (!event.repeat) actions[event.code]?.();
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
      this.down.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.down.clear();
    });
  }

  /** Whether a key is being held, whatever it does. */
  pressed(code: string) {
    return this.down.has(code);
  }

  read(): Controls {
    const pressed = new Set([...this.held].map((code) => KEYS[code]));
    const pad = this.pad();
    if (pad && pressed.size === 0) return pad;
    return {
      throttle: pressed.has('up') ? 1 : 0,
      brake: pressed.has('down') ? 1 : 0,
      steer: Number(pressed.has('right')) - Number(pressed.has('left')),
      handbrake: pressed.has('stop'),
    };
  }

  /** Buttons act once. Call in every frame. */
  poll() {
    const pad = connected();
    for (const [index, key] of Object.entries(BUTTONS)) {
      const button = Number(index);
      if (!pad?.buttons[button]?.pressed) this.clicked.delete(button);
      else if (!this.clicked.has(button)) {
        this.clicked.add(button);
        this.actions[key]?.();
      }
    }
  }

  /** Triggers for the pedals, left stick for the wheel, first button for the handbrake. */
  private pad(): Controls | null {
    const pad = connected();
    if (!pad) return null;
    const tilt = pad.axes[0] ?? 0;
    const steer = Math.sign(tilt) * Math.max(0, (Math.abs(tilt) - REST) / (1 - REST));
    const [brake, throttle] = [pad.buttons[6]?.value ?? 0, pad.buttons[7]?.value ?? 0];
    const handbrake = pad.buttons[0]?.pressed ?? false;
    if (!steer && !brake && !throttle && !handbrake) return null;
    return { throttle, brake, steer, handbrake, analog: true };
  }
}

const connected = () =>
  navigator.getGamepads().find((pad) => pad?.connected && pad.mapping === 'standard') ?? null;
