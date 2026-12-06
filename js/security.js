/* ============ Cloudflare Turnstile client ============ */
'use strict';
globalThis.Security = {
  widgetId: null,
  token: '',
  scriptPromise: null,
  async load() {
    if (globalThis.turnstile) return;
    if (this.scriptPromise) return this.scriptPromise;
    this.scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Turnstile gagal dimuat. Periksa koneksi dan domain produksi.'));
      document.head.appendChild(script);
    });
    await this.scriptPromise;
  },
  async mount(container) {
    const siteKey = globalThis.SPAS1_CONFIG && globalThis.SPAS1_CONFIG.turnstileSiteKey;
    if (!siteKey) throw new Error('Site key Turnstile belum diisi di js/config.js.');
    await this.load();
    if (this.widgetId !== null) globalThis.turnstile.remove(this.widgetId);
    this.token = '';
    this.widgetId = globalThis.turnstile.render(container, {
      sitekey: siteKey,
      action: 'auth',
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      callback: token => { this.token = token; },
      'expired-callback': () => { this.token = ''; },
      'error-callback': () => { this.token = ''; }
    });
  },
  consumeToken() {
    if (!this.token) throw new Error('Selesaikan verifikasi Turnstile terlebih dahulu.');
    const token = this.token;
    this.token = '';
    if (globalThis.turnstile && this.widgetId !== null) globalThis.turnstile.reset(this.widgetId);
    return token;
  },
  async verifyOAuth(token) {
    let response;
    try {
      response = await fetch(apiEndpoint('/api/security/turnstile'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, action: 'auth' })
      });
    } catch {
      throw new Error('Endpoint verifikasi keamanan tidak dapat dijangkau. Jalankan aplikasi melalui Cloudflare Pages Functions.');
    }
    if (!response.ok) {
      if (response.status === 404 || response.status === 405) {
        throw new Error('Endpoint Turnstile tidak tersedia di Live Server. Jalankan `npx wrangler pages dev dist --port 5500` untuk menguji OAuth lokal.');
      }
      let message = 'Verifikasi keamanan gagal.';
      try {
        const result = await response.json();
        if (result && result.error) message = result.error;
      } catch (e) {
        // Keep the generic message when the endpoint has no JSON error body.
      }
      throw new Error(message);
    }
  }
};
