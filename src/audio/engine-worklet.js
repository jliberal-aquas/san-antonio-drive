/* global AudioWorkletProcessor, registerProcessor, sampleRate */
/**
 * Four-stroke engine: every firing sends a pressure pulse down an exhaust pipe that rings.
 * No recordings. Parameters: rpm and load (0 with the pedal released, 1 at full power).
 */
class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 820, minValue: 300, maxValue: 8000, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.cycle = 0;
    // No two cylinders are alike.
    this.strength = [1, 0.9, 0.97, 0.86];
    this.offset = [0, 0.252, 0.497, 0.751];
    this.pipes = [0.0061, 0.0098, 0.0147].map((seconds) => ({
      line: new Float32Array(Math.round(seconds * sampleRate)),
      at: 0,
      last: 0,
    }));
    this.rpm = 820;
    this.load = 0;
    this.noise = 0;
    this.low = 0;
    this.body = 0;
    this.high = 0;
    this.seed = 7;
  }

  random() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }

  process(_, [output], { rpm, load }) {
    const [left] = output;
    for (let i = 0; i < left.length; i++) {
      this.rpm += (rpm[0] - this.rpm) * 0.0006;
      this.load += (load[0] - this.load) * 0.001;
      const step = this.rpm / 120 / sampleRate;
      this.cycle += step * (1 + this.random() * 0.02);
      if (this.cycle >= 1) this.cycle -= 1;
      let pressure = 0;
      let intake = 0;
      const sharp = 9 + this.load * 9;
      for (let k = 0; k < 4; k++) {
        let t = this.cycle - this.offset[k];
        if (t < 0) t += 1;
        const pulse = Math.exp(-t * sharp * 4) * Math.min(1, t * 90);
        pressure += pulse * this.strength[k];
        intake += Math.max(0, Math.sin((t - 0.5) * Math.PI * 4)) * (t > 0.5 && t < 0.75 ? 1 : 0);
      }
      const white = this.random();
      this.noise += (white - this.noise) * 0.35;
      const source =
        (pressure - 0.32) * (0.35 + this.load * 0.75) +
        this.noise * pressure * (0.1 + this.load * 0.28) +
        this.noise * intake * this.load * 0.12;
      let ring = 0;
      for (const pipe of this.pipes) {
        const back = pipe.line[pipe.at];
        pipe.last += (back - pipe.last) * 0.42;
        pipe.line[pipe.at] = source - pipe.last * 0.62;
        pipe.at = (pipe.at + 1) % pipe.line.length;
        ring += pipe.last;
      }
      // Valves and belts: a light tick over the exhaust.
      this.high += (white - this.high) * 0.6;
      const ticks = (white - this.high) * Math.max(0, Math.sin(this.cycle * Math.PI * 16)) * 0.03;
      const cut = 0.05 + this.load * 0.16 + (this.rpm / 6500) * 0.12;
      this.low += (source * 0.5 + ring * 0.6 - this.low) * cut;
      this.body += (this.low - this.body) * 0.004;
      left[i] = Math.tanh((this.low - this.body) * 1.5) * 0.6 + ticks;
    }
    return true;
  }
}

registerProcessor('engine', EngineProcessor);
