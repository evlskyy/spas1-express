# PANDUAN SETUP LENGKAP — spas1 exPress
### Dari file ZIP → VS Code → Supabase → OAuth Google & Apple → Deploy finish

Ikuti fase berurutan. Setiap fase punya ✅ checklist. Estimasi total: 45–90 menit
(tergantung verifikasi akun Apple/Google).

> **Prasyarat:** VS Code, Git, Python 3, browser modern.
> Akun: GitHub (gratis), Cloudflare (gratis), Supabase (gratis), Google Cloud (gratis),
> Apple Developer (**berbayar $99/tahun** — bila belum punya, lewati Fase 4; login Google + OTP email tetap lengkap).

---

## FASE 1 — ZIP → VS Code → jalan lokal

1. Unduh `spas1-express.zip` → ekstrak:
   ```bash
   unzip spas1-express.zip -d ~/projects/
   cd ~/projects/spas1-express
   ```
2. Buka di VS Code:
   ```bash
   code .
   ```
   (atau VS Code → **File → Open Folder…** → pilih folder `spas1-express`)
3. Untuk melihat UI saja, bisa gunakan **Live Server**. Namun OAuth Google/Apple memerlukan Cloudflare Pages Function, jadi Live Server tidak cukup.
4. Untuk menguji login OAuth secara lokal, build dan jalankan Wrangler dari root proyek:
   ```bash
   python3 tools/build.py
   npx wrangler pages dev dist --port 5500
   ```
   Buka `http://localhost:5500`. Buat file `.dev.vars` di root proyek (jangan commit):
   ```dotenv
   TURNSTILE_SECRET_KEY="1x0000000000000000000000000000000AA"
   TURNSTILE_ALLOWED_HOSTNAMES="localhost"
   ```
   `.dev.vars` diabaikan Git. Di localhost, aplikasi otomatis memakai pasangan test key Turnstile; domain publik tetap memakai site key produksi dari `js/config.js`.
5. Untuk UI saja tanpa OAuth, alternatifnya jalankan `python3 -m http.server 8000` lalu buka `http://localhost:8000`.
6. Jalankan uji logika: `node tools/test.js` → 16 tes.

✅ Checklist: aplikasi terbuka di localhost, Cloudflare Pages Function aktif untuk uji OAuth, Supabase terkonfigurasi, seluruh tes logika PASS. Tanpa konfigurasi Supabase, login sengaja dinonaktifkan.

---

## FASE 2 — Project Supabase + schema + isi `js/config.js`

1. Buka [supabase.com](https://supabase.com) → **New project**:
   - Organization: buat/pilih; Name: `spas1-express`; Region: **Southeast Asia (Singapore)**.
   - Database password: buat & simpan (tidak dipakai frontend).
2. Tunggu project siap → **SQL Editor → New query** → tempel **seluruh isi `supabase/schema.sql`** → **Run**.
   Hasil: tabel dasar, RLS, trigger hash-chain, bucket, realtime, dan profil otomatis.
3. Buat query kedua dan jalankan **seluruh isi `supabase/platform.sql`**.
   Jalankan setelah `schema.sql`: migrasi ini menambahkan role pelanggan/mitra/staf,
   approval Super Admin, tarif server, pesanan dan pembayaran manual, tracking publik
   tanpa alamat lengkap, serta chat.
4. **Project Settings → API** → salin:
   - **Project URL** (bentuk `https://abcdefgh.supabase.co`)
   - **anon public** key (JWT panjang diawali `eyJ…`) — *bukan* `service_role`!
5. Isi `js/config.js` di VS Code (ganti URL, anon key, dan site key Turnstile):
   ```js
   globalThis.SPAS1_CONFIG = {
     turnstileSiteKey: 'SITE_KEY_PUBLIK_CLOUDFLARE',
     supabase: {
       url: 'https://abcdefgh.supabase.co',          // ← Project URL Anda
       anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.…' // ← anon public key Anda
     }
   };
   ```
   > Anon key boleh dipakai di frontend karena akses dibatasi RLS. Jangan pernah menaruh
   > `service_role` atau secret Turnstile di frontend, commit, chat, atau email.
6. **Authentication → Providers → Email**: pastikan aktif (OTP email bawaan, gratis).
   **Authentication → MFA**: aktifkan **TOTP**. Di **Authentication → Bot and Abuse
   Protection**, aktifkan CAPTCHA Turnstile dan masukkan **secret key** Turnstile.
7. **Authentication → URL Configuration**:
   - Site URL: `http://localhost:5500` (sementara untuk dev; diganti domain produksi di Fase 7).
   - Additional Redirect URLs: `http://localhost:5500/**`, `http://localhost:8000/**`.
8. Jalankan aplikasi melalui Wrangler (Fase 1) → halaman login Supabase tampil → uji **OTP Email**:
   masukkan email Anda → Kirim Kode OTP → cek inbox (dan spam) → masukkan 8 digit. Pelanggan terverifikasi akan diarahkan ke Profil untuk melihat pesanan dan status pengiriman.
9. Setelah akun admin berhasil mendaftar, jalankan di **SQL Editor** untuk memberi role
   Super Admin pertama (ganti alamat email; query harus mengubah tepat satu baris):
   ```sql
   update public.profiles
   set role = 'super_admin'
   where id = (select id from auth.users where email = 'admin@domainanda.id');
   ```
   Keluar lalu masuk kembali agar sesi memuat role baru.
10. Cek di Supabase **Table Editor → profiles / audit_log**: baris user & event login muncul.
   Verifikasi rantai server:
   ```sql
   select seq, type, actor, left(hash,10) as hash, left(prev_hash,10) as prev
   from audit_log order by seq desc limit 10;
   ```

✅ Checklist: kedua SQL file berhasil dijalankan berurutan, config.js terisi, login OTP email
asli berhasil, akun Super Admin pertama siap, baris audit muncul di server.

---

## FASE 3 — OAuth GOOGLE dari nol

### 3a. Google Cloud Console
1. [console.cloud.google.com](https://console.cloud.google.com) → project baru: nama `spas1-express`.
2. **APIs & Services → OAuth consent screen** (UI baru: *Google Auth Platform → Branding*):
   - User type: **External** → Create.
   - App name: `spas1 exPress`; User support email & Developer contact: email Anda.
   - Scopes: biarkan default (`openid`, `email`, `profile`) — cukup untuk login.
   - **Audience/Test users**: tambahkan Gmail Anda selagi status *Testing*;
     bila ingin semua orang bisa login: **Publish app** (Production).
3. **Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**; Name: `spas1-web`.
   - **Authorized JavaScript origins**:
     ```
     http://localhost:5500
     http://localhost:8000
     https://DOMAIN-PRODUKSI-ANDA        (diisi lagi setelah Fase 7)
     ```
   - **Authorized redirect URIs** (harus persis):
     ```
     https://PROJECTREF.supabase.co/auth/v1/callback
     ```
   - Create → salin **Client ID** dan **Client secret**.

### 3b. Supabase
4. **Authentication → Providers → Google** → Enable → tempel Client ID + Client secret → Save.
   (Callback URL yang ditampilkan Supabase harus sama dengan redirect URI di langkah 3.)
5. Uji: reload aplikasi → **Lanjut dengan Google** → pilih akun → kembali ke aplikasi dalam keadaan login.
   Cek **Authentication → Users**: user baru dengan provider `google`.

✅ Checklist: consent screen dibuat, client ID web dibuat, provider Google aktif, login Google asli berhasil lokal.

**Error umum:** `redirect_uri_mismatch` → redirect URI di Google belum persis sama dengan callback Supabase;
`access_blocked` → app masih Testing dan email belum masuk Test users.

---

## FASE 4 — OAuth APPLE dari nol (butuh Apple Developer berbayar)

### 4a. Apple Developer portal
1. [developer.apple.com/account](https://developer.apple.com/account) → login (membership aktif).
   Catat **Team ID** (halaman Membership / pojok kanan atas).
2. **Certificates, Identifiers & Profiles → Identifiers → ＋ → App IDs → App**:
   - Description: `spas1 exPress`; Bundle ID: *Explicit* `com.spas1.express`.
   - Capability **Sign in with Apple**: biarkan aktif (default) → Continue → Register.
3. **Identifiers → ＋ → Services IDs**:
   - Description: `spas1 exPress Web`; Identifier: `com.spas1.express.web` → Register.
   - Buka Services ID itu → centang **Sign in with Apple** → **Configure**:
     - Primary App ID: `com.spas1.express`.
     - **Domains and Subdomains**: domain produksi Anda (mis. `spas1-express.pages.dev` atau domain kustom).
     - **Return URLs**: `https://PROJECTREF.supabase.co/auth/v1/callback` → Save.
   - Unduh **domain verification file** bila diminta → simpan sebagai
     `apple-developer-domain-association.txt` di **root proyek** (build otomatis menyertakannya ke `dist/`).
     > Login Apple web butuh domain HTTPS publik yang terverifikasi — uji Apple **setelah deploy** (Fase 7),
     > atau pakai tunnel HTTPS (Cloudflare Tunnel/ngrok) dan daftarkan domain tunnel itu.
4. **Keys → ＋**: Name `spas1 SIWA Key` → centang **Sign in with Apple** → Configure →
   Primary App ID `com.spas1.express` → Continue → Register → **Download file `.p8`**
   (hanya bisa diunduh SEKALI — simpan aman, jangan commit; sudah di-gitignore via pola kunci? tambahkan `*.p8` ke .gitignore bila menyimpan di repo folder).
   Catat **Key ID** yang tampil.

### 4b. Supabase
5. **Authentication → Providers → Apple** → Enable:
   - **Client IDs**: `com.spas1.express.web`
   - **Team ID**: dari langkah 1
   - **Key ID**: dari langkah 4
   - **Secret Key**: tempel **seluruh isi file `.p8`** (termasuk baris BEGIN/END PRIVATE KEY).
     Supabase membuat & merotasi client-secret JWT ES256 otomatis.
   - Save.
6. Bila dashboard/kebijakan Anda meminta client-secret JWT jadi (bukan .p8), buat dengan tool bawaan:
   ```bash
   node tools/apple-secret.mjs TEAM_ID KEY_ID ./AuthKey_XXXX.p8 com.spas1.express.web
   # mencetak JWT ES256 berlaku 180 hari (maksimum Apple 6 bulan)
   ```
7. Uji setelah deploy: **Lanjut dengan Apple** → autentikasi Apple → kembali login.

✅ Checklist: App ID + Services ID + Key dibuat, domain terverifikasi, provider Apple aktif, login Apple berhasil di domain HTTPS.

---

## FASE 5 — Uji LIVE lokal end-to-end

1. Wrangler Pages Dev jalan dari Fase 1 (`http://localhost:5500`).
2. Login Google → buat absensi Jam Masuk (izinkan kamera & lokasi saat diminta) → konfirmasi.
3. Supabase **Table Editor → attendance**: baris muncul dengan `lat/lng/score/hash`.
4. Paket & Resi → generate resi → **Table Editor → parcels & parcel_events** terisi;
   buka halaman lacak di **browser lain / mode incognito** → resi terlacak dari server (policy baca publik).
5. Audit → Verifikasi Integritas (lokal) + query SQL server (Fase 2 langkah 8) → keduanya utuh.
6. (Opsional) MFA TOTP: Supabase Dashboard → Authentication → users → atau enroll via aplikasi:
   setelah login, bila faktor TOTP terdaftar dan sesi aal1, aplikasi otomatis menampilkan modal kode authenticator.

✅ Checklist: absensi & paket tersinkron server, lacak publik lintas perangkat bekerja, audit server utuh.

---

## FASE 6 — Push ke GitHub + GitHub Pages

1. Buat repo kosong di github.com (nama `spas1-express`, tanpa README).
2. Terminal VS Code:
   ```bash
   git init -b main
   git add .
   git commit -m "spas1 exPress PWA v1.0 + Supabase live"
   git remote add origin https://github.com/USERNAME/spas1-express.git
   git push -u origin main
   ```
   > Pastikan `js/config.js` berisi anon key (aman) dan **tidak** ada `.p8`/`service_role` ter-commit.
3. Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Workflow `.github/workflows/deploy.yml` otomatis jalan (tab **Actions**): build `dist/` → deploy.
5. URL produksi: `https://USERNAME.github.io/spas1-express/` (muncul di tab Actions / Settings Pages).

✅ Checklist: repo ter-push, Actions hijau, situs terbuka di URL GitHub Pages (HTTPS).

---

## FASE 7 — Cloudflare Pages + kunci konfigurasi produksi

**Opsi A — CLI untuk situs statis (tanpa Pages Functions):**
```bash
npm i -g wrangler
wrangler login
python3 tools/build.py
npx wrangler pages deploy dist --project-name spas1-express
```
**Opsi B — Git integration (auto-deploy tiap push):**
Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git** → pilih repo:
- Build command: `python3 tools/build.py`
- Build output directory: `dist`
- Branch: `main`
Hasil: `https://spas1-express.pages.dev` (atau domain kustom Anda).

**Kunci konfigurasi setelah punya domain produksi** (lakukan untuk domain yang dipakai):
1. Supabase **Authentication → URL Configuration**:
   - Site URL: `https://DOMAIN-PRODUKSI`
   - Redirect URLs tambah: `https://DOMAIN-PRODUKSI/**`, `https://USERNAME.github.io/spas1-express/**`
2. Google Cloud **Credentials → OAuth client**: tambahkan origin `https://DOMAIN-PRODUKSI`.
3. Apple Services ID: pastikan domain produksi terdaftar + file verifikasi ter-host
   (cek `https://DOMAIN-PRODUKSI/apple-developer-domain-association.txt` bila dipakai).
4. Push ulang / redeploy bila ada perubahan file.

✅ Checklist: situs produksi HTTPS hidup di Cloudflare dan/atau GitHub Pages; redirect allowlist lengkap.

### Cloudflare Pages Functions untuk Turnstile & WhatsApp

Endpoint di `functions/` memerlukan **Cloudflare Pages Git integration**. Hubungkan repo
dengan root proyek, pertahankan folder `functions/` di root (jangan menaruhnya di `dist/`),
dan set build command `python3 tools/build.py`, output `dist`. GitHub Pages dan unggah statis
langsung tidak menjalankan Functions.

Di Cloudflare Pages → **Settings → Variables and Secrets**, isi untuk Production (dan Preview
jika diuji):

| Secret/variable | Nilai |
|---|---|
| `TURNSTILE_SECRET_KEY` | Secret key Turnstile, jangan masukkan ke config frontend |
| `TURNSTILE_ALLOWED_HOSTNAMES` | Host yang boleh, dipisah koma; contoh `spas1-express.pages.dev,domainanda.id` |
| `SUPABASE_URL` | URL project Supabase |
| `SUPABASE_ANON_KEY` | Anon key untuk memvalidasi access token |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role khusus server; wajib rahasia |
| `WHATSAPP_ACCESS_TOKEN` | Token Meta WhatsApp Cloud API |
| `WHATSAPP_PHONE_NUMBER_ID` | ID nomor pengirim Meta |
| `WHATSAPP_ADMIN_NUMBER` | Nomor admin dalam format internasional |
| `WHATSAPP_ADMIN_TEMPLATE` | Template notifikasi tiga parameter yang disetujui Meta |
| `WHATSAPP_APP_SECRET` | App Secret Meta untuk validasi signature webhook |
| `WHATSAPP_VERIFY_TOKEN` | Token buatan Anda untuk handshake webhook |
| `WHATSAPP_GRAPH_API_VERSION` | Opsional; default `v23.0` |

Di Meta Developer, set callback webhook ke `https://DOMAIN/api/whatsapp/webhook`, masukkan
verify token yang sama, lalu subscribe ke pesan. Template notifikasi harus memiliki tiga
parameter body: nama pelanggan, nomor telepon, dan isi pesan.

**Batasan OAuth:** Turnstile di endpoint Pages melindungi tombol/alur OAuth di aplikasi,
tetapi endpoint OAuth Supabase masih dapat dipanggil langsung tanpa widget. Ini bukan
proteksi CAPTCHA server-side untuk OAuth.

---

## FASE 8 — Verifikasi finish (checklist akhir)

Di perangkat nyata (HP Android/iOS + desktop), buka URL produksi:
- [ ] Tombol **Instal Aplikasi** / menu browser → install PWA → ikon spas1 muncul di home screen.
- [ ] Login **Google** berhasil; login **Apple** berhasil (bila diaktifkan); **OTP email** terkirim asli.
- [ ] 2FA: tantangan TOTP muncul bila faktor terdaftar; perangkat tepercaya melewati OTP sesuai setting.
- [ ] Absensi 4 tahap: kamera live aktif (bukan SIM), GPS live + geofence, snapshot & hash tersimpan.
- [ ] Riwayat absensi muncul di perangkat lain setelah login (pull lintas perangkat).
- [ ] Generate resi → lacak publik tanpa login → timeline + audit utuh; realtime update saat kurir memproses tahap.
- [ ] Audit → Verifikasi Integritas hijau; query SQL server menunjukkan rantai hash bersambung.
- [ ] Mode pesawat → aplikasi tetap terbuka dari cache (service worker); kembali online → sync.
- [ ] Lighthouse (DevTools) → kategori PWA installable ✓.

🎉 **FINISH.** Aplikasi single-app PWA dengan backend Supabase, OAuth Google/Apple, 2FA OTP/TOTP,
absensi biometrik+GPS, dan pelacakan resi teraudit sudah produksi.

---

## Troubleshooting cepat

| Gejala | Penyebab & solusi |
|---|---|
| `redirect_uri_mismatch` (Google) | Redirect URI Google ≠ callback Supabase. Samakan persis `https://REF.supabase.co/auth/v1/callback` |
| `access_blocked` (Google) | Consent masih Testing → tambahkan Test users atau Publish |
| OTP email tidak masuk | Cek spam; limit 3–4 email/jam per alamat bawaan; tunggu atau pakai alamat lain |
| Login Apple gagal di localhost | Apple web wajib domain HTTPS terverifikasi → uji setelah deploy / tunnel |
| Apple `invalid_client` | Secret JWT kedaluwarsa (maks 6 bulan) → regenerasi via `tools/apple-secret.mjs` atau andalkan rotasi otomatis Supabase (.p8) |
| Kamera/GPS tidak muncul | Bukan HTTPS/localhost, atau izin ditolak → situs HTTPS + izinkan; fallback Mode Simulasi otomatis |
| Service worker tidak aktif | Situs di-http non-localhost → deploy HTTPS; cek `Pengaturan → status SW` |
| Data tidak sync | `js/config.js` kosong/salah → isi url+anonKey; pastikan kedua migrasi dan RLS sudah dijalankan |
| `relation … does not exist` | Jalankan `schema.sql` lalu `platform.sql` secara berurutan |
| `function digest(text, unknown) does not exist` | Gunakan file SQL terbaru: `pgcrypto` kini dipanggil sebagai `extensions.digest`; jalankan ulang `schema.sql`, lalu `platform.sql` |
| `Verifikasi Turnstile belum dikonfigurasi` | Periksa site key di `js/config.js`, secret dan hostname di Cloudflare Pages |
| Endpoint `/api/...` 404 | Deploy lewat Git integration; direct upload / GitHub Pages tidak menjalankan Functions |
| Install PWA tidak muncul | iOS: Share → Add to Home Screen; Android: menu ⋮ → Install; butuh manifest+SW+HTTPS |

## Keamanan produksi (wajib baca)
- Hanya **anon key** di frontend; `service_role` hanya di server/edge function bila diperlukan.
- File `.p8` Apple & password DB: jangan commit (`.gitignore` sudah menutup `.env*`; tambah `*.p8` bila disimpan lokal di folder repo).
- Tabel `attendance` & `audit_log` sengaja **tanpa policy UPDATE/DELETE** = append-only; jangan menambah policy update demi "kemudahan edit".
- Pengenalan wajah saat ini membandingkan vektor gambar secara lokal dan bukan pemeriksaan liveness tersertifikasi. Untuk kebijakan biometrik yang ketat, gunakan SDK liveness tersertifikasi (kolom `face_sig`/bucket sudah siap).
- Rate-limit OTP & proteksi mock-location disarankan di lapisan server bila skala publik.
