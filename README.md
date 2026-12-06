# spas1 exPress — PWA Absensi Karyawan & Layanan Pengiriman

PWA spas1 exPress memakai frontend vanilla JavaScript dan Supabase untuk autentikasi serta data produksi:

- **Landing page publik** dengan brand biru azure `#007FFF`, logo & ikon khas spas1 exPress.
- **Autentikasi Supabase**: OAuth Google atau OTP email, lalu MFA TOTP wajib untuk semua role. Tombol Apple memberi pemberitahuan bahwa login belum tersedia; SMS OTP tidak digunakan.
- **Absensi 4 tahap**: Jam Masuk → Jam Pulang → Masuk Lembur → Pulang Lembur, dengan akses kamera, GPS live, dan geofence. Mode produksi menolak pemindaian simulasi dan GPS yang tidak tersedia.
- **Pelacakan paket** dari data server, timeline perjalanan, barcode, dan RPC publik terbatas yang tidak mengembalikan alamat atau nama penerima.
- **Jejak audit** disimpan di Supabase; trigger server menghitung ulang hash. Absensi, paket, pembayaran, dan profil dilindungi kebijakan RLS.
- Pesanan publik, pembayaran, estimasi ongkir, service point, formulir kemitraan, dan pusat bantuan anti-penipuan.
- Pemilihan alamat offline seluruh Indonesia: provinsi → kabupaten/kota → kecamatan → desa/kelurahan → kode pos.
- **PWA**: manifest + service worker untuk cache app shell, ikon 192/512/maskable, shortcut, install prompt. Login dan perubahan data produksi tetap memerlukan koneksi.
- **Tema**: pilihan light/dark yang tersimpan di perangkat, dengan toggle di header publik.

## Menjalankan

```bash
cd <folder ini>
python3 -m http.server 8000 --bind 0.0.0.0
# buka http://localhost:8000
```

> Kamera, GPS, dan service worker membutuhkan **HTTPS atau localhost**.
> Isi `js/config.js` dengan URL dan publishable key Supabase. Jika backend belum dikonfigurasi, login dinonaktifkan dan aplikasi tidak menerima akun atau OTP simulasi.

## Catatan produksi

- Jangan menaruh `service_role`, secret Turnstile, atau kredensial privat di frontend. Supabase publishable key dan Turnstile site key memang publik.
- Tanda tangan wajah saat ini diproses di perangkat dan bukan SDK liveness/FaceMatch tersertifikasi; jangan menganggapnya sebagai pemeriksaan liveness bersertifikat.
- Estimasi ongkir berbasis zona bukan tarif final mitra pengiriman.
- `dist/` dibuat saat build dan tidak perlu di-commit; Cloudflare Pages dapat menjalankan `python3 tools/build.py`.

## Struktur

```
index.html            shell SPA
styles.css            design system
manifest.webmanifest  PWA manifest
sw.js                 service worker offline-first
js/util.js            SHA-256, storage, modal/toast, ikon SVG
js/data.js            cache lokal, rantai audit, resi, absensi
js/regions.js         selector alamat bertingkat dan pencarian kode pos
data/regions.js       dataset wilayah nasional (38 provinsi, 514 kab/kota, 7.285 kecamatan, 83.762 desa/kelurahan)
data/NOTICE.txt       sumber, lisensi, dan catatan akurasi kode pos
tools/update_regions.py refresh dataset dari sumber berlisensi
js/auth.js            OAuth Google + OTP email + gerbang MFA TOTP
js/face.js            pemindaian wajah on-device; tanpa fallback simulasi saat produksi
js/views-public.js    landing, lacak, modal publik
js/views-app.js       shell app, dashboard, absensi, GPS
js/views-ops.js       paket/resi, audit, pengaturan
js/app.js             router hash, boot, PWA
icons/                logo SVG + ikon PWA PNG
assets/hero.jpg       banner hero
supabase/schema.sql   skema Postgres + RLS + trigger audit chain server
supabase/platform.sql role, kebijakan data, pembayaran, dan RPC
supabase/security_hardening.sql  enforcement MFA AAL2 dan privilege hardening
js/config.js          Supabase URL/publishable key + Turnstile site key
js/backend.js         Supabase Auth, sync, realtime, dan RPC server
tools/build.py        build dist/ (deploy) & dist-single/ (satu file HTML)
wrangler.toml         Cloudflare Pages
.github/workflows/    deploy otomatis GitHub Pages
```

## Deploy & backend

Lihat **DEPLOY.md**: Cloudflare Pages (Wrangler/Git), GitHub Pages (Actions),
aktivasi backend **Supabase** (schema.sql + `js/config.js`), dan build
**single-file** (`python3 tools/build.py --single`).

```bash
python3 tools/build.py            # dist/ siap deploy
python3 tools/build.py --single   # dist-single/index.html (satu file portabel)
node tools/test.js                # uji logika inti dan data wilayah
```

Data wilayah mengikuti Kepmendagri No. 300.2.2-2430 Tahun 2025 dari
[`@nusawilayah/data`](https://github.com/cuikww/nusawilayah) dan disertakan
secara lokal agar pilihan alamat tetap tersedia offline. Kode pos merupakan
data best-effort; periksa `data/NOTICE.txt`. Untuk memperbarui dataset,
jalankan `python3 tools/update_regions.py` lalu build ulang.
Data wilayah bukan daftar cabang/gerai spas1. Pencarian service point hanya
memastikan wilayah dan kode pos; data gerai resmi perlu disediakan terpisah.
