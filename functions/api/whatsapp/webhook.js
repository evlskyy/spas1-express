const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

function serviceHeaders(env, extra = {}) {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY,
    'content-type': 'application/json',
    ...extra
  };
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

async function signatureFor(secret, body) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  return 'sha256=' + Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function findProfileByPhone(env, phone) {
  const url = new URL('/rest/v1/profiles', env.SUPABASE_URL);
  url.searchParams.set('phone', 'eq.' + phone);
  url.searchParams.set('select', 'id,phone');
  const response = await fetch(url, { headers: serviceHeaders(env) });
  if (!response.ok) throw new Error('Profile lookup failed');
  const rows = await response.json();
  return rows[0] || null;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  if (!env.WHATSAPP_VERIFY_TOKEN || mode !== 'subscribe' || token !== env.WHATSAPP_VERIFY_TOKEN || !challenge) {
    return new Response('Forbidden', { status: 403 });
  }
  return new Response(challenge, { status: 200, headers: { 'content-type': 'text/plain' } });
}

export async function onRequestPost({ request, env }) {
  if (!env.WHATSAPP_APP_SECRET || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: 'Webhook belum dikonfigurasi.' }, 503);
  }
  if (Number(request.headers.get('Content-Length') || 0) > 1024 * 1024) {
    return json({ error: 'Payload terlalu besar.' }, 413);
  }
  const rawBody = await request.text();
  if (rawBody.length > 1024 * 1024) return json({ error: 'Payload terlalu besar.' }, 413);
  const signature = request.headers.get('X-Hub-Signature-256') || '';
  const expected = await signatureFor(env.WHATSAPP_APP_SECRET, rawBody);
  if (!constantTimeEqual(signature, expected)) return json({ error: 'Signature tidak valid.' }, 401);

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: 'Payload tidak valid.' }, 400);
  }

  const messages = [];
  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      for (const message of value.messages || []) {
        const body = message.text && message.text.body ||
          message.button && message.button.text ||
          message.interactive && (message.interactive.button_reply || message.interactive.list_reply || {}).title ||
          '[Pesan WhatsApp non-teks diterima]';
        const phone = '+' + String(message.from || '').replace(/\D/g, '');
        if (!/^\+[1-9]\d{7,14}$/.test(phone) || !message.id) continue;
        messages.push({ phone, body: String(body).slice(0, 2000), id: message.id });
      }
    }
  }

  try {
    for (const message of messages) {
      const profile = await findProfileByPhone(env, message.phone);
      const response = await fetch(new URL('/rest/v1/support_messages?on_conflict=wa_message_id', env.SUPABASE_URL), {
        method: 'POST',
        headers: serviceHeaders(env, { Prefer: 'resolution=ignore-duplicates,return=minimal' }),
        body: JSON.stringify({
          user_id: profile ? profile.id : null,
          customer_phone: message.phone,
          sender: 'customer',
          channel: 'whatsapp',
          body: message.body,
          wa_message_id: message.id,
          delivery_status: 'received'
        })
      });
      if (!response.ok) return json({ error: 'Pesan inbound tidak dapat disimpan.' }, 502);
    }
  } catch {
    return json({ error: 'Webhook gagal menyimpan pesan.' }, 502);
  }
  return json({ received: true });
}
