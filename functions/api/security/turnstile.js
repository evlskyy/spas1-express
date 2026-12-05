const json = (body, status) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin');
  if (!origin || new URL(origin).host !== new URL(request.url).host) {
    return json({ error: 'Permintaan lintas domain ditolak.' }, 403);
  }
  const allowlist = (env.TURNSTILE_ALLOWED_HOSTNAMES || '')
    .split(',')
    .map(host => host.trim().toLowerCase())
    .filter(Boolean);
  if (!env.TURNSTILE_SECRET_KEY || allowlist.length === 0) {
    return json({ error: 'Verifikasi Turnstile belum dikonfigurasi di Cloudflare.' }, 503);
  }
  if (Number(request.headers.get('Content-Length') || 0) > 8192) {
    return json({ error: 'Permintaan terlalu besar.' }, 413);
  }

  let input;
  try {
    input = await request.json();
  } catch {
    return json({ error: 'Format permintaan tidak valid.' }, 400);
  }
  if (!input || input.action !== 'auth' || typeof input.token !== 'string' || input.token.length > 4096) {
    return json({ error: 'Token verifikasi tidak valid.' }, 400);
  }

  const isLocalTest = env.TURNSTILE_SECRET_KEY === '1x0000000000000000000000000000000AA' &&
    ['localhost', '127.0.0.1'].includes(new URL(request.url).hostname) &&
    input.token === 'XXXX.DUMMY.TOKEN.XXXX';
  if (isLocalTest) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

  const form = new URLSearchParams({
    secret: env.TURNSTILE_SECRET_KEY,
    response: input.token
  });
  const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: form
  });
  if (!verification.ok) {
    return json({ error: 'Layanan verifikasi keamanan sedang tidak tersedia.' }, 502);
  }
  const result = await verification.json();
  const hostnameAllowed = allowlist.includes(String(result.hostname || '').toLowerCase());
  if (!result.success || result.action !== 'auth' || !hostnameAllowed) {
    return json({ error: 'Verifikasi gagal atau domain tidak diizinkan.' }, 403);
  }
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}
