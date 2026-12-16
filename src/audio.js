// Весь звук синтезируется: мотор, шины, дождь, эффекты и фоновый бит.
import { clamp } from './util.js';
export class Audio {
  constructor() {
    this.on = true;
    this.music = true;
    this.ctx = null;
  }
  start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const A = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = A.createGain();
    this.master.gain.value = 0.55;
    const comp = A.createDynamicsCompressor();
    this.master.connect(comp).connect(A.destination);
    const nb = (this.nb = A.createBuffer(1, A.sampleRate * 2, A.sampleRate)),
      d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = (type, f, q) => {
      const s = A.createBufferSource();
      s.buffer = nb;
      s.loop = true;
      const b = A.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      const g = A.createGain();
      g.gain.value = 0;
      s.connect(b).connect(g).connect(this.master);
      s.start();
      return { b, g };
    };
    this.tire = noise('bandpass', 1700, 3);
    this.road = noise('lowpass', 420, 0.4);
    this.water = noise('bandpass', 2600, 0.6);
    this.rain = noise('highpass', 2600, 0.3);
    this.wind = noise('bandpass', 500, 0.5);
    // мотор: три осциллятора через искажение и фильтр
    this.eg = A.createGain();
    this.eg.gain.value = 0;
    this.ef = A.createBiquadFilter();
    this.ef.type = 'lowpass';
    this.ef.Q.value = 2;
    const sh = A.createWaveShaper(),
      cv = new Float32Array(257);
    for (let i = 0; i < 257; i++) {
      const x = i / 128 - 1;
      cv[i] = Math.tanh(x * 2.6);
    }
    sh.curve = cv;
    this.osc = [
      ['sawtooth', 1, 0.5],
      ['square', 0.5, 0.34],
      ['sawtooth', 1.505, 0.2],
    ].map(([t, m, v]) => {
      const o = A.createOscillator();
      o.type = t;
      const g = A.createGain();
      g.gain.value = v;
      o.connect(g).connect(sh);
      o.start();
      return { o, m };
    });
    sh.connect(this.ef).connect(this.eg).connect(this.master);
    this.mg = A.createGain();
    this.mg.gain.value = 0.2;
    this.mg.connect(this.master);
    this.beat = 0;
    this.next = A.currentTime + 0.1;
  }
  setOn(v) {
    this.on = v;
    if (this.ctx) this.master.gain.setTargetAtTime(v ? 0.55 : 0, this.ctx.currentTime, 0.05);
  }
  setMusic(v) {
    this.music = v;
    if (this.ctx) this.mg.gain.setTargetAtTime(v ? 0.2 : 0, this.ctx.currentTime, 0.1);
  }
  update(v, rain, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      k = { lada: [34, 150, 0.1], gaz: [24, 105, 0.13], lambo: [52, 330, 0.13] }[v.kind],
      f = k[0] + v.rpm * k[1],
      s = (p, x, c = 0.05) => p.setTargetAtTime(x, t, c);
    for (const { o, m } of this.osc) s(o.frequency, f * m, 0.03);
    s(this.ef.frequency, 260 + v.rpm * (v.kind === 'lambo' ? 3600 : 1500) + (v.gasOn ? 500 : 0));
    s(this.eg.gain, active ? k[2] * (0.5 + v.rpm * 0.7) * (v.gasOn ? 1 : 0.62) : 0);
    const a = active ? v.abs : 0;
    s(this.tire.g.gain, active ? clamp(v.slip - 0.25) * 0.2 * clamp(a / 5) : 0);
    s(this.tire.b.frequency, 1300 + a * 18);
    s(this.road.g.gain, clamp(a / 40) * 0.3);
    s(this.wind.g.gain, clamp((a - 18) / 45) * 0.22);
    s(this.water.g.gain, v.wet * clamp(a / 12) * 0.3);
    s(this.rain.g.gain, rain * 0.075, 0.4);
    if (this.music) this.sequence();
  }
  note(f, t, d, type, v, cut = 1800) {
    const A = this.ctx,
      o = A.createOscillator(),
      g = A.createGain(),
      b = A.createBiquadFilter();
    o.type = type;
    o.frequency.value = f;
    b.type = 'lowpass';
    b.frequency.value = cut;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(b).connect(g).connect(this.mg);
    o.start(t);
    o.stop(t + d + 0.02);
  }
  hit(t, d, v, f, type = 'highpass') {
    const A = this.ctx,
      s = A.createBufferSource();
    s.buffer = this.nb;
    const b = A.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    const g = A.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(b).connect(g).connect(this.mg);
    s.start(t, Math.random());
    s.stop(t + d);
  }
  sequence() {
    // дворовый бит в миноре, 4 аккорда
    const A = this.ctx,
      st = 60 / 112 / 4;
    if (this.next < A.currentTime - 0.5) this.next = A.currentTime + 0.05;
    while (this.next < A.currentTime + 0.18) {
      const i = this.beat++,
        t = this.next,
        q = i % 16,
        bar = (i >> 4) % 8,
        root = [57, 53, 48, 55, 57, 53, 50, 52][bar],
        F = (n) => 440 * 2 ** ((n - 69) / 12);
      this.next += st * (i % 2 ? 0.88 : 1.12);
      if (q === 0 || q === 10 || (q === 7 && bar % 2)) {
        const o = A.createOscillator(),
          g = A.createGain();
        o.frequency.setValueAtTime(130, t);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
        g.gain.setValueAtTime(0.95, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
        o.connect(g).connect(this.mg);
        o.start(t);
        o.stop(t + 0.3);
      }
      if (q === 4 || q === 12) {
        this.hit(t, 0.17, 0.42, 1500, 'bandpass');
      }
      if (q % 2 === 0) this.hit(t, 0.045, q % 4 ? 0.16 : 0.08, 7500);
      if ([0, 3, 6, 8, 11, 14].includes(q)) this.note(F(root - 24), t, 0.2, 'square', 0.32, 420);
      const minor = [57, 50, 52].includes(root),
        ch = [0, minor ? 3 : 4, 7, 12];
      if (q % 8 === 2 || q % 8 === 5)
        ch.slice(0, 3).forEach((n) => this.note(F(root + n), t, 0.26, 'triangle', 0.13));
      const mel = [12, null, 10, 12, null, 7, null, 3, 7, null, 5, 7, null, 3, 5, null][q];
      if (bar % 4 > 1 && mel !== null)
        this.note(F(root + 12 + (minor ? mel : mel === 3 ? 4 : mel)), t, 0.16, 'square', 0.05, 2600);
    }
  }
  sfx(n, p = 1) {
    if (!this.ctx) return;
    const A = this.ctx,
      t = A.currentTime,
      tone = (f, d, at = 0, ty = 'triangle', v = 0.28, to) => {
        const o = A.createOscillator(),
          g = A.createGain();
        o.type = ty;
        o.frequency.setValueAtTime(f, t + at);
        if (to) o.frequency.exponentialRampToValueAtTime(to, t + at + d);
        g.gain.setValueAtTime(0, t + at);
        g.gain.linearRampToValueAtTime(v, t + at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + at + d);
        o.connect(g).connect(this.master);
        o.start(t + at);
        o.stop(t + at + d + 0.02);
      },
      nz = (d, f, v, ty = 'lowpass') => {
        const s = A.createBufferSource();
        s.buffer = this.nb;
        const b = A.createBiquadFilter();
        b.type = ty;
        b.frequency.value = f;
        const g = A.createGain();
        g.gain.setValueAtTime(v, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + d);
        s.connect(b).connect(g).connect(this.master);
        s.start(t, Math.random());
        s.stop(t + d);
      };
    ({
      load: () => {
        tone(520, 0.12);
        tone(780, 0.16, 0.07);
      },
      serve: () => {
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, i * 0.07));
      },
      perfect: () => {
        [659, 784, 988, 1319, 1568].forEach((f, i) => tone(f, 0.4, i * 0.06, 'triangle', 0.3));
      },
      coin: () => {
        tone(1400, 0.1, 0, 'square', 0.09);
        tone(1870, 0.3, 0.07, 'square', 0.09);
      },
      fail: () => {
        tone(330, 0.35, 0, 'sawtooth', 0.16, 180);
        tone(220, 0.5, 0.25, 'sawtooth', 0.16, 90);
      },
      order: () => {
        tone(880, 0.1, 0, 'sine', 0.22);
        tone(1175, 0.18, 0.12, 'sine', 0.22);
      },
      tick: () => tone(900, 0.05, 0, 'square', 0.08),
      click: () => tone(600, 0.06, 0, 'triangle', 0.2, 900),
      horn: () => {
        const h = p;
        tone(h, 0.42, 0, 'sawtooth', 0.16);
        tone(h * 1.26, 0.42, 0, 'sawtooth', 0.16);
      },
      crash: () => {
        nz(0.35 + p * 0.02, 900 + p * 60, Math.min(0.9, 0.2 + p * 0.06));
        tone(90, 0.25, 0, 'square', 0.2, 40);
        nz(0.5, 3500, Math.min(0.3, p * 0.02), 'highpass');
      },
      bump: () => {
        nz(0.14, 700, 0.3);
        tone(180, 0.1, 0, 'triangle', 0.2, 80);
      },
      splash: () => nz(0.4, 1900, 0.16 * p, 'bandpass'),
      door: () => {
        nz(0.09, 420, 0.75);
        tone(120, 0.12, 0.02, 'triangle', 0.35, 60);
      },
      bell: () => {
        tone(1568, 0.5, 0, 'sine', 0.16);
        tone(2093, 0.7, 0.11, 'sine', 0.14);
      },
      step: () => nz(0.06, 500 + p * 500, 0.1 + p * 0.06),
      splat: () => nz(0.16, 1800, 0.12, 'bandpass'),
      win: () => {
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.45, i * 0.12, 'triangle', 0.3));
      },
    })[n]?.();
  }
}
