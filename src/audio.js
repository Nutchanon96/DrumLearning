import { RECIPES, roomIR, SR } from './synth.js';

const PAN = { kick: 0, snare: -0.12, rim: -0.16, hhc: -0.45, hho: -0.45, hhp: -0.45, tom1: -0.2, tom2: 0.18, tom3: 0.45, crash1: -0.4, crash2: 0.55, ride: 0.4, bell: 0.4 };
const GAIN = { kick: 1.05, snare: 0.8, rim: 0.6, hhc: 0.42, hho: 0.42, hhp: 0.45, tom1: 0.78, tom2: 0.82, tom3: 0.92, crash1: 0.5, crash2: 0.52, ride: 0.42, bell: 0.42 };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.samples = {};
    this.vol = { drums: 0.9, backing: 0.6, click: 0.6 };
    this.last = {};
    this.openHats = [];
    this.session = null;
    // Rendering needs no user gesture, so it happens while the home screen is showing.
    this.ready = this.render();
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  get latency() { return this.ctx ? Math.min(0.25, this.ctx.outputLatency || this.ctx.baseLatency || 0) : 0; }

  // Must follow a user gesture; safe to call repeatedly.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume();
      return this.ready;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new AC({ latencyHint: 'interactive', sampleRate: SR }));
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -9; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.16; comp.knee.value = 8;
    this.out = g(0.68, ctx.destination); // compressor adds make-up gain; keep peaks under full scale
    comp.connect(this.out);
    this.master = g(0.9, comp);
    this.drums = g(this.vol.drums, this.master);
    this.backing = g(this.vol.backing, this.master);
    this.click = g(this.vol.click, this.master);
    const conv = ctx.createConvolver();
    conv.buffer = this.toBuffer(roomIR());
    conv.connect(g(0.5, this.drums));
    this.room = g(1, conv);
    return this.ready;
  }

  toBuffer(chs) {
    const b = new AudioBuffer({ numberOfChannels: chs.length, length: chs[0].length, sampleRate: SR });
    chs.forEach((c, i) => b.copyToChannel(c, i));
    return b;
  }

  async render() {
    for (const id of ['kick', 'snare', 'hhc', 'hho', 'tom1', 'tom2', 'tom3', 'ride', 'crash1', 'crash2', 'bell', 'hhp', 'rim']) {
      const [n, make] = RECIPES[id];
      this.samples[id] = [];
      for (let i = 0; i < n; i++) {
        this.samples[id].push(this.toBuffer(make()));
        await new Promise((r) => setTimeout(r, 30));
      }
    }
  }

  setVolume(k, v) {
    this.vol[k] = v;
    if (this.ctx) this[k].gain.setTargetAtTime(v, this.now, 0.02);
  }

  play(pad, vel = 0.8, time = 0) {
    const set = this.samples[pad];
    if (!this.ctx || !set || !set.length) return;
    const ctx = this.ctx;
    const t = Math.max(time, ctx.currentTime);
    let i = Math.floor(Math.random() * set.length);
    if (i === this.last[pad]) i = (i + 1) % set.length;
    this.last[pad] = i;
    const src = ctx.createBufferSource();
    src.buffer = set[i];
    src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.014;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(20000, 1800 + 19000 * vel * vel); // softer = darker
    const amp = ctx.createGain();
    amp.gain.value = GAIN[pad] * Math.pow(vel, 1.5);
    const pan = ctx.createStereoPanner();
    pan.pan.value = PAN[pad];
    src.connect(lp).connect(amp).connect(pan);
    pan.connect(this.drums);
    const send = ctx.createGain();
    send.gain.value = pad === 'kick' ? 0.12 : pad.startsWith('hh') ? 0.15 : 0.3;
    pan.connect(send).connect(this.room);
    src.start(t);
    if (pad === 'hhc' || pad === 'hhp' || pad === 'hho') {
      this.openHats = this.openHats.filter((h) => h.end > ctx.currentTime);
      for (const h of this.openHats) if (h.t < t) h.amp.gain.setTargetAtTime(0, t, 0.018);
      if (pad === 'hho') this.openHats.push({ amp, t, end: t + 2.2 });
    }
  }

  tick(time, accent) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const t = Math.max(time, this.now);
    o.type = 'triangle';
    o.frequency.value = accent ? 1760 : 1175;
    g.gain.setValueAtTime(accent ? 0.7 : 0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g).connect(this.session || this.click);
    o.start(t); o.stop(t + 0.08);
  }

  // Backing notes hang off a per-run bus so stopping silences what is already scheduled.
  openSession() {
    this.closeSession();
    const ctx = this.ctx;
    this.session = ctx.createGain();
    this.session.gain.value = 1;
    this.session.connect(this.click);
    this.band = ctx.createGain();
    this.band.connect(this.backing);
  }
  closeSession() {
    for (const k of ['session', 'band']) {
      const n = this[k];
      if (!n) continue;
      n.gain.setTargetAtTime(0, this.now, 0.02);
      setTimeout(() => n.disconnect(), 200);
      this[k] = null;
    }
  }

  note({ ins, n, v = 0.7 }, time, dur) {
    const ctx = this.ctx;
    if (!ctx || !this.band) return;
    const t = Math.max(time, ctx.currentTime);
    const f = mtof(n);
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const osc = [];
    const add = (type, fr, g = 1, det = 0, decay = 0) => {
      const o = ctx.createOscillator();
      const a = ctx.createGain();
      o.type = type; o.frequency.value = fr; o.detune.value = det; a.gain.value = g;
      if (decay) a.gain.setTargetAtTime(0, t, decay);
      o.connect(a).connect(lp);
      osc.push(o);
      return o;
    };
    let tail = 0.08;
    const e = out.gain;
    e.setValueAtTime(0, t);
    if (ins === 'bass') {
      add('sawtooth', f, 0.5); add('sine', f, 0.8);
      lp.frequency.setValueAtTime(1100, t);
      lp.frequency.exponentialRampToValueAtTime(260, t + 0.22);
      e.linearRampToValueAtTime(0.5 * v, t + 0.008);
      e.setTargetAtTime(0.3 * v, t + 0.02, 0.2);
    } else if (ins === 'keys') {
      add('sine', f, 0.8); add('sine', f * 2, 0.22, 3); add('triangle', f, 0.35, -5);
      add('sine', f * 7, 0.05, 0, 0.03); // tine attack
      lp.frequency.value = 3200;
      e.linearRampToValueAtTime(0.2 * v, t + 0.006);
      e.setTargetAtTime(0.05 * v, t + 0.01, 0.5);
      tail = 0.2;
    } else if (ins === 'gtr') {
      add('sawtooth', f, 0.6, -6); add('sawtooth', f, 0.6, 7); add('square', f * 1.5, 0.25);
      lp.frequency.value = 1900; lp.Q.value = 1.2;
      e.linearRampToValueAtTime(0.13 * v, t + 0.006);
      e.setTargetAtTime(0.09 * v, t + 0.03, 0.2);
    } else {
      const a = add('square', f, 0.3), b = add('sawtooth', f, 0.35, 6);
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5.2;
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(9, t + 0.4);
      lfo.connect(lg); lg.connect(a.detune); lg.connect(b.detune);
      osc.push(lfo);
      lp.frequency.value = Math.min(6000, f * 5);
      e.linearRampToValueAtTime(0.2 * v, t + 0.015);
      e.setTargetAtTime(0.14 * v, t + 0.05, 0.25);
      tail = 0.12;
    }
    const end = t + Math.max(0.05, dur);
    e.setTargetAtTime(0, end, tail / 3);
    lp.connect(out).connect(this.band);
    osc.forEach((o) => { o.start(t); o.stop(end + tail * 2); });
  }
}
