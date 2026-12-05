/* ============ spas1 exPress — views-app.js (shell, dashboard, absensi, GPS) ============ */
'use strict';
window.A = window.A || {};

/* ---- GPS live + fallback simulasi ---- */
const GEO = { fix: null, watchId: null, simTimer: null };
function simFix() {
  const o = DB.settings.office;
  const f = { lat: o.lat + (randInt(240) - 120) / 100000, lng: o.lng + (randInt(240) - 120) / 100000, acc: 10 + randInt(16), ts: Date.now(), geo: 'sim' };
  GEO.fix = f; return f;
}
function startGeoWatch(cb) {
  if (!navigator.geolocation) {
    if (Backend.live) { cb(null); return; }
    cb(simFix()); GEO.simTimer = setInterval(() => cb(simFix()), 6000); return;
  }
  let gotLive = false, unavailableSent = false;
  const unavailable = () => {
    if (unavailableSent) return;
    unavailableSent = true;
    cb(null);
  };
  GEO.watchId = navigator.geolocation.watchPosition(pos => {
    gotLive = true;
    unavailableSent = false;
    GEO.fix = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 30), ts: Date.now(), geo: 'live' };
    cb(GEO.fix);
  }, () => {
    if (gotLive) return;
    if (Backend.live) { unavailable(); return; }
    if (!GEO.simTimer) { cb(simFix()); GEO.simTimer = setInterval(() => cb(simFix()), 6000); }
  },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 8000 });
  setTimeout(() => {
    if (gotLive) return;
    if (Backend.live) { unavailable(); return; }
    if (!GEO.simTimer) { cb(simFix()); GEO.simTimer = setInterval(() => cb(simFix()), 6000); }
  }, 8000);
}
function stopGeoWatch() {
  if (GEO.watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(GEO.watchId);
  if (GEO.simTimer) clearInterval(GEO.simTimer);
  GEO.watchId = null; GEO.simTimer = null;
}
function getFixOnce() {
  return new Promise((resolve, reject) => {
    if (GEO.fix && Date.now() - GEO.fix.ts < 20000 && (!Backend.live || GEO.fix.geo === 'live')) return resolve(GEO.fix);
    if (!navigator.geolocation) return Backend.live
      ? reject(new Error('GPS tidak tersedia. Izinkan lokasi pada browser dan coba lagi.'))
      : resolve(simFix());
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true; clearTimeout(to);
      if (Backend.live) reject(new Error('Lokasi GPS tidak dapat diperoleh. Periksa izin lokasi dan coba lagi.'));
      else resolve(simFix());
    };
    const to = setTimeout(fail, 7000);
    navigator.geolocation.getCurrentPosition(pos => {
      if (settled) return; settled = true; clearTimeout(to);
      resolve(GEO.fix = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 30), ts: Date.now(), geo: 'live' });
    }, fail,
      { enableHighAccuracy: true, timeout: 6500, maximumAge: 15000 });
  });
}
const fenceDist = f => haversine(f.lat, f.lng, DB.settings.office.lat, DB.settings.office.lng);
const inFence = f => fenceDist(f) <= DB.settings.radius;
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
function gpsMapSVG(f) {
  const o = DB.settings.office, k = 25000;
  const x = f ? clampN(150 + (f.lng - o.lng) * k, 12, 288) : 150;
  const y = f ? clampN(85 - (f.lat - o.lat) * k, 12, 158) : 85;
  const fr = clampN(DB.settings.radius / 111320 * k, 10, 80);
  let grid = '';
  for (let gx = 30; gx < 300; gx += 30) grid += '<line x1="' + gx + '" y1="0" x2="' + gx + '" y2="170" stroke="#E2E8F0" stroke-width="1"/>';
  for (let gy = 25; gy < 170; gy += 25) grid += '<line x1="0" y1="' + gy + '" x2="300" y2="' + gy + '" stroke="#E2E8F0" stroke-width="1"/>';
  return '<svg viewBox="0 0 300 170" role="img" aria-label="Peta posisi GPS">' + grid +
    '<path d="M0 122 L300 92" stroke="#fff" stroke-width="7"/><path d="M84 0 L118 170" stroke="#fff" stroke-width="5"/>' +
    '<circle cx="150" cy="85" r="' + fr + '" fill="rgba(0,127,255,.10)" stroke="#007FFF" stroke-width="1.4" stroke-dasharray="5 4"/>' +
    '<rect x="143" y="78" width="14" height="14" rx="3" fill="#232B3A"/><text x="150" y="72" text-anchor="middle" font-size="9" font-weight="700" fill="#232B3A" font-family="system-ui">Kantor</text>' +
    (f ? '<circle cx="' + x + '" cy="' + y + '" r="6" fill="#007FFF" stroke="#fff" stroke-width="2.5"><animate attributeName="r" values="6;7.5;6" dur="1.6s" repeatCount="indefinite"/></circle><circle cx="' + x + '" cy="' + y + '" r="10" fill="none" stroke="#007FFF" stroke-width="2" opacity=".6"><animate attributeName="r" values="8;20" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values=".6;0" dur="1.6s" repeatCount="indefinite"/></circle>' : '') +
    '<text x="292" y="162" text-anchor="end" font-size="8" fill="#A6B0C0" font-family="system-ui">peta skematik offline ' + (f && f.geo === 'sim' ? '· SIMULASI' : '') + '</text></svg>';
}
function gpsInfoHTML(f) {
  if (!f) return '<div class="gps-kv"><span class="muted">Status</span><b>Mencari sinyal…</b></div>';
  const d = Math.round(fenceDist(f));
  return '<div class="gps-kv"><span class="muted">Latitude</span><b>' + f.lat.toFixed(6) + '</b></div>' +
    '<div class="gps-kv"><span class="muted">Longitude</span><b>' + f.lng.toFixed(6) + '</b></div>' +
    '<div class="gps-kv"><span class="muted">Akurasi</span><b>±' + f.acc + ' m</b></div>' +
    '<div class="gps-kv"><span class="muted">Jarak ke kantor</span><b>' + d + ' m</b></div>' +
    '<div class="gps-kv"><span class="muted">Sumber</span><b>' + (f.geo === 'live' ? 'GPS Live' : '<span class="tag-sim">SIMULASI</span>') + '</b></div>' +
    '<div style="margin-top:8px"><span class="chip ' + (inFence(f) ? 'chip-green' : 'chip-amber') + '"><span class="dot"></span>' + (inFence(f) ? 'Dalam area kantor' : 'Luar area kantor') + '</span></div>';
}

/* ---- shell aplikasi ---- */
const APP_NAV = [
  ['#/app', 'home', 'Beranda'], ['#/app/absensi', 'scan', 'Absensi'], ['#/app/paket', 'package', 'Paket & Resi'],
  ['#/app/audit', 'log-audit', 'Audit'], ['#/app/admin', 'shield', 'Super Admin'],
  ['#/app/pengaturan', 'settings', 'Pengaturan']
];
function appShell(title, active, content) {
  const p = DB.profile || { name: 'Karyawan', color: '#007FFF' };
  const nav = () => APP_NAV.filter(n => n[0] !== '#/app/admin' || (Backend.live && p.roleKey === 'super_admin'))
    .map(n => '<a href="' + n[0] + '" class="' + (active === n[0] ? 'active' : '') + '">' + icon(n[1]) + '<span>' + n[2] + '</span></a>').join('');
  return '<div class="page app-shell"><div class="a-top">' +
    '<a href="#/" class="logo-link" aria-label="Beranda publik">' + logoSVG() + '</a>' +
    '<span class="a-title">' + esc(title) + '</span>' +
    '<div class="a-top-right">' + themeToggleButton('app') + '<span class="net-chip ' + (navigator.onLine ? 'net-on' : 'net-off') + '" id="net-chip">' + (navigator.onLine ? '● Online' : '● Offline') + '</span>' +
    '<button class="a-user" data-action="user-menu"><span class="avatar" style="background:' + p.color + '">' + initials(p.name) + '</span><b>' + esc(p.name.split(' ')[0]) + '</b>' + icon('chevron-down') + '</button></div></div>' +
    '<div class="a-main"><aside class="a-side">' + nav() + '</aside>' +
    '<main class="a-content" id="a-content">' + content + '</main></div>' +
    '<nav class="a-bottom">' + nav() + '</nav></div>';
}
function userMenu() {
  const p = DB.profile, s = DB.session;
  const v = openModal(modalHead('Akun Saya') + '<div class="modal-body">' +
    '<div style="display:flex;gap:14px;align-items:center;margin-bottom:16px"><span class="avatar" style="width:52px;height:52px;font-size:19px;background:' + p.color + '">' + initials(p.name) + '</span>' +
    '<div><b style="font-size:16px;color:var(--navy)">' + esc(p.name) + '</b><div class="small muted">' + esc(p.email) + '</div>' +
    '<div class="small" style="margin-top:3px"><span class="chip chip-orange">' + esc(p.employeeId) + '</span> <span class="chip">' + (s.provider === 'google' ? 'Google' : 'Apple ID') + '</span></div></div></div>' +
    '<div class="kv"><span class="muted">Peran</span><b>' + esc(p.role) + '</b></div>' +
    '<div class="kv"><span class="muted">Login sejak</span><b>' + fmtDT(s.at) + '</b></div>' +
    '<div class="kv"><span class="muted">2FA</span><b class="badge-ok">Aktif (OTP ' + (DB.trusted && DB.trusted.until > Date.now() ? '+ perangkat tepercaya' : 'setiap login') + ')</b></div>' +
    '</div><div class="modal-foot"><button class="btn btn-danger" id="um-logout">' + icon('log-out') + ' Keluar</button><a class="btn btn-primary" href="#/app/pengaturan" data-action="modal-close">' + icon('settings') + ' Pengaturan</a></div>');
  $('#um-logout', v).onclick = () => { closeModal(); confirmModal('Keluar Akun', 'Akhiri sesi Anda sekarang?', logout, 'Ya, Keluar'); };
}

/* ---- dashboard ---- */
function greet() {
  const h = +fmtT(Date.now()).split(':')[0];
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 19 ? 'Selamat sore' : 'Selamat malam';
}
function viewDash(root) {
  if (!requireAuth()) return;
  const dk = todayKey(), sum = workSummary(dk), nxt = nextPunch(dk);
  const dashboardParcels = Backend.live ? DB.parcels.filter(parcel => parcel.server) : DB.parcels;
  let weekMs = 0;
  for (let i = 0; i < 7; i++) { const s = workSummary(dateKey(Date.now() - i * 86400000)); weekMs += s.regular + s.ot; }
  const active = dashboardParcels.filter(p => p.stage < 6).length;
  const va = verifyAudit();
  const slots = PUNCH_TYPES.map(t => {
    const rec = sum.r[t.key];
    const cls = rec ? 'done' : (nxt && nxt.key === t.key ? 'next' : 'lock');
    return '<div class="slot ' + cls + '"' + (cls === 'next' ? ' data-action="punch" data-type="' + t.key + '" role="button" tabindex="0"' : '') + '>' +
      '<div class="sic">' + icon(rec ? 'check' : t.icon) + '</div><b>' + t.label + '</b>' +
      '<div class="time">' + (rec ? fmtT(rec.ts) : '--:--') + '</div>' +
      '<div class="st">' + (rec ? 'Tercatat ✓' : cls === 'next' ? 'Ketuk untuk absen' : 'Terkunci') + '</div>' +
      (rec && rec.photo ? '<img class="snap" src="' + rec.photo + '" alt="Foto absensi">' : '') + '</div>';
  }).join('');
  const acts = [['#/app/absensi', 'scan', 'Absensi Wajah'], ['#/app/paket', 'package', 'Generator Resi'], ['#/lacak', 'search', 'Lacak Paket'], ['#/app/audit', 'log-audit', 'Verifikasi Audit']];
  const recent = DB.audit.slice(-6).reverse();
  root.innerHTML = appShell('Beranda', '#/app',
    (window._installEvt ? '<div class="install-banner">' + icon('smartphone') + ' Instal spas1 exPress sebagai aplikasi (PWA) — akses offline & layar penuh.<button class="btn btn-white btn-sm" data-action="install">Instal</button></div>' : '') +
    '<div class="dash-hero"><div><h2>' + greet() + ', ' + esc(DB.profile.name.split(' ')[0]) + '! 👋</h2>' +
    '<p>' + esc(DB.profile.employeeId) + ' · Shift ' + DB.settings.shiftStart + '–' + DB.settings.shiftEnd + ' WIB · ' + (nxt ? 'Berikutnya: <b>' + nxt.label + '</b>' : 'Semua absensi hari ini selesai ✓') + '</p></div>' +
    '<div class="big-clock"><div class="t" data-clock>--:--:--</div><div class="d" data-clock-date>WIB</div></div></div>' +
    '<div class="stat-row">' +
    '<div class="stat">' + icon('clock') + '<div class="v">' + fmtDur(weekMs) + '</div><div class="l">Jam kerja 7 hari</div></div>' +
    '<div class="stat">' + icon('package') + '<div class="v">' + active + '</div><div class="l">Paket aktif</div></div>' +
    '<div class="stat">' + icon('zap') + '<div class="v">' + dashboardParcels.length + '</div><div class="l">Resi teraudit</div></div>' +
    '<div class="stat">' + icon('shield-check') + '<div class="v" style="color:' + (va.ok ? 'var(--green)' : 'var(--red)') + '">' + (va.ok ? '100%' : 'ERR') + '</div><div class="l">Integritas audit (' + va.total + ')</div></div>' +
    '</div>' +
    '<div class="dash-grid">' +
    '<div class="card card-pad"><h4 class="ct">' + icon('scan') + ' Absensi Hari Ini <span class="right muted">' + fmtD(Date.now(), { weekday: undefined }) + '</span></h4>' +
    '<div class="slots">' + slots + '</div>' +
    '<div class="divider"></div><div style="display:flex;gap:8px;flex-wrap:wrap">' +
    '<span class="chip chip-blue">' + icon('clock') + ' Kerja: ' + fmtDur(sum.regular) + '</span>' +
    '<span class="chip chip-orange">' + icon('moon') + ' Lembur: ' + fmtDur(sum.ot) + '</span>' +
    (sum.late > 0 ? '<span class="chip chip-red">Terlambat ' + sum.late + ' mnt</span>' : (sum.r.masuk ? '<span class="chip chip-green">Tepat waktu ✓</span>' : '')) +
    '</div></div>' +
    '<div class="card card-pad"><h4 class="ct">' + icon('map-pin') + ' GPS Live <span class="right" id="gps-chip"></span></h4>' +
    '<div class="gps-map" id="gps-map">' + gpsMapSVG(GEO.fix) + '</div>' +
    '<div id="gps-info" style="margin-top:10px">' + gpsInfoHTML(GEO.fix) + '</div></div>' +
    '</div>' +
    '<div class="grid" style="grid-template-columns:repeat(4,1fr);margin-top:16px" id="quick-grid">' +
    acts.map(a => '<a class="qcard" href="' + a[0] + '" style="padding:16px"><span class="pic" style="width:38px;height:38px;border-radius:11px;background:var(--brand-soft);color:var(--brand);display:flex;align-items:center;justify-content:center">' + icon(a[1]) + '</span><div><h3 style="font-size:14px">' + a[2] + '</h3></div></a>').join('') +
    '</div>' +
    '<div class="card card-pad" style="margin-top:16px"><h4 class="ct">' + icon('activity') + ' Aktivitas Terbaru <a class="right" href="#/app/audit">Lihat semua</a></h4>' +
    recent.map(e => '<div style="display:flex;gap:12px;align-items:center;padding:9px 0;border-bottom:1px dashed var(--line)"><span style="color:var(--brand)">' + icon(auditIcon(e.type)) + '</span><div style="min-width:0"><b class="small" style="color:var(--navy)">' + esc(auditLabel(e.type)) + '</b><div class="mini-note mono">' + shortHash(e.hash) + ' · ' + esc(e.actor) + '</div></div><span class="small muted" style="margin-left:auto;flex:none">' + fmtT(e.ts) + '</span></div>').join('') +
    '</div>');
  const qg = $('#quick-grid', root);
  const mq = () => { qg.style.gridTemplateColumns = window.innerWidth < 720 ? 'repeat(2,1fr)' : 'repeat(4,1fr)'; };
  mq(); window.addEventListener('resize', mq);
  startGeoWatch(f => {
    const m = $('#gps-map'), inf = $('#gps-info'), ch = $('#gps-chip');
    if (!m) { stopGeoWatch(); return; }
    if (!f) {
      m.innerHTML = gpsMapSVG(null);
      inf.innerHTML = '<div class="gps-kv"><span class="muted">Status</span><b>GPS tidak tersedia — izinkan akses lokasi</b></div>';
      ch.innerHTML = '<span class="chip chip-red"><span class="dot"></span>TIDAK TERSEDIA</span>';
      return;
    }
    m.innerHTML = gpsMapSVG(f); inf.innerHTML = gpsInfoHTML(f);
    ch.innerHTML = '<span class="chip ' + (f.geo === 'live' ? 'chip-green' : 'chip-amber') + '"><span class="dot"></span>' + (f.geo === 'live' ? 'LIVE' : 'SIM') + '</span>';
  });
  window._pageCleanup = stopGeoWatch;
}
function auditIcon(t) {
  return ({ LOGIN: 'log-in', LOGOUT: 'log-out', ATTENDANCE: 'scan', RESI_GENERATED: 'package', PARCEL_STATUS: 'truck', OTP_SENT: 'key', OTP_OK: 'shield-check', OTP_FAIL: 'alert-triangle', OAUTH_OK: 'user', OAUTH_START: 'user', FACE_ENROLLED: 'camera', FACE_VERIFIED: 'scan', FACE_FAILED: 'alert-triangle', FACE_OVERRIDE: 'key', ORDER_CREATED: 'package', JOIN_REQUEST: 'heart', SYSTEM_SEED: 'zap', SETTINGS_UPDATE: 'settings', DATA_RESET: 'trash', AUDIT_VERIFY: 'shield-check', '2FA_SKIPPED_TRUSTED': 'shield', OTP_EXPIRED: 'alert-triangle' })[t] || 'activity';
}
function auditLabel(t) {
  return ({ LOGIN: 'Login berhasil', LOGOUT: 'Logout', ATTENDANCE: 'Absensi tercatat', RESI_GENERATED: 'Resi acak dibuat', PARCEL_STATUS: 'Status paket diperbarui', OTP_SENT: 'Kode OTP dikirim', OTP_OK: 'OTP terverifikasi', OTP_FAIL: 'OTP salah', OAUTH_OK: 'OAuth berhasil', OAUTH_START: 'OAuth dimulai', FACE_ENROLLED: 'Wajah didaftarkan', FACE_VERIFIED: 'Wajah terverifikasi', FACE_FAILED: 'Verifikasi wajah gagal', FACE_OVERRIDE: 'Persetujuan supervisor', ORDER_CREATED: 'Pesanan publik dibuat', JOIN_REQUEST: 'Pendaftaran mitra', SYSTEM_SEED: 'Data awal sistem', SETTINGS_UPDATE: 'Pengaturan diubah', DATA_RESET: 'Data lokal direset', AUDIT_VERIFY: 'Audit diverifikasi', '2FA_SKIPPED_TRUSTED': '2FA dilewati (perangkat tepercaya)', OTP_EXPIRED: 'OTP kedaluwarsa' })[t] || t;
}

/* ---- halaman absensi ---- */
function viewAbsensi(root) {
  if (!requireAuth()) return;
  const dk = todayKey(), sum = workSummary(dk), nxt = nextPunch(dk), s = DB.settings;
  const slots = PUNCH_TYPES.map(t => {
    const rec = sum.r[t.key];
    const cls = rec ? 'done' : (nxt && nxt.key === t.key ? 'next' : 'lock');
    return '<div class="slot ' + cls + '"' + (cls === 'next' ? ' data-action="punch" data-type="' + t.key + '" role="button" tabindex="0"' : '') + '>' +
      '<div class="sic">' + icon(rec ? 'check' : t.icon) + '</div><b>' + t.label + '</b>' +
      '<div class="time">' + (rec ? fmtT(rec.ts, true) : '--:--:--') + '</div>' +
      '<div class="st">' + (rec ? (rec.geo === 'sim' ? 'Tercatat · SIM' : 'Tercatat ✓') : cls === 'next' ? 'Ketuk untuk absen' : 'Selesaikan tahap sebelumnya') + '</div>' +
      (rec && rec.photo ? '<img class="snap" src="' + rec.photo + '" alt="Foto absensi">' : '') + '</div>';
  }).join('');
  const days = [...new Set(DB.attendance.map(a => a.date))].sort().reverse().slice(0, 10);
  const hist = days.map(d => {
    const sm = workSummary(d);
    return '<div class="card card-pad" style="margin-bottom:12px"><h4 class="ct">' + icon('calendar') + ' ' + fmtD(new Date(d + 'T05:00:00Z').getTime()) +
      '<span class="right"><span class="chip chip-blue">Kerja ' + fmtDur(sm.regular) + '</span> <span class="chip chip-orange">Lembur ' + fmtDur(sm.ot) + '</span></span></h4>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>JENIS</th><th>WAKTU (WIB)</th><th>LOKASI</th><th>WAJAH</th><th>AUDIT</th></tr></thead><tbody>' +
      recordsFor(d).map(r => '<tr><td><b>' + punchLabel(r.type) + '</b></td><td class="mono">' + fmtT(r.ts, true) + '</td>' +
        '<td class="mono small">' + r.lat.toFixed(5) + ', ' + r.lng.toFixed(5) + ' ' + (r.geo === 'sim' ? '<span class="tag-sim">SIM</span>' : '') + (r.inFence ? '' : ' <span class="chip chip-amber" style="font-size:10px">luar area</span>') + '</td>' +
        '<td><b style="color:var(--green)">' + r.score + '%</b></td><td class="mono muted">' + shortHash(r.hash) + '</td></tr>').join('') +
      '</tbody></table></div></div>';
  }).join('');
  root.innerHTML = appShell('Absensi', '#/app/absensi',
    '<div class="page-head"><h2>Absensi Karyawan</h2><div class="spacer"></div>' +
    '<span class="chip chip-navy">' + icon('clock') + ' Shift ' + s.shiftStart + '–' + s.shiftEnd + '</span>' +
    '<span class="chip chip-orange">' + icon('moon') + ' Lembur ' + s.otStart + '–' + s.otEnd + '</span>' +
    '<p>Verifikasi wajah + GPS live wajib untuk setiap tahap. Urutan: Masuk → Pulang → Masuk Lembur → Pulang Lembur.</p></div>' +
    '<div class="card card-pad" style="margin-bottom:16px"><h4 class="ct">' + icon('scan') + ' Hari Ini — ' + fmtD(Date.now()) + '<span class="right" data-clock style="font-family:var(--mono);font-size:16px;color:var(--brand)"></span></h4>' +
    '<div class="slots">' + slots + '</div>' +
    (nxt ? '<button class="btn btn-primary btn-lg btn-block" style="margin-top:16px" data-action="punch" data-type="' + nxt.key + '">' + icon(nxt.icon) + ' Absen ' + nxt.label + ' Sekarang</button>'
         : '<div class="audit-ok" style="margin-top:16px">' + icon('check-circle') + ' Semua tahap absensi hari ini selesai. Kerja bagus!</div>') +
    '</div>' +
    '<div class="dash-grid" style="margin-bottom:16px">' +
    '<div class="card card-pad"><h4 class="ct">' + icon('map-pin') + ' GPS Live & Geofence <span class="right" id="gps-chip"></span></h4>' +
    '<div class="gps-panel"><div class="gps-map" id="gps-map">' + gpsMapSVG(GEO.fix) + '</div><div class="gps-info" id="gps-info">' + gpsInfoHTML(GEO.fix) + '</div></div>' +
    '<p class="mini-note" style="margin-top:10px">Geofence: radius ' + s.radius + ' m dari ' + esc(s.office.label) + '. Absen di luar area tetap tercatat dengan penanda khusus.</p></div>' +
    '<div class="card card-pad"><h4 class="ct">' + icon('camera') + ' Biometrik Wajah</h4>' +
    (DB.face
      ? '<div style="display:flex;gap:14px;align-items:center">' + (DB.face.photo ? '<img src="' + DB.face.photo + '" alt="Wajah terdaftar" style="width:86px;height:65px;object-fit:cover;border-radius:11px;border:2px solid var(--green)">' : '<span class="avatar" style="width:60px;height:60px;background:var(--navy)">' + icon('user') + '</span>') +
        '<div><span class="chip chip-green"><span class="dot"></span>Wajah terdaftar</span><div class="small muted" style="margin-top:6px">Sejak ' + fmtDT(DB.face.at) + (DB.face.sim ? ' · <span class="tag-sim">SIM</span>' : '') + '</div></div></div>' +
        '<button class="btn btn-light btn-block btn-sm" style="margin-top:14px" data-action="face-enroll">' + icon('refresh') + ' Daftarkan Ulang Wajah</button>'
      : '<div class="empty" style="padding:18px">' + icon('camera') + '<p class="small">Wajah belum terdaftar. Pendaftaran otomatis saat absensi pertama, atau daftar sekarang.</p><button class="btn btn-primary btn-sm" style="margin-top:12px" data-action="face-enroll">' + icon('scan') + ' Daftarkan Wajah</button></div>') +
    '<div class="divider"></div><p class="mini-note">Tanda tangan biometrik (vektor grayscale ternormalisasi) diproses on-device. Tidak ada foto yang dikirim ke server.</p></div>' +
    '</div>' +
    '<div class="page-head" style="margin-bottom:10px"><h2 style="font-size:17px">Riwayat Absensi</h2><div class="spacer"></div><button class="btn btn-light btn-sm" data-action="export-attendance">' + icon('download') + ' Ekspor CSV</button></div>' +
    (hist || '<div class="card"><div class="empty">' + icon('calendar') + '<p>Belum ada riwayat absensi. Mulai dengan Jam Masuk hari ini.</p></div></div>'));
  startGeoWatch(f => {
    const m = $('#gps-map'), inf = $('#gps-info'), ch = $('#gps-chip');
    if (!m) { stopGeoWatch(); return; }
    m.innerHTML = gpsMapSVG(f); inf.innerHTML = gpsInfoHTML(f);
    if (ch) ch.innerHTML = '<span class="chip ' + (f.geo === 'live' ? 'chip-green' : 'chip-amber') + '"><span class="dot"></span>' + (f.geo === 'live' ? 'LIVE' : 'SIM') + '</span>';
  });
  window._pageCleanup = stopGeoWatch;
}

/* ---- wizard absensi: GPS → wajah → konfirmasi ---- */
function punchWizard(type) {
  const t = PUNCH_TYPES.find(x => x.key === type);
  const nxt = nextPunch();
  if (!nxt || nxt.key !== type) { toast('Selesaikan tahap absensi sebelumnya dulu', 'warn'); return; }
  const wiz = { step: 1, fix: null, face: null };
  const v = openModal(modalHead('Absensi — ' + t.label) +
    '<div class="modal-body"><div class="wiz-steps"><div id="ws1" class="on">1 · GPS LIVE</div><div id="ws2">2 · WAJAH</div><div id="ws3">3 · KONFIRMASI</div></div><div id="wiz-body"></div></div>' +
    '<div class="modal-foot" id="wiz-foot"></div>', { persistent: true });
  const body = $('#wiz-body', v), foot = $('#wiz-foot', v);
  const setStep = n => { wiz.step = n; [1, 2, 3].forEach(i => { const d = $('#ws' + i, v); d.className = i < n ? 'ok' : i === n ? 'on' : ''; }); };

  async function stepGps() {
    setStep(1);
    body.innerHTML = '<div style="padding:26px 0;text-align:center"><div class="spinner"></div><p class="muted small" style="margin-top:14px">Mengunci posisi GPS live…</p></div>';
    foot.innerHTML = '<button class="btn btn-light" data-action="modal-close">Batal</button>';
    let f;
    try { f = await getFixOnce(); }
    catch (error) {
      if (!_modals.length) return;
      body.innerHTML = '<div class="empty">' + icon('map-pin') + '<h3>GPS diperlukan</h3><p class="small">' + esc(error.message) + '</p></div>';
      foot.innerHTML = '<button class="btn btn-light" data-action="modal-close">Batal</button><button class="btn btn-primary" id="wz-gps-retry">' + icon('refresh') + ' Coba Lagi</button>';
      $('#wz-gps-retry', v).onclick = stepGps;
      return;
    }
    if (!_modals.length) return;
    wiz.fix = f;
    const ok = inFence(f);
    body.innerHTML =
      '<div class="gps-map" style="margin-bottom:14px">' + gpsMapSVG(f) + '</div>' +
      gpsInfoHTML(f) +
      (!ok ? '<div class="demo-note" style="margin-top:12px">' + icon('alert-triangle') + ' Anda di luar geofence kantor. Absensi tetap dapat dilanjutkan dan akan ditandai <b>luar area</b> pada catatan audit.</div>' : '');
    foot.innerHTML = '<button class="btn btn-light" data-action="modal-close">Batal</button><button class="btn btn-primary" id="wz-next1">Lanjut ke Verifikasi Wajah ' + icon('arrow-right') + '</button>';
    $('#wz-next1', v).onclick = stepFace;
  }
  function stepFace() {
    setStep(2);
    const needEnroll = !DB.face;
    body.innerHTML = '<div style="padding:20px 0;text-align:center"><div class="spinner"></div><p class="muted small" style="margin-top:14px">' + (needEnroll ? 'Wajah belum terdaftar — membuka pendaftaran…' : 'Membuka pemindai wajah…') + '</p></div>';
    foot.innerHTML = '<button class="btn btn-light" id="wz-cancel2">Batal</button>';
    $('#wz-cancel2', v).onclick = closeModal;
    openFaceFlow(needEnroll ? 'enroll' : 'verify', res => {
      if (!_modals.includes(_modals.find(m => m.veil === v))) return;
      if (!res.ok) { stepFaceRetry(); return; }
      wiz.face = res; stepConfirm();
    });
  }
  function stepFaceRetry() {
    body.innerHTML = '<div class="empty">' + icon('camera') + '<p>Verifikasi wajah dibatalkan. Absensi memerlukan verifikasi wajah.</p></div>';
    foot.innerHTML = '<button class="btn btn-light" data-action="modal-close">Tutup</button><button class="btn btn-primary" id="wz-retry">' + icon('refresh') + ' Coba Lagi</button>';
    $('#wz-retry', v).onclick = stepFace;
  }
  function stepConfirm() {
    setStep(3);
    const f = wiz.fix, fc = wiz.face;
    body.innerHTML =
      (fc.photo ? '<img src="' + fc.photo + '" alt="Snapshot wajah" style="width:110px;height:83px;object-fit:cover;border-radius:12px;margin:0 auto 14px;border:2px solid var(--green)">' : '') +
      '<div class="kv"><span class="muted">Jenis absensi</span><b>' + t.label + '</b></div>' +
      '<div class="kv"><span class="muted">Waktu</span><b class="mono">' + fmtT(Date.now(), true) + ' WIB</b></div>' +
      '<div class="kv"><span class="muted">Koordinat</span><b class="mono">' + f.lat.toFixed(6) + ', ' + f.lng.toFixed(6) + '</b></div>' +
      '<div class="kv"><span class="muted">Sumber GPS</span><b>' + (f.geo === 'live' ? 'Live' : 'Simulasi') + ' · ±' + f.acc + ' m</b></div>' +
      '<div class="kv"><span class="muted">Geofence</span><b class="' + (inFence(f) ? 'badge-ok' : '') + '">' + (inFence(f) ? 'Dalam area ✓' : 'Luar area (' + Math.round(fenceDist(f)) + ' m)') + '</b></div>' +
      '<div class="kv"><span class="muted">Skor wajah</span><b style="color:var(--green)">' + fc.score + '%' + (fc.sim ? ' (sim)' : '') + '</b></div>';
    foot.innerHTML = '<button class="btn btn-light" data-action="modal-close">Batal</button><button class="btn btn-primary btn-lg" id="wz-confirm">' + icon('check') + ' Konfirmasi Absen</button>';
    $('#wz-confirm', v).onclick = () => {
      const rec = addAttendance({
        date: todayKey(), type, ts: Date.now(), lat: wiz.fix.lat, lng: wiz.fix.lng, acc: wiz.fix.acc,
        geo: wiz.fix.geo, inFence: inFence(wiz.fix), photo: wiz.face.photo, score: wiz.face.score
      });
      vibrate([40, 60, 40]);
      body.innerHTML = '<div class="success-pop">' + icon('check') + '</div>' +
        '<h3 class="center" style="color:var(--navy);font-size:19px">' + t.label + ' Tercatat!</h3>' +
        '<p class="center mono" style="font-size:30px;font-weight:800;color:var(--brand);margin:8px 0">' + fmtT(rec.ts, true) + '</p>' +
        '<p class="center small muted">WIB · ' + fmtD(rec.ts) + '</p>' +
        '<div class="audit-ok" style="margin-top:16px">' + icon('shield-check') + ' Tersegel dalam rantai audit · hash <span class="mono">' + shortHash(rec.hash) + '</span></div>';
      foot.innerHTML = '<button class="btn btn-primary btn-block" id="wz-done">Selesai</button>';
      $('#wz-done', v).onclick = () => { closeModal(); window.refreshRoute(); };
    };
  }
  stepGps();
}

Object.assign(window.A, {
  'user-menu': userMenu,
  punch: el => punchWizard(el.dataset.type),
  'face-enroll': () => openFaceFlow('enroll', res => { if (res.ok) { toast('Wajah berhasil didaftarkan'); window.refreshRoute(); } }),
  'export-attendance': () => {
    if (!DB.attendance.length) { toast('Belum ada data absensi', 'warn'); return; }
    const rows = [['tanggal', 'jenis', 'waktu_wib', 'lat', 'lng', 'akurasi_m', 'sumber_gps', 'dalam_area', 'skor_wajah', 'hash_audit']];
    DB.attendance.forEach(r => rows.push([r.date, r.type, fmtT(r.ts, true), r.lat.toFixed(6), r.lng.toFixed(6), r.acc, r.geo, r.inFence ? 'ya' : 'tidak', r.score, r.hash]));
    downloadFile('absensi-spas1-' + todayKey() + '.csv', rows.map(r => r.join(',')).join('\n'), 'text/csv');
    audit('ATTENDANCE', { note: 'ekspor CSV' });
    toast('CSV absensi diunduh');
  },
  logout: () => confirmModal('Keluar Akun', 'Akhiri sesi Anda sekarang?', logout, 'Ya, Keluar')
});
