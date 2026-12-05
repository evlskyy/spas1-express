#!/usr/bin/env node
/* Pembuat client-secret JWT ES256 untuk Sign in with Apple (tanpa dependensi npm).
 * Pakai bila dashboard Supabase/kebijakan Anda meminta JWT jadi, bukan isi .p8.
 *
 *   node tools/apple-secret.mjs TEAM_ID KEY_ID ./AuthKey_XXXX.p8 com.spas1.express.web [out.txt]
 *
 * Berlaku 180 hari (Apple mengizinkan maksimum 6 bulan). Simpan hasilnya sebagai
 * "Secret Key"/client secret di provider Apple Supabase. JANGAN commit file .p8/JWT.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import crypto from 'node:crypto';

const [teamId, keyId, p8Path, servicesId, outPath] = process.argv.slice(2);
if (!teamId || !keyId || !p8Path || !servicesId) {
  console.error('Pakai: node tools/apple-secret.mjs TEAM_ID KEY_ID ./AuthKey_XXXX.p8 com.spas1.express.web [out.txt]');
  process.exit(1);
}
const pem = readFileSync(p8Path, 'utf8');
const b64u = x => Buffer.from(x).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const header = b64u(JSON.stringify({ alg: 'ES256', kid: keyId }));
const payload = b64u(JSON.stringify({
  iss: teamId, iat: now, exp: now + 86400 * 180,
  aud: 'https://appleid.apple.com', sub: servicesId
}));
const signingInput = header + '.' + payload;
const der = crypto.sign('sha256', Buffer.from(signingInput), pem);

/* DER ECDSA -> raw r||s (64 byte) sesuai JWS ES256 */
function derToRaw(d) {
  if (d[0] !== 0x30 || d[2] !== 0x02) throw new Error('DER tidak dikenali');
  const rLen = d[3];
  let r = d.slice(4, 4 + rLen);
  const sOff = 4 + rLen;
  if (d[sOff] !== 0x02) throw new Error('DER tidak dikenali (s)');
  const sLen = d[sOff + 1];
  let s = d.slice(sOff + 2, sOff + 2 + sLen);
  const pad = b => b.length >= 32 ? b.slice(-32) : Buffer.concat([Buffer.alloc(32 - b.length), b]);
  return Buffer.concat([pad(r), pad(s)]);
}
const jwt = signingInput + '.' + derToRaw(der).toString('base64url');
if (outPath) { writeFileSync(outPath, jwt + '\n'); console.log('JWT ditulis ke', outPath, '(berlaku 180 hari)'); }
else console.log(jwt);
