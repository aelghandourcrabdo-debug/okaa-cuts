/* OKAA CUTS — Arabic / English switch for the customer app.
   Arabic is the source: every key is the Arabic string, and the value is its English.
   Anything missing falls back to Arabic, so the app never shows a blank. */

var OKAA_DICT = {
  /* ---- welcome ---- */
  'OKAA CUTS — احجز ميعادك': 'OKAA CUTS — Book your cut',
  'حجز مواعيد الحلاقة': 'Barber booking',
  'حلاقة بموعد. اختار الحلاق والوقت اللي يناسبك، واحجز في نص دقيقة.':
    'A haircut on time. Pick your barber and your slot, and book in half a minute.',
  'ابدأ الحجز': 'Start booking',
  'مفتوح يوميًا من ١ م لـ ١ ص': 'Open daily from 1 PM to 1 AM',
  'عندك ميعاد وعايز تلغيه؟ إلغاء الحجز': 'Have a booking and want to cancel? Cancel it',
  'مفيش نت دلوقتي — التطبيق فاتح من الكاش. الحجز محتاج اتصال.':
    'No connection — the app is running from cache. Booking needs a connection.',

  /* ---- steps ---- */
  'اختار الحلاق': 'Choose your barber',
  'اختار الخدمة': 'Choose your service',
  'تقدر تختار أكتر من خدمة في نفس الحجز — دوس على الخدمة تختارها، ودوس تاني تشيلها.':
    'You can pick more than one service in the same booking — tap to select, tap again to remove.',
  'كمّل للوقت': 'Continue to time',
  'رجوع للحلاق': 'Back to barber',
  'اختار اليوم والوقت': 'Choose day and time',
  'رجوع للخدمة': 'Back to service',
  'اسمك ورقمك': 'Your name and number',
  'الاسم': 'Name',
  'رقم الموبايل': 'Mobile number',
  'تأكيد الحجز': 'Confirm booking',
  'رجوع للمواعيد': 'Back to times',
  'حلاق': 'Barber',

  /* ---- slot states + legend ---- */
  'فاضي': 'Free',
  'محجوز': 'Booked',
  'عدّى': 'Passed',
  'مش متاح': 'Unavailable',
  'مقفول': 'Closed',
  'النهارده': 'Today',

  /* ---- service bar ---- */
  'خدمة واحدة مختارة': '1 service selected',
  'السعر عند الحجز': 'Price at booking',
  'دقيقة': 'min',
  'ج.م': 'EGP',

  /* ---- details summary ---- */
  'الحلاق': 'Barber',
  'الخدمات': 'Services',
  'الخدمة': 'Service',
  'المدة': 'Duration',
  'اليوم': 'Day',
  'الساعة': 'Time',
  'السعر': 'Price',
  'رقم الحجز': 'Booking no.',

  /* ---- confirmation ---- */
  'اتحجز!': 'Booked!',
  'ابعت الحجز على واتساب': 'Send the booking on WhatsApp',
  'واتساب هيفتح والرسالة مكتوبة — كل اللي عليك تدوس إرسال.':
    'WhatsApp opens with the message written — all you have to do is press send.',
  'حجز جديد': 'New booking',

  /* ---- cancel ---- */
  'إلغاء حجز': 'Cancel a booking',
  'اكتب رقم الحجز والموبايل اللي حجزت بيه، وبس.': 'Enter your booking number and the phone you booked with.',
  'أكّد الإلغاء': 'Confirm cancellation',
  'رجوع': 'Back',
  'تم إلغاء الحجز': 'Booking cancelled',
  'بلّغ الحلاق على واتساب': 'Tell the barber on WhatsApp',
  'رجوع للبداية': 'Back to start',
  'الحجز ده ملغي بالفعل': 'This booking is already cancelled',
  'مفيش حاجة اتعملت، الحجز كان ملغي قبل كده. لو عايز ميعاد جديد احجز من الأول.':
    'Nothing changed — it was already cancelled. Book a new time if you want one.',
  'الميعاد رجع فاضي تاني، وأي حد يقدر يحجزه دلوقتي.':
    'The slot is free again and anyone can book it now.',
  'واتساب هيفتح والرسالة مكتوبة — دوس إرسال عشان الحلاق يعرف.':
    'WhatsApp opens with the message written — press send so the barber knows.',
  'رقم واتساب الحلاق مش متسجل، فمش هينفع نبعتله.':
    "The barber's WhatsApp number is not set, so the message cannot be sent.",
  'اكتب رقم الحجز زي ما هو مكتوب في التأكيد': 'Enter the booking number exactly as shown in the confirmation',
  'اكتب رقم الموبايل اللي حجزت بيه': 'Enter the mobile number you booked with',
  'بنلغي…': 'Cancelling…',
  'مش عارفين نلغي الحجز، جرّب تاني.': 'Could not cancel, please try again.',
  'مفيش اتصال بالسيرفر، جرّب تاني.': 'No connection to the server, please try again.',

  /* ---- sheet / hints ---- */
  'الوقت ده محجوز': 'That time is booked',
  'قفل': 'Close',
  'دي أقرب المواعيد الفاضية في نفس اليوم:': 'These are the nearest free times that day:',
  'مفيش مواعيد فاضية في اليوم ده مع ': 'No free times that day with ',
  'الوقت ده اتحجز خلاص': 'That time was just taken',
  'اختار وقت تاني.': 'Pick another time.',
  'اختار خدمة واحدة على الأقل': 'Pick at least one service',
  'اليوم ده مقفول، اختار يوم تاني': 'That day is closed, pick another day',
  'الوقت ده عدّى، اختار وقت تاني': 'That time has passed, pick another',
  'محتاج نت عشان تكمل الحجز': 'You need a connection to continue',
  'مفيش مواعيد متاحة في اليوم ده.': 'No times available that day.',
  'بنحمّل التطبيق…': 'Loading the app…',
  'بنجيب المواعيد…': 'Loading times…',
  'مش قادر أجيب المواعيد، جرّب تاني.': 'Could not load the times, please try again.',
  'في مشكلة في الاتصال. اتأكد من النت وجرّب تاني.': 'Connection problem. Check your network and try again.',
  'مش قادر أوصل للسيرفر. اتأكد من النت.': 'Could not reach the server. Check your connection.',
  'اكتب اسمك (حرفين على الأقل).': 'Enter your name (at least two letters).',
  'رقم الموبايل مش صحيح.': 'That mobile number is not valid.',
  'محتاج نت عشان تأكد الحجز.': 'You need a connection to confirm the booking.',
  'بنسجّل الحجز…': 'Booking…',
  'مش قادر أسجّل الحجز، جرّب تاني.': 'Could not save the booking, please try again.',
  'واتساب هيفتح والرسالة مكتوبة — دوس إرسال عشان الحلاق يعرف.':
    'WhatsApp opens with the message written — press send so the barber knows.',

  /* ---- footer ---- */
  'محلة زياد مقابل مسجد الحرمين': 'Mahallat Ziad, facing Al-Haramain Mosque'
};

/* phrases built with a number or a name inside them */
var OKAA_RULES = [
  [/^الحجز بياخد (\d+) دقيقة\. اضغط على أي وقت فاضي تكمل\.$/,
   function (m) { return 'The booking takes ' + m[1] + ' minutes. Tap any free time to continue.'; }],
  [/^كل المواعيد في اليوم ده محجوزة مع (.+)\. جرّب يوم تاني\.$/,
   function (m) { return 'All times that day are booked with ' + m[1] + '. Try another day.'; }],
  [/^المحل مقفول يوم (.+)، اختار يوم تاني$/,
   function (m) { return 'The shop is closed on ' + m[1] + ', pick another day.'; }],
  [/^المحل مقفول يوم (.+)\. اختار يوم تاني\.$/,
   function (m) { return 'The shop is closed on ' + m[1] + '. Pick another day.'; }],
  [/^(.+) مش متاح الساعة دي، جرّب وقت تاني أو الحلاق التاني$/,
   function (m) { return m[1] + ' is not available at that hour. Try another time or the other barber.'; }],
  [/^الوقت ده محجوز مع (.+)$/, function (m) { return 'That time is booked with ' + m[1]; }],
  [/^ميعادك محجوز يا (.+)، مستنيينك\.$/, function (m) { return 'Your appointment is booked, ' + m[1] + '. See you there!'; }],
  [/^(\d+) خدمات مختارة$/, function (m) { return m[1] + ' services selected'; }],
  [/^(\d+) دقيقة$/, function (m) { return m[1] + ' min'; }],
  [/^(\d+) دقيقة — السعر عند الحجز$/, function (m) { return m[1] + ' min — price at booking'; }],
  [/^(\d+) دقيقة — (\d+) ج\.م$/, function (m) { return m[1] + ' min — ' + m[2] + ' EGP'; }],
  [/^(.+) دقيقة$/, function (m) { return m[1] + ' min'; }],
  [/^(\d+) ج\.م$/, function (m) { return m[1] + ' EGP'; }],
  [/^رقم واتساب (.+) مش متسجل في إعدادات التطبيق، فمش هينفع نبعت الحجز\.$/,
   function (m) { return m[1] + "'s WhatsApp number is not set, so the booking cannot be sent."; }]
];

var OKAA_LANG_KEY = 'okaa.lang';
var OKAA_LANG = 'ar';
try { OKAA_LANG = localStorage.getItem(OKAA_LANG_KEY) || 'ar'; } catch (e) {}

function okEn() { return OKAA_LANG === 'en'; }

/* الترجمة لأي نص مفرد */
function tr(s) {
  if (!okEn()) return s;
  return OKAA_DICT[s] || s;
}

/* الاسم حسب اللغة، وبيرجع للعربي لو مفيش إنجليزي */
function nameByLang(ar, en) {
  return okEn() && en ? en : ar;
}

/* وقت بصيغة ١٢ ساعة حسب اللغة */
function clockLabel(t) {
  var p = String(t || '').split(':');
  var h = Number(p[0]), m = Number(p[1]);
  if (isNaN(h) || isNaN(m)) return String(t || '');
  var h12 = h % 12; if (h12 === 0) h12 = 12;
  var mm = (m < 10 ? '0' : '') + m;
  return h12 + ':' + mm + ' ' + (okEn() ? (h < 12 ? 'AM' : 'PM') : (h < 12 ? 'ص' : 'م'));
}

/* يترجم نص واحد (بما فيه الجمل المركبة) */
function translateText(txt) {
  var s = String(txt);
  var trimmed = s.trim();
  if (!trimmed) return s;
  if (OKAA_DICT[trimmed]) return s.replace(trimmed, OKAA_DICT[trimmed]);
  for (var i = 0; i < OKAA_RULES.length; i++) {
    var m = trimmed.match(OKAA_RULES[i][0]);
    if (m) return s.replace(trimmed, OKAA_RULES[i][1](m));
  }
  return s;
}

/* يلف على الشجرة ويترجم/يرجّع النصوص. بيحفظ الأصل في data-ar */
function applyLangToDom(root) {
  root = root || document.body;
  if (!root) return;
  var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  var node, list = [];
  while ((node = walker.nextNode())) list.push(node);
  for (var i = 0; i < list.length; i++) {
    var n = list[i];
    if (n.parentNode && /^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) continue;
    var src = n.getAttribute ? null : null;
    if (n.__ar === undefined) n.__ar = n.nodeValue;
    var ar = n.__ar;
    if (!ar || !/[ء-ي]/.test(ar)) continue;
    n.nodeValue = okEn() ? translateText(ar) : ar;
  }
  var phs = root.querySelectorAll ? root.querySelectorAll('[placeholder]') : [];
  for (var j = 0; j < phs.length; j++) {
    var el = phs[j];
    if (el.__arPh === undefined) el.__arPh = el.getAttribute('placeholder') || '';
    if (!/[ء-ي]/.test(el.__arPh)) continue;
    el.setAttribute('placeholder', okEn() ? translateText(el.__arPh) : el.__arPh);
  }
  var titles = root.querySelectorAll ? root.querySelectorAll('[title]') : [];
  for (var k = 0; k < titles.length; k++) {
    var te = titles[k];
    if (te.__arTi === undefined) te.__arTi = te.getAttribute('title') || '';
    if (!/[ء-ي]/.test(te.__arTi)) continue;
    te.setAttribute('title', okEn() ? translateText(te.__arTi) : te.__arTi);
  }
}

var __langObserver = null;
function watchLang() {
  if (__langObserver || !('MutationObserver' in window)) return;
  __langObserver = new MutationObserver(function () {
    if (!okEn()) return;
    applyLangToDom(document.body);
  });
  __langObserver.observe(document.body, { childList: true, subtree: true });
}

function setLang(lang) {
  OKAA_LANG = lang === 'en' ? 'en' : 'ar';
  try { localStorage.setItem(OKAA_LANG_KEY, OKAA_LANG); } catch (e) {}
  var html = document.documentElement;
  html.lang = OKAA_LANG;
  html.dir = okEn() ? 'ltr' : 'rtl';
  applyLangToDom(document.body);
  var btn = document.getElementById('btn-lang');
  if (btn) btn.textContent = okEn() ? 'عربي' : 'EN';
  window.dispatchEvent(new CustomEvent('okaa:lang', { detail: OKAA_LANG }));
}

function initLang() {
  var html = document.documentElement;
  html.lang = OKAA_LANG;
  html.dir = okEn() ? 'ltr' : 'rtl';
  var btn = document.getElementById('btn-lang');
  if (btn) {
    btn.textContent = okEn() ? 'عربي' : 'EN';
    btn.addEventListener('click', function () {
      setLang(okEn() ? 'ar' : 'en');
    });
  }
  applyLangToDom(document.body);
  watchLang();
}
