/* ============ spas1 exPress — Supabase backend adapter ============
 * Supabase handles OAuth, OTP/MFA, data synchronization, and server-side audit hashing.
 * supabase-js is loaded only when the production backend is configured.
 */
'use strict';
globalThis.Backend = {
  client: null,
  _applyUserPromise: null,
  _applyUserId: null,
  get live() {
    const c = (globalThis.SPAS1_CONFIG || {}).supabase || {};
    return !!(c.url && c.anonKey);
  },
  async init() {
    if (!this.live) return false;
    const mod = await import('https://esm.sh/@supabase/supabase-js@2');
    const c = globalThis.SPAS1_CONFIG.supabase;
    this.client = mod.createClient(c.url, c.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    this.client.auth.onAuthStateChange((ev, sess) => {
      if (ev === 'SIGNED_IN' && sess) {
        setTimeout(() => this.applyUser(sess.user)
          .catch(async e => {
            console.error('[backend] account initialization failed', e);
            toast('Akun live gagal dimuat: ' + e.message, 'err');
            try { await this.signOut(); }
            catch (signOutError) { console.error('[backend] sign-out after initialization failure', signOutError); }
          }), 0);
      }
      if (ev === 'SIGNED_OUT') {
        DB.session = null;
        DB.profile = null;
        saveDB();
        if (location.hash.startsWith('#/app')) location.hash = '#/';
      }
    });
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (data && data.session) {
      try { await this.applyUser(data.session.user); }
      catch (e) {
        try { await this.signOut(); }
        catch (signOutError) { console.error('[backend] sign-out after MFA failure', signOutError); }
        throw e;
      }
    } else {
      DB.session = null;
      DB.profile = null;
      saveDB();
    }
    return true;
  },
  applyUser(u) {
    if (this._applyUserPromise && this._applyUserId === u.id) return this._applyUserPromise;
    this._applyUserId = u.id;
    const pending = this._applyUser(u).finally(() => {
      if (this._applyUserPromise === pending) {
        this._applyUserPromise = null;
        this._applyUserId = null;
      }
    });
    this._applyUserPromise = pending;
    return pending;
  },
  async _applyUser(u) {
    const { data, error } = await this.client.from('profiles')
      .select('id,name,email,employee_id,role,account_status,color,phone,face_sig,face_photo,face_at')
      .eq('id', u.id).single();
    if (error || !data) throw error || new Error('Profil Supabase tidak ditemukan.');
    if (data.account_status !== 'active') {
      toast('Akun ini sedang dinonaktifkan. Hubungi Super Admin.', 'err');
      await this.signOut();
      return;
    }
    DB.session = null;
    DB.profile = null;
    saveDB();
    try { await this.ensureMfa(data.role); }
    catch (e) {
      try { await this.signOut(); }
      catch (signOutError) { console.error('[backend] sign-out after MFA failure', signOutError); }
      throw e;
    }
    const meta = u.user_metadata || {};
    const name = data.name || meta.full_name || meta.name || (u.email || u.phone || 'Pelanggan').split('@')[0];
    const provider = (u.app_metadata || {}).provider || 'supabase';
    const email = data.email || u.email || u.phone || '';
    const labels = { customer: 'Pelanggan', courier: 'Kurir', agent: 'Agen', vendor: 'Vendor', employee: 'Karyawan', super_admin: 'Super Admin' };
    const isNewSession = !DB.session || DB.session.userId !== u.id;
    DB.session = { name, email, userId: u.id, provider, at: Date.now(), live: true, mfaVerified: true };
    DB.profile = {
      name, email, provider, roleKey: data.role, role: labels[data.role] || 'Pelanggan',
      color: data.color || avColor(email || name),
      employeeId: data.employee_id || 'SPS1-' + String(data.role || 'CUSTOMER').toUpperCase(),
      phone: data.phone || ''
    };
    if (isNewSession) audit('LOGIN', { provider, mode: 'supabase-live' }, email);
    if (data.face_sig) DB.face = { sig: data.face_sig, photo: data.face_photo, at: data.face_at, sim: false };
    saveDB();
    if (isNewSession) await this.pull();
    const target = data.role === 'customer' ? '#/profil' : '#/app';
    if (location.hash !== target && !location.hash.startsWith(target + '/')) location.hash = target;
    else window.refreshRoute && window.refreshRoute();
  },
  async ensureMfa(role) {
    const roles = ['customer', 'employee', 'courier', 'agent', 'vendor', 'super_admin'];
    if (!roles.includes(role)) throw new Error('Role akun tidak diizinkan masuk.');
    const { data: aal, error: aalError } = await this.client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aalError) throw aalError;
    if (aal && aal.currentLevel === 'aal2') return;

    const { data: factors, error: factorsError } = await this.client.auth.mfa.listFactors();
    if (factorsError) throw factorsError;
    const totpFactors = factors && factors.totp || [];
    const verifiedFactor = totpFactors.find(factor => factor.status === 'verified');
    if (verifiedFactor) {
      const { data: challenge, error: challengeError } = await this.client.auth.mfa.challenge({
        factorId: verifiedFactor.id
      });
      if (challengeError) throw challengeError;
      await this.promptTotp({
        factorId: verifiedFactor.id,
        challengeId: challenge.id,
        enrollment: false
      });
    } else {
      for (const factor of totpFactors) {
        if (factor.status === 'verified') continue;
        const { error: removeError } = await this.client.auth.mfa.unenroll({ factorId: factor.id });
        if (removeError) throw removeError;
      }
      const { data: enrolled, error: enrollError } = await this.client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'spas1 exPress - ' + role
      });
      if (enrollError) throw enrollError;
      if (!enrolled || !enrolled.id || !enrolled.totp || !enrolled.totp.qr_code || !enrolled.totp.secret) {
        throw new Error('Supabase tidak mengembalikan informasi pendaftaran authenticator yang lengkap.');
      }
      const { data: challenge, error: challengeError } = await this.client.auth.mfa.challenge({
        factorId: enrolled.id
      });
      if (challengeError) throw challengeError;
      await this.promptTotp({
        factorId: enrolled.id,
        challengeId: challenge.id,
        enrollment: true,
        qrCode: enrolled.totp.qr_code,
        secret: enrolled.totp.secret
      });
    }

    const { data: verifiedAal, error: verifiedAalError } = await this.client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (verifiedAalError) throw verifiedAalError;
    if (!verifiedAal || verifiedAal.currentLevel !== 'aal2') {
      throw new Error('Verifikasi authenticator belum menaikkan sesi ke tingkat keamanan AAL2.');
    }
  },
  promptTotp({ factorId, challengeId, enrollment, qrCode, secret }) {
    return new Promise((resolve, reject) => {
      let completed = false;
      const title = enrollment ? 'Aktifkan 2FA Google Authenticator' : 'Verifikasi 2FA Google Authenticator';
      const setup = enrollment
        ? '<p class="small muted center">Pindai QR dengan Google Authenticator atau aplikasi TOTP lain, lalu masukkan kode 6 digit yang muncul.</p>' +
          '<img class="mfa-qr" src="' + esc(qrCode) + '" alt="QR pendaftaran authenticator">' +
          '<p class="small center">Jika QR tidak terbaca, masukkan kunci ini secara manual:</p>' +
          '<p class="mono center mfa-secret">' + esc(secret) + '</p>'
        : '<p class="small muted center">Buka Google Authenticator dan masukkan kode 6 digit untuk melanjutkan.</p>';
      const v = openModal(modalHead(title) +
        '<div class="modal-body">' + setup +
        '<div class="otp-grid" id="mfa-grid">' + Array.from({ length: 6 }, (_, i) => '<input inputmode="numeric" maxlength="1" autocomplete="' + (i === 0 ? 'one-time-code' : 'off') + '" aria-label="Digit ' + (i + 1) + '">').join('') + '</div>' +
        '<p id="mfa-error" class="small center" role="status" aria-live="polite"></p></div>' +
        '<div class="modal-foot"><button class="btn btn-primary btn-block" id="mfa-go">' +
        (enrollment ? 'Aktifkan 2FA & Lanjutkan' : 'Verifikasi & Lanjutkan') + '</button></div>', {
          persistent: true,
          onClose: () => { if (!completed) reject(new Error('Proses verifikasi 2FA dibatalkan.')); }
        });
      const inputs = $$('#mfa-grid input', v);
      const button = $('#mfa-go', v);
      const message = $('#mfa-error', v);
      inputs[0].focus();
      inputs.forEach((input, index) => {
        input.addEventListener('input', () => {
          input.value = input.value.replace(/\D/g, '').slice(0, 1);
          if (input.value && index < inputs.length - 1) inputs[index + 1].focus();
        });
        input.addEventListener('keydown', event => {
          if (event.key === 'Backspace' && !input.value && index > 0) inputs[index - 1].focus();
          if (event.key === 'Enter') button.click();
        });
      });
      button.onclick = async () => {
        const code = inputs.map(input => input.value).join('');
        if (!/^\d{6}$/.test(code)) {
          message.textContent = 'Masukkan kode authenticator 6 digit.';
          return;
        }
        button.disabled = true;
        message.textContent = 'Memverifikasi kode…';
        try {
          const { error } = await this.client.auth.mfa.verify({ factorId, challengeId, code });
          if (error) {
            message.textContent = 'Kode tidak valid atau kedaluwarsa. Coba kode terbaru dari authenticator.';
            inputs.forEach(input => { input.value = ''; });
            inputs[0].focus();
            button.disabled = false;
            return;
          }
          completed = true;
          audit('MFA_VERIFIED', { mode: 'totp' });
          closeModal();
          toast(enrollment ? '2FA aktif — authenticator terverifikasi.' : '2FA terverifikasi.');
          resolve();
        } catch (error) {
          message.textContent = 'Verifikasi gagal: ' + error.message;
          button.disabled = false;
        }
      };
    });
  },
  /* OAuth asli: Google & Apple (provider diaktifkan di dashboard Supabase) */
  async signInOAuth(provider, turnstileToken) {
    await Security.verifyOAuth(turnstileToken);
    const config = globalThis.SPAS1_CONFIG.supabase;
    const response = await fetch(config.url + '/auth/v1/settings', {
      headers: { apikey: config.anonKey }
    });
    if (!response.ok) throw new Error('Tidak dapat memeriksa status provider OAuth di Supabase.');
    const settings = await response.json();
    if (!settings.external || settings.external[provider] !== true) {
      throw new Error('OAuth provider not enabled: ' + provider);
    }
    const { error } = await this.client.auth.signInWithOAuth({
      provider, options: { redirectTo: location.href.split('#')[0] }
    });
    if (error) throw error;
  },
  async sendEmailOtp(email, captchaToken, shouldCreateUser, metadata) {
    const { error } = await this.client.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: !!shouldCreateUser, captchaToken, data: metadata || {} }
    });
    if (error) throw error;
    audit('OTP_SENT', { channel: 'email-live' });
  },
  async verifyEmailOtp(email, token, captchaToken) {
    const { data, error } = await this.client.auth.verifyOtp({ email, token, type: 'email', captchaToken });
    if (error) throw error;
    audit('OTP_OK', { channel: 'email-live' });
    return data;
  },
  async submitRoleApplication(role, details) {
    const { data, error } = await this.client.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error('Sesi login tidak ditemukan.');
    const result = await this.client.from('role_applications').insert({
      user_id: data.user.id, requested_role: role, details, status: 'pending'
    });
    if (result.error) throw result.error;
  },
  async trackPublic(resi) {
    const { data, error } = await this.client.rpc('track_parcel_public', { parcel_resi: resi });
    if (error) throw error;
    return data || [];
  },
  async getPaymentSettings() {
    const { data, error } = await this.client.from('payment_settings')
      .select('bank_name,bank_account,account_name,qris_image_url,qris_enabled,bank_transfer_enabled')
      .eq('id', 1).single();
    if (error) throw error;
    return data;
  },
  async getShippingRates() {
    const { data, error } = await this.client.from('shipping_rates')
      .select('service,zone,amount_per_kg').order('service').order('zone');
    if (error) throw error;
    return data || [];
  },
  cacheParcel(remote, creator) {
    const events = (remote.parcel_events || []).slice().sort((a, b) => a.stage - b.stage).map(ev => ({
      ts: Number(ev.ts), stage: Number(ev.stage), status: ev.status, loc: ev.loc,
      note: ev.note, prev: ev.prev_hash, hash: ev.hash
    }));
    const parcel = {
      resi: remote.resi, createdAt: Number(remote.created_at), origin: remote.origin, dest: remote.dest,
      service: remote.service, recipient: remote.recipient || '', weight: Number(remote.weight),
      stage: Number(remote.stage), events, creator: remote.creator || creator || 'server', server: true
    };
    const local = findParcel(parcel.resi);
    if (!local) DB.parcels.unshift(parcel);
    else Object.assign(local, parcel);
    saveDB();
    return local || parcel;
  },
  cacheRpcParcel(order, result) {
    const event = result.event;
    const parcel = {
      resi: order.resi, createdAt: Number(result.created_at), origin: order.origin, dest: order.dest,
      service: order.service, recipient: order.recipient || '', weight: order.weight, stage: 0,
      creator: DB.profile.name, server: true,
      events: [{
        ts: Number(event.ts), stage: Number(event.stage), status: event.status, loc: event.loc,
        note: event.note, prev: event.prev_hash, hash: event.hash
      }]
    };
    const local = findParcel(parcel.resi);
    if (!local) DB.parcels.unshift(parcel);
    else Object.assign(local, parcel);
    saveDB();
    return local || parcel;
  },
  async placeCustomerOrder(order, method) {
    const { data, error } = await this.client.rpc('create_customer_order', {
      order_resi: order.resi,
      origin_address: order.origin,
      origin_regency_code: order.originRegencyCode,
      destination_address: order.dest,
      destination_regency_code: order.destinationRegencyCode,
      shipping_service: order.service,
      recipient_name: order.recipient,
      package_weight: order.weight,
      payment_method: method
    });
    if (error) throw error;
    if (!data || !data.payment_id || !data.event || !Number.isFinite(Number(data.amount))) {
      throw new Error('Server mengembalikan bukti pesanan yang tidak lengkap.');
    }
    const parcel = this.cacheRpcParcel(order, data);
    audit('ORDER_CREATED', { resi: parcel.resi, paymentId: data.payment_id, amount: Number(data.amount) });
    return { paymentId: data.payment_id, amount: Number(data.amount), parcel };
  },
  async createStaffParcel(order) {
    const { data, error } = await this.client.rpc('create_staff_parcel', {
      order_resi: order.resi, origin_address: order.origin, destination_address: order.dest,
      shipping_service: order.service, recipient_name: order.recipient, package_weight: order.weight
    });
    if (error) throw error;
    const parcel = this.cacheRpcParcel(order, data);
    audit('RESI_GENERATED', { resi: parcel.resi, service: parcel.service });
    return parcel;
  },
  async advanceServerParcel(resi) {
    const parcel = findParcel(resi);
    if (!parcel) throw new Error('Paket tidak ditemukan.');
    const nextStage = parcel.stage + 1;
    const { error } = await this.client.rpc('advance_parcel', { parcel_resi: resi, next_stage: nextStage });
    if (error) throw error;
    const { data, error: readError } = await this.client.from('parcels')
      .select('*,parcel_events(*)').eq('resi', resi).single();
    if (readError) throw readError;
    const updated = this.cacheParcel(data);
    return updated;
  },
  async cancelPayment(paymentId) {
    const { error } = await this.client.rpc('cancel_payment', { payment_id: paymentId });
    if (error) throw error;
  },
  async submitPaymentProof(paymentId, file) {
    const allowed = {
      'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
      'application/pdf': 'pdf'
    };
    if (!file || !allowed[file.type] || file.size > 5 * 1024 * 1024) {
      throw new Error('Bukti pembayaran harus JPG, PNG, WebP, atau PDF maksimal 5 MB.');
    }
    const path = DB.session.userId + '/' + paymentId + '-' + Date.now() + '.' + allowed[file.type];
    const { error: uploadError } = await this.client.storage.from('payment-proofs').upload(path, file, {
      contentType: file.type, upsert: false
    });
    if (uploadError) throw uploadError;
    const { error } = await this.client.rpc('submit_payment_proof', {
      payment_id: paymentId, proof_file_path: path
    });
    if (error) throw error;
    return path;
  },
  async sendSupportMessage(body, targetUserId, targetPhone) {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('Sesi login tidak ditemukan.');
    const response = await fetch(apiEndpoint('/api/whatsapp/messages'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + data.session.access_token
      },
      body: JSON.stringify({ body, targetUserId, targetPhone })
    });
    let result;
    try { result = await response.json(); }
    catch { throw new Error('Server chat mengembalikan respons yang tidak valid.'); }
    if (!response.ok) throw new Error(result.error || 'Pesan gagal dikirim.');
    return result;
  },
  async signOut() {
    const { error } = await this.client.auth.signOut();
    if (error) throw error;
  },

  /* ---- sinkronisasi tulis ---- */
  _push(table, row, opts) {
    if (!this.live || !this.client) return;
    let q = this.client.from(table);
    q = opts && opts.upsert ? q.upsert(row, opts.upsert) : q.insert(row);
    q.then(({ error }) => { if (error) console.warn('[supabase sync]', table, error.message); });
  },
  async syncAudit(e) {
    if (!this.live || !this.client) return;
    const { error } = await this.client.from('audit_log').insert({
      ts: e.ts, type: e.type, actor: e.actor, detail: e.detail
    });
    if (error) throw error;
  },
  async syncAttendance(r) {
    if (!this.live || !this.client) return;
    const { data, error } = await this.client.from('attendance').insert({
      id: r.id, date: r.date, type: r.type, ts: r.ts, lat: r.lat, lng: r.lng,
      acc: r.acc, geo: r.geo, in_fence: r.inFence, photo: r.photo, score: r.score
    }).select('prev_hash, hash').single();
    if (error) throw error;
    r.prev = data.prev_hash;
    r.hash = data.hash;
    r.server = true;
    saveDB();
  },
  syncParcel(p) {
    this._push('parcels', { resi: p.resi, creator: p.creator, origin: p.origin, dest: p.dest, service: p.service, recipient: p.recipient, weight: p.weight, stage: p.stage, created_at: p.createdAt }, { upsert: { onConflict: 'resi' } });
    this._push('parcel_events', p.events.map(ev => ({ resi: p.resi, ts: ev.ts, stage: ev.stage, status: ev.status, loc: ev.loc, note: ev.note })), { upsert: { onConflict: 'resi,stage' } });
  },
  async syncFace() {
    if (!this.live || !DB.face || !DB.session) return;
    const { data, error: userError } = await this.client.auth.getUser();
    if (userError) throw userError;
    if (!data.user) throw new Error('Sesi login tidak ditemukan.');
    const { error } = await this.client.from('profiles')
      .update({ name: DB.profile.name, face_sig: DB.face.sig, face_photo: DB.face.photo, face_at: DB.face.at })
      .eq('id', data.user.id);
    if (error) throw error;
  },
  /* ---- tarik data lintas perangkat ---- */
  async pull() {
    if (!this.live || !this.client) return;
    const [att, par] = await Promise.all([
      this.client.from('attendance').select('*').order('ts'),
      this.client.from('parcels').select('*, parcel_events(*)').order('created_at', { ascending: false })
    ]);
    if (att.error) throw att.error;
    if (par.error) throw par.error;
    if (att.data) att.data.forEach(r => {
      const attendance = {
        id: r.id, date: r.date, type: r.type, ts: r.ts, lat: r.lat, lng: r.lng,
        acc: r.acc, geo: r.geo, inFence: r.in_fence, photo: r.photo, score: r.score,
        prev: r.prev_hash, hash: r.hash, server: true
      };
      const local = DB.attendance.find(item => item.id === r.id);
      if (local) Object.assign(local, attendance);
      else DB.attendance.push(attendance);
    });
    if (par.data) par.data.forEach(p => this.cacheParcel(p));
    saveDB();
    window.refreshRoute && window.refreshRoute();
  },
  /* realtime: paket diperbarui perangkat lain -> tarik ulang */
  watchParcels() {
    if (!this.live || !this.client) return;
    this.client.channel('parcels-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parcel_events' }, () => {
        this.pull().catch(error => {
          console.error('[supabase realtime] refresh failed', error);
          toast('Pembaruan paket gagal dimuat: ' + error.message, 'err');
        });
      })
      .subscribe();
  }
};
