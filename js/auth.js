/* ============ spas1 exPress — Supabase authentication ============ */
'use strict';
const AV_COLORS = ['#007FFF', '#0069D9', '#1FA971', '#7C3AED', '#DB2777', '#E9A23B'];
const avColor = email => AV_COLORS[(email || 'x').split('').reduce((s, c) => s + c.charCodeAt(0), 0) % AV_COLORS.length];
const initials = name => (name || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();

function viewLogin(root) {
  if (!globalThis.Backend || !Backend.live) {
    if (DB.session && !DB.session.live) {
      DB.session = null; DB.profile = null; saveDB();
    }
    root.innerHTML = '<div class="page login-wrap">' + themeToggleButton('login') +
      '<div class="card card-pad center" style="max-width:500px"><h2>Login belum tersedia</h2>' +
      '<p class="small muted" style="margin:12px 0 20px">Backend Supabase belum dikonfigurasi. Hubungi administrator sebelum menggunakan aplikasi.</p>' +
      '<a class="btn btn-primary" href="#/">Kembali ke Beranda</a></div></div>';
    return;
  }
  if (DB.session && DB.session.live) {
    location.hash = DB.profile && DB.profile.roleKey === 'customer' ? '#/profil' : '#/app';
    return;
  }
  renderLiveLogin(root);
}

async function logout() {
  const email = DB.session ? DB.session.email : '-';
  if (globalThis.Backend && Backend.live) {
    try { await Backend.signOut(); }
    catch (e) { toast('Gagal keluar dari Supabase: ' + e.message, 'err'); return; }
  }
  audit('LOGOUT', { email });
  DB.session = null; saveDB();
  toast('Anda telah keluar. Sampai jumpa!');
  location.hash = '#/';
}
function requireAuth() {
  if (!Backend.live || !DB.session || !DB.session.live) { location.hash = '#/masuk'; return false; }
  return true;
}
function viewPartnerPortal(root) {
  const p = DB.profile || {};
  root.innerHTML = '<div class="page">' + publicHeader('home') +
    '<div class="wrap" style="max-width:880px;padding:38px 16px 56px"><div class="card card-pad">' +
    '<span class="chip chip-blue">' + esc(p.role || 'Mitra') + ' · AKUN AKTIF</span>' +
    '<h2 style="margin:14px 0 6px">Selamat datang, ' + esc(p.name || 'Mitra') + '.</h2>' +
    '<p class="muted">Pengajuan role Anda telah disetujui. Akses operasional yang tersedia mengikuti peran dan kebijakan Super Admin.</p>' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px"><button class="btn btn-light" data-action="contact">Hubungi Bantuan</button>' +
    '<button class="btn btn-danger" id="partner-logout">Keluar</button></div></div></div>' + publicFooter() + '</div>';
  bindPublicHeader(root);
  $('#partner-logout', root).onclick = () => confirmModal('Keluar Akun', 'Akhiri sesi Anda sekarang?', logout, 'Ya, Keluar');
}

/* ============ Mode LIVE: Supabase Auth (OAuth asli + OTP email/SMS asli) ============ */
function renderLiveLogin(root) {
  const LV = { channel: 'email', sent: false, dest: '' };
  root.innerHTML =
    '<div class="page login-wrap">' + themeToggleButton('login') + '<div class="login-card">' +
    '<div class="login-brand">' + logoWhite() +
    '<h2>Satu akun untuk absensi & pengiriman.</h2>' +
    '<p>Masuk dengan Google, Apple, atau kode OTP untuk menggunakan layanan spas1 exPress.</p>' +
    '<div class="login-hero-wrap"><img class="login-hero" src="assets/hero.jpg" alt="Kurir spas1 exPress membawa paket">' +
    '<aside class="login-announcement" role="note" aria-label="Pengumuman keamanan">' +
    '<span class="login-announcement-icon">' + icon('alert-triangle') + '</span>' +
    '<span><strong>Waspada Penipuan</strong><small>spas1 exPress tidak pernah meminta kode OTP atau transfer ke rekening pribadi.</small></span></aside></div>' +
    '<div class="lb-feats">' +
    '<div>' + icon('shield-check') + ' OAuth 2.0 + OTP + MFA TOTP</div>' +
    '<div>' + icon('scan') + ' Absensi biometrik verifikasi wajah</div>' +
    '<div>' + icon('map-pin') + ' GPS live & geofence kantor</div>' +
    '<div>' + icon('log-audit') + ' Audit chain dihitung di server</div>' +
    '</div></div>' +
    '<div class="login-body"><h3>Masuk ke spas1 exPress</h3>' +
    '<p class="sub">Pilih Google, Apple, atau minta kode sekali pakai melalui email atau SMS.</p>' +
    '<button class="oauth-btn" id="lv-google">' + googleSVG + ' Lanjut dengan Google</button>' +
    '<button class="oauth-btn apple" id="lv-apple">' + appleSVG + ' Lanjut dengan Apple</button>' +
    '<p id="lv-oauth-status" class="mini-note" role="status" aria-live="polite" hidden></p>' +
    '<div class="or-line">ATAU OTP SEKALI PAKAI</div>' +
    '<div class="channel-cards" style="grid-template-columns:1fr 1fr">' +
    '<div class="channel-card sel" data-ch="email">' + icon('mail') + '<span>OTP Email</span></div>' +
    '<div class="channel-card" data-ch="sms">' + icon('phone') + '<span>OTP SMS</span></div></div>' +
    '<div class="field" id="lv-email-wrap"><label>Email</label><input class="input" id="lv-email" type="email" placeholder="nama@perusahaan.com"></div>' +
    '<div class="field hidden" id="lv-phone-wrap"><label>Nomor telepon (format internasional)</label><input class="input" id="lv-phone" inputmode="tel" placeholder="+62812xxxxxxx"></div>' +
    '<div class="field"><label>Verifikasi keamanan</label><div id="lv-captcha"></div></div>' +
    '<button class="btn btn-primary btn-block" id="lv-send">' + icon('key') + ' Kirim Kode OTP</button>' +
    '<div id="lv-otp-zone" class="hidden">' +
    '<div class="otp-grid" id="lv-grid">' + Array.from({ length: 8 }, (_, i) => '<input inputmode="numeric" maxlength="1" aria-label="Digit ' + (i + 1) + '">').join('') + '</div>' +
    '<p class="small muted center">Selesaikan Turnstile lagi sebelum memverifikasi kode.</p>' +
    '<button class="btn btn-dark btn-block" id="lv-verify">' + icon('shield-check') + ' Verifikasi & Masuk</button></div>' +
    '<p class="small center" style="margin-top:16px">Belum punya akun? <a href="#/daftar/customer"><b>Daftar Sebagai Pelanggan</b></a></p>' +
    '</div></div></div>';
  Security.mount($('#lv-captcha', root)).catch(e => {
    $('#lv-captcha', root).textContent = e.message;
    toast(e.message, 'err');
  });
  const liveOAuth = async provider => {
    const button = $('#lv-' + provider, root);
    const status = $('#lv-oauth-status', root);
    if (button.disabled) return;
    button.disabled = true;
    status.hidden = false;
    status.textContent = 'Memeriksa verifikasi keamanan…';
    try {
      const token = Security.consumeToken();
      status.textContent = 'Menghubungkan ke ' + (provider === 'google' ? 'Google' : 'Apple') + '…';
      await Backend.signInOAuth(provider, token);
      status.textContent = 'Menunggu pengalihan ke ' + (provider === 'google' ? 'Google' : 'Apple') + '…';
    } catch (e) {
      const message = /provider not enabled/i.test(e.message)
        ? 'Login ' + (provider === 'google' ? 'Google' : 'Apple') + ' belum diaktifkan di Supabase Auth.'
        : e.message === 'Selesaikan verifikasi Turnstile terlebih dahulu.'
          ? 'Verifikasi Turnstile belum selesai. Tunggu sampai berhasil; jika terus berputar, periksa koneksi/VPN dan hostname Turnstile.'
          : e.message;
      status.textContent = message;
      toast('Login OAuth gagal: ' + message, 'err');
    } finally {
      button.disabled = false;
    }
  };
  $('#lv-google', root).onclick = () => liveOAuth('google');
  $('#lv-apple', root).onclick = () => liveOAuth('apple');
  $$('.channel-card', root).forEach(c => c.onclick = () => {
    LV.channel = c.dataset.ch; LV.sent = false;
    $$('.channel-card', root).forEach(x => x.classList.toggle('sel', x === c));
    $('#lv-email-wrap', root).classList.toggle('hidden', LV.channel !== 'email');
    $('#lv-phone-wrap', root).classList.toggle('hidden', LV.channel !== 'sms');
    $('#lv-otp-zone', root).classList.add('hidden');
    $$('#lv-grid input', root).forEach(input => { input.value = ''; });
  });
  $('#lv-send', root).onclick = async () => {
    try {
      let destination;
      if (LV.channel === 'email') {
        destination = $('#lv-email', root).value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(destination)) { toast('Email tidak valid', 'err'); return; }
      } else {
        destination = $('#lv-phone', root).value.trim();
        if (!/^\+\d{9,15}$/.test(destination)) { toast('Gunakan format internasional, mis. +62812…', 'err'); return; }
      }
      const captchaToken = Security.consumeToken();
      LV.dest = destination;
      if (LV.channel === 'email') await Backend.sendEmailOtp(destination, captchaToken, false);
      else await Backend.sendPhoneOtp(destination, captchaToken);
      LV.sent = true;
      $('#lv-otp-zone', root).classList.remove('hidden');
      $$('#lv-grid input', root)[0].focus();
      toast('Kode OTP terkirim ke ' + LV.dest);
    } catch (e) {
      const message = e.message && e.message.includes('Signups not allowed for otp')
        ? 'Email ini belum terdaftar. Pilih “Daftar Sebagai Pelanggan” untuk membuat akun terlebih dahulu.'
        : e.message;
      toast('Gagal mengirim OTP: ' + message, 'err');
    }
  };
  const inputs = $$('#lv-grid input', root);
  inputs.forEach((inp, i) => {
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 1); if (inp.value && i < 7) inputs[i + 1].focus(); });
    inp.addEventListener('keydown', e => { if (e.key === 'Backspace' && !inp.value && i > 0) inputs[i - 1].focus(); });
  });
  $('#lv-verify', root).onclick = async () => {
    const code = inputs.map(i => i.value).join('');
    const validLengths = LV.channel === 'email' ? [8] : [6, 8];
    if (!validLengths.includes(code.length)) {
      toast(LV.channel === 'email' ? 'Masukkan kode OTP email 8 digit.' : 'Masukkan kode OTP SMS lengkap.', 'warn');
      return;
    }
    try {
      const captchaToken = Security.consumeToken();
      if (LV.channel === 'email') await Backend.verifyEmailOtp(LV.dest, code, captchaToken);
      else await Backend.verifyPhoneOtp(LV.dest, code, captchaToken);
      toast('Verifikasi berhasil — masuk…');
    } catch (e) {
      audit('OTP_FAIL', { mode: 'live', channel: LV.channel });
      toast('Kode salah/kedaluwarsa: ' + e.message, 'err');
    }
  };
}

function viewRegister(root, requestedRole) {
  const roles = {
    customer: { db: null, title: 'Daftar Sebagai Pelanggan' },
    kurir: { db: 'courier', title: 'Daftar Sebagai Kurir SPAS1' },
    agen: { db: 'agent', title: 'Daftar Sebagai Agen spas1 exPress' },
    vendor: { db: 'vendor', title: 'Daftar Kandidat Vendor' }
  };
  const role = roles[requestedRole] || roles.customer;
  if (!Backend.live) {
    root.innerHTML = '<div class="page">' + publicHeader('home') +
      '<div class="wrap" style="max-width:680px;padding:48px 16px"><div class="card card-pad center">' +
      '<h2>' + esc(role.title) + '</h2><p class="muted" style="margin:12px 0">Pendaftaran akun dan pengajuan role memerlukan Supabase LIVE agar verifikasi email serta persetujuan tercatat di server.</p>' +
      '<a class="btn btn-primary" href="#/masuk">Masuk Aplikasi</a></div></div>' + publicFooter() + '</div>';
    bindPublicHeader(root);
    return;
  }
  if (DB.session && !role.db) {
    location.hash = '#/';
    toast('Anda sudah masuk sebagai pelanggan.');
    return;
  }

  const isLoggedIn = !!DB.session;
  const state = { sent: false, details: null, location: null };
  root.innerHTML = '<div class="page">' + publicHeader('home') +
    '<div class="wrap" style="max-width:760px;padding:34px 16px 56px"><div class="card card-pad">' +
    '<h2 style="margin-bottom:6px">' + esc(role.title) + '</h2>' +
    '<p class="small muted" style="margin-bottom:20px">' +
    (role.db ? 'Akun pelanggan aktif setelah verifikasi email. Pengajuan kurir/agen/vendor menunggu persetujuan Super Admin.' : 'Verifikasi email untuk mengaktifkan akun pelanggan.') +
    '</p><div id="reg-fields">' +
    (isLoggedIn
      ? '<div class="kv"><span class="muted">Akun</span><b>' + esc(DB.session.email) + '</b></div>'
      : '<div class="row2"><div class="field"><label>Nama lengkap</label><input class="input" id="reg-name" maxlength="120" autocomplete="name" placeholder="Nama Anda"></div>' +
        '<div class="field"><label>Email</label><input class="input" id="reg-email" type="email" autocomplete="email" placeholder="nama@email.com"></div></div>' +
        '<div class="field"><label>Nomor WhatsApp</label><input class="input" id="reg-phone" inputmode="tel" maxlength="30" autocomplete="tel" placeholder="+62812xxxxxxx"></div>') +
    (role.db ? '<section class="location-panel" style="margin:14px 0"><h4>Alamat domisili</h4>' + locationFields('reg-location') + '</section>' +
      (role.db === 'courier' ? '<label class="checkline"><input type="checkbox" id="reg-sim"> Saya memiliki SIM C aktif</label>' : '') : '') +
    '</div>' +
    '<div id="reg-otp" class="hidden"><div class="field"><label>Kode OTP email</label><input class="input" id="reg-code" inputmode="numeric" maxlength="8" autocomplete="one-time-code" placeholder="8 digit"></div>' +
    '<p class="small muted">Selesaikan verifikasi Turnstile lagi sebelum mengirim kode.</p></div>' +
    '<div class="field"><label>Verifikasi keamanan</label><div id="reg-captcha"></div></div>' +
    (isLoggedIn
      ? '<button class="btn btn-primary btn-block" id="reg-submit">' + icon('arrow-right') + ' Kirim Pengajuan</button>'
      : '<button class="btn btn-primary btn-block" id="reg-send">' + icon('mail') + ' Kirim OTP Verifikasi</button>' +
        '<button class="btn btn-primary btn-block hidden" id="reg-verify">' + icon('shield-check') + ' Verifikasi &amp; Daftar</button>') +
    '<p class="small center" style="margin-top:16px"><a href="#/masuk">Sudah punya akun? Masuk</a></p>' +
    '</div></div>' + publicFooter() + '</div>';
  bindPublicHeader(root);
  if (role.db) bindLocationFields($('#reg-fields', root), 'reg-location');
  Security.mount($('#reg-captcha', root)).catch(e => {
    $('#reg-captcha', root).textContent = e.message;
    toast(e.message, 'err');
  });

  const readDetails = () => {
    const name = isLoggedIn ? DB.profile.name : $('#reg-name', root).value.trim();
    const rawPhone = isLoggedIn ? (DB.profile.phone || '') : $('#reg-phone', root).value.trim();
    const digits = rawPhone.replace(/[^\d+]/g, '');
    const phone = digits.startsWith('0') ? '+62' + digits.slice(1) :
      digits.startsWith('62') ? '+' + digits : digits;
    if (!isLoggedIn && (!name || name.length > 120 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test($('#reg-email', root).value.trim()))) {
      throw new Error('Isi nama dan email yang valid.');
    }
    if (phone.length > 30) throw new Error('Nomor WhatsApp terlalu panjang.');
    if (role.db && !/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error('Masukkan nomor WhatsApp dengan format internasional, mis. +62812…');
    if (!role.db && phone && !/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error('Nomor WhatsApp harus berformat internasional, mis. +62812…');
    let location = null;
    if (role.db) {
      location = selectedLocation(root, 'reg-location');
      if (!location) throw new Error('Pilih alamat domisili sampai desa/kelurahan.');
    }
    return {
      name, phone, address: location ? location.address : '',
      villageCode: location ? location.villageCode : '',
      simC: role.db === 'courier' && !!$('#reg-sim', root).checked
    };
  };

  if (isLoggedIn) {
    $('#reg-submit', root).onclick = async () => {
      try {
        state.details = readDetails();
        await Backend.submitRoleApplication(role.db, state.details);
        toast('Pengajuan terkirim. Role mitra menunggu persetujuan Super Admin.');
        $('#reg-submit', root).disabled = true;
      } catch (e) { toast('Pengajuan gagal: ' + e.message, 'err'); }
    };
    return;
  }

  $('#reg-send', root).onclick = async () => {
    try {
      state.details = readDetails();
      const email = $('#reg-email', root).value.trim();
      const captchaToken = Security.consumeToken();
      await Backend.sendEmailOtp(email, captchaToken, true, {
        full_name: state.details.name,
        phone: state.details.phone
      });
      state.sent = true;
      $('#reg-fields', root).classList.add('hidden');
      $('#reg-send', root).classList.add('hidden');
      $('#reg-otp', root).classList.remove('hidden');
      $('#reg-verify', root).classList.remove('hidden');
      toast('OTP verifikasi terkirim ke email Anda.');
    } catch (e) { toast('Gagal mengirim OTP: ' + e.message, 'err'); }
  };
  $('#reg-verify', root).onclick = async () => {
    if (!state.sent) return;
    const code = $('#reg-code', root).value.trim();
    if (!/^\d{8}$/.test(code)) { toast('Masukkan kode OTP email 8 digit.', 'err'); return; }
    try {
      const captchaToken = Security.consumeToken();
      await Backend.verifyEmailOtp($('#reg-email', root).value.trim(), code, captchaToken);
      if (role.db) await Backend.submitRoleApplication(role.db, state.details);
      toast(role.db ? 'Akun aktif sebagai pelanggan. Pengajuan role menunggu persetujuan Super Admin.' : 'Akun pelanggan berhasil diverifikasi.');
      location.hash = '#/profil';
    } catch (e) { toast('Pendaftaran gagal: ' + e.message, 'err'); }
  };
}
