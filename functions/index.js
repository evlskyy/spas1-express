export async function onRequest({ request, env, next }) {
  const setting = (env.APP_MAINTENANCE_MODE || 'false').trim().toLowerCase();
  if (setting !== 'true' && setting !== 'false') {
    return new Response('APP_MAINTENANCE_MODE harus bernilai true atau false.', {
      status: 500,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
  if (setting === 'false' || !['GET', 'HEAD'].includes(request.method)) return next();

  const maintenanceRequest = new Request(new URL('/maintenance', request.url), request);
  return next(maintenanceRequest);
}
