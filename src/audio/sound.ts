import type { Simulation } from '../sim/simulation';
import type { Vehicle } from '../sim/traffic';
import engineWorklet from './engine-worklet.js?url';
import { levels, type Levels } from './mixer';

const VOICES = 4;

type Voice = {
  gain: GainNode;
  tone: OscillatorNode;
  filter: BiquadFilterNode;
  panner: StereoPannerNode;
};

/** Everything that is heard, made in the browser: there are no recordings. */
export class Sound {
  muted = false;
  private context: AudioContext | null = null;
  private master!: GainNode;
  private meter!: AnalyserNode;
  private readonly gains = new Map<string, GainNode>();
  private readonly voices: Voice[] = [];
  private motor: AudioWorkletNode | null = null;
  private windTone!: BiquadFilterNode;
  private skidTone!: BiquadFilterNode;
  private struck = 0;
  private nextBird = 0;
  private birds!: GainNode;
  private noise!: AudioBuffer;

  constructor(private readonly simulation: Simulation) {}

  /** Browsers allow sound only after the player presses something. */
  start() {
    if (this.context) {
      void this.context.resume();
      return;
    }
    const context = new AudioContext({ latencyHint: 'interactive' });
    this.context = context;
    this.master = new GainNode(context, { gain: 0 });
    this.meter = new AnalyserNode(context, { fftSize: 1024 });
    const limiter = new DynamicsCompressorNode(context, {
      threshold: -12,
      ratio: 5,
      attack: 0.004,
      release: 0.18,
    });
    this.master.connect(limiter).connect(this.meter).connect(context.destination);
    this.noise = this.makeNoise(4);
    this.buildAir();
    this.buildHorn();
    this.buildTraffic();
    void context.audioWorklet.addModule(engineWorklet).then(() => this.buildEngine());
    void context.resume();
  }

  /** Root mean square of what reaches the speakers. */
  get loudness() {
    if (!this.context) return 0;
    const samples = new Float32Array(this.meter.fftSize);
    this.meter.getFloatTimeDomainData(samples);
    return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
  }

  /** Nobody listens to a hidden tab. */
  rest(hidden: boolean) {
    if (hidden) void this.context?.suspend();
    else void this.context?.resume();
  }

  update(horn: boolean, playing: boolean) {
    const { context } = this;
    if (!context) return;
    const now = context.currentTime;
    const loud = levels(this.simulation, horn);
    const glide = (param: AudioParam, value: number, time = 0.05) =>
      param.setTargetAtTime(value, now, time);
    glide(this.master.gain, playing && !this.muted ? 2.3 : 0, 0.03);
    this.mix(loud, glide);

    const { car } = this.simulation;
    const pace = Math.abs(car.speed);
    if (this.motor) {
      glide(this.motor.parameters.get('rpm')!, car.engine.rpm, 0.02);
      glide(this.motor.parameters.get('load')!, car.engine.load, 0.02);
    }
    glide(this.windTone.frequency, 260 + pace * 26);
    glide(this.skidTone.frequency, 640 + pace * 14 + car.slide * 120);
    if (loud.impact > 0.06 && loud.impact > this.struck * 1.3) this.strike(loud.impact);
    this.struck = loud.impact;
    this.place(glide);
    if (now > this.nextBird) this.sing(now);
  }

  private mix(loud: Levels, glide: (param: AudioParam, value: number, time?: number) => void) {
    const shares = { engine: 0.62, tyres: 0.34, wind: 0.5, road: 0.5, ambience: 0.3, horn: 0.4 };
    for (const [name, share] of Object.entries(shares)) {
      const gain = this.gains.get(name);
      if (gain) glide(gain.gain, loud[name as keyof typeof shares] * share);
    }
  }

  private bus(name: string) {
    const gain = new GainNode(this.context!, { gain: 0 });
    gain.connect(this.master);
    this.gains.set(name, gain);
    return gain;
  }

  private makeNoise(seconds: number) {
    const context = this.context!;
    const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private hiss(offset = 0) {
    const source = new AudioBufferSourceNode(this.context!, { buffer: this.noise, loop: true });
    source.start(0, offset);
    return source;
  }

  private filter(type: BiquadFilterType, frequency: number, Q = 0.7) {
    return new BiquadFilterNode(this.context!, { type, frequency, Q });
  }

  private buildEngine() {
    const context = this.context!;
    this.motor = new AudioWorkletNode(context, 'engine', { outputChannelCount: [1] });
    const warmth = new BiquadFilterNode(context, { type: 'lowshelf', frequency: 160, gain: 7 });
    this.motor.connect(warmth).connect(this.filter('lowpass', 5200)).connect(this.bus('engine'));
  }

  /** Wind, tyres on the road, screech and the far city. */
  private buildAir() {
    this.windTone = this.filter('bandpass', 300, 0.5);
    this.hiss(0.3).connect(this.windTone).connect(this.bus('wind'));

    const road = this.bus('road');
    this.hiss(1.1).connect(this.filter('lowpass', 210)).connect(road);
    const grain = new GainNode(this.context!, { gain: 0.12 });
    this.hiss(1.9)
      .connect(this.filter('bandpass', 900, 0.8))
      .connect(grain)
      .connect(road);

    const tyres = this.bus('tyres');
    this.skidTone = this.filter('bandpass', 700, 9);
    this.hiss(2.6)
      .connect(this.skidTone)
      .connect(new GainNode(this.context!, { gain: 5 }))
      .connect(tyres);
    this.hiss(3.1)
      .connect(this.filter('bandpass', 1500, 3))
      .connect(new GainNode(this.context!, { gain: 0.8 }))
      .connect(tyres);

    const ambience = this.bus('ambience');
    this.hiss(0.7).connect(this.filter('lowpass', 130)).connect(ambience);
    const leaves = new GainNode(this.context!, { gain: 0.05 });
    this.hiss(2.2)
      .connect(this.filter('bandpass', 3400, 0.6))
      .connect(leaves)
      .connect(ambience);
    this.birds = new GainNode(this.context!, { gain: 0.35 });
    this.birds.connect(ambience);
  }

  /** Two notes, as in almost every saloon. */
  private buildHorn() {
    const tone = this.filter('lowpass', 2400);
    tone.connect(this.bus('horn'));
    for (const frequency of [415, 522]) {
      const note = new OscillatorNode(this.context!, { type: 'sawtooth', frequency });
      note.connect(new GainNode(this.context!, { gain: 0.3 })).connect(tone);
      note.start();
    }
  }

  private buildTraffic() {
    const context = this.context!;
    for (let i = 0; i < VOICES; i++) {
      const gain = new GainNode(context, { gain: 0 });
      const panner = new StereoPannerNode(context);
      const tone = new OscillatorNode(context, { type: 'sawtooth', frequency: 60 });
      const filter = this.filter('lowpass', 320, 1.2);
      tone.connect(filter).connect(gain);
      this.hiss(i * 0.8)
        .connect(this.filter('bandpass', 620, 0.6))
        .connect(new GainNode(context, { gain: 0.45 }))
        .connect(gain);
      gain.connect(panner).connect(this.master);
      tone.start();
      this.voices.push({ gain, tone, filter, panner });
    }
  }

  /** The nearest vehicles take the voices: they pass from one ear to the other. */
  private place(glide: (param: AudioParam, value: number, time?: number) => void) {
    const { car, traffic } = this.simulation;
    const gap = (one: Vehicle) => Math.hypot(one.x - car.x, one.z - car.z, (one.y - car.y) * 2);
    const near = [...traffic.vehicles].sort((a, b) => gap(a) - gap(b)).slice(0, VOICES);
    near.forEach((vehicle, i) => {
      const { gain, tone, filter, panner } = this.voices[i];
      const far = gap(vehicle);
      const [dx, dz] = [vehicle.x - car.x, vehicle.z - car.z];
      const [ux, uz] = [Math.cos(car.heading), Math.sin(car.heading)];
      const side = (dz * ux - dx * uz) / Math.max(3, far);
      const closing =
        ((Math.cos(vehicle.heading) * dx + Math.sin(vehicle.heading) * dz) * vehicle.speed -
          (ux * dx + uz * dz) * car.speed) /
        Math.max(1, far);
      const heavy = vehicle.kind === 'bus' ? 0.6 : vehicle.kind === 'motorbike' ? 1.9 : 1;
      const pitch = (34 + (vehicle.speed % 6.5) * 9) * heavy * (343 / (343 + closing));
      glide(tone.frequency, pitch, 0.12);
      glide(filter.frequency, 240 + vehicle.speed * 26, 0.12);
      glide(panner.pan, Math.max(-0.9, Math.min(0.9, side)), 0.08);
      glide(gain.gain, far < 45 ? (1 - far / 45) ** 2 * (0.1 + vehicle.speed * 0.012) : 0, 0.12);
    });
  }

  private strike(force: number) {
    const context = this.context!;
    const now = context.currentTime;
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(Math.min(1, force) * 1.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    gain.connect(this.master);
    const crash = new AudioBufferSourceNode(context, { buffer: this.noise });
    crash.connect(this.filter('lowpass', 500 + force * 2600)).connect(gain);
    crash.start(now, Math.random() * 3, 0.5);
    const thud = new OscillatorNode(context, { frequency: 92 });
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.2);
    thud.connect(gain);
    thud.start(now);
    thud.stop(now + 0.5);
  }

  /** A short whistle from some tree. */
  private sing(now: number) {
    this.nextBird = now + 1.2 + Math.random() * 5;
    const base = 2300 + Math.random() * 1900;
    const pan = new StereoPannerNode(this.context!, { pan: Math.random() * 1.6 - 0.8 });
    pan.connect(this.birds);
    const notes = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < notes; i++) {
      const at = now + 0.05 + i * (0.13 + Math.random() * 0.05);
      const gain = new GainNode(this.context!, { gain: 0 });
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.16, at + 0.02);
      gain.gain.linearRampToValueAtTime(0, at + 0.1);
      const note = new OscillatorNode(this.context!, { frequency: base });
      note.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.2), at);
      note.frequency.linearRampToValueAtTime(base * (1 + Math.random() * 0.35), at + 0.09);
      note.connect(gain).connect(pan);
      note.start(at);
      note.stop(at + 0.12);
    }
  }
}
