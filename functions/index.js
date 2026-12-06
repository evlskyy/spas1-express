export async function onRequest(context) {
  const maintenanceRequest = new Request(new URL('/maintenance', context.request.url), context.request);
  return context.next(maintenanceRequest);
}
