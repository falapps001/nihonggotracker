# Nihongo Tracker

Aplikasi pencatat belajar bahasa Jepang per chapter, dengan jadwal review otomatis, countdown JLPT, kalender belajar, dan sync antar perangkat.

- Bisa di-install di iPhone, Android, dan laptop (PWA), dan tetap jalan tanpa internet.
- Data utama disimpan di perangkat. Firebase dipakai untuk sync antar perangkat.
- Semua layanan yang dipakai gratis: GitHub Pages untuk hosting, Firebase paket Spark untuk login dan database.

## Pemasangan (sekali saja)

### 1. Firebase
1. Buka [console.firebase.google.com](https://console.firebase.google.com), pilih project-mu.
2. **Authentication → Sign-in method → Email/Password → Enable → Save.**
3. **Firestore Database → Create database** → pilih lokasi (misalnya `asia-southeast2` Jakarta) → mode **production**.
4. Di **Firestore → Rules**, ganti isinya dengan isi file [`firestore.rules`](firestore.rules), lalu **Publish**.
5. **Project settings → General → Your apps → Web app (`</>`)**. Kalau belum ada, buat dulu (tidak perlu Firebase Hosting). Salin isi `firebaseConfig` ke file [`firebase-config.js`](firebase-config.js).

### 2. GitHub Pages
1. Di repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
2. Branch: **main**, folder: **/ (root)** → **Save**.
3. Tunggu 1–2 menit. Aplikasi bisa dibuka di `https://<username>.github.io/<nama-repo>/`.

### 3. Install di perangkat
- **iPhone/iPad:** buka link di **Safari** → tombol Share → **Add to Home Screen**. Selalu buka aplikasi dari ikon ini, supaya iOS tidak menghapus datanya.
- **Android:** pasang APK, lihat bagian Aplikasi Android (widget dan pengingat hanya ada di sana).
- **Laptop:** buka di Chrome/Edge → ikon install di address bar.

Setelah itu buka **Settings → Create account** (email + password) di perangkat pertama, lalu **Sign in** dengan akun yang sama di perangkat lain.

## Cadangan data
Settings → **Backup (JSON)** sebulan sekali, lalu simpan file-nya di Google Drive. File ini bisa dipulihkan lewat **Restore from backup**, termasuk kalau suatu saat pindah ke layanan lain.

## Struktur file
| File | Isi |
|---|---|
| `index.html`, `styles.css` | Tampilan |
| `app.js` | Logika aplikasi: jadwal review, tampilan, penyimpanan lokal |
| `sync.js` | Login dan sync dengan Firebase |
| `firebase-config.js` | Konfigurasi project Firebase |
| `tour.js` | Tur fitur: langkah, data contoh, dan sync tiruan. Ubah kalau ada fitur baru |
| `native.js`, `android/` | Jembatan ke aplikasi Android, dan kode widget, pengingat, serta sync latar belakang |
| `firestore.rules` | Aturan keamanan: setiap akun hanya bisa membaca datanya sendiri |
| `sw.js`, `manifest.webmanifest`, `icons/` | Supaya bisa di-install dan dipakai offline |

Setiap kali kode diubah, naikkan nomor versi di semua tempat (`VERSION` di `app.js`, `CACHE` di `sw.js`, `?v=` di `index.html`, `app.js`, `sync.js`, serta `versionCode` dan `versionName` di `android/app/build.gradle`) supaya perangkat langsung mengambil versi baru.

## Aplikasi Android (APK)

### Pasang
1. Di aplikasi lama (PWA), pastikan sudah **Sign in** dan sync, lalu buat **Backup (JSON)**.
2. Salin `nihongo-tracker.apk` ke HP, lalu ketuk. Izinkan pemasangan dari aplikasi itu bila diminta. Aplikasi yang tidak terdaftar di Google mungkin perlu [advanced flow](https://developer.android.com/developer-verification/guides) dulu.
3. Buka **Nihongo Tracker**, lalu **Settings → Sync → Sign in** dengan akun yang sama.
4. **Settings → Reminder**: nyalakan, lalu tekan **Allow** dan **Fix** bila muncul.
5. Infinix: Settings → Apps → Nihongo Tracker → Battery → **Unrestricted**, dan Phone Master → Auto-start → nyalakan (nama menu bisa sedikit berbeda).
6. Widget: tahan layar utama → **Widgets** → **Nihongo Tracker**.

Versi baru dipasang di atas yang lama; data tidak hilang. Saat aplikasi tertutup, catatan dari perangkat lain diambil kira-kira tiap jam.

### Kunci tanda tangan
`nihongo-tracker.keystore` dan `keystore.properties` diperlukan untuk setiap versi baru. Simpan di Google Drive pribadi dan jangan dibagikan. Kalau hilang, aplikasi harus dihapus dulu sebelum versi baru bisa dipasang. Keduanya tidak ada di GitHub.

### Membuat APK
Perlu Node 24, JDK 21, dan Android SDK 37. Taruh kedua file kunci di folder `android/`, lalu:

```
npm ci
npm run apk
```
Hasilnya di `android/app/build/outputs/apk/release/app-release.apk`. Tes: `npm test` dan `cd android && ./gradlew testDebugUnitTest`.

## Widget iPhone (Scriptable)
File [`scriptable/nihongo-widget.js`](scriptable/nihongo-widget.js) adalah widget Home Screen yang membaca data dari akun yang sama.

1. Install **Scriptable** dari App Store.
2. Di iPhone, buka https://raw.githubusercontent.com/falapps001/nihonggotracker/main/scriptable/nihongo-widget.js, lalu salin semua teksnya.
3. Scriptable → **+** → tempel → ganti nama script jadi **Nihongo** → **Done**.
4. Ketuk script itu sekali, lalu masuk dengan email dan password akun Nihongo Tracker. Password tidak disimpan; yang disimpan hanya token login di Keychain.
5. Home Screen → tahan → **+** → **Scriptable** → pilih ukuran → **Add Widget**. Tahan widget → **Edit Widget** → Script: **Nihongo**. Parameter (opsional): level, misalnya `N3`.

Isi widget: jumlah chapter yang perlu direview hari ini, progres Today's plan, streak, sisa hari ke ujian, dan (ukuran sedang/besar) daftar review serta grafik 7 hari ke depan. iOS memperbarui widget sendiri kira-kira setiap 15–60 menit.
