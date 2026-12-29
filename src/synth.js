// Offline drum synthesis: every sound is rendered to sample buffers from
// physical-ish models (membrane modes, inharmonic cymbal partials, wire noise).
export const SR = 44100;

let seed = 1;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const buf = (sec) => new Float32Array(Math.ceil(sec * SR));

// Decaying sine; `glide` raises the pitch at the strike like a stretched head.
function mode(out, f, amp, tau, { glide = 0, gt = 0.03, phase = 0, attack = 0 } = {}) {
  const n = Math.min(out.length, Math.ceil(tau * 9 * SR));
  if (glide) {
    let ph = phase;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      ph += (2 * Math.PI * f * (1 + glide * Math.exp(-t / gt))) / SR;
      out[i] += Math.sin(ph) * amp * Math.exp(-t / tau);
    }
    return;
  }
  const w = (2 * Math.PI * f) / SR;
  const r = Math.exp(-1 / (tau * SR));
  const a1 = 2 * r * Math.cos(w);
  const a2 = -r * r;
  let y1 = Math.sin(phase - w) / r;
  let y2 = Math.sin(phase - 2 * w) / (r * r);
  const ed = attack ? Math.exp(-1 / (attack * SR)) : 0;
  let e = ed ? 1 : 0;
  for (let i = 0; i < n; i++) {
    const y = a1 * y1 + a2 * y2;
    y2 = y1;
    y1 = y;
    out[i] += y * amp * (1 - e);
    e *= ed;
  }
}

function biquad(x, type, f, q = 0.707) {
  const w = (2 * Math.PI * Math.min(f, SR * 0.49)) / SR;
  const c = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; }
  else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); }
  else { b0 = al; b1 = 0; b2 = -al; }
  const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = v; y2 = y1; y1 = y;
    x[i] = y;
  }
  return x;
}

function noise(out, amp, tau, { hp = 0, lp = 0, bp = 0, q = 0.8, attack = 0, delay = 0 } = {}) {
  const d = Math.floor(delay * SR);
  const n = Math.min(out.length - d, Math.ceil((tau * 8 + attack * 4) * SR));
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rnd() * 2 - 1;
  if (hp) biquad(x, 'hp', hp);
  if (lp) biquad(x, 'lp', lp);
  if (bp) biquad(x, 'bp', bp, q);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i + d] += x[i] * amp * Math.exp(-t / tau) * (attack ? 1 - Math.exp(-t / attack) : 1);
  }
}

function finish(chs, peak, drive = 0) {
  let m = 1e-9;
  for (const c of chs) {
    if (drive) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * drive);
    for (let i = 0; i < c.length; i++) m = Math.max(m, Math.abs(c[i]));
  }
  for (const c of chs) {
    const g = peak / m;
    const fade = Math.floor(c.length * 0.12);
    for (let i = 0; i < c.length; i++) {
      c[i] *= g;
      const left = c.length - i;
      if (left < fade) c[i] *= left / fade;
    }
  }
  return chs;
}

// Circular-membrane mode ratios
const MEM = [1, 1.593, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.6, 4.06];

function kick() {
  const o = buf(0.8);
  mode(o, 51, 1, 0.16, { glide: 1.5, gt: 0.016 });
  mode(o, 84, 0.35, 0.07, { glide: 0.5, gt: 0.012 });
  mode(o, 142, 0.14, 0.035);
  noise(o, 0.55, 0.02, { lp: 700 });
  noise(o, 0.5, 0.0045, { bp: 3400, q: 0.7 });
  noise(o, 0.16, 0.012, { bp: 5200 });
  mode(o, 1900, 0.09, 0.005);
  return finish([o], 0.98, 1.5);
}

function snare(kind) {
  const o = buf(0.75);
  const f = 192 * (1 + (rnd() - 0.5) * 0.012);
  if (kind === 'rim') {
    // cross-stick: stick laid across the hoop
    for (const [fr, a, t] of [[420, 0.35, 0.02], [905, 0.8, 0.02], [1720, 1, 0.014], [2630, 0.55, 0.01], [3950, 0.3, 0.006]])
      mode(o, fr, a, t, { phase: rnd() * 3 });
    noise(o, 0.4, 0.004, { hp: 1800 });
    noise(o, 0.05, 0.05, { hp: 3000 });
    return finish([o], 0.8);
  }
  mode(o, f, 0.75, 0.075, { glide: 0.35, gt: 0.012 });
  mode(o, f * 1.72, 0.5, 0.055, { glide: 0.15, gt: 0.01 });
  MEM.slice(2).forEach((r) => mode(o, f * r * 1.04, 0.13 * (0.6 + rnd() * 0.6), 0.03 + rnd() * 0.025, { phase: rnd() * 6 }));
  noise(o, 1.1, 0.004, { hp: 1200 });
  // wires: a dense early rattle and a thinner tail
  noise(o, 0.85, 0.055, { hp: 1500, lp: 9500, attack: 0.0012 });
  noise(o, 0.5, 0.12, { bp: 4300, q: 0.5, attack: 0.004, delay: 0.002 });
  noise(o, 0.16, 0.17, { hp: 6000, attack: 0.004 });
  return finish([o], 0.95, 1.25);
}

function tom(f, len) {
  const o = buf(len * 7);
  mode(o, f, 1, len, { glide: 0.2, gt: 0.045 });
  MEM.slice(1, 8).forEach((r, i) =>
    mode(o, f * r, (0.42 / (1 + i * 0.5)) * (0.7 + rnd() * 0.5), len / (1.7 + i * 0.55), { glide: 0.1, gt: 0.03, phase: rnd() * 6 }));
  noise(o, 0.5, 0.004, { bp: 2600, q: 0.6 });
  noise(o, 0.28, 0.018, { lp: 1600 });
  noise(o, 0.025, 0.2, { hp: 2500, lp: 8000 }); // sympathetic snare buzz
  return finish([o], 0.95, 1.15);
}

function cymbal({ len, n, lo, hi, tauLo, slope, bloom = 0, tilt = 0, wash = [], tick = 0.3, extra = [], peak = 0.9 }) {
  const L = buf(len), R = buf(len);
  for (let i = 0; i < n; i++) {
    const f = lo * Math.pow(hi / lo, Math.pow((i + rnd()) / n, 0.8));
    const tau = tauLo * Math.pow(f / lo, -slope) * (0.6 + rnd() * 0.8);
    const a = (0.35 + rnd()) * Math.pow(f / 2500, tilt) * (f < 500 ? 0.5 : 1);
    const at = bloom ? bloom * (0.3 + rnd()) * Math.min(1.5, f / 3000) : 0;
    const pan = rnd();
    mode(L, f, a * (0.5 + pan / 2), tau, { phase: rnd() * 6.28, attack: at });
    mode(R, f * (1 + (rnd() - 0.5) * 0.0006), a * (1 - pan / 2), tau, { phase: rnd() * 6.28, attack: at });
  }
  const k = Math.sqrt(n);
  for (const [f, a, t] of extra) {
    const p = rnd() * 6;
    mode(L, f, a * k, t, { phase: p });
    mode(R, f, a * k, t, { phase: p + 0.5 });
  }
  for (const [f, a, t, at] of wash) {
    noise(L, a * k, t, { bp: f, q: 0.6, attack: at });
    noise(R, a * k, t, { bp: f, q: 0.6, attack: at });
  }
  noise(L, tick * k, 0.003, { hp: 2500 });
  noise(R, tick * k, 0.003, { hp: 2500 });
  for (const c of [L, R]) biquad(c, 'hp', lo * 0.8);
  return finish([L, R], peak);
}

const hat = (o) => cymbal({ lo: 420, hi: 15000, tilt: 0.35, ...o });

export const RECIPES = {
  kick: [2, () => kick()],
  snare: [4, () => snare()],
  rim: [2, () => snare('rim')],
  tom1: [2, () => tom(158, 0.2)],
  tom2: [2, () => tom(122, 0.25)],
  tom3: [2, () => tom(82, 0.34)],
  hhc: [4, () => hat({ len: 0.4, n: 70, tauLo: 0.05, slope: 0.15, wash: [[8200, 0.9, 0.028, 0], [5200, 0.4, 0.018, 0]], tick: 0.6, peak: 0.7 })],
  hhp: [2, () => hat({ len: 0.35, n: 60, tauLo: 0.045, slope: 0.2, wash: [[5200, 0.7, 0.03, 0.004]], tick: 0.05, peak: 0.45 })],
  hho: [2, () => hat({ len: 2.2, n: 150, tauLo: 0.42, slope: 0.08, wash: [[8500, 0.8, 0.32, 0.002], [4800, 0.35, 0.2, 0.002]], tick: 0.5, peak: 0.75 })],
  crash1: [2, () => cymbal({ len: 4, n: 260, lo: 260, hi: 15500, tauLo: 1.25, slope: 0.22, bloom: 0.012, tilt: 0.05, wash: [[7000, 1.3, 0.42, 0.004], [3400, 0.7, 0.3, 0.008]], tick: 0.5 })],
  crash2: [2, () => cymbal({ len: 4.6, n: 280, lo: 190, hi: 14000, tauLo: 1.6, slope: 0.25, bloom: 0.018, tilt: -0.05, wash: [[5600, 1.3, 0.5, 0.005], [2700, 0.7, 0.4, 0.01]], tick: 0.45 })],
  ride: [3, () => cymbal({ len: 3.4, n: 170, lo: 310, hi: 12500, tauLo: 1.1, slope: 0.12, bloom: 0.03, tilt: -0.1, wash: [[6500, 0.25, 0.5, 0.02]], tick: 0.9, extra: [[2870, 0.32, 0.16], [3710, 0.36, 0.2], [4930, 0.3, 0.13], [6240, 0.22, 0.09]], peak: 0.6 })],
  bell: [2, () => cymbal({ len: 3.2, n: 60, lo: 400, hi: 9000, tauLo: 0.9, slope: 0.15, tilt: -0.3, tick: 0.6, extra: [[668, 0.35, 0.8], [1204, 0.55, 0.9], [1990, 0.7, 0.75], [2915, 0.75, 0.6], [4180, 0.5, 0.4], [5630, 0.3, 0.25]], peak: 0.7 })],
};

export function roomIR() {
  const out = [];
  for (let c = 0; c < 2; c++) {
    const o = buf(0.75);
    for (let i = 0; i < 14; i++) {
      const t = 0.004 + rnd() * 0.04;
      o[Math.floor(t * SR)] += (rnd() > 0.5 ? 1 : -1) * 0.5 * Math.exp(-t / 0.03);
    }
    noise(o, 0.16, 0.13, { lp: 6500, hp: 180, attack: 0.012 });
    out.push(o);
  }
  return out;
}
