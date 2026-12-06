/* Headless smoke test: util.js + data.js core logic */
const vm = require('vm'), fs = require('fs');
const ctx = vm.createContext({
  console, TextEncoder, DataView, Uint8Array, Int32Array, Uint32Array, Math, Date, JSON, Intl, Promise,
  URL, SPAS1_CONFIG: { apiBaseUrl: '' },
  navigator: {}, document: { addEventListener() {} },
  localStorage: { _m: {}, getItem(k) { return k in this._m ? this._m[k] : null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
  setTimeout, clearTimeout, setInterval, clearInterval
});
vm.runInContext(fs.readFileSync('js/util.js', 'utf8'), ctx, { filename: 'util.js' });
vm.runInContext(fs.readFileSync('data/regions.js', 'utf8'), ctx, { filename: 'regions.js data' });
vm.runInContext(fs.readFileSync('js/data.js', 'utf8'), ctx, { filename: 'data.js' });
vm.runInContext(fs.readFileSync('js/regions.js', 'utf8'), ctx, { filename: 'regions.js' });
const t = (name, cond) => { if (!cond) { console.error('FAIL:', name); process.exitCode = 1; } else console.log('PASS:', name); };
vm.runInContext(`
  globalThis.__r = {
    sha: sha256('abc'),
    resiOk: validResi(randomResi()),
    resiBad: validResi('SPS1000000000001'),
    auditOk: verifyAudit().ok,
    seedCount: DB.parcels.length,
    parcelOk: verifyParcel(DB.parcels[0]),
    fmt: fmtT(Date.now(), true),
    dk: todayKey()
  };
  const p = DB.parcels.find(x => x.stage < 6);
  if (p) { advanceParcel(p.resi); globalThis.__r.advOk = verifyParcel(p); }
  addAttendance({ date: todayKey(), type: 'masuk', ts: Date.now(), lat: -6.175, lng: 106.827, acc: 12, geo: 'sim', inFence: true, photo: null, score: 97 });
  globalThis.__r.next = nextPunch().key;
  globalThis.__r.attHash = DB.attendance[0].hash.length;
  DB.audit[1].detail.tamper = true;
  globalThis.__r.tamperDetected = !verifyAudit().ok;
  globalThis.__r.regionCounts = REGION_DATA.counts;
  globalThis.__r.postalSample = REGION_INDEX.village.get('51.03.01.1001')[3];
  globalThis.__r.zoneInProvince = regionZone({ regencyCode: '51.03', provinceCode: '51' }, { regencyCode: '51.04', provinceCode: '51' });
  globalThis.__r.zoneAcrossProvinces = regionZone({ regencyCode: '51.03', provinceCode: '51' }, { regencyCode: '32.01', provinceCode: '32' });
`, ctx);
const r = ctx.__r;
t('sha256("abc") vektor uji', r.sha === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
t('resi acak checksum valid', r.resiOk === true);
t('resi salah checksum ditolak', r.resiBad === false);
t('rantai audit utuh', r.auditOk === true);
t('seed 6 resi demo', r.seedCount === 6);
t('rantai audit per paket utuh', r.parcelOk === true);
t('advance status menjaga rantai', r.advOk === true);
t('format jam WIB', /^\d{2}:\d{2}:\d{2}$/.test(r.fmt));
t('date key hari ini', /^\d{4}-\d{2}-\d{2}$/.test(r.dk));
t('absensi masuk → berikutnya pulang', r.next === 'pulang');
t('hash absensi 64 hex', r.attHash === 64);
t('manipulasi audit terdeteksi', r.tamperDetected === true);
t('dataset nasional mencakup hierarki lengkap', r.regionCounts.provinces === 38 && r.regionCounts.regencies === 514 && r.regionCounts.districts === 7285 && r.regionCounts.villages === 83762);
t('kode pos desa/kelurahan tersedia', r.postalSample === '80361');
t('zona dalam provinsi terdeteksi', r.zoneInProvince === 'Dalam provinsi');
t('zona antar provinsi terdeteksi', r.zoneAcrossProvinces === 'Antar provinsi');
t('endpoint API tetap same-origin secara default', vm.runInContext("apiEndpoint('/api/security/turnstile')", ctx) === '/api/security/turnstile');
ctx.SPAS1_CONFIG.apiBaseUrl = 'https://express.spas1.my.id';
t('endpoint API dapat memakai backend Cloudflare lintas-origin', vm.runInContext("apiEndpoint('/api/security/turnstile')", ctx) === 'https://express.spas1.my.id/api/security/turnstile');
console.log('contoh resi:', vm.runInContext('fmtResi(DB.parcels[0].resi)', ctx));
