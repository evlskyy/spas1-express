# Deploy & Backend — spas1 exPress

## 1. Build

```bash
python3 tools/build.py            # -> dist/         situs siap deploy
python3 tools/build.py --single   # -> dist-single/index.html  SATU file portabel
```

`dist/` hanya berisi file situs (tanpa uploads/tools/zip). `_headers` & `_redirects` ikut disalin.

## 2. Cloudflare Pages

**CLI (Wrangler) — situs statis saja:**
```bash
npm i -g wrangler        # atau npx
wrangler login
python3 tools/build.py
npx wrangler pages deploy dist --project-name spas1-express
```
`wrangler.toml` sudah diset `pages_build_output_dir = "dist"`. Endpoint di `functions/`
tidak ikut pada alur unggah statis ini.

**Integrasi Git (dashboard Cloudflare → Workers & Pages → Create → Pages → Connect Git):**
| Setting | Nilai |
|---|---|
| Build command | `python3 tools/build.py` |
| Build output directory | `dist` |
| Branch produksi | `main` |

HTTPS otomatis → kamera, GPS, service worker, dan install PWA aktif penuh.

## 3. GitHub Pages

Workflow `.github/workflows/deploy.yml` sudah included:
1. Push repo ke GitHub (branch `main`).
2. Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push berikutnya otomatis build `dist/` dan deploy ke `https://USERNAME.github.io/REPO/`.

> Aplikasi memakai hash routing (`#/…`) dan path relatif, jadi aman di subpath GitHub Pages.

## 4. Backend Supabase (mode LIVE)

Arsitektur tetap **single app**: satu frontend PWA ini + Supabase sebagai backend terkelola (Auth, Postgres, Storage, Realtime). Tidak ada server sendiri yang perlu dirawat.

### Langkah
1. Buat project di [supabase.com](https://supabase.com) (region Singapore terdekat).
2. **SQL Editor** → jalankan `supabase/schema.sql` terlebih dahulu, lalu jalankan
   seluruh isi `supabase/platform.sql`. Jangan menukar urutannya. File kedua menambah
   role dan RLS platform, pengajuan/approval, pembayaran, tarif, chat, tracking publik
   yang tidak mengungkap alamat, serta RPC untuk operasi sensitif.
3. **Authentication → Providers**:
   - **Google**: aktifkan, isi Client ID/Secret dari Google Cloud Console (OAuth consent + authorized redirect `https://<project>.supabase.co/auth/v1/callback`).
   - **Apple**: aktifkan, isi Service ID/Team ID/Key ID/private key dari Apple Developer (Sign in with Apple).
   - **Phone (SMS OTP)**: aktifkan bila punya kredensial Twilio/MessageBird (opsional; OTP email gratis bawaan).
4. **Authentication → MFA**: aktifkan TOTP agar tantangan authenticator tersedia.
   Di **Authentication → Bot and Abuse Protection**, pilih Turnstile untuk proteksi CAPTCHA
   Supabase pada OTP, lalu isi secret key Turnstile di dashboard.
5. **Project Settings → API**: salin *Project URL* + *anon public key* ke `js/config.js`:
   ```js
   globalThis.SPAS1_CONFIG = {
     turnstileSiteKey: 'SITE_KEY_PUBLIK',
     supabase: { url: 'https://xxxx.supabase.co', anonKey: 'eyJ…' }
   };
   ```
6. Daftarkan akun pertama lewat OTP, lalu jadikan Super Admin pertama melalui **SQL Editor**
   (ganti alamat email):
   ```sql
   update public.profiles
   set role = 'super_admin'
   where id = (select id from auth.users where email = 'admin@domainanda.id');
   ```
   Pastikan tepat satu akun diperbarui. Jangan memberi role ini melalui frontend.
7. Build & deploy ulang. Mode LIVE menyediakan:
   - Tombol Google/Apple → OAuth 2.0 asli (redirect balik ke aplikasi).
   - OTP email/SMS → dikirim sungguhan oleh Supabase.
   - Absensi, paket, dan audit disimpan di Postgres; izin baca mengikuti role dan kepemilikan.
     Absensi/audit bersifat append-only dan hash dihitung ulang oleh trigger server.
   - Lacak publik menggunakan RPC terbatas yang tidak mengembalikan nama penerima/alamat.
     Perubahan paket antar perangkat memakai Supabase Realtime.

### Perilaku hybrid
- Lokal (`localStorage`) tetap menjadi cache UI. Data server ditarik saat login dan
  perubahan absensi/audit menampilkan error bila penulisan ke server gagal; koneksi
  kembali diperlukan untuk menyinkronkan operasi baru.
- Konfigurasi Supabase kosong = login dinonaktifkan; aplikasi tidak menyediakan akun atau OTP simulasi. Login dan perubahan data produksi membutuhkan koneksi.
- Jangan pernah menaruh `service_role` key di frontend. `anon` key aman karena semua akses dibatasi RLS.

### Catatan keamanan produksi
- Tanda tangan wajah berbasis korelasi vektor bukan pemeriksaan liveness tersertifikasi. Gunakan SDK liveness/FaceMatch sebelum mengandalkannya sebagai kontrol keamanan produksi.
- Tambahkan verifikasi mock-location di server (bandingkan `geo='sim'` + akurasi) bila diperlukan kebijakan ketat.
- OTP WhatsApp: Supabase tidak native WA — gunakan Auth Hook ke Twilio Verify, atau pertahankan channel email/SMS.
- Turnstile yang diverifikasi oleh Pages Function membatasi alur UI OAuth saja. OAuth
  Supabase tetap dapat dipanggil langsung tanpa widget; ini bukan enforcement CAPTCHA
  server-side untuk OAuth.

## 5. Cloudflare Pages Functions (Turnstile & WhatsApp)

Gunakan **Cloudflare Pages Git integration** agar endpoint server aktif. Hubungkan repo
dengan root proyek, build command `python3 tools/build.py`, output `dist`; biarkan folder
`functions/` di root repo (jangan pindahkan ke `dist/`). Unggah statis langsung dan
GitHub Pages tidak menjalankan endpoint ini.

Atur nilai rahasia di **Cloudflare Pages → Settings → Variables and Secrets** (Production
dan Preview sesuai kebutuhan):

| Nama | Kegunaan |
|---|---|
| `TURNSTILE_SECRET_KEY` | Secret Turnstile, hanya server |
| `TURNSTILE_ALLOWED_HOSTNAMES` | Host yang diizinkan, dipisah koma |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Validasi sesi untuk endpoint chat |
| `SUPABASE_SERVICE_ROLE_KEY` | Akses server-only untuk inbox/webhook; jangan pernah di frontend |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Meta WhatsApp Cloud API |
| `WHATSAPP_ADMIN_NUMBER`, `WHATSAPP_ADMIN_TEMPLATE` | Nomor admin dan template notifikasi yang disetujui Meta |
| `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Verifikasi signature dan handshake webhook Meta |
| `WHATSAPP_GRAPH_API_VERSION` | Opsional; default `v23.0` |

Di Meta Developer, arahkan webhook ke `https://DOMAIN/api/whatsapp/webhook`, isi verify
token yang sama dengan `WHATSAPP_VERIFY_TOKEN`, lalu aktifkan subscription pesan. Uji
pengiriman dengan nomor dan template yang sudah disetujui Meta. Jangan menaruh secret
di `js/config.js`, repo, atau browser.

## 6. Single-file app

`python3 tools/build.py --single` menghasilkan **satu `index.html`** (~1 MB) dengan CSS, seluruh JS, hero, dan ikon ter-inline (data URI). Bisa dikirim via chat/email dan dibuka langsung tanpa server.
Trade-off: tanpa manifest/service worker (offline cache & install PWA tidak tersedia di mode ini); kamera/GPS tetap bekerja karena `file://` dianggap secure context di browser modern. Untuk PWA penuh, gunakan `dist/` + HTTPS.
