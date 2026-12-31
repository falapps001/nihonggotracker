import * as Live from './sync.js?v=1.2.0';
import * as Native from './native.js?v=1.2.0';
import * as Tour from './tour.js?v=1.2.0';

const VERSION = '1.2.0';
let Sync = Live; // selama tur diganti tiruan

/* ---------- utils ---------- */
const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'];
const LADDERS = { slow: [1, 2, 3, 5, 7, 10, 14, 18, 24, 30], normal: [2, 4, 7, 14, 21, 30, 45, 60, 75, 90], fast: [3, 7, 21, 60, 180, 365] };
const SCORES = { 1: 'Forgot', 2: 'Weak', 3: 'Okay', 4: 'Good', 5: 'Mastered' };
const MAX_NEW_PER_DAY = 3, MAX_NEW_EXAM = 6; // batas chapter baru per hari: biasa, dan saat mengejar ujian
// Bagian JLPT: [kunci, nama, singkatan, nilai maksimal, nilai minimal lulus]
const SECTIONS = L => L === 'N4' || L === 'N5'
  ? [['lr', 'Language + Reading', 'Lang+Read', 120, 38], ['li', 'Listening', 'Listen', 60, 19]]
  : [['lk', 'Vocab + Grammar', 'Vocab', 60, 19], ['rd', 'Reading', 'Read', 60, 19], ['li', 'Listening', 'Listen', 60, 19]];
const PASS = { N5: 80, N4: 90, N3: 95, N2: 90, N1: 100 };
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
let clock = null; // diisi sebentar oleh androidState untuk menghitung hari berikutnya
const today = () => clock || ymd(new Date());
const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => parse(s).toLocaleDateString('en-GB', o);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const rel = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : `${-n}d overdue`;
const firstSunday = (y, m) => { const d = new Date(y, m, 1); d.setDate(1 + (7 - d.getDay()) % 7); return ymd(d); };
const relTime = ms => { if (!ms) return 'never'; const x = (Date.now() - ms) / 1000; if (x < 60) return 'just now'; if (x < 3600) return `${Math.floor(x / 60)} min ago`; if (x < 86400) return `${Math.floor(x / 3600)} h ago`; return `${Math.floor(x / 86400)} d ago`; };
const PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>';
const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>';

/* ---------- storage ---------- */
// Catatan disimpan di IndexedDB, karena localStorage penuh di sekitar 5 juta huruf. Tampilan terakhir (ui) tetap di localStorage.
const KEY = 'nt-data-v1', SKEY = 'nt-sync-v1', UKEY = 'nt-ui-v1', MOVED = 'nt-idb';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const blank = () => ({ materials: [], sessions: [], exams: [], settings: { speed: 'normal' }, metaU: 0, owner: null });
const openDb = () => new Promise((ok, no) => {
  const q = indexedDB.open('nihongo-tracker', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('kv');
  q.onsuccess = () => { q.result.onversionchange = () => q.result.close(); ok(q.result); }; q.onerror = () => no(q.error);
});
const dbGet = () => new Promise((ok, no) => { const q = idb.transaction('kv').objectStore('kv').get('state'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const dbPut = () => new Promise((ok, no) => { const t = idb.transaction('kv', 'readwrite'); t.objectStore('kv').put(onReal(() => ({ data, sync })), 'state'); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
// Selama tur, data asli disimpan di demo dan data, sync, ui berisi contoh. onReal menjalankan fn (tanpa await) pada data asli.
let demo = null;
function onReal(fn) {
  if (!demo) return fn();
  const sample = { data, sync, ui }; ({ data, sync, ui } = demo); demo = null;
  try { return fn(); } finally { demo = { data, sync, ui }; ({ data, sync, ui } = sample); }
}
let idb = null, stored = null, saved = null;
try { idb = await openDb(); stored = await dbGet(); }
catch (e) {
  idb = null;
  if (read(MOVED)) { // data ada di IndexedDB tetapi tidak bisa dibuka: jangan mulai dengan data kosong
    document.getElementById('view').innerHTML = '<section class="card"><div class="t">Could not open your data</div><p class="note">Your data was not deleted. Close the app and open it again.</p></section>';
    throw e;
  }
}
let data = Object.assign(blank(), stored ? stored.data : read(KEY));
let sync = Object.assign({ deviceId: uid(), deviceName: null, lastPull: 0, lastSync: 0, lastBackup: 0, dirty: [], tomb: [], dirtyMeta: false, first: true }, stored ? stored.sync : read(SKEY));
let ui = Object.assign({ tab: 'today', level: null, histLimit: 15, hmPick: null, year: null, open: [], fcPick: null }, read(UKEY) || {}, { hmPick: null, fcPick: null });
if (!sync.deviceName) sync.deviceName = thisDevice()[1];
if (idb && !stored) { // pindahan sekali dari localStorage; salinan lama dihapus setelah yang baru tersimpan
  try { await dbPut(); [KEY, SKEY].forEach(k => localStorage.removeItem(k)); localStorage.setItem(MOVED, '1'); } catch (e) { if (read(KEY)) idb = null; }
}
const saveFailed = () => toast('Could not save on this device. Storage may be full.');
function save() {
  try {
    onReal(() => {
      localStorage.setItem(UKEY, JSON.stringify(ui));
      if (!idb) { localStorage.setItem(KEY, JSON.stringify(data)); localStorage.setItem(SKEY, JSON.stringify(sync)); }
    });
  } catch (e) { if (!idb) saveFailed(); }
  // iOS bisa memutus koneksi saat aplikasi di latar belakang: buka lagi sekali, lalu coba ulang
  if (idb) saved = dbPut().catch(async () => { idb = await openDb(); await dbPut(); }).catch(saveFailed);
  Native.push();
}
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

// Setiap perubahan ditandai supaya ikut terkirim saat sync
function touchMeta() { data.metaU = Date.now(); sync.dirtyMeta = true; }
function touchSessions(list) { const u = Date.now(); list.forEach(s => { s.u = u; }); sync.dirty = [...new Set([...sync.dirty, ...list.map(s => s.id)])]; }
function dropSessions(list) {
  const ids = new Set(list.map(s => s.id));
  data.sessions = data.sessions.filter(x => !ids.has(x.id)); sync.dirty = sync.dirty.filter(x => !ids.has(x)); sync.tomb = [...new Set([...sync.tomb, ...ids])];
}
function setBreaks(list) { data.settings = Object.assign({}, data.settings, { breaks: list.sort((a, b) => a.from.localeCompare(b.from)) }); touchMeta(); }
function restoreSessions(list) { // untuk Undo: dikirim ulang, kalau-kalau penghapusannya sudah tersinkron
  const ids = new Set(list.map(s => s.id)); sync.tomb = sync.tomb.filter(x => !ids.has(x));
  data.sessions = data.sessions.concat(list); touchSessions(list);
}
// Salinan seluruh data, untuk Undo setelah Reset atau Restore
const snapshot = () => JSON.parse(JSON.stringify({ materials: data.materials, sessions: data.sessions, exams: data.exams, settings: data.settings }));
function replaceData(d) {
  const keep = new Set(d.sessions.map(s => s.id));
  dropSessions(data.sessions.filter(s => !keep.has(s.id)));
  data.sessions = []; restoreSessions(d.sessions.filter(s => s.kind === 'bab' || s.kind === 'mock'));
  data.materials = d.materials; data.exams = d.exams || []; data.settings = Object.assign({ speed: 'normal', breaks: [] }, d.settings); // breaks selalu diisi: perangkat lain menggabungkan pengaturan
  touchMeta();
}
// Isi berkas backup, atau error kalau rusak. Dicek lengkap sebelum data di perangkat ini disentuh
function readBackup(text) {
  const d = JSON.parse(text), set = d.settings || {}, list = x => x === undefined || Array.isArray(x);
  const day = x => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x), id = x => typeof x === 'string' && /^[\w-]+$/.test(x), num = x => Number.isInteger(x) && x > 0 && x < 10000;
  const log = s => day(s.date) && id(s.m) && num(s.ch) && Object.hasOwn(SCORES, s.score);
  const mock = s => day(s.date) && LEVELS.includes(s.level) && s.scores && Object.values(s.scores).every(Number.isFinite);
  const ok = Array.isArray(d.materials) && Array.isArray(d.sessions) && list(d.exams) && list(set.breaks)
    && (set.speed === undefined || Object.hasOwn(LADDERS, set.speed))
    && (set.breaks || []).every(b => id(b.id) && day(b.from) && day(b.to) && b.from <= b.to)
    && d.materials.every(m => id(m.id) && m.name && LEVELS.includes(m.level) && num(m.start) && num(m.count))
    && d.sessions.every(s => id(s.id) && (s.kind === 'bab' ? log(s) : s.kind !== 'mock' || mock(s)))
    && (d.exams || []).every(e => id(e.id) && day(e.date) && LEVELS.includes(e.level));
  if (!ok) throw new Error('bad');
  return d;
}
function commit() { save(); render(); Sync.schedule(); }

function thisDevice() {
  const u = navigator.userAgent;
  return /iPhone/.test(u) ? ['📱', 'iPhone'] : /iPad/.test(u) ? ['📱', 'iPad'] : /Android/.test(u) ? ['📱', 'Android']
    : /Windows/.test(u) ? ['💻', /Edg\//.test(u) ? 'Edge on Windows' : 'Chrome on Windows'] : /Mac/.test(u) ? ['💻', 'Mac'] : ['💻', 'Browser'];
}

/* ---------- jadwal review per chapter ---------- */
const speed = () => (data.settings && data.settings.speed) || 'normal';
// Masa libur: { id, from, to }, terurut dan tidak tumpang tindih. Ikut sync lewat settings.
const breaks = () => (data.settings && data.settings.breaks) || [];
const breakOn = d => breaks().find(b => b.from <= d && d <= b.to);
// Jatuh tempo mundur sebanyak hari libur yang dilewati, supaya review tidak menumpuk setelah libur
function dueDate(date, interval) {
  let due = addDays(date, interval); const next = addDays(date, 1);
  breaks().forEach(b => { const from = b.from > next ? b.from : next; if (from <= due && b.to >= from) due = addDays(due, diff(from, b.to) + 1); });
  return due;
}
// Hari belajar dari a sampai sebelum b, tanpa hari libur
function studyDays(a, b) {
  let n = Math.max(0, diff(a, b)); const end = addDays(b, -1);
  breaks().forEach(x => { const from = x.from > a ? x.from : a, to = x.to < end ? x.to : end; if (from <= to) n -= diff(from, to) + 1; });
  return n;
}
function nextCard(prev, score, date) {
  const L = LADDERS[speed()];
  let step, interval;
  if (score <= 2) { step = 0; interval = 1; }
  else if (!prev) { step = score === 5 ? 1 : 0; interval = L[step]; }
  else if (score === 3) { step = Math.min(prev.step, L.length - 1); interval = L[step]; }
  else { step = Math.min(prev.step + (score === 5 ? 2 : 1), L.length - 1); interval = L[step]; }
  return { step, interval, due: dueDate(date, interval), reps: (prev ? prev.reps : 0) + 1, last: date, score };
}
function cardsFrom(sessions) {
  const cards = {};
  sessions.filter(s => s.kind === 'bab').sort((a, b) => a.date.localeCompare(b.date) || a.t - b.t).forEach(s => {
    const k = s.m + ':' + s.ch;
    cards[k] = Object.assign(nextCard(cards[k], s.score, s.date), { m: s.m, ch: s.ch });
  });
  return cards;
}
const mastery = c => !c ? 'none' : c.score >= 4 ? 'good' : c.score === 3 ? 'mid' : 'bad';

function defaultMaterials() {
  return [
    { id: 'mnn1', level: 'N5', name: 'Minna no Nihongo I', start: 1, count: 25 },
    { id: 'mnn2', level: 'N4', name: 'Minna no Nihongo II', start: 26, count: 25 },
    { id: 'sm-bunpou', level: 'N3', name: 'Sou Matome N3 Bunpou', start: 1, count: 42 },
    { id: 'sm-kotoba', level: 'N3', name: 'Sou Matome N3 Kotoba', start: 1, count: 36 },
    { id: 'sm-kanji', level: 'N3', name: 'Sou Matome N3 Kanji', start: 1, count: 42 },
  ];
}

const mat = id => data.materials.find(m => m.id === id);
const uName = () => 'Chapter';
const bookName = m => m ? m.name : '?';
const short = m => bookName(m).replace(/^Sou Matome (?=N\d )/, ''); // hanya untuk widget, tempatnya sempit
const inLevel = (mId, L = ui.level) => (mat(mId) || {}).level === L;
// Buku yang diarsipkan: riwayat tetap ada, tetapi tidak masuk review, rencana, dan target ujian
const active = (mId, L) => inLevel(mId, L) && !mat(mId).archived;
const levelSessions = () => data.sessions.filter(s => s.kind === 'bab' && inLevel(s.m));
const units = m => [...Array(m.count)].map((_, i) => m.start + i);
function summary(m, cards = cardsFrom(data.sessions)) {
  const r = { good: 0, mid: 0, bad: 0, none: 0, due: 0 }; const t = today();
  units(m).forEach(u => { const c = cards[m.id + ':' + u]; r[mastery(c)]++; if (c && c.due <= t) r.due++; });
  r.done = m.count - r.none; return r;
}
const nextUnit = (m, cards = cardsFrom(data.sessions)) => units(m).find(u => !cards[m.id + ':' + u]) ?? null;
const stackBar = (s, total) => `<div class="stack" role="img" aria-label="${s.good} mastered, ${s.mid} shaky, ${s.bad} weak, ${s.none} not started">${['good', 'mid', 'bad'].map(k => s[k] ? `<i style="width:${s[k] / total * 100}%;background:var(--m-${k})"></i>` : '').join('')}</div>`;
function streaks(list = levelSessions()) {
  const days = new Set(list.map(s => s.date)); const t = today();
  // hari libur tidak memutus streak, tetapi juga tidak menambahnya
  let cur = 0, d = days.has(t) ? t : addDays(t, -1);
  while (days.has(d) || breakOn(d)) { if (days.has(d)) cur++; d = addDays(d, -1); }
  let best = 0, r = 0, prev = null;
  [...days].sort().forEach(x => { r = prev && studyDays(addDays(prev, 1), x) === 0 ? r + 1 : 1; best = Math.max(best, r); prev = x; });
  return { cur, best, totalDays: days.size };
}
function activeLevel() {
  const t = today(); const cards = cardsFrom(data.sessions);
  const e = data.exams.filter(x => x.date >= t).sort((a, b) => a.date.localeCompare(b.date)).find(x => data.materials.some(m => m.level === x.level && !m.archived && nextUnit(m, cards) !== null));
  if (e) return e.level;
  const m = data.materials.find(m => !m.archived && nextUnit(m, cards) !== null); return m ? m.level : null;
}

/* ---------- views ---------- */
function examCard(e) {
  const t = today(); const left = diff(t, e.date); const weeks = Math.max(1, studyDays(t, e.date) / 7); const cards = cardsFrom(data.sessions);
  const n1 = x => (Math.round(x * 10) / 10).toString();
  const rows = data.materials.filter(m => m.level === e.level && !m.archived).map(m => {
    const s = summary(m, cards); const remain = s.none;
    if (!remain) return `<span>${esc(bookName(m))}</span><span class="num">${m.count}/${m.count}</span><span class="num">–</span><span class="fin ok">Finished</span>`;
    const need = remain / weeks; // target chapter baru per minggu supaya selesai sebelum ujian
    const first = {}; data.sessions.filter(x => x.kind === 'bab' && x.m === m.id).forEach(x => { if (!first[x.ch] || x.date < first[x.ch]) first[x.ch] = x.date; });
    const pace = Object.values(first).filter(d => diff(d, t) < 28).length / Math.max(1, studyDays(addDays(t, -27), addDays(t, 1)) / 7); // kecepatan nyata: 4 minggu terakhir, tanpa hari libur
    const finish = pace > 0 ? dueDate(t, Math.ceil(remain / pace * 7)) : null;
    const ok = finish && finish <= e.date;
    const finTxt = finish ? fmt(finish, { month: 'short', year: '2-digit' }).replace(' ', " '") : 'stalled';
    return `<span>${esc(bookName(m))}</span><span class="num">${s.done}/${m.count}</span><span class="num"><b class="${ok ? 'ok' : 'bad'}">${n1(pace)}</b> of ${n1(need)}</span><span class="fin ${ok ? 'ok' : 'bad'}">${finTxt}</span>`;
  }).join('');
  return `<div class="exhead"><b class="days">${left}</b><span class="grow"><span class="t">days to ${esc(e.name)}</span> <span class="small muted">· ${fmt(e.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span></span><button class="del" data-editexam="${e.id}" aria-label="Edit exam date" title="Edit exam date">${PENCIL}</button><button class="del" data-delexam="${e.id}" aria-label="Delete exam" title="Delete exam">${TRASH}</button></div>
  ${rows ? `<div class="pgrid"><span></span><span class="h">done</span><span class="h" title="Your pace, of the pace you need">per week</span><span class="h">finish</span>${rows}</div>` : ''}`;
}
const nextExam = L => data.exams.filter(e => e.date >= today() && e.level === L).sort((a, b) => a.date.localeCompare(b.date))[0];
// Bagi chapter baru hari ini per buku. books: [{ id, remain }] dengan sisa di awal hari, left: hari ke ujian (0 = tanpa ujian)
function planFor(books, left) {
  const need = left > 0 ? Math.ceil(books.reduce((n, b) => n + b.remain, 0) / left) : 0;
  const slots = Math.min(MAX_NEW_EXAM, Math.max(MAX_NEW_PER_DAY, need)), give = {};
  const quota = b => Math.min(b.remain, left > 0 ? Math.ceil(b.remain / left) : 1);
  for (let i = 0; i < slots; i++) {
    let best = null; // dengan ujian: sisa terbanyak dulu; tanpa ujian: urutan buku
    books.forEach(b => { const g = give[b.id] || 0; if (g < quota(b) && (!best || (left > 0 && b.remain - g > best.remain - give[best.id]))) { best = b; give[b.id] = g; } });
    if (!best) break; give[best.id]++;
  }
  return { give, need };
}
function planData(L = ui.level) {
  const t = today(); const cards = cardsFrom(data.sessions);
  const isFirst = s => !data.sessions.some(x => x.kind === 'bab' && x.m === s.m && x.ch === s.ch && (x.date < s.date || (x.date === s.date && x.t < s.t)));
  const todays = data.sessions.filter(s => s.date === t && s.kind === 'bab' && inLevel(s.m, L) && isFirst(s)).sort((a, b) => a.t - b.t);
  const doneBy = {}; todays.forEach(s => doneBy[s.m] = (doneBy[s.m] || 0) + 1);
  const books = data.materials.filter(m => active(m.id, L)), exam = nextExam(L);
  const open = m => units(m).filter(u => !cards[m.id + ':' + u]);
  const { give, need } = planFor(books.map(m => ({ id: m.id, remain: open(m).length + (doneBy[m.id] || 0) })), exam ? studyDays(t, exam.date) : 0), off = breakOn(t);
  const slots = Math.max(0, Object.values(give).reduce((x, y) => x + y, 0) - todays.length);
  const next = off ? [] : books.flatMap(m => open(m).slice(0, Math.max(0, (give[m.id] || 0) - (doneBy[m.id] || 0))).map(u => [m, u])).slice(0, slots);
  return { todays, next, need: off ? 0 : need, books, off };
}
function planCard() {
  const t = today(), { todays, next, need, books, off } = planData();
  const doneRows = todays.map(s => `<div class="item"><span class="check on">✓</span><div class="grow"><div class="t">${esc(bookName(mat(s.m)))} · ${uName()}&nbsp;${s.ch}</div><div class="small muted">${SCORES[s.score]}</div></div></div>`).join('');
  const nextRows = next.map(([m, u]) => `<div class="item tap" data-log="${m.id}:${u}"><span class="check"></span><div class="grow"><div class="t">${esc(bookName(m))} · ${uName()}&nbsp;${u}</div></div><button class="btn sm" data-log="${m.id}:${u}">Log</button></div>`).join('');
  const total = todays.length + next.length; const hasBooks = books.length > 0;
  return `<section class="card compact"><div class="row"><h2>Today's plan</h2><span class="small muted">${total ? `${todays.length}/${total} done` : fmt(t, { weekday: 'long', day: 'numeric', month: 'short' })}</span></div>
    <div class="list">${doneRows}${nextRows}${off ? `<div class="muted small">On a break. New chapters start again on ${fmt(addDays(off.to, 1))}.</div>` : !total && hasBooks ? '<div class="muted small">Every book in this level is started. Keep up with your reviews.</div>' : ''}</div>
    ${need ? `<p class="note">Finishing before the exam takes ${need} new chapter${need > 1 ? 's' : ''} a day.${need > MAX_NEW_EXAM ? ` The plan stops at ${MAX_NEW_EXAM}, so some chapters will not fit.` : ''}</p>` : ''}
    ${todays.length && !next.length && !off ? '<p class="note">Done for today ✓ The next chapters show up tomorrow.</p>' : ''}
    ${!hasBooks ? `<p class="note">${data.materials.some(m => inLevel(m.id)) ? `All ${ui.level} books are archived. Unarchive one in the Books tab.` : `No books in ${ui.level} yet. Add one in the Books tab.`}</p>` : ''}</section>`;
}
const reviewItem = c => { const d = diff(today(), c.due); return `<div class="item tap" data-log="${c.m}:${c.ch}"><span class="dot" style="background:var(--m-${mastery(c)})"></span>
  <div class="grow"><div class="t" title="Last ${fmt(c.last)} · ${SCORES[c.score]}">${esc(bookName(mat(c.m)))} · ${uName()}&nbsp;${c.ch}</div><div class="dscore">Last time: ${SCORES[c.score]}</div></div>
  <span class="pill ${d < 0 ? 'bad' : 'warn'}">${rel(d)}</span><button class="btn sm rev" data-log="${c.m}:${c.ch}">Review</button></div>`; };
const DUE_SHOWN = 8; let dueAll = false;
// Yang perlu direview hari ini di level ini, terlemah dulu
const dueCards = (ok = c => active(c.m), until = today()) => Object.values(cardsFrom(data.sessions)).filter(c => c.due <= until && ok(c)).sort((a, b) => a.score - b.score || a.due.localeCompare(b.due));
// Isi widget dan pengingat Android: review dan streak dari semua level, rencana dari level yang sedang dikejar.
// Tidak memakai level yang sedang dibuka, supaya tidak mengubah pengingat. Dihitung untuk 14 hari, jadi angkanya tetap benar
// saat tanggal berganti tanpa aplikasi dibuka. Android hanya menampilkan (Day.java), tidak menghitung jadwal.
function androidState() {
  const cards = dueCards(c => mat(c.m) && !mat(c.m).archived, '9999-12-31')
    .map(c => ({ key: c.m + ':' + c.ch, name: `${short(mat(c.m))} · Ch ${c.ch}`, score: SCORES[c.score], color: mastery(c), due: c.due }));
  const logs = data.sessions.filter(s => s.kind === 'bab'), from = today(), days = [];
  try {
    for (let i = 0; i < 14; i++) {
      clock = addDays(from, i);
      const L = activeLevel() || ui.level, p = planData(L), e = nextExam(L);
      days.push({ d: clock, level: L, done: p.todays.length, total: p.todays.length + p.next.length, streak: streaks(logs).cur, exam: e ? e.date : '', off: p.off ? fmt(p.off.to) : '' });
    }
  } finally { clock = null; }
  return { cards, days, reminder: reminder(), account: !!data.owner };
}
function viewToday() {
  const t = today();
  const cards = Object.values(cardsFrom(data.sessions)).filter(c => active(c.m));
  const due = dueCards(), off = breakOn(t);
  const shown = dueAll ? due : due.slice(0, DUE_SHOWN);
  const exam = nextExam(ui.level);
  let forecast = '';
  if (cards.length) {
    const days = [...Array(7)].map((_, i) => addDays(t, i + 1)); const n = days.map(d => cards.filter(c => c.due === d).length);
    const pick = days.includes(ui.fcPick) ? ui.fcPick : null;
    const list = pick ? cards.filter(c => c.due === pick).sort((a, b) => a.m.localeCompare(b.m) || a.ch - b.ch) : [];
    forecast = `<div class="fc7"><span class="fl">Next 7 days</span>${days.map((d, i) => `<button class="fd${!n[i] ? ' zero' : ''}${d === pick ? ' sel' : ''}" data-fcday="${d}" aria-pressed="${d === pick}" aria-label="${fmt(d)}: ${n[i]} due"><small>${parse(d).toLocaleDateString('en-GB', { weekday: 'short' })}</small><b>${n[i]}</b></button>`).join('')}</div>
      ${pick ? `<div class="fclist"><div class="lday">${fmt(pick)} · ${rel(diff(t, pick))}</div>${list.length ? list.map(c => `<div class="lrow"><i class="dot" style="background:var(--m-${mastery(c)})"></i><span class="grow">${esc(bookName(mat(c.m)))} · ${uName()}&nbsp;${c.ch} <span class="dscore">· ${SCORES[c.score]}</span></span><button class="btn sm" data-log="${c.m}:${c.ch}">Review now</button></div>`).join('') : '<div class="small muted">Nothing due this day.</div>'}</div>` : ''}`;
  }
  return `${off ? `<section class="card brk"><div class="row"><div><div class="t">On a break until ${fmt(off.to)}</div><div class="small muted">Reviews are moved, your streak is safe.</div></div><button class="btn sm" data-endbreak="${off.id}">End break</button></div></section>` : ''}${exam ? `<section class="card">${examCard(exam)}</section>` : '<button class="addexam" data-addexam>＋ Add exam date</button>'}
  ${planCard()}
  <section class="card compact due"><div class="row"><h2>Due for review</h2><span class="small muted">${due.length > 1 ? `${due.length} · weakest first` : due.length || ''}</span></div>
    <div class="list">${due.length ? shown.map(reviewItem).join('') : '<div class="muted small">Nothing to review today.</div>'}</div>${due.length > shown.length ? `<button class="btn" data-dueall>Show ${due.length - shown.length} more</button>` : ''}${forecast}</section>`;
}
let bookPick = null; // buku yang dipilih di History
const pickedBook = () => { const m = mat(bookPick); return m && m.level === ui.level ? m : null; };
const histSessions = () => { const m = pickedBook(); return m ? levelSessions().filter(x => x.m === m.id) : levelSessions(); };
function bookPicker() {
  const mats = data.materials.filter(m => m.level === ui.level), on = pickedBook();
  if (mats.length < 2) return '';
  return `<div class="bookpick" role="group" aria-label="Filter by book">${[null, ...mats].map(m => `<button class="chip" data-bookpick="${m ? m.id : ''}" aria-pressed="${m === on}">${m ? esc(m.name) : 'All ' + ui.level}</button>`).join('')}</div>`;
}
const agoText = d => { const n = diff(d, today()); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
function heatmap(year) {
  const t = today(); const jan1 = `${year}-01-01`, dec31 = `${year}-12-31`;
  const start = addDays(jan1, -((parse(jan1).getDay() + 6) % 7));
  const end = addDays(dec31, 6 - (parse(dec31).getDay() + 6) % 7);
  const weeks = (diff(start, end) + 1) / 7;
  const counts = {}; histSessions().forEach(x => counts[x.date] = (counts[x.date] || 0) + 1);
  let cells = '', months = '', todayCol = weeks;
  for (let w = 0; w < weeks; w++) {
    const wStart = addDays(start, w * 7);
    const first = [...Array(7)].map((_, i) => addDays(wStart, i)).find(d => d.endsWith('-01') && d >= jan1 && d <= dec31);
    months += `<span>${first ? parse(first).toLocaleDateString('en-GB', { month: 'short' }) : ''}</span>`;
    for (let i = 0; i < 7; i++) {
      const d = addDays(wStart, i);
      if (d === t) todayCol = w;
      if (d < jan1 || d > dec31) { cells += '<i class="out"></i>'; continue; }
      if (d > t) { cells += '<i class="future"></i>'; continue; }
      const n = counts[d] || 0;
      cells += `<i class="l${Math.min(n, 4)}${d === t ? ' today' : ''}${d === ui.hmPick ? ' picked' : ''}" data-hm="${d}" title="${fmt(d)}: ${n} logged"></i>`;
    }
  }
  return `<div class="hm-scroll" tabindex="0" role="group" aria-label="Study calendar ${year}" data-scroll-to="${todayCol}"><div class="hm-wrap"><div></div><div class="hm-months">${months}</div>
    <div class="hm-days"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div><div class="hm">${cells}</div></div></div>`;
}
const chevron = open => `<svg class="chev2${open ? ' open' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>`;
// Judul bagian yang bisa dibuka/tutup, status tersimpan di ui.open bersama buku
const foldHead = (id, title, info) => { const open = ui.open.includes(id); return `<div class="fold" data-toggle="${id}" role="button" tabindex="0" aria-expanded="${open}">${chevron(open)}<h2>${title}</h2>${!open && info ? `<span class="small muted">${info}</span>` : ''}</div>`; };
const openFold = id => { if (!ui.open.includes(id)) ui.open.push(id); };
function viewMateri() {
  const t = today(); const cards = cardsFrom(data.sessions); const L = ui.level;
  const mats = data.materials.filter(m => m.level === L);
  if (!mats.length) return `<section class="card"><div class="empty">No books for ${L} yet.<button class="btn sm primary" data-addmat="${L}">＋ Add book to ${L}</button>${!data.materials.length ? '<button class="btn sm" data-defaults>Use default books (Minna + Sou Matome N3)</button>' : ''}</div></section>`;
  const keys = mats.some(m => ui.open.includes(m.id)) ? `<div class="keys"><span><i style="background:var(--m-good)"></i>Good / Mastered</span><span><i style="background:var(--m-mid)"></i>Okay</span><span><i style="background:var(--m-bad)"></i>Forgot / Weak</span><span><i class="nx"></i>Next</span><span><i class="du"></i>Review due</span></div>` : '';
  const last = {}; data.sessions.forEach(x => { if (x.kind === 'bab' && !(last[x.m] > x.date)) last[x.m] = x.date; });
  const card = m => {
    const s = summary(m, cards); const nu = m.archived ? null : nextUnit(m, cards); const open = ui.open.includes(m.id);
    const chips = open ? units(m).map(u => { const c = cards[m.id + ':' + u];
      const cls = c ? mastery(c) + (m.archived ? '' : c.due < t ? ' over' : c.due === t ? ' due' : '') : u === nu ? 'next' : '';
      return `<button class="ch ${cls}" data-log="${m.id}:${u}" title="${uName()} ${u}${c ? ` · ${SCORES[c.score]}${m.archived ? '' : ` · review ${fmt(c.due)}`}` : ''}">${u}</button>`; }).join('') : '';
    return `<section class="card"><div class="row bookhead" data-toggle="${m.id}" role="button" tabindex="0" aria-expanded="${open}"><div class="bookname">${chevron(open)}${esc(m.name)}</div><div class="row" style="gap:8px"><span class="small muted">${s.done}/${m.count}${s.due && !m.archived ? ` · <b style="color:var(--accent)">${s.due} due</b>` : ''}</span></div></div>
      ${stackBar(s, m.count)}<div class="small muted">${last[m.id] ? `Last studied ${agoText(last[m.id])}` : 'Not started'}</div>${open ? `<div class="chapters">${chips}</div><div><button class="btn sm" data-editmat="${m.id}">Edit book</button></div>` : ''}</section>`;
  };
  const old = mats.filter(m => m.archived);
  return keys + mats.filter(m => !m.archived).map(card).join('') + `<div><button class="btn sm" data-addmat="${L}">＋ Add book to ${L}</button></div>`
    + (old.length ? `<div class="sec">Archived</div><p class="note">No reviews or new chapters. Your history is kept.</p>${old.map(card).join('')}` : '');
}
// Tryout disimpan sebagai catatan (kind: 'mock') supaya ikut sync yang sudah ada
const mockTotal = x => SECTIONS(x.level).reduce((n, [k]) => n + (x.scores[k] || 0), 0);
const mockPass = x => mockTotal(x) >= PASS[x.level] && SECTIONS(x.level).every(([k, , , , min]) => (x.scores[k] || 0) >= min);
function mockChart(list, L) {
  const W = 320, H = 120, l = 26, r = 34, t = 12, b = 20, span = diff(list[0].date, list[list.length - 1].date) || 1;
  const x = m => l + diff(list[0].date, m.date) / span * (W - l - r), y = v => t + (1 - v / 180) * (H - t - b);
  const pts = list.map(m => [x(m), y(mockTotal(m)), m]), end = pts[pts.length - 1], day = { day: 'numeric', month: 'short' };
  return `<svg class="mchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Total score per mock test. Pass mark ${PASS[L]} of 180.">
    ${[0, 180].map(v => `<line class="g" x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}"/><text x="${l - 5}" y="${y(v) + 3.5}" text-anchor="end">${v}</text>`).join('')}
    <line class="p" x1="${l}" x2="${W - r}" y1="${y(PASS[L])}" y2="${y(PASS[L])}"/><text x="${l - 5}" y="${y(PASS[L]) + 3.5}" text-anchor="end">${PASS[L]}</text>
    <polyline points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}"/>
    ${pts.map(p => `<circle class="d" cx="${p[0]}" cy="${p[1]}" r="4"/><circle class="hit" cx="${p[0]}" cy="${p[1]}" r="13"><title>${fmt(p[2].date)}: ${mockTotal(p[2])}/180</title></circle>`).join('')}
    <text class="v" x="${end[0] + 8}" y="${end[1] + 4}">${mockTotal(end[2])}</text>
    <text x="${l}" y="${H - 5}">${fmt(list[0].date, day)}</text><text x="${W - r}" y="${H - 5}" text-anchor="end">${fmt(end[2].date, day)}</text></svg>
    <p class="note">Total score per test. Dashed line: pass mark, ${PASS[L]} of 180.</p>`;
}
function mockCard() {
  const L = ui.level, sec = SECTIONS(L), list = data.sessions.filter(x => x.kind === 'mock' && x.level === L).sort((a, b) => a.date.localeCompare(b.date) || a.t - b.t);
  const last = list[list.length - 1];
  const rows = list.slice().reverse().map(x => `<tr><td><button class="linkbtn" data-mock="${x.id}">${fmt(x.date, { day: 'numeric', month: 'short', year: '2-digit' })}</button>${x.name ? `<span class="lnote">${esc(x.name)}</span>` : ''}</td>${sec.map(([k, , , , min]) => { const v = x.scores[k] || 0; return `<td class="${v < min ? 'bad' : ''}">${v < min ? '▾' : ''}${v}</td>`; }).join('')}<td><b>${mockTotal(x)}</b> <span class="pill ${mockPass(x) ? 'ok' : 'bad'}">${mockPass(x) ? 'pass' : 'below'}</span></td></tr>`).join('');
  return `<section class="card mocks"><div class="row">${foldHead('_mock', 'Mock tests', last ? `last ${mockTotal(last)}/180` : '')}<button class="btn sm" data-addmock>＋ Add score</button></div>
    ${!ui.open.includes('_mock') ? '' : `${list.length > 1 ? `<div class="mockgrid"><div>${mockChart(list, L)}</div><div>` : ''}
    ${list.length ? `<table class="mtable"><thead><tr><th>Date</th>${sec.map(([, name, sh, max]) => `<th title="${name}">${sh}<br>/${max}</th>`).join('')}<th>Total<br>/180</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="note">▾ is below the section minimum (${sec.map(([, , sh, , min]) => `${sh} ${min}`).join(', ')}). Tap a date to edit.</p>` : `<div class="muted small">No ${L} mock tests yet. Add a score to see your progress by section.</div>`}${list.length > 1 ? '</div></div>' : ''}`}</section>`;
}
let logQ = ''; // kata yang dicari di catatan
const plain = s => String(s || '').normalize('NFKC').toLowerCase();
function logList() {
  const picked = ui.hmPick, words = plain(logQ).trim(), year = today().slice(0, 4);
  const ss = histSessions().filter(x => (!picked || x.date === picked) && (!words || plain(x.note).includes(words))).sort((a, b) => b.date.localeCompare(a.date) || b.t - a.t);
  const limit = picked ? ss.length : ui.histLimit;
  let list = '', last = null;
  ss.slice(0, limit).forEach(x => {
    if (!picked && x.date !== last) { list += `<div class="lday">${fmt(x.date, { weekday: 'short', day: 'numeric', month: 'short', year: x.date.startsWith(year) ? undefined : 'numeric' })}</div>`; last = x.date; }
    list += `<div class="lrow"><i class="dot" style="background:var(--m-${mastery(x)})"></i><span class="grow">${esc(bookName(mat(x.m)))} · Ch ${x.ch}${x.note ? `<span class="lnote">${esc(x.note)}</span>` : ''}</span><span class="small muted">${SCORES[x.score]}</span></div>`;
  });
  return `<div class="log">${list || `<div class="muted small">${words ? `No ${ui.level} notes match${picked ? ' on this day' : ''}.` : picked ? 'Nothing logged on this day.' : 'No entries yet.'}</div>`}</div>
    ${ss.length > limit ? '<button class="btn" data-more>Show more</button>' : ''}
    ${!picked && !words && ss.length ? '<p class="note">Tip: tap a day in the calendar to see only that day.</p>' : ''}`;
}
function viewRiwayat() {
  const st = streaks(); const t = today(); const cy = parse(t).getFullYear();
  const all = histSessions();
  const minY = levelSessions().reduce((y, x) => Math.min(y, +x.date.slice(0, 4)), cy);
  if (!ui.year || ui.year > cy || ui.year < minY) ui.year = cy;
  const ofLevel = pickedBook() ? ` · all ${ui.level}` : '';
  const picked = ui.hmPick, count = picked ? all.filter(x => x.date === picked).length : all.length;
  return `<section class="card"><div class="row"><h2>Study calendar</h2><div class="yr"><button data-yr="-1" ${ui.year <= minY ? 'disabled' : ''} aria-label="Previous year">‹</button><b>${ui.year}</b><button data-yr="1" ${ui.year >= cy ? 'disabled' : ''} aria-label="Next year">›</button></div></div>${bookPicker()}${heatmap(ui.year)}</section>
  <section class="card"><div class="stats"><div class="stat"><b>🔥 ${st.cur}</b><span>current streak${ofLevel}</span></div><div class="stat"><b>${st.best}</b><span>longest streak${ofLevel}</span></div><div class="stat"><b>${st.totalDays}</b><span>total study days${ofLevel}</span></div></div></section>
  ${mockCard()}
  <section class="card"><div class="row">${foldHead('_log', picked ? fmt(picked, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Study log', `${count} ${count === 1 ? 'entry' : 'entries'}`)}<div class="row" style="gap:10px">${picked ? '<button class="linkbtn" data-unpick>Show all</button>' : ''}<button class="finddate" data-finddate="1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>Find date</button></div></div>
    ${!ui.open.includes('_log') ? '' : `<div class="field"><input id="logq" type="search" placeholder="Search notes" aria-label="Search notes" value="${esc(logQ)}"></div><div id="loglist" class="lwrap">${logList()}</div>`}</section>`;
}

/* ---------- settings ---------- */
let devices = null, devLoading = false;
async function loadDevices() {
  if (devLoading || !Sync.user()) return; devLoading = true;
  const from = Sync; // tur bisa mulai atau selesai selama menunggu
  try { const d = await from.listDevices(); if (from === Sync) devices = d; } catch (e) { if (from === Sync) devices = devices || []; }
  devLoading = false; if (ui.tab === 'settings' && !form) render();
}
const backupLate = () => data.sessions.length > 0 && Date.now() - sync.lastBackup > 30 * 864e5; // disarankan sebulan sekali
function syncLine() {
  const { status, info } = Sync.getStatus();
  if (status === 'syncing') return 'Syncing…';
  if (status === 'offline') return `Offline · last synced ${relTime(sync.lastSync)}`;
  if (status === 'error') return `Sync failed (${esc(info)}) · last synced ${relTime(sync.lastSync)}`;
  return `Synced ${relTime(sync.lastSync)}`;
}
// Panduan di Settings. Kalau fitur berubah, ubah juga teks di sini
const GUIDE = [
  ['Mulai dari sini', [
    'Pilih level di atas (N5–N1). Isi Today, Books, dan History mengikuti level itu.',
    'Buka <b>Books</b>, tekan <b>Add book</b>, lalu isi nama dan jumlah chapter.',
    'Di <b>Today</b>, tekan <b>Add exam date</b> kalau Anda punya target ujian.',
    'Setiap hari: buka <b>Today</b>, kerjakan <b>Due for review</b>, lalu <b>Today’s plan</b>.',
    'Selesai belajar satu chapter, tekan <b>Log</b> atau <b>Review</b>, pilih nilai, lalu <b>Save</b>.']],
  ['Nilai dan jadwal review', [
    '<b>1 Forgot</b> dan <b>2 Weak</b>: diulang besok, dan jaraknya mulai dari awal lagi.',
    '<b>3 Okay</b>: jaraknya tetap.',
    '<b>4 Good</b>: naik ke jarak berikutnya.',
    '<b>5 Mastered</b>: naik dua langkah.',
    'Jarak harinya bisa dilihat dan diganti di <b>Review speed</b>. Kalau diganti, semua jadwal dihitung ulang.',
    'Satu chapter punya satu catatan per hari. Kalau dicatat lagi di hari yang sama, nilainya diperbarui.']],
  ['Today', [
    '<b>Kartu ujian</b>: sisa hari dan kemajuan tiap buku. “2.3 of 8.3” berarti Anda menyelesaikan 2,3 chapter per minggu, padahal perlu 8,3. <b>Finish</b> adalah perkiraan selesai dengan kecepatan sekarang.',
    `<b>Today’s plan</b>: chapter baru untuk hari ini. Biasanya ${MAX_NEW_PER_DAY}, dan naik sampai ${MAX_NEW_EXAM} kalau ujian sudah dekat.`,
    '<b>Due for review</b>: chapter yang perlu diulang, yang terlemah di atas.',
    '<b>Next 7 days</b>: jumlah review minggu depan. Ketuk satu hari untuk melihat daftarnya.']],
  ['Books', [
    'Ketuk nama buku untuk melihat semua chapter. Ketuk nomor chapter untuk mencatat atau melihat riwayatnya.',
    'Warna: hijau bagus, kuning cukup, merah lemah, abu-abu belum dipelajari. Titik biru berarti perlu direview.',
    '<b>Edit book</b>: ganti nama atau jumlah chapter, arsipkan, atau hapus buku.',
    '<b>Archive book</b>: untuk buku yang sudah selesai. Review-nya berhenti, riwayatnya tetap ada.']],
  ['History dan tryout', [
    '<b>Study calendar</b>: makin gelap warnanya, makin banyak yang dipelajari. Ketuk satu hari untuk melihat catatannya.',
    'Tombol di atas kalender memilih satu buku. Kalender dan <b>Study log</b> hanya menampilkan buku itu. Levelnya mengikuti tombol N5–N1.',
    '<b>Current streak</b>: jumlah hari belajar berturut-turut di level ini.',
    '<b>Mock tests</b>: tekan <b>Add score</b> untuk mencatat nilai tryout per bagian dan melihat grafiknya.',
    '<b>Study log</b>: semua catatan. Pakai <b>Search notes</b> untuk mencari kata, atau <b>Find date</b> untuk membuka satu tanggal.']],
  ['Ujian dan libur', [
    'Form ujian menyediakan tanggal JLPT setahun ke depan. Itu perkiraan, jadi cek tanggal resmi di jlpt.jp.',
    'Ikon pensil di kartu ujian mengganti tanggal. Ikon tempat sampah menghapus ujian.',
    '<b>Break</b>: isi tanggal libur. Review mundur sepanjang libur, tidak ada chapter baru, dan streak tetap aman.']],
  ['Sync dan perangkat', [
    'Masuk dengan akun yang sama di semua perangkat supaya datanya sama.',
    'Sync berjalan sendiri setelah ada perubahan. Tekan ikon panah melingkar di atas untuk sync sekarang.',
    'Tanpa internet, catatan tersimpan di perangkat dan dikirim saat online lagi.',
    '<b>Devices</b>: ketuk satu perangkat untuk mengganti namanya.']],
  ...(Native.app ? [['Pengingat dan widget', [
    'Nyalakan di <b>Settings</b>, bagian <b>Reminder</b>, lalu tekan <b>Allow</b> saat Android meminta izin.',
    '<b>Time</b>: jam notifikasi.',
    '<b>Skip when done</b>: tidak ada notifikasi kalau review dan rencana hari ini sudah selesai.',
    'Notifikasi dan widget menghitung review dari semua level. Rencananya mengikuti level dengan ujian terdekat.',
    'Widget: tekan lama layar utama HP, pilih <b>Widgets</b>, cari <b>Nihongo Tracker</b>. Gulir daftarnya, ketuk chapter untuk review.',
    'Tombol <b>Allow</b> atau <b>Fix</b> muncul di bagian Reminder? Tekan, supaya HP tidak menahan notifikasi.']]] : []),
  ['Data aman', [
    '<b>Backup (JSON)</b>: salinan lengkap untuk dipulihkan. Lakukan sebulan sekali dan simpan di Google Drive.',
    '<b>Export CSV</b>: untuk dibuka di Excel atau Google Sheets. File ini tidak bisa dipulihkan.',
    '<b>Restore from backup</b>: bandingkan dulu isinya, baru data diganti.',
    'Salah hapus? Tekan <b>Undo</b> di bawah layar. Waktunya 10 detik, atau 30 detik untuk Reset dan Restore.']],
];
const guide = () => `${demo ? '' : '<div><button class="btn sm primary" data-tour>Mulai tur fitur</button></div>'}<p class="note">Ketuk satu topik untuk membukanya.</p><div class="guide">${GUIDE.map(([t, list], i) => { const id = '_g' + i, open = ui.open.includes(id); return `<div><div class="gtop" data-toggle="${id}" role="button" tabindex="0" aria-expanded="${open}">${chevron(open)}<span>${t}</span></div>${open ? `<ul>${list.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}</div>`; }).join('')}</div>`;
// Pengingat harian, hanya di aplikasi Android. Disimpan per perangkat (ui), tidak ikut sync
const reminder = () => Object.assign({ on: false, time: '19:00', skip: true }, ui.reminder);
let perm = { notif: true, battery: true };
const setReminder = x => { ui.reminder = Object.assign(reminder(), x); save(); };
const swRow = (key, title, sub, on) => `<button class="swrow" role="switch" aria-checked="${on}" data-remind="${key}"><span class="grow"><span class="t">${title}</span><span class="small muted">${sub}</span></span><span class="sw"></span></button>`;
const fixRow = (what, title, sub, label) => `<div class="swrow"><span class="grow"><span class="t">${title}</span><span class="small muted">${sub}</span></span><button class="btn sm" data-fix="${what}">${label}</button></div>`;
function reminderBody() {
  const m = reminder();
  return `<div class="list">${swRow('on', 'Daily reminder', 'One notification a day on this phone', m.on)}
    ${m.on ? `${perm.notif ? '' : fixRow('notif', 'Notifications are off', 'Android is blocking the reminder', 'Allow')}
    ${perm.battery ? '' : fixRow('battery', 'Battery saver is on', 'It can delay or stop the reminder', 'Fix')}
    <div class="swrow"><label class="grow t" for="r-time">Time</label><input id="r-time" type="time" value="${m.time}" required></div>
    ${swRow('skip', 'Skip when done', 'No reminder if reviews and plan are finished', m.skip)}` : ''}</div>
    <p class="note">No reminders during a break.</p>`;
}
function viewSettings() {
  const fold = (id, title, info, body) => `<section class="card">${foldHead('_s' + id, title, info)}${ui.open.includes('_s' + id) ? body : ''}</section>`;
  const u = Sync.user(); const { status } = Sync.getStatus();
  const entries = data.sessions.length;
  const srow = (title, sub, attr) => `<button class="srow" ${attr}><span class="grow"><span class="t">${title}</span><span class="small muted">${sub}</span></span><span class="chev">›</span></button>`;
  const opt = (key, title, desc, label) => `<div class="item"><div class="grow"><div class="t">${title}</div><div class="small muted">${desc}</div></div><button class="btn sm danger" data-reset="${key}">${label}</button></div>`;
  let account;
  if (status === 'unconfigured') account = '<div class="t">Sync is not set up</div><div class="small muted">Add your Firebase settings to firebase-config.js to sync between devices. Your data is saved on this device.</div>';
  else if (u) account = `<div class="row"><div style="min-width:0"><div class="t">${esc(u.email)}</div><div class="small muted">${syncLine()}</div></div><button class="btn" data-sync>Sync</button></div>
    <div><button class="linkbtn danger-t" data-signout>Sign out</button><div class="small muted">Removes data from this device; your data on the server stays safe.</div></div>`;
  else account = `<form class="auth" id="authForm"><div class="small muted">Sign in to sync your phone and laptop. Your data is saved on this device either way.</div>
    <input id="a-email" type="email" autocomplete="email" placeholder="Email" required>
    <input id="a-pw" type="password" autocomplete="current-password" placeholder="Password (min. 6 characters)" required>
    <div class="err" id="a-err" hidden></div>
    <div class="row2"><button class="btn primary" type="submit" data-auth="in">Sign in</button><button class="btn" type="submit" data-auth="up">Create account</button></div>
    <button type="button" class="linkbtn" data-forgot style="align-self:flex-start">Forgot password?</button></form>`;
  let devHtml = '', devCount = 0;
  if (u) {
    if (devices === null) loadDevices();
    const list = (devices || []).slice();
    if (!list.some(d => d.id === sync.deviceId)) list.push({ id: sync.deviceId, name: sync.deviceName, icon: thisDevice()[0], lastSync: sync.lastSync });
    list.sort((a, b) => (b.id === sync.deviceId) - (a.id === sync.deviceId) || b.lastSync - a.lastSync);
    devCount = list.length;
    devHtml = `<div class="list">${list.map(d => `<button class="devrow" data-device="${d.id}"><span class="dev">${d.icon || '💻'}</span><span class="grow"><span class="t">${esc(d.name || 'Device')}${d.id === sync.deviceId ? ' <span class="pill neutral">this device</span>' : ''}</span><span class="small muted" style="display:block">Last synced ${relTime(d.id === sync.deviceId ? sync.lastSync : d.lastSync)}</span></span><span class="chev">›</span></button>`).join('')}</div>`;
  }
  const nextBreak = breaks().find(b => b.to >= today());
  return `<div class="scol">${fold('guide', 'How to use', 'Panduan bahasa Indonesia', guide())}
  ${fold('sync', 'Sync', u ? syncLine() : status === 'unconfigured' ? 'Not set up' : 'Not signed in', account)}
  ${u ? fold('dev', 'Devices', devices === null ? '' : devCount, devHtml) : ''}
  </div><div class="scol">${fold('speed', 'Review speed', speed()[0].toUpperCase() + speed().slice(1), `<div class="seg3">${['slow', 'normal', 'fast'].map(k => `<button data-speed="${k}" aria-pressed="${speed() === k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
    <div class="small muted">Gaps: ${LADDERS[speed()].slice(0, 10).join(' → ')}${LADDERS[speed()].length > 10 ? ' → …' : ''} days. ${{ slow: 'More reviews, stronger memory.', normal: 'Balanced.', fast: 'Fewer reviews, more time for new chapters.' }[speed()]}</div>`)}
  ${fold('break', 'Break', nextBreak ? `${fmt(nextBreak.from)} – ${fmt(nextBreak.to)}` : 'None planned', `<div class="small muted">Going away? Reviews move past the break and your streak is kept.</div>
    ${breaks().filter(b => b.to >= today()).map(b => `<div class="row"><span class="t">${fmt(b.from)} – ${fmt(b.to)}</span><button class="btn sm danger" data-endbreak="${b.id}">${b.from <= today() ? 'End now' : 'Delete'}</button></div>`).join('')}
    <div><button class="btn sm" data-addbreak="1">＋ Add break</button></div>`)}
  ${Native.app ? fold('remind', 'Reminder', !reminder().on ? 'Off' : perm.notif ? reminder().time : '<span class="warn-t">⚠ Blocked</span>', reminderBody()) : ''}
  ${fold('data', 'Data', backupLate() ? '<span class="warn-t">⚠ Back up now</span>' : 'Backup, restore, CSV', `<div class="list">
    ${srow('Export CSV', `${entries} entries · open in Excel or Google Sheets`, 'data-export="csv"')}
    ${srow('Backup (JSON)', backupLate() ? `<span class="warn-t">⚠ ${sync.lastBackup ? `Last backup ${relTime(sync.lastBackup)}` : 'Never backed up'}. Back up now.</span>` : sync.lastBackup ? `Last backup ${relTime(sync.lastBackup)}` : 'Never backed up', 'data-export="json"')}
    ${srow('Restore from backup', 'Choose a backup .json file', 'data-restore')}</div>
    <p class="note">Back up once a month and keep the file in Google Drive.</p>`)}
  ${fold('reset', 'Reset', 'Delete your data', `<div class="list">
    ${opt('progress', 'Reset progress', `Delete all study logs, mock tests and exams${u ? ' on all your devices' : ''}. Your books stay.`, 'Reset')}
    ${opt('all', 'Delete everything', `Start from scratch, books included${u ? ', on all your devices' : ''}.`, 'Delete')}</div>`)}
  </div><div class="ver">Nihongo Tracker ${VERSION}</div>`;
}
function toCSV() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const MOCK = ['lk', 'rd', 'lr', 'li'];
  const rows = data.sessions.slice().sort((a, b) => a.date.localeCompare(b.date)).map(x => {
    if (x.kind === 'mock') return [x.date, x.level, x.name, '', '', '', '', 'mock test', ...MOCK.map(k => x.scores[k]), mockTotal(x), mockPass(x) ? 'pass' : 'below'];
    const m = mat(x.m) || {}; return [x.date, m.level, m.name, x.ch, x.score, SCORES[x.score], x.note, 'study', '', '', '', '', '', ''];
  }).map(r => r.map(q).join(','));
  return '\ufeff' + ['date,level,book,chapter,score,label,note,type,vocab_grammar,reading,language_reading,listening,total,result', ...rows].join('\n');
}
async function saveFile(name, text, type) {
  if (demo) { toast('Di tur ini berkas tidak dibuat.'); return true; }
  if (Native.app) {
    try { await Native.saveDoc(name, text, type); toast('Saved in Documents/Nihongo Tracker.'); return true; } catch (e) { toast('File not saved.'); return false; }
  }
  const file = new File([text], name, { type });
  try { if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/.test(navigator.userAgent)) { await navigator.share({ files: [file], title: name }); return true; } }
  catch (e) { if (e.name === 'AbortError') return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return true;
}

/* ---------- modals ---------- */
let form = null;
const sameDay = (m, ch, date) => data.sessions.find(x => x.kind === 'bab' && x.m === m && x.ch === ch && x.date === date);
function prefill() { const x = sameDay(form.m, form.ch, form.date); if (x) { form.score = x.score; form.note = x.note || ''; } }
let opener = null; // selector tombol pembuka, supaya fokus kembali ke sana
const keyOf = a => { const k = a && [...a.attributes].find(x => x.name.startsWith('data-') && x.value); return a && a.id ? '#' + CSS.escape(a.id) : k ? `button[${k.name}="${CSS.escape(k.value)}"]` : null; };
const formState = () => JSON.stringify([form.score, ...[...document.querySelectorAll('#f input, #f textarea')].map(x => x.value)]);
const focusOn = s => { const x = s && document.querySelector(s); if (x) x.focus({ preventScroll: true }); return !!x; };
function renderModal() {
  const el = document.getElementById('modal'), had = !!el.innerHTML, active = keyOf(document.activeElement);
  document.querySelectorAll('body > :not(#modal):not(#tour):not(#toast):not(script)').forEach(x => x.inert = !!form);
  if (!form) {
    el.innerHTML = '';
    if (had) setTimeout(() => { if (!form && document.activeElement === document.body) focusOn(opener) || focusOn('#tabs [aria-current=page]'); });
    return;
  }
  const head = title => `<div class="row"><h3>${title}</h3><button type="button" class="btn sm" data-close>Close</button></div>`;
  const wrap = (label, inner) => `<div class="overlay" data-close><form class="sheet${form._shown ? ' noanim' : ''}" id="f" role="dialog" aria-modal="${!demo}" tabindex="-1" aria-label="${label}">${inner}</form></div>`;
  if (form.kind === 'log') {
    const m = mat(form.m); if (!m) { form = null; el.innerHTML = ''; return; }
    const same = sameDay(form.m, form.ch, form.date);
    const prior = cardsFrom(data.sessions.filter(s => s.date <= form.date && s !== same))[form.m + ':' + form.ch];
    const nc = form.score && nextCard(prior, form.score, form.date);
    const hist = data.sessions.filter(s => s.kind === 'bab' && s.m === form.m && s.ch === form.ch).sort((a, b) => b.date.localeCompare(a.date));
    el.innerHTML = wrap('Log study', `${head(`${esc(m.name)}<br><span style="color:var(--accent)">${uName()} ${form.ch}</span>`)}
      ${hist.length ? `<div class="hist"><div class="hlist">${hist.map(s => `<span><i class="dot" style="background:var(--m-${mastery(s)})"></i> ${fmt(s.date, { day: 'numeric', month: 'short', year: 'numeric' })} · ${SCORES[s.score]}${s.note ? ` · <span class="muted">${esc(s.note)}</span>` : ''}<button type="button" class="x" data-delsess="${s.id}" aria-label="Delete this entry">×</button></span>`).join('')}</div></div>` : '<div class="src">Not studied yet</div>'}
      <div class="field"><label for="f-d">Date</label><input id="f-d" type="date" value="${form.date}" max="${today()}"></div>
      <div class="field"><label id="f-sl">How well do you know it?</label><div class="scores" role="group" aria-labelledby="f-sl">${[1, 2, 3, 4, 5].map(s => `<button type="button" data-score="${s}" aria-pressed="${s === form.score}"><b>${s}</b><span>${SCORES[s]}</span></button>`).join('')}</div></div>
      <div class="field"><label for="f-n">Note (optional)</label><textarea id="f-n" rows="2" placeholder="e.g. mixing up ～わけだ vs ～はずだ">${esc(form.note)}</textarea></div>
      <div class="preview">${prior ? `Review #${prior.reps} for this chapter.` : 'First time studying this.'}<br>${mat(form.m).archived ? 'This book is archived, so no review is planned.' : nc ? `Next review: <b>${fmt(nc.due, { weekday: 'long', day: 'numeric', month: 'long' })}</b> (${rel(diff(today(), nc.due))})` : 'Choose a score to see the next review date.'}</div>
      <div class="err" id="f-err" role="alert" hidden>Choose how well you know it first.</div>
      ${same ? `<p class="note">Already logged on this day (${SCORES[same.score]}). Saving will update it.</p>` : ''}
      <button class="btn primary" type="submit">${same ? 'Update' : 'Save'}</button>`);
  } else if (form.kind === 'mat') {
    el.innerHTML = wrap(form.id ? 'Edit book' : 'Add book', `${head(form.id ? 'Edit book' : `Add ${form.level} book`)}
      <div class="field"><label for="m-n">Book name</label><input id="m-n" placeholder="e.g. Sou Matome N2 Kanji" value="${esc(form.name)}" required></div>
      <div class="two"><div class="field"><label for="m-s">First chapter</label><input id="m-s" type="number" min="1" value="${form.start || 1}"></div>
      <div class="field"><label for="m-c">Number of chapters</label><input id="m-c" type="number" min="1" max="300" value="${form.count || 25}"></div></div>
      <div class="err" id="m-err" role="alert" hidden></div>
      <button class="btn primary" type="submit">${form.id ? 'Save' : 'Add'}</button>
      ${form.id ? `<button type="button" class="btn" data-archive="${form.id}">${mat(form.id).archived ? 'Unarchive book' : 'Archive book'}</button><button type="button" class="btn danger" data-delmat="${form.id}">Delete book</button>` : ''}`);
  } else if (form.kind === 'exam') {
    const t = today(); const y = parse(t).getFullYear();
    // JLPT biasanya Minggu pertama Juli dan Desember; tampilkan yang jatuh dalam setahun ke depan
    const sug = [firstSunday(y, 6), firstSunday(y, 11), firstSunday(y + 1, 6), firstSunday(y + 1, 11)].filter(d => d >= t && diff(t, d) <= 366), val = form.date || sug[0];
    el.innerHTML = wrap(form.id ? 'Edit exam' : 'Add exam', `${head(`${form.id ? 'Edit' : 'Add'} ${form.level} exam`)}
      <div class="field"><span class="flabel" id="e-q">JLPT in the next year</span><div class="picks" role="group" aria-labelledby="e-q">${sug.map(d => `<button type="button" data-examdate="${d}" aria-pressed="${d === val}"><b>${fmt(d, { day: 'numeric', month: 'short', year: 'numeric' })}</b><span>${rel(diff(t, d))}</span></button>`).join('')}</div>
        <p class="note">Expected dates: first Sunday of July and December. Check the official date at jlpt.jp.</p></div>
      <div class="field"><label for="e-d">Date</label><input id="e-d" type="date" value="${val}" min="${t}" required></div>
      <button class="btn primary" type="submit">${form.id ? 'Save' : 'Add'}</button>`);
  } else if (form.kind === 'break') {
    el.innerHTML = wrap('Add break', `${head('Add break')}
      <div class="two"><div class="field"><label for="b-f">First day</label><input id="b-f" type="date" value="${form.from}" min="${today()}" required></div>
      <div class="field"><label for="b-t">Last day</label><input id="b-t" type="date" value="${form.to}" min="${today()}" required></div></div>
      <div class="err" id="b-err" role="alert" hidden></div>
      <button class="btn primary" type="submit">Save</button>`);
  } else if (form.kind === 'restore') {
    const { d } = form, keep = new Set(d.sessions.map(x => x.id)), books = new Set(d.materials.map(x => x.id));
    const lost = data.sessions.filter(x => !keep.has(x.id)).length, lostB = data.materials.filter(x => !books.has(x.id)).length;
    const last = l => l.length ? fmt(l.reduce((m, x) => x.date > m ? x.date : m, ''), { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
    const kind = (l, k) => l.filter(x => x.kind === k), made = new Date(d.exported);
    const rows = [['Books', x => x.materials.length], ['Study logs', x => kind(x.sessions, 'bab').length], ['Mock tests', x => kind(x.sessions, 'mock').length], ['Exams', x => (x.exams || []).length], ['Last entry', x => last(x.sessions.filter(y => y.kind === 'bab' || y.kind === 'mock'))]];
    const gone = [lost && `${lost} ${lost === 1 ? 'entry' : 'entries'}`, lostB && `${lostB} ${lostB === 1 ? 'book' : 'books'}`].filter(Boolean).join(' and ');
    el.innerHTML = wrap('Restore backup', `${head('Restore this backup?')}
      <div class="small muted">Backup made ${isNaN(made) ? 'on an unknown date' : fmt(ymd(made), { day: 'numeric', month: 'short', year: 'numeric' })}</div>
      <table class="cmp"><thead><tr><td></td><th scope="col">Now</th><th scope="col">Backup</th></tr></thead><tbody>${rows.map(([n, f]) => `<tr><th scope="row">${n}</th><td>${f(data)}</td><td>${f(d)}</td></tr>`).join('')}</tbody></table>
      <p class="note">${gone ? `<b class="bad">${gone} on this device ${lost + lostB === 1 ? 'is' : 'are'} not in the backup and will be deleted.</b> ` : ''}The backup replaces your current data${Sync.user() ? ' on all your devices' : ''}.</p>
      <button class="btn primary" type="submit">Restore</button>`);
  } else if (form.kind === 'find') {
    el.innerHTML = wrap('Find date', `${head('Find date')}
      <div class="field"><label for="d-find">Date</label><input id="d-find" type="date" value="${form.date}" max="${today()}" required></div>
      <button class="btn primary" type="submit">Show this day</button>`);
  } else if (form.kind === 'mock') {
    el.innerHTML = wrap('Mock test', `${head(`${form.level} mock test`)}
      <div class="two"><div class="field"><label for="k-d">Date</label><input id="k-d" type="date" value="${form.date}" max="${today()}" required></div>
      <div class="field"><label for="k-n">Name (optional)</label><input id="k-n" maxlength="40" placeholder="e.g. Official 2018" value="${esc(form.name)}"></div></div>
      ${SECTIONS(form.level).map(([k, name, , max, min]) => `<div class="field"><label for="k-${k}">${name} (0–${max}, minimum ${min})</label><input id="k-${k}" type="number" inputmode="numeric" min="0" max="${max}" step="1" value="${form.scores[k] ?? ''}" required></div>`).join('')}
      <p class="note">To pass ${form.level}: ${PASS[form.level]} of 180 in total, and every section at or above its minimum.</p>
      <button class="btn primary" type="submit">Save</button>
      ${form.id ? '<button type="button" class="btn danger" data-delmock>Delete this test</button>' : ''}`);
  } else if (form.kind === 'device') {
    const isMe = form.id === sync.deviceId;
    el.innerHTML = wrap('Device', `${head('Device')}
      <div class="field"><label for="d-n">Name</label><input id="d-n" value="${esc(form.name)}" maxlength="40" required></div>
      <button class="btn primary" type="submit">Save name</button>
      ${isMe ? '<p class="note">This is the device you are using now.</p>' : '<button type="button" class="btn danger" data-rmdevice>Remove from list</button><p class="note">Removing only hides it here. If that device syncs again, it shows up again.</p>'}`);
  }
  if (!form._shown) { opener = active; form._init = formState(); focusOn('#f'); } else focusOn(active) || focusOn('#f');
  form._shown = true; tourMark();
}

/* ---------- render ---------- */
function render() {
  if (!LEVELS.includes(ui.level)) ui.level = activeLevel() || 'N5';
  if (!['today', 'materi', 'riwayat', 'settings'].includes(ui.tab)) ui.tab = 'today';
  const lv = document.getElementById('levels');
  lv.innerHTML = LEVELS.map(L => `<button class="chip" data-level="${L}" aria-pressed="${ui.level === L}">${L}</button>`).join('');
  lv.hidden = ui.tab === 'settings';
  document.querySelectorAll('#tabs button, header [data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === ui.tab ? 'page' : 'false'));
  document.documentElement.classList.toggle('rail', !!ui.rail);
  const side = document.querySelector('.sidebtn'); side.setAttribute('aria-expanded', !ui.rail); side.title = ui.rail ? 'Open menu' : 'Close menu';
  document.querySelectorAll('#tabs button').forEach(b => b.title = ui.rail ? b.textContent.trim() : '');
  const gear = document.querySelector('header [data-tab=settings]'), late = backupLate();
  gear.classList.toggle('alert', late); gear.setAttribute('aria-label', late ? 'Settings, backup needed' : 'Settings');
  const v = document.getElementById('view');
  const keepAuth = ui.tab === 'settings' && document.getElementById('a-email') ? [document.getElementById('a-email').value, document.getElementById('a-pw').value] : null;
  v.innerHTML = { today: viewToday, materi: viewMateri, riwayat: viewRiwayat, settings: viewSettings }[ui.tab]();
  v.className = 'col gutter view-' + ui.tab;
  if (keepAuth && document.getElementById('a-email')) { document.getElementById('a-email').value = keepAuth[0]; document.getElementById('a-pw').value = keepAuth[1]; }
  const chosen = document.querySelector('.bookpick [aria-pressed="true"]');
  if (chosen) chosen.parentNode.scrollLeft = chosen.offsetLeft - chosen.parentNode.offsetLeft - 40;
  document.querySelectorAll('[data-scroll-to]').forEach(e => e.scrollLeft = +e.dataset.scrollTo * 15 - e.clientWidth + 90);
  tourMark();
}
function toast(msg, undo, ms = undo ? 10000 : 3000) {
  const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false;
  if (undo) { const u = document.createElement('button'); u.textContent = 'Undo'; u.addEventListener('click', () => { t.hidden = true; undo(); }, { once: true }); t.append(u); }
  clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, ms);
}
const hideToast = () => { document.getElementById('toast').hidden = true; };
function openLog(key) { const [m, ch] = key.split(':'); form = { kind: 'log', m, ch: +ch, date: today(), score: null, note: '' }; prefill(); renderModal(); }
const markExamPick = () => document.querySelectorAll('[data-examdate]').forEach(x => x.setAttribute('aria-pressed', x.dataset.examdate === document.getElementById('e-d').value));
function closeModal() { form = null; renderModal(); }
// Ketuk di luar form atau Escape: jangan buang isian yang belum disimpan
function dismissModal() { if (formState() === form._init) closeModal(); else toast('Not saved yet. Tap Save, or Close to discard.'); }
function armed(b, label) { if (b.dataset.armed) return true; b.dataset.armed = 1; b.textContent = label; return false; }
function setSpin(on) { document.querySelectorAll('[data-sync]').forEach(b => b.classList.toggle('spin', on)); }

/* ---------- tur ---------- */
const tour = { steps: Tour.steps(Native.app), at: 0 };
const tourSee = s => { const x = document.querySelector(s); return x && x.getClientRects().length ? x : null; };
function tourMark() {
  if (!demo) return;
  document.querySelectorAll('.tour-on').forEach(x => x.classList.remove('tour-on'));
  const s = tour.steps[tour.at].el, x = s && tourSee(s); if (x) x.classList.add('tour-on');
}
function tourFill() { data = Tour.sample(today(), addDays); Object.assign(sync, { lastBackup: 0, lastSync: Date.now() }); }
function tourStart() {
  hideToast(); // Undo dari data asli tidak boleh ditekan di data contoh, dan sebaliknya di tourEnd
  demo = { data, sync, ui }; sync = { deviceId: sync.deviceId, deviceName: sync.deviceName, dirty: [], tomb: [] }; ui = { ...ui, reminder: null };
  Sync = Tour.demoSync(() => { tourFill(); devices = null; render(); }); devices = null;
  tourFill(); document.documentElement.classList.add('touring'); document.getElementById('tour').hidden = false;
  tourGo(0); focusOn('#tour h3');
}
function tourGo(n) {
  if (n >= tour.steps.length) return tourEnd();
  const dir = n < tour.at ? -1 : 1, x = tour.steps[n]; tour.at = n;
  const show = () => {
    hideToast(); form = null; renderModal(); dueAll = false; logQ = ''; bookPick = null;
    ui = { ...ui, tab: x.tab || 'today', level: 'N3', open: x.open || [], hmPick: null, fcPick: null, year: null, histLimit: 15 }; render();
    const b = x.press && tourSee(x.press); if (b) b.click();
    return !x.el || tourSee(x.el);
  };
  // yang dijelaskan sudah terhapus saat mencoba: isi ulang data contoh. Tetap tidak ada (menu samping di HP): lewati
  if (!show()) { tourFill(); if (!Sync.user()) Sync.signIn(); if (!show()) return tourGo(n + dir); }
  document.getElementById('tour').innerHTML = `<div class="tcol"><div class="row"><span class="small muted">${x.s} · ${n + 1}/${tour.steps.length}</span><button class="linkbtn" data-tourend>Lewati</button></div>
    <div class="ttext"><h3 tabindex="-1">${x.t}</h3><p>${x.x}</p>${x.go ? `<p class="ttry" role="status"><b>Coba:</b> ${x.go[1]}</p>` : ''}</div>
    <div class="row"><button class="btn" data-tourgo="-1" ${n ? '' : 'disabled'}>Kembali</button><button class="btn primary" data-tourgo="1">${n + 1 < tour.steps.length ? 'Lanjut' : 'Selesai'}</button></div></div>`;
  tourSize(); scrollTo(0, 0); const el = x.el && tourSee(x.el); if (el) el.scrollIntoView({ block: 'nearest' });
}
function tourEnd() {
  hideToast(); form = null; renderModal();
  ({ data, sync, ui } = demo); demo = null; Sync = Live; ui.tour = 1;
  devices = null; dueAll = false; logQ = ''; bookPick = null; refreshPerm();
  document.documentElement.classList.remove('touring'); document.getElementById('tour').hidden = true;
  document.querySelectorAll('.tour-on').forEach(x => x.classList.remove('tour-on'));
  commit(); scrollTo(0, 0); focusOn('#tabs [aria-current=page]');
}
const tourSize = () => document.documentElement.style.setProperty('--tour', document.getElementById('tour').offsetHeight + 'px');
new ResizeObserver(tourSize).observe(document.getElementById('tour'));
['click', 'input'].forEach(k => document.addEventListener(k, e => {
  const x = demo && tour.steps[tour.at];
  if (x && x.go && e.isTrusted && e.target.closest(x.go[0])) { const p = document.querySelector('.ttry'); if (!p.classList.contains('ok')) { p.classList.add('ok'); p.insertAdjacentText('beforeend', ' ✓'); } }
}, true));

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const q = s => e.target.closest(s); let b;
  if (q('[data-tour]')) tourStart();
  else if (q('[data-tourend]')) { tourEnd(); toast('Tur bisa dibuka lagi di Settings → How to use.'); }
  else if ((b = q('[data-tourgo]'))) { const n = +b.dataset.tourgo; tourGo(tour.at + n); if (demo) focusOn(`[data-tourgo="${n}"]:enabled`) || focusOn('[data-tourgo="1"]'); }
  else if (q('.sidebtn')) { ui.rail = !ui.rail; save(); render(); }
  else if ((b = q('[data-tab]'))) { ui.tab = b.dataset.tab; dueAll = false; logQ = ''; ui.hmPick = bookPick = null; ui.histLimit = 15; if (ui.tab === 'settings') devices = null; save(); render(); scrollTo(0, 0); }
  else if ((b = q('[data-level]'))) { ui.level = b.dataset.level; dueAll = false; ui.fcPick = bookPick = null; save(); render(); }
  else if ((b = q('[data-log]'))) openLog(b.dataset.log);
  else if (q('[data-sync]')) {
    if (!Sync.configured()) { toast('Sync is not set up yet.'); return; }
    if (!Sync.user()) { ui.tab = 'settings'; render(); toast('Sign in to sync your devices.'); return; }
    const ok = await Sync.syncNow(); devices = null; render(); toast(ok ? 'Synced ✓' : 'Sync failed. Check your connection.');
  }
  else if ((b = q('[data-signout]'))) {
    if (!armed(b, 'Tap again to sign out')) return;
    await Sync.signOut();
    data = blank(); const keepId = sync.deviceId, keepName = sync.deviceName;
    sync = { deviceId: keepId, deviceName: keepName, lastPull: 0, lastSync: 0, lastBackup: 0, dirty: [], tomb: [], dirtyMeta: false, first: true };
    devices = null; save(); render(); toast('Signed out');
  }
  else if (q('[data-forgot]')) {
    const email = document.getElementById('a-email').value.trim(); const err = document.getElementById('a-err');
    if (!email) { err.hidden = false; err.textContent = 'Type your email first, then tap "Forgot password?".'; return; }
    try { await Sync.resetPassword(email); toast('Password reset email sent.'); } catch (er) { err.hidden = false; err.textContent = Sync.authMessage(er); }
  }
  else if ((b = q('[data-device]'))) { const d = (devices || []).find(x => x.id === b.dataset.device) || { id: sync.deviceId, name: sync.deviceName }; form = { kind: 'device', id: d.id, name: d.name || '' }; renderModal(); }
  else if ((b = q('[data-rmdevice]'))) { if (!armed(b, 'Tap again to remove')) return; try { await Sync.removeDevice(form.id); devices = (devices || []).filter(x => x.id !== form.id); closeModal(); render(); toast('Device removed'); } catch (er) { toast('Could not remove. Check your connection.'); } }
  else if ((b = q('[data-export]'))) {
    if (b.dataset.export === 'csv') await saveFile(`nihongo-tracker-${today()}.csv`, toCSV(), 'text/csv');
    else { const ok = await saveFile(`nihongo-tracker-backup-${today()}.json`, JSON.stringify({ app: 'nihongo-tracker', version: 1, exported: new Date().toISOString(), materials: data.materials, sessions: data.sessions, exams: data.exams, settings: data.settings }, null, 1), 'application/json'); if (ok) { sync.lastBackup = Date.now(); save(); render(); } }
  }
  else if (q('[data-restore]') && demo) { const d = Tour.sample(today(), addDays); d.sessions.splice(-8); form = { kind: 'restore', d: { ...d, exported: Date.now() - 7 * 864e5 } }; renderModal(); }
  else if (q('[data-restore]')) document.getElementById('restoreFile').click();
  else if ((b = q('[data-fix]'))) askPerm(b.dataset.fix);
  else if ((b = q('[data-remind]'))) {
    const k = b.dataset.remind, on = !reminder()[k];
    setReminder({ [k]: on }); render(); document.querySelector(`[data-remind="${k}"]`).focus();
    if (k === 'on' && on && !perm.notif && !demo) askPerm('notif');
  }
  else if ((b = q('[data-reset]'))) {
    if (!armed(b, 'Sure? Tap again')) return;
    const old = snapshot(); dropSessions(data.sessions);
    data.exams = []; if (b.dataset.reset === 'all') { data.materials = []; setBreaks([]); }
    touchMeta(); commit();
    toast(b.dataset.reset === 'all' ? 'Everything deleted' : 'Progress reset', () => {
      const ids = new Set(old.sessions.map(s => s.id)); // catatan yang masuk setelah reset tetap disimpan
      replaceData({ ...old, sessions: [...old.sessions, ...data.sessions.filter(s => !ids.has(s.id))] }); commit(); toast('Data is back');
    }, 30000);
  }
  else if (q('[data-defaults]')) { const ids = new Set(data.materials.map(m => m.id)); data.materials.push(...defaultMaterials().filter(m => !ids.has(m.id))); touchMeta(); commit(); }
  else if ((b = q('[data-editmat]'))) { const m = mat(b.dataset.editmat); form = { kind: 'mat', id: m.id, level: m.level, name: m.name, start: m.start, count: m.count }; renderModal(); }
  else if ((b = q('[data-archive]'))) {
    const id = b.dataset.archive, set = on => { const m = mat(id); if (!m) return; if (on) m.archived = true; else delete m.archived; touchMeta(); commit(); };
    const on = !mat(id).archived; closeModal(); set(on); toast(on ? 'Book archived' : 'Book is active again', () => set(!on));
  }
  else if ((b = q('[data-delmat]'))) {
    if (!armed(b, 'Tap again to delete this book and its logs')) return;
    const id = b.dataset.delmat, at = data.materials.findIndex(m => m.id === id), book = data.materials[at], logs = data.sessions.filter(s => s.m === id);
    closeModal(); data.materials = data.materials.filter(m => m.id !== id); dropSessions(logs);
    touchMeta(); commit(); toast('Book deleted', () => {
      data.materials.splice(at, 0, book); restoreSessions(logs);
      touchMeta(); commit(); toast('Book restored');
    });
  }
  else if ((b = q('[data-delsess]'))) { if (!armed(b, 'Delete?')) return; 
    const x = data.sessions.find(s => s.id === b.dataset.delsess), redraw = () => { save(); if (form && form.kind === 'log') { prefill(); renderModal(); form._init = formState(); } render(); Sync.schedule(); };
    dropSessions([x]); form.score = null; form.note = ''; redraw();
    toast('Entry deleted', () => { restoreSessions([x]); redraw(); });
  }
  else if ((b = q('[data-bookpick]'))) {
    const sc = document.querySelector('.hm-scroll').scrollLeft; bookPick = b.dataset.bookpick || null; ui.histLimit = 15; render();
    document.querySelector('.hm-scroll').scrollLeft = sc; document.querySelector(`[data-bookpick="${bookPick || ''}"]`).focus({ preventScroll: true });
  }
  else if ((b = q('[data-hm]'))) { const sc = document.querySelector('.hm-scroll').scrollLeft; ui.hmPick = ui.hmPick === b.dataset.hm ? null : b.dataset.hm; if (ui.hmPick) openFold('_log'); render(); document.querySelector('.hm-scroll').scrollLeft = sc; }
  else if ((b = q('[data-speed]'))) { data.settings = Object.assign({}, data.settings, { speed: b.dataset.speed }); touchMeta(); commit(); toast(`Review speed: ${b.dataset.speed}. Schedules updated.`); }
  else if ((b = q('[data-toggle]'))) { const id = b.dataset.toggle; ui.open = ui.open.includes(id) ? ui.open.filter(x => x !== id) : [...ui.open, id]; save(); render(); }
  else if ((b = q('[data-fcday]'))) { ui.fcPick = ui.fcPick === b.dataset.fcday ? null : b.dataset.fcday; render(); }
  else if (q('[data-addbreak]')) { form = { kind: 'break', from: today(), to: addDays(today(), 6) }; renderModal(); }
  else if ((b = q('[data-endbreak]'))) {
    const old = breaks(), t = today(), x = old.find(y => y.id === b.dataset.endbreak); if (!x) return;
    // libur yang sedang berjalan: hari yang sudah lewat tetap dihitung libur
    setBreaks(old.filter(y => y !== x).concat(x.from < t ? [{ ...x, to: addDays(t, -1) }] : [])); commit();
    toast(x.from <= t ? 'Break ended' : 'Break deleted', () => { setBreaks([...old]); commit(); });
  }
  else if (q('[data-finddate]')) { form = { kind: 'find', date: ui.hmPick || today() }; renderModal(); }
  else if (q('[data-unpick]')) { ui.hmPick = null; render(); }
  else if ((b = q('[data-yr]'))) { ui.year += +b.dataset.yr; ui.hmPick = null; render(); }
  else if (q('[data-dueall]')) { dueAll = true; render(); }
  else if (q('[data-more]')) { ui.histLimit += 30; render(); }
  else if ((b = q('[data-addmat]'))) { form = { kind: 'mat', level: b.dataset.addmat }; renderModal(); }
  else if (q('[data-addmock]')) { form = { kind: 'mock', level: ui.level, date: today(), name: '', scores: {} }; renderModal(); }
  else if ((b = q('[data-mock]'))) { const x = data.sessions.find(s => s.id === b.dataset.mock); form = { kind: 'mock', id: x.id, level: x.level, date: x.date, name: x.name, scores: x.scores }; renderModal(); }
  else if ((b = q('[data-delmock]'))) { if (!armed(b, 'Tap again to delete')) return; const x = data.sessions.find(s => s.id === form.id); dropSessions([x]); closeModal(); commit(); toast('Test deleted', () => { restoreSessions([x]); commit(); }); }
  else if ((b = q('[data-editexam]'))) { const x = data.exams.find(e => e.id === b.dataset.editexam); form = { kind: 'exam', id: x.id, level: x.level, date: x.date }; renderModal(); }
  else if ((b = q('[data-examdate]'))) { document.getElementById('e-d').value = b.dataset.examdate; markExamPick(); }
  else if (q('[data-addexam]')) { form = { kind: 'exam', level: ui.level }; renderModal(); }
  else if ((b = q('[data-delexam]'))) { if (!armed(b, 'Tap again to delete')) return; const x = data.exams.find(e => e.id === b.dataset.delexam); data.exams = data.exams.filter(e => e !== x); touchMeta(); commit(); toast('Exam deleted', () => { data.exams.push(x); touchMeta(); commit(); }); }
  else if ((b = q('[data-score]'))) { form.score = +b.dataset.score; form.note = document.getElementById('f-n').value; renderModal(); }
  else if (e.target.matches('.overlay')) dismissModal();
  else if (e.target.matches('[data-close]')) closeModal();
});
document.addEventListener('change', e => {
  if (e.target.id === 'r-time') { if (e.target.value) setReminder({ time: e.target.value }); else e.target.value = reminder().time; return; }
  if (e.target.id === 'restoreFile' && e.target.files[0]) {
    const r = new FileReader();
    r.onload = () => {
      try {
        form = { kind: 'restore', d: readBackup(r.result) }; renderModal();
      } catch (er) { toast('This file is not a valid backup.'); }
      e.target.value = '';
    };
    r.readAsText(e.target.files[0]); return;
  }
  if (!form || form.kind !== 'log' || e.target.id !== 'f-d') return;
  form.note = document.getElementById('f-n').value; form.date = e.target.value || today(); prefill(); renderModal();
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'authForm') {
    const mode = (e.submitter && e.submitter.dataset.auth) || 'in';
    const email = document.getElementById('a-email').value.trim(), pw = document.getElementById('a-pw').value, err = document.getElementById('a-err');
    err.hidden = true;
    try { if (mode === 'up') await Sync.signUp(email, pw); else await Sync.signIn(email, pw); toast('Signed in ✓'); }
    catch (er) { err.hidden = false; err.textContent = Sync.authMessage(er); }
    return;
  }
  if (!form) return;
  if (form.kind === 'log') {
    if (!form.score) { const err = document.getElementById('f-err'); err.hidden = false; err.scrollIntoView({ block: 'nearest' }); return; }
    const note = document.getElementById('f-n').value.trim();
    let s = sameDay(form.m, form.ch, form.date); // 1 chapter = maksimal 1 catatan per hari
    if (s) { s.score = form.score; s.note = note; }
    else { s = { id: uid(), t: Date.now(), kind: 'bab', date: form.date, m: form.m, ch: form.ch, score: form.score, note }; data.sessions.push(s); }
    touchSessions([s]);
    const c = cardsFrom(data.sessions)[s.m + ':' + s.ch];
    toast(mat(s.m).archived ? 'Saved' : `Saved. Next review of ${uName()} ${s.ch}: ${fmt(c.due)} (${rel(diff(today(), c.due))})`);
  } else if (form.kind === 'mat') {
    const name = document.getElementById('m-n').value.trim(); if (!name) { document.getElementById('m-n').focus(); return; }
    const start = Math.max(1, +document.getElementById('m-s').value || 1), count = Math.min(300, Math.max(1, +document.getElementById('m-c').value || 1));
    if (form.id) {
      // jangan sampai chapter yang sudah punya catatan keluar dari buku
      const chs = data.sessions.filter(s => s.kind === 'bab' && s.m === form.id).map(s => s.ch), lo = Math.min(...chs), hi = Math.max(...chs);
      if (chs.length && (lo < start || hi > start + count - 1)) {
        const err = document.getElementById('m-err'); err.hidden = false;
        err.textContent = `You already logged chapters ${lo}–${hi}. The book must still include them.`; return;
      }
      const m = mat(form.id); if (m) Object.assign(m, { name, start, count });
    } else data.materials.push({ id: uid(), level: form.level, name, start, count });
    touchMeta(); toast(form.id ? 'Book saved' : 'Book added');
  } else if (form.kind === 'exam') {
    const date = document.getElementById('e-d').value; if (!date) return;
    const x = data.exams.find(e => e.id === form.id);
    if (x) x.date = date;
    else {
      data.exams = data.exams.filter(x => !(x.level === form.level && x.date >= today()));
      data.exams.push({ id: uid(), level: form.level, date, name: `JLPT ${form.level}` });
    }
    touchMeta(); toast(x ? 'Exam date saved' : 'Exam added');
  } else if (form.kind === 'break') {
    const from = document.getElementById('b-f').value, to = document.getElementById('b-t').value;
    const bad = to < from ? 'The last day must be on or after the first day.' : breaks().some(b => b.from <= to && from <= b.to) ? 'You already have a break on these days.' : '';
    if (bad) { const err = document.getElementById('b-err'); err.hidden = false; err.textContent = bad; return; }
    setBreaks([...breaks(), { id: uid(), from, to }]); toast('Break added. Reviews moved.');
  } else if (form.kind === 'restore') {
    const old = snapshot(); replaceData(form.d);
    toast('Backup restored', () => { replaceData(old); commit(); toast('Restore undone'); }, 30000);
  } else if (form.kind === 'find') {
    ui.hmPick = document.getElementById('d-find').value; ui.year = +ui.hmPick.slice(0, 4); openFold('_log');
  } else if (form.kind === 'mock') {
    const scores = {}; SECTIONS(form.level).forEach(([k]) => scores[k] = +document.getElementById('k-' + k).value);
    let s = data.sessions.find(x => x.id === form.id);
    if (!s) { s = { id: uid(), t: Date.now(), kind: 'mock', level: form.level }; data.sessions.push(s); }
    Object.assign(s, { date: document.getElementById('k-d').value, name: document.getElementById('k-n').value.trim(), scores });
    touchSessions([s]); toast(`Saved. Total ${mockTotal(s)}/180.`);
  } else if (form.kind === 'device') {
    const name = document.getElementById('d-n').value.trim(); if (!name) return;
    if (form.id === sync.deviceId) sync.deviceName = name;
    try { await Sync.renameDevice(form.id, name); devices = (devices || []).map(x => x.id === form.id ? { ...x, name } : x); toast('Name saved'); }
    catch (er) { toast(form.id === sync.deviceId ? 'Name saved. It will update on the next sync.' : 'Could not save. Check your connection.'); }
  } else return;
  form = null; renderModal(); commit();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && form) dismissModal();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-toggle]')) { e.preventDefault(); e.target.click(); }
});
// Saat aplikasi dibuka lagi: segarkan tanggal dan sync
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (!typing()) render(); if (Sync.user() && Date.now() - sync.lastSync > 60e3) Sync.schedule(300); });
window.addEventListener('online', () => Live.schedule(500));

// Hanya daftar yang digambar ulang, supaya papan ketik Jepang (IME) tidak terputus
document.addEventListener('input', e => { if (e.target.id === 'e-d') markExamPick(); if (e.target.id === 'logq') { logQ = e.target.value; ui.histLimit = 15; document.getElementById('loglist').innerHTML = logList(); } });
const typing = () => form || (document.activeElement && document.activeElement.id === 'logq');

/* ---------- start ---------- */
function askPerm(what) { if (demo) { perm = { ...perm, [what]: true }; render(); } else Native.fix(what); }
const refreshPerm = () => Native.app && Native.status().then(p => { const same = p.notif === perm.notif && p.battery === perm.battery; perm = p; if (!same && ui.tab === 'settings' && !form) render(); });
// Header dipaku di atas; tingginya dipakai sebagai jarak isi halaman
new ResizeObserver(([x]) => document.documentElement.style.setProperty('--top', x.target.offsetHeight + 'px')).observe(document.querySelector('.top'));
render();
// Sebelum Sync.init, supaya sync di latar belakang bisa melapor selesai
Native.connect(() => onReal(androidState), {
  resume: refreshPerm,
  sync: () => Live.schedule(0),
  open: key => { // dari widget atau notifikasi
    if (demo) tourEnd();
    if (form && formState() !== form._init) return; // isian yang belum disimpan tidak dibuang
    const [m, ch] = key.split(':'), book = mat(m), ok = book && units(book).includes(+ch);
    if (form) closeModal();
    ui.tab = 'today'; if (ok) ui.level = book.level;
    save(); render(); scrollTo(0, 0); if (ok) openLog(key);
  },
  back: () => { if (form) { dismissModal(); return true; } if (demo) { if (tour.at) tourGo(tour.at - 1); else tourEnd(); return true; } if (ui.tab === 'today') return false; ui.tab = 'today'; save(); render(); scrollTo(0, 0); return true; },
});
Live.init({
  getData: () => onReal(() => data),
  getSync: () => onReal(() => sync),
  deviceIcon: () => thisDevice()[0],
  saveLocal: () => { save(); if (!typing()) render(); },
  onStatus: s => {
    if (s !== 'loading' && s !== 'syncing') Promise.resolve(saved).then(Native.finish);
    setSpin(s === 'syncing'); if (ui.tab === 'settings' && !form && !document.activeElement?.closest?.('#authForm')) render(); },
  onAuth: u => { onReal(() => {
    if (u && data.owner && data.owner !== u.uid) { // akun lain: mulai bersih
      data = blank(); Object.assign(sync, { lastPull: 0, lastSync: 0, dirty: [], tomb: [], dirtyMeta: false });
    }
    if (u && data.owner !== u.uid) { // login pertama di perangkat ini: data lokal ikut dikirim
      data.owner = u.uid; sync.first = true; sync.lastPull = 0;
      sync.dirty = [...new Set([...sync.dirty, ...data.sessions.map(s => s.id)])];
    }
    });
    devices = null; save(); render();
  },
});
if (!Native.app && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
// Pertama kali dipakai: belum ada data dan belum pernah melihat tur
if (!Native.background && !ui.tour && !data.owner && !data.materials.length && !data.sessions.length) tourStart();
