/* ============ spas1 exPress — config.js ============
 * Supabase wajib untuk login dan fitur operasional produksi.
 * Jika belum diisi, login dinonaktifkan agar tidak memakai akun simulasi.
 * Panduan lengkap dari nol: PANDUAN-SETUP.md (Fase 2).
 *
 * Cara dapat nilai: Supabase Dashboard → Project Settings → API
 *   url     = Project URL      (bentuk https://elebrskwqessxqdaqdrv.supabase.co)
 *   anonKey = anon public key  (JWT diawali eyJ… — aman di frontend, dilindungi RLS)
 *
 * Contoh isi final:
 *   globalThis.SPAS1_CONFIG = {
 *     turnstileSiteKey: 'SITE_KEY_PUBLIK',
 *     supabase: {
 *       url: 'https://elebrskwqessxqdaqdrv.supabase.co',
 *       anonKey: 'sb_publishable_O9X3gTb7lQDyojRsYDF0MA_5dbWfpI3'
 *     }
 *   };
 *
 * Jangan commit kunci service_role, secret Turnstile, atau file .p8 Apple.
 * Anon key dan site key Turnstile adalah nilai publik; secret tetap di dashboard server.
 */
const localDevelopment = ['localhost', '127.0.0.1'].includes(location.hostname);
globalThis.SPAS1_CONFIG = {
  apiBaseUrl: location.hostname === 'evlskyy.github.io' ? 'https://express.spas1.my.id' : '',
  turnstileSiteKey: localDevelopment ? '1x00000000000000000000AA' : '0x4AAAAAAGhI0TAM9Tuzk0gT',
  supabase: {
    url: 'https://elebrskwqessxqdaqdrv.supabase.co',
    anonKey: 'sb_publishable_O9X3gTb7lQDyojRsYDF0MA_5dbWfpI3'
  }
};
