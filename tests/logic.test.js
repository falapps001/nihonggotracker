// Jalankan: node tests/logic.test.js  (menguji jadwal, libur, dan pemeriksaan backup di app.js)
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const part = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, 'bagian tidak ditemukan: ' + a); return src.slice(i, j); };
const code = part('/* ---------- utils', '/* ---------- storage').replace('ymd(new Date())', 'NOW')
  + part('function touchMeta()', 'function commit()') + part('/* ---------- jadwal review', '/* ---------- views') + part('function examCard(', 'function planCard(') + part('const dueCards =', 'function viewToday(')
  + part('const reminder =', 'let perm')
  + part('let bookPick', 'function bookPicker(');
const app = (NOW, data, sync = { dirty: [], tomb: [] }, ui = { level: 'N3' }) => new Function('NOW', 'data', 'sync', 'ui', code + ';return { nextCard, dueDate, studyDays, streaks, examCard, readBackup, replaceData, dropSessions, restoreSessions, androidState, histSessions, pickBook: id => { bookPick = id; }, data, sync };')(NOW, data, sync, ui);
const book = { id: 'a', level: 'N3', name: 'Buku', start: 1, count: 18 };
const base = (breaks = [], sessions = []) => ({ materials: [book], sessions, exams: [], settings: { speed: 'normal', breaks } });
const log = (date, ch, score = 4) => ({ id: `s${ch}-${date}`, t: 1, kind: 'bab', date, m: 'a', ch, score, note: '' });

// jadwal: Good naik satu langkah, Mastered dua, Okay tetap, Weak kembali ke awal
let a = app('2027-01-01', base());
const c1 = a.nextCard(null, 4, '2027-01-01'), c2 = a.nextCard(c1, 4, c1.due), c3 = a.nextCard(c2, 5, c2.due);
assert.deepEqual([c1.interval, c2.interval, c3.interval, a.nextCard(c3, 3, c3.due).interval, a.nextCard(c3, 2, c3.due).interval], [2, 4, 14, 14, 1]);

// libur: jatuh tempo mundur, streak tidak putus
a = app('2026-12-09', base([{ id: 'b', from: '2026-12-06', to: '2026-12-07' }], ['01', '04', '05', '08', '09'].map((d, i) => log('2026-12-' + d, i + 1))));
assert.deepEqual([a.dueDate('2026-12-05', 2), a.dueDate('2026-12-01', 4), a.dueDate('2026-12-07', 2)], ['2026-12-09', '2026-12-05', '2026-12-09']);
assert.equal(a.studyDays('2026-12-01', '2026-12-11'), 8);
assert.deepEqual(a.streaks(), { cur: 4, best: 4, totalDays: 5 });

// perkiraan selesai di kartu ujian ikut menghitung libur
const done = [3, 6, 9, 12, 15, 18, 21, 24].map((d, i) => log('2027-01-' + String(d).padStart(2, '0'), i + 1)), exam = { id: 'e', level: 'N3', name: 'JLPT N3', date: '2027-03-06' };
const card = br => app('2027-01-28', base(br, done)).examCard(exam);
assert.match(card([]), /fin ok/);
assert.match(card([{ id: 'b', from: '2027-02-02', to: '2027-02-15' }]), /fin bad/);
// libur yang sudah lewat tidak membuat kecepatan terlihat turun
assert.match(app('2027-01-28', base([{ id: 'b', from: '2027-01-10', to: '2027-01-23' }], done.filter(x => x.date < '2027-01-10' || x.date > '2027-01-23'))).examCard(exam), />2<\/b>/);

// backup: yang benar diterima, yang rusak ditolak
const good = { ...base([], [log('2027-01-01', 1), { id: 'm1', kind: 'mock', level: 'N3', date: '2027-01-02', name: 'x', scores: { lk: 30, rd: 20, li: 40 } }]), exams: [{ id: 'e', level: 'N3', date: '2027-07-04', name: 'JLPT N3' }] };
const check = d => a.readBackup(JSON.stringify(d));
check(good); check({ materials: [], sessions: [] });
const bad = [{ ...good, settings: { speed: 'turbo' } }, { ...good, settings: { speed: 'toString' } }, { ...good, settings: { breaks: {} } }, { ...good, settings: { breaks: [{ id: 'b', from: '2027-02-02', to: '2027-02-01' }] } },
  { ...good, materials: [{ ...book, id: 'a"><img>' }] }, { ...good, materials: [{ ...book, count: 1e9 }] }, { ...good, sessions: [log('kemarin', 1)] }, { ...good, sessions: [null] },
  { ...good, sessions: [{ ...good.sessions[1], scores: { rd: '<b>' } }] }, { ...good, exams: {} }];
bad.forEach((d, i) => assert.throws(() => check(d), undefined, 'backup rusak nomor ' + i));

// Restore lalu Undo: penghapusan ditandai, dan libur lama ikut dikosongkan untuk perangkat lain
a = app('2027-01-03', base([{ id: 'b', from: '2027-01-05', to: '2027-01-06' }], [log('2027-01-01', 1), log('2027-01-02', 2)]));
const before = a.data.sessions;
a.replaceData({ materials: [book], sessions: [before[0]], settings: { speed: 'slow' } });
assert.deepEqual([a.data.sessions.length, a.sync.tomb, a.data.settings.breaks], [1, [before[1].id], []]);
a.restoreSessions([before[1]]);
assert.deepEqual([a.data.sessions.length, a.sync.tomb, a.sync.dirty.length], [2, [], 2]);

// widget dan pengingat: sama saja, level mana pun yang terakhir dibuka
const n5 = { id: 'n5', level: 'N5', name: 'Minna', start: 1, count: 1 }, tua = { id: 'tua', level: 'N3', name: 'Arsip', start: 1, count: 5, archived: true };
const isi = { ...base([], [log('2027-01-01', 1), { ...log('2027-01-02', 1, 2), id: 'x', m: 'n5' }, { ...log('2027-01-01', 1), id: 'y', m: 'tua' }]), materials: [n5, book, tua], exams: [{ ...exam, date: '2027-02-06' }] };
const w = ['N1', 'N2', 'N3', 'N4', 'N5'].map(level => app('2027-01-03', isi, undefined, { level }).androidState());
w.forEach(x => assert.deepEqual(x, w[0]));
const [hari, besok, lusa] = w[0].days;
assert.deepEqual(w[0].cards.map(c => [c.name, c.due, c.color]), [['Minna · Ch 1', '2027-01-03', 'bad'], ['Buku · Ch 1', '2027-01-03', 'good']]);
assert.deepEqual([hari.d, hari.level, hari.streak, hari.exam, w[0].days.length], ['2027-01-03', 'N3', 2, '2027-02-06', 14]);
assert(hari.total > 0 && hari.done === 0);
// streak bertahan sampai akhir hari ini, lalu putus kalau tidak belajar; tanggal kembali normal setelah dihitung
assert.deepEqual([besok.streak, lusa.d], [0, '2027-01-05']);
a = app('2027-01-03', { ...isi, settings: { speed: 'normal', breaks: [{ id: 'b', from: '2027-01-04', to: '2027-01-05' }] } });
assert.deepEqual(a.androidState().days.slice(0, 4).map(d => !!d.off), [false, true, true, false]);
assert.equal(a.androidState().days[0].d, '2027-01-03');

// History: satu buku saja, dan pilihan dari level lain diabaikan
const ui = { level: 'N3' }; a = app('2027-01-03', isi, undefined, ui);
a.pickBook('a'); assert.deepEqual(a.histSessions().map(x => x.m), ['a']);
a.pickBook('n5'); assert.deepEqual(a.histSessions().map(x => x.m), ['a', 'tua']);
// tahun paling awal harus aman untuk ratusan ribu catatan: Math.min(...) gagal di sekitar 125.000
assert(!/Math\.(min|max)\([^)]*\.\.\.(levelSessions|data\.sessions|all)\b/.test(src));
console.log('Semua uji lolos');

// tur: data contoh harus lolos pemeriksaan yang sama dengan backup, dan tiap langkah lengkap
import('../tour.js').then(T => {
  const add = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10), s = T.sample('2027-01-01', add);
  check(s); assert(app('2027-01-01', s).androidState().days[0].total > 1);
  T.steps(true).forEach(x => assert(x.s && x.t && x.x && (!x.go || x.go.length === 2), x.t));
  console.log('Uji tur lolos');
});
