/* OKAA — booking app
   كل حاجة بتتكلم مع Apps Script Web App عن طريق JSONP
   (Apps Script مابيبعتش CORS headers، فالـ JSONP هو الطريق اللي بيشتغل من صفحة static). */

var API_URL = 'https://script.google.com/macros/s/AKfycbwIGM5z0I7k_4EK8jiBJZABQarvT78UxC6f3L0Z5PYCMQb2hOESXvtg0YONk2QahTtL/exec';

const CFG_KEY = 'okaa.config.v1';

const state = {
  cfg: null,
  barber: null,
  services: [],
  date: null,
  slots: [],
  start: null,
  booking: null
};

/* ---------------- transport ---------------- */

function api(action, params, timeoutMs) {
  return new Promise(function (resolve, reject) {
    var cb = 'okaa_cb_' + Math.random().toString(36).slice(2);
    var s = document.createElement('script');
    var done = false;
    var timer = setTimeout(function () {
      if (!done) { done = true; cleanup(); reject(new Error('timeout')); }
    }, timeoutMs || 20000);

    function cleanup() {
      clearTimeout(timer);
      try { delete window[cb]; } catch (e) { window[cb] = undefined; }
      if (s.parentNode) s.parentNode.removeChild(s);
    }

    window[cb] = function (data) { done = true; cleanup(); resolve(data); };
    s.onerror = function () {
      if (!done) { done = true; cleanup(); reject(new Error('network')); }
    };

    var q = new URLSearchParams();
    q.set('action', action);
    q.set('callback', cb);
    q.set('_', String(Date.now()));
    Object.keys(params || {}).forEach(function (k) {
      if (params[k] !== undefined && params[k] !== null) q.set(k, String(params[k]));
    });

    s.src = API_URL + (API_URL.indexOf('?') >= 0 ? '&' : '?') + q.toString();
    document.head.appendChild(s);
  });
}

/* ---------------- helpers ---------------- */

function $(sel) { return document.querySelector(sel); }
function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
function show(id) {
  var n = $(id);
  // كل خطوة لوحدها على الشاشة — اخفي الباقي قبل ما نعرض الخطوة الجديدة
  var steps = document.querySelectorAll('section.step');
  for (var i = 0; i < steps.length; i++) {
    if (steps[i] !== n) steps[i].hidden = true;
  }
  n.hidden = false;
  n.classList.remove('in');
  void n.offsetWidth;          // restart the step transition
  n.classList.add('in');
  var step = n.getAttribute('data-step');
  updateStepper(step ? Number(step) : 0);
}

/* مؤشر الخطوات: بيوضح للعميل هو فين */
function updateStepper(current) {
  var bar = $('#stepper');
  if (!current) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.querySelectorAll('i').forEach(function (dot) {
    var i = Number(dot.getAttribute('data-i'));
    dot.classList.toggle('done', i < current);
    dot.classList.toggle('now', i === current);
  });
}
function hide(id) { $(id).hidden = true; }

function toast(msg) {
  var t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { t.hidden = true; }, 3200);
}

function pad(n) { return (n < 10 ? '0' : '') + n; }

/* هل اليوم مقفول؟ (أيام الإغلاق بتيجي من السيرفر) */
function isClosedDate(ds) {
  if (!state.cfg || !state.cfg.closed_days) return false;
  var p = String(ds).split('-');
  if (p.length !== 3) return false;
  var wd = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0).getDay();
  return state.cfg.closed_days.indexOf(wd) >= 0;
}

/* أول يوم مفتوح من النهارده */
function firstOpenDate() {
  var today = state.cfg ? state.cfg.today : null;
  if (!today) return today;
  var d = parseDate(today);
  for (var i = 0; i < 14; i++) {
    var ds = dateStr(new Date(d.getTime() + i * 86400000));
    if (!isClosedDate(ds)) return ds;
  }
  return today;
}

function dateStr(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function parseDate(s) {
  var p = s.split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

var WEEKDAYS_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
var WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var WEEKDAYS = WEEKDAYS_AR.slice();
var MONTHS = MONTHS_AR.slice();
function syncLangArrays() {
  var en = (typeof okEn === 'function') && okEn();
  WEEKDAYS = en ? WEEKDAYS_EN : WEEKDAYS_AR;
  MONTHS = en ? MONTHS_EN : MONTHS_AR;
}

function dayLabel(s) {
  var d = parseDate(s);
  var en = (typeof okEn === 'function') && okEn();
  return en
    ? WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear()
    : WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}

function waNumber(raw) {
  var n = String(raw || '').replace(/[^\d]/g, '');
  return /^\d{8,15}$/.test(n) ? n : '';
}

/* ---------------- config ---------------- */

function cachedConfig() {
  try {
    var raw = localStorage.getItem(CFG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function saveConfig(cfg) {
  try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
}

function loadConfig() {
  return api('config', {}, 15000).then(function (res) {
    if (!res || !res.ok) throw new Error('bad config');
    saveConfig(res);
    return res;
  });
}

/* ---------------- rendering ---------------- */

/* ---------------- الظهور التدريجي مع السكرول ---------------- */
var __io = null;
var __reduced = false;
try { __reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

function io_() {
  if (__io || !('IntersectionObserver' in window)) return __io;
  __io = new IntersectionObserver(function (entries) {
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].isIntersecting) {
        entries[i].target.classList.add('in');
        __io.unobserve(entries[i].target);
      }
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.01 });
  return __io;
}

/* يجهّز عناصر قائمة للظهور المتتابع (مرة واحدة لكل عنصر) */
function armReveal(nodes, maxStagger) {
  if (!nodes || !nodes.length) return;
  if (__reduced) return;
  var io = io_();
  if (!io) return;
  var cap = maxStagger || 8;
  for (var i = 0; i < nodes.length; i++) {
    var n = nodes[i];
    if (n.classList.contains('reveal')) continue;
    n.classList.add('reveal');
    n.style.setProperty('--i', String(Math.min(i, cap)));
    io.observe(n);
  }
}

function childrenOf(sel) {
  var box = $(sel);
  return box ? Array.prototype.slice.call(box.children) : [];
}

function renderBarbers() {
  var box = $('#barbers');
  box.innerHTML = '';
  box.className = 'cards two';
  state.cfg.barbers.forEach(function (b) {
    var btn = el('button', 'card');
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(!!state.barber && state.barber.id === b.id));
    var shown = nameByLang(b.name, b.name_en);
    var av = el('span', 'avatar', shown.slice(0, 1));
    var main = el('span', 'card-main');
    main.appendChild(el('span', 'card-title', shown));
    main.appendChild(el('span', 'card-sub', 'حلاق'));
    btn.appendChild(av);
    btn.appendChild(main);
    btn.addEventListener('click', function () { pickBarber(b); });
    box.appendChild(btn);
  });
  armReveal(Array.prototype.slice.call(box.children));
}

function pickedIndex(id) {
  for (var i = 0; i < state.services.length; i++) if (state.services[i].id === id) return i;
  return -1;
}
function selMinutes() {
  var t = 0;
  for (var i = 0; i < state.services.length; i++) t += Number(state.services[i].minutes) || 0;
  return t;
}
function selPrice() {
  var sum = 0;
  for (var i = 0; i < state.services.length; i++) {
    var p = state.services[i].price;
    if (p === null || p === undefined || Number(p) <= 0) return null;
    sum += Number(p);
  }
  return sum > 0 ? sum : null;
}
/* اسم الحلاق بالإنجليزي لو الإنجليزي مفعّل — السيرفر بيرجّع العربي */
function barberNameAny(arName) {
  if (!okEn() || !state.cfg || !state.cfg.barbers) return arName;
  for (var i = 0; i < state.cfg.barbers.length; i++) {
    var b = state.cfg.barbers[i];
    if (b.name === arName && b.name_en) return b.name_en;
  }
  return arName;
}

function selLabel() {
  return state.services.map(function (x) { return nameByLang(x.name, x.name_en); }).join(' + ');
}

function renderServices() {
  var box = $('#services');
  box.innerHTML = '';
  box.className = 'cards';
  state.cfg.services.forEach(function (s) {
    var btn = el('button', 'card');
    btn.type = 'button';
    var on = pickedIndex(s.id) >= 0;
    if (on) btn.classList.add('picked');
    btn.setAttribute('aria-pressed', String(on));
    var chk = el('span', 'card-check', on ? '✓' : '');
    btn.appendChild(chk);
    var main = el('span', 'card-main');
    main.appendChild(el('span', 'card-title', nameByLang(s.name, s.name_en)));
    main.appendChild(el('span', 'card-sub', s.minutes + ' ' + tr('دقيقة')));
    var descTxt = nameByLang(s.desc || '', s.desc_en || '');
    if (descTxt) main.appendChild(el('span', 'card-desc', descTxt));
    var side = el('span', 'card-side');
    if (s.price !== null && s.price !== undefined && Number(s.price) > 0) {
      side.appendChild(el('span', 'card-price', Number(s.price) + ' ' + tr('ج.م')));
    } else {
      side.appendChild(el('span', 'card-price card-price-tbd', tr('السعر عند الحجز')));
    }
    btn.appendChild(main);
    btn.appendChild(side);
    btn.addEventListener('click', function () { pickService(s); });
    box.appendChild(btn);
  });
  renderServiceBar();
  armReveal(Array.prototype.slice.call(box.children));
}

function renderServiceBar() {
  var bar = $('#svc-bar');
  var count = state.services.length;
  bar.hidden = count === 0;
  if (!count) return;
  $('#svc-bar-count').textContent = count === 1 ? 'خدمة واحدة مختارة' : count + ' خدمات مختارة';
  var price = selPrice();
  $('#svc-bar-sum').textContent = selMinutes() + ' دقيقة' +
    (price === null ? ' — السعر عند الحجز' : ' — ' + price + ' ج.م');
}

function renderDays() {
  var box = $('#days');
  box.innerHTML = '';
  var start = parseDate(state.cfg.today);
  var n = state.cfg.days_ahead || 7;
  for (var i = 0; i < n; i++) {
    var d = new Date(start.getTime() + i * 86400000);
    var ds = dateStr(d);
    var btn = el('button', 'day');
    btn.type = 'button';
    var shut = isClosedDate(ds);
    if (shut) btn.classList.add('closed');
    btn.setAttribute('aria-pressed', String(state.date === ds));
    btn.setAttribute('aria-disabled', shut ? 'true' : 'false');
    btn.appendChild(el('span', 'd-name', i === 0 ? 'النهارده' : WEEKDAYS[d.getDay()]));
    btn.appendChild(el('span', 'd-num', String(d.getDate())));
    btn.appendChild(el('span', 'd-mon', shut ? 'مقفول' : MONTHS[d.getMonth()]));
    (function (dsCopy, closed) {
      btn.addEventListener('click', function () {
        if (closed) { toast('المحل مقفول يوم ' + WEEKDAYS[parseDate(dsCopy).getDay()] + '، اختار يوم تاني'); return; }
        pickDay(dsCopy);
      });
    })(ds, shut);
    box.appendChild(btn);
  }
  armReveal(Array.prototype.slice.call(box.children));
}

function renderSlots() {
  var box = $('#slots');
  box.innerHTML = '';
  var anyFree = false;

  state.slots.forEach(function (s) {
    var btn = el('button', 'slot');
    btn.type = 'button';
    btn.appendChild(el('span', 's-time', clockLabel(s.t)));
    if (s.status === 'free') {
      anyFree = true;
      btn.appendChild(el('span', 's-tag', 'فاضي'));
      if (state.start === s.t) btn.classList.add('chosen');
      btn.addEventListener('click', function () { pickSlot(s); });
    } else if (s.status === 'busy') {
      btn.classList.add('busy');
      btn.appendChild(el('span', 's-tag', 'محجوز'));
      btn.setAttribute('aria-disabled', 'true');
      btn.addEventListener('click', function () { openBusySheet(s); });
    } else if (s.status === 'blocked') {
      btn.classList.add('blocked');
      btn.appendChild(el('span', 's-tag', 'مش متاح'));
      btn.setAttribute('aria-disabled', 'true');
      btn.addEventListener('click', function () {
        toast(state.barber.name + ' مش متاح الساعة دي، جرّب وقت تاني أو الحلاق التاني');
      });
    } else {
      btn.classList.add('past');
      btn.appendChild(el('span', 's-tag', 'عدّى'));
      btn.addEventListener('click', function () {
        toast('الوقت ده عدّى، اختار وقت تاني');
      });
    }
    box.appendChild(btn);
  });

  armReveal(Array.prototype.slice.call(box.children), 10);

  var hint = $('#slots-hint');
  if (!state.slots.length) {
    hint.className = 'hint warn';
    hint.textContent = 'مفيش مواعيد متاحة في اليوم ده.';
  } else if (!anyFree) {
    hint.className = 'hint warn';
    hint.textContent = 'كل المواعيد في اليوم ده محجوزة مع ' + state.barber.name + '. جرّب يوم تاني.';
  } else {
    hint.className = 'hint';
    hint.textContent = 'الحجز بياخد ' + selMinutes() + ' دقيقة. اضغط على أي وقت فاضي تكمل.';
  }
}

/* ---------------- حالة الاتصال ---------------- */
var OFFLINE_TEXT = {
  offline: {
    ar: 'مفيش نت دلوقتي — محتاج اتصال عشان نجيب المواعيد ونأكد الحجز.',
    en: 'No connection — you need internet to load times and confirm a booking.'
  },
  error: {
    ar: 'مش قادرين نوصل للسيرفر — المواعيد مش محمّلة. جرّب تاني.',
    en: "Can't reach the server — times are not loaded. Try again."
  }
};

function setOffline(kind) {
  var b = $('#offline-banner');
  if (!b) return;
  if (!kind) { b.hidden = true; return; }
  var en = (typeof okEn === 'function') && okEn();
  var t = OFFLINE_TEXT[kind] || OFFLINE_TEXT.error;
  $('#offline-text').textContent = en ? t.en : t.ar;
  var btn = $('#btn-retry');
  if (btn) btn.textContent = en ? 'Try again' : 'جرّب تاني';
  b.hidden = false;
}

function retryNow() {
  setOffline('');
  if (state.barber && state.services.length) loadDay();
  else if (!state.cfg) boot();
  else { renderBarbers(); renderDays(); }
}

/* موضع اللمعة الذهبية عند الضغط */
document.addEventListener('pointerdown', function (e) {
  var n = e.target && e.target.closest ? e.target.closest('.btn,.card') : null;
  if (!n) return;
  var r = n.getBoundingClientRect();
  n.style.setProperty('--rx', Math.round(((e.clientX - r.left) / r.width) * 100) + '%');
  n.style.setProperty('--ry', Math.round(((e.clientY - r.top) / r.height) * 100) + '%');
}, { passive: true });

/* ---------------- flow ---------------- */

function pickBarber(b) {
  state.barber = b;
  state.services = [];
  state.date = null;
  state.slots = [];
  state.start = null;
  renderBarbers();
  renderServices();
  show('#step-service');
  hide('#step-time');
  hide('#step-details');
  hide('#step-done');
  $('#step-service').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function pickService(s) {
  var at = pickedIndex(s.id);
  if (at >= 0) state.services.splice(at, 1);
  else state.services.push(s);
  state.start = null;
  renderServices();
  var note = $('#svc-note');
  if (at < 0 && s.desc) { note.textContent = s.desc; note.hidden = false; }
  else if (at >= 0) { note.textContent = ''; note.hidden = true; }
}

function goToTime() {
  if (!state.services.length) { toast('اختار خدمة واحدة على الأقل'); return; }
  if (!state.date || isClosedDate(state.date)) state.date = firstOpenDate();
  renderDays();
  show('#step-time');
  hide('#step-details');
  hide('#step-done');
  loadDay();
  $('#step-time').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function pickDay(ds) {
  if (isClosedDate(ds)) { toast('اليوم ده مقفول، اختار يوم تاني'); return; }
  state.date = ds;
  state.start = null;
  renderDays();
  loadDay();
}

function loadDay() {
  var box = $('#slots');
  box.innerHTML = '<p class="hint">بنجيب المواعيد…</p>';
  $('#slots-hint').textContent = '';
  return api('day', {
    date: state.date,
    barber: state.barber.id,
    services: state.services.map(function (x) { return x.id; }).join(',')
  }).then(function (res) {
    if (!res || !res.ok) {
      state.slots = [];
      box.innerHTML = '';
      $('#slots-hint').className = 'hint warn';
      $('#slots-hint').textContent = tr('مش قادر أجيب المواعيد، جرّب تاني.');
      setOffline('error');
      return;
    }
    setOffline(navigator.onLine === false ? 'offline' : '');
    state.slots = res.slots || [];
    if (res.closed) {
      box.innerHTML = '';
      $('#slots-hint').className = 'hint warn';
      $('#slots-hint').textContent = 'المحل مقفول يوم ' + (res.closed_label || '') + '. اختار يوم تاني.';
      return;
    }
    renderSlots();
  }).catch(function () {
    state.slots = [];
    box.innerHTML = '';
    $('#slots-hint').className = 'hint warn';
    $('#slots-hint').textContent = tr('في مشكلة في الاتصال. اتأكد من النت وجرّب تاني.');
    setOffline('error');
  });
}

function pickSlot(s) {
  if (navigator.onLine === false) { toast('محتاج نت عشان تكمل الحجز'); return; }
  state.start = s.t;
  renderSlots();
  renderSummary();
  show('#step-details');
  hide('#step-done');
  $('#step-details').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* تنسيق الوقت بصيغة ١٢ ساعة مع ص/م — مصدر واحد لكل الشاشات */
function timeLabelOf(t) {
  for (var i = 0; i < state.slots.length; i++) {
    if (state.slots[i].t === t) return state.slots[i].label;
  }
  var p = String(t).split(':');
  var h = Number(p[0]), m = Number(p[1]);
  var suffix = h < 12 ? 'ص' : 'م';
  var h12 = h % 12; if (h12 === 0) h12 = 12;
  return h12 + ':' + (m < 10 ? '0' + m : m) + ' ' + suffix;
}

function renderSummary() {
  var box = $('#summary');
  box.innerHTML = '';
  var rows = [
    [tr('الحلاق'), nameByLang(state.barber.name, state.barber.name_en)],
    [tr('الخدمات'), selLabel()],
    [tr('المدة'), selMinutes() + ' ' + tr('دقيقة')],
    [tr('اليوم'), dayLabel(state.date)],
    [tr('الساعة'), clockLabel(state.start)]
  ];
  rows.forEach(function (r) {
    var d = el('div');
    d.appendChild(el('span', '', r[0]));
    d.appendChild(el('b', '', r[1]));
    box.appendChild(d);
  });
}

/* ---------------- nearest free slots ---------------- */

function nearestFree(fromT, count) {
  var from = hm(fromT);
  var free = state.slots.filter(function (s) { return s.status === 'free'; });
  free.sort(function (a, b) {
    return Math.abs(hm(a.t) - from) - Math.abs(hm(b.t) - from);
  });
  return free.slice(0, count || 3);
}

function hm(t) {
  var p = String(t).split(':');
  return Number(p[0]) * 60 + Number(p[1]);
}

function openBusySheet(slot) {
  var alts = nearestFree(slot.t, 3);
  $('#sheet-title').textContent = 'الوقت ده محجوز مع ' + state.barber.name;
  $('#sheet-text').textContent = alts.length
    ? 'دي أقرب المواعيد الفاضية في نفس اليوم:'
    : 'مفيش مواعيد فاضية في اليوم ده مع ' + state.barber.name + '. جرّب يوم تاني.';

  var box = $('#sheet-alts');
  box.innerHTML = '';
  alts.forEach(function (a) {
    var btn = el('button', 'alt', a.label);
    btn.type = 'button';
    btn.addEventListener('click', function () {
      closeSheet();
      pickSlot(a);
    });
    box.appendChild(btn);
  });
  show('#sheet');
}

function closeSheet() { hide('#sheet'); }

/* ---------------- booking ---------------- */

function submitBooking(ev) {
  ev.preventDefault();
  var name = $('#f-name').value.trim();
  var phone = $('#f-phone').value.replace(/[^\d]/g, '');
  var err = $('#form-error');

  if (name.length < 2) { err.textContent = 'اكتب اسمك (حرفين على الأقل).'; err.hidden = false; return; }
  if (phone.length < 8 || phone.length > 15) { err.textContent = 'رقم الموبايل مش صحيح.'; err.hidden = false; return; }
  if (navigator.onLine === false) { err.textContent = 'محتاج نت عشان تأكد الحجز.'; err.hidden = false; return; }
  err.hidden = true;

  var btn = $('#btn-confirm');
  btn.disabled = true;
  btn.textContent = 'بنسجّل الحجز…';

  api('book', {
    date: state.date,
    start: state.start,
    barber: state.barber.id,
    services: state.services.map(function (x) { return x.id; }).join(','),
    lang: (typeof OKAA_LANG !== 'undefined' ? OKAA_LANG : 'ar'),
    name: name,
    phone: phone
  }, 25000).then(function (res) {
    btn.disabled = false;
    btn.textContent = 'تأكيد الحجز';

    if (res && res.ok) {
      state.booking = res;
      showConfirmation(res);
      loadDay();
      return;
    }
    if (res && res.code === 'taken') {
      var alts = (res.alternatives || []).map(function (a) {
        return { t: a.t, label: a.label, status: 'free' };
      });
      $('#sheet-title').textContent = 'الوقت ده اتحجز خلاص';
      $('#sheet-text').textContent = res.message || 'اختار وقت تاني.';
      var box = $('#sheet-alts');
      box.innerHTML = '';
      alts.forEach(function (a) {
        var b2 = el('button', 'alt', a.label);
        b2.type = 'button';
        b2.addEventListener('click', function () {
          closeSheet();
          state.start = a.t;
          renderSummary();
          loadDay();
        });
        box.appendChild(b2);
      });
      show('#sheet');
      loadDay();
      return;
    }
    err.textContent = (res && res.message) || 'مش قادر أسجّل الحجز، جرّب تاني.';
    err.hidden = false;
  }).catch(function () {
    btn.disabled = false;
    btn.textContent = 'تأكيد الحجز';
    err.textContent = tr('في مشكلة في الاتصال. اتأكد من النت وجرّب تاني.');
    setOffline('error');
    err.hidden = false;
  });
}

function showConfirmation(res) {
  var b = res.booking;
  $('#done-lead').textContent = 'ميعادك محجوز يا ' + b.name + '، مستنيينك.';

  var list = $('#done-list');
  list.innerHTML = '';
  [
    [tr('الحلاق'), barberNameAny(b.barber)],
    [tr('الخدمات'), b.service],
    [tr('المدة'), b.minutes + ' ' + tr('دقيقة')],
    [tr('اليوم'), b.day_label],
    [tr('الساعة'), b.start_label],
    ...(b.price ? [[tr('السعر'), b.price + ' ' + tr('ج.م')]] : []),
    [tr('رقم الحجز'), b.code]
  ].forEach(function (r) {
    var d = el('div');
    d.appendChild(el('dt', '', r[0]));
    d.appendChild(el('dd', '', r[1]));
    list.appendChild(d);
  });

  var num = waNumber(res.whatsapp_number);
  var wa = $('#btn-wa');
  var hint = $('#wa-hint');
  if (num) {
    wa.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(res.whatsapp_text || '');
    wa.setAttribute('aria-disabled', 'false');
    hint.textContent = 'واتساب هيفتح والرسالة مكتوبة — كل اللي عليك تدوس إرسال.';
  } else {
    wa.href = '#';
    wa.setAttribute('aria-disabled', 'true');
    hint.textContent = 'رقم واتساب ' + b.barber + ' مش متسجل في إعدادات التطبيق، فمش هينفع نبعت الحجز.';
  }

  hide('#step-barber');
  hide('#step-service');
  hide('#step-time');
  hide('#step-details');
  show('#step-done');
  $('#step-done').scrollIntoView({ behavior: 'smooth', block: 'start' });
}


/* ---------------- إلغاء حجز ---------------- */

function openCancel() {
  hide('#step-welcome');
  hide('#step-barber');
  hide('#step-service');
  hide('#step-time');
  hide('#step-details');
  hide('#step-done');
  hide('#step-cancel-done');
  $('#cancel-form').reset();
  $('#cancel-error').hidden = true;
  show('#step-cancel');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  setTimeout(function () { try { $('#c-code').focus(); } catch (e) {} }, 250);
}

function showCancelResult(res, already) {
  var b = res.booking || {};
  $('#cd-title').textContent = tr(already ? 'الحجز ده ملغي بالفعل' : 'تم إلغاء الحجز');
  $('#cd-lead').textContent = tr(already
    ? 'مفيش حاجة اتعملت، الحجز كان ملغي قبل كده. لو عايز ميعاد جديد احجز من الأول.'
    : 'الميعاد رجع فاضي تاني، وأي حد يقدر يحجزه دلوقتي.');

  var list = $('#cd-list');
  list.innerHTML = '';
  [
    [tr('الحلاق'), barberNameAny(b.barber)],
    [tr('الخدمة'), b.service],
    [tr('اليوم'), b.day_label],
    [tr('الساعة'), b.start_label],
    [tr('رقم الحجز'), b.code]
  ].forEach(function (r) {
    if (!r[1]) return;
    var d = el('div');
    d.appendChild(el('dt', '', r[0]));
    d.appendChild(el('dd', '', r[1]));
    list.appendChild(d);
  });

  var num = waNumber(res.whatsapp_number);
  var wa = $('#cd-wa');
  var hint = $('#cd-hint');
  if (num && !already) {
    wa.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(res.whatsapp_text || '');
    wa.setAttribute('aria-disabled', 'false');
    wa.hidden = false;
    hint.textContent = 'واتساب هيفتح والرسالة مكتوبة — دوس إرسال عشان الحلاق يعرف.';
  } else {
    wa.href = '#';
    wa.setAttribute('aria-disabled', 'true');
    wa.hidden = already ? true : false;
    hint.textContent = already ? '' : 'رقم واتساب الحلاق مش متسجل، فمش هينفع نبعتله.';
  }

  $('#step-cancel').hidden = true;
  show('#step-cancel-done');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function submitCancel(ev) {
  ev.preventDefault();
  var code = ($('#c-code').value || '').trim();
  var phone = ($('#c-phone').value || '').replace(/[^\d]/g, '');
  var err = $('#cancel-error');
  err.hidden = true;

  if (code.length < 3) { err.textContent = 'اكتب رقم الحجز زي ما هو مكتوب في التأكيد'; err.hidden = false; return; }
  if (phone.length < 8) { err.textContent = 'اكتب رقم الموبايل اللي حجزت بيه'; err.hidden = false; return; }

  var btn = $('#btn-cancel-submit');
  btn.disabled = true;
  btn.textContent = tr('بنلغي…');

  api('cancel', { code: code, phone: phone, lang: (typeof OKAA_LANG !== 'undefined' ? OKAA_LANG : 'ar') }, 25000).then(function (res) {
    btn.disabled = false;
    btn.textContent = tr('أكّد الإلغاء');
    if (!res || res.ok !== true) {
      err.textContent = (res && res.message) || 'مش عارفين نلغي الحجز، جرّب تاني.';
      err.hidden = false;
      return;
    }
    showCancelResult(res, res.code === 'already');
  }).catch(function () {
    btn.disabled = false;
    btn.textContent = tr('أكّد الإلغاء');
    err.textContent = 'مفيش اتصال بالسيرفر، جرّب تاني.';
    err.hidden = false;
  });
}

/* ---------------- wiring ---------------- */


function resetFlow() {
  state.barber = null;
  state.services = [];
  state.date = null;
  state.slots = [];
  state.start = null;
  $('#form').reset();
  renderBarbers();
  hide('#step-service');
  hide('#step-time');
  hide('#step-details');
  hide('#step-done');
  hide('#step-welcome');
  show('#step-barber');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bind() {
  $('#btn-start').addEventListener('click', function () {
    hide('#step-welcome');
    show('#step-barber');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('#form').addEventListener('submit', submitBooking);
  $('#link-cancel').addEventListener('click', function (e) { e.preventDefault(); openCancel(); });
  $('#cancel-form').addEventListener('submit', submitCancel);
  $('#btn-cancel-back').addEventListener('click', function () {
    hide('#step-cancel');
    show('#step-welcome');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('#cd-home').addEventListener('click', function () {
    hide('#step-cancel-done');
    show('#step-welcome');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('#btn-again').addEventListener('click', resetFlow);
  $('#btn-svc-next').addEventListener('click', goToTime);
  document.querySelectorAll('[data-close-sheet]').forEach(function (n) {
    n.addEventListener('click', closeSheet);
  });
  document.querySelectorAll('[data-back]').forEach(function (n) {
    n.addEventListener('click', function () {
      var to = n.getAttribute('data-back');
      if (to === '1') { show('#step-barber'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      if (to === '2') { show('#step-service'); $('#step-service').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      if (to === '3') { show('#step-time'); $('#step-time').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  });

  function net() {
    var off = navigator.onLine === false;
    setOffline(off ? 'offline' : '');
  }
  var retry = $('#btn-retry');
  if (retry) retry.addEventListener('click', function () { retryNow(); });
  window.addEventListener('online', function () { net(); if (state.barber && state.services.length) loadDay(); });
  window.addEventListener('offline', net);
  net();
}

function boot() {
  syncLangArrays();
  if (typeof initLang === 'function') initLang();
  window.addEventListener('okaa:lang', function () {
    syncLangArrays();
    if (state.cfg) { renderBarbers(); renderServices(); renderDays(); }
    if (state.slots && state.slots.length) renderSlots();
    if (state.barber && state.services.length) renderSummary();
    if (state.booking) showConfirmation(state.booking);
  });
  bind();
  armReveal(Array.prototype.slice.call(document.querySelectorAll('#step-welcome > *')));
  updateStepper(0);

  var cached = cachedConfig();
  if (cached) {
    state.cfg = cached;
    state.date = firstOpenDate();
    renderBarbers();
  } else {
    $('#barbers').innerHTML = '<p class="hint">بنحمّل التطبيق…</p>';
  }

  loadConfig().then(function (cfg) {
    var todayChanged = !state.cfg || state.cfg.today !== cfg.today;
    state.cfg = cfg;
    if (todayChanged || !state.date || isClosedDate(state.date)) state.date = firstOpenDate();
    renderBarbers();
    renderDays();
    if (state.barber && state.services.length) loadDay();
  }).catch(function () {
    if (!cached) {
      $('#barbers').innerHTML = '';
      $('#slots-hint').textContent = '';
    }
    setOffline('error');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
}

boot();
