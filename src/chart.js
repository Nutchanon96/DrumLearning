// Drum patterns are strings, one character per step, one string per lane:
//   x = normal, X = accent, g = ghost, o = open hi-hat, . = nothing
// 16 steps per 4/4 bar for straight time, 12 for shuffle.
const LANES = { h: 'hhc', s: 'snare', k: 'kick', i: 'rim', a: 'tom1', b: 'tom2', f: 'tom3', c: 'crash1', d: 'crash2', r: 'ride', l: 'bell', p: 'hhp' };
const VEL = { x: 0.76, X: 1, g: 0.32, o: 0.8 };

export function barNotes(bar, at) {
  const out = [];
  for (const [lane, pad] of Object.entries(LANES)) {
    const s = bar[lane];
    if (!s) continue;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '.') continue;
      const v = VEL[s[i]] * (lane === 'h' && i % (s.length / 4) ? 0.85 : 1);
      out.push({ t: at + (i * 4) / s.length, pad: lane === 'h' && s[i] === 'o' ? 'hho' : pad, v, hand: bar.st && lane !== 'k' && lane !== 'p' ? bar.st[i] : undefined });
    }
  }
  return out;
}

export function patternChart(bars, { bpm, reps = 1 }) {
  const notes = [];
  for (let r = 0; r < reps; r++) bars.forEach((b, i) => notes.push(...barNotes(b, (r * bars.length + i) * 4)));
  return { bpm, notes: sortNotes(notes), beats: reps * bars.length * 4, band: [] };
}
export const sortNotes = (n) => n.sort((a, b) => a.t - b.t);

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12;
}
export function chord(name) {
  const m = /^([A-G])([#b]?)(m?)(7?)$/.exec(name);
  const root = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
  return { root, tones: [0, m[3] ? 3 : 4, 7, ...(m[4] ? [10] : [])] };
}
// "E4:1 -:.5 F#4:1.5" → notes starting at beat `at`
export function melody(str, at, v = 0.8) {
  const out = [];
  for (const tok of str.trim().split(/\s+/)) {
    const [n, d] = tok.split(':');
    if (n !== '-') out.push({ t: at, d: +d * 0.92, ins: 'lead', n: midi(n), v });
    at += +d;
  }
  return out;
}
