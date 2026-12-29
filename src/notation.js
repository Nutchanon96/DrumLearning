import { PADS } from './pads.js';

const INK = '#17211f', LINE = '#a9b3b0', FADE = '#b9c1bf';

// Scrolling five-line drum staff: hands stem up, feet stem down (PAS conventions).
export class Notation {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.showKeys = true; this.names = {}; }

  load(chart) {
    this.chart = chart;
    this.groups = { up: this.beats(chart, false), down: this.beats(chart, true) };
    let min = 1;
    let prev = -9;
    for (const n of chart.notes) { if (n.t - prev > 0.01) min = Math.min(min, n.t - prev); prev = n.t; }
    this.ppb = min < 0.3 ? 148 : min < 0.4 ? 118 : 96;
  }
  // chords grouped per beat, for beaming
  beats(chart, foot) {
    const m = new Map();
    for (const n of chart.notes) {
      if (!!PADS[n.pad].foot !== foot) continue;
      const beat = Math.floor(n.t + 0.001);
      if (!m.has(beat)) m.set(beat, []);
      const cs = m.get(beat);
      const last = cs.at(-1);
      if (last && Math.abs(last.t - n.t) < 0.01) last.idx.push(n); else cs.push({ t: n.t, idx: [n] });
    }
    return m;
  }

  resize() {
    const r = this.c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height;
    this.c.width = r.width * d; this.c.height = r.height * d;
    this.g.setTransform(d, 0, 0, d, 0, 0);
  }

  draw(beat, notes, running) {
    const { g, w, h } = this;
    if (!w || !this.chart) return;
    // live note states share the chart's order
    if (this.notes !== notes) { this.notes = notes; this.live = { up: this.beats({ notes }, false), down: this.beats({ notes }, true) }; }
    g.clearRect(0, 0, w, h);
    const s = 5, top = 55; // half a staff space; y of the top line
    const px = Math.min(150, w * 0.24), ppb = w < 560 ? this.ppb * 0.8 : this.ppb;
    const X = (t) => px + (t - beat) * ppb, Y = (p) => top + p * s;
    const b0 = Math.floor(beat - px / ppb) - 1, b1 = Math.ceil(beat + (w - px) / ppb) + 1;
    this.X = X;
    g.lineWidth = 1; g.strokeStyle = LINE;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, Y(i * 2) + 0.5); g.lineTo(Math.min(w, X(this.chart.beats)), Y(i * 2) + 0.5); g.stroke(); }
    g.font = '600 11px "Anuphan Variable", sans-serif'; g.textAlign = 'left';
    for (let b = Math.max(0, Math.ceil(b0 / 4) * 4); b <= Math.min(b1, this.chart.beats); b += 4) {
      const x = X(b) - 17;
      g.fillStyle = INK; g.fillRect(x, Y(0), b === this.chart.beats ? 3 : 1, 8 * s + 1);
      if (b < this.chart.beats) { g.fillStyle = '#6d7875'; g.fillText(b / 4 + 1, x + 4, 12); }
    }
    // playhead
    g.fillStyle = 'rgba(163,24,47,.10)'; g.fillRect(px - 13, 16, 26, h - 18);
    g.fillStyle = '#a3182f'; g.fillRect(px - 0.75, 16, 1.5, h - 18);

    for (let b = Math.max(0, b0); b < Math.min(b1, this.chart.beats); b++) {
      const up = this.live.up.get(b), dn = this.live.down.get(b);
      if (up) this.beam(up, X, Y, -7, -1); else this.rest(X(b), Y(4));
      if (dn) this.beam(dn, X, Y, 13, 1);
    }
    // key caps under the staff
    const ky = h - 13;
    const cols = new Map();
    for (const n of notes) {
      if (n.t < b0) continue; if (n.t > b1) break;
      const k = n.t.toFixed(2);
      if (!cols.has(k)) cols.set(k, []);
      cols.get(k).push(n);
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const list of cols.values()) {
      const x = X(list[0].t);
      const hand = list.find((n) => n.hand && n.hand !== '.')?.hand;
      if (hand) { g.font = '700 12px "Anuphan Variable", sans-serif'; g.fillStyle = INK; g.fillText(hand, x, Y(16.5)); }
      if (!this.showKeys) continue;
      list.forEach((n, i) => {
        const cw = 15, cx = x + (i - (list.length - 1) / 2) * (cw + 1);
        g.globalAlpha = n.state && running ? 0.25 : 1;
        g.fillStyle = PADS[n.pad].color;
        g.beginPath(); g.roundRect(cx - cw / 2, ky - 8, cw, 16, 3); g.fill();
        g.fillStyle = '#fff'; g.font = '700 11px "Anuphan Variable", sans-serif';
        const nm = this.names[n.pad] || '';
        if (nm === '␣') { g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(cx - 4.5, ky - 1); g.lineTo(cx - 4.5, ky + 3); g.lineTo(cx + 4.5, ky + 3); g.lineTo(cx + 4.5, ky - 1); g.stroke(); }
        else g.fillText(nm, cx, ky + 0.5);
        g.globalAlpha = 1;
      });
    }
    g.textBaseline = 'alphabetic';
    // clef sits on a fade so notes slide under it
    const f = g.createLinearGradient(0, 0, 46, 0);
    f.addColorStop(0, '#f5f7f6'); f.addColorStop(0.72, '#f5f7f6'); f.addColorStop(1, 'rgba(245,247,246,0)');
    g.fillStyle = f; g.fillRect(0, 0, 46, h);
    g.fillStyle = LINE; for (let i = 0; i < 5; i++) g.fillRect(0, Y(i * 2), 34, 1);
    g.fillStyle = INK; g.fillRect(13, Y(2), 4, 4 * s); g.fillRect(20, Y(2), 4, 4 * s);
  }

  rest(x, y) {
    const { g } = this;
    g.strokeStyle = '#8b9693'; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - 2, y - 11); g.lineTo(x + 3, y - 5); g.quadraticCurveTo(x - 3, y - 1, x + 3, y + 5); g.quadraticCurveTo(x - 5, y + 2, x, y + 10); g.stroke();
    g.lineCap = 'butt';
  }
  rest8(x, y) {
    const { g } = this;
    g.strokeStyle = g.fillStyle = '#8b9693'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(x - 2, y - 4, 2.2, 0, 7); g.fill();
    g.beginPath(); g.moveTo(x - 2, y - 3); g.quadraticCurveTo(x + 3, y - 2, x + 4, y - 6); g.lineTo(x, y + 7); g.stroke();
  }

  beam(cs, X, Y, at, dir) {
    const { g } = this;
    const sx = dir < 0 ? 5.5 : -5.5, by = Y(at);
    const trip = cs.some((c) => { const f = (c.t % 1) * 3; return Math.abs(f - Math.round(f)) < 0.02 && Math.round(f) % 3; });
    g.fillStyle = g.strokeStyle = INK;
    for (const c of cs) {
      const ys = c.idx.map((n) => PADS[n.pad].y);
      const far = dir < 0 ? Math.max(...ys) : Math.min(...ys);
      g.lineWidth = 1.3; g.beginPath(); g.moveTo(X(c.t) + sx, Y(far)); g.lineTo(X(c.t) + sx, by); g.stroke();
    }
    const bar = (a, b, lvl) => g.fillRect(Math.min(a, b) + sx - 0.6, by - (dir < 0 ? lvl * 6 : 4 - 0 + lvl * 6) + (dir < 0 ? lvl * 12 : 0), Math.abs(b - a) + 1.2, 4);
    if (cs.length > 1) {
      bar(X(cs[0].t), X(cs.at(-1).t), 0);
      if (!trip) cs.forEach((c, i) => {
        const nx = cs[i + 1], pv = cs[i - 1];
        const gn = nx ? nx.t - c.t : 9, gp = pv ? c.t - pv.t : 9;
        if (gn < 0.3) bar(X(c.t), X(nx.t), 1);
        else if (gp >= 0.3 && (c.t * 4) % 2 > 0.5) bar(X(c.t) - 8, X(c.t), 1);
        else if (gp >= 0.3 && gn > 0.6 && gn < 1) { /* dotted eighth */ g.beginPath(); g.arc(X(c.t) + 10, Y(PADS[c.idx[0].pad].y) - 2, 1.5, 0, 7); g.fill(); }
      });
    } else {
      const fr = cs[0].t % 1;
      if (fr > 0.1) {
        const x = X(cs[0].t) + sx;
        for (let l = 0; l < (fr > 0.6 && !trip || fr < 0.3 ? 2 : 1); l++) { g.lineWidth = 2; g.beginPath(); g.moveTo(x, by - dir * l * 6); g.quadraticCurveTo(x + 2, by - dir * (7 + l * 6), x + 8, by - dir * (12 + l * 6)); g.stroke(); }
        if (dir < 0) this.rest8(X(Math.floor(cs[0].t)), Y(4));
      }
    }
    if (trip && dir < 0) { g.fillStyle = INK; g.font = 'italic 700 11px serif'; g.textAlign = 'center'; g.fillText('3', X(Math.floor(cs[0].t) + 1 / 3) + sx, by - 5); g.textAlign = 'left'; }
    for (const c of cs) for (const n of c.idx) this.headAt(n, X(c.t), Y, by);
  }

  headAt(n, x, Y, by) {
    const { g } = this, P = PADS[n.pad], y = Y(P.y) + 0.5;
    const miss = n.state === -1;
    const col = miss ? FADE : P.color;
    g.strokeStyle = g.fillStyle = col;
    if (P.y <= -2) { g.save(); g.fillStyle = LINE; g.fillRect(x - 9, Y(-2), 18, 1.2); g.restore(); }
    g.lineWidth = 2.3;
    if (P.head === 'x') { g.beginPath(); g.moveTo(x - 5, y - 4.5); g.lineTo(x + 5, y + 4.5); g.moveTo(x + 5, y - 4.5); g.lineTo(x - 5, y + 4.5); g.stroke(); }
    else if (P.head === 'd') { g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.fill(); }
    else { g.beginPath(); g.ellipse(x, y, 6.3, 4.7, -0.35, 0, 7); miss ? g.stroke() : g.fill(); }
    if (P.open) { g.lineWidth = 1.7; g.beginPath(); g.arc(x, by - 9, 3.6, 0, 7); g.stroke(); }
    if (n.v < 0.4) { g.fillStyle = INK; g.font = '500 15px serif'; g.textAlign = 'center'; g.fillText('(', x - 9, y + 5); g.fillText(')', x + 9, y + 5); g.textAlign = 'left'; }
    if (n.v >= 1 && P.head !== 'x') { g.strokeStyle = INK; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x - 4, by - 10); g.lineTo(x + 5, by - 7); g.lineTo(x - 4, by - 4); g.stroke(); }
    if (n.state === 1 || n.state === 2) { g.strokeStyle = n.state === 1 ? '#1c8a4c' : '#c08a12'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9.5, 0, 7); g.stroke(); }
  }
}
