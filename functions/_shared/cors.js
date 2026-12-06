export function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const allowedOrigins = [
    new URL(request.url).origin,
    ...(env.APP_ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean)
  ];
  if (!allowedOrigins.includes(origin)) return null;
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'Authorization, Content-Type',
    'access-control-max-age': '86400',
    'cache-control': 'no-store',
    vary: 'Origin'
  };
}

export function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers
    }
  });
}

export function preflightResponse(request, env) {
  const headers = corsHeaders(request, env);
  if (!headers) return jsonResponse({ error: 'Permintaan lintas domain ditolak.' }, 403);
  return new Response(null, { status: 204, headers });
}
