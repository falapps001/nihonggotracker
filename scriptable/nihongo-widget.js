// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: book;

// Nihongo Tracker – widget iPhone untuk Scriptable
// --------------------------------------------------------------
// Pasang:
// 1. Install "Scriptable" dari App Store.
// 2. Buka Scriptable → tombol + → tempel seluruh isi file ini → beri nama "Nihongo".
// 3. Jalankan sekali (▶). Masukkan email & password akun Nihongo Tracker.
//    Password tidak disimpan; yang disimpan hanya token login di Keychain iPhone.
// 4. Home Screen → tahan → + → Scriptable → pilih ukuran → Add Widget.
//    Tahan widget → Edit Widget → Script: Nihongo.
//    Parameter (opsional): level, misalnya N3. Kosongkan = level ujian terdekat.
// Untuk ganti akun: jalankan script di Scriptable lalu pilih "Sign out".
// --------------------------------------------------------------

const CFG = {
  apiKey: 'AIzaSyCor1gUIcsYEky4xAu4w7BLz-M9N1CaRBQ',
  projectId: 'nihonggotracker',
  appUrl: 'https://falapps001.github.io/nihonggotracker/',
};
const KC = 'nihongo-tracker-refresh-token';
const fm = FileManager.local();
const CACHE = fm.joinPath(fm.documentsDirectory(), 'nihongo-tracker-cache.json');

/* ---------- tanggal & jadwal (sama dengan aplikasi) ---------- */
const LADDERS = { slow: [1, 2, 4, 7, 10, 14, 21, 30, 45, 60, 90, 120, 180, 240], normal: [2, 4, 7, 14, 30, 60, 120, 240], fast: [3, 7, 21, 60, 180, 365] };
const SCORES = { 1: 'Forgot', 2: 'Weak', 3: 'Okay', 4: 'Good', 5: 'Mastered' };
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const today = () => ymd(new Date());

function nextCard(prev, score, date, L) {
  let step, interval;
  if (score <= 2) { step = 0; interval = 1; }
  else if (!prev) { step = score === 5 ? 1 : 0; interval = L[step]; }
  else if (score === 3) { step = Math.min(prev.step, L.length - 1); interval = L[step]; }
  else { step = Math.min(prev.step + (score === 5 ? 2 : 1), L.length - 1); interval = L[step]; }
  return { step, due: addDays(date, interval), score, last: date };
}
function cardsFrom(sessions, L) {
  const cards = {};
  sessions.filter(s => s.kind === 'bab').sort((a, b) => a.date.localeCompare(b.date) || a.t - b.t).forEach(s => {
    const k = s.m + ':' + s.ch;
    cards[k] = Object.assign(nextCard(cards[k], s.score, s.date, L), { m: s.m, ch: s.ch });
  });
  return cards;
}

/* ---------- Firebase REST ---------- */
async function post(url, body, form) {
  const r = new Request(url); r.method = 'POST';
  r.headers = { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' };
  r.body = form ? body : JSON.stringify(body);
  const j = await r.loadJSON();
  if (j && j.error) throw new Error(j.error.message || 'request failed');
  return j;
}
async function signIn(email, password) {
  const j = await post(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${CFG.apiKey}`, { email, password, returnSecureToken: true });
  Keychain.set(KC, j.refreshToken);
  return { idToken: j.idToken, uid: j.localId };
}
async function session() {
  if (!Keychain.contains(KC)) return null;
  const j = await post(`https://securetoken.googleapis.com/v1/token?key=${CFG.apiKey}`, `grant_type=refresh_token&refresh_token=${encodeURIComponent(Keychain.get(KC))}`, true);
  Keychain.set(KC, j.refresh_token);
  return { idToken: j.id_token, uid: j.user_id };
}
function val(v) { // ubah format nilai Firestore REST ke nilai biasa
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('nullValue' in v) return null;
  if ('mapValue' in v) return obj(v.mapValue.fields || {});
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  return null;
}
const obj = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]));
async function pull(auth, cache) {
  const base = `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents/users/${auth.uid}`;
  const headers = { Authorization: `Bearer ${auth.idToken}`, 'Content-Type': 'application/json' };
  const mr = new Request(`${base}/meta/state`); mr.headers = headers;
  const m = await mr.loadJSON();
  if (m && m.error && m.error.code !== 404) throw new Error(m.error.message); // 404 = akun baru, belum ada data
  if (m && m.fields) cache.meta = obj(m.fields);
  // hanya catatan yang berubah sejak tarikan terakhir (hemat kuota Firebase)
  const q = new Request(`${base}:runQuery`); q.method = 'POST'; q.headers = headers;
  q.body = JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'sessions' }],
    where: { fieldFilter: { field: { fieldPath: 'srv' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: new Date(cache.lastPull || 0).toISOString() } } },
    orderBy: [{ field: { fieldPath: 'srv' }, direction: 'ASCENDING' }],
  } });
  const rows = await q.loadJSON();
  // runQuery bisa mengirim error sebagai objek atau di dalam array
  const list = [].concat(rows || []), bad = list.find(x => x.error);
  if (bad) throw new Error(bad.error.message);
  list.forEach(r => {
    if (!r.document) return;
    const s = obj(r.document.fields || {});
    if (s.srv > (cache.lastPull || 0)) cache.lastPull = s.srv;
    if (s.deleted) delete cache.sessions[s.id]; else cache.sessions[s.id] = s;
  });
  cache.updated = Date.now();
}
function loadCache() {
  const empty = { lastPull: 0, sessions: {}, meta: null, updated: 0 };
  // Di Scriptable, membaca file yang belum ada menghasilkan null (bukan error)
  try { return JSON.parse(fm.readString(CACHE)) || empty; } catch (e) { return empty; }
}

/* ---------- hitung isi widget ---------- */
function compute(cache, wantLevel) {
  const meta = cache.meta || { materials: [], exams: [], settings: {} };
  const L = LADDERS[(meta.settings || {}).speed] || LADDERS.normal;
  const mats = meta.materials || [], t = today();
  const sessions = Object.values(cache.sessions);
  const cards = cardsFrom(sessions, L);
  const exams = (meta.exams || []).filter(e => e.date >= t).sort((a, b) => a.date.localeCompare(b.date));
  let level = (wantLevel || '').toUpperCase();
  if (!/^N[1-5]$/.test(level)) {
    const last = sessions.filter(s => s.kind === 'bab').sort((a, b) => b.date.localeCompare(a.date))[0];
    level = exams.length ? exams[0].level : last ? ((mats.find(m => m.id === last.m) || {}).level || 'N5') : 'N5';
  }
  const lm = mats.filter(m => m.level === level), ids = new Set(lm.map(m => m.id));
  const name = id => ((mats.find(m => m.id === id) || {}).name || '?').replace(/^Sou Matome N\d /, '');
  const lc = Object.values(cards).filter(c => ids.has(c.m));
  const due = lc.filter(c => c.due <= t).sort((a, b) => a.due.localeCompare(b.due));
  const next7 = [...Array(7)].map((_, i) => { const d = addDays(t, i + 1); return { d, n: lc.filter(c => c.due === d).length }; });
  // rencana hari ini: 1 chapter baru per buku, maks 3
  const ls = sessions.filter(s => s.kind === 'bab' && ids.has(s.m));
  const firstOf = {}; ls.forEach(s => { const k = s.m + ':' + s.ch; if (!firstOf[k] || s.date < firstOf[k].date || (s.date === firstOf[k].date && s.t < firstOf[k].t)) firstOf[k] = s; });
  const newToday = Object.values(firstOf).filter(s => s.date === t);
  const doneBooks = new Set(newToday.map(s => s.m));
  const open = lm.filter(m => !doneBooks.has(m.id) && [...Array(m.count)].some((_, i) => !cards[m.id + ':' + (m.start + i)]));
  const planTotal = newToday.length + Math.min(open.length, Math.max(0, 3 - newToday.length));
  // streak per level
  const days = new Set(ls.map(s => s.date)); let streak = 0, d = days.has(t) ? t : addDays(t, -1);
  while (days.has(d)) { streak++; d = addDays(d, -1); }
  const exam = exams.find(e => e.level === level);
  return { level, due, next7, plan: { done: newToday.length, total: planTotal }, streak, studiedToday: days.has(t), exam: exam ? { name: exam.name, days: diff(t, exam.date) } : null, name, hasBooks: lm.length > 0 };
}

/* ---------- tampilan ---------- */
const C = {
  bg: Color.dynamic(new Color('#f3f4f7'), new Color('#000000')),
  fg: Color.dynamic(new Color('#1b1f2a'), new Color('#ededed')),
  muted: Color.dynamic(new Color('#646b7c'), new Color('#a3a3a3')),
  accent: Color.dynamic(new Color('#2c4a7c'), new Color('#8fb0e8')),
  good: new Color('#2f9e5a'), mid: new Color('#e2b23a'), bad: new Color('#d0524f'),
  bar: Color.dynamic(new Color('#e1e4ec'), new Color('#262626')),
};
const mcolor = c => c.score >= 4 ? C.good : c.score === 3 ? C.mid : C.bad;
function text(stack, s, size, color, weight = 'regular') {
  const t = stack.addText(s); t.textColor = color;
  t.font = weight === 'bold' ? Font.boldSystemFont(size) : weight === 'semibold' ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  t.lineLimit = 1; return t;
}
function header(w, r) {
  const h = w.addStack(); h.centerAlignContent();
  text(h, '日本語 ', 12, C.accent, 'bold'); text(h, r.level, 12, C.fg, 'bold');
  h.addSpacer();
  text(h, `🔥${r.streak}`, 11, r.studiedToday ? C.fg : C.muted, 'semibold');
}
function summary(s, r, big) {
  const n = s.addStack(); n.bottomAlignContent();
  text(n, String(r.due.length), big ? 34 : 30, r.due.length ? C.accent : C.muted, 'bold');
  n.addSpacer(4); text(n, 'due', 12, C.muted);
  s.addSpacer(2);
  text(s, r.plan.total ? `Plan ${r.plan.done}/${r.plan.total}${r.plan.done >= r.plan.total ? ' ✓' : ''}` : 'Plan done ✓', 12, C.fg, 'semibold');
  if (r.exam) text(s, `${r.exam.days}d to ${r.exam.name}`, 11, C.muted);
}
function dueList(s, r, max) {
  if (!r.due.length) { text(s, 'Nothing to review today', 12, C.muted); return; }
  r.due.slice(0, max).forEach(c => {
    const row = s.addStack(); row.centerAlignContent();
    const dot = row.addStack(); dot.size = new Size(7, 7); dot.cornerRadius = 3.5; dot.backgroundColor = mcolor(c);
    row.addSpacer(5); text(row, `${r.name(c.m)} · Ch ${c.ch}`, 12, C.fg);
    if (c.due < today()) { row.addSpacer(4); text(row, `${diff(c.due, today())}d`, 10, C.bad, 'semibold'); }
    s.addSpacer(3);
  });
  if (r.due.length > max) text(s, `+${r.due.length - max} more`, 11, C.muted);
}
function week(s, r) {
  const row = s.addStack(); row.bottomAlignContent();
  const mx = Math.max(1, ...r.next7.map(x => x.n));
  r.next7.forEach((x, i) => {
    const col = row.addStack(); col.layoutVertically(); col.centerAlignContent();
    const bar = col.addStack(); bar.size = new Size(14, Math.max(3, Math.round(x.n / mx * 22))); bar.cornerRadius = 2; bar.backgroundColor = x.n ? C.accent : C.bar;
    col.addSpacer(2);
    const l = col.addStack(); l.size = new Size(14, 11);
    const t = l.addText(parse(x.d).toLocaleDateString('en-GB', { weekday: 'narrow' })); t.font = Font.systemFont(9); t.textColor = C.muted;
    if (i < 6) row.addSpacer(4);
  });
}
function build(r, family, note) {
  const w = new ListWidget(); w.backgroundColor = C.bg; w.url = CFG.appUrl;
  w.setPadding(12, 14, 12, 14);
  w.refreshAfterDate = new Date(Date.now() + 30 * 60e3);
  header(w, r); w.addSpacer(6);
  if (!r.hasBooks) { text(w, `No books in ${r.level} yet`, 12, C.muted); w.addSpacer(); return w; }
  if (family === 'small') { const s = w.addStack(); s.layoutVertically(); summary(s, r); w.addSpacer(); }
  else if (family === 'medium') {
    const row = w.addStack(); row.topAlignContent();
    const left = row.addStack(); left.layoutVertically(); left.size = new Size(110, 0); summary(left, r);
    row.addSpacer(8);
    const right = row.addStack(); right.layoutVertically(); dueList(right, r, 4);
    w.addSpacer(); week(w, r);
  } else {
    const s = w.addStack(); s.layoutVertically(); summary(s, r, true); w.addSpacer(10);
    text(w, 'DUE FOR REVIEW', 10, C.muted, 'semibold'); w.addSpacer(4);
    const l = w.addStack(); l.layoutVertically(); dueList(l, r, 9);
    w.addSpacer(); text(w, 'NEXT 7 DAYS', 10, C.muted, 'semibold'); w.addSpacer(4); week(w, r);
  }
  if (note) { w.addSpacer(4); text(w, note, 9, C.muted); }
  return w;
}
function message(msg) {
  const w = new ListWidget(); w.backgroundColor = C.bg; w.url = CFG.appUrl;
  text(w, '日本語 Tracker', 13, C.accent, 'bold'); w.addSpacer(6);
  const t = w.addText(msg); t.font = Font.systemFont(12); t.textColor = C.muted;
  return w;
}

/* ---------- jalankan ---------- */
async function askLogin() {
  const a = new Alert(); a.title = 'Nihongo Tracker'; a.message = 'Sign in with your Nihongo Tracker account.';
  a.addTextField('Email'); a.addSecureTextField('Password'); a.addAction('Sign in'); a.addCancelAction('Cancel');
  if (await a.present() === -1) return null;
  return signIn(a.textFieldValue(0).trim(), a.textFieldValue(1));
}
async function run() {
  const cache = loadCache(); let note = '';
  let auth = null, failed = null;
  // token ditolak server = perlu login lagi; kegagalan lain (misalnya internet mati) = offline
  try { auth = await session(); } catch (e) { if (!/TOKEN|USER/.test(e.message)) failed = e; }
  if (!auth && !failed && !config.runsInWidget) {
    try { auth = await askLogin(); } catch (e) { const a = new Alert(); a.title = 'Sign in failed'; a.message = /INVALID|PASSWORD|EMAIL/.test(e.message) ? 'Wrong email or password.' : e.message; a.addAction('OK'); await a.present(); }
  }
  if (!auth && !failed) {
    if (!cache.meta) return { msg: 'Open Scriptable and run this script once to sign in.' };
    note = 'Not signed in · showing saved data';
  } else {
    if (auth) try { await pull(auth, cache); fm.writeString(CACHE, JSON.stringify(cache)); } catch (e) { failed = e; }
    if (failed) {
      console.log('Sync failed: ' + failed.message);
      if (!cache.updated) return { msg: 'Could not load your data. Check your internet connection and try again.' };
      note = `Offline · updated ${new Date(cache.updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
    }
  }
  return { r: compute(cache, args.widgetParameter), note };
}
const make = (res, family) => res.msg ? message(res.msg) : build(res.r, family, res.note);

const res = await run();
if (config.runsInWidget) Script.setWidget(make(res, config.widgetFamily));
else {
  const a = new Alert(); a.title = 'Nihongo widget'; a.addAction('Preview small'); a.addAction('Preview medium'); a.addAction('Preview large');
  if (Keychain.contains(KC)) a.addDestructiveAction('Sign out'); a.addCancelAction('Close');
  const i = await a.present();
  if (i === 0) await make(res, 'small').presentSmall(); else if (i === 1) await make(res, 'medium').presentMedium(); else if (i === 2) await make(res, 'large').presentLarge();
  else if (i === 3 && Keychain.contains(KC)) { Keychain.remove(KC); if (fm.fileExists(CACHE)) fm.remove(CACHE); }
}
Script.complete();
