// Tur fitur: isi langkah, data contoh, dan sync tiruan. Dijalankan oleh app.js (bagian "tur").
// Kalau fitur berubah atau bertambah, ubah juga langkahnya di sini dan GUIDE di app.js.

// Langkah: s bagian, t judul, x penjelasan; tab, open, press: keadaan layar sebelum langkah tampil (press: tombol yang ditekan dulu);
// el: yang diberi garis; go: [tombol yang dicoba, ajakannya]
export const steps = app => [
  { s: 'Mulai', t: 'Selamat datang', x: 'Tur ini menunjukkan semua fitur. Tekan tombol apa saja di layar: isinya <b>data contoh</b>, jadi data asli Anda tidak berubah. Tekan <b>Lewati</b> kapan saja untuk berhenti.' },
  { s: 'Menu', t: 'Tiga halaman', x: '<b>Today</b>: yang dikerjakan hari ini. <b>Books</b>: semua buku. <b>History</b>: kalender, tryout, dan catatan.', el: '#tabs', go: ['#tabs [data-tab]', 'Tekan salah satu menu.'] },
  { s: 'Menu', t: 'Buka tutup menu samping', x: 'Di layar lebar, menu samping bisa ditutup supaya isinya lebih luas.', el: '.sidebtn', go: ['.sidebtn', 'Tekan tombol ini dua kali.'] },
  { s: 'Menu', t: 'Level N5–N1', x: 'Isi Today, Books, dan History mengikuti level yang dipilih.', el: '#levels', go: ['[data-level]', 'Tekan N5, lalu kembali ke N3.'] },

  { s: 'Today', t: 'Target ujian', x: 'Sisa hari ke ujian dan kemajuan tiap buku. <b>Per week</b>: kecepatan Anda dibanding yang diperlukan. <b>Finish</b>: perkiraan selesai. Hijau berarti sempat, merah berarti terlambat.', el: '.pgrid' },
  { s: 'Today', t: 'Ganti atau hapus ujian', x: 'Pensil mengganti tanggal. Tempat sampah menghapus ujian, tekan dua kali. Kalau belum ada ujian, di sini muncul tombol <b>Add exam date</b>.', el: '.exhead', go: ['[data-editexam], [data-delexam]', 'Tekan pensil.'] },
  { s: 'Today', t: 'Tanggal JLPT', x: 'Pilih perkiraan jadwal JLPT setahun ke depan, atau isi tanggal sendiri. Cek tanggal resminya di jlpt.jp.', press: '[data-editexam]', el: '.picks', go: ['[data-examdate], #f [type=submit]', 'Tekan satu tanggal, lalu Save.'] },
  { s: 'Today', t: 'Rencana hari ini', x: '<b>Today’s plan</b> memilih chapter baru untuk hari ini. Biasanya 3, dan naik sampai 6 kalau ujian sudah dekat. Yang selesai diberi centang.', el: '.view-today .compact:not(.due)', go: ['.compact:not(.due) [data-log]', 'Tekan Log setelah belajar satu chapter.'] },
  { s: 'Today', t: 'Yang perlu diulang', x: '<b>Due for review</b> berisi chapter yang waktunya diulang, yang terlemah di atas. Tombol <b>Show more</b> menampilkan sisanya.', el: '.due .list', go: ['.due [data-log], [data-dueall]', 'Tekan Review.'] },
  { s: 'Today', t: '7 hari ke depan', x: 'Jumlah review tiap hari. Ketuk satu hari untuk melihat daftarnya. <b>Review now</b> mengerjakannya lebih awal.', el: '.fc7', go: ['[data-fcday]', 'Tekan satu hari.'] },

  { s: 'Catat belajar', t: 'Beri nilai 1–5', x: '<b>Forgot</b> dan <b>Weak</b>: diulang besok. <b>Okay</b>: jaraknya tetap. <b>Good</b>: jaraknya naik. <b>Mastered</b>: naik dua langkah. Tanggal review berikutnya langsung terlihat di bawahnya.', press: '.compact:not(.due) [data-log]', el: '.scores', go: ['[data-score]', 'Tekan beberapa nilai dan lihat tanggalnya berubah.'] },
  { s: 'Catat belajar', t: 'Tanggal, catatan, simpan', x: '<b>Date</b> bisa diganti kalau Anda lupa mencatat kemarin. <b>Note</b> untuk hal yang sering tertukar. Satu chapter punya satu catatan per hari; mencatat lagi berarti memperbarui.', press: '.due [data-log]', el: '#f [type=submit]', go: ['#f [type=submit]', 'Pilih nilai, lalu tekan Save.'] },
  { s: 'Catat belajar', t: 'Riwayat dan Undo', x: 'Semua catatan chapter ini ada di sini. Tombol <b>×</b> menghapus satu catatan, tekan dua kali. Salah hapus? Tekan <b>Undo</b> di bawah layar. Undo ada untuk semua penghapusan.', tab: 'materi', open: ['sm-bunpou'], press: '[data-log="sm-bunpou:3"]', el: '.hist', go: ['[data-delsess]', 'Hapus satu catatan, lalu tekan Undo.'] },

  { s: 'Books', t: 'Daftar buku', x: 'Tiap buku menunjukkan jumlah chapter selesai, review yang menunggu, dan kapan terakhir dipelajari.', tab: 'materi', el: '[data-toggle="sm-kanji"]', go: ['[data-toggle]', 'Ketuk nama buku untuk membuka chapternya.'] },
  { s: 'Books', t: 'Warna chapter', x: 'Hijau bagus, kuning cukup, merah lemah, abu-abu belum dipelajari. Titik biru berarti perlu direview.', tab: 'materi', open: ['sm-kanji'], el: '.chapters', go: ['.chapters [data-log]', 'Ketuk satu nomor chapter.'] },
  { s: 'Books', t: 'Tambah buku', x: 'Isi nama buku, chapter pertama, dan jumlah chapter. Buku masuk ke level yang sedang dibuka.', tab: 'materi', el: '[data-addmat]', go: ['[data-addmat]', 'Tekan Add book dan tambahkan satu buku.'] },
  { s: 'Books', t: 'Ubah buku', x: '<b>Edit book</b> ada di dalam buku yang terbuka. Di sana Anda bisa mengganti nama dan jumlah chapter.', tab: 'materi', open: ['sm-kanji'], el: '[data-editmat]', go: ['[data-editmat]', 'Tekan Edit book.'] },
  { s: 'Books', t: 'Arsipkan atau hapus', x: '<b>Archive book</b> untuk buku yang sudah selesai: review berhenti, riwayat tetap ada, dan bisa diaktifkan lagi. <b>Delete book</b> menghapus buku dan catatannya.', tab: 'materi', open: ['sm-kanji'], press: '[data-editmat="sm-kanji"]', el: '[data-archive]', go: ['[data-archive]', 'Tekan Archive book, lalu lihat bagian Archived di bawah daftar.'] },

  { s: 'History', t: 'Kalender belajar', x: 'Makin gelap warnanya, makin banyak yang dipelajari hari itu. Ketuk satu hari untuk melihat catatannya.', tab: 'riwayat', el: '.hm-scroll', go: ['[data-hm]', 'Ketuk satu kotak hijau.'] },
  { s: 'History', t: 'Ganti tahun', x: 'Panah kiri dan kanan membuka kalender tahun lain.', tab: 'riwayat', el: '.yr', go: ['[data-yr]', 'Tekan ‹.'] },
  { s: 'History', t: 'Pilih buku', x: 'Tampilkan kalender dan catatan untuk satu buku saja, atau semuanya.', tab: 'riwayat', el: '.bookpick', go: ['[data-bookpick]', 'Tekan satu buku.'] },
  { s: 'History', t: 'Streak', x: '<b>Current</b>: hari belajar berturut-turut sekarang. <b>Longest</b>: rekor Anda. <b>Total</b>: semua hari belajar di level ini.', tab: 'riwayat', el: '.stats' },
  { s: 'History', t: 'Hasil tryout', x: 'Grafik nilai total dan tabel per bagian. <b>Pass</b> atau <b>below</b> dihitung dari syarat lulus JLPT. ▾ berarti di bawah nilai minimal bagian. Ketuk tanggal untuk mengubah atau menghapus.', tab: 'riwayat', open: ['_mock'], el: '.mtable', go: ['[data-mock]', 'Ketuk satu tanggal.'] },
  { s: 'History', t: 'Catat tryout', x: 'Isi nilai tiap bagian. Bagian dan nilai minimalnya mengikuti level.', tab: 'riwayat', open: ['_mock'], el: '[data-addmock]', go: ['[data-addmock]', 'Tekan Add score.'] },
  { s: 'History', t: 'Cari catatan', x: '<b>Study log</b> berisi semua catatan. Ketik kata untuk mencari isi catatan Anda.', tab: 'riwayat', open: ['_log'], el: '#logq', go: ['#logq', 'Ketik: わけ'] },
  { s: 'History', t: 'Cari tanggal', x: '<b>Find date</b> membuka catatan pada satu tanggal. <b>Show all</b> mengembalikan semuanya.', tab: 'riwayat', open: ['_log'], el: '[data-finddate]', go: ['[data-finddate]', 'Tekan Find date.'] },

  { s: 'Sync', t: 'Sync sekarang', x: 'Data dikirim sendiri setelah ada perubahan. Tombol ini untuk mengirimnya sekarang. Tanpa internet, catatan tetap tersimpan dan dikirim saat online lagi.', el: 'header [data-sync]', go: ['[data-sync]', 'Tekan tombol sync.'] },
  { s: 'Settings', t: 'Pengaturan', x: 'Semua pengaturan ada di sini. Titik merah berarti sudah waktunya backup.', el: 'header [data-tab=settings]', go: ['header [data-tab=settings]', 'Tekan ikon gerigi.'] },
  { s: 'Settings', t: 'Panduan', x: '<b>How to use</b> berisi panduan lengkap, dan tombol untuk mengulang tur ini.', tab: 'settings', el: '[data-toggle="_sguide"]', go: ['[data-toggle="_sguide"]', 'Ketuk untuk membukanya.'] },
  { s: 'Settings', t: 'Akun', x: 'Masuk dengan akun yang sama di semua perangkat supaya datanya sama. <b>Sign out</b> menghapus data dari perangkat ini saja; yang di server tetap aman.', tab: 'settings', open: ['_ssync'], el: '[data-signout]', go: ['[data-signout], [data-auth]', 'Tekan Sign out dua kali untuk melihat form masuk. Jangan isi password asli di tur ini.'] },
  { s: 'Settings', t: 'Perangkat', x: '<b>Devices</b> menunjukkan perangkat yang memakai akun ini dan kapan terakhir sync. Ketuk untuk mengganti nama atau menghapusnya dari daftar.', tab: 'settings', open: ['_sdev'], el: '.devrow', go: ['[data-device]', 'Ketuk satu perangkat.'] },
  { s: 'Settings', t: 'Kecepatan review', x: '<b>Slow</b> lebih sering mengulang. <b>Fast</b> lebih jarang, jadi ada lebih banyak waktu untuk chapter baru. Kalau diganti, semua jadwal dihitung ulang.', tab: 'settings', open: ['_sspeed'], el: '.seg3', go: ['[data-speed]', 'Tekan Slow, lalu Fast, dan lihat jaraknya.'] },
  { s: 'Settings', t: 'Libur', x: '<b>Break</b> untuk hari tidak belajar. Review mundur, tidak ada chapter baru, dan streak tetap aman. Libur bisa dihentikan lebih awal dengan <b>End now</b>.', tab: 'settings', open: ['_sbreak'], el: '[data-addbreak]', go: ['[data-addbreak]', 'Tekan Add break, lalu Save.'] },
  ...(app ? [
    { s: 'Settings', t: 'Pengingat harian', x: 'Satu notifikasi sehari di jam yang Anda pilih. <b>Skip when done</b>: tidak ada notifikasi kalau semuanya sudah selesai. Tekan <b>Allow</b> atau <b>Fix</b> kalau tombol itu muncul.', tab: 'settings', open: ['_sremind'], el: '[data-remind=on]', go: ['[data-remind]', 'Nyalakan Daily reminder.'] },
    { s: 'Widget', t: 'Widget di layar utama', x: 'Tekan lama layar utama HP, pilih <b>Widgets</b>, lalu cari <b>Nihongo Tracker</b>. Isinya sisa hari ujian, rencana, streak, dan daftar review. Gulir daftarnya, dan ketuk satu chapter untuk langsung review.' },
  ] : []),
  { s: 'Settings', t: 'Backup dan CSV', x: '<b>Backup (JSON)</b>: salinan lengkap yang bisa dipulihkan. Lakukan sebulan sekali dan simpan di Google Drive. <b>Export CSV</b>: hanya untuk dibuka di Excel atau Google Sheets.', tab: 'settings', open: ['_sdata'], el: '[data-export=json]', go: ['[data-export]', 'Tekan Backup. Di tur ini tidak ada berkas yang dibuat.'] },
  { s: 'Settings', t: 'Pulihkan backup', x: '<b>Restore from backup</b> membandingkan isi backup dengan data sekarang sebelum menggantinya.', tab: 'settings', open: ['_sdata'], el: '[data-restore]', go: ['[data-restore]', 'Tekan untuk melihat perbandingannya.'] },
  { s: 'Settings', t: 'Hapus data', x: '<b>Reset progress</b> menghapus catatan, tryout, dan ujian; buku tetap ada. <b>Delete everything</b> menghapus semuanya. Tekan dua kali, dan ada <b>Undo</b> selama 30 detik.', tab: 'settings', open: ['_sreset'], el: '[data-reset=progress]', go: ['[data-reset]', 'Coba saja. Ini hanya data contoh.'] },
  { s: 'Selesai', t: 'Siap dipakai', x: 'Mulai dari sini: pilih level, buka <b>Books</b> dan tambahkan buku, lalu isi tanggal ujian di <b>Today</b>. Tur ini bisa diulang di <b>Settings → How to use</b>.' },
];

export function sample(t, addDays) {
  const sessions = []; let i = 0;
  const log = (m, ch, ago, score, note = '') => sessions.push({ id: 'demo' + i, t: ++i, kind: 'bab', date: addDays(t, -ago), m, ch, score, note });
  const mock = (ago, name, lk, rd, li) => sessions.push({ id: 'demo' + i, t: ++i, kind: 'mock', level: 'N3', date: addDays(t, -ago), name, scores: { lk, rd, li } });
  for (let c = 1; c <= 25; c++) log('mnn1', c, 300 - c * 2, 4 + c % 2);
  for (let c = 1; c <= 10; c++) log('lama', c, 400 - c * 2, 4); // tahun lalu, supaya panah tahun bisa dicoba
  for (let c = 1; c <= 8; c++) { log('sm-bunpou', c, 36 - c * 3, 3 + c % 2, c === 3 ? '～わけだ dan ～はずだ masih tertukar' : ''); log('sm-bunpou', c, 1 + c % 6, 4 + c % 2); }
  for (let c = 1; c <= 5; c++) { log('sm-kotoba', c, 4, 3); log('sm-kanji', c, 5, [1, 2, 3, 2, 4][c - 1], c === 1 ? '複 / 復 / 腹' : ''); }
  log('sm-bunpou', 9, 0, 4);
  mock(90, 'Tryout 1', 21, 14, 22); mock(50, 'Tryout 2', 30, 18, 33); mock(12, 'Tryout 3', 38, 27, 41);
  const book = (id, level, name, start, count, x) => ({ id, level, name, start, count, ...x });
  return {
    materials: [book('mnn1', 'N5', 'Minna no Nihongo I', 1, 25), book('sm-bunpou', 'N3', 'Sou Matome N3 Bunpou', 1, 42), book('sm-kotoba', 'N3', 'Sou Matome N3 Kotoba', 1, 36), book('sm-kanji', 'N3', 'Sou Matome N3 Kanji', 1, 42), book('lama', 'N3', 'Buku lama', 1, 10, { archived: true })],
    sessions, exams: [{ id: 'demo-exam', level: 'N3', date: addDays(t, 60), name: 'JLPT N3' }], settings: { speed: 'normal', breaks: [] }, metaU: 0, owner: null,
  };
}

// Fungsinya sama dengan sync.js, tetapi tidak ada yang dikirim. onSignIn: isi lagi data contoh setelah masuk
export function demoSync(onSignIn) {
  const me = { uid: 'demo', email: 'contoh@email.com' }, ago = h => Date.now() - h * 3600e3;
  let u = me, list = [{ id: 'demo-ipad', name: 'iPad', icon: '📱', lastSync: ago(3) }, { id: 'demo-laptop', name: 'Laptop', icon: '💻', lastSync: ago(50) }];
  const enter = async () => { u = me; onSignIn(); };
  return {
    configured: () => true, user: () => u, getStatus: () => ({ status: u ? 'synced' : 'signedout', info: '' }), authMessage: e => e.message,
    schedule() {}, syncNow: async () => true, signIn: enter, signUp: enter, resetPassword: async () => {}, signOut: async () => { u = null; },
    listDevices: async () => list, removeDevice: async id => { list = list.filter(x => x.id !== id); },
    renameDevice: async (id, name) => { list = list.map(x => x.id === id ? { ...x, name } : x); },
  };
}
