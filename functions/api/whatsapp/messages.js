import { corsHeaders, jsonResponse, preflightResponse } from '../../_shared/cors.js';

function serviceHeaders(env, extra = {}) {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY,
    'content-type': 'application/json',
    ...extra
  };
}

async function getProfile(env, userId) {
  const url = new URL('/rest/v1/profiles', env.SUPABASE_URL);
  url.searchParams.set('id', 'eq.' + userId);
  url.searchParams.set('select', 'id,name,email,phone,role,account_status');
  const response = await fetch(url, { headers: serviceHeaders(env) });
  if (!response.ok) throw new Error('Profil tidak dapat dimuat.');
  const profiles = await response.json();
  return profiles[0] || null;
}

async function insertMessage(env, row) {
  const response = await fetch(new URL('/rest/v1/support_messages', env.SUPABASE_URL), {
    method: 'POST',
    headers: serviceHeaders(env, { Prefer: 'return=representation' }),
    body: JSON.stringify(row)
  });
  if (!response.ok) throw new Error('Pesan tidak dapat disimpan ke inbox.');
  const rows = await response.json();
  return rows[0];
}

async function updateDelivery(env, id, status, error, messageId) {
  const url = new URL('/rest/v1/support_messages', env.SUPABASE_URL);
  url.searchParams.set('id', 'eq.' + id);
  const response = await fetch(url, {
    method: 'PATCH',
    headers: serviceHeaders(env, { Prefer: 'return=minimal' }),
    body: JSON.stringify({
      delivery_status: status, delivery_error: error || null,
      wa_message_id: messageId || null
    })
  });
  if (!response.ok) throw new Error('Status pengiriman pesan tidak dapat diperbarui.');
}

async function sendMetaMessage(env, to, payload) {
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    throw new Error('Meta WhatsApp Cloud API belum dikonfigurasi.');
  }
  const version = env.WHATSAPP_GRAPH_API_VERSION || 'v23.0';
  if (!/^v\d+\.\d+$/.test(version)) throw new Error('Versi Graph API tidak valid.');
  const response = await fetch(
    `https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.WHATSAPP_ACCESS_TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, ...payload })
    }
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error && result.error.message || 'Meta menolak pengiriman pesan.');
  return result.messages && result.messages[0] && result.messages[0].id;
}

export async function onRequestPost({ request, env }) {
  const cors = corsHeaders(request, env);
  if (!cors) return jsonResponse({ error: 'Permintaan lintas domain ditolak.' }, 403);
  const json = (body, status = 200) => jsonResponse(body, status, cors);
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: 'Integrasi Supabase server belum dikonfigurasi.' }, 503);
  }
  if (Number(request.headers.get('Content-Length') || 0) > 8192) {
    return json({ error: 'Pesan terlalu besar.' }, 413);
  }
  const authorization = request.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) return json({ error: 'Sesi login diperlukan.' }, 401);

  const userResponse = await fetch(new URL('/auth/v1/user', env.SUPABASE_URL), {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: authorization }
  });
  if (!userResponse.ok) return json({ error: 'Sesi login tidak valid atau kedaluwarsa.' }, 401);
  const user = await userResponse.json();
  let input;
  try {
    const body = await request.text();
    if (body.length > 8192) return json({ error: 'Pesan terlalu besar.' }, 413);
    input = JSON.parse(body);
  } catch {
    return json({ error: 'Format pesan tidak valid.' }, 400);
  }
  if (!input || typeof input.body !== 'string' || input.body.trim().length < 1 || input.body.trim().length > 2000) {
    return json({ error: 'Pesan wajib berisi 1–2000 karakter.' }, 400);
  }

  try {
    const senderProfile = await getProfile(env, user.id);
    if (!senderProfile || senderProfile.account_status !== 'active') {
      return json({ error: 'Akun tidak aktif atau profil tidak ditemukan.' }, 403);
    }
    const isAdmin = senderProfile.role === 'super_admin';
    const targetUserId = typeof input.targetUserId === 'string' ? input.targetUserId : null;
    const targetPhone = typeof input.targetPhone === 'string' ? input.targetPhone.replace(/[^\d+]/g, '') : '';
    if ((targetUserId || targetPhone) && !isAdmin) return json({ error: 'Hanya Super Admin dapat membalas inbox.' }, 403);
    if (isAdmin && !targetUserId && !targetPhone) {
      return json({ error: 'Super Admin harus memilih penerima balasan.' }, 400);
    }

    let target = null;
    if (targetUserId) {
      target = await getProfile(env, targetUserId);
      if (!target || target.account_status !== 'active') return json({ error: 'Akun penerima tidak aktif.' }, 404);
    }
    const phone = target ? target.phone : (isAdmin ? targetPhone : senderProfile.phone);
    if ((targetUserId || targetPhone) && !phone) return json({ error: 'Nomor WhatsApp penerima belum tersedia.' }, 400);
    if ((targetUserId || targetPhone) && !/^\+?[1-9]\d{7,14}$/.test(phone)) {
      return json({ error: 'Nomor WhatsApp harus berformat internasional.' }, 400);
    }

    const adminReply = !!(targetUserId || targetPhone);
    const message = await insertMessage(env, {
      user_id: adminReply ? targetUserId : user.id,
      customer_phone: adminReply ? phone : (senderProfile.phone || null),
      sender: adminReply ? 'admin' : 'customer',
      channel: 'web',
      body: input.body.trim(),
      delivery_status: 'pending'
    });

    let payload;
    let recipient;
    if (adminReply) {
      recipient = phone.replace(/^\+/, '');
      payload = { type: 'text', text: { body: input.body.trim(), preview_url: false } };
    } else {
      if (!env.WHATSAPP_ADMIN_NUMBER || !env.WHATSAPP_ADMIN_TEMPLATE) {
        const notice = 'Nomor admin atau template notifikasi Meta belum dikonfigurasi.';
        try { await updateDelivery(env, message.id, 'failed', notice, null); }
        catch (error) {
          return json({ saved: true, whatsappNotified: false, notice: notice + ' Status inbox gagal dicatat: ' + error.message });
        }
        return json({ saved: true, whatsappNotified: false, notice });
      }
      recipient = env.WHATSAPP_ADMIN_NUMBER.replace(/[^\d]/g, '');
      payload = {
        type: 'template',
        template: {
          name: env.WHATSAPP_ADMIN_TEMPLATE,
          language: { code: 'id' },
          components: [{
            type: 'body',
            parameters: [
              { type: 'text', text: senderProfile.name || 'Pelanggan' },
              { type: 'text', text: senderProfile.phone || 'Tidak tersedia' },
              { type: 'text', text: input.body.trim().slice(0, 900) }
            ]
          }]
        }
      };
    }

    let waMessageId;
    try {
      waMessageId = await sendMetaMessage(env, recipient, payload);
    } catch (error) {
      try { await updateDelivery(env, message.id, 'failed', error.message.slice(0, 500), null); }
      catch (recordError) {
        return json({
          saved: true, whatsappNotified: false,
          notice: error.message + ' Status kegagalan juga tidak tercatat: ' + recordError.message
        });
      }
      return json({ saved: true, whatsappNotified: false, notice: error.message });
    }
    try {
      await updateDelivery(env, message.id, 'sent', null, waMessageId);
    } catch (error) {
      return json({
        saved: true, whatsappNotified: true,
        notice: 'Meta menerima pesan, tetapi status pengiriman gagal dicatat: ' + error.message
      });
    }
    return json({ saved: true, whatsappNotified: true });
  } catch (error) {
    return json({ error: error.message }, 502);
  }
}

export async function onRequestOptions({ request, env }) {
  return preflightResponse(request, env);
}
