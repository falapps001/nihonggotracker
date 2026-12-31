// Jembatan ke aplikasi Android (android/). Di browser biasa `app` bernilai false dan semua fungsi di sini diam.
// Halaman ini berjalan di dua tempat di HP: di aplikasi (Capacitor), dan tanpa layar saat sync di latar belakang (SyncJob.java).
const cap = globalThis.Capacitor, bg = globalThis.NihongoBg;
const on = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
export const app = on || !!bg;
export const background = !!bg;
const call = (m, o = {}) => cap.nativePromise('NihongoNative', m, o);

let get = null, last = '', timer = 0;
const send = () => {
  clearTimeout(timer);
  const state = JSON.stringify(get());
  if (state === last) return;
  if (bg) bg.push(state); else call('push', { state }).catch(e => { last = ''; console.warn(e); });
  last = state;
};
export const push = () => { if (get) { clearTimeout(timer); timer = setTimeout(send, 300); } };
// getState: data untuk widget. h.resume: aplikasi tampil lagi; h.open(key): dibuka dari widget; h.sync: diminta sync; h.back: true bila tombol Back sudah ditangani
export function connect(getState, h) {
  if (!app) return;
  get = getState; send();
  if (bg) return;
  const route = () => call('route').then(r => { if (r.open) h.open(r.key || ''); });
  const P = cap.Plugins.NihongoNative;
  P.addListener('resume', h.resume); P.addListener('route', route); P.addListener('sync', h.sync);
  globalThis.ntBack = h.back;
  route(); h.resume();
}
// Sync di latar belakang selesai: kirim hasilnya, lalu halaman ini ditutup Android
export const finish = () => { if (bg && get) { send(); bg.done(); } };
export const status = () => call('status'); // { notif, battery }
export const fix = what => call('fix', { what }); // minta izin: 'notif' atau 'battery'
// Berkas ke folder Documents/Nihongo Tracker
export const saveDoc = (name, text, mime) => call('saveDoc', { name, text, mime });
