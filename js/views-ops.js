/* ============ spas1 exPress — views-ops.js (paket & resi, audit, pengaturan) ============ */
'use strict';
window.A = window.A || {};

/* ---- Paket & Resi ---- */
function viewPaket(root) {
  if (!requireAuth()) return;
  const allParcels = () => Backend.live ? DB.parcels.filter(p => p.server) : DB.parcels;
  const active = allParcels().filter(p => p.stage < 6).length;
  const delivered = allParcels().length - active;
  root.innerHTML = appShell('Paket & Resi', '#/app/paket',
    '<div class="page-head"><h2>Paket & Resi Teraudit</h2><div class="spacer"></div>' +
    '<span class="chip chip-navy">' + allParcels().length + ' total</span><span class="chip chip-orange">' + active + ' aktif</span><span class="chip chip-green">' + delivered + ' terkirim</span>' +
    '<p>Resi dibuat acak dengan CSPRNG + checksum tervalidasi. Setiap event perjalanan tersegel hash SHA-256.</p></div>' +
    '<div class="card card-pad" style="margin-bottom:16px"><h4 class="ct">' + icon('zap') + ' Generator Resi Acak</h4>' +
    '<div id="gen-grid"><div class="grid" style="grid-template-columns:repeat(2,1fr)">' +
    '<div class="field"><label>Jumlah resi</label><input class="input" id="gn-count" type="number" min="1" max="25" value="5"></div>' +
    '<div class="field"><label>Layanan</label><select class="input" id="gn-service">' + SERVICES.map(s => '<option>' + s + '</option>').join('') + '</select></div></div>' +
    '<div class="location-pair">' +
    '<section class="location-panel"><h4>Alamat asal</h4>' + locationFields('gn-origin') + '</section>' +
    '<section class="location-panel"><h4>Alamat tujuan</h4>' + locationFields('gn-dest') + '</section></div>' +
    '<p class="mini-note region-note">Kode wilayah mengikuti Kepmendagri 2025; kode pos bersifat best-effort.</p></div>' +
    '<button class="btn btn-primary" id="gn-go">' + icon('plus') + ' Generate Resi Acak Teraudit</button>' +
    '<span class="small muted" style="margin-left:12px">Setiap resi langsung tercatat di rantai audit global.</span></div>' +
    '<div class="searchbar"><input class="input" id="pk-search" placeholder="Cari resi, kota, atau penerima…">' +
    '<a class="btn btn-light" href="#/lacak">' + icon('search') + ' Lacak Publik</a></div>' +
    '<div class="parcel-list" id="pk-list"></div>');
  bindLocationPair(root, ['gn-origin', 'gn-dest']);
  const renderList = q => {
    q = (q || '').toLowerCase();
    const list = allParcels().filter(p => !q || (p.resi + p.origin + p.dest + p.recipient).toLowerCase().includes(q));
    $('#pk-list', root).innerHTML = list.length ? list.map(p =>
      '<div class="parcel" data-action="parcel-detail" data-resi="' + p.resi + '" role="button" tabindex="0">' +
      '<span class="pic">' + icon('package') + '</span>' +
      '<div style="min-width:0"><div class="resi">' + fmtResi(p.resi) + '</div><div class="route">' + esc(p.origin) + ' → ' + esc(p.dest) + ' · ' + esc(p.recipient) + ' · ' + esc(p.service) + '</div></div>' +
      '<div class="right"><span class="chip ' + statusChip(p.stage) + '"><span class="dot"></span>' + STATUSES[p.stage].label + '</span><span class="mini-note">' + fmtDT(p.createdAt) + '</span></div></div>').join('')
      : '<div class="card"><div class="empty">' + icon('search') + '<p>Tidak ada resi yang cocok.</p></div></div>';
  };
  renderList('');
  $('#pk-search', root).addEventListener('input', e => renderList(e.target.value));
  $('#gn-go', root).onclick = async () => {
    const n = clampN(Math.round(+$('#gn-count', root).value || 1), 1, 25);
    const origin = selectedLocation(root, 'gn-origin'), dest = selectedLocation(root, 'gn-dest');
    if (!origin || !dest) { toast('Pilih provinsi sampai desa/kelurahan untuk alamat asal dan tujuan', 'err'); return; }
    if (origin.villageCode === dest.villageCode) { toast('Alamat asal dan tujuan tidak boleh sama', 'err'); return; }
    if (Backend.live) {
      const button = $('#gn-go', root);
      button.disabled = true;
      const made = [];
      try {
        for (let i = 0; i < n; i++) {
          made.push(await Backend.createStaffParcel({
            resi: randomResi(), origin: origin.address, dest: dest.address,
            service: $('#gn-service', root).value, recipient: '', weight: 1
          }));
        }
        vibrate(30);
        toast(made.length + ' resi tersimpan di server.');
        window.refreshRoute();
        setTimeout(() => parcelDetail(made[0].resi), 250);
      } catch (e) {
        toast(made.length ? made.length + ' resi tersimpan; proses berhenti: ' + e.message : 'Resi gagal dibuat: ' + e.message, 'err');
        window.refreshRoute();
      }
      return;
    }
    const made = genParcels(n, { origin: origin.address, dest: dest.address, service: $('#gn-service', root).value, creator: DB.session.email });
    vibrate(30);
    toast(n + ' resi acak teraudit dibuat (checksum valid)');
    window.refreshRoute();
    setTimeout(() => parcelDetail(made[0].resi), 250);
  };
}
function parcelDetail(resi) {
  const p = findParcel(resi);
  if (!p) { toast('Resi tidak ditemukan', 'err'); return; }
  const chainOk = verifyParcel(p);
  const events = p.events.slice().reverse();
  const v = openModal(modalHead('Detail Paket — ' + fmtResi(p.resi)) +
    '<div class="modal-body">' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">' +
    '<span class="chip ' + statusChip(p.stage) + '"><span class="dot"></span>' + STATUSES[p.stage].label + '</span>' +
    '<span class="chip">' + esc(p.service) + '</span><span class="chip">' + p.weight + ' kg</span>' +
    '<span class="chip ' + (chainOk ? 'chip-green' : 'chip-red') + '">' + icon('shield-check') + (chainOk ? 'Audit utuh' : 'Audit rusak') + '</span></div>' +
    '<div class="route-line" style="margin-bottom:4px">' + esc(p.origin) + icon('arrow-right') + esc(p.dest) + '</div>' +
    '<p class="small muted" style="margin-bottom:14px">Penerima: <b>' + esc(p.recipient) + '</b> · Dibuat ' + fmtDT(p.createdAt) + ' oleh ' + esc(p.creator) + '</p>' +
    '<div class="barcode">' + barcodeSVG(p.resi) + '<div class="mono">' + fmtResi(p.resi) + '</div></div>' +
    '<h4 class="ct" style="margin-top:18px">' + icon('activity') + ' Perjalanan (' + p.events.length + '/7 tahap)</h4>' +
    '<div class="tl">' + events.map((ev, i) => '<div class="tl-item ' + (i === 0 ? 'on latest' : 'done') + '"><b>' + esc(ev.status) + '</b><div class="meta">' + fmtDT(ev.ts) + ' · ' + esc(ev.loc) + '</div><div class="hash">audit ' + shortHash(ev.hash) + ' ✓</div></div>').join('') +
    STATUSES.slice(p.stage + 1).map(s => '<div class="tl-item pending"><b>' + esc(s.label) + '</b><div class="meta">Menunggu</div></div>').join('') + '</div>' +
    '</div><div class="modal-foot">' +
    '<button class="btn btn-light" data-action="copy-resi" data-resi="' + p.resi + '">' + icon('copy') + ' Salin</button>' +
    '<a class="btn btn-light" href="#/lacak/' + p.resi + '" data-action="modal-close">' + icon('external-link') + ' Lacak</a>' +
    (p.stage < 6 ? '<button class="btn btn-primary" id="pd-advance">' + icon('truck') + ' Proses Tahap Berikutnya</button>' : '<span class="chip chip-green" style="align-self:center">' + icon('check-circle') + ' Selesai</span>') +
    '</div>', { wide: true });
  const adv = $('#pd-advance', v);
  if (adv) adv.onclick = async () => {
    try {
      if (Backend.live) await Backend.advanceServerParcel(p.resi);
      else advanceParcel(p.resi);
      const updated = findParcel(p.resi);
      vibrate(30);
      toast('Status diperbarui: ' + (updated ? STATUSES[updated.stage].label : 'berhasil'));
      closeModal(); window.refreshRoute();
      setTimeout(() => parcelDetail(p.resi), 200);
    } catch (e) { toast('Status gagal diperbarui: ' + e.message, 'err'); }
  };
}

/* ---- Audit ---- */
function viewAudit(root) {
  if (!requireAuth()) return;
  const types = [...new Set(DB.audit.map(e => e.type))];
  root.innerHTML = appShell('Audit', '#/app/audit',
    '<div class="page-head"><h2>Jejak Audit Global</h2><div class="spacer"></div>' +
    '<button class="btn btn-light btn-sm" data-action="export-audit">' + icon('download') + ' CSV</button>' +
    '<button class="btn btn-primary btn-sm" id="au-verify">' + icon('shield-check') + ' Verifikasi Integritas</button>' +
    '<p>Rantai hash SHA-256: setiap event mengunci hash event sebelumnya. Perubahan apa pun memutus rantai.</p></div>' +
    '<div id="au-banner" style="margin-bottom:14px"></div>' +
    '<div class="searchbar"><select class="input" id="au-filter" style="max-width:280px"><option value="">Semua jenis event</option>' +
    types.map(t => '<option value="' + t + '">' + auditLabel(t) + '</option>').join('') + '</select></div>' +
    '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>WAKTU (WIB)</th><th>EVENT</th><th>AKTOR</th><th>DETAIL</th><th>HASH ← PREV</th></tr></thead><tbody id="au-rows"></tbody></table></div>');
  const renderRows = f => {
    const list = DB.audit.slice().reverse().filter(e => !f || e.type === f);
    $('#au-rows', root).innerHTML = list.map(e =>
      '<tr><td class="mono">' + e.seq + '</td><td class="mono" style="white-space:nowrap">' + fmtDT(e.ts) + '</td>' +
      '<td><span style="display:inline-flex;gap:7px;align-items:center;color:var(--navy);font-weight:600">' + icon(auditIcon(e.type)) + esc(auditLabel(e.type)) + '</span></td>' +
      '<td class="small">' + esc(e.actor) + '</td>' +
      '<td class="small muted mono" style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(JSON.stringify(e.detail)) + '</td>' +
      '<td class="mono muted">' + shortHash(e.hash) + ' ← ' + shortHash(e.prev) + '</td></tr>').join('');
  };
  renderRows('');
  $('#au-filter', root).onchange = e => renderRows(e.target.value);
  $('#au-verify', root).onclick = () => {
    const r = verifyAudit();
    audit('AUDIT_VERIFY', { ok: r.ok, total: r.total });
    $('#au-banner', root).innerHTML = r.ok
      ? '<div class="audit-ok">' + icon('shield-check') + ' Integritas terverifikasi: ' + r.total + ' event, rantai SHA-256 utuh dari genesis hingga event terakhir.</div>'
      : '<div class="audit-bad">' + icon('alert-triangle') + ' Rantai rusak pada event #' + r.badSeq + '! Data telah dimanipulasi.</div>';
    renderRows($('#au-filter', root).value);
    toast(r.ok ? 'Audit utuh — ' + r.total + ' event terverifikasi' : 'Audit tidak valid!', r.ok ? 'ok' : 'err');
    vibrate(r.ok ? 30 : [80, 60, 80]);
  };
}

/* ---- Pengaturan ---- */
function viewSettings(root) {
  if (!requireAuth()) return;
  const s = DB.settings, p = DB.profile;
  const registeredFace = Backend.live && DB.face && DB.face.sim ? null : DB.face;
  const localTrust = Backend.live ? '' :
    '<div class="kv"><span class="muted">Perangkat tepercaya</span><b>' + (DB.trusted && DB.trusted.until > Date.now() ? 'Aktif s.d. ' + fmtD(DB.trusted.until, { weekday: undefined }) : 'Tidak aktif') + '</b></div>';
  const resetCard = Backend.live ? '' :
    '<div class="card card-pad" style="border-color:#F5C6C6"><h4 class="ct" style="color:var(--red)">' + icon('alert-triangle') + ' Zona Berbahaya</h4>' +
    '<p class="small muted" style="margin-bottom:12px">Reset menghapus seluruh data lokal: sesi, wajah, absensi, resi, dan rantai audit.</p>' +
    '<button class="btn btn-danger btn-sm" id="st-reset">' + icon('trash') + ' Reset Data Lokal</button></div>';
  root.innerHTML = appShell('Pengaturan', '#/app/pengaturan',
    '<div class="page-head"><h2>Pengaturan</h2><p>Kelola profil, biometrik, geofence, shift, dan aplikasi PWA.</p></div>' +
    '<div class="dash-grid">' +
    '<div class="card card-pad"><h4 class="ct">' + icon('user') + ' Profil Karyawan</h4>' +
    '<div style="display:flex;gap:14px;align-items:center;margin-bottom:12px"><span class="avatar" style="width:52px;height:52px;font-size:19px;background:' + p.color + '">' + initials(p.name) + '</span>' +
    '<div><b style="color:var(--navy);font-size:16px">' + esc(p.name) + '</b><div class="small muted">' + esc(p.email) + '</div></div></div>' +
    '<div class="kv"><span class="muted">ID Karyawan</span><b class="mono">' + esc(p.employeeId) + '</b></div>' +
    '<div class="kv"><span class="muted">Peran</span><b>' + esc(p.role) + '</b></div>' +
    '<div class="kv"><span class="muted">Provider login</span><b>' + (DB.session.provider === 'google' ? 'Google' : DB.session.provider === 'apple' ? 'Apple ID' : 'OTP') + '</b></div>' +
    localTrust +
    '<div style="display:flex;gap:10px;margin-top:14px">' + (Backend.live ? '' : '<button class="btn btn-light btn-sm" data-action="clear-trust">' + icon('shield') + ' Hapus Kepercayaan</button>') + '<button class="btn btn-danger btn-sm" data-action="logout">' + icon('log-out') + ' Keluar</button></div></div>' +
    '<div class="card card-pad"><h4 class="ct">' + icon('camera') + ' Biometrik Wajah</h4>' +
    (registeredFace ? '<div style="display:flex;gap:12px;align-items:center">' + (registeredFace.photo ? '<img src="' + registeredFace.photo + '" style="width:80px;height:60px;object-fit:cover;border-radius:10px;border:2px solid var(--green)" alt="Wajah terdaftar">' : '<span class="avatar" style="background:var(--navy)">' + icon('user') + '</span>') +
      '<div><span class="chip chip-green"><span class="dot"></span>Terdaftar</span><div class="small muted" style="margin-top:5px">' + fmtDT(registeredFace.at) + '</div></div></div>'
      : '<p class="small muted">Belum ada wajah terdaftar.</p>') +
    '<button class="btn btn-primary btn-sm" style="margin-top:14px" data-action="face-enroll">' + icon('scan') + ' ' + (registeredFace ? 'Daftarkan Ulang' : 'Daftarkan Wajah') + '</button></div>' +
    '<div class="card card-pad"><h4 class="ct">' + icon('map-pin') + ' Kantor & Geofence</h4>' +
    '<div class="row2"><div class="field"><label>Latitude</label><input class="input mono" id="st-lat" value="' + s.office.lat + '"></div>' +
    '<div class="field"><label>Longitude</label><input class="input mono" id="st-lng" value="' + s.office.lng + '"></div></div>' +
    '<div class="row2"><div class="field"><label>Radius geofence (m)</label><input class="input" id="st-radius" type="number" min="30" max="5000" value="' + s.radius + '"></div>' +
    '<div class="field"><label>Label lokasi</label><input class="input" id="st-label" value="' + esc(s.office.label) + '"></div></div>' +
    '<div style="display:flex;gap:10px"><button class="btn btn-light btn-sm" id="st-here">' + icon('navigation') + ' Gunakan Lokasi Saya</button><button class="btn btn-primary btn-sm" id="st-save-geo">' + icon('check') + ' Simpan</button></div></div>' +
    '<div class="card card-pad"><h4 class="ct">' + icon('clock') + ' Jam Kerja & Lembur</h4>' +
    '<div class="row2"><div class="field"><label>Jam masuk</label><input class="input" id="st-ss" type="time" value="' + s.shiftStart + '"></div>' +
    '<div class="field"><label>Jam pulang</label><input class="input" id="st-se" type="time" value="' + s.shiftEnd + '"></div></div>' +
    '<div class="row2"><div class="field"><label>Mulai lembur</label><input class="input" id="st-os" type="time" value="' + s.otStart + '"></div>' +
    '<div class="field"><label>Akhir lembur</label><input class="input" id="st-oe" type="time" value="' + s.otEnd + '"></div></div>' +
    '<button class="btn btn-primary btn-sm" id="st-save-shift">' + icon('check') + ' Simpan Jam Kerja</button></div>' +
    '<div class="card card-pad"><h4 class="ct">' + icon('smartphone') + ' Aplikasi PWA</h4>' +
    '<p class="small muted" style="margin-bottom:12px">Instal ke layar utama untuk pengalaman layar penuh, akses offline, dan notifikasi cepat. Service worker menyimpan seluruh app shell secara lokal.</p>' +
    '<button class="btn btn-primary btn-sm" data-action="install">' + icon('download') + ' Instal Aplikasi</button>' +
    '<span class="small muted" style="margin-left:10px">SW: <b id="sw-status">memeriksa…</b></span></div>' +
    resetCard +
    '</div>' +
    '<p class="mini-note center" style="margin-top:22px">spas1 exPress v1.0.0 · PWA offline-first · PT. spas1 exPress</p>');
  $('#st-here', root).onclick = async () => {
    toast('Mengambil posisi GPS…');
    try {
      const f = await getFixOnce();
      $('#st-lat', root).value = f.lat.toFixed(6);
      $('#st-lng', root).value = f.lng.toFixed(6);
      toast(f.geo === 'live' ? 'Lokasi GPS live diterapkan' : 'Lokasi simulasi diterapkan (GPS tidak tersedia)', f.geo === 'live' ? 'ok' : 'warn');
    } catch (error) { toast('GPS gagal diperoleh: ' + error.message, 'err'); }
  };
  $('#st-save-geo', root).onclick = () => {
    const lat = +$('#st-lat', root).value, lng = +$('#st-lng', root).value, r = +$('#st-radius', root).value;
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !(r >= 30)) { toast('Koordinat/radius tidak valid', 'err'); return; }
    DB.settings.office = { lat, lng, label: $('#st-label', root).value.trim() || 'Kantor' };
    DB.settings.radius = clampN(Math.round(r), 30, 5000);
    audit('SETTINGS_UPDATE', { office: DB.settings.office, radius: DB.settings.radius });
    saveDB(); toast('Geofence kantor disimpan');
  };
  $('#st-save-shift', root).onclick = () => {
    const ss = $('#st-ss', root).value, se = $('#st-se', root).value, os = $('#st-os', root).value, oe = $('#st-oe', root).value;
    if (!ss || !se || !os || !oe) { toast('Lengkapi semua jam', 'err'); return; }
    Object.assign(DB.settings, { shiftStart: ss, shiftEnd: se, otStart: os, otEnd: oe });
    audit('SETTINGS_UPDATE', { shift: [ss, se], overtime: [os, oe] });
    saveDB(); toast('Jam kerja & lembur disimpan'); window.refreshRoute();
  };
  const resetButton = $('#st-reset', root);
  if (resetButton) resetButton.onclick = () => confirmModal('Reset Data Lokal', 'Semua data lokal (sesi, wajah, absensi, resi, audit) akan dihapus. Lanjutkan?', () => {
    try { localStorage.removeItem(DB_KEY); } catch (e) {}
    location.hash = '#/'; location.reload();
  }, 'Ya, Reset Semua');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistration().then(r => { const el = $('#sw-status', root); if (el) el.textContent = r ? 'aktif ✓' : 'belum aktif (butuh HTTPS/localhost)'; });
  } else { const el = $('#sw-status', root); if (el) el.textContent = 'tidak didukung'; }
}

Object.assign(window.A, {
  'parcel-detail': el => parcelDetail(el.dataset.resi),
  'clear-trust': () => { DB.trusted = null; saveDB(); audit('SETTINGS_UPDATE', { trusted: 'dihapus' }); toast('Kepercayaan perangkat dihapus — OTP wajib lagi'); window.refreshRoute(); },
  'export-audit': () => {
    const rows = [['seq', 'waktu_wib', 'jenis', 'aktor', 'detail', 'hash', 'prev_hash']];
    DB.audit.forEach(e => rows.push([e.seq, fmtDT(e.ts), e.type, e.actor, '"' + JSON.stringify(e.detail).replace(/"/g, '""') + '"', e.hash, e.prev]));
    downloadFile('audit-spas1-' + todayKey() + '.csv', rows.map(r => r.join(',')).join('\n'), 'text/csv');
    toast('CSV audit diunduh');
  },
  install: () => {
    if (window._installEvt) {
      window._installEvt.prompt();
      window._installEvt.userChoice.then(c => {
        toast(c.outcome === 'accepted' ? 'Aplikasi terinstal! 🎉' : 'Instalasi dibatalkan');
        window._installEvt = null; window.refreshRoute();
      });
    } else {
      openModal(modalHead('Instal spas1 exPress (PWA)') + '<div class="modal-body">' +
        '<p class="small muted" style="margin-bottom:12px">Prompt instal otomatis tidak tersedia di browser ini. Instal manual:</p>' +
        '<div class="kv"><span class="muted">Android / Chrome</span><b>Menu ⋮ → Install app / Tambahkan ke layar utama</b></div>' +
        '<div class="kv"><span class="muted">iPhone / Safari</span><b>Tombol Share → Add to Home Screen</b></div>' +
        '<div class="kv"><span class="muted">Desktop</span><b>Ikon instal di address bar</b></div>' +
        '<p class="mini-note" style="margin-top:12px">Syarat: served via HTTPS atau localhost agar service worker aktif.</p></div>' +
        '<div class="modal-foot"><button class="btn btn-primary" data-action="modal-close">Mengerti</button></div>');
    }
  }
});
