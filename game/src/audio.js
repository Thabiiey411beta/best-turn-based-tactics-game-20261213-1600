// Synthesised sound effects with the Web Audio API. No audio files:
// every cue is a short pitched oscillator (or filtered noise burst)
// shaped by a gain envelope, so the game stays fully offline.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted) this.play('select');
    return this.muted;
  }
  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  noise(dur, vol = 0.14, freq = 1400, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0);
  }
  play(name) {
    if (this.muted) return;
    switch (name) {
      case 'select': this.tone(660, 0.09, 'triangle', 0.12, 880); break;
      case 'move': this.tone(220, 0.07, 'triangle', 0.08, 300); this.noise(0.05, 0.04, 900); break;
      case 'step': this.noise(0.045, 0.05, 700); break;
      case 'confirm': this.tone(523, 0.1, 'triangle', 0.13); this.tone(784, 0.14, 'triangle', 0.13, null, 0.07); break;
      case 'cancel': this.tone(440, 0.1, 'triangle', 0.1, 300); break;
      case 'invalid': this.tone(160, 0.14, 'square', 0.06, 120); break;
      case 'sword': this.noise(0.16, 0.16, 2600); this.tone(1180, 0.12, 'sawtooth', 0.05, 320); break;
      case 'arrow': this.noise(0.2, 0.1, 3400); this.tone(1500, 0.18, 'sine', 0.05, 700); break;
      case 'magic': this.tone(392, 0.28, 'sine', 0.14, 1175); this.tone(784, 0.24, 'triangle', 0.08, 1568, 0.05); break;
      case 'heal': this.tone(659, 0.22, 'sine', 0.12); this.tone(988, 0.3, 'sine', 0.12, null, 0.1); break;
      case 'hurt': this.tone(196, 0.16, 'square', 0.1, 110); this.noise(0.1, 0.1, 600); break;
      case 'crit': this.noise(0.24, 0.2, 3000); this.tone(1568, 0.22, 'sawtooth', 0.09, 392); break;
      case 'miss': this.noise(0.14, 0.07, 2000); this.tone(880, 0.12, 'sine', 0.05, 520); break;
      case 'fall': this.tone(330, 0.5, 'triangle', 0.14, 82); this.noise(0.3, 0.08, 400, 0.08); break;
      case 'levelup': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.12, null, i * 0.09)); break;
      case 'bell': this.tone(880, 0.7, 'sine', 0.14); this.tone(1320, 0.5, 'sine', 0.06); break;
      case 'victory': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.14, null, i * 0.13)); break;
      case 'defeat': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.13, null, i * 0.16)); break;
      default: this.tone(520, 0.08, 'triangle', 0.08);
    }
  }
}
