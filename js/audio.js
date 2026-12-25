// Small synthesized sound effects. No audio files; the context starts on the first tap.
export class Sfx {
  constructor(state) {
    this.state = state;
    this.ctx = null;
    this.lastCoin = 0;
  }

  // Browsers only allow sound after a tap. Call from a pointer handler.
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _tone(freq, length, type, volume, delay = 0, slideTo = 0) {
    if (!this.state.sound || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  coin() {
    const now = performance.now();
    if (now - this.lastCoin < 110) return;
    this.lastCoin = now;
    this._tone(1245, 0.07, 'square', 0.025);
    this._tone(1661, 0.11, 'square', 0.025, 0.06);
  }

  buy() {
    this._tone(523, 0.09, 'triangle', 0.09);
    this._tone(659, 0.09, 'triangle', 0.09, 0.08);
    this._tone(784, 0.16, 'triangle', 0.09, 0.16);
  }

  deny() {
    this._tone(170, 0.16, 'sawtooth', 0.05, 0, 120);
  }

  goal() {
    [523, 659, 784, 1047].forEach((f, n) => this._tone(f, 0.16, 'triangle', 0.09, n * 0.09));
  }

  rush() {
    this._tone(330, 0.35, 'sawtooth', 0.05, 0, 990);
  }
}
