import { family, PADS } from './pads.js';

export const PERFECT = 0.045, GOOD = 0.12;

// Owns song time. Modes: 'play' (judged), 'demo' (auto-played), 'wait' (time stops
// until the right pad is hit), 'jam' (backing only, looping), 'idle' (just display).
export class Transport {
  constructor(audio) { this.a = audio; this.mode = 'idle'; this.pos = 0; this.notes = []; this.offset = 0; }

  load(chart) {
    this.stop();
    this.chart = chart;
    this.notes = chart.notes.map((n) => ({ ...n, state: 0 }));
    this.pos = 0; this.mode = 'idle';
    this.resetStats();
  }
  resetStats() { this.st = { perfect: 0, good: 0, miss: 0, extra: 0, combo: 0, best: 0, deltas: [], per: {} }; }

  get spb() { return 60 / (this.chart.bpm * this.rate); }
  get active() { return this.mode !== 'idle' && !this.paused; }
  get running() { return this.mode !== 'idle'; }

  start({ mode, rate = 1, click = false, countIn = 4, band = true }) {
    this.a.openSession();
    this.mode = mode; this.rate = rate; this.click = click; this.band = band; this.countIn = countIn;
    this.notes.forEach((n) => { n.state = 0; n.shown = false; });
    this.resetStats();
    this.paused = false;
    this.pos = -countIn;
    this.wi = 0;
    this.t0 = this.a.now + 0.12 + countIn * this.spb;
    this.queue();
    this.qi = 0;
  }
  queue() {
    const q = [];
    const c = this.chart;
    const wait = this.mode === 'wait';
    for (let b = -this.countIn; b < (this.click && !wait ? c.beats : 0); b++) q.push({ t: b, k: 'click', acc: ((b % 4) + 4) % 4 === 0 });
    if (this.band && !wait) c.band.forEach((e) => q.push({ t: e.t, k: 'band', e }));
    if (this.mode === 'demo') this.notes.forEach((n) => q.push({ t: n.t, k: 'drum', n }));
    this.q = q.sort((a, b) => a.t - b.t);
  }
  setRate(r) { // keeps the musical position while changing tempo
    if (this.running && !this.paused) { const p = this.rawBeat(); this.rate = r; this.t0 = this.a.now - p * this.spb; } else this.rate = r;
  }
  stop() { if (this.mode !== 'idle') this.a.closeSession(); this.mode = 'idle'; this.paused = false; }
  pause() {
    if (!this.active) return;
    this.pos = this.beat(); this.paused = true;
    this.a.closeSession();
  }
  resume() {
    if (!this.paused) return;
    this.a.openSession();
    const from = this.mode === 'wait' ? this.pos : Math.max(-this.countIn, this.pos - 2); // two beats to find the pulse again
    this.t0 = this.a.now + 0.1 - from * this.spb;
    this.qi = this.q.findIndex((e) => e.t >= from && (e.k !== 'drum' || !e.n.state));
    if (this.qi < 0) this.qi = this.q.length;
    this.paused = false; this.pos = from; this.lastWait = null;
  }

  rawBeat() { return (this.a.now - this.t0) / this.spb; }
  beat() {
    if (this.paused || this.mode === 'idle') return this.pos;
    if (this.mode === 'wait' && this.pos >= 0) return this.pos;
    return (this.a.now - this.a.latency - this.t0) / this.spb; // what the player hears now
  }

  tick() {
    if (!this.active) return;
    const { a } = this;
    const horizon = a.now + 0.16;
    while (this.qi < this.q.length) {
      const e = this.q[this.qi];
      const t = this.t0 + e.t * this.spb;
      if (t > horizon) break;
      this.qi++;
      if (t < a.now - 0.1) continue;
      if (e.k === 'click') a.tick(t, e.acc);
      else if (e.k === 'band') a.note(e.e, t, e.e.d * this.spb);
      else if (!e.n.state) a.play(e.n.pad, e.n.v, t);
    }
  }

  update(dt) {
    if (!this.active) return;
    if (this.mode === 'wait' && this.pos >= 0) return this.updateWait(dt);
    const b = (this.pos = this.beat());
    const spb = this.spb;
    if (this.mode === 'demo') {
      for (const n of this.notes) {
        if (n.shown) continue;
        const lead = (n.t - b) * spb;
        if (lead > 0.1) break;
        n.shown = true;
        this.onDemo?.(n, Math.max(0, lead));
      }
      for (const n of this.notes) { if (n.t > b) break; n.state ||= 3; }
    } else if (this.mode === 'play') {
      const late = b - (GOOD + this.offset) / spb;
      for (const n of this.notes) {
        if (n.t > late) break;
        if (!n.state) { n.state = -1; this.count(n, 'miss'); this.onJudge?.({ kind: 'miss', note: n }); }
      }
    }
    if (b >= this.chart.beats - (this.mode === 'jam' ? 0 : 0.0) + (this.mode === 'jam' ? 0 : 0.3)) {
      if (this.mode === 'jam') {
        this.t0 += this.chart.beats * spb; this.countIn = 0; this.queue(); this.qi = 0;
      } else this.finish();
    }
  }
  finish() { const m = this.mode; this.stop(); this.onEnd?.(m); }

  // --- wait mode: walk forward to the next group and hold there
  group() {
    while (this.wi < this.notes.length && this.notes[this.wi].state) this.wi++;
    const f = this.notes[this.wi];
    return f ? this.notes.filter((n) => Math.abs(n.t - f.t) < 0.01) : null;
  }
  updateWait(dt) {
    const g = this.group();
    if (!g) { this.pos += dt / this.spb; if (this.pos > this.notes.at(-1).t + 1) this.finish(); return; }
    this.pos = Math.min(g[0].t, this.pos + (dt / this.spb) * 1.15);
  }

  count(n, kind, d) {
    const s = this.st;
    s[kind]++;
    const p = (s.per[n.pad] ||= { hit: 0, all: 0 });
    p.all++;
    if (kind === 'miss') s.combo = 0;
    else { p.hit++; s.combo++; s.best = Math.max(s.best, s.combo); if (d !== undefined) s.deltas.push(d); }
  }

  // What the hit should sound like: a mouse/touch hit on the hat adopts the written articulation.
  expected(pad) {
    if (!this.active || (this.mode !== 'play' && this.mode !== 'wait')) return pad;
    const n = this.nearest(pad);
    return n ? n.pad : pad;
  }
  nearest(pad) {
    const f = family(pad);
    if (this.mode === 'wait') {
      const g = this.pos >= 0 || this.pos > -0.5 ? this.group() : null;
      return g?.find((n) => !n.state && family(n.pad) === f);
    }
    const b = this.beat() - this.offset / this.spb, w = GOOD / this.spb;
    let best = null;
    for (const n of this.notes) {
      if (n.t > b + w) break;
      if (n.state || n.t < b - w || family(n.pad) !== f) continue;
      const score = Math.abs(n.t - b) + (n.pad === pad ? 0 : 0.02);
      if (!best || score < best.s) best = { n, s: score };
    }
    return best?.n;
  }
  hit(pad) {
    if (!this.active || (this.mode !== 'play' && this.mode !== 'wait')) return null;
    const n = this.nearest(pad);
    if (this.mode === 'wait') {
      if (!n) {
        if (this.pos < 0) return null;
        this.st.extra++;
        return { kind: 'wrong', want: this.group()?.filter((x) => !x.state) };
      }
      n.state = 1; this.count(n, 'perfect');
      if (!this.group()?.some((x) => x.t === n.t)) this.pos = Math.max(this.pos, n.t);
      return { kind: 'ok', note: n };
    }
    if (!n) {
      if (this.beat() < -0.5) return null;
      this.st.extra++;
      return { kind: 'extra' };
    }
    const d = (this.beat() - n.t) * this.spb - this.offset;
    const kind = Math.abs(d) <= PERFECT && n.pad === pad ? 'perfect' : 'good';
    n.state = kind === 'perfect' ? 1 : 2;
    this.count(n, kind, d);
    return { kind, d, note: n };
  }

  accuracy() {
    const s = this.st, all = s.perfect + s.good + s.miss;
    return all ? Math.max(0, (s.perfect + s.good * 0.7 - s.extra * 0.25) / all) : 0;
  }

  guides() {
    if (!this.running) return [];
    const b = this.beat(), spb = this.spb, out = [];
    const mk = (n, f, pulse) => ({ surf: PADS[n.pad].surf, f, pulse, color: PADS[n.pad].color, small: n.pad === 'bell' });
    if (this.mode === 'wait') { const g = this.group(); return g ? g.filter((n) => !n.state).map((n) => mk(n, Math.min(1, Math.max(0, n.t - b)), true)) : []; }
    const lead = Math.max(0.75, Math.min(1.3, spb * 1.6));
    for (const n of this.notes) {
      const s = (n.t - b) * spb;
      if (s > lead) break;
      if (n.state || s < -GOOD) continue;
      out.push(mk(n, Math.max(0, s / lead)));
    }
    return out;
  }
}
