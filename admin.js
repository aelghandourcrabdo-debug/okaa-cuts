/* OKAA CUTS — لوحة التحكم */
var API_URL = 'https://script.google.com/macros/s/AKfycbwIGM5z0I7k_4EK8jiBJZABQarvT78UxC6f3L0Z5PYCMQb2hOESXvtg0YONk2QahTtL/exec';

var TOKEN_KEY = 'okaa_admin_token';
var state = {
  token: sessionStorage.getItem(TOKEN_KEY) || '',
  data: null,
  services: [],
  barbers: [],
  closedDays: [],
  timeOff: [],
  filter: 'upcoming'
};

/* ---------- helpers ---------- */
function $(s) { return document.querySelector(s); }
function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}
function toast(msg) {
  var t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { t.hidden = true; }, 2600);
}
/* 22/12/2026 أو 2026-12-22 ← 2026-12-22 */
function parseDateInput(txt) {
  var s = String(txt || '').trim();
  if (!s) return '';
  var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return '';
}

/* 1:00 م / 13:00 ← 13:00 (24 ساعة داخليًا) */
function from12(txt) {
  var s = String(txt || '').trim();
  if (!s) return '';
  var m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(ص|م|am|pm)?$/i);
  if (!m) return '';
  var h = Number(m[1]), mi = m[2] ? Number(m[2]) : 0;
  var suf = String(m[3] || '').toLowerCase();
  if (suf === 'م' || suf === 'pm') { if (h < 12) h += 12; }
  else if (suf === 'ص' || suf === 'am') { if (h === 12) h = 0; }
  if (h > 23 || mi > 59) return '';
  return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
}

/* ١٤:٠٠ ← 2:00 م — نفس تنسيق التطبيق */
function time12(hhmm) {
  var p = String(hhmm || '').split(':');
  if (p.length < 2) return String(hhmm || '');
  var h = Number(p[0]), m = Number(p[1]);
  if (isNaN(h) || isNaN(m)) return String(hhmm || '');
  var suffix = h < 12 ? 'ص' : 'م';
  var h12 = h % 12; if (h12 === 0) h12 = 12;
  return h12 + ':' + (m < 10 ? '0' + m : m) + ' ' + suffix;
}

function esc(v) { return v === null || v === undefined ? '' : String(v); }

/* ---------- تذكير واتساب ---------- */
var REMIND_MIN = 15;

/* 21:30 ← 2130 دقيقة من نص الليل */
function hmMin(hm) {
  var p = String(hm || '').split(':');
  if (p.length < 2) return NaN;
  var h = Number(p[0]), m = Number(p[1]);
  if (isNaN(h) || isNaN(m)) return NaN;
  return h * 60 + m;
}

/* رقم اليوم من تاريخ 2026-12-19 */
function dayNum(iso) {
  var p = String(iso || '').split('-');
  if (p.length !== 3) return NaN;
  var d = Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  return isNaN(d) ? NaN : Math.floor(d / 86400000);
}

/* الساعة عند المحل دلوقتي: بنبدأ من وقت السيرفر وبنزوّد اللي عدّى */
function shopClock() {
  var b = state.nowBase;
  if (!b) return null;
  var mins = b.minutes + Math.floor((Date.now() - b.at) / 60000);
  var date = b.date;
  var shift = Math.floor(mins / 1440);
  if (shift > 0) {
    mins -= shift * 1440;
    var p = String(date).split('-');
    var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + shift));
    date = d.toISOString().slice(0, 10);
  }
  return { date: date, minutes: mins };
}

/* دقايق فاضلة على الحجز — سالب يعني الميعاد بدأ */
function minsLeft(b) {
  var c = shopClock();
  if (!c) return null;
  var dn = dayNum(b.date), cn = dayNum(c.date), sm = hmMin(b.start);
  if (isNaN(dn) || isNaN(cn) || isNaN(sm)) return null;
  return (dn - cn) * 1440 + sm - c.minutes;
}

/* 21:30 ← 9:30 مساءً */
function timeMsg(hm) {
  var m = hmMin(hm);
  if (isNaN(m)) return String(hm || '');
  var h = Math.floor(m / 60) % 24, mi = m % 60;
  var h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return h12 + ':' + (mi < 10 ? '0' + mi : mi) + ' ' + (h < 12 ? 'صباحاً' : 'مساءً');
}

/* 01012345678 ← 201012345678 */
function waNumber(phone) {
  var d = String(phone || '').replace(/[^\d]/g, '');
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (d.charAt(0) === '0') d = '20' + d.slice(1);
  else if (d.length === 10 && d.charAt(0) === '1') d = '20' + d;
  return d.length >= 10 ? d : '';
}

function reminderText(b, left) {
  return [
    'أهلاً وسهلاً يا ' + String(b.name || '').trim() + ' 👋',
    'نورت OKAA CUTS',
    '',
    'شكراً إنك حجزت معانا، ومعادك محفوظ باسمك.',
    '',
    'بنفكرك إن معادك النهاردة',
    'الساعة ' + timeMsg(b.start),
    (left < 1 ? 'معادك دلوقتي' : 'وفاضل عليه ' + left + ' دقايق بس'),
    '',
    'نتمنى توصلك بدري شوية عشان نبدأ في ميعادنا من غير تأخير.',
    '',
    'العنوان: محلة زياد، مقابل مسجد الحرمين',
    'التليفون: 01557247177',
    '',
    'مستنينك، ونتمنى تعجبك الخدمة'
  ].join('\n');
}

function reminderUrl(b, left) {
  var num = waNumber(b.phone);
  if (!num) return '';
  return 'https://wa.me/' + num + '?text=' + encodeURIComponent(reminderText(b, left));
}

function reminderBtn(b) {
  if (!waNumber(b.phone)) return null;
  var a = el('a', 'btn-mini rm-btn dim');
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.appendChild(el('span', 'rm-label', 'تذكير'));
  var chip = el('span', 'rm-chip');
  chip.hidden = true;
  a.appendChild(chip);
  a._bk = b;
  a._chip = chip;
  refreshReminder(a);
  return a;
}

function refreshReminder(a) {
  var left = minsLeft(a._bk);
  if (left === null || left < 0) { a.hidden = true; return; }
  a.hidden = false;
  var hot = left <= REMIND_MIN;
  a.classList.toggle('hot', hot);
  a.classList.toggle('dim', !hot);
  a._chip.hidden = !hot;
  a._chip.textContent = left < 1 ? 'دلوقتي' : left + ' د';
  a.href = reminderUrl(a._bk, left);
  a.setAttribute('aria-label', 'تذكير واتساب لـ ' + String(a._bk.name || '') + ' الساعة ' + timeMsg(a._bk.start));
}

function refreshReminders() {
  var list = document.querySelectorAll('.rm-btn');
  for (var i = 0; i < list.length; i++) refreshReminder(list[i]);
}

function api(action, params, timeoutMs) {
  return new Promise(function (resolve, reject) {
    if (!API_URL || API_URL.indexOf('PASTE_') === 0) {
      reject(new Error('no-api'));
      return;
    }
    var cb = 'okaaCb' + Math.random().toString(36).slice(2);
    var s = document.createElement('script');
    var done = false;
    var timer = setTimeout(function () { cleanup(); reject(new Error('timeout')); }, timeoutMs || 20000);
    function cleanup() {
      clearTimeout(timer);
      try { delete window[cb]; } catch (e) { window[cb] = undefined; }
      if (s.parentNode) s.parentNode.removeChild(s);
    }
    window[cb] = function (data) { done = true; cleanup(); resolve(data); };
    s.onerror = function () { if (!done) { cleanup(); reject(new Error('net')); } };
    var q = ['action=' + encodeURIComponent(action), 'callback=' + cb];
    Object.keys(params || {}).forEach(function (k) {
      if (params[k] === undefined || params[k] === null) return;
      q.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
    });
    s.src = API_URL + (API_URL.indexOf('?') >= 0 ? '&' : '?') + q.join('&');
    document.body.appendChild(s);
  });
}

/* ---------- auth ---------- */
function showApp() {
  $('#a-login').hidden = true;
  $('#a-app').hidden = false;
  $('#btn-logout').hidden = false;
  window.scrollTo(0, 0);
}
function showLogin() {
  state.token = '';
  sessionStorage.removeItem(TOKEN_KEY);
  $('#a-app').hidden = true;
  $('#btn-logout').hidden = true;
  $('#a-login').hidden = false;
  $('#a-setup').hidden = true;
  $('#a-login-inner').hidden = false;
  $('#pin').value = '';
  $('#login-error').hidden = true;
}

/* أول مرة: مفيش PIN متعيّن — صاحب المحل يحدده بنفسه */
function showSetup() {
  state.token = '';
  sessionStorage.removeItem(TOKEN_KEY);
  $('#a-app').hidden = true;
  $('#btn-logout').hidden = true;
  $('#a-login').hidden = false;
  $('#a-setup').hidden = false;
  $('#a-login-inner').hidden = true;
  $('#pin-new').value = '';
  $('#pin-confirm').value = '';
  $('#setup-error').hidden = true;
  window.scrollTo(0, 0);
}

function setupPin(ev) {
  ev.preventDefault();
  var pin = ($('#pin-new').value || '').trim();
  var pin2 = ($('#pin-confirm').value || '').trim();
  var err = $('#setup-error');
  err.hidden = true;
  if (!/^\d{6,8}$/.test(pin)) { err.textContent = 'الـ PIN لازم يكون ٦ لـ ٨ أرقام'; err.hidden = false; return; }
  if (pin !== pin2) { err.textContent = 'الرقمين مش زي بعض، اكتبهم تاني'; err.hidden = false; return; }
  var btn = $('#btn-setup');
  btn.disabled = true; btn.textContent = 'بنحفظ…';
  api('adminSetupPin', { pin: pin, pin2: pin2 }, 20000).then(function (res) {
    btn.disabled = false; btn.textContent = 'حفظ الـ PIN والدخول';
    if (!res || !res.ok) {
      if (res && res.code === 'already_set') { showLogin(); toast('الـ PIN متعيّن خلاص، اكتبه'); return; }
      err.textContent = (res && res.message) || 'مش عارفين نحفظ الـ PIN، جرّب تاني';
      err.hidden = false;
      return;
    }
    state.token = res.token;
    sessionStorage.setItem(TOKEN_KEY, res.token);
    applyData(res.data);
    showApp();
    toast('الـ PIN اتحفظ ✓');
  }).catch(function () {
    btn.disabled = false; btn.textContent = 'حفظ الـ PIN والدخول';
    err.textContent = 'مفيش اتصال بالسيرفر، جرّب تاني';
    err.hidden = false;
  });
}

function login(ev) {
  ev.preventDefault();
  var pin = ($('#pin').value || '').trim();
  var err = $('#login-error');
  err.hidden = true;
  if (!/^\d{4,8}$/.test(pin)) { err.textContent = 'الـ PIN 4 لـ 8 أرقام'; err.hidden = false; return; }
  var btn = $('#btn-login');
  btn.disabled = true; btn.textContent = 'بندخل…';
  api('adminLogin', { pin: pin }, 20000).then(function (res) {
    btn.disabled = false; btn.textContent = 'دخول';
    if (!res || !res.ok) {
      if (res && res.code === 'needs_setup') { showSetup(); return; }
      err.textContent = (res && res.message) || 'مش عارفين ندخلك، جرّب تاني';
      err.hidden = false;
      return;
    }
    state.token = res.token;
    sessionStorage.setItem(TOKEN_KEY, res.token);
    applyData(res.data);
    showApp();
    if (res.must_change_pin) {
      openTab('pin');
      var st = $('#pin-state');
      st.className = 'save-state err';
      st.textContent = 'لازم تغيّر الـ PIN الأول: ' + (res.pin_note || '٦ أرقام على الأقل') + ' — اكتبه تحت واحفظ';
    }
  }).catch(function () {
    btn.disabled = false; btn.textContent = 'دخول';
    err.textContent = 'مفيش اتصال بالسيرفر، جرّب تاني';
    err.hidden = false;
  });
}

function openTab(name) {
  var t = document.querySelector('.tab[data-tab="' + name + '"]');
  if (!t) return;
  document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x === t); });
  $('#pane-bookings').hidden = name !== 'bookings';
  $('#pane-services').hidden = name !== 'services';
  $('#pane-shop').hidden = name !== 'shop';
  $('#pane-timeoff').hidden = name !== 'timeoff';
  $('#pane-pin').hidden = name !== 'pin';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function handleAuth(res) {
  if (res && res.code === 'needs_setup') { showSetup(); return true; }
  if (res && res.code === 'auth') { showLogin(); toast('الجلسة خلصت، اكتب الـ PIN تاني'); return true; }
  return false;
}

/* ---------- data ---------- */
function applyData(d) {
  if (!d) return;
  state.data = d;
  /* وقت السيرفر عند لحظة التحميل — الأساس اللي بنحسب منه الدقايق الفاضلة */
  state.nowBase = { date: d.today, minutes: Number(d.now_minutes) || 0, at: Date.now() };
  state.services = (d.services || []).map(function (s) {
    return { name: s.name, name_en: s.name_en || '', minutes: s.minutes, price: s.price,
             desc: s.desc, desc_en: s.desc_en || '', hidden: !!s.hidden };
  });
  state.barbers = (d.barbers || []).map(function (b) {
    return { name: b.name, name_en: b.name_en || '', whatsapp: b.whatsapp, open: b.open || '', close: b.close || '' };
  });
  state.closedDays = (d.closed_days || []).slice();
  state.timeOff = (d.time_off || []).slice();
  renderBookings();
  renderServices();
  renderShop();
  renderClosedDays();
  renderTimeOff();
}

function loadData() {
  return api('adminData', { token: state.token }, 20000).then(function (res) {
    if (handleAuth(res)) return;
    if (!res || !res.ok) { toast((res && res.message) || 'مش عارفين نجيب البيانات'); return; }
    applyData(res.data);
  }).catch(function () { toast('مفيش اتصال بالسيرفر'); });
}

/* ---------- الحجوزات ---------- */
function renderBookings() {
  var box = $('#bookings-list');
  box.innerHTML = '';
  var all = (state.data && state.data.bookings) || [];
  var today = state.data ? state.data.today : '';
  var list = all.filter(function (b) {
    if (state.filter === 'today') return b.date === today && b.status !== 'ملغي';
    if (state.filter === 'cancelled') return b.status === 'ملغي';
    return b.date >= today && b.status !== 'ملغي';
  });
  if (!list.length) {
    box.appendChild(el('p', 'empty', 'مفيش حجوزات هنا'));
    return;
  }
  list.forEach(function (b) {
    var card = el('div', 'bk' + (b.status === 'ملغي' ? ' cancelled' : ''));
    var top = el('div', 'bk-top');
    top.appendChild(el('span', 'bk-time', esc(b.start_label)));
    top.appendChild(el('span', 'bk-day', esc(b.day_label)));
    var tag = el('span', 'bk-tag' + (b.status === 'ملغي' ? ' off' : ''), esc(b.status));
    top.appendChild(tag);
    card.appendChild(top);
    card.appendChild(el('p', 'bk-name', esc(b.name)));
    var meta = el('p', 'bk-meta');
    meta.innerHTML = '';
    meta.appendChild(document.createTextNode(esc(b.barber) + ' — ' + esc(b.service) + ' (' + esc(b.minutes) + ' د)'));
    meta.appendChild(document.createElement('br'));
    var wa = el('a', '', esc(b.phone));
    wa.href = 'tel:' + esc(b.phone);
    meta.appendChild(wa);
    meta.appendChild(document.createTextNode(' · كود ' + esc(b.code)));
    card.appendChild(meta);
    if (b.status !== 'ملغي') {
      var actions = el('div', 'bk-actions');
      var cancelBtn = el('button', 'btn-mini', 'إلغاء الحجز');
      cancelBtn.type = 'button';
      cancelBtn.addEventListener('click', function () { cancelBooking(b.code, cancelBtn); });
      actions.appendChild(cancelBtn);
      var rm = reminderBtn(b);
      if (rm) actions.appendChild(rm);
      card.appendChild(actions);
    }
    box.appendChild(card);
  });
}

function cancelBooking(code, btn) {
  if (!confirm('تلغي الحجز ' + code + '؟ الميعاد هيرجع فاضي للناس.')) return;
  btn.disabled = true;
  btn.textContent = 'بنلغي…';
  api('adminCancel', { token: state.token, code: code }, 20000).then(function (res) {
    if (handleAuth(res)) return;
    if (!res || !res.ok) { toast((res && res.message) || 'مش عارفين نلغي'); btn.disabled = false; btn.textContent = 'إلغاء الحجز'; return; }
    toast(res.message || 'اتلغى');
    applyData(res.data);
  }).catch(function () { toast('مفيش اتصال'); btn.disabled = false; btn.textContent = 'إلغاء الحجز'; });
}

/* ---------- الخدمات ---------- */
function renderServices() {
  var box = $('#services-edit');
  box.innerHTML = '';
  state.services.forEach(function (s, i) {
    var card = el('div', 'svc' + (s.hidden ? ' off' : ''));

    var head = el('div', 'svc-head');
    head.appendChild(el('span', 'svc-idx', String(i + 1)));
    var name = el('input');
    name.type = 'text';
    name.value = s.name;
    name.placeholder = 'اسم الخدمة';
    name.addEventListener('input', function () { s.name = name.value; });
    head.appendChild(name);
    card.appendChild(head);

    var fNameEn = el('label', 'field');
    fNameEn.appendChild(el('span', '', 'الاسم بالإنجليزي (اختياري)'));
    var nameEn = el('input');
    nameEn.type = 'text';
    nameEn.value = s.name_en || '';
    nameEn.placeholder = 'Haircut';
    nameEn.addEventListener('input', function () { s.name_en = nameEn.value; });
    fNameEn.appendChild(nameEn);
    card.appendChild(fNameEn);

    var row = el('div', 'row2');
    var fMin = el('label', 'field');
    fMin.appendChild(el('span', '', 'المدة (دقيقة)'));
    var min = el('input');
    min.type = 'tel'; min.inputMode = 'numeric'; min.value = s.minutes;
    min.addEventListener('input', function () { s.minutes = Number(min.value.replace(/[^\d]/g, '')) || 0; });
    fMin.appendChild(min);
    row.appendChild(fMin);

    var fPrice = el('label', 'field');
    fPrice.appendChild(el('span', '', 'السعر (جنيه)'));
    var price = el('input');
    price.type = 'tel'; price.inputMode = 'numeric';
    price.value = (s.price === null || s.price === undefined) ? '' : s.price;
    price.placeholder = 'فاضي = عند الحجز';
    price.addEventListener('input', function () {
      var v = price.value.replace(/[^\d]/g, '');
      s.price = v === '' ? null : Number(v);
    });
    fPrice.appendChild(price);
    row.appendChild(fPrice);
    card.appendChild(row);

    var fDesc = el('label', 'field');
    fDesc.appendChild(el('span', '', 'الوصف (بيظهر للعميل)'));
    var desc = el('textarea');
    desc.value = s.desc || '';
    desc.placeholder = 'اختياري — سيبها فاضية لو مش عايز وصف';
    desc.addEventListener('input', function () { s.desc = desc.value; });
    fDesc.appendChild(desc);
    card.appendChild(fDesc);

    var fDescEn = el('label', 'field');
    fDescEn.appendChild(el('span', '', 'الوصف بالإنجليزي (اختياري)'));
    var descEn = el('textarea');
    descEn.value = s.desc_en || '';
    descEn.placeholder = 'Optional — English description shown to the customer';
    descEn.addEventListener('input', function () { s.desc_en = descEn.value; });
    fDescEn.appendChild(descEn);
    card.appendChild(fDescEn);

    var foot = el('div', 'svc-foot');
    var up = el('button', 'btn-mini', '▲');
    up.type = 'button';
    up.title = 'اطلع';
    up.addEventListener('click', function () { move(i, -1); });
    var down = el('button', 'btn-mini', '▼');
    down.type = 'button';
    down.title = 'انزل';
    down.addEventListener('click', function () { move(i, 1); });
    var del = el('button', 'btn-mini', 'مسح');
    del.type = 'button';
    del.addEventListener('click', function () {
      if (!confirm('تمسح «' + s.name + '» من المنيو؟')) return;
      state.services.splice(i, 1);
      renderServices();
    });
    var lbl = el('label', 'toggle');
    var chk = el('input');
    chk.type = 'checkbox';
    chk.checked = !s.hidden;
    chk.addEventListener('change', function () { s.hidden = !chk.checked; card.classList.toggle('off', s.hidden); });
    lbl.appendChild(chk);
    lbl.appendChild(document.createTextNode('ظاهر للعميل'));

    foot.appendChild(up);
    foot.appendChild(down);
    foot.appendChild(del);
    var sp = el('span', 'spacer');
    foot.appendChild(sp);
    foot.appendChild(lbl);
    card.appendChild(foot);

    box.appendChild(card);
  });
}

function move(i, dir) {
  var j = i + dir;
  if (j < 0 || j >= state.services.length) return;
  var t = state.services[i];
  state.services[i] = state.services[j];
  state.services[j] = t;
  renderServices();
}

function saveServices() {
  var btn = $('#btn-save-services');
  var out = $('#services-state');
  out.className = 'save-state';
  out.textContent = '';
  for (var i = 0; i < state.services.length; i++) {
    var s = state.services[i];
    if (!String(s.name || '').trim()) { out.className = 'save-state err'; out.textContent = 'فيه خدمة من غير اسم'; return; }
    if (!(Number(s.minutes) > 0)) { out.className = 'save-state err'; out.textContent = 'مدة «' + s.name + '» لازم تكون أكبر من صفر'; return; }
  }
  btn.disabled = true; btn.textContent = 'بنحفظ…';
  api('adminSaveServices', { token: state.token, services: JSON.stringify(state.services) }, 25000).then(function (res) {
    btn.disabled = false; btn.textContent = 'حفظ الخدمات';
    if (handleAuth(res)) return;
    if (!res || !res.ok) { out.className = 'save-state err'; out.textContent = (res && res.message) || 'مش عارفين نحفظ'; return; }
    applyData(res.data);
    out.textContent = 'اتحفظ ✓ العميل هيشوفه أول ما يفتح التطبيق';
  }).catch(function () {
    btn.disabled = false; btn.textContent = 'حفظ الخدمات';
    out.className = 'save-state err'; out.textContent = 'مفيش اتصال بالسيرفر';
  });
}

/* ---------- المواعيد ---------- */
function renderShop() {
  var d = state.data;
  if (!d) return;
  $('#f-shop').value = d.shop || '';
  $('#f-shop-wa').value = d.shop_whatsapp || '';
  $('#f-open').value = time12(d.open || '');
  $('#f-close').value = time12(d.close || '');
  $('#f-slot').value = d.slot_minutes || '';
  $('#f-days').value = d.days_ahead || '';

  var box = $('#barbers-edit');
  box.innerHTML = '';
  state.barbers.forEach(function (b, i) {
    var card = el('div', 'svc');
    var head = el('div', 'svc-head');
    head.appendChild(el('span', 'svc-idx', String(i + 1)));
    var name = el('input');
    name.type = 'text'; name.value = b.name; name.placeholder = 'اسم الحلاق';
    name.addEventListener('input', function () { b.name = name.value; });
    head.appendChild(name);
    card.appendChild(head);

    var fNameEnB = el('label', 'field');
    fNameEnB.appendChild(el('span', '', 'الاسم بالإنجليزي (يظهر في الوضع الإنجليزي)'));
    var nameEnB = el('input');
    nameEnB.type = 'text';
    nameEnB.value = b.name_en || '';
    nameEnB.placeholder = 'Ahmed';
    nameEnB.addEventListener('input', function () { b.name_en = nameEnB.value; });
    fNameEnB.appendChild(nameEnB);
    card.appendChild(fNameEnB);

    var fWa = el('label', 'field');
    fWa.appendChild(el('span', '', 'رقم واتساب (دولي من غير +)'));
    var wa = el('input');
    wa.type = 'tel'; wa.inputMode = 'tel'; wa.value = b.whatsapp || ''; wa.placeholder = '201557247177';
    wa.addEventListener('input', function () { b.whatsapp = wa.value.replace(/[^\d]/g, ''); });
    fWa.appendChild(wa);
    card.appendChild(fWa);

    var row = el('div', 'row2');
    var fO = el('label', 'field');
    fO.appendChild(el('span', '', 'من (اختياري)'));
    var op = el('input');
    op.type = 'text'; op.value = time12(b.open || ''); op.placeholder = '1:00 م';
    op.addEventListener('input', function () { b.open = op.value; });
    fO.appendChild(op);
    row.appendChild(fO);

    var fC = el('label', 'field');
    fC.appendChild(el('span', '', 'إلى (اختياري)'));
    var cl = el('input');
    cl.type = 'text'; cl.value = time12(b.close || ''); cl.placeholder = '1:00 ص';
    cl.addEventListener('input', function () { b.close = cl.value; });
    fC.appendChild(cl);
    row.appendChild(fC);
    card.appendChild(row);

    box.appendChild(card);
  });
}

function saveShop() {
  var btn = $('#btn-save-shop');
  var out = $('#shop-state');
  out.className = 'save-state';
  out.textContent = '';
  var open24 = from12($('#f-open').value);
  var close24 = from12($('#f-close').value);
  if (!open24 || !close24) {
    out.className = 'save-state err';
    out.textContent = 'وقت الفتح والإغلاق بصيغة 1:00 م أو 13:00';
    return;
  }
  var barbersOut = state.barbers.map(function (b) {
    return { name: b.name, whatsapp: b.whatsapp, open: from12(b.open), close: from12(b.close) };
  });
  for (var bi = 0; bi < barbersOut.length; bi++) {
    if ((state.barbers[bi].open && !barbersOut[bi].open) || (state.barbers[bi].close && !barbersOut[bi].close)) {
      out.className = 'save-state err';
      out.textContent = 'مواعيد ' + state.barbers[bi].name + ' مش مفهومة — اكتبها زي 1:00 م أو سيبها فاضية';
      return;
    }
  }
  var payload = {
    token: state.token,
    shop: $('#f-shop').value,
    shop_whatsapp: $('#f-shop-wa').value,
    open: open24,
    close: close24,
    slot_minutes: $('#f-slot').value,
    days_ahead: $('#f-days').value,
    closed_days: state.closedDays.join(','),
    barbers: JSON.stringify(barbersOut)
  };
  btn.disabled = true; btn.textContent = 'بنحفظ…';
  api('adminSaveShop', payload, 25000).then(function (res) {
    btn.disabled = false; btn.textContent = 'حفظ المواعيد';
    if (handleAuth(res)) return;
    if (!res || !res.ok) { out.className = 'save-state err'; out.textContent = (res && res.message) || 'مش عارفين نحفظ'; return; }
    applyData(res.data);
    out.textContent = 'اتحفظ ✓';
  }).catch(function () {
    btn.disabled = false; btn.textContent = 'حفظ المواعيد';
    out.className = 'save-state err'; out.textContent = 'مفيش اتصال بالسيرفر';
  });
}

/* ---------- أيام الإغلاق ---------- */
var DAY_NAMES = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function renderClosedDays() {
  var box = $('#closed-days');
  if (!box) return;
  box.innerHTML = '';
  for (var i = 0; i < 7; i++) {
    (function (day) {
      var lbl = el('label', 'day-chip' + (state.closedDays.indexOf(day) >= 0 ? ' on' : ''));
      var chk = el('input');
      chk.type = 'checkbox';
      chk.checked = state.closedDays.indexOf(day) >= 0;
      chk.addEventListener('change', function () {
        var at = state.closedDays.indexOf(day);
        if (chk.checked && at < 0) state.closedDays.push(day);
        if (!chk.checked && at >= 0) state.closedDays.splice(at, 1);
        lbl.classList.toggle('on', chk.checked);
      });
      lbl.appendChild(chk);
      lbl.appendChild(document.createTextNode(DAY_NAMES[day]));
      box.appendChild(lbl);
    })(i);
  }
}

/* ---------- الإجازات ---------- */
function renderTimeOff() {
  var box = $('#to-list');
  if (!box) return;
  box.innerHTML = '';
  var list = state.timeOff || [];
  if (!list.length) { box.appendChild(el('p', 'empty', 'مفيش إجازات مسجلة')); }
  list.forEach(function (t) {
    var card = el('div', 'bk to-row');
    var top = el('div', 'bk-top');
    top.appendChild(el('span', 'bk-time', time12(t.from) + ' — ' + time12(t.to)));
    top.appendChild(el('span', 'bk-tag', 'إجازة'));
    card.appendChild(top);
    card.appendChild(el('p', 'bk-name', t.barber + (t.note ? ' — ' + t.note : '')));
    card.appendChild(el('p', 'bk-meta', t.day_label + ' · كود ' + t.id));
    var actions = el('div', 'bk-actions');
    var del = el('button', 'btn-mini', 'شيل الإجازة');
    del.type = 'button';
    del.addEventListener('click', function () { deleteTimeOff(t.id, del); });
    actions.appendChild(del);
    card.appendChild(actions);
    box.appendChild(card);
  });

  var sel = $('#to-barber');
  if (sel && sel.options.length !== state.barbers.length) {
    sel.innerHTML = '';
    state.barbers.forEach(function (b) { sel.appendChild(new Option(b.name, b.name)); });
  }
}

function addTimeOff() {
  var out = $('#to-state');
  out.className = 'save-state';
  out.textContent = '';
  var dateISO = parseDateInput($('#to-date').value);
  var from24 = from12($('#to-from').value);
  var to24 = from12($('#to-to').value);
  if (!dateISO) { out.className = 'save-state err'; out.textContent = 'اكتب التاريخ زي 22/12/2026'; return; }
  if (!from24 || !to24) {
    out.className = 'save-state err'; out.textContent = 'اكتب الساعة زي 2:00 م'; return;
  }
  var payload = {
    token: state.token,
    barber: $('#to-barber').value,
    date: dateISO,
    from: from24,
    to: to24,
    note: $('#to-note').value.trim()
  };
  var btn = $('#btn-add-to');
  btn.disabled = true; btn.textContent = 'بنضيف…';
  api('adminAddTimeOff', payload, 25000).then(function (res) {
    btn.disabled = false; btn.textContent = 'أضف الإجازة';
    if (handleAuth(res)) return;
    if (!res || !res.ok) { out.className = 'save-state err'; out.textContent = (res && res.message) || 'مش عارفين نضيف'; return; }
    applyData(res.data);
    $('#to-note').value = '';
    out.textContent = 'اتسجلت ✓ اختفت من العميل على طول';
  }).catch(function () {
    btn.disabled = false; btn.textContent = 'أضف الإجازة';
    out.className = 'save-state err'; out.textContent = 'مفيش اتصال بالسيرفر';
  });
}

function deleteTimeOff(id, btn) {
  if (!confirm('تشيل الإجازة ' + id + '؟ الساعة هترجع تظهر للعميل.')) return;
  btn.disabled = true; btn.textContent = 'بنشيل…';
  api('adminDeleteTimeOff', { token: state.token, id: id }, 25000).then(function (res) {
    if (handleAuth(res)) return;
    if (!res || !res.ok) { toast((res && res.message) || 'مش عارفين نشيل'); btn.disabled = false; btn.textContent = 'شيل الإجازة'; return; }
    toast(res.message || 'اتشالت');
    applyData(res.data);
  }).catch(function () { toast('مفيش اتصال'); btn.disabled = false; btn.textContent = 'شيل الإجازة'; });
}

/* ---------- PIN ---------- */
function savePin() {
  var out = $('#pin-state');
  out.className = 'save-state';
  out.textContent = '';
  var oldPin = $('#f-old-pin').value.trim();
  var newPin = $('#f-new-pin').value.trim();
  if (!/^\d{6,8}$/.test(newPin)) { out.className = 'save-state err'; out.textContent = 'الـ PIN الجديد ٦ لـ ٨ أرقام'; return; }
  var btn = $('#btn-save-pin');
  btn.disabled = true; btn.textContent = 'بنغيّر…';
  api('adminChangePin', { token: state.token, old_pin: oldPin, new_pin: newPin }, 20000).then(function (res) {
    btn.disabled = false; btn.textContent = 'تغيير الـ PIN';
    if (handleAuth(res)) return;
    if (!res || !res.ok) { out.className = 'save-state err'; out.textContent = (res && res.message) || 'مش عارفين نغيّر'; return; }
    $('#f-old-pin').value = '';
    $('#f-new-pin').value = '';
    out.textContent = 'اتغير ✓ استخدمه المرة الجاية';
  }).catch(function () {
    btn.disabled = false; btn.textContent = 'تغيير الـ PIN';
    out.className = 'save-state err'; out.textContent = 'مفيش اتصال بالسيرفر';
  });
}

/* ---------- wiring ---------- */
function bind() {
  $('#login-form').addEventListener('submit', login);
  $('#setup-form').addEventListener('submit', setupPin);
  $('#btn-logout').addEventListener('click', showLogin);
  $('#btn-refresh').addEventListener('click', function () { loadData(); toast('بنحدّث…'); });
  $('#btn-add-service').addEventListener('click', function () {
    state.services.push({ name: '', name_en: '', minutes: 30, price: null, desc: '', desc_en: '', hidden: false });
    renderServices();
    var box = $('#services-edit');
    var last = box.lastElementChild;
    if (last) { var inp = last.querySelector('input'); if (inp) inp.focus(); }
  });
  $('#btn-save-services').addEventListener('click', saveServices);
  $('#btn-save-shop').addEventListener('click', saveShop);
  $('#btn-save-pin').addEventListener('click', savePin);
  $('#btn-add-to').addEventListener('click', addTimeOff);

  $('#tabs').addEventListener('click', function (e) {
    var t = e.target.closest('.tab');
    if (!t) return;
    document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x === t); });
    var name = t.getAttribute('data-tab');
    $('#pane-bookings').hidden = name !== 'bookings';
    $('#pane-services').hidden = name !== 'services';
    $('#pane-shop').hidden = name !== 'shop';
    $('#pane-timeoff').hidden = name !== 'timeoff';
    $('#pane-pin').hidden = name !== 'pin';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* اللينك بيتجدد عند الضغط عشان الدقايق تبقى صح، وكل 20 ثانية عشان الزرار يبان في آخره */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('.rm-btn') : null;
    if (!a || !a._bk) return;
    var left = minsLeft(a._bk);
    a.href = reminderUrl(a._bk, left < 0 ? 0 : left);
  }, true);
  setInterval(refreshReminders, 20000);

  $('#bookings-filter').addEventListener('click', function (e) {
    var b = e.target.closest('.seg-btn');
    if (!b) return;
    document.querySelectorAll('.seg-btn').forEach(function (x) { x.classList.toggle('on', x === b); });
    state.filter = b.getAttribute('data-f');
    renderBookings();
  });
}

bind();

/* لو مفيش PIN متعيّن، السيرفر بيقول لنا نعرض شاشة «حدد الـ PIN بتاعك» */
function boot() {
  if (!state.token) { showLogin(); checkPinStatus(); return; }
  api('adminData', { token: state.token }, 20000).then(function (res) {
    if (res && res.ok) { applyData(res.data); showApp(); return; }
    if (res && res.code === 'needs_setup') { showSetup(); return; }
    showLogin(); checkPinStatus();
  }).catch(function () { showLogin(); });
}

function checkPinStatus() {
  api('adminPinStatus', {}, 15000).then(function (res) {
    if (res && res.ok && res.needs_setup) showSetup();
  }).catch(function () {});
}

boot();
