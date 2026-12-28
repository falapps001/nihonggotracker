// Test jalur login, offline, dan error widget dengan API Scriptable tiruan.
// Jalankan: node scriptable/nihongo-widget.test.js
const assert = require('assert');
const src = require('fs').readFileSync(require('path').join(__dirname, 'nihongo-widget.js'), 'utf8');
const body = src.split('const make = (res')[0] + '\nreturn run();';
assert(body.length < src.length, 'penanda "const make" tidak ditemukan');
const AsyncFunction = (async () => {}).constructor;

async function run({ net, file = null, inWidget = true }) {
  const out = { alerts: [], written: null };
  class Request { constructor(u) { this.u = u; } async loadJSON() { const x = net(this.u); if (x instanceof Error) throw x; return x; } }
  class Alert { addTextField() {} addSecureTextField() {} addAction() {} addCancelAction() {} async present() { out.alerts.push(this.title); return -1; } }
  class Color { static dynamic() {} }
  const fm = { joinPath: (a, b) => b, documentsDirectory: () => '', readString: () => file, writeString: (p, s) => { out.written = s; } };
  const res = await new AsyncFunction('Request', 'Alert', 'Color', 'FileManager', 'Keychain', 'config', 'args', 'console', body)(
    Request, Alert, Color, { local: () => fm }, { contains: () => true, get: () => 'tok', set() {} }, { runsInWidget: inWidget }, {}, { log() {} });
  return Object.assign(out, res);
}

const offline = () => new Error('The Internet connection appears to be offline.');
const token = { id_token: 'i', refresh_token: 'r', user_id: 'u' };
const book = { id: { stringValue: 'a' }, level: { stringValue: 'N5' }, name: { stringValue: 'A' }, start: { integerValue: '1' }, count: { integerValue: '5' } };
const meta = { fields: { materials: { arrayValue: { values: [{ mapValue: { fields: book } }] } } } };
const quota = { error: { code: 429, message: 'Quota exceeded.' } };
const server = (m, rows) => u => /securetoken/.test(u) ? token : /meta\/state/.test(u) ? m : rows;
const file = JSON.stringify({ lastPull: 1, sessions: {}, meta: { materials: [] }, updated: Date.now() });

(async () => {
  let r = await run({ net: server(meta, [{ readTime: 'x' }]) });
  assert(r.r.hasBooks && !r.note && r.written, 'pemakaian pertama berhasil');

  r = await run({ net: server({ error: { code: 404, message: 'not found' } }, [{ readTime: 'x' }]) });
  assert(r.r && r.written, 'akun baru tanpa data bukan error');

  r = await run({ net: offline });
  assert.match(r.msg, /Could not load/, 'offline tanpa cache');

  r = await run({ net: offline, file, inWidget: false });
  assert.match(r.note, /^Offline/, 'offline dengan cache');
  assert.deepStrictEqual(r.alerts, [], 'offline tidak meminta login');

  r = await run({ net: () => ({ error: { code: 400, message: 'TOKEN_EXPIRED' } }), file, inWidget: false });
  assert.match(r.note, /^Not signed in/, 'token ditolak');
  assert.deepStrictEqual(r.alerts, ['Nihongo Tracker'], 'token ditolak meminta login');

  for (const net of [server(quota, []), server(meta, [quota]), server(meta, quota)]) {
    r = await run({ net, file });
    assert.match(r.note, /^Offline/, 'error server memakai data tersimpan');
    assert.strictEqual(r.written, null, 'error server tidak menimpa cache');
  }

  r = await run({ net: server(meta, offline()) });
  assert.match(r.msg, /Could not load/, 'gagal di tengah tidak menampilkan angka nol');
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
