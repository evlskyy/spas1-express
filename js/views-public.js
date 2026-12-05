/* ============ spas1 exPress — views-public.js (landing, lacak, modal publik) ============ */
'use strict';
window.A = window.A || {};

function publicHeader(active) {
  const dd = (label, items) =>
    '<details class="dd"><summary>' + label + icon('chevron-down') + '</summary><div class="dd-menu">' +
    items.map(i => i.href ? '<a href="' + i.href + '"' + (i.newTab ? ' target="_blank" rel="noopener"' : '') + '>' + icon(i.ic) + esc(i.t) + '</a>' : '<button data-action="' + i.a + '">' + icon(i.ic) + esc(i.t) + '</button>').join('') +
    '</div></details>';
  return '<header class="p-head"><div class="wrap p-head-in">' +
    '<a class="logo-link" href="#/" aria-label="Beranda spas1 exPress">' + logoSVG() + '</a>' +
    '<button class="iconbtn p-burger" id="p-burger" aria-label="Menu">' + icon('list') + '</button>' +
    themeToggleButton('mobile') +
    '<nav class="p-nav" id="p-nav">' +
    '<a href="#/" class="' + (active === 'home' ? 'active' : '') + '">Home</a>' +
    dd('Pengiriman', [{ t: 'Buat Pesanan', ic: 'package', a: 'order' }, { t: 'Cek Ongkos Kirim', ic: 'file-text', a: 'ongkir' }, { t: 'Lacak Paket', ic: 'search', href: '#/lacak', newTab: true }]) +
    dd('Layanan', [{ t: 'Temukan Service Point', ic: 'map-pin', a: 'points' }, { t: 'Lacak Paket', ic: 'search', href: '#/lacak', newTab: true }, { t: 'Absensi Karyawan', ic: 'scan', href: '#/masuk' }]) +
    dd('Bergabung dengan spas1', [{ t: 'Daftar Sebagai Pelanggan', ic: 'user', a: 'join-customer' }, { t: 'Daftar Sebagai Kurir', ic: 'truck', a: 'join-kurir' }, { t: 'Daftar Sebagai Agen', ic: 'store', a: 'join-agen' }, { t: 'Daftar Kandidat Vendor', ic: 'heart', a: 'join-vendor' }]) +
    dd('Pusat Bantuan', [{ t: 'Hubungi Kami', ic: 'headset', a: 'contact' }, { t: 'Kenali Modus Penipuan', ic: 'shield', a: 'fraud' }]) +
    '<span class="lang-chip">' + icon('globe') + ' ID</span><span class="theme-divider" aria-hidden="true"></span>' + themeToggleButton('desktop') +
    (DB.session
      ? (Backend.live && DB.profile && DB.profile.roleKey === 'customer' ? '<a class="btn btn-light btn-sm" href="#/profil" style="margin-left:8px">Profil</a>' : '') +
        '<a class="btn btn-primary btn-sm" href="' + (Backend.live && DB.profile && DB.profile.roleKey === 'customer' ? '#/' : '#/app') + '" style="margin-left:8px">' + icon('home') + (Backend.live && DB.profile && DB.profile.roleKey === 'customer' ? ' Beranda' : ' Aplikasi') + '</a>' +
        '<button type="button" class="btn btn-danger btn-sm" id="p-logout" style="margin-left:8px">' + icon('log-out') + ' Keluar</button>'
      : '<a class="btn btn-primary btn-sm" href="#/masuk" style="margin-left:8px;border-radius:999px;padding:8px 22px">' + icon('log-in') + ' Masuk Aplikasi</a>') +
    '</nav></div></header>';
}
function bindPublicHeader(root) {
  const burger = $('#p-burger', root), nav = $('#p-nav', root);
  if (burger) burger.onclick = () => nav.classList.toggle('open');
  const logoutButton = $('#p-logout', root);
  if (logoutButton) logoutButton.onclick = () => confirmModal('Keluar Akun', 'Akhiri sesi Anda sekarang?', logout, 'Ya, Keluar');
  $$('.dd', root).forEach(d => d.addEventListener('toggle', () => {
    if (d.open) $$('.dd', root).forEach(o => { if (o !== d) o.removeAttribute('open'); });
  }));
}
function publicFooter() {
  const col = (h, links) => '<div><h5>' + h + '</h5>' + links.map(l => l.href ? '<a href="' + l.href + '"' + (l.newTab ? ' target="_blank" rel="noopener"' : '') + '>' + esc(l.t) + '</a>' : '<button data-action="' + l.a + '">' + esc(l.t) + '</button>').join('') + '</div>';
  return '<footer class="p-foot"><div class="wrap"><div class="foot-grid">' +
    '<div>' + logoSVG() + '<p class="small muted" style="margin-top:12px;max-width:220px">Mitra logistik terdepan — cepat, andal, dan teraudit di seluruh Indonesia.</p></div>' +
    col('PENGIRIMAN', [{ t: 'Buat Satu Pesanan', a: 'order' }, { t: 'Cek Ongkos Kirim', a: 'ongkir' }, { t: 'Lacak Paket', href: '#/lacak', newTab: true }, { t: 'Pedoman Pengiriman Paket', a: 'terms' }, { t: 'Pedoman Barang Hilang & Rusak', a: 'contact' }]) +
    col('LAYANAN', [{ t: 'Temukan Service Point', a: 'points' }, { t: 'Absensi Karyawan', href: '#/masuk' }]) +
    col('BERGABUNG DENGAN SPAS1', [{ t: 'Daftar Sebagai Pelanggan', a: 'join-customer' }, { t: 'Daftar Sebagai Kurir', a: 'join-kurir' }, { t: 'Daftar Kandidat Vendor', a: 'join-vendor' }, { t: 'Daftar Sebagai Agen', a: 'join-agen' }]) +
    col('PUSAT BANTUAN', [{ t: 'Hubungi Kami', a: 'contact' }, { t: 'Kenali Modus Penipuan', a: 'fraud' }]) +
    '</div><div class="foot-base"><div class="foot-company"><b>PT. spas1 exPress</b><svg class="footer-flag" viewBox="0 0 30 20" role="img" aria-label="Bendera Indonesia"><rect x=".5" y=".5" width="29" height="19" fill="#fff" stroke="rgba(35,43,58,.2)"/><path d="M1 1h28v9H1z" fill="#E31B23"/></svg></div>' +
    '<div class="links"><button data-action="privacy">Kebijakan Privasi</button><button data-action="terms">Ketentuan Layanan</button><button data-action="antijudi">spas1 Anti Judi Online</button></div>' +
    '<div class="foot-meta"><span>iamsky - ©2026 spas1 exPress. All Rights Reserved.</span></div></div></div></footer>';
}

/* ============ HOME ============ */
function viewHome(root) {
  root.innerHTML = '<div class="page">' + publicHeader('home') +
    '<section class="hero"><img class="hero-img" src="assets/hero.jpg" alt="Kurir spas1 exPress"><div class="hero-veil"></div><div class="wrap"><div class="hero-in">' +
    '<h1>Kirim paket <em>lebih mudah</em> bersama spas1 exPress</h1>' +
    '<p>Pilih alamat lengkap hingga desa/kelurahan dan kode pos di seluruh Indonesia, lacak resi, dan gunakan aplikasi absensi karyawan biometrik wajah & GPS live.</p>' +
    '<div class="hero-ctas"><a class="btn btn-white btn-lg" href="#/lacak" target="_blank" rel="noopener">' + icon('search') + ' Lacak Paket</a><button class="btn btn-outline-w btn-lg" data-action="join-kurir">' + icon('truck') + ' Jadi Kurir</button></div>' +
    '</div></div></section>' +
    '<div class="wrap trackbar-zone"><div class="trackbar"><input id="home-resi" placeholder="Masukkan nomor resi untuk lacak paket" aria-label="Nomor resi"><button class="btn btn-primary" data-action="track-go">Lacak</button></div></div>' +
    '<div class="wrap"><div class="qcards">' +
    '<button class="qcard" data-action="order"><div><h3>Kirimkan Paket Kamu</h3><p>Klik untuk membuat pesanan & resi acak teraudit</p></div><span class="go">' + icon('chevron-right') + '</span></button>' +
    '<button class="qcard" data-action="ongkir"><div><h3>Cek Ongkos Kirim</h3><p>Estimasi biaya pengiriman</p></div><span class="go">' + icon('chevron-right') + '</span></button>' +
    '<button class="qcard" data-action="points"><div><h3>Temukan Service Point</h3><p>Drop-off atau ambil paket</p></div><span class="go">' + icon('chevron-right') + '</span></button>' +
    '</div>' +
    '<div class="aware" data-action="fraud" role="button" tabindex="0"><div><h3>Kenali <span>modus</span> dan cara menghindarinya!</h3><p>Waspada penipuan mengatasnamakan spas1 exPress. Pelajari tips keamanan resmi.</p></div><span class="aware-icon" aria-hidden="true"><img src="assets/hacker-vector.jpg" alt="" width="512" height="512"></span></div>' +
    '</div>' +
    '<section class="section"><div class="wrap"><h2 class="section-title">Mengapa spas1 exPress?</h2><p class="section-sub">Didukung teknologi dan tim yang berdedikasi untuk pengiriman Anda.</p>' +
    '<div class="features">' +
    [['globe', 'Data Wilayah Nasional', '38 provinsi, 514 kabupaten/kota, hingga desa dan kode pos'],
     ['zap', 'Pengiriman Cepat', 'Pengiriman yang terpercaya dan tepat waktu'],
     ['activity', 'Didukung oleh Teknologi', 'Pelacakan paket secara real-time & jejak audit SHA-256'],
     ['heart', 'Komitmen yang Kuat', 'Didukung oleh tim yang berdedikasi']].map(f =>
      '<div class="feature"><div class="fic">' + icon(f[0]) + '</div><h3>' + f[1] + '</h3><p>' + f[2] + '</p></div>').join('') +
    '</div></div></section>' +
    '<section class="section" style="padding-top:0"><div class="wrap"><div class="card card-pad" style="display:grid;grid-template-columns:1.2fr 1fr;gap:26px;align-items:center" id="absensi-pitch">' +
    '<div><span class="chip chip-orange">' + icon('scan') + ' UNTUK KARYAWAN & KURIR</span>' +
    '<h2 style="font-size:24px;font-weight:800;color:var(--navy);margin:12px 0 8px;letter-spacing:-.3px">Absensi modern: wajah + GPS, bukan sekadar tombol.</h2>' +
    '<p class="muted" style="font-size:14px">Jam masuk, jam pulang, masuk lembur, dan pulang lembur — semuanya diverifikasi biometrik wajah dan posisi GPS live dengan geofence kantor. Setiap catatan tersegel dalam rantai audit yang tidak bisa diubah.</p>' +
    '<div class="absensi-actions"><button class="btn btn-light" data-action="fraud">' + icon('shield') + ' Keamanan</button></div></div>' +
    '<div class="grid" style="grid-template-columns:1fr 1fr">' +
    [['scan', 'Verifikasi wajah on-device'], ['map-pin', 'GPS live + geofence'], ['moon', '4 tahap absensi & lembur'], ['log-audit', 'Audit hash anti-ubah']].map(x =>
      '<div class="card card-pad center" style="box-shadow:none"><div class="fic" style="width:44px;height:44px;margin:0 auto 8px;border-radius:12px;background:var(--brand-soft);color:var(--brand);display:flex;align-items:center;justify-content:center">' + icon(x[0]) + '</div><b class="small" style="color:var(--navy)">' + x[1] + '</b></div>').join('') +
    '</div></div></div></section>' +
    '<section class="section" style="background:var(--card);border-top:1px solid var(--line)"><div class="wrap"><h2 class="section-title">Bergabung dengan spas1 exPress</h2>' +
    '<div class="joins">' +
    [['user', 'Daftar Sebagai Pelanggan', 'Buat akun untuk pemesanan dan bantuan', 'join-customer'],
     ['truck', 'Daftar Sebagai Kurir SPAS1', 'Isi formulir untuk mendaftar sebagai Kurir', 'join-kurir'],
     ['store', 'Daftar sebagai Agen spas1 exPress', 'Isi formulir untuk mendaftar sebagai Agen spas1 exPress', 'join-agen'],
     ['heart', 'Daftar sebagai Kandidat Vendor', 'Isi formulir untuk daftar sebagai kandidat vendor', 'join-vendor']].map(j =>
      '<div class="join"><div class="jic">' + icon(j[0]) + '</div><h3>' + j[1] + '</h3><p>' + j[2] + '</p><button class="btn btn-ghost btn-sm" data-action="' + j[3] + '">Learn More ' + icon('arrow-right') + '</button></div>').join('') +
    '</div></div></section>' +
    '<section class="about section"><div class="wrap" style="max-width:900px">' +
    '<h2 class="section-title">Tentang Kami</h2>' +
    '<p class="section-sub" style="margin-bottom:22px">spas1 exPress diluncurkan pada tahun 2018 dan berkomitmen menyediakan layanan pengiriman logistik yang cepat dan dapat diandalkan untuk seluruh pengguna.</p>' +
    '<h4>spas1 exPress — Mitra Logistik Terdepan</h4><p>spas1 exPress menjadi mitra logistik tercepat dan terpercaya di seluruh Asia Tenggara. Dengan jangkauan yang luas, kami menawarkan layanan logistik yang fleksibel dan dapat diandalkan untuk meningkatkan efisiensi operasional pada berbagai jenis usaha. Baik di pusat kota hingga ke daerah terpencil, spas1 exPress menghadirkan solusi pengiriman yang lancar, andal, dan hemat biaya.</p>' +
    '<h4>Kirim Lebih Mudah Pakai spas1 exPress</h4><p>Sedang mencari layanan dengan pickup terdekat? spas1 exPress memberikan layanan pemesanan yang praktis di seluruh Indonesia, memungkinkan Anda mengirim paket dengan mudah tanpa harus keluar rumah. Setiap resi dibuat acak dengan checksum tervalidasi dan tercatat dalam rantai audit digital.</p>' +
    '<h4>Karyawan Sejahtera, Layanan Prima</h4><p>Tertarik bergabung menjadi kurir spas1? Isi formulir dan daftar segera untuk berkembang bersama spas1 exPress serta nikmati peluang kerja yang fleksibel — dengan sistem absensi biometrik yang adil, transparan, dan teraudit.</p>' +
    '</div></section>' + publicFooter() + '</div>';
  bindPublicHeader(root);
  const inp = $('#home-resi', root);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') goTrack(inp.value); });
  const pitch = $('#absensi-pitch', root);
  const mq = () => { pitch.style.gridTemplateColumns = window.innerWidth < 860 ? '1fr' : '1.2fr 1fr'; };
  mq(); window.addEventListener('resize', mq);
}
function goTrack(resi) {
  if (!Backend.live) { toast('Pelacakan belum tersedia. Hubungi administrator.', 'err'); return; }
  const r = cleanResi(resi);
  if (!r) { toast('Masukkan nomor resi terlebih dahulu', 'warn'); return; }
  const url = new URL(location.href);
  url.hash = '#/lacak/' + r;
  const tab = window.open(url.href, '_blank');
  if (!tab) {
    toast('Browser memblokir tab baru. Izinkan pop-up untuk membuka pelacakan.', 'warn');
    return;
  }
  tab.opener = null;
}

/* ============ LACAK ============ */
function viewTrackLive(root, resi) {
  const valid = !resi || validResi(resi);
  const initial = !valid
    ? '<div class="card card-pad center"><h3>Resi tidak valid</h3><p class="small">Format resi harus SPS1 + 12 digit dengan checksum yang benar.</p></div>'
    : resi
      ? '<div class="card card-pad center" id="server-track"><p class="muted">Memuat status dari server…</p></div>'
      : '<div class="card card-pad center"><div class="empty">' + icon('package') + '<h3>Mulai pelacakan</h3><p class="small">Masukkan nomor resi di atas. Informasi pribadi pengirim dan penerima tidak ditampilkan.</p></div></div>';
  root.innerHTML = '<div class="page">' + publicHeader('lacak') +
    '<section style="background:linear-gradient(100deg,#168BFF,#005FCC);padding:40px 0 64px"><div class="wrap center" style="max-width:760px">' +
    '<h1 style="color:#fff;font-size:28px;font-weight:800;letter-spacing:-.4px">Lacak Paket Anda</h1>' +
    '<p style="color:rgba(255,255,255,.9);font-size:14px;margin:8px 0 22px">Status paket diambil langsung dari server; alamat lengkap dan data penerima dilindungi.</p>' +
    '<div class="trackbar" style="margin:0"><input id="track-resi" value="' + esc(resi) + '" placeholder="Masukkan nomor resi (SPS1…)" aria-label="Nomor resi"><button class="btn btn-primary" data-action="track-go2">Lacak</button></div>' +
    '</div></section><div class="wrap" style="margin-top:-30px;position:relative;z-index:2;padding-bottom:60px"><div id="server-track-result">' + initial + '</div></div>' +
    publicFooter() + '</div>';
  bindPublicHeader(root);
  const inp = $('#track-resi', root);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') goTrack(inp.value); });
  if (!resi || !valid) return;
  Backend.trackPublic(resi).then(rows => {
    const target = $('#server-track-result', root);
    if (!target) return;
    target.innerHTML = rows.length ? trackPublicResultHTML(resi, rows) :
      '<div class="card card-pad center"><h3>Resi tidak ditemukan</h3><p class="small">Resi valid, tetapi belum terdaftar di server.</p></div>';
  }).catch(error => {
    const target = $('#server-track-result', root);
    if (target) target.innerHTML = '<div class="card card-pad center"><h3>Status belum dapat dimuat</h3><p class="small">Server menolak atau tidak tersedia: ' + esc(error.message) + '</p></div>';
  });
}
function trackPublicResultHTML(resi, rows) {
  const latest = rows[rows.length - 1];
  const chainOk = rows.every(row => row.chain_valid === true);
  const events = rows.slice().reverse();
  const paymentLabels = {
    pending: 'Menunggu pembayaran',
    submitted: 'Pembayaran menunggu verifikasi',
    rejected: 'Bukti pembayaran ditolak',
    cancelled: 'Pesanan dibatalkan'
  };
  const currentStatus = paymentLabels[latest.payment_status] || STATUSES[latest.stage].label;
  const pending = latest.payment_status === 'cancelled' ? [] : STATUSES.slice(latest.stage + 1);
  return '<div class="card" style="max-width:760px;margin:0 auto;overflow:hidden">' +
    '<div class="track-result-head"><div><div class="resi">' + fmtResi(resi) + '</div>' +
    '<div class="route-line" style="margin-top:6px">Hub asal' + icon('arrow-right') + 'Hub tujuan</div>' +
    '<div class="small muted" style="margin-top:4px">' + esc(latest.service) + '</div></div>' +
    '<div style="margin-left:auto;text-align:right"><span class="chip ' + statusChip(latest.stage) + '"><span class="dot"></span>' + esc(currentStatus) + '</span>' +
    '<div class="small muted" style="margin-top:8px">Diperbarui ' + fmtDT(latest.event_ts) + '</div></div></div>' +
    '<div class="card-pad"><div class="grid" style="grid-template-columns:1.4fr 1fr;gap:24px">' +
    '<div><h4 class="ct">' + icon('activity') + ' Riwayat Perjalanan</h4><div class="tl">' +
    events.map((ev, i) => '<div class="tl-item ' + (i === 0 ? 'on latest' : 'done') + '"><b>' + esc(ev.status) + '</b><div class="meta">' + fmtDT(ev.event_ts) + ' · ' + esc(ev.location) + '</div><div class="hash">audit ' + shortHash(ev.event_hash) + '</div></div>').join('') +
    pending.map(s => '<div class="tl-item pending"><b>' + esc(s.label) + '</b><div class="meta">Menunggu</div></div>').join('') +
    '</div></div><div><h4 class="ct">' + icon('shield-check') + ' Audit & Keaslian</h4>' +
    '<div class="' + (chainOk ? 'audit-ok' : 'audit-bad') + '">' + icon(chainOk ? 'shield-check' : 'alert-triangle') +
    (chainOk ? 'Rantai audit server utuh · ' + rows.length + ' event' : 'Rantai audit tidak valid!') + '</div>' +
    '<div class="barcode" style="margin-top:14px">' + barcodeSVG(resi) + '<div class="mono">' + fmtResi(resi) + '</div></div>' +
    '<button class="btn btn-light btn-block btn-sm" style="margin-top:12px" data-action="copy-resi" data-resi="' + resi + '">' + icon('copy') + ' Salin Nomor Resi</button>' +
    '</div></div></div></div>';
}
function viewTrack(root, resi) {
  resi = cleanResi(resi || '');
  if (Backend.live) return viewTrackLive(root, resi);
  root.innerHTML = '<div class="page">' + publicHeader('lacak') +
    '<div class="wrap" style="max-width:640px;padding:48px 16px"><div class="card card-pad center">' +
    '<h2>Pelacakan belum tersedia</h2><p class="small muted" style="margin:12px 0">Backend pengiriman belum dikonfigurasi.</p>' +
    '<a class="btn btn-primary" href="#/">Kembali ke Beranda</a></div></div>' + publicFooter() + '</div>';
  bindPublicHeader(root);
}
function barcodeSVG(seed) {
  const h = sha256(seed);
  let x = 4, bars = '';
  for (let i = 0; i < 48; i++) {
    const w = 1 + (parseInt(h[i % 64], 16) % 4);
    if (i % 2 === 0) bars += '<rect x="' + x + '" y="4" width="' + w + '" height="48" fill="#232B3A"/>';
    x += w + 1.5;
  }
  return '<svg viewBox="0 0 ' + Math.ceil(x) + ' 56" preserveAspectRatio="none" aria-hidden="true">' + bars + '</svg>';
}

/* ============ modal publik ============ */
function orderModal() {
  if (!Backend.live) {
    toast('Pemesanan belum tersedia. Hubungi administrator.', 'err');
    return;
  }
  if (!DB.session || !DB.session.live) {
    location.hash = '#/masuk';
    toast('Masuk atau daftar sebagai pelanggan untuk membuat pesanan.');
    return;
  }
  if (DB.profile && DB.profile.roleKey !== 'customer') {
    toast('Pemesanan publik hanya tersedia untuk akun pelanggan.');
    return;
  }
  const v = openModal(modalHead('Buat Pesanan — Resi Acak Teraudit') +
    '<div class="modal-body">' +
    '<div class="field"><label>Nama pengirim</label><input class="input" id="od-name" placeholder="Nama Anda"></div>' +
    '<div class="location-pair">' +
    '<section class="location-panel"><h4>Alamat asal</h4>' + locationFields('od-origin') + '</section>' +
    '<section class="location-panel"><h4>Alamat tujuan</h4>' + locationFields('od-dest') + '</section></div>' +
    '<div class="row2"><div class="field"><label>Layanan</label><select class="input" id="od-service">' + SERVICES.map(s => '<option>' + s + '</option>').join('') + '</select></div>' +
    '<div class="field"><label>Berat (kg)</label><input class="input" id="od-weight" type="number" min="0.1" step="0.1" value="1.5"></div></div>' +
    '<div class="field"><label>Nama penerima</label><input class="input" id="od-recipient" placeholder="Nama penerima"></div>' +
    '<div class="field"><label>Metode pembayaran</label><select class="input" id="od-payment"><option value="qris">QRIS</option><option value="bank_transfer">Transfer Bank</option></select></div>' +
    '<p class="mini-note region-note">Kode wilayah mengikuti Kepmendagri 2025. Kode pos bersumber dari data terbuka dan sebaiknya diverifikasi sebelum pengiriman.</p>' +
    '<p class="mini-note">' + icon('shield-check') + ' Total ongkir dihitung ulang oleh server. Pesanan dibuat setelah metode pembayaran aktif dikonfigurasi.</p>' +
    '</div><div class="modal-foot"><button class="btn btn-light" data-action="modal-close">Batal</button><button class="btn btn-primary" id="od-go">' + icon('package') + ' Buat Pesanan</button></div>', { wide: true });
  bindLocationPair(v, ['od-origin', 'od-dest']);
  $('#od-go', v).onclick = async () => {
    const name = $('#od-name', v).value.trim();
    if (!name) { toast('Isi nama pengirim', 'err'); return; }
    const origin = selectedLocation(v, 'od-origin'), dest = selectedLocation(v, 'od-dest');
    if (!origin || !dest) { toast('Pilih provinsi sampai desa/kelurahan untuk alamat asal dan tujuan', 'err'); return; }
    if (origin.villageCode === dest.villageCode) { toast('Alamat asal dan tujuan tidak boleh sama', 'err'); return; }
    const order = {
      resi: randomResi(), origin: origin.address, dest: dest.address,
      originRegencyCode: origin.regencyCode, destinationRegencyCode: dest.regencyCode,
      service: $('#od-service', v).value,
      weight: Math.max(0.1, +$('#od-weight', v).value || 1),
      recipient: $('#od-recipient', v).value.trim() || undefined
    };
    const method = $('#od-payment', v).value;
    try {
      const settings = await Backend.getPaymentSettings();
      if (method === 'qris' && (!settings.qris_enabled || !settings.qris_image_url)) {
        throw new Error('QRIS belum diaktifkan atau gambarnya belum diatur oleh Super Admin.');
      }
      if (method === 'qris' && new URL(settings.qris_image_url, location.href).protocol !== 'https:') {
        throw new Error('Alamat gambar QRIS harus menggunakan HTTPS.');
      }
      if (method === 'bank_transfer' && (!settings.bank_transfer_enabled || !settings.bank_name || !settings.bank_account || !settings.account_name)) {
        throw new Error('Informasi rekening belum diatur oleh Super Admin.');
      }
      const result = await Backend.placeCustomerOrder(order, method);
      closeModal();
      paymentModal(result, method, settings);
    } catch (e) {
      toast('Pesanan belum dibuat: ' + e.message, 'err');
    }
  };
}
function paymentModal(order, method, settings) {
  const qrUrl = settings.qris_image_url || '';
  if (qrUrl) {
    try {
      if (new URL(qrUrl, location.href).protocol !== 'https:') throw new Error();
    } catch (e) {
      toast('URL QRIS tidak aman. Minta Super Admin memperbaiki pengaturan.', 'err');
      return;
    }
  }
  const paymentStatus = order.status || 'pending';
  const canPay = paymentStatus === 'pending' || paymentStatus === 'rejected';
  const stateLabel = {
    pending: 'Menunggu pembayaran',
    submitted: 'Bukti terkirim, menunggu verifikasi Super Admin',
    confirmed: 'Pembayaran dikonfirmasi',
    rejected: 'Bukti ditolak; unggah bukti pembayaran yang benar',
    cancelled: 'Pembayaran dibatalkan'
  }[paymentStatus] || paymentStatus;
  const v = openModal(modalHead('Pembayaran Manual') +
    '<div class="modal-body"><div class="kv"><span class="muted">Nomor resi</span><b class="mono">' + fmtResi(order.parcel.resi) + '</b></div>' +
    '<div class="kv"><span class="muted">Total pembayaran</span><b style="font-size:20px;color:var(--brand-dark)">Rp ' + Number(order.amount).toLocaleString('id-ID') + '</b></div>' +
    (method === 'qris' && canPay
      ?       '<div style="margin-top:14px"><button class="btn btn-light" id="pay-show-qr">' + icon('file-text') + ' Tampilkan QRIS</button> <button class="btn btn-ghost" id="pay-download-qr">' + icon('download') + ' Unduh QRIS</button>' +
        '<div id="pay-qr-view" class="hidden center" style="padding:16px"><img src="' + esc(qrUrl) + '" alt="QRIS pembayaran spas1 exPress" style="max-width:280px;width:100%;border-radius:12px;border:1px solid var(--line)"></div></div>'
      : method === 'bank_transfer'
        ? '<div class="card card-pad" style="margin-top:14px"><b>' + esc(settings.bank_name) + '</b><div class="kv"><span class="muted">Nomor rekening</span><b class="mono">' + esc(settings.bank_account) + '</b></div><div class="kv"><span class="muted">Atas nama</span><b>' + esc(settings.account_name) + '</b></div></div>'
        : '') +
    (canPay ? '<div class="field" style="margin-top:16px"><label>Unggah bukti pembayaran (JPG/PNG/WebP/PDF, maks. 5 MB)</label><input class="input" id="pay-proof-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></div>' +
      '<button class="btn btn-primary btn-block" id="pay-submit-proof">' + icon('plus') + ' Kirim Bukti Pembayaran</button>' : '') +
    '<p class="mini-note" id="pay-state" style="margin-top:10px">Status: ' + esc(stateLabel) + '.</p></div>' +
    '<div class="modal-foot">' + (paymentStatus === 'pending' ? '<button class="btn btn-danger" id="pay-cancel">' + icon('x') + ' Batalkan</button>' : '') +
    '<button class="btn btn-light" data-action="modal-close">Tutup</button></div>');
  const showQr = $('#pay-show-qr', v);
  if (showQr) showQr.onclick = () => $('#pay-qr-view', v).classList.toggle('hidden');
  const downloadQr = $('#pay-download-qr', v);
  if (downloadQr) downloadQr.onclick = async () => {
    try {
      const response = await fetch(qrUrl);
      if (!response.ok) throw new Error('File QRIS tidak dapat diunduh.');
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = objectUrl; link.download = 'QRIS-spas1-exPress.png'; link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (e) { toast('Unduh QRIS gagal: ' + e.message, 'err'); }
  };
  $('#pay-submit-proof', v).onclick = async () => {
    const file = $('#pay-proof-file', v).files[0];
    try {
      await Backend.submitPaymentProof(order.paymentId, file);
      $('#pay-state', v).textContent = 'Status: bukti terkirim, menunggu verifikasi Super Admin.';
      $('#pay-submit-proof', v).disabled = true;
      toast('Bukti pembayaran terkirim untuk diperiksa.');
    } catch (e) { toast('Bukti pembayaran gagal dikirim: ' + e.message, 'err'); }
  };
  $('#pay-cancel', v).onclick = async () => {
    try {
      await Backend.cancelPayment(order.paymentId);
      closeModal();
      toast('Pembayaran dibatalkan. Pesanan tidak akan diproses.');
      if (location.hash === '#/pesanan' || location.hash === '#/profil') window.refreshRoute();
    } catch (e) { toast('Pembayaran tidak dapat dibatalkan: ' + e.message, 'err'); }
  };
}
async function viewCustomerProfile(root) {
  if (!Backend.live || !DB.session || !DB.session.live) {
    location.hash = '#/masuk';
    toast('Masuk untuk melihat profil dan pesanan Anda.');
    return;
  }
  if (!DB.profile || DB.profile.roleKey !== 'customer') {
    location.hash = '#/app';
    return;
  }
  root.innerHTML = '<div class="page">' + publicHeader('home') +
    '<div class="wrap" style="max-width:900px;padding:32px 16px 56px"><h2>Profil Pelanggan</h2>' +
    '<p class="small muted" style="margin:6px 0 18px">Informasi akun dan pesanan yang terhubung ke akun Anda.</p>' +
    '<section class="card card-pad" style="margin-bottom:20px"><h3>Informasi Profil</h3>' +
    '<div class="row2"><div class="kv"><span class="muted">Nama</span><b>' + esc(DB.profile.name || '—') + '</b></div>' +
    '<div class="kv"><span class="muted">Email</span><b>' + esc(DB.profile.email || '—') + '</b></div>' +
    '<div class="kv"><span class="muted">WhatsApp</span><b>' + esc(DB.profile.phone || '—') + '</b></div></div></section>' +
    '<h3>Pesanan Saya</h3><p class="small muted" style="margin:6px 0 18px">Lihat status pembayaran dan lacak perkembangan pengiriman.</p>' +
    '<div id="my-orders"><div class="card card-pad center">Memuat pesanan…</div></div></div>' + publicFooter() + '</div>';
  bindPublicHeader(root);
  const target = $('#my-orders', root);
  try {
    const { data: payments, error } = await Backend.client.from('payments')
      .select('id,resi,amount,method,status,proof_path,created_at')
      .eq('user_id', DB.session.userId).order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    if (!payments.length) {
      target.innerHTML = '<div class="card card-pad center"><p>Belum ada pesanan.</p><button class="btn btn-primary" data-action="order">Buat Pesanan</button></div>';
      return;
    }
    const resis = payments.map(payment => payment.resi);
    const { data: parcels, error: parcelError } = await Backend.client.from('parcels')
      .select('resi,origin,dest,service,recipient,weight,stage,created_at')
      .in('resi', resis);
    if (parcelError) throw parcelError;
    const parcelByResi = Object.fromEntries(parcels.map(parcel => [parcel.resi, parcel]));
    const paymentLabels = {
      pending: 'Menunggu pembayaran',
      submitted: 'Pembayaran menunggu verifikasi',
      rejected: 'Bukti pembayaran ditolak',
      cancelled: 'Pesanan dibatalkan'
    };
    target.innerHTML = payments.map(payment => {
      const parcel = parcelByResi[payment.resi] || { resi: payment.resi };
      const shipmentStatus = parcel.stage != null && STATUSES[Number(parcel.stage)]
        ? STATUSES[Number(parcel.stage)].label : 'Belum diproses';
      return '<div class="card card-pad" style="margin-bottom:12px"><div class="kv"><b class="mono">' +
        fmtResi(payment.resi) + '</b><span class="chip">' + esc(paymentLabels[payment.status] || payment.status) + '</span></div>' +
        '<p class="small muted" style="margin:6px 0">' + esc(parcel.origin || '—') + ' → ' + esc(parcel.dest || '—') + ' · ' + esc(parcel.service || '') + '</p>' +
        '<div class="kv"><span class="muted">Total</span><b>Rp ' + Number(payment.amount).toLocaleString('id-ID') + '</b></div>' +
        '<div class="kv"><span class="muted">Status pengiriman</span><b>' + esc(shipmentStatus) + '</b></div>' +
        '<div style="display:flex;gap:8px;margin-top:12px"><a class="btn btn-light btn-sm" href="#/lacak/' + esc(payment.resi) + '" target="_blank" rel="noopener">Lacak</a>' +
        (payment.status === 'pending' || payment.status === 'rejected'
          ? '<button class="btn btn-primary btn-sm" data-payment-id="' + payment.id + '">Lanjutkan pembayaran</button>' : '') + '</div></div>';
    }).join('');
    $$('[data-payment-id]', target).forEach(button => button.onclick = async () => {
      const payment = payments.find(item => item.id === button.dataset.paymentId);
      if (!payment) return;
      try {
        const settings = await Backend.getPaymentSettings();
        const methodReady = payment.method === 'qris'
          ? settings.qris_enabled && !!settings.qris_image_url
          : settings.bank_transfer_enabled && !!settings.bank_name && !!settings.bank_account;
        if (!methodReady) throw new Error('Metode pembayaran saat ini belum dikonfigurasi.');
        paymentModal({
          paymentId: payment.id, amount: payment.amount, method: payment.method, status: payment.status,
          parcel: {
            resi: payment.resi, origin: parcelByResi[payment.resi]?.origin || '',
            dest: parcelByResi[payment.resi]?.dest || ''
          }
        }, payment.method, settings);
      } catch (e) { toast('Rincian pembayaran gagal dimuat: ' + e.message, 'err'); }
    });
  } catch (e) {
    target.innerHTML = '<div class="card card-pad"><div class="audit-bad">' + icon('alert-triangle') +
      ' Pesanan gagal dimuat: ' + esc(e.message) + '</div></div>';
  }
}
function ongkirModal() {
  const v = openModal(modalHead('Cek Ongkos Kirim') +
    '<div class="modal-body"><div class="location-pair">' +
    '<section class="location-panel"><h4>Alamat asal</h4>' + locationFields('ok-origin') + '</section>' +
    '<section class="location-panel"><h4>Alamat tujuan</h4>' + locationFields('ok-dest') + '</section></div>' +
    '<div class="row2"><div class="field"><label>Berat (kg)</label><input class="input" id="ok-weight" type="number" min="0.1" step="0.1" value="1"></div>' +
    '<div class="field"><label>Layanan</label><select class="input" id="ok-service">' + SERVICES.map(s => '<option>' + s + '</option>').join('') + '</select></div></div>' +
    '<p class="mini-note region-note">Ini estimasi awal berdasarkan zona, bukan tarif final dari mitra pengiriman. Pastikan tarif akhir sebelum pembayaran.</p>' +
    '<div id="ok-result"></div></div>' +
    '<div class="modal-foot"><button class="btn btn-light" data-action="modal-close">Tutup</button><button class="btn btn-primary" id="ok-go">' + icon('file-text') + ' Hitung Estimasi</button></div>', { wide: true });
  bindLocationPair(v, ['ok-origin', 'ok-dest']);
  $('#ok-go', v).onclick = async () => {
    const o = selectedLocation(v, 'ok-origin'), d = selectedLocation(v, 'ok-dest');
    if (!o || !d) { toast('Pilih provinsi sampai desa/kelurahan untuk kedua alamat', 'err'); return; }
    if (o.villageCode === d.villageCode) { toast('Pilih alamat tujuan yang berbeda', 'err'); return; }
    const w = Math.max(0.1, +$('#ok-weight', v).value || 1), s = $('#ok-service', v).value;
    const zone = regionZone(o, d);
    let price;
    if (Backend.live) {
      try {
        const zoneKey = zone === 'Dalam kabupaten/kota' ? 'within_city' : zone === 'Dalam provinsi' ? 'within_province' : 'cross_province';
        const rates = await Backend.getShippingRates();
        const rate = rates.find(item => item.service === s && item.zone === zoneKey);
        if (!rate) throw new Error('Tarif untuk layanan dan zona ini belum diatur Super Admin.');
        price = Number(rate.amount_per_kg) * Math.ceil(w);
      } catch (e) { toast('Tarif belum dapat dihitung: ' + e.message, 'err'); return; }
    } else {
      const base = { Reguler: 9000, Express: 16000, 'Same Day': 28000 }[s];
      const zoneFee = zone === 'Dalam kabupaten/kota' ? 0 : zone === 'Dalam provinsi' ? 7000 : 16000;
      price = Math.round((base + zoneFee) * Math.ceil(w) / 100) * 100;
    }
    const eta = s === 'Same Day' ? 'Hari ini' : s === 'Express' ? '1–2 hari' : '2–4 hari';
    $('#ok-result', v).innerHTML = '<div class="card card-pad" style="background:var(--brand-soft);border-color:#BBD9FF;margin-top:6px"><div class="kv"><span class="muted">Zona pengiriman</span><b>' + esc(zone) + '</b></div><div class="kv"><span class="muted">Estimasi tiba</span><b>' + eta + '</b></div><div class="kv"><span class="muted">Total ongkir</span><b style="font-size:20px;color:var(--brand-dark)">Rp ' + price.toLocaleString('id-ID') + '</b></div></div>';
  };
}
function pointsModal() {
  const v = openModal(modalHead('Temukan Service Point') + '<div class="modal-body">' +
    '<p class="small muted" style="margin-bottom:12px">Pilih wilayah tujuan untuk pencarian titik layanan.</p>' +
    '<section class="location-panel"><h4>Wilayah</h4>' + locationFields('pt-location') + '</section>' +
    '<div id="pt-result"></div>' +
    '<p class="mini-note region-note">Data lokasi gerai resmi belum tersedia. Daftar gerai tidak dibuat otomatis dari data wilayah.</p></div>' +
    '<div class="modal-foot"><button class="btn btn-light" data-action="modal-close">Tutup</button><button class="btn btn-primary" id="pt-check">' + icon('search') + ' Cari Wilayah</button></div>');
  bindLocationFields(v, 'pt-location');
  $('#pt-check', v).onclick = () => {
    const place = selectedLocation(v, 'pt-location');
    if (!place) { toast('Pilih provinsi sampai desa/kelurahan', 'err'); return; }
    $('#pt-result', v).innerHTML = '<div class="card card-pad" style="margin-top:12px"><b>' + esc(place.address) + '</b><p class="small muted" style="margin-top:6px">Wilayah dan kode pos ditemukan. Hubungi spas1 exPress untuk memastikan titik layanan terdekat.</p></div>';
  };
}
function joinModal(kind) {
  if (Backend.live) {
    location.hash = '#/daftar/' + ({ kurir: 'kurir', agen: 'agen', vendor: 'vendor' }[kind] || 'customer');
    return;
  }
  const titles = { kurir: 'Daftar Sebagai Kurir SPAS1', agen: 'Daftar Sebagai Agen spas1 exPress', vendor: 'Daftar Kandidat Vendor' };
  const v = openModal(modalHead(titles[kind]) +
    '<div class="modal-body"><p class="small muted" style="margin-bottom:14px">Isi formulir singkat berikut — tim kami akan menghubungi Anda untuk proses seleksi.</p>' +
    '<div class="field"><label>Nama lengkap</label><input class="input" id="jn-name" placeholder="Nama Anda"></div>' +
    '<div class="field"><label>Nomor WhatsApp</label><input class="input" id="jn-phone" inputmode="tel" placeholder="08xxxxxxxxxx"></div>' +
    '<section class="location-panel"><h4>Alamat domisili</h4>' + locationFields('jn-location') + '</section>' +
    (kind === 'kurir' ? '<label class="checkline"><input type="checkbox" id="jn-sim" checked> Saya memiliki SIM C aktif</label>' : '') +
    '</div><div class="modal-foot"><button class="btn btn-light" data-action="modal-close">Batal</button><button class="btn btn-primary" id="jn-go">' + icon('check') + ' Kirim Pendaftaran</button></div>');
  bindLocationFields(v, 'jn-location');
  $('#jn-go', v).onclick = () => {
    const name = $('#jn-name', v).value.trim(), phone = $('#jn-phone', v).value.trim();
    if (!name || phone.length < 9) { toast('Lengkapi nama dan nomor WhatsApp', 'err'); return; }
    const location = selectedLocation(v, 'jn-location');
    if (!location) { toast('Pilih provinsi sampai desa/kelurahan', 'err'); return; }
    audit('JOIN_REQUEST', { kind, name, phone, location: location.address });
    closeModal();
    toast('Pendaftaran ' + kind + ' terkirim! Tim kami akan menghubungi Anda.');
    vibrate(40);
  };
}
function fraudModal() {
  const tips = [
    ['Jangan pernah bagikan kode OTP', 'Kode OTP & 2FA hanya untuk Anda. Staf spas1 tidak pernah memintanya.'],
    ['Cek format resi resmi', 'Resi resmi berformat SPS1 + 12 digit dengan checksum valid dan tercatat di rantai audit.'],
    ['Waspada link & APK palsu', 'Aplikasi resmi spas1 exPress adalah PWA ini. Jangan instal APK dari chat.'],
    ['Verifikasi kurir dengan absensi biometrik', 'Kurir resmi tercatat absen wajah + GPS. Minta tunjukkan ID digital bila ragu.'],
    ['Laporkan ke kanal resmi', 'Hubungi Pusat Bantuan bila menemukan akun mencurigakan yang mengatasnamakan spas1.']
  ];
  openModal(modalHead('Kenali Modus Penipuan') + '<div class="modal-body">' +
    '<div class="aware" style="margin:0 0 16px;cursor:default;padding:16px 18px"><div><h3 style="font-size:16px">Waspada <span>penipuan</span>!</h3><p>spas1 exPress tidak pernah meminta OTP, password, atau transfer ke rekening pribadi.</p></div></div>' +
    tips.map(t => '<div style="display:flex;gap:12px;padding:10px 0;border-bottom:1px dashed var(--line)"><span style="color:var(--brand)">' + icon('shield-check') + '</span><div><b style="font-size:13.5px;color:var(--navy)">' + t[0] + '</b><p class="small muted">' + t[1] + '</p></div></div>').join('') +
    '</div><div class="modal-foot"><button class="btn btn-light" data-action="contact">Hubungi Kami</button><button class="btn btn-primary" data-action="modal-close">Saya Mengerti</button></div>');
}
function contactModal() {
  openModal(modalHead('Hubungi Kami') + '<div class="modal-body">' +
    [['headset', 'Call Center', '1500-SPAS1 (08.00–22.00 WIB)'], ['mail', 'Email', 'bantuan@spas1.express'], ['message', 'WhatsApp Resmi', '+62 811-1000-SPAS1'], ['globe', 'Kantor Pusat', 'Jl. spas1 exPress Barat No. 1, Tanjung Balai Karimun, Kepulauan Riau, Indonesia']].map(c =>
      '<div style="display:flex;gap:12px;padding:11px 0;border-bottom:1px dashed var(--line)"><span style="color:var(--brand)">' + icon(c[0]) + '</span><div><b style="font-size:13.5px;color:var(--navy)">' + c[1] + '</b><p class="small muted">' + c[2] + '</p></div></div>').join('') +
    '<p class="mini-note" style="margin-top:12px">Chat WhatsApp dalam aplikasi memerlukan akun pelanggan yang sudah diverifikasi.</p></div>' +
    '<div class="modal-foot"><button class="btn btn-light" data-action="support-chat">' + icon('message') + ' Chat Bantuan</button><button class="btn btn-primary" data-action="modal-close">Tutup</button></div>');
}
function supportChat() {
  if (!Backend.live) {
    toast('Chat API tersedia setelah Supabase LIVE dan Cloudflare Pages dikonfigurasi.', 'warn');
    return;
  }
  if (!DB.session) {
    closeModal();
    location.hash = '#/masuk';
    toast('Masuk atau daftar sebagai pelanggan untuk menggunakan chat bantuan.');
    return;
  }
  const v = openModal(modalHead('Chat Bantuan spas1 exPress') +
    '<div class="modal-body"><div id="chat-history" class="card card-pad" style="max-height:300px;overflow:auto"><p class="small muted">Memuat percakapan…</p></div>' +
    '<div class="field" style="margin-top:12px"><label>Pesan</label><textarea class="input" id="chat-input" maxlength="2000" rows="3" placeholder="Tulis pesan Anda"></textarea></div>' +
    '<p class="mini-note">Pesan tersimpan di inbox Super Admin. Notifikasi WhatsApp membutuhkan template Meta yang disetujui.</p></div>' +
    '<div class="modal-foot"><button class="btn btn-light" data-action="modal-close">Tutup</button><button class="btn btn-primary" id="chat-send">' + icon('arrow-right') + ' Kirim</button></div>');
  const history = $('#chat-history', v);
  const loadMessages = async () => {
    const { data, error } = await Backend.client.from('support_messages')
      .select('sender,channel,body,delivery_status,created_at')
      .eq('user_id', DB.session.userId).order('created_at').limit(100);
    if (error) throw error;
    history.innerHTML = data.length ? data.map(message =>
      '<div style="padding:8px 0;border-bottom:1px solid var(--line)"><b class="small">' +
      (message.sender === 'admin' ? 'Bantuan spas1' : 'Anda') + '</b><p class="small" style="margin:3px 0">' +
      esc(message.body) + '</p><span class="mini-note">' + fmtDT(new Date(message.created_at).getTime()) +
      ' · ' + esc(message.delivery_status) + '</span></div>').join('') :
      '<p class="small muted">Belum ada pesan. Mulai percakapan di bawah.</p>';
    history.scrollTop = history.scrollHeight;
  };
  loadMessages().catch(e => { history.textContent = 'Percakapan gagal dimuat: ' + e.message; });
  $('#chat-send', v).onclick = async () => {
    const button = $('#chat-send', v);
    const body = $('#chat-input', v).value.trim();
    if (!body) { toast('Tulis pesan terlebih dahulu.', 'warn'); return; }
    button.disabled = true;
    try {
      const result = await Backend.sendSupportMessage(body);
      $('#chat-input', v).value = '';
      await loadMessages();
      toast(result.whatsappNotified ? 'Pesan terkirim dan notifikasi WhatsApp dikirim.' :
        'Pesan tersimpan di inbox; notifikasi WhatsApp gagal: ' + result.notice, result.whatsappNotified ? 'ok' : 'warn');
    } catch (e) { toast('Pesan gagal dikirim: ' + e.message, 'err'); }
    finally { button.disabled = false; }
  };
}
function legalModal(kind) {
  const body = {
    privacy: ['Data akun, pesanan, absensi, lokasi, dan verifikasi wajah digunakan untuk menjalankan layanan spas1 exPress. Data dapat tersimpan di perangkat dan disinkronkan ke backend Supabase yang dikonfigurasi oleh spas1 exPress.', 'Data akun dan operasional hanya boleh digunakan untuk keperluan layanan. Hindari memakai perangkat bersama dan jangan bagikan kode OTP kepada siapa pun.', 'Untuk permintaan akses, koreksi, atau penghapusan data, hubungi kanal bantuan resmi spas1 exPress.'],
    terms: ['Layanan spas1 exPress mencakup pengiriman Reguler, Express, dan Same Day dengan estimasi sesuai layanan.', 'Barang terlarang mengikuti regulasi penerbangan & pos yang berlaku. Klaim kehilangan/kerusakan diajukan maksimal 7 hari sejak status diterima.', 'Setiap resi dan event perjalanan tersegel hash SHA-256; perubahan data di luar rantai resmi dianggap tidak sah.'],
    antijudi: ['spas1 exPress berkomitmen memberantas konten judi online di seluruh kanal resmi.', 'Laporkan situs/akun yang mengatasnamakan spas1 untuk promosi judi online ke bantuan@spas1.express.', 'Kami bekerja sama dengan regulator untuk pemblokiran dan penindakan.']
  }[kind] || [];
  const titles = { privacy: 'Kebijakan Privasi', terms: 'Ketentuan Layanan', antijudi: 'spas1 Anti Judi Online' };
  openModal(modalHead(titles[kind]) + '<div class="modal-body">' + body.map(p => '<p style="font-size:13.5px;color:var(--muted);margin-bottom:12px">' + esc(p) + '</p>').join('') + '</div><div class="modal-foot"><button class="btn btn-primary" data-action="modal-close">Tutup</button></div>');
}

/* ---- aksi publik ---- */
Object.assign(window.A, {
  'theme-toggle': toggleTheme,
  'modal-close': () => closeModal(),
  'track-go': () => goTrack($('#home-resi') ? $('#home-resi').value : ''),
  'track-go2': () => goTrack($('#track-resi') ? $('#track-resi').value : ''),
  'copy-resi': el => copyText(el.dataset.resi, 'Resi disalin: ' + el.dataset.resi),
  order: orderModal, ongkir: ongkirModal, points: pointsModal, fraud: fraudModal, contact: contactModal,
  'support-chat': supportChat,
  'join-customer': () => { location.hash = '#/daftar/customer'; },
  'join-kurir': () => joinModal('kurir'), 'join-agen': () => joinModal('agen'), 'join-vendor': () => joinModal('vendor'),
  privacy: () => legalModal('privacy'), terms: () => legalModal('terms'), antijudi: () => legalModal('antijudi')
});
