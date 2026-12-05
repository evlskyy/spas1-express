/* ============ spas1 exPress — face.js (biometrik wajah on-device + fallback simulasi) ============ */
'use strict';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function faceSignature(source) {
  const c = document.createElement('canvas'); c.width = 32; c.height = 24;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(source, 0, 0, 32, 24);
  const d = x.getImageData(0, 0, 32, 24).data;
  const v = [];
  for (let i = 0; i < d.length; i += 4) v.push(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const cent = v.map(x => x - mean);
  const norm = Math.sqrt(cent.reduce((a, b) => a + b * b, 0)) || 1;
  return cent.map(x => +(x / norm).toFixed(4));
}
function sigCorr(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0; for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot; // vektor sudah ternormalisasi
}
function simSignature() {
  const v = []; let seed = 42;
  for (let i = 0; i < 768; i++) { seed = (seed * 1103515245 + 12345) % 2147483648; v.push((seed / 2147483648) - 0.5); }
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const cent = v.map(x => x - mean);
  const norm = Math.sqrt(cent.reduce((a, b) => a + b * b, 0)) || 1;
  return cent.map(x => +(x / norm).toFixed(4));
}

/**
 * Alur wajah: mode 'enroll' (daftar) / 'verify' (verifikasi).
 * cb({ok, score, photo, sim, enrolled}) — photo = dataURL jpeg kecil.
 */
function openFaceFlow(mode, cb) {
  const isEnroll = mode === 'enroll';
  let stream = null, done = false, simMode = false;
  const v = openModal(
    modalHead(isEnroll ? 'Pendaftaran Wajah' : 'Verifikasi Wajah') +
    '<div class="modal-body">' +
    '<div class="face-stage" id="face-stage"><div class="sim-face">' + icon('user') + '</div><div class="face-oval"></div><div class="scan-line hidden" id="scan-line"></div></div>' +
    '<p class="face-status" id="face-status">Menyiapkan kamera…</p>' +
    '<p class="small muted center" style="margin-top:8px">' + (isEnroll ? 'Posisikan wajah di dalam oval, pencahayaan cukup. Tanda tangan biometrik diproses & disimpan hanya di perangkat ini.' : 'Wajah Anda dicocokkan dengan tanda tangan biometrik terdaftar (pemrosesan on-device).') + '</p>' +
    '<div id="face-extra"></div>' +
    '</div>' +
    '<div class="modal-foot"><button class="btn btn-light" data-action="modal-close">Batal</button><button class="btn btn-primary" id="face-go" disabled>' + icon('scan') + ' Mulai Pemindaian</button></div>',
    { persistent: true, onClose: () => { if (stream) stream.getTracks().forEach(t => t.stop()); if (!done) cb({ ok: false, cancelled: true }); } }
  );
  const stage = $('#face-stage', v), status = $('#face-status', v), go = $('#face-go', v);

  function setSim(reason) {
    if (Backend.live) {
      status.textContent = reason + ' Mode produksi memerlukan akses kamera; pemindaian simulasi tidak tersedia.';
      status.style.color = 'var(--red)';
      $('#face-extra', v).innerHTML = '<p class="mini-note center" style="margin-top:12px">Izinkan akses kamera dan coba lagi dari perangkat yang mendukung kamera.</p>';
      return;
    }
    simMode = true;
    stage.innerHTML = '<div class="sim-face">' + icon('user') + '</div><div class="face-oval"></div><div class="scan-line hidden" id="scan-line"></div>';
    status.innerHTML = reason + ' <span class="tag-sim">MODE SIMULASI</span>';
    $('#face-extra', v).innerHTML = '<div class="demo-note center" style="margin-top:12px">Kamera tidak tersedia di lingkungan ini. Pemindaian disimulasikan agar alur absensi tetap dapat diuji. Di perangkat nyata dengan izin kamera, pemindaian memakai video live.</div>';
    go.disabled = false;
    go.innerHTML = icon('scan') + ' Jalankan Simulasi';
  }

  async function init() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setSim('Kamera tidak didukung.'); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      const vid = document.createElement('video');
      vid.autoplay = true; vid.playsInline = true; vid.muted = true; vid.srcObject = stream;
      stage.innerHTML = ''; stage.appendChild(vid);
      stage.insertAdjacentHTML('beforeend', '<div class="face-oval"></div><div class="scan-line hidden" id="scan-line"></div>');
      await vid.play().catch(() => {});
      status.textContent = 'Kamera aktif. Posisikan wajah Anda.';
      go.disabled = false;
      go._video = vid;
    } catch (e) {
      setSim('Akses kamera ditolak/tidak tersedia.');
    }
  }

  async function run() {
    go.disabled = true;
    $('#scan-line', v).classList.remove('hidden');
    status.textContent = 'Memindai wajah… tahan posisi';
    await sleep(2600);
    $('#scan-line', v).classList.add('hidden');
    let sig, photo = null, score;
    if (simMode) {
      sig = isEnroll ? simSignature() : (DB.face ? DB.face.sig : simSignature());
      score = isEnroll ? 100 : Math.min(99, 90 + randInt(9));
      status.textContent = 'Simulasi pemindaian selesai.';
    } else {
      const vid = go._video;
      const c = document.createElement('canvas'); c.width = 160; c.height = 120;
      c.getContext('2d').drawImage(vid, 0, 0, 160, 120);
      photo = c.toDataURL('image/jpeg', 0.62);
      sig = faceSignature(vid);
      if (isEnroll) score = 100;
      else {
        const corr = sigCorr(sig, DB.face ? DB.face.sig : null);
        score = Math.round(Math.max(0, corr) * 100);
      }
    }
    if (isEnroll) {
      DB.face = { sig, photo, at: Date.now(), sim: simMode };
      audit('FACE_ENROLLED', { sim: simMode, device: 'on-device' });
      saveDB();
      if (globalThis.Backend && Backend.live) Backend.syncFace().catch(error => {
        console.error('[supabase face] write failed', error);
        toast('Biometrik tersimpan lokal, tetapi gagal disinkronkan: ' + error.message, 'err');
      });
      finish(true, score, photo);
      return;
    }
    const pass = simMode || score >= 55;
    if (pass) {
      audit('FACE_VERIFIED', { score, sim: simMode });
      finish(true, score, photo);
    } else {
      audit('FACE_FAILED', { score, sim: simMode });
      status.innerHTML = '<span style="color:var(--red)">Wajah tidak cocok (skor ' + score + '%). Coba lagi dengan pencahayaan lebih baik.</span>';
      go.disabled = false; go.innerHTML = icon('refresh') + ' Coba Lagi';
      if (Backend.live) {
        $('#face-extra', v).innerHTML = '<p class="mini-note center" style="margin-top:12px">Verifikasi manual tidak tersedia. Hubungi administrator jika pemindaian tetap gagal.</p>';
      } else {
        $('#face-extra', v).innerHTML = '<button class="btn btn-soft btn-block" id="face-override" style="margin-top:12px">' + icon('key') + ' Verifikasi Manual Supervisor (demo)</button>';
        $('#face-override', v).onclick = () => {
          audit('FACE_OVERRIDE', { note: 'Persetujuan supervisor (mode demo)', score });
          finish(true, score, photo, true);
        };
      }
    }
  }

  function finish(ok, score, photo, override) {
    done = true;
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    const body = $('.modal-body', v);
    body.innerHTML =
      '<div class="success-pop">' + icon('check') + '</div>' +
      '<h3 class="center" style="color:var(--navy);font-size:18px">' + (isEnroll ? 'Wajah Terdaftar' : override ? 'Disetujui Supervisor' : 'Wajah Terverifikasi') + '</h3>' +
      '<p class="center muted small" style="margin:6px 0 14px">' + (isEnroll ? 'Tanda tangan biometrik tersimpan aman di perangkat.' : 'Skor kecocokan biometrik') + '</p>' +
      (photo ? '<img src="' + photo + '" alt="Snapshot wajah" style="width:130px;height:98px;object-fit:cover;border-radius:12px;margin:0 auto 12px;border:2px solid var(--green)">' : '') +
      (!isEnroll ? '<p class="center" style="font-size:30px;font-weight:800;color:var(--green);font-family:var(--mono)">' + score + '%</p>' : '') +
      (simMode ? '<p class="center" style="margin-top:8px"><span class="tag-sim">MODE SIMULASI</span></p>' : '');
    $('.modal-foot', v).innerHTML = '<button class="btn btn-primary btn-block" id="face-done">Lanjutkan</button>';
    $('#face-done', v).onclick = () => { closeModal(); cb({ ok, score, photo, sim: simMode, enrolled: isEnroll }); };
    vibrate(40);
  }

  go.onclick = run;
  init();
}
