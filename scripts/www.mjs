// Menyiapkan www/ untuk APK: berkas web yang sama, ditambah library Firebase dan font supaya jalan tanpa internet.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const W = 'www/', read = f => readFileSync(f, 'utf8');
rmSync(W, { recursive: true, force: true }); mkdirSync(W + 'firebase', { recursive: true }); mkdirSync(W + 'fonts');
for (const f of ['app.js', 'sync.js', 'native.js', 'tour.js', 'firebase-config.js', 'styles.css', 'icons']) cpSync(f, W + f, { recursive: true });

const sdk = read('sync.js').match(/SDK = '([\d.]+)'/)[1];
if (JSON.parse(read('node_modules/firebase/package.json')).version !== sdk) throw new Error(`firebase di package.json harus ${sdk}, sama dengan sync.js`);
for (const f of ['app', 'auth', 'firestore'].map(n => `firebase-${n}.js`)) {
  const out = read('node_modules/firebase/' + f).replaceAll(`https://www.gstatic.com/firebasejs/${sdk}/`, './');
  if (out.includes('gstatic.com/firebasejs')) throw new Error(f + ' masih mengambil dari internet');
  writeFileSync(W + 'firebase/' + f, out);
}
let css = '';
for (const [pkg, name, weights] of [['inter', 'Inter', [400, 500, 600, 700]], ['zen-kaku-gothic-new', 'Zen Kaku Gothic New', [500, 700]]]) for (const w of weights) {
  const f = `${pkg}-latin-${w}-normal.woff2`; cpSync(`node_modules/@fontsource/${pkg}/files/${f}`, W + 'fonts/' + f);
  css += `@font-face{font-family:"${name}";font-weight:${w};font-display:swap;src:url(${f}) format("woff2")}\n`;
}
writeFileSync(W + 'fonts/fonts.css', css);
const html = read('index.html').replace(/ *<link rel="(preconnect|manifest|apple-touch-icon)"[^>]*>\n/g, '')
  .replace(/https:\/\/fonts\.googleapis\.com[^"]*/, 'fonts/fonts.css');
if (/https?:\/\//.test(html)) throw new Error('index.html masih memakai alamat internet');
writeFileSync(W + 'index.html', html);
console.log('www/', readdirSync(W).join(' '));
