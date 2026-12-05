/* ============ Indonesia administrative regions & postal codes ============ */
'use strict';
const REGION_DATA = globalThis.SPAS1_REGION_DATA;
const REGION_INDEX = { province: new Map(), regency: new Map(), district: new Map(), village: new Map() };

function indexRegionRows(groups, index) {
  Object.keys(groups || {}).forEach(parent => {
    groups[parent].forEach(row => index.set(row[0], row));
  });
}
REGION_DATA.provinces.forEach(row => REGION_INDEX.province.set(row[0], row));
indexRegionRows(REGION_DATA.regencies, REGION_INDEX.regency);
indexRegionRows(REGION_DATA.districts, REGION_INDEX.district);
indexRegionRows(REGION_DATA.villages, REGION_INDEX.village);

function regionOptions(select, rows, placeholder) {
  select.innerHTML = '<option value="">' + esc(placeholder) + '</option>' +
    rows.map(row => '<option value="' + esc(row[0]) + '">' + esc(row[1]) + '</option>').join('');
  select.disabled = rows.length === 0;
}

function locationFields(prefix) {
  const field = (label, level, disabled, placeholder) =>
    '<div class="field"><label for="' + prefix + '-' + level + '">' + label + '</label>' +
    '<select class="input region-select" id="' + prefix + '-' + level + '"' + (disabled ? ' disabled' : '') + '><option value="">' + placeholder + '</option></select></div>';
  return '<div class="location-fields">' +
    field('Provinsi', 'province', false, 'Pilih provinsi') +
    field('Kabupaten / Kota', 'regency', true, 'Pilih kabupaten/kota') +
    field('Kecamatan', 'district', true, 'Pilih kecamatan') +
    field('Desa / Kelurahan', 'village', true, 'Pilih desa/kelurahan') +
    '<div class="field"><label for="' + prefix + '-postal">Kode pos</label><input class="input" id="' + prefix + '-postal" readonly placeholder="Terisi setelah desa dipilih"></div>' +
    '</div>';
}

function bindLocationFields(root, prefix) {
  const province = $('#' + prefix + '-province', root);
  const regency = $('#' + prefix + '-regency', root);
  const district = $('#' + prefix + '-district', root);
  const village = $('#' + prefix + '-village', root);
  const postal = $('#' + prefix + '-postal', root);

  regionOptions(province, REGION_DATA.provinces, 'Pilih provinsi');
  province.onchange = () => {
    regionOptions(regency, REGION_DATA.regencies[province.value] || [], 'Pilih kabupaten/kota');
    regionOptions(district, [], 'Pilih kecamatan');
    regionOptions(village, [], 'Pilih desa/kelurahan');
    postal.value = '';
  };
  regency.onchange = () => {
    regionOptions(district, REGION_DATA.districts[regency.value] || [], 'Pilih kecamatan');
    regionOptions(village, [], 'Pilih desa/kelurahan');
    postal.value = '';
  };
  district.onchange = () => {
    regionOptions(village, REGION_DATA.villages[district.value] || [], 'Pilih desa/kelurahan');
    postal.value = '';
  };
  village.onchange = () => {
    const row = REGION_INDEX.village.get(village.value);
    postal.value = row && row[3] ? row[3] : 'Belum tersedia';
  };
}

function selectedLocation(root, prefix) {
  const code = level => $('#' + prefix + '-' + level, root).value;
  const province = REGION_INDEX.province.get(code('province'));
  const regency = REGION_INDEX.regency.get(code('regency'));
  const district = REGION_INDEX.district.get(code('district'));
  const village = REGION_INDEX.village.get(code('village'));
  if (!province || !regency || !district || !village) return null;
  const postalCode = village[3] || '';
  const address = [village[1], district[1], regency[1], province[1], postalCode].filter(Boolean).join(', ');
  return {
    provinceCode: province[0], province: province[1],
    regencyCode: regency[0], regency: regency[1],
    districtCode: district[0], district: district[1],
    villageCode: village[0], village: village[1],
    postalCode, address
  };
}

function bindLocationPair(root, prefixes) {
  prefixes.forEach(prefix => bindLocationFields(root, prefix));
}

function regionZone(origin, destination) {
  if (origin.regencyCode === destination.regencyCode) return 'Dalam kabupaten/kota';
  if (origin.provinceCode === destination.provinceCode) return 'Dalam provinsi';
  return 'Antar provinsi';
}
