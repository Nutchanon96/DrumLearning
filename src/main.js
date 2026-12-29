import '@fontsource-variable/anuphan';
import './style.css';
import { AudioEngine } from './audio.js';
import { Kit3D, FINISHES } from './kit3d.js';
import { Transport } from './engine.js';
import { Notation } from './notation.js';
import { SONGS, LEVELS } from './songs.js';
import { LESSONS } from './lessons.js';
import { patternChart } from './chart.js';
import { PADS, DEFAULT_KEYS, MIDI, family, keyName } from './pads.js';

// ---------- persistence
const KEY = 'drumlearning.v1';
const touch = matchMedia('(pointer: coarse)').matches;
const save = {
  vol: { drums: 0.9, backing: 0.6, click: 0.6 }, offset: 0, labels: !touch, guides: true, finish: 'cherry', view: 'drummer',
  keys: DEFAULT_KEYS, done: {}, best: {},
};
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage unavailable */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage unavailable */ } };

// ---------- shell
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
$('#app').innerHTML = `
<header>
  <button class="brand" data-go="home">DrumLearning</button>
  <nav aria-label="โหมด">
    <button data-go="learn">สอน</button><button data-go="song">ตีตามเพลง</button><button data-go="free">อิสระ</button>
  </nav>
  <button class="quiet" id="openSettings">ตั้งค่า</button>
</header>
<main>
  <canvas id="score" aria-hidden="true"></canvas>
  <aside id="panel"></aside>
  <section id="stage">
    <canvas id="kit" aria-label="กลองชุด คลิกหรือแตะที่แต่ละใบเพื่อตี"></canvas>
    <div id="labels" aria-hidden="true"></div>
    <div id="pops" aria-hidden="true"></div>
    <div id="hud" hidden><div><b id="combo">0</b><span>ต่อเนื่อง</span></div><div><b id="acc">–</b><span>แม่นยำ</span></div></div>
    <div id="count" aria-hidden="true"></div>
    <div id="bar"></div>
  </section>
  <section id="home">
    <h1>นั่งลงหลังกลองชุด<br>แล้วเริ่มตีได้เลย</h1>
    <div class="choices">
      <button data-go="learn"><b>สอน</b><span>เริ่มจากศูนย์ ตั้งแต่ชื่อกลองและการจับไม้ จนเล่นจังหวะแรกได้</span></button>
      <button data-go="song"><b>ตีตามเพลง</b><span>6 เพลง มีโน้ตและไกด์บอกล่วงหน้าว่าต้องตีใบไหน</span></button>
      <button data-go="free"><b>อิสระ</b><span>ตีได้ตามใจ อัดเสียงตัวเอง หรือแจมกับดนตรีประกอบ</span></button>
    </div>
  </section>
</main>
<dialog id="settings"></dialog>
<dialog id="result"></dialog>
<div id="live" class="sr" aria-live="polite"></div>`;

const audio = new AudioEngine();
Object.assign(audio.vol, save.vol);
const tp = new Transport(audio);
const score = new Notation($('#score'));
let kit;
try { kit = new Kit3D($('#kit')); } catch (e) {
  console.error(e);
  $('#home').innerHTML = '<h1>เปิดภาพ 3 มิติไม่ได้</h1><p>เบราว์เซอร์นี้ปิด WebGL อยู่ ลองเปิด Hardware acceleration ในการตั้งค่าเบราว์เซอร์ หรือใช้ Chrome, Edge หรือ Firefox รุ่นล่าสุด</p>';
  throw e;
}
kit.setFinish(save.finish);
tp.offset = save.offset / 1000;

let mode = 'home', lesson = null, stepI = 0, song = null, found = 0, passed = false, rate = 1, waitMode = false;
const free = { bpm: 90, metro: false, next: 0, n: 0, hatOpen: false, rec: null, take: [], play: null, jam: '' };

// ---------- layout
const stage = $('#stage');
new ResizeObserver(() => { kit.resize(stage.clientWidth, stage.clientHeight); kit.render(0, performance.now() / 1000); // resizing clears the canvas, so redraw before the browser paints
  score.resize(); score.draw(tp.beat(), tp.notes, tp.running); placeLabels(); }).observe(stage);
const showScore = (on) => { document.body.classList.toggle('scored', on); score.resize(); };

const LABEL_SURF = ['crash1', 'hh', 'snare', 'tom1', 'kick', 'tom2', 'ride', 'tom3', 'crash2', 'pedal'];
function padKeys(pad) { return Object.keys(save.keys).filter((c) => save.keys[c] === pad).map(keyName); }
function buildLabels() {
  const named = document.body.classList.contains('names');
  $('#labels').innerHTML = LABEL_SURF.map((s) => {
    const pads = Object.keys(PADS).filter((p) => PADS[p].surf === s);
    const keys = pads.map((p) => { const k = padKeys(p); return k.length ? `<kbd style="--c:${PADS[p].color}">${k.join(' ').replace('␣', 'Space')}</kbd>` : ''; }).join('');
    const nm = { hh: 'ไฮแฮต', snare: 'สแนร์', ride: 'ไรด์', pedal: 'แป้นไฮแฮต' }[s] || PADS[pads[0]].th;
    return `<div data-s="${s}">${named ? `<i>${nm}</i>` : ''}${save.labels ? keys : ''}</div>`;
  }).join('');
  score.names = Object.fromEntries(Object.keys(PADS).map((p) => [p, padKeys(p)[0] || '']));
  score.showKeys = save.labels;
  placeLabels();
}
function placeLabels() {
  for (const el of $$('#labels > div')) { const p = kit.project(el.dataset.s); el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; }
}

// ---------- hitting
const lastHit = {};
function hit(pad, { vel = 0.82, local, pointer } = {}) {
  audio.unlock();
  if (free.hatOpen && mode === 'free' && pad === 'hhc') pad = 'hho';
  if (pointer) {
    if (mode === 'learn' && step()?.t === 'find') { const w = step().targets[found]; if (w && family(w) === family(pad) && pad !== 'bell' && w !== 'bell') pad = w; }
    else pad = tp.expected(pad);
  }
  audio.play(pad, vel);
  kit.strike(pad, vel, { local });
  lastHit[pad] = performance.now();
  $(`#labels [data-s="${PADS[pad].surf}"]`)?.animate([{ opacity: 1, filter: 'brightness(1.5)' }, { opacity: 1, filter: 'none' }], 180);
  if (free.rec !== null) recordHit(pad, vel);
  const r = tp.hit(pad);
  if (r) judged(r, pad);
  else if (mode === 'learn' && step()?.t === 'find') findHit(pad);
}

function pop(pad, text, cls) {
  const p = kit.project(PADS[pad].surf);
  const el = document.createElement('span');
  el.textContent = text; el.className = cls;
  el.style.left = p.x + 'px'; el.style.top = p.y - 26 + 'px';
  $('#pops').append(el);
  setTimeout(() => el.remove(), 620);
}
function judged(r, pad) {
  if (r.kind === 'perfect' || r.kind === 'ok') pop(pad, r.kind === 'ok' ? 'ถูกต้อง' : 'เป๊ะ', 'p');
  else if (r.kind === 'good') pop(pad, Math.abs(r.d) < 0.045 ? 'ดี' : r.d < 0 ? 'เร็วไป' : 'ช้าไป', 'g');
  else if (r.kind === 'miss') pop(r.note.pad, 'พลาด', 'm');
  else if (r.kind === 'wrong' && r.want?.length) pop(pad, `ต้องตี ${PADS[r.want[0].pad].th}`, 'm');
  updateHud();
}
function updateHud() {
  $('#combo').textContent = tp.st.combo;
  const n = tp.st.perfect + tp.st.good + tp.st.miss;
  $('#acc').textContent = n ? Math.round(tp.accuracy() * 100) + '%' : '–';
}
tp.onJudge = (r) => judged(r);
tp.onDemo = (n, lead) => { const o = { lead, hand: n.hand && n.hand !== '.' ? n.hand : undefined }; kit.strike(n.pad, n.v, o); };

$('#kit').addEventListener('pointerdown', (e) => {
  if (e.button === 1) return;
  e.preventDefault();
  document.activeElement?.blur();
  const h = kit.pick(e.clientX, e.clientY);
  if (!h) return;
  const pad = e.button === 2 && h.pad === 'hhc' ? 'hho' : h.pad;
  hit(pad, { local: ['hhp', 'kick'].includes(pad) ? undefined : h.local, pointer: true, vel: 0.78 + 0.14 * (1 - Math.min(1, h.r)) });
});
$('#kit').addEventListener('contextmenu', (e) => e.preventDefault());

const typing = (t) => t.matches?.('select, input:not([type=range]):not([type=checkbox]), textarea');
let remap = null;
addEventListener('keydown', (e) => {
  if (remap) { e.preventDefault(); if (e.code !== 'Escape') assignKey(e.code); else { remap = null; renderKeys(); } return; }
  if ($('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
  if (e.code === 'Escape') { if (tp.running && tp.mode !== 'jam') togglePause(); return; }
  const pad = save.keys[e.code];
  if (!pad) return;
  e.preventDefault();
  if (e.repeat) return;
  document.activeElement?.blur();
  hit(pad, { vel: e.shiftKey ? 0.34 : 0.8 + Math.random() * 0.08 });
});
addEventListener('keyup', (e) => { if (save.keys[e.code] && !$('dialog[open]') && !typing(e.target)) e.preventDefault(); });

async function connectMidi() {
  const out = $('#midiState');
  try {
    if (!navigator.requestMIDIAccess) throw 0;
    const acc = await navigator.requestMIDIAccess();
    const bind = () => {
      const ins = [...acc.inputs.values()];
      ins.forEach((i) => (i.onmidimessage = ({ data: [s, n, v] }) => { if ((s & 0xf0) === 0x90 && v && MIDI[n]) hit(MIDI[n], { vel: 0.25 + 0.75 * (v / 127) }); }));
      const el = $('#midiState');
      if (el) el.textContent = ins.length ? `เชื่อมต่อแล้ว: ${ins.map((i) => i.name).join(', ')}` : 'ยังไม่พบอุปกรณ์ เสียบกลองไฟฟ้าแล้วระบบจะเชื่อมต่อให้เอง';
    };
    acc.onstatechange = bind; bind();
  } catch { out.textContent = 'เบราว์เซอร์นี้ใช้ MIDI ไม่ได้ หรือยังไม่ได้อนุญาต ลองใช้ Chrome หรือ Edge'; }
}

// ---------- navigation
function go(m) {
  stopAll();
  mode = m;
  document.body.dataset.mode = m;
  $$('nav [data-go]').forEach((b) => (b.dataset.go === m ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  names(false);
  lesson = null; song = null;
  kit.setView(m === 'home' ? 'home' : save.view);
  showScore(false);
  $('#bar').innerHTML = '';
  if (m !== 'home') audio.unlock();
  if (m === 'learn') lessonList();
  if (m === 'song') songList();
  if (m === 'free') freeBar();
}
function stopAll() {
  tp.stop(); free.metro = false; free.play = null; free.rec = null; free.jam = ''; free.hatOpen = false;
  kit.setHatOpen(false);
  document.body.classList.remove('playing');
  $('#hud').hidden = true; $('#count').textContent = '';
}
function names(on) { document.body.classList.toggle('names', on); buildLabels(); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

// ---------- learn
const step = () => lesson?.steps[stepI];
function lessonList() {
  lesson = null; showScore(false); names(false); $('#bar').innerHTML = '';
  const next = LESSONS.find((l) => !save.done[l.id]);
  $('#panel').innerHTML = `<h2>บทเรียน</h2><ol class="list">${LESSONS.map((l, i) => `
    <li><button data-lesson="${i}" class="${l === next ? 'next' : ''}"><span class="num">${save.done[l.id] ? '✓' : i + 1}</span><span><b>${l.title}</b><small>${save.done[l.id] ? 'เรียนจบแล้ว' : l === next ? 'เรียนต่อที่บทนี้' : l.sub}</small></span></button></li>`).join('')}</ol>`;
  $$('[data-lesson]').forEach((b) => (b.onclick = () => { lesson = LESSONS[+b.dataset.lesson]; openStep(0); }));
}
function openStep(i) {
  stopAll();
  stepI = i; found = 0; rate = 1;
  const s = step();
  passed = s.t === 'info';
  names(!!s.names || s.t === 'find');
  if (s.pat) { const c = patternChart(s.pat, { bpm: s.bpm || 70, reps: s.reps || 1 }); tp.load(c); score.load(c); }
  showScore(!!s.pat);
  $('#panel').innerHTML = `
    <button class="back" id="toList">‹ บทเรียนทั้งหมด</button>
    <p class="crumb">${lesson.title} · ขั้นที่ ${i + 1} จาก ${lesson.steps.length}</p>
    <h2>${s.title}</h2><div class="body">${s.body}</div>
    <div id="task"></div>
    <div class="foot">${i ? '<button id="prev">ก่อนหน้า</button>' : ''}<button id="next" class="primary"></button></div>`;
  $('#panel').scrollTop = 0;
  $('#toList').onclick = () => { stopAll(); lessonList(); };
  if (i) $('#prev').onclick = () => openStep(i - 1);
  $('#next').onclick = nextStep;
  drawTask();
}
function nextStep() {
  if (stepI < lesson.steps.length - 1) return openStep(stepI + 1);
  if (passed) { save.done[lesson.id] = 1; store(); }
  const { toSongs } = step();
  stopAll();
  if (toSongs) return go('song');
  lessonList();
}
function drawTask(msg = '') {
  const s = step(), el = $('#task');
  if (!el) return;
  if (s.t === 'find') {
    const w = s.targets[found];
    el.innerHTML = w ? `<p class="ask">ตี <b style="color:${PADS[w].color}">${PADS[w].th}</b></p><p class="hint">${hintFor(w)}</p>` : '<p class="ok">ครบแล้ว ไปขั้นต่อไปได้เลย</p>';
  } else if (s.t === 'info') {
    el.innerHTML = s.pat ? '<button id="demo">ฟังตัวอย่าง</button>' : '';
  } else {
    el.innerHTML = `${msg}<div class="row"><button id="demo">ฟังตัวอย่าง</button><button id="try" class="primary">${s.t === 'wait' ? 'เริ่มตี' : 'เริ่มฝึก'}</button></div>
      ${s.t === 'play' ? tempoHtml(s.bpm) : ''}`;
    $('#try').onclick = () => run(s.t);
    bindTempo(s.bpm);
  }
  if ($('#demo')) $('#demo').onclick = () => run('demo');
  $('#next').classList.toggle('primary', passed);
  $('#next').textContent = !passed ? 'ข้าม' : stepI === lesson.steps.length - 1 ? 'จบบทเรียน' : 'ถัดไป';
  $('#try')?.classList.toggle('primary', !passed);
}
const hintFor = (p) => {
  const k = padKeys(p);
  return `คลิกที่วงสี${p === 'bell' ? 'ตรงกลางฉาบ' : ''}บนกลอง${k.length && !touch ? ` หรือกด ${k.map((x) => `<kbd style="--c:${PADS[p].color}">${x === '␣' ? 'Space' : x}</kbd>`).join(' ')}` : ''}`;
};
const tempoHtml = (bpm) => `<label class="tempo">ความเร็ว <output>${Math.round(bpm * rate)}</output> BPM<input type="range" id="tempo" min="0.5" max="1.4" step="0.05" value="${rate}"></label>`;
function bindTempo(bpm) { const t = $('#tempo'); if (t) t.oninput = () => { rate = +t.value; t.parentElement.querySelector('output').textContent = Math.round(bpm * rate); }; }
function findHit(pad) {
  const w = step().targets[found];
  if (!w) return;
  if (pad === w || (family(pad) === 'hh' && family(w) === 'hh') || (family(pad) === 'sn' && family(w) === 'sn')) {
    pop(pad, PADS[w].th, 'p'); found++;
    if (found >= step().targets.length) passed = true;
    drawTask();
  } else pop(pad, `นี่คือ${PADS[pad].th}`, 'm');
}

// ---------- running a chart (lessons and songs)
async function run(m) {
  audio.unlock();
  await audio.ready;
  if (audio.ctx.state !== 'running') await audio.ctx.resume();
  if (kit.view === 'front') kit.setView('drummer');
  const isSong = mode === 'song';
  if (!isSong && !lesson) return;
  tp.start({ mode: m, rate, countIn: m === 'wait' ? 0 : 4, click: !isSong && m !== 'wait', band: true });
  $('#hud').hidden = m === 'demo';
  updateHud();
  if (isSong) document.body.classList.add('playing');
  runBar();
}
function runBar() {
  const label = { demo: 'กำลังเล่นตัวอย่าง', wait: 'เพลงจะรอจนกว่าจะตีถูก', play: '' }[tp.mode] || '';
  $('#bar').innerHTML = `<span>${label}</span><button id="bPause">${tp.paused ? 'เล่นต่อ' : 'หยุดชั่วคราว'}</button><button id="bAgain">เริ่มใหม่</button><button id="bStop">เลิกเล่น</button>`;
  $('#bPause').onclick = togglePause;
  $('#bAgain').onclick = () => run(tp.mode);
  $('#bStop').onclick = endRun;
}
function togglePause() { tp.paused ? tp.resume() : tp.pause(); runBar(); }
function endRun() {
  tp.stop(); tp.pos = 0; tp.notes.forEach((n) => (n.state = 0));
  $('#bar').innerHTML = ''; $('#hud').hidden = true; $('#count').textContent = '';
  document.body.classList.remove('playing');
}
tp.onEnd = (m) => {
  const acc = tp.accuracy(), st = tp.st;
  const finishedSong = song;
  endRun();
  if (m === 'demo') return;
  if (mode === 'learn') {
    const need = 0.7;
    if (m === 'wait' || acc >= need) {
      passed = true;
      drawTask(`<p class="ok">${m === 'wait' ? `ครบทุกโน้ต${st.extra ? ` ตีผิด ${st.extra} ครั้ง` : ''}` : `ผ่านแล้ว แม่นยำ ${Math.round(acc * 100)}%`}</p>`);
    } else drawTask(`<p class="bad">แม่นยำ ${Math.round(acc * 100)}% เป้าหมายคือ 70%<br>${advice(st)}</p>`);
  } else if (mode === 'song') result(finishedSong, m, acc, st);
};
function avgDelta(st) { return st.deltas.length ? (st.deltas.reduce((a, b) => a + b, 0) / st.deltas.length) * 1000 : 0; }
function advice(st) {
  const d = avgDelta(st), all = st.perfect + st.good + st.miss;
  if (st.extra > all * 0.25) return 'มีการตีเกินโน้ตหลายครั้ง ลองฟังตัวอย่างอีกรอบ แล้วตีเฉพาะที่เห็นในโน้ต';
  if (st.deltas.length > 5 && Math.abs(d) > 30) return d < 0 ? 'โดยรวมตีเร็วกว่าจังหวะ ลองฟังเสียงเคาะให้มากขึ้น' : 'โดยรวมตีช้ากว่าจังหวะ ลองมองโน้ตล่วงหน้า ถ้าใช้หูฟังบลูทูธให้ปรับค่าหน่วงเวลาในตั้งค่า';
  const weak = Object.entries(st.per).filter(([, v]) => v.all > 1).sort((a, b) => a[1].hit / a[1].all - b[1].hit / b[1].all)[0];
  if (weak && weak[1].hit / weak[1].all < 0.75) return `${PADS[weak[0]].th}พลาดบ่อยที่สุด ลองลดความเร็วแล้วเน้นใบนี้`;
  return 'จังหวะนิ่งดี ลองเพิ่มความเร็วหรือไปต่อได้เลย';
}

// ---------- songs
function songList() {
  song = null; showScore(false); $('#bar').innerHTML = '';
  $('#panel').innerHTML = `<h2>เลือกเพลง</h2><ol class="list">${SONGS.map((s, i) => `
    <li><button data-song="${i}"><span class="num">${save.best[s.id] !== undefined ? save.best[s.id] + '%' : '♪'}</span><span><b>${s.title}</b><small>${LEVELS[s.level]} · ${s.bpm} BPM · ${fmt((s.beats * 60) / s.bpm)}</small></span></button></li>`).join('')}</ol>`;
  $$('[data-song]').forEach((b) => (b.onclick = () => openSong(SONGS[+b.dataset.song])));
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} นาที`;
function openSong(s) {
  stopAll(); song = s; rate = 1; waitMode = false;
  tp.load(s); score.load(s); showScore(true);
  const used = Object.keys(PADS).filter((p) => s.notes.some((n) => n.pad === p));
  $('#panel').innerHTML = `
    <button class="back" id="toList">‹ เพลงทั้งหมด</button>
    <h2>${s.title}</h2><p class="crumb">${s.by}<br>${LEVELS[s.level]} · ${s.bpm} BPM · ${fmt((s.beats * 60) / s.bpm)}</p>
    <p>${s.about}</p>
    <ul class="uses">${used.map((p) => `<li><i style="background:${PADS[p].color}"></i>${PADS[p].th}${touch ? '' : `<kbd style="--c:${PADS[p].color}">${padKeys(p).join(' ').replace('␣', 'Space')}</kbd>`}</li>`).join('')}</ul>
    <fieldset class="seg"><legend>ความเร็ว</legend>${[0.5, 0.75, 1].map((r) => `<label><input type="radio" name="rate" value="${r}" ${r === 1 ? 'checked' : ''}><span>${r * 100}%</span></label>`).join('')}</fieldset>
    <label class="check"><input type="checkbox" id="wait"><span><b>รอให้ตีถูกก่อน</b><small>เพลงหยุดรอทุกโน้ต ไม่มีดนตรีประกอบ เหมาะกับตอนหัดครั้งแรก</small></span></label>
    <div class="foot"><button id="demo">ฟังตัวอย่าง</button><button id="play" class="primary">เริ่มเล่น</button></div>`;
  $('#panel').scrollTop = 0;
  $('#toList').onclick = () => { stopAll(); songList(); };
  $$('[name=rate]').forEach((r) => (r.onchange = () => (rate = +r.value)));
  $('#wait').onchange = (e) => (waitMode = e.target.checked);
  $('#demo').onclick = () => run('demo');
  $('#play').onclick = () => run(waitMode ? 'wait' : 'play');
}
function result(s, m, acc, st) {
  const pct = Math.round(acc * 100);
  const all = st.perfect + st.good + st.miss;
  const isBest = m === 'play' && rate === 1 && pct > (save.best[s.id] ?? -1);
  if (isBest) { save.best[s.id] = pct; store(); }
  const d = avgDelta(st);
  const dlg = $('#result');
  dlg.innerHTML = m === 'wait'
    ? `<h2>เล่นจบเพลงแล้ว</h2><p>${s.title} ครบ ${all} โน้ต ตีผิดใบ ${st.extra} ครั้ง ลองปิดโหมดรอ แล้วเล่นที่ความเร็ว 50% ดู</p>`
    : `<p class="crumb">${s.title}${rate !== 1 ? ` · ความเร็ว ${rate * 100}%` : ''}</p>
    <h2 class="big">${pct}%${isBest ? '<small>สถิติใหม่</small>' : ''}</h2>
    <dl><div><dt>เป๊ะ</dt><dd>${st.perfect}</dd></div><div><dt>ดี</dt><dd>${st.good}</dd></div><div><dt>พลาด</dt><dd>${st.miss}</dd></div><div><dt>ตีเกิน</dt><dd>${st.extra}</dd></div><div><dt>ต่อเนื่องสูงสุด</dt><dd>${st.best}</dd></div><div><dt>จังหวะเฉลี่ย</dt><dd>${st.deltas.length ? `${Math.abs(Math.round(d))} ms ${d < 0 ? 'เร็ว' : 'ช้า'}` : '–'}</dd></div></dl>
    <ul class="per">${Object.entries(st.per).map(([p, v]) => `<li><span>${PADS[p].th}</span><meter min="0" max="1" value="${v.hit / v.all}" style="--c:${PADS[p].color};--v:${(v.hit / v.all) * 100}%"><i></i></meter><span>${v.hit}/${v.all}</span></li>`).join('')}</ul>
    <p>${advice(st)}</p>`;
  dlg.innerHTML += '<div class="foot"><button id="rClose">กลับไปที่เพลง</button><button id="rAgain" class="primary">เล่นอีกครั้ง</button></div>';
  dlg.showModal();
  $('#rClose').onclick = () => dlg.close();
  $('#rAgain').onclick = () => { dlg.close(); run(m); };
}

// ---------- free play
function freeBar() {
  $('#bar').innerHTML = `
    <button id="fMetro" aria-pressed="${free.metro}">เมโทรนอม</button>
    <label class="bpm"><input type="range" id="fBpm" min="40" max="220" value="${free.bpm}" aria-label="ความเร็วเมโทรนอม"><output>${free.bpm}</output> BPM</label>
    <button id="fHat" aria-pressed="${free.hatOpen}">เปิดไฮแฮต</button>
    <button id="fRec" class="${free.rec !== null ? 'rec' : ''}">${free.rec !== null ? 'หยุดอัด' : 'อัด'}</button>
    <button id="fPlay" ${free.take.length && free.rec === null ? '' : 'disabled'}>${free.play ? 'หยุดเล่น' : 'เล่นที่อัดไว้'}</button>
    <select id="fJam" aria-label="ดนตรีประกอบ"><option value="">ไม่มีดนตรีประกอบ</option>${SONGS.map((s) => `<option value="${s.id}" ${free.jam === s.id ? 'selected' : ''}>แจมกับ ${s.title}</option>`).join('')}</select>`;
  $('#fMetro').onclick = () => { free.metro = !free.metro; free.next = audio.now + 0.08; free.n = 0; freeBar(); };
  $('#fBpm').oninput = (e) => { free.bpm = +e.target.value; e.target.nextElementSibling.textContent = free.bpm; };
  $('#fHat').onclick = () => { free.hatOpen = !free.hatOpen; kit.setHatOpen(free.hatOpen); freeBar(); };
  $('#fRec').onclick = () => {
    if (free.rec === null) { free.rec = -1; free.take = []; free.play = null; } else free.rec = null;
    freeBar();
  };
  $('#fPlay').onclick = () => { free.play = free.play ? null : { t0: audio.now + 0.15, i: 0, j: 0 }; freeBar(); };
  $('#fJam').onchange = async (e) => {
    const s = SONGS.find((x) => x.id === e.target.value);
    e.target.blur();
    tp.stop(); free.jam = s ? s.id : '';
    if (!s) return;
    await audio.ready;
    if (mode !== 'free' || free.jam !== s.id) return;
    tp.load({ ...s, notes: [] });
    tp.start({ mode: 'jam', countIn: 4 });
  };
}
function recordHit(pad, vel) {
  if (free.rec === -1) free.rec = audio.now;
  free.take.push({ t: audio.now - free.rec, pad, vel });
}
function freeTick() {
  if (free.metro) {
    if (free.next < audio.now - 0.5) free.next = audio.now + 0.05;
    while (free.next < audio.now + 0.16) { audio.tick(free.next, free.n++ % 4 === 0); free.next += 60 / free.bpm; }
  }
  const p = free.play;
  if (p) {
    while (p.i < free.take.length && p.t0 + free.take[p.i].t < audio.now + 0.16) { const h = free.take[p.i++]; audio.play(h.pad, h.vel, p.t0 + h.t); }
    while (p.j < free.take.length && p.t0 + free.take[p.j].t < audio.now + 0.09 - audio.latency) { const h = free.take[p.j++]; kit.strike(h.pad, h.vel, { lead: 0.08 }); }
    if (p.j >= free.take.length && audio.now > p.t0 + free.take.at(-1).t + 0.6) { free.play = null; if (mode === 'free') freeBar(); }
  }
}

// ---------- settings
function settings() {
  if (tp.active && tp.mode !== 'jam') togglePause();
  const d = $('#settings');
  const vol = (k, l) => `<label class="slide"><span>${l}</span><input type="range" min="0" max="1.2" step="0.05" value="${save.vol[k]}" data-vol="${k}"></label>`;
  d.innerHTML = `<h2>ตั้งค่า</h2>
    <section><h3>เสียง</h3>${vol('drums', 'กลอง')}${vol('backing', 'ดนตรีประกอบ')}${vol('click', 'เสียงเคาะจังหวะ')}
      <label class="slide"><span>ชดเชยเวลาหน่วง <output>${save.offset} ms</output></span><input type="range" min="-100" max="250" step="5" value="${save.offset}" id="sOff"></label>
      <p class="hint">ถ้าตีตรงแล้วยังขึ้นว่า "ช้าไป" ให้เพิ่มค่านี้ มักเกิดกับหูฟังบลูทูธ</p></section>
    <section><h3>ภาพ</h3>
      <fieldset class="seg"><legend>มุมกล้อง</legend>${[['drummer', 'มือกลอง'], ['top', 'ด้านบน'], ['front', 'ผู้ชม']].map(([k, l]) => `<label><input type="radio" name="view" value="${k}" ${save.view === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
      <fieldset class="seg"><legend>สีกลอง</legend>${Object.entries(FINISHES).map(([k, f]) => `<label><input type="radio" name="fin" value="${k}" ${save.finish === k ? 'checked' : ''}><span><i style="background:${f.c}"></i>${f.th}</span></label>`).join('')}</fieldset>
      <label class="check"><input type="checkbox" id="sGuide" ${save.guides ? 'checked' : ''}><span>แสดงวงไกด์บนกลอง</span></label>
      <label class="check"><input type="checkbox" id="sLab" ${save.labels ? 'checked' : ''}><span>แสดงปุ่มคีย์บอร์ด</span></label></section>
    <section><h3>ปุ่มคีย์บอร์ด</h3><p class="hint">คลิกที่ใบแล้วกดปุ่มใหม่ กด Shift ค้างขณะตีเพื่อตีเบา</p><div id="keys"></div><button id="sReset">คืนค่าปุ่มเดิม</button></section>
    <section><h3>กลองไฟฟ้า (MIDI)</h3><button id="sMidi">เชื่อมต่อ</button><p class="hint" id="midiState">เสียบสาย USB จากกลองไฟฟ้า แล้วกดเชื่อมต่อ</p></section>
    <div class="foot"><button class="primary" id="sClose">เสร็จ</button></div>`;
  $$('[data-vol]', d).forEach((i) => (i.oninput = () => { save.vol[i.dataset.vol] = +i.value; audio.setVolume(i.dataset.vol, +i.value); store(); }));
  $('#sOff').oninput = (e) => { save.offset = +e.target.value; tp.offset = save.offset / 1000; $('output', e.target.parentElement).textContent = save.offset + ' ms'; store(); };
  $$('[name=view]').forEach((r) => (r.onchange = () => { save.view = r.value; if (mode !== 'home') kit.setView(r.value); store(); }));
  $$('[name=fin]').forEach((r) => (r.onchange = () => { save.finish = r.value; kit.setFinish(r.value); store(); }));
  $('#sGuide').onchange = (e) => { save.guides = e.target.checked; store(); };
  $('#sLab').onchange = (e) => { save.labels = e.target.checked; buildLabels(); store(); };
  $('#sReset').onclick = () => { save.keys = { ...DEFAULT_KEYS }; store(); renderKeys(); buildLabels(); };
  $('#sMidi').onclick = connectMidi;
  $('#sClose').onclick = () => d.close();
  renderKeys();
  d.showModal();
}
$('#settings').addEventListener('close', () => { remap = null; });
$('#openSettings').onclick = settings;
function renderKeys() {
  const el = $('#keys');
  if (!el) return;
  el.innerHTML = Object.keys(PADS).map((p) => `<button data-map="${p}" class="${remap === p ? 'on' : ''}"><span>${PADS[p].th}</span>${remap === p ? 'กดปุ่ม…' : padKeys(p).map((k) => `<kbd style="--c:${PADS[p].color}">${k.replace('␣', 'Space')}</kbd>`).join('') || '–'}</button>`).join('');
  $$('[data-map]', el).forEach((b) => (b.onclick = () => { remap = b.dataset.map; b.blur(); renderKeys(); }));
}
function assignKey(code) {
  const pad = remap;
  remap = null;
  const keys = Object.fromEntries(Object.entries(save.keys).filter(([c, p]) => c !== code && p !== pad));
  keys[code] = pad;
  save.keys = keys; store(); renderKeys(); buildLabels();
}

// ---------- main loop
setInterval(() => { tp.tick(); freeTick(); }, 25);
document.addEventListener('visibilitychange', () => { if (document.hidden && tp.active && tp.mode !== 'jam') togglePause(); });
let prev = performance.now(), lastCount = '';
function frame(ms) {
  const dt = Math.min(0.1, (ms - prev) / 1000), t = ms / 1000;
  prev = ms;
  tp.update(dt);
  let g = [];
  const s = step();
  if (mode === 'learn' && s?.t === 'find' && s.targets[found]) { const p = s.targets[found]; g = [{ surf: PADS[p].surf, f: 0, pulse: true, color: PADS[p].color, small: p === 'bell' }]; }
  else if (save.guides && tp.running) g = tp.guides();
  kit.setGuides(g);
  const moving = kit.moving;
  kit.render(dt, t);
  if (moving) placeLabels();
  if (document.body.classList.contains('scored')) score.draw(tp.beat(), tp.notes, tp.running);
  const b = tp.running && !tp.paused && tp.mode !== 'jam' ? tp.beat() : 0;
  const c = b < 0 ? String(Math.min(4, Math.max(1, Math.floor(b + 0.02) + 5))) : '';
  if (c !== lastCount) $('#count').textContent = lastCount = c;
  requestAnimationFrame(frame);
}
document.fonts?.load('800 40px "Anuphan Variable"').finally(() => { kit.refreshLogo?.(); });
go('home');
requestAnimationFrame(frame);
window.drumApp = { tp, kit, audio, hit };
