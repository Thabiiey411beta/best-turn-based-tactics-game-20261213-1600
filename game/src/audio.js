// audio.js — every sound is synthesized with the Web Audio API: pitched
// oscillators and filtered noise, no audio files. Each player tap gets a
// pitched blip whose note climbs with the action (select < move < strike),
// so the ear can follow the battle without looking.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur = 0.12, type = 'sine', vol = 0.25, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  noise(dur = 0.15, vol = 0.2, freq = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.8;
    const gain = this.ctx.createGain(); gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  // Pitched feedback ladder — one call per player tap / game event.
  select()   { this.tone(660, 0.07, 'triangle', 0.18, 880); }
  hover()    { this.tone(520, 0.04, 'sine', 0.05); }
  moveStep(i = 0) { this.noise(0.05, 0.08, 700 + i * 90); this.tone(300 + i * 40, 0.05, 'triangle', 0.06); }
  confirm()  { this.tone(784, 0.1, 'triangle', 0.2); this.tone(1175, 0.14, 'triangle', 0.16, null, 0.07); }
  cancel()   { this.tone(440, 0.09, 'triangle', 0.14, 330); }
  sword()    { this.noise(0.16, 0.28, 2600); this.tone(1560, 0.18, 'square', 0.05, 620); }
  arrow()    { this.noise(0.22, 0.18, 1800); this.tone(1180, 0.2, 'sine', 0.1, 420); }
  magic()    { this.tone(880, 0.3, 'sine', 0.16, 1760); this.tone(1320, 0.34, 'triangle', 0.1, 660, 0.05); }
  heal()     { [523, 659, 784].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.14, null, i * 0.09)); }
  hurt()     { this.tone(196, 0.16, 'sawtooth', 0.16, 130); this.noise(0.1, 0.14, 500); }
  crit()     { this.sword(); this.tone(2093, 0.25, 'triangle', 0.2, 1568, 0.03); }
  miss()     { this.noise(0.14, 0.1, 3200); }
  fall()     { this.tone(392, 0.5, 'triangle', 0.2, 98); this.noise(0.4, 0.12, 300, 0.05); }
  turnBell() { this.tone(1046, 0.35, 'sine', 0.14); this.tone(1568, 0.3, 'sine', 0.07, null, 0.02); }
  victory()  { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.2, null, i * 0.14)); }
  defeat()   { [392, 370, 349, 311].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.18, null, i * 0.18)); }
}
