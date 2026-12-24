/* JAH-Bhuj PWA — reads the same Firestore data as the Android app (read-only). */
(() => {
'use strict';
const KEY = window.JAH_KEY;
const FS = 'https://firestore.googleapis.com/v1/projects/majid-program/databases/(default)/documents/';
const QURAN_ID = '1VsbgD7rtOnmrAPa4K6pSdAO0x-0tkZWA';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem('jah_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('jah_' + k, JSON.stringify(v)); } catch {} }
};

/* ---------- i18n ---------- */
let lang = LS.get('lang', 'gu');
const T = {
  namaz: ['Namaz', 'નમાઝ'], durus: ['Durus', 'દર્સ'], videos: ['Videos', 'વિડીયો'], books: ['Kitabein', 'કિતાબો'],
  selMasjid: ['Masjid', 'મસ્જિદ'], nextPrayer: ['Agli namaz', 'આગલી નમાઝ'], waqt: ['ka waqt hone mein', 'નો વખત થવામાં'],
  hrs: ['GHANTE', 'કલાક'], min: ['MIN', 'મિનિટ'], sec: ['SEC', 'સેકન્ડ'], azan: ['Azan', 'અઝાન'], jamat: ['Jamaat', 'જમાત'],
  today: ['Aaj ke time', 'આજના સમય'], allMasjid: ['Sabhi masjid ke time', 'બધી મસ્જિદોના સમય'], allMasjidSub: ['Ek nazar mein jamaat time', 'એક નજરમાં જમાત સમય'],
  men: ['Mardon ke liye', 'પુરુષો માટે'], women: ['Auraton ke liye', 'સ્ત્રીઓ માટે'], noProg: ['Is din koi program nahi', 'આ દિવસે કોઈ પ્રોગ્રામ નથી'],
  ulama: ['Ulama', 'ઉલમા'], series: ['Series', 'સિરીઝ'], latest: ['Naye bayan', 'નવા બયાન'], all: ['Sab', 'બધું'],
  search: ['Kitab dhoondhein…', 'કિતાબ શોધો…'], quran: ['Quran-e-Kareem', 'કુરઆને કરીમ'], quranSub: ['Gujarati tarjuma · Poora Quran', 'ગુજરાતી તરજુમા · પૂરું કુરઆન'],
  read: ['Padhein ›', 'પઢો ›'], elaan: ['Elaan', 'એલાન'], hadith: ['Hadith', 'હદીસ'], settings: ['Bhasha', 'ભાષા'],
  install: ['iPhone par app ki tarah lagayein', 'iPhone પર એપની જેમ લગાવો'],
  installSub: ['Neeche Share ⬆️ dabayein, fir "Add to Home Screen"', 'નીચે Share ⬆️ દબાવો, પછી "Add to Home Screen"'],
  share: ['WhatsApp / Share', 'WhatsApp / શેર'], save: ['Photo save', 'ફોટો સેવ'], close: ['Band', 'બંધ'], open: ['Kholein', 'ખોલો'],
  offline: ['Offline — purana data dikh raha hai', 'ઓફલાઇન — જૂનો ડેટા'], loading: ['Load ho raha hai…', 'લોડ થઈ રહ્યું છે…'],
  noElaan: ['Abhi koi elaan nahi', 'હમણાં કોઈ એલાન નથી'], android: ['Android app', 'Android એપ'], darsBy: ['Dars dene wale', 'દર્સ આપશે'],
  weekly: ['Hafta-war dars', 'હફતાવાર દર્સ'], daily: ['Rozana dars', 'રોજાના દર્સ']
};
const t = k => (T[k] || [k, k])[lang === 'gu' ? 1 : 0];
const pick = (gu, en) => lang === 'gu' ? (gu || en || '') : (en || gu || '');

/* ---------- Firestore REST ---------- */
function val(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('mapValue' in v) { const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = val(x); return o; }
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  return null;
}
const docObj = d => { const o = {}; for (const [k, x] of Object.entries(d.fields || {})) o[k] = val(x); o._id = d.name.split('/').pop(); return o; };

const data = {};
async function fetchCol(col) {
  let out = [], token = '';
  for (let i = 0; i < 6; i++) {
    const r = await fetch(`${FS}${col}?pageSize=300&key=${KEY}${token ? '&pageToken=' + token : ''}`);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    out = out.concat((j.documents || []).map(docObj));
    if (!j.nextPageToken) break;
    token = j.nextPageToken;
  }
  return out;
}
async function load(col, force) {
  const cached = LS.get('c_' + col, null);
  if (cached && !data[col]) data[col] = cached.d;
  const fresh = cached && Date.now() - cached.t < 5 * 60e3;
  if (fresh && !force) return data[col];
  try {
    const d = await fetchCol(col);
    data[col] = d; LS.set('c_' + col, { t: Date.now(), d });
  } catch (e) {
    if (!data[col]) data[col] = [];
    if (!navigator.onLine) toast(t('offline'));
  }
  return data[col];
}

/* ---------- prayer times ---------- */
let CAL = null;
fetch('calendar-2027.json').then(r => r.json()).then(j => { CAL = j; rerenderSoft(); }).catch(() => {});
const P5 = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const PNAME = { Fajr: ['Fajr', 'ફજર'], Dhuhr: ['Zuhr', 'ઝોહર'], Asr: ['Asr', 'અસર'], Maghrib: ['Maghrib', 'મગરિબ'], Isha: ['Isha', 'ઈશા'], Jumuah: ['Jumma', 'જુમુઆ'] };
const pn = k => (PNAME[k] || [k, k])[lang === 'gu' ? 1 : 0];
const toMin = s => {
  if (!s) return -1;
  const m = String(s).trim().toUpperCase().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/);
  if (!m) return -1;
  let h = +m[1]; const mi = +m[2];
  if (m[3]) { if (m[3] === 'PM' && h !== 12) h += 12; if (m[3] === 'AM' && h === 12) h = 0; }
  return h * 60 + mi;
};
const fmt12 = mins => { if (mins < 0) return '--:--'; const h = Math.floor(mins / 60) % 24, m = mins % 60; const ap = h >= 12 ? 'PM' : 'AM'; const hh = h % 12 || 12; return `${hh}:${String(m).padStart(2, '0')} ${ap}`; };
const ymd = d => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function timesFor(mo, date = new Date()) {
  const azan = { ...(mo.azanTimings || {}) }, jamat = { ...(mo.jamatTimings || {}) };
  if (mo.useCalendarTimes !== false && CAL && CAL.year === date.getFullYear() && CAL.days[ymd(date)]) {
    const v = CAL.days[ymd(date)].split(',');
    const f = (CAL.fields || 'Fajr,Sunrise,Zawal,Asr,Maghrib,Isha').split(',');
    const g = n => { const s = v[f.indexOf(n)]; if (!s) return ''; const [h, m] = s.split(':').map(Number); return fmt12(h * 60 + m); };
    azan.Fajr = g('Fajr'); azan.Sunrise = g('Sunrise'); azan.Dhuhr = g('Zawal'); azan.Asr = g('Asr'); azan.Maghrib = g('Maghrib'); azan.Isha = g('Isha');
  }
  for (const k of P5) if (!jamat[k]) jamat[k] = azan[k] || '';
  return { azan, jamat };
}
/* Jumma: the timings map (edited by admin/incharge) wins, older jumuah* fields are the fallback */
function jumaOf(m) {
  const clean = s => { let t = toMin(s); if (t < 0) return ''; if (t < 300) t += 720; return t >= 660 && t < 1020 ? fmt12(t).padStart(8, '0') : ''; };
  const first = (...a) => a.map(clean).find(Boolean) || '';
  const azan = first((m.azanTimings || {}).Jumuah, m.jumuahAzan1), jamat = first((m.jamatTimings || {}).Jumuah, m.jumuahJamat);
  const kh = clean(m.jumuahKhutbah), k = toMin(kh);
  const ok = kh && (!azan || k >= toMin(azan)) && (!jamat || k < toMin(jamat));
  return { azan, khutba: ok ? kh : '', jamat };
}
/* Friday: the Zuhr slot carries the Jumma times */
function dayTimes(mo, date = new Date()) {
  const t = timesFor(mo, date);
  if (date.getDay() === 5) { const j = jumaOf(mo); if (j.azan) t.azan.Dhuhr = j.azan; if (j.jamat) t.jamat.Dhuhr = j.jamat; }
  return t;
}
const slotName = nx => nx.k === 'Dhuhr' && !nx.tomorrow && new Date().getDay() === 5 ? 'Jumuah' : nx.k;
function nextPrayer(mo, now = new Date()) {
  const { azan, jamat } = dayTimes(mo, now);
  const nowM = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  for (const k of P5) { const m = toMin(azan[k]); if (m >= 0 && m > nowM) return { k, at: m, tomorrow: false, azan, jamat }; }
  const tm = new Date(now); tm.setDate(tm.getDate() + 1);
  const t2 = dayTimes(mo, tm);
  return { k: 'Fajr', at: toMin(t2.azan.Fajr) + 1440, tomorrow: true, azan: t2.azan, jamat: t2.jamat };
}
const isFriday = () => new Date().getDay() === 5;

/* ---------- mosque helpers ---------- */
const mName = m => pick(m.mosqueNameGU || m.nameGU, m.mosqueNameEN || m.nameEN || m.mosqueName) || 'Masjid';
const mCover = m => m.coverImageUrl || m.coverImage || 'icons/hero.jpg';
function mosques() {
  return (data.mosques || []).filter(m => m.isVisible !== false).sort((a, b) => mName(a).localeCompare(mName(b)));
}
function activeMosque() {
  const list = mosques(); const id = LS.get('mosque', null);
  return list.find(m => (m.id || m._id) === id) || list.find(m => (m.id || m._id) === 'mosque_abu_bakr') || list[0] || null;
}
const mid = m => m.id || m._id;

/* ---------- hijri ---------- */
function hijri(d = new Date()) {
  d = new Date(d.getTime() - 2 * 864e5); // same local moon-sighting adjustment as the Android app (-2)
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(d);
    const g = k => (parts.find(p => p.type === k) || {}).value || '';
    return `${g('day')} ${g('month')} ${g('year').replace(/\D/g, '')}`;
  } catch { return ''; }
}
const gDate = (d = new Date()) => d.toLocaleDateString(lang === 'gu' ? 'gu-IN' : 'en-IN', { day: 'numeric', month: 'short' });

/* ---------- icons ---------- */
const I = {
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  mosque: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5 21v-8a7 7 0 0114 0v8M12 3v3M9 21v-4a3 3 0 016 0v4"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z"/><path d="M12 6v13.5"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path class="fill" d="M8 5v14l11-7z"/></svg>',
  hadith: '<svg viewBox="0 0 24 24"><path d="M6 4h9l4 4v12H6z"/><path d="M14 4v5h5M9 13h6M9 17h4"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>',
  video: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path class="fill" d="M10 9l5 3-5 3z"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/></svg>',
  android: '<svg viewBox="0 0 24 24"><rect x="5" y="9" width="14" height="10" rx="2"/><path d="M8 9a4 4 0 018 0M9 6L7.5 4M15 6l1.5-2"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  rise: '<svg viewBox="0 0 24 24"><path d="M3 18h18M6 18a6 6 0 0112 0M12 4v4M5 9l1.5 1.5M19 9l-1.5 1.5"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path class="fill" d="M20 14.5A8 8 0 119.5 4a6.5 6.5 0 0010.5 10.5z"/></svg>'
};
const PICO = {
  Fajr: [I.rise, '#DCFCE7', '#15803D'], Dhuhr: [I.sun, '#ECFDF5', '#059669'], Asr: [I.sun, '#FEF3C7', '#D97706'],
  Maghrib: [I.rise, '#FEE2E2', '#DC2626'], Isha: [I.moon, '#EDE9FE', '#7C3AED'], Jumuah: [I.mosque, '#ECFDF5', '#047857']
};

/* ---------- UI helpers ---------- */
let toastTimer;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2200); }
function openSheet(html, full = false) {
  const s = $('#sheet'); $('#sheetCard').innerHTML = html; s.classList.toggle('full', full);
  requestAnimationFrame(() => s.classList.add('open'));
  history.pushState({ sheet: 1 }, '');
}
function closeSheet(fromPop) {
  const s = $('#sheet'); if (!s.classList.contains('open')) return;
  s.classList.remove('open'); setTimeout(() => { if (!s.classList.contains('open')) $('#sheetCard').innerHTML = ''; }, 330);
  if (!fromPop && history.state && history.state.sheet) history.back();
}
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
window.addEventListener('popstate', () => { closeSheet(true); document.body.classList.remove('drawer-open'); });

const isStandalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installBanner() {
  if (isStandalone() || LS.get('hideInstall', false) || !isIOS()) return '';
  return `<div class="install"><svg viewBox="0 0 24 24"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/></svg>
  <div><b>${t('install')}</b><span>${t('installSub')}</span></div><button class="x" data-act="hideInstall">×</button></div>`;
}

/* ---------- routing ---------- */
let tab = LS.get('tab', 'namaz');
let sub = null; // sub page inside a tab: elaan, hadith, all
const view = $('#view');

function setTab(tb, subPage = null) {
  tab = tb; sub = subPage; LS.set('tab', tb);
  document.querySelectorAll('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === tb && !subPage));
  render(true); window.scrollTo({ top: 0 });
}
function render(anim) {
  renderTop(); renderDrawer();
  const fn = sub ? SUB[sub] : TABS[tab];
  view.innerHTML = fn();
  if (anim) { view.classList.remove('view-in'); void view.offsetWidth; view.classList.add('view-in'); }
  afterRender();
}
let softTimer;
function rerenderSoft() { clearTimeout(softTimer); softTimer = setTimeout(() => { if (sub === 'admin' && document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; render(false); }, 30); }

function renderTop() {
  const m = activeMosque();
  const titles = { durus: t('durus'), videos: t('videos'), books: t('books') };
  const subTitles = { elaan: t('elaan'), hadith: t('hadith'), all: t('allMasjid'), admin: lang === 'gu' ? 'મસ્જિદ ઇન્ચાર્જ' : 'Masjid Incharge' };
  let mid;
  if (sub) mid = `<div class="tb-title">${esc(subTitles[sub])}</div>`;
  else if (tab === 'namaz') mid = `<div class="tb-cap">${t('selMasjid')}</div><button class="tb-title" data-act="pickMosque">${esc(m ? mName(m) : '…')} ${I.down}</button>`;
  else mid = `<div class="tb-title">${esc(titles[tab])}</div>`;
  $('#tbMid').innerHTML = mid;
  $('#menuBtn').innerHTML = sub ? I.back : '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  document.querySelectorAll('#langSwitch button').forEach(b => b.classList.toggle('on', b.dataset.l === lang));
  document.querySelectorAll('#tabbar [data-t]').forEach(s => s.textContent = t(s.dataset.t));
}

/* ---------- NAMAZ ---------- */
function namazView() {
  const m = activeMosque();
  if (!m) return `${installBanner()}<div class="skeleton" style="height:236px"></div><div class="skeleton" style="height:330px;margin-top:14px"></div>`;
  const nx = nextPrayer(m);
  const { azan, jamat } = dayTimes(m); const juma = jumaOf(m);
  const fri = isFriday();
  const rows = P5.map(k => {
    const key = (k === 'Dhuhr' && fri) ? 'Jumuah' : k;
    const az = key === 'Jumuah' ? azan.Dhuhr : azan[k];
    const jm = key === 'Jumuah' ? jamat.Dhuhr : jamat[k];
    const [ic, bg, fg] = PICO[key];
    const isNext = !nx.tomorrow && nx.k === k || (nx.tomorrow && k === 'Fajr');
    return `<div class="prow ${isNext ? 'next' : ''}">
      <div class="pico" style="background:${bg};color:${fg}">${ic}</div>
      <div class="pn"><b>${pn(key)}</b>${isNext ? `<span class="nx" data-live="pill"></span>` : `<span>${key === 'Jumuah' && juma.khutba ? (lang === 'gu' ? 'ખુત્બા ' : 'Khutba ') + esc(juma.khutba) : ''}</span>`}</div>
      <div class="pt"><b>${esc(az || '--')}</b><span>${t('azan')}</span></div>
      <div class="pt j"><b>${esc(jm || '--')}</b><span>${t('jamat')}</span></div></div>`;
  }).join('');
  const ex = [['Sunrise', lang === 'gu' ? 'તુલૂઅ' : 'Sunrise', azan.Sunrise], ['Ishraq', lang === 'gu' ? 'ઇશ્રાક' : 'Ishraq', m.ishraqTime], ['Chasht', lang === 'gu' ? 'ચાશ્ત' : 'Chasht', m.chashtTime], ['Zawal', lang === 'gu' ? 'ઝવાલ' : 'Zawal', m.zawalStart]]
    .filter(x => x[2]).map(x => `<div><b>${esc(x[2])}</b><span>${x[1]}</span></div>`).join('');
  return `${installBanner()}
  <section class="hero">
    <img class="bg" src="${esc(mCover(m))}" onerror="this.src='icons/hero.jpg'" alt="">
    <div class="shade"></div>
    <div class="in">
      <div class="cap">${t('nextPrayer')}</div>
      <div class="pname">${pn(slotName(nx))}</div>
      <div class="cd" data-live="cd">--:--:--</div>
      <div class="cdl">${t('hrs')} · ${t('min')} · ${t('sec')}</div>
      <div class="meta">
        <div><span>${esc(gDate())}</span><b>${esc(hijri())}</b></div>
        <div><span>${pn(slotName(nx))} ${t('azan')}</span><b>${esc(nx.azan[nx.k] || '--')}</b></div>
        <div><span>${pn(slotName(nx))} ${t('jamat')}</span><b>${esc(nx.jamat[nx.k] || '--')}</b></div>
      </div>
    </div>
  </section>
  ${fri ? `<div class="juma"><div class="jt">${I.mosque}<b>${pn('Jumuah')}</b></div><div class="jr">${[[t('azan'), juma.azan], ...(juma.khutba ? [[lang === 'gu' ? 'ખુત્બા' : 'Khutba', juma.khutba]] : []), [t('jamat'), juma.jamat]].map(([a, b]) => `<div><span>${a}</span><b>${esc(b || '--')}</b></div>`).join('')}</div></div>` : ''}
  <div class="card plist">${rows}</div>
  ${ex ? `<div class="extras">${ex}</div>` : ''}
  <button class="card linkrow pressable" data-act="sub" data-sub="all" style="width:100%;text-align:left">
    <div class="ic">${I.mosque}</div><div><b>${t('allMasjid')}</b><span>${t('allMasjidSub')}</span></div><div class="arr">${I.right}</div></button>
  <button class="card linkrow pressable" data-act="quran" style="width:100%;text-align:left">
    <div class="ic">${I.book}</div><div><b>${t('quran')}</b><span>${t('quranSub')}</span></div><div class="arr">${I.right}</div></button>`;
}
function tickLive() {
  const m = activeMosque(); if (!m) return;
  const now = new Date(); const nx = nextPrayer(m, now);
  const nowS = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  let left = nx.at * 60 - nowS; if (left < 0) left += 86400;
  const h = Math.floor(left / 3600), mi = Math.floor(left % 3600 / 60), s = left % 60;
  const cd = $('[data-live="cd"]'); if (cd) cd.textContent = `${String(h).padStart(2, '0')} : ${String(mi).padStart(2, '0')} : ${String(s).padStart(2, '0')}`;
  const pill = $('[data-live="pill"]'); if (pill) pill.textContent = (lang === 'gu' ? 'આગળ · ' : 'Next · ') + (h ? `${h}h ${mi}m` : `${mi}m`);
  const dn = $('[data-live="dnext"]'); if (dn) dn.textContent = `${pn(slotName(nx))} · ${fmt12(nx.at % 1440)}`;
  if (left <= 1 && tab === 'namaz' && !sub) setTimeout(() => render(false), 1500);
}
setInterval(tickLive, 1000);

/* ---------- ALL MASJID ---------- */
function allView() {
  // Friday shows Jumma in place of Zuhr; other days Jumma is the last column
  const cols = isFriday() ? P5.map(k => k === 'Dhuhr' ? 'Jumuah' : k) : [...P5, 'Jumuah'];
  const me = activeMosque();
  const rows = mosques().map(m => {
    const { jamat } = timesFor(m), jj = jumaOf(m).jamat;
    return `<tr class="${me && mid(me) === mid(m) ? 'me' : ''}" data-act="setMosque" data-id="${esc(mid(m))}"><td>${esc(mName(m))}</td>${cols.map(k => `<td${k === 'Jumuah' ? ' class="jc"' : ''}>${esc(((k === 'Jumuah' ? jj : jamat[k]) || '--').replace(/ (AM|PM)/, ''))}</td>`).join('')}</tr>`;
  }).join('');
  return `<div class="card" style="padding:8px 10px;overflow-x:auto"><table class="tbl"><tr><th>${t('selMasjid')}</th>${cols.map(k => `<th>${pn(k)}</th>`).join('')}</tr>${rows}</table></div>
  <p class="faint" style="font-size:12px;text-align:center;margin-top:10px">${lang === 'gu' ? 'જમાત સમય · મસ્જિદ પર ટેપ કરો' : 'Jamaat time · masjid par tap karein'}</p>`;
}

/* ---------- DURUS ---------- */
const DAYS = ['રવિવાર', 'સોમવાર', 'મંગળવાર', 'બુધવાર', 'ગુરુવાર', 'શુક્રવાર', 'શનિવાર'];
const DAYS_EN = ['Itwar', 'Peer', 'Mangal', 'Budh', 'Jumeraat', 'Juma', 'Hafta'];
let durusDay = 'today', durusWomen = false; // 'today' | 'all' | 0 (Sun) … 6
const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plusDays = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
function fixedDate(p) {
  const x = (p.date || '').trim(); let m;
  if ((m = x.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return new Date(+m[1], m[2] - 1, +m[3], 12);
  if ((m = x.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))) return new Date(+m[3], m[2] - 1, +m[1], 12);
  return null;
}
function occursOn(p, d) {
  const x = p.date || '';
  if (x.includes('દરરોજ') || /daily/i.test(x)) return true;
  const f = fixedDate(p); if (f) return dkey(f) === dkey(d);
  return !DAYS.some(n => x.includes(n)) || x.includes(DAYS[d.getDay()]);
}
const nextDate = p => fixedDate(p) || [0, 1, 2, 3, 4, 5, 6].map(plusDays).find(d => occursOn(p, d)) || null;
const isStopped = (p, d) => !!p.cancelledFrom && dkey(d) >= p.cancelledFrom;
const isCancelled = (p, d) => isStopped(p, d) || (p.cancelledDates || []).includes(dkey(d));
const cancelNote = (p, d) => isStopped(p, d) ? (lang === 'gu' ? 'હાલ બંધ છે' : 'Abhi band hai')
  : dkey(d) === dkey(new Date()) ? (lang === 'gu' ? 'આજે કેન્સલ' : 'Aaj cancel') : `${d.getDate()}/${d.getMonth() + 1} ${lang === 'gu' ? 'કેન્સલ' : 'cancel'}`;
function programs() {
  const seen = new Set();
  return (data.programs || []).filter(p => p.published !== false).filter(p => {
    const k = [p.venueGU || p.venueEN, p.speakerGU || p.speakerEN, p.titleGU || p.titleEN, p.date, p.time, (p.targetAudience || '').toUpperCase()].join('|');
    if (seen.has(k)) return false; seen.add(k); return true;
  });
}
function durusView() {
  const dateFor = p => durusDay === 'today' ? plusDays(0) : durusDay === 'all' ? nextDate(p) : plusDays((durusDay - new Date().getDay() + 7) % 7);
  let list = programs().filter(p => {
    const a = (p.targetAudience || '').trim().toUpperCase();
    if (!(durusWomen ? (a === 'WOMEN' || a === 'BOTH') : a !== 'WOMEN')) return false;
    if (durusDay === 'all') return true;
    const d = dateFor(p);
    return occursOn(p, d) && !(durusDay === 'today' && isCancelled(p, d)); // Aaj hides cancelled ones, other tabs label them
  });
  if (durusDay === 'all') list = list.sort((a, b) => (dateFor(a) || 9e15) - (dateFor(b) || 9e15));
  const ms = mosques();
  const chips = [['today', lang === 'gu' ? 'આજે' : 'Aaj'], ['all', lang === 'gu' ? 'બધા' : 'Sab']].map(([k, n]) => `<button class="chip ${k === durusDay ? 'on' : ''}" data-act="day" data-i="${k}">${n}</button>`).join('') + DAYS.map((d, i) => `<button class="chip ${i === durusDay ? 'on' : ''}" data-act="day" data-i="${i}">${lang === 'gu' ? d.replace('વાર', '') : DAYS_EN[i]}</button>`).join('');
  const cards = list.map((p, i) => {
    const mo = ms.find(x => mid(x) === p.mosqueId);
    const img = p.image || p.posterUrl || (mo ? mCover(mo) : 'icons/hero.jpg');
    const on = dateFor(p), off = on && isCancelled(p, on);
    return `<button class="card pcard pressable ${off ? 'off' : ''}" ${off ? 'aria-disabled="true"' : 'data-act="prog"'} data-i="${i}" style="width:100%;text-align:left">
      <div class="pimg"><img src="${esc(img)}" loading="lazy" onerror="this.src='icons/hero.jpg'" alt="">${off ? `<em>${cancelNote(p, on)}</em>` : ''}</div>
      <div class="b"><span class="pill">${esc(pick(p.titleGU, p.titleEN).slice(0, 26))}</span>
      <h3>${esc(pick(p.venueGU, p.venueEN))}</h3>
      <div class="who">${esc(pick(p.speakerGU, p.speakerEN))}</div>
      <div class="when">${I.clock}${esc(p.date || '')} · ${esc(p.prayerAfter || '')} · ${esc(p.time || '')}</div></div></button>`;
  }).join('');
  durusList = list;
  return `<div class="seg"><button class="${!durusWomen ? 'on' : ''}" data-act="aud" data-w="0">${t('men')}</button><button class="${durusWomen ? 'on' : ''}" data-act="aud" data-w="1">${t('women')}</button></div>
  <div class="chips" style="margin-top:12px">${chips}</div>
  ${data.programs ? (cards || `<div class="empty">${I.cal}${t('noProg')}</div>`) : `<div class="skeleton" style="height:124px;margin-top:10px"></div><div class="skeleton" style="height:124px;margin-top:10px"></div>`}`;
}
let durusList = [];

/* pamphlet (WhatsApp status 1080x1920) */
function loadImg(src) { return new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }
function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) { const tst = cur ? cur + ' ' + w : w; if (ctx.measureText(tst).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tst; }
  if (cur) lines.push(cur);
  return lines.length > maxLines ? null : lines;
}
function fitText(ctx, text, maxW, size, weight, maxLines) {
  let s = size, lines;
  while (s > 22) { ctx.font = `${weight} ${s}px "Hind Vadodara", sans-serif`; lines = wrapLines(ctx, text, maxW, maxLines); if (lines) break; s -= 2; }
  return { lines: lines || [text], size: s, lh: s * 1.18 };
}
async function renderPamphlet(p, mo) {
  await document.fonts.ready;
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); const cx = W / 2, tw = 880;
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#064E3B'); g.addColorStop(1, '#022C22'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const photo = await loadImg(p.image || (mo ? mCover(mo) : '') || 'icons/hero.jpg') || await loadImg('icons/hero.jpg');
  const ph = 720;
  if (photo) { const s = Math.max(W / photo.width, ph / photo.height); const sw = photo.width * s, sh = photo.height * s; x.drawImage(photo, (W - sw) * .6, (ph - sh) / 2, sw, sh); }
  const sg = x.createLinearGradient(0, 0, 0, ph); sg.addColorStop(0, 'rgba(2,44,34,.55)'); sg.addColorStop(.35, 'rgba(2,44,34,.1)'); sg.addColorStop(1, '#043D30'); x.fillStyle = sg; x.fillRect(0, 0, W, ph);
  x.textAlign = 'center'; x.textBaseline = 'top';
  x.fillStyle = '#FDE68A'; x.font = 'bold 64px serif'; x.fillText('بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ', cx, 88);
  const masjid = pick(p.venueGU, p.venueEN);
  let f = fitText(x, masjid, tw, 64, 700, 2); x.fillStyle = '#fff';
  f.lines.forEach((l, i) => x.fillText(l, cx, ph - 48 - f.lh * f.lines.length + i * f.lh));
  const kitab = pick(p.titleGU, p.titleEN), maul = pick(p.speakerGU, p.speakerEN);
  const daily = /દરરોજ|daily/i.test(p.date || '');
  const aud = (p.targetAudience || '').toUpperCase() === 'WOMEN' ? '  ·  ઓરતો માટે' : (p.targetAudience || '').toUpperCase() === 'BOTH' ? '  ·  મર્દો અને ઓરતો માટે' : '';
  // measure block
  const parts = [];
  parts.push({ t: (daily ? 'રોજાના દર્સ' : 'હફતાવાર દર્સ') + aud, s: 40, w: 600, c: '#F2C14E', n: 1, gap: 24 });
  parts.push({ t: kitab, s: 92, w: 700, c: '#fff', n: 2, gap: 36, rule: true });
  parts.push({ t: 'દર્સ આપશે', s: 36, w: 500, c: 'rgba(255,255,255,.75)', n: 1, gap: 12 });
  parts.push({ t: maul, s: 58, w: 700, c: '#fff', n: 2, gap: 48 });
  const fitted = parts.map(q => ({ ...q, f: fitText(x, q.t, tw, q.s, q.w, q.n) }));
  const boxH = 32 + 50 + 12 + 90 + 32;
  const blockH = fitted.reduce((a, q) => a + q.f.lh * q.f.lines.length + q.gap + (q.rule ? 46 : 0), 0) + boxH;
  const footer = [mo && mo.address, 'JAH-Bhuj app'].filter(Boolean).join('  ·  ');
  const fTop = H - 56 - 76;
  x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, fTop - 40, W, H);
  let y = ph + 48 + Math.max(0, (fTop - 40 - 48 - ph - 48 - blockH) / 2);
  for (const q of fitted) {
    x.font = `${q.w} ${q.f.size}px "Hind Vadodara", sans-serif`; x.fillStyle = q.c;
    q.f.lines.forEach(l => { x.fillText(l, cx, y); y += q.f.lh; });
    y += q.gap;
    if (q.rule) { x.fillStyle = '#F2C14E'; x.beginPath(); x.roundRect(cx - 56, y - 10, 112, 6, 3); x.fill(); y += 46; }
  }
  const bw = 720, bx = cx - bw / 2;
  x.fillStyle = 'rgba(242,193,78,.08)'; x.strokeStyle = '#F2C14E'; x.lineWidth = 4;
  x.beginPath(); x.roundRect(bx, y, bw, boxH, 36); x.fill(); x.stroke();
  x.fillStyle = '#fff'; x.font = '600 42px "Hind Vadodara", sans-serif'; x.fillText(`${p.date || ''}  ·  ${p.prayerAfter || ''}`, cx, y + 32);
  x.fillStyle = '#F2C14E'; x.font = '700 76px "Hind Vadodara", sans-serif'; x.fillText(p.time || '', cx, y + 32 + 62);
  x.fillStyle = 'rgba(255,255,255,.85)'; f = fitText(x, footer, tw, 30, 500, 2);
  f.lines.forEach((l, i) => x.fillText(l, cx, fTop + i * f.lh));
  return c;
}
async function openProgram(p) {
  const mo = mosques().find(x => mid(x) === p.mosqueId);
  openSheet(`<div class="grab"></div><h3 class="sheet-title">${esc(pick(p.titleGU, p.titleEN))}</h3>
    <p class="muted" style="margin:0 0 12px;font-size:14px">${esc(pick(p.venueGU, p.venueEN))} · ${esc(p.time || '')}</p>
    <div class="tpls" id="tplBox"><div class="skeleton" style="width:300px;height:533px;margin:0 auto"></div></div>
    <div style="display:grid;gap:10px;margin-top:14px"><button class="btn pri" id="shareBtn">${I.share} ${t('share')}</button>
    <button class="btn sec" id="saveBtn">${t('save')}</button></div>`);
  const canvas = await renderPamphlet(p, mo);
  const box = $('#tplBox'); if (!box) return; box.innerHTML = ''; box.appendChild(canvas);
  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', .92));
  const text = `📖 *${pick(p.titleGU, p.titleEN)}*\n🕌 ${pick(p.venueGU, p.venueEN)}\n🎙️ ${pick(p.speakerGU, p.speakerEN)}\n📅 ${p.date || ''} · ${p.prayerAfter || ''} · ${p.time || ''}\n\n📲 JAH-Bhuj: ${location.origin + location.pathname}`;
  const file = blob ? new File([blob], 'jah-bhuj-dars.jpg', { type: 'image/jpeg' }) : null;
  $('#shareBtn').onclick = async () => {
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text });
      else if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('Copied'); }
    } catch {}
  };
  $('#saveBtn').onclick = async () => {
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    } catch { return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'jah-bhuj-dars.jpg'; a.click();
  };
}

/* ---------- VIDEOS ---------- */
const ytId = v => v.youtubeId || ((v.youtubeUrl || v.url || '').match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || [])[1] || '';
const RETIRED = new Set(['v1', 'v2', 'v3', 'kJQP7kiw5Fk', '5qap5aO4i9A', 'L_LUpnjgPso', 'F_fD-iG9f7Y']);
function videos() {
  return (data.videos || []).filter(v => ytId(v) && !RETIRED.has(v.id) && !RETIRED.has(ytId(v)))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}
const thumb = v => v.thumbnail || `https://i.ytimg.com/vi/${ytId(v)}/hqdefault.jpg`;
const vTitle = v => pick(v.titleGU, v.titleEN);
const vSpeaker = v => pick(v.speakerGU, v.speakerEN);
const initials = s => s.replace(/^(Shaykh|Sheikh|Maulana|Moulana|શેખ|મૌલાના)\s+/i, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
let vFilter = null; // {type:'speaker'|'series', value}
function videosView() {
  if (!data.videos) return `<div class="skeleton" style="aspect-ratio:16/9"></div>`;
  let vs = videos();
  if (vFilter) {
    vs = vs.filter(v => vFilter.type === 'speaker' ? vSpeaker(v) === vFilter.value : v.series === vFilter.value);
    if (vFilter.type === 'series') vs.sort((a, b) => epNo(a) - epNo(b));
    return `<button class="chip on" data-act="vclear" style="margin-bottom:8px">← ${esc(vFilter.value)}</button>
      <div class="card" style="padding:4px 10px">${vs.map(vRow).join('')}</div>`;
  }
  const featId = ((data.settings || []).find(s => s._id === 'video_web') || {}).url;
  const fid = featId ? (featId.match(/(?:v=|youtu\.be\/)([\w-]{11})/) || [])[1] : null;
  const feat = vs.find(v => ytId(v) === fid) || vs[0];
  const speakers = [...new Set(vs.map(vSpeaker).filter(Boolean))];
  const series = {}; vs.forEach(v => { if (v.series) (series[v.series] = series[v.series] || []).push(v); });
  return `${feat ? `<button class="feat pressable" data-act="play" data-id="${esc(ytId(feat))}" style="display:block;width:100%">
    <img src="${esc(thumb(feat))}" alt=""><div class="play"><i>${I.play}</i></div><div class="cap">${esc(vTitle(feat))}</div></button>` : ''}
  ${speakers.length ? `<div class="sec-h"><h2>${t('ulama')}</h2></div><div class="hscroll">${speakers.map(s => `<button class="ulama" data-act="vf" data-type="speaker" data-v="${esc(s)}"><i>${esc(initials(s))}</i><span>${esc(s)}</span></button>`).join('')}</div>` : ''}
  ${Object.keys(series).length ? `<div class="sec-h"><h2>${t('series')}</h2></div><div class="hscroll">${Object.entries(series).map(([k, l]) => `<button class="series" data-act="vf" data-type="series" data-v="${esc(k)}" style="text-align:left"><div class="sq"><img src="${esc(thumb(l[l.length - 1]))}" loading="lazy" alt=""><em>${l.length}</em></div><b>${esc(k)}</b></button>`).join('')}</div>` : ''}
  <div class="sec-h"><h2>${t('latest')}</h2></div>
  <div class="card" style="padding:4px 10px">${vs.slice(0, 30).map(vRow).join('')}</div>`;
}
const epNo = v => +((vTitle(v).match(/(\d+)\s*$/) || vTitle(v).match(/(?:session|part|ep|episode|dars)\s*0*(\d+)/i) || [0, 999])[1]);
const vRow = v => `<button class="vrow" data-act="play" data-id="${esc(ytId(v))}" style="width:100%;text-align:left">
  <div class="vthumb"><img src="${esc(thumb(v))}" loading="lazy" alt="">${v.duration ? `<em>${esc(v.duration)}</em>` : ''}</div>
  <div style="min-width:0"><b>${esc(vTitle(v))}</b><span>${esc(vSpeaker(v))}</span></div></button>`;
function playVideo(id) {
  const v = videos().find(x => ytId(x) === id) || {};
  openSheet(`<div class="grab"></div>
    <div class="ytwrap"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&rel=0&modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
    <h3 class="sheet-title" style="margin-top:14px">${esc(vTitle(v))}</h3>
    <p class="muted" style="margin:0 0 6px">${esc(vSpeaker(v))}${v.duration ? ' · ' + esc(v.duration) : ''}</p>
    <a class="btn sec" style="text-decoration:none;margin-top:10px" href="https://www.youtube.com/watch?v=${encodeURIComponent(id)}" target="_blank" rel="noopener">YouTube app mein kholein</a>`);
}

/* ---------- BOOKS ---------- */
const driveId = b => {
  const s = b.driveFileId || b.pdfUrl || '';
  const m = s.match(/[-\w]{25,}/); return m ? m[0].slice(0, 33) : '';
};
let bookQuery = '', bookCat = 'all';
const VASILA = '146YCx3X-PNg_sM1T4w4FO62SIESMdfKa';
function books() {
  const seen = new Set();
  return (data.books || []).filter(b => b.isVisible !== false).filter(b => {
    const id = driveId(b); if (!id) return false;
    if (id === VASILA && !/vasila|વસીલા/i.test((b.titleEN || '') + (b.titleGU || ''))) return false;
    if (seen.has(id)) return false; seen.add(id); return true;
  });
}
const bTitle = b => pick(b.titleGU, b.titleEN).replace(/\(www\.[^)]*\)/i, '').replace(/[-_]+$/, '').trim();
const TOPICS = [
  ['quran', ['Quran', 'કુરઆન'], /quran|કુરઆન|કુર્આન|tafs/i], ['aqeedah', ['Aqeedah', 'અકીદા'], /aqeed|અકીદ|tawh|tauh|તૌહીદ|ઈમાન|iman|શિર્ક|bid|બિદ/i],
  ['namaz', ['Namaz', 'નમાઝ'], /namaz|નમાઝ|salah|azkar|અઝકાર/i], ['dua', ['Dua', 'દુઆ'], /dua|દુઆ/i],
  ['masail', ['Masail', 'મસાઇલ'], /masail|મસા|hajj|haj|હજ|zakat|રોઝા|roza|kurbani|કુરબાની|eid|ઈદ/i]
];
function booksView() {
  const all = books();
  const q = bookQuery.trim().toLowerCase();
  const list = all.filter(b => {
    const s = (b.titleEN + ' ' + b.titleGU + ' ' + (b.authorEN || '') + ' ' + (b.authorGU || '')).toLowerCase();
    if (q && !s.includes(q)) return false;
    if (bookCat !== 'all') { const tp = TOPICS.find(x => x[0] === bookCat); if (tp && !tp[2].test(s)) return false; }
    return true;
  });
  const chips = [['all', [t('all'), t('all')]], ...TOPICS].map(([k, n]) => `<button class="chip ${bookCat === k ? 'on' : ''}" data-act="bcat" data-k="${k}">${n[lang === 'gu' ? 1 : 0]}</button>`).join('');
  return `<label class="search">${I.search}<input id="bq" type="search" placeholder="${t('search')}" value="${esc(bookQuery)}" autocomplete="off"></label>
  <button class="quran pressable" data-act="quran" style="width:100%;text-align:left"><div class="qi">${I.book}</div>
    <div><b>${t('quran')}</b><span>${t('quranSub')}</span></div><div class="go">${t('read')}</div></button>
  <div class="chips" style="margin-top:14px">${chips}</div>
  ${data.books ? `<div class="bgrid" style="margin-top:12px">${list.map((b, i) => `<button class="book pressable" data-act="book" data-id="${esc(driveId(b))}" style="text-align:left">
    <div class="cv"><div class="ph">${esc(bTitle(b))}</div><img src="https://drive.google.com/thumbnail?id=${esc(driveId(b))}&sz=w400" loading="lazy" alt="" onerror="this.remove()"></div>
    <b>${esc(bTitle(b))}</b></button>`).join('')}</div>${list.length ? '' : `<div class="empty">${I.book}—</div>`}` :
    `<div class="bgrid" style="margin-top:12px">${'<div class="skeleton" style="aspect-ratio:3/4.2"></div>'.repeat(6)}</div>`}`;
}
function openPdf(id, title) {
  openSheet(`<div class="viewer"><div class="vbar"><button class="icon-btn" data-act="close">${I.back}</button><b>${esc(title)}</b>
    <a href="https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}" target="_blank" rel="noopener">⬇︎ PDF</a></div>
    <iframe src="https://drive.google.com/file/d/${encodeURIComponent(id)}/preview" allow="autoplay"></iframe></div>`, true);
}

/* ---------- ELAAN / HADITH ---------- */
function elaanView() {
  const me = activeMosque(); const myId = me ? mid(me) : '';
  const now = Date.now();
  const list = (data.alerts || []).filter(a => (!a.mosqueId || a.mosqueId === 'ALL' || a.mosqueId === myId) && (!a.scheduledAt || a.scheduledAt <= now))
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 60);
  if (!data.alerts) return `<div class="skeleton" style="height:90px"></div>`;
  if (!list.length) return `<div class="empty">${I.bell}${t('noElaan')}</div>`;
  return list.map(a => `<div class="card item"><div class="t">${esc(pick(a.titleGU, a.titleEN))}</div><div class="m">${esc(pick(a.messageGU, a.messageEN))}</div>
    <div class="d">${esc(pick(a.mosqueNameGU, a.mosqueNameEN))}${a.timestamp ? ' · ' + new Date(a.timestamp).toLocaleString(lang === 'gu' ? 'gu-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''}</div></div>`).join('');
}
function hadithView() {
  const list = (data.hadiths || []).filter(h => !/^test/i.test(h.id || h._id || '') && !/testing/i.test((h.titleGU || '') + (h.textGU || '')));
  if (!data.hadiths) return `<div class="skeleton" style="height:140px"></div>`;
  if (!list.length) return `<div class="empty">${I.hadith}—</div>`;
  return list.map(h => `<div class="card item hadith"><div class="t">${esc(pick(h.titleGU, h.titleEN))}</div>
    ${h.arabicText ? `<div class="ar">${esc(h.arabicText)}</div>` : ''}<div class="m">${esc(pick(h.textGU || h.translationGU, h.textEN || h.translationEN))}</div>
    <div class="d">${esc(pick(h.narratorGU, h.narratorEN))}${h.reference ? ' · ' + esc(h.reference) : ''}</div></div>`).join('');
}


/* ---------- MASJID INCHARGE ---------- */
const enc = v => {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  if (typeof v === 'object') { const f = {}; for (const [k, x] of Object.entries(v)) f[k] = enc(x); return { mapValue: { fields: f } }; }
  return { stringValue: String(v) };
};
async function fsPatch(col, id, obj, mask) {
  const qs = (mask || []).map(m => '&updateMask.fieldPaths=' + encodeURIComponent(m)).join('');
  const fields = {}; for (const [k, v] of Object.entries(obj)) fields[k] = enc(v);
  const r = await fetch(`${FS}${col}/${encodeURIComponent(id)}?key=${KEY}${qs}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  if (!r.ok) throw new Error('save ' + r.status);
  return r.json();
}
async function fsDelete(col, id) {
  const r = await fetch(`${FS}${col}/${encodeURIComponent(id)}?key=${KEY}`, { method: 'DELETE' });
  if (!r.ok) throw new Error('delete ' + r.status);
}
async function fsQueryEq(col, field, value) {
  const body = { structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } } }, limit: 5 } };
  const r = await fetch(`${FS.replace(/\/$/, '')}:runQuery?key=${KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) return [];
  return (await r.json()).filter(x => x.document).map(x => docObj(x.document));
}
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'w' + Date.now() + Math.random().toString(16).slice(2));
let session = LS.get('incharge', null);
const myMasjid = () => session && mosques().find(m => mid(m) === session.mosqueId || m._id === session.mosqueId);
const to24 = s => { const m = toMin(s); return m < 0 ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const from24 = s => { if (!s) return ''; const [h, m] = s.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; return `${String(h % 12 || 12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`; };

function loginSheet() {
  openSheet(`<div class="grab"></div><h3 class="sheet-title">${lang === 'gu' ? 'મસ્જિદ ઇન્ચાર્જ લૉગિન' : 'Masjid Incharge login'}</h3>
  <p class="muted" style="margin:0 0 14px;font-size:13.5px">${lang === 'gu' ? 'Main Admin એ આપેલ યુઝરનેમ અને પાસવર્ડ' : 'Main Admin ka diya hua username aur password'}</p>
  <form id="loginForm" class="form">
    <label>${lang === 'gu' ? 'યુઝરનેમ' : 'Username'}<input name="u" autocomplete="username" autocapitalize="none" required></label>
    <label>${lang === 'gu' ? 'પાસવર્ડ' : 'Password'}<input name="p" type="password" autocomplete="current-password" required></label>
    <div id="loginErr" class="err"></div>
    <button class="btn prim" type="submit">${lang === 'gu' ? 'લૉગિન' : 'Login'}</button>
  </form>`);
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, u = f.u.value.trim(), pw = f.p.value.trim(), btn = f.querySelector('button');
    if (!u || !pw) return;
    btn.disabled = true; btn.textContent = '…';
    let users = await fsQueryEq('mosqueUsers', 'username', u);
    if (!users.length) users = await fsQueryEq('mosqueUsers', 'mosqueId', u);
    const user = users.find(x => !x.disabled && x.password && String(x.password).trim() === pw);
    if (!user) {
      btn.disabled = false; btn.textContent = lang === 'gu' ? 'લૉગિન' : 'Login';
      $('#loginErr').textContent = lang === 'gu' ? 'યુઝરનેમ અથવા પાસવર્ડ ખોટો છે' : 'Username ya password galat hai';
      return;
    }
    session = { id: user.id || user._id, name: user.name || user.username, mosqueId: user.mosqueId, at: Date.now() };
    LS.set('incharge', session); LS.set('mosque', user.mosqueId);
    closeSheet(); setTab(tab, 'admin'); toast('✓ ' + (session.name || ''));
  };
}

let adminTab = 'jamaat';
function adminView() {
  if (!session) return `<div class="empty">${I.mosque}<p>${lang === 'gu' ? 'પહેલા લૉગિન કરો' : 'Pehle login karein'}</p><button class="btn prim" data-act="login" style="max-width:240px;margin:10px auto 0">Login</button></div>`;
  const m = myMasjid();
  if (!m) return `<div class="skeleton" style="height:200px"></div>`;
  const segs = [['jamaat', lang === 'gu' ? 'જમાત' : 'Jamaat'], ['elaan', t('elaan')], ['dars', t('durus')]];
  let body = '';
  if (adminTab === 'jamaat') {
    const { azan, jamat } = timesFor(m);
    const rows = P5.map(k => `<div class="trow"><div><b>${pn(k)}</b><span>${t('azan')} ${esc(azan[k] || '--')}</span></div>
      <input type="time" name="${k}" value="${esc(to24((m.jamatTimings || {})[k] || jamat[k]))}"></div>`).join('') +
      `<div class="fsec">${lang === 'gu' ? 'જુમુઆ' : 'Jumma'}</div>` + [['jAzan', t('azan'), jumaOf(m).azan], ['jKhutba', lang === 'gu' ? 'ખુત્બા' : 'Khutba', jumaOf(m).khutba], ['jJamat', t('jamat'), jumaOf(m).jamat]]
        .map(([k, n, v]) => `<div class="trow"><div><b>${n}</b></div><input type="time" name="${k}" value="${esc(to24(v))}"></div>`).join('');
    body = `<form id="jForm" class="card form" style="padding:6px 14px 14px">${rows}
      <label class="chk"><input type="checkbox" name="notify" checked> ${lang === 'gu' ? 'બદલાવનું એલાન પણ મોકલો' : 'Badlav ka elaan bhi bhejein'}</label>
      <button class="btn prim" type="submit">${lang === 'gu' ? 'જમાત સમય સેવ કરો' : 'Jamaat time save karein'}</button></form>`;
  } else if (adminTab === 'elaan') {
    const mine = (data.alerts || []).filter(a => a.mosqueId === mid(m)).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 20);
    body = `<form id="eForm" class="card form" style="padding:14px">
      <label>${lang === 'gu' ? 'શીર્ષક' : 'Title'}<input name="title" required maxlength="80" placeholder="${lang === 'gu' ? 'દા.ત. આજે દર્સ નહીં થાય' : 'Jaise: Aaj dars nahi hoga'}"></label>
      <label>${lang === 'gu' ? 'સંદેશ' : 'Message'}<textarea name="msg" rows="4" required maxlength="600"></textarea></label>
      <button class="btn prim" type="submit">${lang === 'gu' ? 'એલાન મોકલો' : 'Elaan bhejein'}</button></form>
      <div class="sec-h"><h2>${lang === 'gu' ? 'મોકલેલા એલાન' : 'Bheje hue elaan'}</h2></div>
      ${mine.map(a => `<div class="card item"><div class="t">${esc(pick(a.titleGU, a.titleEN))}</div><div class="m">${esc(pick(a.messageGU, a.messageEN))}</div>
        <div class="d" style="display:flex;justify-content:space-between;align-items:center">${a.timestamp ? new Date(a.timestamp).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''}
        <button class="del" data-act="delAlert" data-id="${esc(a.id || a._id)}">${lang === 'gu' ? 'કાઢો' : 'Hatayein'}</button></div></div>`).join('') || `<div class="empty">${I.bell}${t('noElaan')}</div>`}`;
  } else {
    const mine = (data.programs || []).filter(p => p.mosqueId === mid(m));
    const dayOpts = ['દરરોજ', ...DAYS.map(d => 'દર ' + d)].map(d => `<option>${d}</option>`).join('');
    const prayOpts = ['બાદ નમાઝે ફજર', 'બાદ નમાઝે ઝોહર', 'બાદ નમાઝે અસર', 'બાદ નમાઝે મગરિબ', 'બાદ નમાઝે ઈશા'].map(d => `<option ${d.includes('ઈશા') ? 'selected' : ''}>${d}</option>`).join('');
    body = `<form id="dForm" class="card form" style="padding:14px">
      <label>${lang === 'gu' ? 'કિતાબ / વિષય' : 'Kitab / vishay'}<input name="title" required maxlength="80"></label>
      <label>${lang === 'gu' ? 'દર્સ આપનાર' : 'Dars dene wale'}<input name="speaker" required maxlength="80"></label>
      <div class="two"><label>${lang === 'gu' ? 'દિવસ' : 'Din'}<select name="date">${dayOpts}</select></label>
      <label>${lang === 'gu' ? 'સમય' : 'Time'}<input name="time" type="time" value="20:45" required></label></div>
      <label>${lang === 'gu' ? 'ક્યારે' : 'Kab'}<select name="after">${prayOpts}</select></label>
      <label>${lang === 'gu' ? 'કોના માટે' : 'Kiske liye'}<select name="aud"><option value="MEN">${t('men')}</option><option value="WOMEN">${t('women')}</option><option value="BOTH">${lang === 'gu' ? 'બંને' : 'Dono'}</option></select></label>
      <button class="btn prim" type="submit">${lang === 'gu' ? 'દર્સ ઉમેરો' : 'Dars add karein'}</button></form>
      <div class="sec-h"><h2>${lang === 'gu' ? 'મસ્જિદના દર્સ' : 'Masjid ke dars'}</h2></div>
      ${mine.map(p => `<div class="card item"><div class="t">${esc(pick(p.titleGU, p.titleEN))}</div>
        <div class="m">${esc(pick(p.speakerGU, p.speakerEN))}\n${esc(p.date || '')} · ${esc(p.prayerAfter || '')} · ${esc(p.time || '')}</div>
        <div class="d" style="display:flex;justify-content:flex-end;align-items:center;gap:8px">${(() => { const d = nextDate(p), off = d && isCancelled(p, d);
          return (off ? `<span class="offtag" style="margin-right:auto">${cancelNote(p, d)}</span>` : '') + `<button class="${off ? 'okb' : 'del'}" data-act="${off ? 'restore' : 'cancelProg'}" data-id="${esc(p.id || p._id)}">${off ? (lang === 'gu' ? 'ફરી ચાલુ કરો' : 'Wapas chalu') : (lang === 'gu' ? 'કેન્સલ' : 'Cancel')}</button>`; })()}
          <button class="del plain" data-act="delProg" data-id="${esc(p.id || p._id)}">${lang === 'gu' ? 'કાઢો' : 'Hatayein'}</button></div></div>`).join('') || `<div class="empty">${I.cal}${t('noProg')}</div>`}`;
  }
  return `<div class="card adm-head"><img src="${esc(mCover(m))}" onerror="this.src='icons/hero.jpg'" alt=""><div><span>${lang === 'gu' ? 'ઇન્ચાર્જ' : 'Incharge'} · ${esc(session.name || '')}</span><b>${esc(mName(m))}</b></div>
    <button class="del" data-act="logout">${lang === 'gu' ? 'લૉગઆઉટ' : 'Logout'}</button></div>
  <div class="seg" style="margin-top:12px">${segs.map(([k, n]) => `<button class="${adminTab === k ? 'on' : ''}" data-act="atab" data-k="${k}">${n}</button>`).join('')}</div>
  <div style="margin-top:12px">${body}</div>`;
}
function mAlert(m, titleGU, titleEN, msgGU, msgEN, type, extra = {}) {
  return { id: uuid(), mosqueId: mid(m), mosqueNameEN: m.mosqueNameEN || m.nameEN || m.mosqueName || '', mosqueNameGU: m.mosqueNameGU || m.nameGU || m.mosqueName || '',
    titleEN, titleGU, messageEN: msgEN, messageGU: msgGU, type, timestamp: Date.now(), read: false, prayerKey: '', oldTime: '', newTime: '', ...extra };
}
async function adminSubmit(form) {
  const m = myMasjid(); if (!m) return;
  const btn = form.querySelector('button[type=submit]'); const label = btn.textContent; btn.disabled = true; btn.textContent = '…';
  try {
    if (form.id === 'jForm') {
      const old = { ...(m.jamatTimings || {}) }; const jt = { ...old }; const changed = [];
      for (const k of P5) { const v = from24(form[k].value); if (v && v !== old[k]) { changed.push([k, old[k] || '', v]); } if (v) jt[k] = v; }
      const oj = jumaOf(m), nj = { azan: from24(form.jAzan.value), khutba: from24(form.jKhutba.value), jamat: from24(form.jJamat.value) };
      const seq = [nj.azan, nj.khutba, nj.jamat].filter(Boolean).map(toMin);
      const jumaChanged = ['azan', 'khutba', 'jamat'].some(k => nj[k] !== oj[k]);
      if (jumaChanged && (seq.some(x => x < 660 || x >= 1020) || seq.some((x, i) => i && x < seq[i - 1]) || (nj.khutba && nj.khutba === nj.jamat))) {
        toast(lang === 'gu' ? 'જુમુઆ: પહેલાં અઝાન, પછી ખુત્બા, પછી જમાત' : 'Jumma: pehle azan, fir khutba, fir jamaat'); btn.disabled = false; btn.textContent = label; return;
      }
      const upd = { jamatTimings: jt }, mask = ['jamatTimings'];
      if (jumaChanged) {
        if (nj.jamat) jt.Jumuah = nj.jamat; else delete jt.Jumuah;
        const at = { ...(m.azanTimings || {}) }; if (nj.azan) at.Jumuah = nj.azan; else delete at.Jumuah;
        Object.assign(upd, { azanTimings: at, jumuahAzan1: nj.azan, jumuahKhutbah: nj.khutba, jumuahJamat: nj.jamat });
        mask.push('azanTimings', 'jumuahAzan1', 'jumuahKhutbah', 'jumuahJamat');
        if (nj.jamat && nj.jamat !== oj.jamat) changed.push(['Jumuah', oj.jamat, nj.jamat]);
      }
      await fsPatch('mosques', m._id, upd, mask);
      Object.assign(m, upd); LS.set('c_mosques', { t: Date.now(), d: data.mosques });
      if (form.notify.checked) for (const [k, o, n] of changed) {
        const a = mAlert(m, `⏰ ${PNAME[k][1]} જમાત સમયમાં ફેરફાર`, `⏰ ${PNAME[k][0]} Jamat Time Changed`,
          `${m.mosqueNameGU || mName(m)} માં ${PNAME[k][1]} નો જમાત સમય ${n} કરવામાં આવ્યો છે${o ? ` (પહેલાં ${o})` : ''}.`,
          `${m.mosqueNameEN || mName(m)} has updated ${PNAME[k][0]} jamat time${o ? ` from ${o}` : ''} to ${n}.`, 'JAMAT_TIME_CHANGE', { prayerKey: k, oldTime: o, newTime: n });
        await fsPatch('alerts', a.id, a); (data.alerts = data.alerts || []).unshift(a);
      }
      toast(lang === 'gu' ? '✓ જમાત સમય સેવ થયો' : '✓ Jamaat time save ho gaya');
    } else if (form.id === 'eForm') {
      const tt = form.title.value.trim(), msg = form.msg.value.trim();
      const a = mAlert(m, tt, tt, msg, msg, 'GENERAL_NOTICE');
      await fsPatch('alerts', a.id, a); (data.alerts = data.alerts || []).unshift(a);
      toast(lang === 'gu' ? '✓ એલાન મોકલ્યું' : '✓ Elaan bhej diya');
    } else if (form.id === 'dForm') {
      const id = `prog_web_${mid(m)}_${Date.now()}`;
      const spk = form.speaker.value.trim(), tt = form.title.value.trim(), addr = m.address || '';
      const p = { id, titleGU: tt, titleEN: tt, title: tt, category: form.date.value === 'દરરોજ' ? 'DAILY DARS' : 'WEEKLY DARS', date: form.date.value, time: from24(form.time.value).replace(/^0/, ''),
        prayerAfter: form.after.value, dateTime: '', venueGU: m.mosqueNameGU || mName(m), venueEN: m.mosqueNameEN || m.mosqueName || mName(m), venueAddress: addr, address: addr,
        location: '', locationGU: '', mosqueId: mid(m), speakerGU: spk, speakerEN: spk, speaker: spk, speakerRole: '', descriptionGU: '', descriptionEN: '', description: '',
        organizerName: session.name || '', contactNumber: '', audience: '', targetAudience: form.aud.value, image: '', published: true, upcoming: true, live: false, liveToday: false, keyPoints: [] };
      await fsPatch('programs', id, p); (data.programs = data.programs || []).push(p); LS.set('c_programs', { t: Date.now(), d: data.programs });
      toast(lang === 'gu' ? '✓ દર્સ ઉમેર્યો' : '✓ Dars add ho gaya');
    }
    render(false);
  } catch (e) {
    btn.disabled = false; btn.textContent = label; toast(lang === 'gu' ? 'સેવ ન થયું — ઇન્ટરનેટ તપાસો' : 'Save nahi hua — internet check karein');
  }
}
document.addEventListener('submit', e => { if (['jForm', 'eForm', 'dForm'].includes(e.target.id)) { e.preventDefault(); adminSubmit(e.target); } });
const findProg = id => (data.programs || []).find(p => (p.id || p._id) === id);
function cancelSheet(id) {
  const p = findProg(id); if (!p) return; const d = nextDate(p), today = d && dkey(d) === dkey(new Date()), g = lang === 'gu';
  openSheet(`<div class="grab"></div><h3 class="sheet-title">${g ? 'દર્સ કેન્સલ કરો' : 'Dars cancel karein'}</h3><p class="muted" style="margin:0 0 14px">${esc(pick(p.titleGU, p.titleEN))}</p>
    <div style="display:grid;gap:10px">${d ? `<button class="btn prim" data-act="doCancel" data-id="${esc(id)}" data-once="1">${today ? (g ? 'ફક્ત આજે' : 'Sirf aaj') : `${g ? 'ફક્ત' : 'Sirf'} ${d.getDate()}/${d.getMonth() + 1}`}</button>` : ''}
    <button class="btn sec" data-act="doCancel" data-id="${esc(id)}">${g ? 'ફરી ચાલુ કરું ત્યાં સુધી' : 'Jab tak wapas chalu na karun'}</button></div>
    <p class="faint" style="font-size:12.5px;text-align:center;margin:14px 0 0">${g ? 'લોકોને એલાન પણ જશે' : 'Logon ko elaan bhi jayega'}</p>`);
}
async function setCancel(id, mode) { // 'once' | 'stop' | 'restore'
  const p = findProg(id), m = myMasjid(); if (!p || !m) return;
  const today = dkey(new Date()), d = nextDate(p), keep = (p.cancelledDates || []).filter(x => x >= today);
  const upd = mode === 'restore' ? { cancelledDates: [], cancelledFrom: '' } : mode === 'once' ? { cancelledDates: [...new Set([...keep, dkey(d)])].sort(), cancelledFrom: p.cancelledFrom || '' } : { cancelledDates: keep, cancelledFrom: today };
  try {
    await fsPatch('programs', p._id || id, upd, ['cancelledDates', 'cancelledFrom']);
    Object.assign(p, upd); LS.set('c_programs', { t: Date.now(), d: data.programs });
    const tt = p.titleGU || p.titleEN, v = p.venueGU || p.venueEN, on = mode === 'once' && dkey(d) !== today ? `${d.getDate()}/${d.getMonth() + 1}` : '';
    const a = mode === 'restore' ? mAlert(m, `દર્સ ફરી શરૂ: ${tt}`, `Dars phir shuru: ${tt}`, `${v} માં "${tt}" નો દર્સ ફરી શરૂ છે.`, `${v} me "${tt}" ka dars phir se shuru hai.`, 'PROGRAM_ANNOUNCEMENT')
      : mAlert(m, `દર્સ કેન્સલ: ${tt}`, `Dars cancel: ${tt}`, `${v} માં ${mode === 'stop' ? 'હાલ' : on ? on + ' ના રોજ' : 'આજે'} "${tt}" નો દર્સ નહીં થાય.`, `${v} me ${mode === 'stop' ? 'abhi' : on ? on + ' ko' : 'aaj'} "${tt}" ka dars nahi hoga.`, 'PROGRAM_ANNOUNCEMENT');
    await fsPatch('alerts', a.id, a); (data.alerts = data.alerts || []).unshift(a);
    toast(mode === 'restore' ? (lang === 'gu' ? '✓ દર્સ ફરી ચાલુ' : '✓ Dars phir chalu') : (lang === 'gu' ? '✓ દર્સ કેન્સલ થયો' : '✓ Dars cancel ho gaya'));
  } catch { toast(lang === 'gu' ? 'સેવ ન થયું — ઇન્ટરનેટ તપાસો' : 'Save nahi hua — internet check karein'); }
  render(false);
}
async function adminDelete(col, id) {
  if (!confirm(lang === 'gu' ? 'ખરેખર કાઢવું છે?' : 'Pakka hatana hai?')) return;
  try {
    await fsDelete(col, id);
    data[col] = (data[col] || []).filter(x => (x.id || x._id) !== id); LS.set('c_' + col, { t: Date.now(), d: data[col] });
    render(false); toast('✓');
  } catch { toast('Error'); }
}

const TABS = { namaz: namazView, durus: durusView, videos: videosView, books: booksView };
const SUB = { all: allView, elaan: elaanView, hadith: hadithView, admin: adminView };

/* ---------- drawer ---------- */
function renderDrawer() {
  const m = activeMosque(); const nx = m ? nextPrayer(m) : null;
  const unread = (data.alerts || []).filter(a => a.timestamp > LS.get('seenElaan', 0)).length;
  const row = (act, ic, label, on, extra = '') => `<button class="ditem ${on ? 'on' : ''}" ${act}>${ic}<span>${label}</span>${extra}</button>`;
  const grp = (title, rows) => `<div class="dgrp"><div class="dsec">${title}</div><div class="dbox">${rows.join('')}</div></div>`;
  const g = lang === 'gu';
  $('#drawer').innerHTML = `
  <div class="dtop"><img src="icons/logo.png" alt=""><div><b>JAH-Bhuj</b><span>${esc(hijri())}</span></div></div>
  <button class="dnext pressable" data-act="pickMosque"><div><b data-live="dnext">${nx ? pn(slotName(nx)) + ' · ' + fmt12(nx.at % 1440) : ''}</b><span>${esc(m ? mName(m) : '')}</span></div>${I.down}</button>
  ${grp(t('namaz'), [row('data-act="tab" data-tab="namaz"', I.clock, g ? 'આજનો સમય' : 'Aaj ka time', tab === 'namaz' && !sub), row('data-act="sub" data-sub="all"', I.mosque, t('allMasjid'), sub === 'all')])}
  ${grp(g ? 'કુરઆન અને ઇલ્મ' : 'Quran aur ilm', [row('data-act="quran"', I.book, t('quran')), row('data-act="tab" data-tab="books"', I.book, t('books'), tab === 'books' && !sub), row('data-act="sub" data-sub="hadith"', I.hadith, t('hadith'), sub === 'hadith')])}
  ${grp(g ? 'દર્સ અને એલાન' : 'Dars aur elaan', [row('data-act="tab" data-tab="durus"', I.cal, t('durus'), tab === 'durus' && !sub), row('data-act="tab" data-tab="videos"', I.video, t('videos'), tab === 'videos' && !sub),
    row('data-act="sub" data-sub="elaan"', I.bell, t('elaan'), sub === 'elaan', unread ? `<span class="bdg">${unread > 9 ? '9+' : unread}</span>` : '')])}
  ${grp(g ? 'એપ' : 'App', [row('data-act="lang"', I.globe, t('settings'), false, `<span class="dval">${g ? 'ગુજરાતી' : 'English'}</span>`),
    `<a class="ditem" href="https://play.google.com/store/apps/details?id=com.jahbhuj.app" target="_blank" rel="noopener">${I.android}<span>${t('android')}</span></a>`])}
  ${grp(g ? 'એડમિન' : 'Admin', [row(`data-act="${session ? 'sub' : 'login'}" data-sub="admin"`, I.mosque, session ? (g ? 'મારી મસ્જિદ' : 'Meri masjid') : (g ? 'મસ્જિદ ઇન્ચાર્જ લૉગિન' : 'Masjid Incharge login'), sub === 'admin')])}
  <div class="dfoot">JAH-Bhuj · Jamiat Ahle Hadees, Bhuj</div>`;
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  const closeDrawer = () => document.body.classList.remove('drawer-open');
  switch (a) {
    case 'tab': closeDrawer(); setTab(el.dataset.tab); break;
    case 'sub': closeDrawer(); if (el.dataset.sub === 'elaan') LS.set('seenElaan', Date.now()); setTab(tab, el.dataset.sub); break;
    case 'pickMosque': {
      closeDrawer();
      const me = activeMosque();
      openSheet(`<div class="grab"></div><h3 class="sheet-title">${lang === 'gu' ? 'મસ્જિદ પસંદ કરો' : 'Masjid chunein'}</h3>` + mosques().map(m =>
        `<button class="mrow" data-act="setMosque" data-id="${esc(mid(m))}"><img src="${esc(mCover(m))}" loading="lazy" onerror="this.src='icons/hero.jpg'" alt="">
        <div><b>${esc(mName(m))}</b><span>${esc(m.address || '')}</span></div>${me && mid(me) === mid(m) ? `<span class="ck">${I.check}</span>` : ''}</button>`).join(''));
      break;
    }
    case 'setMosque': LS.set('mosque', el.dataset.id); closeSheet(); if (sub === 'all') setTab('namaz'); else render(false); toast('✓ ' + mName(activeMosque())); break;
    case 'day': durusDay = /^\d$/.test(el.dataset.i) ? +el.dataset.i : el.dataset.i; render(false); break;
    case 'aud': durusWomen = el.dataset.w === '1'; render(false); break;
    case 'prog': openProgram(durusList[+el.dataset.i]); break;
    case 'play': playVideo(el.dataset.id); break;
    case 'vf': vFilter = { type: el.dataset.type, value: el.dataset.v }; render(true); window.scrollTo({ top: 0 }); break;
    case 'vclear': vFilter = null; render(true); break;
    case 'bcat': bookCat = el.dataset.k; render(false); break;
    case 'book': { const b = books().find(x => driveId(x) === el.dataset.id); openPdf(el.dataset.id, b ? bTitle(b) : ''); break; }
    case 'quran': closeDrawer(); openPdf(QURAN_ID, t('quran')); break;
    case 'close': closeSheet(); break;
    case 'lang': lang = lang === 'gu' ? 'en' : 'gu'; LS.set('lang', lang); render(false); break;
    case 'login': closeDrawer(); loginSheet(); break;
    case 'logout': if (confirm(lang === 'gu' ? 'લૉગઆઉટ કરવું છે?' : 'Logout karein?')) { session = null; LS.set('incharge', null); setTab(tab); } break;
    case 'atab': adminTab = el.dataset.k; render(false); break;
    case 'delAlert': adminDelete('alerts', el.dataset.id); break;
    case 'cancelProg': cancelSheet(el.dataset.id); break;
    case 'doCancel': closeSheet(); setCancel(el.dataset.id, el.dataset.once ? 'once' : 'stop'); break;
    case 'restore': setCancel(el.dataset.id, 'restore'); break;
    case 'delProg': adminDelete('programs', el.dataset.id); break;
    case 'hideInstall': LS.set('hideInstall', true); el.closest('.install').remove(); break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'bq') {
    bookQuery = e.target.value; const pos = e.target.selectionStart;
    render(false); const inp = $('#bq'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch {} }
  }
});
$('#menuBtn').addEventListener('click', () => {
  if (sub) { setTab(tab); return; }
  if (vFilter && tab === 'videos') { vFilter = null; render(true); return; }
  document.body.classList.add('drawer-open'); history.pushState({ drawer: 1 }, '');
});
$('#drawerScrim').addEventListener('click', () => { document.body.classList.remove('drawer-open'); if (history.state && history.state.drawer) history.back(); });
document.querySelectorAll('#tabbar button').forEach(b => b.addEventListener('click', () => { vFilter = null; setTab(b.dataset.tab); }));
document.querySelectorAll('#langSwitch button').forEach(b => b.addEventListener('click', () => { lang = b.dataset.l; LS.set('lang', lang); document.documentElement.lang = lang; render(false); }));

function afterRender() { tickLive(); }

/* ---------- boot ---------- */
async function boot() {
  document.documentElement.lang = lang;
  setTab(tab);
  const hide = () => $('#splash').classList.add('hide');
  setTimeout(hide, 1100);
  await load('mosques'); rerenderSoft();
  await Promise.all(['programs', 'videos', 'settings', 'books', 'alerts', 'hadiths'].map(c => load(c).then(rerenderSoft)));
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    Promise.all(['mosques', 'programs', 'alerts'].map(c => load(c))).then(() => rerenderSoft());
  }
});
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
boot();
})();
