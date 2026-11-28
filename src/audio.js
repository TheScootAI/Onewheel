// Procedural audio (Web Audio, no samples): motor whine, tyre on dirt, wind in the
// ears, a breathing forest bed with birdsong, and thumps for landings and crashes.

import { clamp } from './util.js';

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.birdTimer = 2;
  }

  start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    const master = (this.master = ctx.createGain());
    master.gain.value = this.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);

    // shared noise
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04; // brownish
      d[i] = w * 0.5 + last * 6;
    }
    this.noiseBuf = buf;
    const noise = (filterType, freq, q = 0.8) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(master);
      src.start();
      return { f, g };
    };
    this.roll = noise('bandpass', 420, 0.7);
    this.wind = noise('lowpass', 500, 0.4);
    this.bed = noise('bandpass', 2400, 0.3);
    this.bed.g.gain.value = 0.012;

    // motor: two detuned oscillators through a resonant low-pass
    const mg = (this.motorGain = ctx.createGain());
    mg.gain.value = 0;
    const mf = (this.motorFilter = ctx.createBiquadFilter());
    mf.type = 'lowpass';
    mf.frequency.value = 600;
    mf.Q.value = 3;
    this.osc = ['sawtooth', 'triangle'].map((type, i) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = 80;
      o.detune.value = i * 9;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.35 : 0.9;
      o.connect(g).connect(mf);
      o.start();
      return o;
    });
    mf.connect(mg).connect(master);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }
  setPaused(p) {
    if (!this.ctx) return;
    if (p) this.ctx.suspend();
    else this.ctx.resume();
  }

  update(sim, dt) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const sp = Math.abs(sim.v);
    const set = (param, v, tc = 0.06) => param.setTargetAtTime(v, t, tc);
    const moving = sim.grounded && !sim.crashed ? 1 : 0;
    // tyre: louder and lower in the rough
    set(this.roll.g.gain, moving * clamp(sp / 9, 0, 1) * (0.05 + 0.1 * (1 - sim.onTrail)));
    set(this.roll.f.frequency, 260 + sp * 70 - 120 * (1 - sim.onTrail));
    set(this.wind.g.gain, clamp((sp * sp) / 110, 0, 1) * 0.16);
    set(this.wind.f.frequency, 300 + sp * 85);
    // motor pitch tracks wheel speed, loudness tracks torque
    const f = 55 + sp * 34;
    for (const o of this.osc) set(o.frequency, f, 0.04);
    set(this.motorFilter.frequency, 350 + sp * 110 + Math.abs(sim.accel) * 90);
    set(this.motorGain.gain, sim.crashed ? 0 : clamp(0.012 + sp * 0.004 + Math.abs(sim.accel) * 0.012, 0, 0.09) * (sp > 0.2 || Math.abs(sim.thr) > 0.1 ? 1 : 0.2));
    // forest bed swells slowly like wind through the canopy
    set(this.bed.g.gain, 0.01 + 0.008 * (0.5 + 0.5 * Math.sin(t * 0.23)) + 0.004 * Math.sin(t * 0.61), 0.5);

    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 1.2 + Math.random() * 5;
      this._bird();
    }
  }

  _bird() {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + 0.02;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const g = ctx.createGain();
    const far = 0.25 + Math.random() * 0.75;
    g.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2500 + far * 5000; // distant birds lose their highs
    if (pan) {
      pan.pan.value = Math.random() * 2 - 1;
      g.connect(lp).connect(pan).connect(this.master);
    } else g.connect(lp).connect(this.master);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.connect(g);
    const kind = Math.floor(Math.random() * 4);
    const base = 2200 + Math.random() * 2600;
    const vol = 0.012 + far * 0.03;
    let t = t0;
    const note = (f0, f1, dur, gap = 0.03) => {
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      t += dur + gap;
    };
    if (kind === 0) for (let i = 0; i < 3 + Math.floor(Math.random() * 4); i++) note(base, base * 1.35, 0.07, 0.05);
    else if (kind === 1) {
      note(base * 1.3, base, 0.16, 0.06);
      note(base, base * 1.5, 0.1, 0.04);
      note(base * 1.5, base * 0.9, 0.2);
    } else if (kind === 2) for (let i = 0; i < 6 + Math.floor(Math.random() * 6); i++) note(base * (1 + 0.04 * i), base * 0.82, 0.045, 0.035);
    else {
      note(base * 0.7, base * 0.72, 0.28, 0.12);
      note(base * 0.56, base * 0.55, 0.36);
    }
    o.start(t0);
    o.stop(t + 0.1);
  }

  _burst(freq, dur, vol, type = 'lowpass') {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 2, dur + 0.05);
    // body thud
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(38, t + dur * 0.8);
    og.gain.setValueAtTime(vol * 1.4, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  thump(impact) {
    if (impact > 0.8) this._burst(500, 0.18, clamp(impact * 0.035, 0.02, 0.25));
  }
  crash(speed) {
    this._burst(1400, 0.5, clamp(0.2 + speed * 0.03, 0.2, 0.5));
    setTimeout(() => this._burst(700, 0.35, 0.18), 260);
  }
}
