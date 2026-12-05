/* ============ Super Admin console ============ */
'use strict';

async function viewAdmin(root) {
  if (!Backend.live || !DB.session || DB.profile.roleKey !== 'super_admin') {
    location.hash = '#/app';
    toast('Halaman ini hanya untuk Super Admin.', 'err');
    return;
  }
  root.innerHTML = appShell('Super Admin', '#/app/admin',
    '<div class="page-head"><h2>Panel Super Admin</h2><div class="spacer"></div><button class="btn btn-light btn-sm" id="admin-refresh">' + icon('refresh') + ' Muat ulang</button>' +
    '<p>Kelola role, pembayaran manual, absensi, paket, dan informasi pembayaran. Setiap keputusan tetap dicatat di server.</p></div>' +
    '<div id="admin-content"><div class="card card-pad center">Memuat data server…</div></div>');
  $('#admin-refresh', root).onclick = () => viewAdmin(root);
  const content = $('#admin-content', root);

  const results = await Promise.all([
    Backend.client.from('profiles').select('id,name,email,phone,role,account_status,employee_id').order('created_at', { ascending: false }),
    Backend.client.from('role_applications').select('*').order('submitted_at', { ascending: false }).limit(100),
    Backend.client.from('payments').select('*').order('created_at', { ascending: false }).limit(100),
    Backend.client.from('parcels').select('*,parcel_events(*)').order('created_at', { ascending: false }).limit(100),
    Backend.client.from('attendance').select('*').order('ts', { ascending: false }).limit(100),
    Backend.client.from('payment_settings').select('*').eq('id', 1).single(),
    Backend.client.from('audit_log').select('seq,ts,type,actor,detail,hash').order('seq', { ascending: false }).limit(50),
    Backend.client.from('support_messages').select('*').order('created_at', { ascending: false }).limit(150),
    Backend.client.from('shipping_rates').select('service,zone,amount_per_kg')
  ]);
  const failed = results.find(result => result.error);
  if (failed) {
    content.innerHTML = '<div class="card card-pad"><div class="audit-bad">' + icon('alert-triangle') +
      ' Data Super Admin gagal dimuat: ' + esc(failed.error.message) + '</div></div>';
    return;
  }
  const [profiles, applications, payments, parcels, attendance, settings, auditRows, messages, shippingRates] = results.map(result => result.data);
  const profileById = Object.fromEntries(profiles.map(profile => [profile.id, profile]));
  const parcelByResi = Object.fromEntries(parcels.map(parcel => [parcel.resi, parcel]));
  const awaitingApps = applications.filter(application => application.status === 'pending');
  const awaitingPayments = payments.filter(payment => payment.status === 'submitted');
  const rateZones = [
    ['within_city', 'Dalam kabupaten/kota'],
    ['within_province', 'Antar kabupaten dalam provinsi'],
    ['cross_province', 'Antar provinsi']
  ];
  const rateServices = ['Reguler', 'Express', 'Same Day'];
  const proofUrls = {};
  for (const payment of awaitingPayments) {
    if (!payment.proof_path) continue;
    const { data, error } = await Backend.client.storage.from('payment-proofs')
      .createSignedUrl(payment.proof_path, 120);
    if (!error && data) proofUrls[payment.id] = data.signedUrl;
  }

  content.innerHTML =
    '<div class="stat-row">' +
    '<div class="stat">' + icon('user') + '<div class="v">' + profiles.length + '</div><div class="l">Akun</div></div>' +
    '<div class="stat">' + icon('clock') + '<div class="v">' + awaitingApps.length + '</div><div class="l">Pengajuan role menunggu</div></div>' +
    '<div class="stat">' + icon('file-text') + '<div class="v">' + awaitingPayments.length + '</div><div class="l">Pembayaran menunggu</div></div>' +
    '<div class="stat">' + icon('package') + '<div class="v">' + parcels.length + '</div><div class="l">Paket tersimpan</div></div>' +
    '</div>' +
    '<section class="card card-pad" style="margin-top:16px"><h3 class="ct">' + icon('user') + ' Pengajuan Role</h3>' +
    (applications.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>PEMOHON</th><th>ROLE</th><th>DETAIL</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>' +
      applications.map(application => {
        const profile = profileById[application.user_id] || {};
        return '<tr><td>' + esc(profile.name || 'Akun') + '<div class="mini-note">' + esc(profile.email || '') + ' · ' + esc(profile.phone || '') + '</div></td>' +
          '<td>' + esc(application.requested_role) + '</td><td class="small">' + esc(JSON.stringify(application.details)) + '</td>' +
          '<td>' + esc(application.status) + '</td><td>' + (application.status === 'pending'
            ? '<button class="btn btn-primary btn-sm" data-app-approve="' + application.id + '">Setujui</button> <button class="btn btn-danger btn-sm" data-app-reject="' + application.id + '">Tolak</button>'
            : esc(application.review_note || '—')) + '</td></tr>';
      }).join('') + '</tbody></table></div>'
      : '<p class="small muted">Belum ada pengajuan role.</p>') + '</section>' +
    '<section class="card card-pad" style="margin-top:16px"><h3 class="ct">' + icon('file-text') + ' Pembayaran Manual</h3>' +
    (payments.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>RESI / PELANGGAN</th><th>JUMLAH</th><th>METODE</th><th>BUKTI</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>' +
      payments.map(payment => {
        const profile = profileById[payment.user_id] || {};
        const parcel = parcelByResi[payment.resi] || {};
        return '<tr><td class="mono">' + esc(payment.resi) + '<div class="mini-note">' + esc(profile.name || profile.email || '') + '</div></td>' +
          '<td>Rp ' + Number(payment.amount).toLocaleString('id-ID') + '</td><td>' + esc(payment.method) + '</td>' +
          '<td>' + (payment.proof_path && proofUrls[payment.id] ? '<a href="' + esc(proofUrls[payment.id]) + '" target="_blank" rel="noopener">Buka bukti</a>' : '—') + '</td>' +
          '<td>' + esc(payment.status) + '</td><td>' + (payment.status === 'submitted'
            ? '<button class="btn btn-primary btn-sm" data-payment-review="confirmed" data-id="' + payment.id + '">Konfirmasi</button> <button class="btn btn-danger btn-sm" data-payment-review="rejected" data-id="' + payment.id + '">Tolak</button>'
            : esc(payment.review_note || (parcel.stage === 0 ? '—' : 'Diproses'))) + '</td></tr>';
      }).join('') + '</tbody></table></div>'
      : '<p class="small muted">Belum ada pembayaran.</p>') + '</section>' +
    '<section class="card card-pad" style="margin-top:16px"><h3 class="ct">' + icon('file-text') + ' Tarif Pengiriman Server</h3>' +
    '<p class="small muted">Nilai adalah rupiah per kilogram; server membulatkan berat ke atas. Pesanan live ditolak bila tarif zona belum disimpan.</p>' +
    '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>LAYANAN</th>' + rateZones.map(zone => '<th>' + esc(zone[1]) + '</th>').join('') +
    '</tr></thead><tbody>' + rateServices.map(service => '<tr><td><b>' + esc(service) + '</b></td>' +
      rateZones.map(zone => {
        const row = shippingRates.find(rate => rate.service === service && rate.zone === zone[0]);
        const id = 'rate-' + service.toLowerCase().replace(/\s+/g, '-') + '-' + zone[0];
        return '<td><input class="input" type="number" min="1" step="100" id="' + id + '" value="' +
          (row ? Number(row.amount_per_kg) : '') + '" aria-label="' + esc(service + ' ' + zone[1]) + '"></td>';
      }).join('') + '</tr>').join('') + '</tbody></table></div>' +
    '<button class="btn btn-primary" id="admin-save-rates">' + icon('check') + ' Simpan Tarif</button></section>' +
    '<section class="card card-pad" style="margin-top:16px"><h3 class="ct">' + icon('file-text') + ' Pengaturan QRIS & Transfer</h3>' +
    '<div class="row2"><div class="field"><label>Nama bank / penyedia QRIS</label><input class="input" id="admin-bank" value="' + esc(settings.bank_name || '') + '"></div>' +
    '<div class="field"><label>Nomor rekening</label><input class="input" id="admin-account" value="' + esc(settings.bank_account || '') + '"></div></div>' +
    '<div class="row2"><div class="field"><label>Nama pemilik rekening</label><input class="input" id="admin-account-name" value="' + esc(settings.account_name || '') + '"></div>' +
    '<div class="field"><label>Gambar QRIS resmi (PNG/JPG/WebP, maks. 5 MB)</label><input class="input" id="admin-qris-file" type="file" accept="image/png,image/jpeg,image/webp"></div></div>' +
    '<div class="small muted" style="margin-bottom:10px">' + (settings.qris_image_url ? '<a href="' + esc(settings.qris_image_url) + '" target="_blank" rel="noopener">Lihat QRIS aktif</a>' : 'Belum ada gambar QRIS diunggah.') + '</div>' +
    '<label class="checkline"><input type="checkbox" id="admin-qris-enabled"' + (settings.qris_enabled ? ' checked' : '') + '> Aktifkan QRIS</label>' +
    '<label class="checkline"><input type="checkbox" id="admin-bank-enabled"' + (settings.bank_transfer_enabled ? ' checked' : '') + '> Aktifkan transfer bank</label>' +
    '<button class="btn btn-primary" id="admin-save-settings">' + icon('check') + ' Simpan Pengaturan Pembayaran</button></section>' +
    '<section class="card card-pad" style="margin-top:16px"><h3 class="ct">' + icon('package') + ' Paket & Status Pengiriman</h3>' +
    (parcels.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>RESI</th><th>RUTE</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>' +
      parcels.map(parcel => '<tr><td class="mono">' + esc(parcel.resi) + '</td><td>' + esc(parcel.origin) + ' → ' + esc(parcel.dest) + '</td>' +
        '<td>' + esc((parcel.parcel_events || []).sort((a, b) => b.stage - a.stage)[0]?.status || '—') + '</td><td>' +
        (parcel.stage < 6 ? '<button class="btn btn-light btn-sm" data-parcel-next="' + esc(parcel.resi) + '">Proses tahap berikutnya</button>' : 'Selesai') + '</td></tr>').join('') +
      '</tbody></table></div>' : '<p class="small muted">Belum ada paket.</p>') + '</section>' +
    '<section class="card card-pad" style="margin-top:16px"><h3 class="ct">' + icon('scan') + ' Absensi Terbaru</h3>' +
    (attendance.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>WAKTU</th><th>KARYAWAN</th><th>JENIS</th><th>GPS</th></tr></thead><tbody>' +
      attendance.map(record => '<tr><td>' + fmtDT(record.ts) + '</td><td>' + esc(profileById[record.user_id]?.name || record.user_id) + '</td>' +
        '<td>' + esc(record.type) + '</td><td>' + Number(record.lat).toFixed(5) + ', ' + Number(record.lng).toFixed(5) + ' (' + esc(record.geo) + ')</td></tr>').join('') +
      '</tbody></table></div>' : '<p class="small muted">Belum ada catatan absensi.</p>') + '</section>' +
    '<section class="card card-pad" style="margin-top:16px"><h3 class="ct">' + icon('message') + ' Inbox WhatsApp & Web</h3>' +
    (messages.length ? messages.map(message => {
      const profile = message.user_id ? profileById[message.user_id] || {} : {};
      return '<div style="padding:12px 0;border-bottom:1px solid var(--line)"><div class="kv"><b>' +
        esc(profile.name || message.customer_phone || 'Kontak WhatsApp') + '</b><span class="mini-note">' +
        esc(message.channel) + ' · ' + fmtDT(new Date(message.created_at).getTime()) + ' · ' + esc(message.delivery_status) + '</span></div>' +
        '<p class="small" style="margin:8px 0">' + esc(message.sender === 'admin' ? 'Balasan admin: ' : 'Pelanggan: ') + esc(message.body) + '</p>' +
        '<div style="display:flex;gap:8px"><input class="input" id="admin-reply-' + message.id + '" maxlength="2000" placeholder="Balas ke pelanggan">' +
        '<button class="btn btn-primary btn-sm" data-chat-reply="' + message.id + '" data-user-id="' + (message.user_id || '') +
        '" data-phone="' + esc(message.customer_phone || '') + '">Kirim</button></div></div>';
    }).join('') : '<p class="small muted">Belum ada pesan pelanggan.</p>') + '</section>' +
    '<section class="card card-pad" style="margin-top:16px"><h3 class="ct">' + icon('shield-check') + ' Akun & Audit Terbaru</h3>' +
    '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>AKUN</th><th>ROLE</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>' +
    profiles.map(profile => '<tr><td>' + esc(profile.name || '') + '<div class="mini-note">' + esc(profile.email || '') + '</div></td><td>' + esc(profile.role) + '</td>' +
      '<td>' + esc(profile.account_status) + '</td><td>' + (profile.id !== DB.session.userId
        ? '<button class="btn btn-light btn-sm" data-profile-status="' + (profile.account_status === 'active' ? 'suspended' : 'active') + '" data-id="' + profile.id + '">' + (profile.account_status === 'active' ? 'Nonaktifkan' : 'Aktifkan') + '</button>'
        : 'Akun Anda') + '</td></tr>').join('') +
    '</tbody></table></div><p class="small muted" style="margin-top:12px">Menampilkan ' + auditRows.length + ' event audit terbaru dari server.</p></section>';

  $$('[data-app-approve],[data-app-reject]', content).forEach(button => button.onclick = async () => {
    const approve = button.hasAttribute('data-app-approve');
    try {
      const { error } = await Backend.client.rpc('review_role_application', {
        application_id: button.dataset.appApprove || button.dataset.appReject,
        approve, note: approve ? 'Disetujui Super Admin' : 'Ditolak Super Admin'
      });
      if (error) throw error;
      toast(approve ? 'Role disetujui.' : 'Pengajuan ditolak.');
      await viewAdmin(root);
    } catch (e) { toast('Review role gagal: ' + e.message, 'err'); }
  });
  $$('[data-payment-review]', content).forEach(button => button.onclick = async () => {
    try {
      const { error } = await Backend.client.rpc('review_payment', {
        payment_id: button.dataset.id, decision: button.dataset.paymentReview,
        note: button.dataset.paymentReview === 'confirmed' ? 'Pembayaran diverifikasi' : 'Bukti pembayaran ditolak'
      });
      if (error) throw error;
      toast(button.dataset.paymentReview === 'confirmed' ? 'Pembayaran dikonfirmasi.' : 'Pembayaran ditolak.');
      await viewAdmin(root);
    } catch (e) { toast('Review pembayaran gagal: ' + e.message, 'err'); }
  });
  $$('[data-profile-status]', content).forEach(button => button.onclick = async () => {
    try {
      const { error } = await Backend.client.rpc('set_account_status', {
        target_user: button.dataset.id, next_status: button.dataset.profileStatus
      });
      if (error) throw error;
      toast('Status akun diperbarui.');
      await viewAdmin(root);
    } catch (e) { toast('Status akun gagal diperbarui: ' + e.message, 'err'); }
  });
  $$('[data-parcel-next]', content).forEach(button => button.onclick = async () => {
    try {
      await Backend.advanceServerParcel(button.dataset.parcelNext);
      toast('Status paket berhasil diperbarui.');
      await viewAdmin(root);
    } catch (e) { toast('Status paket gagal diperbarui: ' + e.message, 'err'); }
  });
  $$('[data-chat-reply]', content).forEach(button => button.onclick = async () => {
    const input = $('#admin-reply-' + button.dataset.chatReply, content);
    const body = input.value.trim();
    if (!body) { toast('Tulis balasan terlebih dahulu.', 'warn'); return; }
    button.disabled = true;
    try {
      const result = await Backend.sendSupportMessage(body, button.dataset.userId || null, button.dataset.phone || null);
      if (!result.whatsappNotified) {
        toast('Balasan tersimpan, tetapi Meta gagal mengirim: ' + result.notice, 'warn');
      } else {
        toast('Balasan terkirim melalui WhatsApp.', 'ok');
      }
      await viewAdmin(root);
    } catch (e) { toast('Balasan gagal dikirim: ' + e.message, 'err'); }
    finally { button.disabled = false; }
  });
  $('#admin-save-rates', content).onclick = async () => {
    try {
      const rows = [];
      for (const service of rateServices) {
        for (const zone of rateZones) {
          const id = 'rate-' + service.toLowerCase().replace(/\s+/g, '-') + '-' + zone[0];
          const amount = Number($('#' + id, content).value);
          if (!Number.isSafeInteger(amount) || amount <= 0) {
            throw new Error('Isi tarif rupiah per kilogram untuk semua layanan dan zona.');
          }
          rows.push({
            service, zone: zone[0], amount_per_kg: amount,
            updated_at: new Date().toISOString(), updated_by: DB.session.userId
          });
        }
      }
      const { error } = await Backend.client.from('shipping_rates')
        .upsert(rows, { onConflict: 'service,zone' });
      if (error) throw error;
      toast('Sembilan tarif layanan tersimpan di server.');
      await viewAdmin(root);
    } catch (e) { toast('Tarif gagal disimpan: ' + e.message, 'err'); }
  };
  $('#admin-save-settings', content).onclick = async () => {
    const bankName = $('#admin-bank', content).value.trim();
    const bankAccount = $('#admin-account', content).value.trim();
    const accountName = $('#admin-account-name', content).value.trim();
    const qrisEnabled = $('#admin-qris-enabled', content).checked;
    const bankEnabled = $('#admin-bank-enabled', content).checked;
    const file = $('#admin-qris-file', content).files[0];
    if (bankEnabled && (!bankName || !bankAccount || !accountName)) {
      toast('Lengkapi nama bank, nomor rekening, dan nama pemilik.', 'err');
      return;
    }
    if (qrisEnabled && !file && !settings.qris_image_url) {
      toast('Unggah QRIS resmi sebelum mengaktifkannya.', 'err');
      return;
    }
    try {
      let qrisImageUrl = settings.qris_image_url || '';
      if (file) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
          throw new Error('QRIS harus berupa PNG, JPG, atau WebP maksimal 5 MB.');
        }
        const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
        const path = 'qris/payment-' + Date.now() + '.' + ext;
        const { error: uploadError } = await Backend.client.storage.from('qris-assets').upload(path, file, {
          contentType: file.type, upsert: false
        });
        if (uploadError) throw uploadError;
        qrisImageUrl = Backend.client.storage.from('qris-assets').getPublicUrl(path).data.publicUrl;
      }
      const { error } = await Backend.client.from('payment_settings').update({
        bank_name: bankName, bank_account: bankAccount, account_name: accountName,
        qris_image_url: qrisImageUrl, qris_enabled: qrisEnabled,
        bank_transfer_enabled: bankEnabled, updated_at: new Date().toISOString(),
        updated_by: DB.session.userId
      }).eq('id', 1);
      if (error) throw error;
      toast('Pengaturan pembayaran tersimpan.');
      await viewAdmin(root);
    } catch (e) { toast('Pengaturan pembayaran gagal disimpan: ' + e.message, 'err'); }
  };
}
