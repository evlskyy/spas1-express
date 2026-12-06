/* ============ spas1 exPress — app.js (router, boot, PWA) ============ */
'use strict';
window.A = window.A || {};
window._pageCleanup = null;
window._installEvt = null;

function parseHash() {
  const h = (location.hash || '#/').replace(/^#/, '');
  return h.split('/').filter(Boolean); // ['app','absensi'] etc.
}
function route() {
  if (window._pageCleanup) { try { window._pageCleanup(); } catch (e) {} window._pageCleanup = null; }
  while (_modals.length) closeModal();
  const seg = parseHash();
  const root = $('#app');
  window.scrollTo(0, 0);
  if (seg[0] === 'masuk') return viewLogin(root);
  if (seg[0] === 'daftar') return viewRegister(root, seg[1] || 'customer');
  if (seg[0] === 'profil' || seg[0] === 'pesanan') {
    if (!Backend.live || !DB.session || !DB.session.live || !DB.session.mfaVerified) { location.hash = '#/masuk'; return; }
    return viewCustomerProfile(root);
  }
  if (seg[0] === 'lacak') return viewTrack(root, seg[1] || '');
  if (seg[0] === 'app') {
    if (!Backend.live || !DB.session || !DB.session.live || !DB.session.mfaVerified) { location.hash = '#/masuk'; return; }
    const role = DB.profile && DB.profile.roleKey;
    if (Backend.live && role === 'customer') {
      location.hash = '#/';
      toast('Area aplikasi hanya tersedia untuk role staf yang telah disetujui.');
      return;
    }
    if (Backend.live && (role === 'agent' || role === 'vendor')) return viewPartnerPortal(root);
    if (Backend.live && !['courier', 'employee', 'super_admin'].includes(role)) {
      location.hash = '#/';
      toast('Role akun belum memiliki akses ke area aplikasi.', 'err');
      return;
    }
    if (seg[1] === 'admin') {
      if (!Backend.live || role !== 'super_admin') {
        location.hash = '#/app';
        toast('Halaman ini hanya untuk Super Admin.', 'err');
        return;
      }
      return viewAdmin(root);
    }
    if (Backend.live && seg[1] === 'absensi' && !['courier', 'employee', 'super_admin'].includes(role)) {
      location.hash = '#/app';
      toast('Fitur absensi hanya untuk karyawan dan kurir.', 'err');
      return;
    }
    if (seg[1] === 'absensi') return viewAbsensi(root);
    if (seg[1] === 'paket') return viewPaket(root);
    if (seg[1] === 'audit') return viewAudit(root);
    if (seg[1] === 'pengaturan') return viewSettings(root);
    return viewDash(root);
  }
  return viewHome(root);
}
window.refreshRoute = route;
window.addEventListener('hashchange', route);

/* delegasi aksi global */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  const fn = window.A[t.dataset.action];
  if (fn) {
    const dd = t.closest('details'); if (dd) dd.removeAttribute('open');
    const nav = $('#p-nav'); if (nav && nav.contains(t)) nav.classList.remove('open');
    fn(t, e);
  }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-action]')) {
    e.preventDefault();
    const fn = window.A[e.target.dataset.action];
    if (fn) fn(e.target, e);
  }
});

/* jam live WIB */
setInterval(() => {
  const now = Date.now();
  $$('[data-clock]').forEach(el => el.textContent = fmtT(now, true));
  $$('[data-clock-date]').forEach(el => el.textContent = fmtD(now) + ' · WIB');
}, 1000);

/* status jaringan */
function netUpdate() {
  const c = $('#net-chip');
  if (c) { c.className = 'net-chip ' + (navigator.onLine ? 'net-on' : 'net-off'); c.textContent = navigator.onLine ? '● Online' : '● Offline'; }
}
window.addEventListener('online', () => { netUpdate(); toast('Kembali online — data tersinkron lokal'); });
window.addEventListener('offline', () => { netUpdate(); toast('Mode offline — aplikasi tetap berjalan dari cache', 'warn'); });

/* PWA: service worker + install prompt */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js?v=spas1-v1.3.15').catch(() => {}); });
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  window._installEvt = e;
  if (parseHash()[0] === 'app' && !parseHash()[1]) route();
});
window.addEventListener('appinstalled', () => { toast('spas1 exPress terinstal sebagai aplikasi 🎉'); window._installEvt = null; });

/* boot */
(async () => {
  if (!Backend.live && DB.session && !DB.session.live) {
    DB.session = null; DB.profile = null; saveDB();
  }
  if (globalThis.Backend && Backend.live) {
      try { await Backend.init(); Backend.watchParcels(); }
      catch (e) {
        console.error('[backend] Supabase init failed', e);
        $('#app').innerHTML = '<div class="page"><div class="wrap" style="max-width:680px;padding:48px 16px"><div class="card card-pad center">' +
          '<h2>Backend belum dapat digunakan</h2><p class="muted" style="margin:12px 0">Periksa konfigurasi dan koneksi, lalu muat ulang. Login serta fitur aplikasi dinonaktifkan sampai backend pulih.</p>' +
          '<p class="small muted">' + esc(e.message) + '</p><button class="btn btn-primary" onclick="location.reload()">Coba Lagi</button></div></div></div>';
        return;
      }
  }
  route();
})();
