/* ============ spas1 exPress — data.js (state, audit chain, resi, absensi) ============ */
'use strict';
const DB_KEY = 'spas1db_v1';
let DB = sget(DB_KEY, null) || {
  v: 1, seeded: false, session: null, trusted: null, profile: null, face: null,
  attendance: [], parcels: [], audit: [],
  settings: {
    office: { lat: -6.1754, lng: 106.8272, label: 'Kantor Pusat — Jakarta' },
    radius: 150, shiftStart: '08:00', shiftEnd: '17:00', otStart: '17:30', otEnd: '21:00'
  }
};
function saveDB() { sset(DB_KEY, DB); }

/* ---- rantai audit (hash chain SHA-256) ---- */
function audit(type, detail, actor) {
  const prev = DB.audit.length ? DB.audit[DB.audit.length - 1].hash : '0'.repeat(64);
  const e = { seq: DB.audit.length + 1, ts: Date.now(), type, actor: actor || (DB.session ? DB.session.email : 'sistem'), detail: detail || {}, prev };
  e.hash = sha256(e.seq + '|' + e.ts + '|' + e.type + '|' + e.actor + '|' + JSON.stringify(e.detail) + '|' + e.prev);
  DB.audit.push(e); saveDB();
  if (globalThis.Backend && Backend.live && DB.session && DB.session.live) {
    Backend.syncAudit(e).catch(error => {
      console.error('[supabase audit] write failed', error);
      toast('Audit gagal disimpan ke server: ' + error.message, 'err');
    });
  }
  return e;
}
function verifyAudit() {
  let prev = '0'.repeat(64);
  for (const e of DB.audit) {
    const h = sha256(e.seq + '|' + e.ts + '|' + e.type + '|' + e.actor + '|' + JSON.stringify(e.detail) + '|' + e.prev);
    if (e.prev !== prev || h !== e.hash) return { ok: false, badSeq: e.seq, total: DB.audit.length };
    prev = e.hash;
  }
  return { ok: true, total: DB.audit.length };
}

/* ---- kota & status paket ---- */
const CITIES = [
  { name: 'Jakarta', lat: -6.200, lng: 106.816 }, { name: 'Bandung', lat: -6.917, lng: 107.619 },
  { name: 'Semarang', lat: -6.966, lng: 110.417 }, { name: 'Yogyakarta', lat: -7.795, lng: 110.369 },
  { name: 'Surabaya', lat: -7.257, lng: 112.752 }, { name: 'Medan', lat: 3.595, lng: 98.672 },
  { name: 'Palembang', lat: -2.976, lng: 104.775 }, { name: 'Denpasar', lat: -8.650, lng: 115.216 },
  { name: 'Makassar', lat: -5.147, lng: 119.432 }, { name: 'Balikpapan', lat: -1.237, lng: 116.852 }
];
const SERVICES = ['Reguler', 'Express', 'Same Day'];
const STATUSES = [
  { key: 'created', label: 'Pesanan Dibuat', note: 'Pengirim telah membuat pesanan pengiriman spas1 exPress' },
  { key: 'picked', label: 'Paket Dijemput', note: 'Kurir spas1 telah menjemput paket dari pengirim' },
  { key: 'hub', label: 'Tiba di Hub Sortir', note: 'Paket sedang diproses di pusat sortir asal' },
  { key: 'transit', label: 'Dalam Perjalanan', note: 'Paket diberangkatkan menuju hub kota tujuan' },
  { key: 'dest', label: 'Tiba di Kota Tujuan', note: 'Paket telah tiba di hub tujuan' },
  { key: 'delivering', label: 'Kurir Mengantar', note: 'Paket sedang diantar kurir ke alamat penerima' },
  { key: 'delivered', label: 'Paket Diterima', note: 'Paket telah diterima oleh penerima. Terima kasih!' }
];
const statusChip = stage => stage >= 6 ? 'chip-green' : stage >= 4 ? 'chip-blue' : stage >= 1 ? 'chip-orange' : 'chip-navy';
function eventLoc(p, stage) {
  if (stage <= 2) return 'Hub ' + p.origin;
  if (stage === 3) return 'Dalam transit menuju ' + p.dest;
  return 'Hub ' + p.dest;
}
function addParcelEvent(p, stage, ts) {
  const prev = p.events.length ? p.events[p.events.length - 1].hash : sha256('genesis|' + p.resi);
  const st = STATUSES[stage];
  const ev = { ts, stage, status: st.label, loc: eventLoc(p, stage), note: st.note, prev };
  ev.hash = sha256(prev + '|' + p.resi + '|' + ts + '|' + st.label + '|' + ev.loc);
  p.events.push(ev); p.stage = stage;
  return ev;
}
function createParcel(o) {
  let resi;
  if (o && o.resi) {
    if (DB.parcels.some(p => p.resi === o.resi)) throw new Error('Nomor resi sudah digunakan.');
    resi = o.resi;
  } else {
    do { resi = randomResi(); } while (DB.parcels.some(p => p.resi === resi));
  }
  const p = {
    resi, createdAt: o.ts || Date.now(), origin: o.origin, dest: o.dest,
    service: o.service || 'Reguler', recipient: o.recipient || pick(['Andi Wijaya', 'Siti Aminah', 'Budi Hartono', 'Dewi Lestari', 'Rizky Pratama', 'Maya Kusuma']),
    weight: o.weight || (randInt(45) + 5) / 10, stage: 0, events: [], creator: o.creator || 'sistem'
  };
  addParcelEvent(p, 0, p.createdAt);
  DB.parcels.unshift(p);
  audit('RESI_GENERATED', { resi, origin: p.origin, dest: p.dest, service: p.service, checksum: 'valid' }, o.creator);
  saveDB();
  return p;
}
function genParcels(n, o) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(createParcel(o));
  return out;
}
function findParcel(resi) { resi = cleanResi(resi); return DB.parcels.find(p => p.resi === resi) || null; }
function advanceParcel(resi) {
  if (globalThis.Backend && Backend.live) throw new Error('Status live harus diperbarui melalui server.');
  const p = findParcel(resi);
  if (!p || p.stage >= 6) return null;
  addParcelEvent(p, p.stage + 1, Date.now());
  audit('PARCEL_STATUS', { resi: p.resi, status: STATUSES[p.stage].label });
  saveDB();
  return p;
}
function verifyParcel(p) {
  let prev = sha256('genesis|' + p.resi);
  for (const ev of p.events) {
    const h = sha256(prev + '|' + p.resi + '|' + ev.ts + '|' + ev.status + '|' + ev.loc);
    if (ev.prev !== prev || h !== ev.hash) return false;
    prev = ev.hash;
  }
  return true;
}

/* ---- absensi ---- */
const PUNCH_TYPES = [
  { key: 'masuk', label: 'Jam Masuk', icon: 'log-in', hint: 'Mulai shift kerja' },
  { key: 'pulang', label: 'Jam Pulang', icon: 'log-out', hint: 'Akhiri shift kerja' },
  { key: 'lembur_masuk', label: 'Masuk Lembur', icon: 'moon', hint: 'Mulai jam lembur' },
  { key: 'lembur_pulang', label: 'Pulang Lembur', icon: 'sunrise', hint: 'Akhiri jam lembur' }
];
const punchLabel = k => (PUNCH_TYPES.find(t => t.key === k) || {}).label || k;
const todayKey = () => dateKey(Date.now());
const recordsFor = dk => DB.attendance.filter(a => a.date === dk);
function nextPunch(dk) {
  const done = recordsFor(dk || todayKey()).map(r => r.type);
  return PUNCH_TYPES.find(t => !done.includes(t.key)) || null;
}
function addAttendance(rec) {
  const prev = DB.attendance.length ? DB.attendance[DB.attendance.length - 1].hash : '0'.repeat(64);
  rec.id = uid(); rec.prev = prev;
  rec.hash = sha256(prev + '|' + rec.date + '|' + rec.type + '|' + rec.ts + '|' + rec.lat.toFixed(6) + '|' + rec.lng.toFixed(6) + '|' + rec.score);
  DB.attendance.push(rec);
  audit('ATTENDANCE', { type: rec.type, date: rec.date, time: fmtT(rec.ts, true), lat: +rec.lat.toFixed(6), lng: +rec.lng.toFixed(6), geo: rec.geo, score: rec.score, hash: shortHash(rec.hash) });
  saveDB();
  if (globalThis.Backend && Backend.live) {
    Backend.syncAttendance(rec).catch(error => {
      console.error('[supabase attendance] write failed', error);
      toast('Absensi tersimpan lokal, tetapi gagal disinkronkan: ' + error.message, 'err');
    });
  }
  return rec;
}
function workSummary(dk) {
  const r = {}; recordsFor(dk).forEach(x => r[x.type] = x);
  const s = DB.settings;
  let regular = 0, ot = 0, late = 0;
  if (r.masuk && r.pulang) regular = Math.max(0, r.pulang.ts - r.masuk.ts);
  if (r.lembur_masuk && r.lembur_pulang) ot = Math.max(0, r.lembur_pulang.ts - r.lembur_masuk.ts);
  if (r.masuk) late = Math.max(0, Math.round((r.masuk.ts - wibEpochToday(s.shiftStart)) / 60000));
  return { r, regular, ot, late };
}

/* ---- seed demo ---- */
function seedDemo() {
  const now = Date.now(), H = 3600000, D = 24 * H;
  const routes = [
    ['Jakarta', 'Surabaya', 'Express', 6], ['Bandung', 'Jakarta', 'Reguler', 6],
    ['Jakarta', 'Medan', 'Reguler', 4], ['Surabaya', 'Denpasar', 'Same Day', 5],
    ['Semarang', 'Yogyakarta', 'Reguler', 2], ['Jakarta', 'Makassar', 'Express', 1]
  ];
  routes.forEach((rt, i) => {
    const created = now - (i + 1) * D - randInt(6) * H;
    const p = createParcel({ origin: rt[0], dest: rt[1], service: rt[2], ts: created, creator: 'sistem' });
    for (let s = 1; s <= rt[3]; s++) addParcelEvent(p, s, created + s * 7 * H);
  });
  audit('SYSTEM_SEED', { note: 'Data demo dibuat: 6 resi acak teraudit', parcels: 6 }, 'sistem');
  DB.seeded = true; saveDB();
}
const liveBackendConfigured = !!(globalThis.SPAS1_CONFIG && globalThis.SPAS1_CONFIG.supabase &&
  globalThis.SPAS1_CONFIG.supabase.url && globalThis.SPAS1_CONFIG.supabase.anonKey);
if (liveBackendConfigured && DB.seeded) {
  const seedResis = new Set(DB.parcels.filter(parcel => !parcel.server && parcel.creator === 'sistem').map(parcel => parcel.resi));
  DB.parcels = DB.parcels.filter(parcel => !seedResis.has(parcel.resi));
  DB.audit = DB.audit.filter(event =>
    !(event.type === 'SYSTEM_SEED' && event.detail && event.detail.note === 'Data demo dibuat: 6 resi acak teraudit') &&
    !(event.type === 'RESI_GENERATED' && event.actor === 'sistem' && seedResis.has(event.detail && event.detail.resi))
  );
  DB.seeded = false;
  saveDB();
}
if (liveBackendConfigured && DB.face && DB.face.sim) {
  DB.face = null;
  saveDB();
}
if (!DB.seeded && !liveBackendConfigured) seedDemo();
