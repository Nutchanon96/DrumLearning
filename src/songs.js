import { barNotes, chord, melody, sortNotes } from './chart.js';

// Accompaniment styles: (chord, next chord, beat offset, bar index) → events
const bassN = (r) => 36 + (r > 7 ? r - 12 : r); // around C2
const voiced = (c) => c.tones.map((x) => { let n = 60 + ((c.root + x) % 12); if (n > 67) n -= 12; return n; });
const STYLES = {
  ballad(c, nx, at) {
    const o = [{ t: at, d: 1.9, ins: 'bass', n: bassN(c.root), v: 0.8 }, { t: at + 2, d: 1.8, ins: 'bass', n: bassN(c.root), v: 0.7 }];
    const v = voiced(c);
    for (let i = 0; i < 8; i++) o.push({ t: at + i / 2, d: 1, ins: 'keys', n: v[[0, 1, 2, 1][i % 4]] + (i % 4 === 2 ? 0 : 0), v: i % 4 ? 0.6 : 0.85 });
    return o;
  },
  rock(c, nx, at) {
    const o = [], b = bassN(c.root);
    for (let i = 0; i < 8; i++) o.push({ t: at + i / 2, d: 0.42, ins: 'bass', n: b, v: i % 2 ? 0.7 : 0.9 });
    for (const [t, d] of [[0, 1.4], [1.5, 0.45], [2, 1.9]]) for (const n of [48 + c.root, 55 + c.root]) o.push({ t: at + t, d, ins: 'gtr', n, v: 0.8 });
    return o;
  },
  swing(c, nx, at) {
    const o = [], b = bassN(c.root), nb = bassN(nx.root);
    [b, b + c.tones[1], b + 7, nb === b ? b + 9 : nb + (nb > b ? -1 : 1)].forEach((n, i) => o.push({ t: at + i, d: 0.85, ins: 'bass', n, v: 0.9 }));
    for (const [t, d] of [[1, 0.25], [1 + 2 / 3, 0.3], [3, 0.25]]) for (const n of voiced(c)) o.push({ t: at + t, d, ins: 'keys', n, v: 0.8 });
    return o;
  },
  disco(c, nx, at) {
    const o = [], b = bassN(c.root);
    for (let i = 0; i < 8; i++) o.push({ t: at + i / 2, d: 0.38, ins: 'bass', n: i % 2 ? b + 12 : b, v: 0.85 });
    for (const t of [0, 0.75, 1.5, 2.5, 3.25]) for (const n of voiced(c)) o.push({ t: at + t, d: 0.22, ins: 'keys', n: n + 12, v: 0.8 });
    return o;
  },
  drive(c, nx, at) {
    const o = [], b = bassN(c.root);
    for (let i = 0; i < 8; i++) {
      o.push({ t: at + i / 2, d: 0.4, ins: 'bass', n: b, v: 0.9 });
      for (const n of [48 + c.root, 55 + c.root]) o.push({ t: at + i / 2, d: i % 4 === 3 ? 0.45 : 0.28, ins: 'gtr', n, v: i % 2 ? 0.6 : 0.85 });
    }
    return o;
  },
  funk(c, nx, at) {
    const o = [], b = bassN(c.root);
    for (const [t, d, n] of [[0, 0.4, b], [0.75, 0.2, b + 12], [1.5, 0.4, b + 10], [2.5, 0.2, b], [2.75, 0.2, b + 3], [3.25, 0.2, b + 5], [3.5, 0.4, b + 7]]) o.push({ t: at + t, d, ins: 'bass', n, v: 0.95 });
    for (const t of [1, 1.75, 3]) for (const n of voiced(c)) o.push({ t: at + t, d: 0.14, ins: 'keys', n: n + 12, v: 0.85 });
    return o;
  },
};

// bars: [pattern key, chord, melody?]
function build({ bars, pats, style, ...meta }) {
  const notes = [], band = [];
  bars.forEach(([p, ch, mel], i) => {
    const at = i * 4;
    notes.push(...barNotes(pats[p], at));
    if (ch) {
      const c = chord(ch), nx = chord((bars[i + 1] || bars[i])[1] || ch);
      if (p === 'end') {
        band.push({ t: at, d: 3.5, ins: 'bass', n: bassN(c.root), v: 0.9 });
        voiced(c).forEach((n) => band.push({ t: at, d: 3.5, ins: 'keys', n, v: 1 }));
      } else band.push(...STYLES[style](c, nx, at, i));
    }
    if (mel) band.push(...melody(mel, at));
  });
  return { ...meta, notes: sortNotes(notes), band: sortNotes(band), beats: bars.length * 4 };
}

const zip = (pats, chords, mels = []) => pats.map((p, i) => [p, chords[i % chords.length], mels[i]]);
const END = { c: 'X...............', k: 'X...............' };
const END12 = { c: 'X...........', k: 'X...........' };

// 1 — original ballad
const S1M = ['E4:2 G4:2', 'D4:3 -:1', 'C4:1 D4:1 E4:2', 'A3:3 -:1', 'E4:2 G4:2', 'B4:2 G4:2', 'A4:1 G4:1 E4:2', 'C4:3 -:1'];
const s1 = build({
  id: 'first', title: 'ก้าวแรก', by: 'แต่งขึ้นใหม่ · บัลลาด', bpm: 72, level: 1, style: 'ballad',
  about: 'ช้า โล่ง มีแค่ไฮแฮต กระเดื่อง และสแนร์ เหมาะเป็นเพลงแรก',
  pats: {
    i: { h: 'x...x...x...x...' },
    a: { h: 'x...x...x...x...', k: 'x.......x.......' },
    b: { h: 'x...x...x...x...', k: 'x.......x.......', s: '....x.......x...' },
    B: { c: 'X...............', h: '....x...x...x...', k: 'x.......x.......', s: '....x.......x...' },
    e: { h: 'x.x.x.x.x.x.x.x.', k: 'x.......x.......', s: '....x.......x...' },
    E: { c: 'X...............', h: '..x.x.x.x.x.x.x.', k: 'x.......x.......', s: '....x.......x...' },
    f: { h: 'x...x...........', k: 'x...............', s: '....x...x...x...' },
    end: END,
  },
  bars: [
    ...zip(['i', 'i'], ['C', 'G']),
    ...zip(['a', 'a', 'a', 'a', 'b', 'b', 'b', 'f'], ['C', 'G', 'Am', 'F'], S1M),
    ...zip(['B', 'b', 'b', 'b', 'E', 'e', 'e', 'f'], ['C', 'G', 'Am', 'F'], S1M),
    ['end', 'C', 'C4:4'],
  ],
});

// 2 — Beethoven (public domain)
const ODE_A = ['E4:1 E4:1 F4:1 G4:1', 'G4:1 F4:1 E4:1 D4:1', 'C4:1 C4:1 D4:1 E4:1'];
const ODE = [...ODE_A, 'E4:1.5 D4:.5 D4:2', ...ODE_A, 'D4:1.5 C4:.5 C4:2',
  'D4:1 D4:1 E4:1 C4:1', 'D4:1 E4:.5 F4:.5 E4:1 C4:1', 'D4:1 E4:.5 F4:.5 E4:1 D4:1', 'C4:1 D4:1 G3:2', ...ODE_A, 'D4:1.5 C4:.5 C4:2'];
const ODE_C = ['C', 'G', 'C', 'G', 'C', 'G', 'C', 'C', 'G', 'C', 'G', 'G', 'C', 'G', 'C', 'C'];
const s2 = build({
  id: 'ode', title: 'Ode to Joy ฉบับร็อก', by: 'เบโธเฟน · เรียบเรียงใหม่', bpm: 104, level: 2, style: 'rock',
  about: 'ร็อก 8 บีตมาตรฐาน มีฟิลล์ทอมสั้น ๆ ปิดท้ายท่อน',
  pats: {
    i: { h: 'x.x.x.x.x.x.x.x.' },
    r: { h: 'x.x.x.x.x.x.x.x.', k: 'x.......x.......', s: '....x.......x...' },
    q: { h: 'x.x.x.x.x.x.x.x.', k: 'x.......x.x.....', s: '....x.......x...' },
    C: { c: 'X...............', h: '..x.x.x.x.x.x.x.', k: 'x.......x.x.....', s: '....x.......x...' },
    R: { c: 'X...............', r: '..x.x.x.x.x.x.x.', k: 'x.......x.x.....', s: '....x.......x...' },
    d: { r: 'x.x.x.x.x.x.x.x.', k: 'x.......x.x.....', s: '....x.......x...' },
    f: { h: 'x.x.x.x.........', k: 'x...............', s: '....x...x.x.....', b: '............x...', f: '..............x.' },
    F: { s: 'x.x.............', a: '....x.x.........', b: '........x.x.....', f: '............x.x.', k: 'x.......x.......' },
    end: END,
  },
  bars: [
    ...zip(['i', 'f'], ['C', 'G']),
    ...zip(['C', 'r', 'r', 'r', 'r', 'r', 'r', 'f', 'C', 'q', 'q', 'f', 'C', 'q', 'q', 'F'], ODE_C, ODE),
    ...zip(['R', 'd', 'd', 'd', 'd', 'd', 'd', 'f', 'R', 'd', 'd', 'F', 'C', 'q', 'q', 'F'], ODE_C, ODE),
    ['end', 'C', 'C4:4'],
  ],
});

// 3 — traditional
const SAINTS = ['-:1 F4:1 A4:1 Bb4:1', 'C5:4', '-:1 F4:1 A4:1 Bb4:1', 'C5:4', '-:1 F4:1 A4:1 Bb4:1', 'C5:2 A4:2', 'F4:2 A4:2', 'G4:4',
  '-:1 A4:1 A4:1 G4:1', 'F4:3 F4:1', 'A4:2 C5:2', 'C5:1 Bb4:3', '-:2 A4:1 Bb4:1', 'C5:2 A4:2', 'F4:2 G4:2', 'F4:4'];
const SAINTS_C = ['F', 'F', 'F', 'F', 'F', 'F', 'F', 'C', 'C', 'F', 'F7', 'Bb', 'Bb', 'F', 'C', 'F'];
const s3 = build({
  id: 'saints', title: 'When the Saints Go Marching In', by: 'เพลงพื้นบ้านอเมริกัน · ชัฟเฟิล', bpm: 126, level: 3, style: 'swing',
  about: 'จังหวะชัฟเฟิลแบบสามพยางค์ ได้ใช้ฉาบไรด์เต็มที่',
  pats: {
    i: { h: 'x..x..x..x..' },
    a: { h: 'x..x..x..x..', k: 'x.....x.....', s: '...x.....x..' },
    A: { c: 'X...........', h: '...x..x..x..', k: 'x.....x.....', s: '...x.....x..' },
    r: { r: 'x..x.xx..x.x', k: 'x.....x.....', s: '...x.....x..' },
    R: { c: 'X...........', r: '...x.xx..x.x', k: 'x.....x.....', s: '...x.....x..' },
    f: { h: 'x..x........', k: 'x...........', s: '...x..x..x..' },
    F: { r: 'x..x........', k: 'x...........', s: '...x..x.x...', b: '.........x..', f: '...........x' },
    end: END12,
  },
  bars: [
    ...zip(['i', 'i'], ['F', 'C']),
    ...zip(['a', 'A', 'a', 'a', 'a', 'a', 'a', 'f', 'A', 'a', 'a', 'a', 'a', 'a', 'a', 'f'], SAINTS_C, SAINTS),
    ...zip(['R', 'r', 'r', 'r', 'r', 'r', 'r', 'F', 'R', 'r', 'r', 'r', 'R', 'r', 'r', 'F'], SAINTS_C, SAINTS),
    ['end', 'F', 'F4:4'],
  ],
});

// 4 — original disco
const S4M = ['A4:1.5 C5:.5 E5:1 C5:1', 'D5:.5 C5:.5 A4:3', 'G4:1.5 C5:.5 E5:1 G5:1', 'E5:.5 D5:.5 B4:3', 'A4:1.5 C5:.5 E5:1 C5:1', 'F5:.5 E5:.5 C5:3', 'E5:1 D5:1 C5:1 G4:1', 'B4:2 D5:2'];
const s4 = build({
  id: 'disco', title: 'ไฟหมุน', by: 'แต่งขึ้นใหม่ · ดิสโก้', bpm: 116, level: 3, style: 'disco',
  about: 'กระเดื่องทุกจังหวะ สลับไฮแฮตปิด–เปิดตรงจังหวะยก',
  pats: {
    k: { k: 'x...x...x...x...' },
    h: { h: 'x...x...x...x...', k: 'x...x...x...x...', s: '....x.......x...' },
    o: { h: 'x.o.x.o.x.o.x.o.', k: 'x...x...x...x...', s: '....x.......x...' },
    O: { c: 'X...............', h: '..o.x.o.x.o.x.o.', k: 'x...x...x...x...', s: '....x.......x...' },
    f: { h: 'x.o.x.o.........', k: 'x...x...x...x...', s: '....x...x.x.xxxx' },
    t: { h: 'x.o.x.o.........', k: 'x...x...x...x...', s: '....x...xx......', a: '..........xx....', f: '............x.x.' },
    end: END,
  },
  bars: [
    ...zip(['k', 'k', 'h', 'f'], ['Am', 'F', 'C', 'G']),
    ...zip(['O', 'o', 'o', 'o', 'o', 'o', 'o', 'f'], ['Am', 'F', 'C', 'G'], S4M),
    ...zip(['O', 'o', 'o', 't', 'O', 'o', 'o', 'f'], ['F', 'G', 'Am', 'Am', 'F', 'G', 'Am', 'Am']),
    ...zip(['O', 'o', 'o', 't', 'O', 'o', 'o', 'f'], ['Am', 'F', 'C', 'G'], S4M),
    ['end', 'Am', 'A4:4'],
  ],
});

// 5 — Russian folk song
const KA = ['E5:1 B4:.5 C5:.5 D5:1 C5:.5 B4:.5', 'A4:1 A4:.5 C5:.5 E5:1 D5:.5 C5:.5', 'B4:1.5 C5:.5 D5:1 E5:1', 'C5:1 A4:1 A4:2', '-:.5 D5:1 F5:.5 A5:1 G5:.5 F5:.5', 'E5:1.5 C5:.5 E5:1 D5:.5 C5:.5', 'B4:1 B4:.5 C5:.5 D5:1 E5:1', 'C5:1 A4:1 A4:2'];
const KB = ['E5:2 C5:2', 'D5:2 B4:2', 'C5:2 A4:2', 'G#4:2 B4:2', 'E5:2 C5:2', 'D5:2 B4:2', 'C5:1 E5:1 A5:2', 'G#5:4'];
const KAC = ['E', 'Am', 'E', 'Am', 'Dm', 'C', 'E', 'Am'], KBC = ['Am', 'E'];
const s5 = build({
  id: 'koro', title: 'Korobeiniki', by: 'เพลงพื้นบ้านรัสเซีย · พังก์ร็อก', bpm: 144, level: 4, style: 'drive',
  about: 'เร็วและแรง กระเดื่องเดินตลอด มีฟิลล์วนทั้งชุด',
  pats: {
    i: { f: 'x.x.x.x.x.x.x.x.', k: 'x...x...x...x...' },
    p: { h: 'x.x.x.x.x.x.x.x.', k: 'x.....x.x.......', s: '....x.......x...' },
    P: { c: 'X...............', h: '..x.x.x.x.x.x.x.', k: 'x.....x.x.......', s: '....x.......x...' },
    r: { r: 'x...x...x...x...', k: 'x.x...x.x.x...x.', s: '....x.......x...' },
    R: { d: 'X...............', r: '....x...x...x...', k: 'x.x...x.x.x...x.', s: '....x.......x...' },
    F: { s: 'x.x.............', a: '....x.x.........', b: '........x.x.....', f: '............x.x.', k: 'x...x...x...x...' },
    G: { s: 'xxxx............', a: '....x.x.........', b: '........x.x.....', f: '............x.x.', k: 'x...x...x...x...' },
    end: END,
  },
  bars: [
    ...zip(['i', 'F'], ['Am', 'E']),
    ...zip(['P', 'p', 'p', 'p', 'p', 'p', 'p', 'F'], KAC, KA),
    ...zip(['P', 'p', 'p', 'p', 'P', 'p', 'p', 'G'], KAC, KA),
    ...zip(['R', 'r', 'r', 'r', 'R', 'r', 'r', 'F'], KBC, KB),
    ...zip(['P', 'p', 'p', 'p', 'P', 'p', 'p', 'G'], KAC, KA),
    ['end', 'Am', 'A4:4'],
  ],
});

// 6 — original funk
const s6 = build({
  id: 'funk', title: 'ซอยหลังตลาด', by: 'แต่งขึ้นใหม่ · ฟังก์', bpm: 92, level: 5, style: 'funk',
  about: 'ไฮแฮตเขบ็ตสองชั้น กระเดื่องขัดจังหวะ และสแนร์โกสต์โน้ต',
  pats: {
    i: { h: 'xxxxxxxxxxxxxxxx' },
    a: { h: 'xxxxxxxxxxxxxxxx', k: 'x.....x...x.....', s: '....x.......x...' },
    b: { h: 'xxxxxxxxxxxxxxxx', k: 'x..x..x...x..x..', s: '....X..g.g..X...' },
    o: { h: 'xxxxxxxxxxxxxxo.', k: 'x..x..x...x.....', s: '....X..g.g..X...' },
    C: { c: 'X...............', h: '.xxxxxxxxxxxxxxx', k: 'x..x..x...x.....', s: '....X..g.g..X...' },
    r: { l: 'x...x...x...x...', h: '..x...x...x...x.', k: 'x.....xx..x.....', s: '....X..g.g..X...' },
    f: { h: 'xxxxxxxx........', k: 'x.....x.........', s: '....X...xx.x....', a: '............x...', f: '..............x.' },
    end: END,
  },
  bars: [
    ...zip(['i', 'a'], ['Em7', 'Em7']),
    ...zip(['C', 'a', 'a', 'o', 'a', 'a', 'a', 'f'], ['Em7', 'Em7', 'A7', 'A7']),
    ...zip(['C', 'b', 'b', 'o', 'b', 'b', 'b', 'f'], ['Em7', 'Em7', 'A7', 'A7'], ['B4:1.5 D5:.5 E5:2', '-:1 G5:.5 E5:.5 D5:1 B4:1', 'C#5:1.5 E5:.5 G5:2', '-:1 E5:.5 D5:.5 C#5:2', 'B4:1.5 D5:.5 E5:2', '-:1 G5:.5 E5:.5 D5:1 B4:1', 'A4:1 C#5:1 E5:2', '-:4']),
    ...zip(['r', 'r', 'r', 'r', 'C', 'b', 'o', 'f'], ['C', 'D', 'Em7', 'Em7']),
    ['end', 'Em7', 'E5:4'],
  ],
});

export const SONGS = [s1, s2, s3, s4, s5, s6];
export const LEVELS = ['', 'เริ่มต้น', 'ง่าย', 'ปานกลาง', 'ท้าทาย', 'ยาก'];
