/*****************************************************************
 *  OKAA CUTS — تطبيق حجز مواعيد الحلاقة
 *  Apps Script backend + Google Sheet (حجوزات + إعدادات)
 *
 *  مفيش أي إعداد محتاج تعديل في الكود:
 *  كل حاجة (الخدمات، الأسعار، المواعيد، الحلاقين وأرقامهم) في شيت "الإعدادات"
 *  جوه نفس ملف Google Sheets. عدّل هناك واحفظ، والتطبيق بيقرأ التعديل
 *  مع أول تحميل جديد — من غير أي نشر جديد.
 *
 *  الأرقام اللي تحت دي مجرد قيم ابتدائية بتتكتب في الشيت أول مرة بس.
 *****************************************************************/

const DEFAULTS = {
  SHOP_NAME: 'OKAA CUTS',
  SHOP_WHATSAPP: '',          // اختياري: لو فاضي، الرسالة بتروح لرقم الحلاق
  TIMEZONE: 'Africa/Cairo',
  SLOT_MINUTES: 30,
  OPEN_TIME: '13:00',
  CLOSE_TIME: '01:00',        // بعد منتصف الليل
  DAYS_AHEAD: 7,
  CLOSED_DAYS: [1],          // 0=الأحد … 6=السبت — الإثنين مقفول افتراضيًا
  SHEET_NAME: 'OKAA CUTS — الحجوزات',
  BARBERS: [
    { name: 'أحمد', name_en: 'Ahmed', whatsapp: '201557247177' },
    { name: 'عمر',  name_en: 'Omar',  whatsapp: '201559199759' }
  ],
  SERVICES: [
    { name: 'حلاقة شعر', minutes: 30, price: '', desc: '' },
    { name: 'دقن',       minutes: 15, price: '', desc: '' },
    { name: 'استشوار',   minutes: 20, price: '', desc: '' },
    { name: 'ويفي',      minutes: 20, price: '', desc: '' },
    { name: 'صبغه',      minutes: 60, price: '', desc: '' },
    { name: 'باكديج العريس', minutes: 180, price: '', desc: '' },
    { name: 'تنظيف بشرة عادي', minutes: 30, price: '', desc: '' },
    { name: 'تنظيف بشرة تلت مراحل', minutes: 45, price: '', desc: '' },
    { name: 'تنظيف بشرة ٧ مراحل', minutes: 60, price: '', desc: '' }
  ]
};

const BOOK_SHEET = 'الحجوزات';
const SET_SHEET  = 'الإعدادات';
const GUIDE_SHEET = 'دليل الاستخدام';
const TO_SHEET   = 'الإجازات';
const TO_HEADERS = ['رقم الإجازة', 'الحلاق', 'التاريخ', 'من', 'إلى', 'ملاحظة', 'وقت التسجيل'];

const HEADERS = [
  'رقم الحجز', 'التاريخ', 'من', 'إلى', 'الحلاق', 'الخدمة',
  'المدة (دقيقة)', 'السعر', 'اسم العميل', 'الموبايل', 'وقت التسجيل',
  'الحالة', 'وقت الإلغاء'
];
const ST_ACTIVE = 'مؤكد';
const ST_CANCELLED = 'ملغي';

const WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
                'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/* ================== الشيت والإعدادات ================== */

var __SS_READY = false;
var __TZ_CACHE = null;

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  var ss = null;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (err) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.create(DEFAULTS.SHEET_NAME);
    props.setProperty('SHEET_ID', ss.getId());
    props.setProperty('SHEET_URL', ss.getUrl());
  }
  if (!__SS_READY) { ensureSheets_(ss); __SS_READY = true; }
  return ss;
}

function ensureSheets_(ss) {
  var book = ss.getSheetByName(BOOK_SHEET);
  if (!book) {
    book = ss.insertSheet(BOOK_SHEET, 0);
  }
  if (book.getLastRow() === 0) {
    book.appendRow(HEADERS);
    book.setFrozenRows(1);
    book.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#111111').setFontColor('#F3DC9B');
    try { book.setRightToLeft(true); } catch (e) {}
    book.setColumnWidths(1, HEADERS.length, 130);
  }
  // ترقية الشيت القديم: نضيف الأعمدة الجديدة لو مش موجودة
  var hdr = book.getRange(1, 1, 1, Math.max(book.getLastColumn(), 1)).getValues()[0].map(String);
  if (hdr.indexOf('الحالة') < 0) {
    book.getRange(1, HEADERS.length - 1, 1, 2).setValues([['الحالة', 'وقت الإلغاء']])
      .setFontWeight('bold').setBackground('#111111').setFontColor('#F3DC9B');
    var lastRow = book.getLastRow();
    if (lastRow > 1) {
      var fill = [];
      for (var i = 0; i < lastRow - 1; i++) fill.push([ST_ACTIVE, '']);
      book.getRange(2, HEADERS.length - 1, lastRow - 1, 2).setValues(fill);
    }
    book.setColumnWidths(HEADERS.length - 1, 2, 130);
  }
  var to = ss.getSheetByName(TO_SHEET);
  if (!to) {
    to = ss.insertSheet(TO_SHEET, 2);
  }
  if (to.getLastRow() === 0) {
    to.appendRow(TO_HEADERS);
    to.setFrozenRows(1);
    to.getRange(1, 1, 1, TO_HEADERS.length).setFontWeight('bold').setBackground('#111111').setFontColor('#F3DC9B');
    try { to.setRightToLeft(true); } catch (e) {}
    to.setColumnWidths(1, TO_HEADERS.length, 130);
  }
  var setSh = ss.getSheetByName(SET_SHEET);
  if (!setSh || setSh.getLastRow() === 0) seedSettingsSheet_(ss);
  migrateClosedDays_(ss);
  var gSh = ss.getSheetByName(GUIDE_SHEET);
  if (!gSh || gSh.getLastRow() === 0) seedGuideSheet_(ss);
}

function seedSettingsSheet_(ss) {
  var sh = ss.getSheetByName(SET_SHEET) || ss.insertSheet(SET_SHEET, 1);
  try { sh.setRightToLeft(true); } catch (e) {}
  var rows = [];
  rows.push(['إعدادات OKAA CUTS', '', '']);
  rows.push(['', '', '']);
  rows.push(['الإعداد', 'القيمة', 'ملاحظات']);
  rows.push(['اسم المحل', DEFAULTS.SHOP_NAME, 'بيظهر في عنوان التطبيق والرسايل']);
  rows.push(['رقم واتساب المحل', DEFAULTS.SHOP_WHATSAPP, 'اختياري — لو فاضي الرسالة بتروح لرقم الحلاق']);
  rows.push(['وقت الفتح', DEFAULTS.OPEN_TIME, 'بنظام 24 ساعة، مثال 13:00']);
  rows.push(['وقت الإغلاق', DEFAULTS.CLOSE_TIME, 'لو بعد منتصف الليل اكتبه 01:00']);
  rows.push(['مدة السلة (دقيقة)', DEFAULTS.SLOT_MINUTES, 'كل قد إيه ميعاد جديد يظهر — 30 أو 20 أو 15']);
  rows.push(['عدد أيام الحجز', DEFAULTS.DAYS_AHEAD, 'العميل يقدر يحجز قدّام كام يوم']);
  rows.push(['', '', '']);
  rows.push(['الخدمات', '', '']);
  rows.push(['الخدمة', 'المدة (دقيقة)', 'السعر (جنيه)', 'الوصف (بيظهر للعميل)', 'ظاهر؟', 'الاسم بالإنجليزي', 'الوصف بالإنجليزي']);
  DEFAULTS.SERVICES.forEach(function (s) {
    rows.push([s.name, s.minutes, s.price, s.desc || '', 'نعم']);
  });
  rows.push(['', '', '']);
  rows.push(['الحلاقين', '', '']);
  rows.push(['الحلاق', 'رقم واتساب (دولي من غير +)', 'من (اختياري)', 'إلى (اختياري)', '', 'الاسم بالإنجليزي']);
  DEFAULTS.BARBERS.forEach(function (b) {
    rows.push([b.name, b.whatsapp, '', '', '']);
  });
  rows.push(['', '', '']);
  rows.push(['ملاحظة', 'بعد أي تعديل: احفظ الشيت (بيتحفظ لوحده) وافتح التطبيق تاني. مفيش أي نشر جديد ولا كود.', '']);

  // كل الصفوف لازم بنفس عدد الأعمدة (5) قبل الكتابة
  var W = 5;
  var norm = rows.map(function (r) {
    var o = [];
    for (var i = 0; i < W; i++) o.push(i < r.length ? r[i] : '');
    return o;
  });
  sh.getRange(1, 1, norm.length, W).setValues(norm);
  sh.getRange(1, 1).setFontSize(14).setFontWeight('bold');
  sh.getRange(3, 1, 1, 4).setFontWeight('bold').setBackground('#F1E4BC');
  sh.getRange(11, 1).setFontWeight('bold').setBackground('#111111').setFontColor('#F3DC9B');
  sh.getRange(12, 1, 1, 4).setFontWeight('bold').setBackground('#F1E4BC');
  sh.getRange(19, 1).setFontWeight('bold').setBackground('#111111').setFontColor('#F3DC9B');
  sh.getRange(20, 1, 1, 3).setFontWeight('bold').setBackground('#F1E4BC');
  sh.setColumnWidth(1, 200);
  sh.setColumnWidth(2, 190);
  sh.setColumnWidth(3, 140);
  sh.setColumnWidth(4, 420);

  // ملاحظات على الخانات اللي محتاجة شرح
  sh.getRange(18, 4).setNote('اكتب هنا كل اللي باكديج العريس بيشمله — الكلام ده بيظهر للعميل لما يختار الخدمة. سيبها فاضية لو مش عايز وصف.');
  sh.getRange(13, 4).setNote('وصف قصير للخدمة بيظهر للعميل (اختياري).');
  return sh;
}

function seedGuideSheet_(ss) {
  var sh = ss.getSheetByName(GUIDE_SHEET) || ss.insertSheet(GUIDE_SHEET, 2);
  try { sh.setRightToLeft(true); } catch (e) {}
  var n = DEFAULTS.SERVICES.length;
  var sFirst = 13, sLast = sFirst + n - 1;        // صفوف الخدمات
  var bFirst = sLast + 3, bLast = bFirst + DEFAULTS.BARBERS.length - 1;
  var lines = [
    ['دليل استخدام سريع — OKAA CUTS'],
    [''],
    ['كل حاجة بتتظبط من شيت «الإعدادات» أو من لوحة التحكم على الموبايل. مش محتاج تفتح كود ولا تنشر تاني.'],
    ['عدّل الخانة، سيب الشيت يحفظ لوحده، وافتح التطبيق تاني — التعديل بيظهر فورًا.'],
    [''],
    ['١) الخدمات — الصفوف من ' + sFirst + ' لـ ' + sLast],
    ['العمود A = اسم الخدمة (زي ما هيظهر للعميل).'],
    ['العمود B = المدة بالدقايق. المدة بتحدد كام سلة الخدمة بتحجز (صبغه 60 دقيقة = سلتين، وباكديج العريس 180 دقيقة = 6 سلات).'],
    ['العمود C = السعر بالجنيه. سيبها فاضية لو مش عايز السعر يظهر للعميل (بيظهر «السعر عند الحجز»).'],
    ['العمود D = الوصف: أي كلام تحبه يظهر للعميل تحت اسم الخدمة (اختياري).'],
    ['العمود E = ظاهر؟ اكتب «لا» لو عايز تخفي الخدمة من التطبيق من غير ما تمسحها.'],
    [''],
    ['مثال ١ — تغيير سعر حلاقة الشعر لـ 80 جنيه:'],
    ['دوس على الخانة C' + sFirst + '، اكتب 80، وخلاص. افتح التطبيق تاني، هتلاقي 80 ج.م جنب «حلاقة شعر».'],
    [''],
    ['مثال ٢ — تأخير الإغلاق لـ 2 بعد منتصف الليل:'],
    ['دوس على الخانة B7 (وقت الإغلاق)، اكتب 02:00، وخلاص. آخر ميعاد يظهر للعميل هيبقى 1:30 ص.'],
    [''],
    ['٢) المواعيد — الصفوف من 4 لـ 9'],
    ['B6 وقت الفتح، B7 وقت الإغلاق، B8 مدة السلة بالدقايق، B9 عدد الأيام اللي العميل يقدر يحجز فيها.'],
    [''],
    ['٣) الحلاقين — الصفوف من ' + bFirst + ' لـ ' + bLast],
    ['العمود A = اسم الحلاق، العمود B = رقمه على واتساب بالصيغة الدولية من غير + (مثال 201557247177).'],
    ['كل حجز بيروح لرقم الحلاق اللي العميل اختاره.'],
    [''],
    ['٤) الحجوزات'],
    ['شيت «الحجوزات» بيتكتب فيه كل حجز لوحده: رقم الحجز، التاريخ، الوقت، الحلاق، الخدمة، السعر، اسم العميل ورقمه، والحالة.'],
    ['لما حد يلغي، الصف بيفضل موجود والحالة بتتغير لـ «ملغي»، والميعاد بيرجع فاضي للناس تاني.'],
    [''],
    ['٥) لوحة التحكم (الأسهل من الموبايل)'],
    ['افتح لينك /admin من نفس الموقع، واكتب الـ PIN. من هناك تعدّل الخدمات والأسعار والمواعيد والحلاقين، وتشوف حجوزات اليوم والجايّة، وتلغي أي حجز، وتغيّر الـ PIN.'],
    ['مفيش PIN افتراضي — أول مرة هتحدد الـ PIN بنفسك، وهو اللي هتدخل بيه، وبيتخزن على السيرفر بس.']
  ];
  sh.getRange(1, 1, lines.length, 1).setValues(lines);
  sh.getRange(1, 1).setFontSize(15).setFontWeight('bold');
  sh.getRange(6, 1).setFontWeight('bold');
  sh.getRange(12, 1).setFontWeight('bold').setFontColor('#8A6A12');
  sh.getRange(16, 1).setFontWeight('bold').setFontColor('#8A6A12');
  sh.getRange(19, 1).setFontWeight('bold');
  sh.getRange(22, 1).setFontWeight('bold');
  sh.getRange(26, 1).setFontWeight('bold');
  sh.getRange(30, 1).setFontWeight('bold');
  sh.setColumnWidth(1, 640);
  return sh;
}

/* ترقية الشيت: صف «أيام إغلاق» لو مش موجود */
function migrateClosedDays_(ss) {
  var sh = ss.getSheetByName(SET_SHEET);
  if (!sh || sh.getLastRow() === 0) return;
  var vals = sh.getDataRange().getValues();
  var has = false, daysRow = -1;
  for (var i = 0; i < vals.length; i++) {
    var a = String(vals[i][0] === null ? '' : vals[i][0]).trim();
    if (a.indexOf('أيام إغلاق') === 0) has = true;
    if (a.indexOf('عدد أيام') === 0) daysRow = i + 1;
  }
  if (has) { migrateEnglishColumns_(ss); return; }
  var anchor = daysRow > 0 ? daysRow : sh.getLastRow();
  sh.insertRowAfter(anchor);
  sh.getRange(anchor + 1, 1, 1, 3).setValues([[
    'أيام إغلاق', '1',
    'أرقام الأيام المقفولة: 0=الأحد 1=الإثنين 2=الثلاثاء 3=الأربعاء 4=الخميس 5=الجمعة 6=السبت'
  ]]);
  sh.getRange(anchor + 1, 1).setFontWeight('bold');
}

/* ترقية: أعمدة الأسماء الإنجليزية في الشيت */
function migrateEnglishColumns_(ss) {
  var sh = ss.getSheetByName(SET_SHEET);
  if (!sh) return;
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('EN_COLS') === '1') return;
  var vals = sh.getDataRange().getValues();
  for (var i = 0; i < vals.length; i++) {
    var a = String(vals[i][0] === null ? '' : vals[i][0]).trim();
    if (a === 'الخدمة') {
      sh.getRange(i + 1, 6, 1, 2).setValues([['الاسم بالإنجليزي', 'الوصف بالإنجليزي']]).setFontWeight('bold');
      sh.setColumnWidth(6, 160);
      sh.setColumnWidth(7, 260);
    }
    if (a === 'الحلاق') {
      sh.getRange(i + 1, 6).setValue('الاسم بالإنجليزي').setFontWeight('bold');
    }
    if (a === 'أحمد' && !String(vals[i][5] || '').trim()) sh.getRange(i + 1, 6).setValue('Ahmed');
    if (a === 'عمر' && !String(vals[i][5] || '').trim()) sh.getRange(i + 1, 6).setValue('Omar');
  }
  props.setProperty('EN_COLS', '1');
}

/* يوم الأسبوع من تاريخ نصي yyyy-MM-dd — 0=الأحد */
function weekdayOf_(date) {
  var p = String(date).split('-');
  if (p.length !== 3) return -1;
  var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
  return d.getDay();
}

function isClosedDay_(s, date) {
  var wd = weekdayOf_(date);
  if (wd < 0) return false;
  var list = s.closed_days || [];
  for (var i = 0; i < list.length; i++) if (Number(list[i]) === wd) return true;
  return false;
}

/* يقرأ الإعدادات من الشيت في كل طلب — عشان أي تعديل يظهر مع أول تحميل */
function readSettings_() {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(SET_SHEET);
  var out = {
    shop: DEFAULTS.SHOP_NAME,
    shop_whatsapp: DEFAULTS.SHOP_WHATSAPP,
    timezone: DEFAULTS.TIMEZONE,
    open: DEFAULTS.OPEN_TIME,
    close: DEFAULTS.CLOSE_TIME,
    slot_minutes: DEFAULTS.SLOT_MINUTES,
    days_ahead: DEFAULTS.DAYS_AHEAD,
    closed_days: DEFAULTS.CLOSED_DAYS.slice(),
    barbers: [],
    services: []
  };
  if (!sh) return out;

  var values = sh.getDataRange().getValues();
  var section = '';

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var a = String(row[0] === null ? '' : row[0]).trim();
    var bRaw = row[1];
    var b = String(bRaw === null ? '' : bRaw).trim();
    var cRaw = row[2];
    if (!a) continue;

    if (a.indexOf('الخدمات') === 0) { section = 'services'; continue; }
    if (a.indexOf('الحلاقين') === 0 || a.indexOf('الحلاقين') === 0) { section = 'barbers'; continue; }
    if (a === 'الإعداد' || a === 'الخدمة' || a === 'الحلاق' || a === 'ملاحظة') continue;
    if (a.indexOf('إعدادات') === 0) continue;

    if (section === 'services') {
      var mins = toInt_(b, 0);
      if (!a || !mins) continue;
      var hideCell = String(row[4] === null || row[4] === undefined ? '' : row[4]).trim();
      out.services.push({
        id: 's' + (i + 1),
        row: i + 1,
        name: a,
        minutes: mins,
        price: priceOf_(cRaw),
        desc: String(row[3] === null || row[3] === undefined ? '' : row[3]).trim(),
        name_en: String(row[5] === null || row[5] === undefined ? '' : row[5]).trim(),
        desc_en: String(row[6] === null || row[6] === undefined ? '' : row[6]).trim(),
        hidden: (hideCell === 'لا' || hideCell.toLowerCase() === 'no' || hideCell === '0' || hideCell === 'مخفي')
      });
      continue;
    }
    if (section === 'barbers') {
      var num = String(b).replace(/[^\d]/g, '');
      var bOpen = timeOf_(row[2], '');
      var bClose = timeOf_(row[3], '');
      out.barbers.push({
        id: 'b' + (i + 1), name: a, whatsapp: num,
        name_en: String(row[5] === null || row[5] === undefined ? '' : row[5]).trim(),
        open: bOpen || out.open, close: bClose || out.close,
        has_hours: !!(bOpen || bClose)
      });
      continue;
    }

    // الصفوف العلوية: إعداد = قيمة
    if (a.indexOf('اسم المحل') === 0) out.shop = b || out.shop;
    else if (a.indexOf('رقم واتساب المحل') === 0) out.shop_whatsapp = String(b).replace(/[^\d]/g, '');
    else if (a.indexOf('وقت الفتح') === 0) out.open = timeOf_(bRaw, out.open);
    else if (a.indexOf('وقت الإغلاق') === 0) out.close = timeOf_(bRaw, out.close);
    else if (a.indexOf('مدة السلة') === 0) out.slot_minutes = Math.max(5, toInt_(b, out.slot_minutes));
    else if (a.indexOf('عدد أيام') === 0) out.days_ahead = Math.min(60, Math.max(1, toInt_(b, out.days_ahead)));
    else if (a.indexOf('أيام إغلاق') === 0) {
      var parts = b.split(/[^0-9]+/);
      var days = [];
      for (var q = 0; q < parts.length; q++) {
        var n = parseInt(parts[q], 10);
        if (!isNaN(n) && n >= 0 && n <= 6) days.push(n);
      }
      out.closed_days = days;
    }
  }

  if (!out.services.length) out.services = DEFAULTS.SERVICES.map(function (s, i) {
    return { id: 'd' + i, name: s.name, minutes: s.minutes, price: null, desc: '' };
  });
  if (!out.barbers.length) out.barbers = DEFAULTS.BARBERS.map(function (b, i) {
    return { id: 'd' + i, name: b.name, name_en: b.name_en, whatsapp: b.whatsapp };
  });
  for (var bi = 0; bi < out.barbers.length; bi++) {
    if (!out.barbers[bi].name_en) {
      out.barbers[bi].name_en = (bi === 0 ? 'Ahmed' : (bi === 1 ? 'Omar' : out.barbers[bi].name));
    }
  }
  return out;
}

function toInt_(v, dflt) {
  var n = parseInt(String(v).replace(/[^\d\-]/g, ''), 10);
  return isNaN(n) ? dflt : n;
}

function priceOf_(v) {
  if (v === null || v === undefined || v === '') return null;
  var n = Number(String(v).replace(/[^\d.]/g, ''));
  return isNaN(n) || n <= 0 ? null : n;
}

/* يقبل 13:00 أو 1:00 م أو خلية وقت من شيت */
function timeOf_(v, dflt) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    var h = v.getHours(), m = v.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  var s = String(v === null || v === undefined ? '' : v).trim();
  var pm = /م/.test(s);
  var am = /ص/.test(s);
  var digits = s.replace(/[^\d:.]/g, '');
  var m1 = digits.match(/^(\d{1,2})[:.](\d{2})$/);
  if (m1) {
    var hh = parseInt(m1[1], 10);
    if ((pm || am) && hh < 12) hh += 12;
    if (am && hh === 12) hh = 0;
    if (hh > 23) return dflt;
    return (hh < 10 ? '0' : '') + hh + ':' + m1[2];
  }
  return dflt;
}

/* ================== HTTP ================== */

function doGet(e) {
  return handle_(e && e.parameter ? e.parameter : {});
}

function doPost(e) {
  var params = {};
  try {
    if (e && e.postData && e.postData.contents) params = JSON.parse(e.postData.contents);
  } catch (err) { params = {}; }
  if (e && e.parameter) for (var k in e.parameter) params[k] = e.parameter[k];
  return handle_(params);
}

function handle_(params) {
  var callback = params.callback || '';
  var out;
  try {
    var action = String(params.action || '');
    if (action === 'config') out = config_();
    else if (action === 'day') out = day_(params);
    else if (action === 'book') out = book_(params);
    else if (action === 'cancel') out = cancel_(params);
    else if (action === 'adminLogin') out = adminLogin_(params);
    else if (action === 'adminPinStatus') out = adminPinStatus_();
    else if (action === 'adminSetupPin') out = adminSetupPin_(params);
    else if (action === 'adminData') { var b1 = needToken_(params); out = b1 || { ok: true, data: adminData_() }; }
    else if (action === 'adminSaveServices') out = adminSaveServices_(params);
    else if (action === 'adminSaveShop') out = adminSaveShop_(params);
    else if (action === 'adminCancel') out = adminCancel_(params);
    else if (action === 'adminAddTimeOff') out = adminAddTimeOff_(params);
    else if (action === 'adminDeleteTimeOff') out = adminDeleteTimeOff_(params);
    else if (action === 'adminDeleteBooking') out = adminDeleteBooking_(params);
    else if (action === 'adminDriveCheck') out = adminDriveCheck_(params);
    else if (action === 'adminChangePin') out = adminChangePin_(params);
    else if (action === 'setup') out = { ok: true, sheet: getSpreadsheet_().getUrl() };
    else out = { ok: false, code: 'bad_action', message: 'طلب غير معروف' };
  } catch (err) {
    out = { ok: false, code: 'server_error', message: 'حصل خطأ في السيرفر، جرّب تاني', detail: String(err) };
  }
  if (/^[A-Za-z_$][A-Za-z0-9_$]{0,60}$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(out) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ================== actions ================== */

function config_() {
  var s = readSettings_();
  var now = nowParts_(s);
  return {
    ok: true,
    shop: s.shop,
    slot_minutes: s.slot_minutes,
    open: s.open,
    close: s.close,
    days_ahead: s.days_ahead,
    closed_days: s.closed_days || [],
    barbers: s.barbers.map(function (b) {
      return { id: b.id, name: b.name, name_en: String(b.name_en || ''), whatsapp: String(b.whatsapp || '') };
    }),
    services: s.services.filter(function (v) { return !v.hidden; }).map(function (v) {
      return { id: v.id, name: v.name, name_en: String(v.name_en || ''), minutes: Number(v.minutes),
               price: (v.price === null ? null : Number(v.price)),
               desc: String(v.desc || ''), desc_en: String(v.desc_en || '') };
    }),
    today: now.date,
    now_minutes: now.minutes
  };
}

function day_(params) {
  var s = readSettings_();
  var barber = findBarber_(s, params.barber);
  var svcs = resolveServices_(s, params);
  var minutes = totalMinutes_(svcs);
  var now = nowParts_(s);
  var date = String(params.date || now.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, code: 'bad_date', message: msg_(langB, 'التاريخ غير صحيح', 'That date is not valid') };
  }
  var closed = isClosedDay_(s, date);
  var bookings = closed ? [] : readBookings_(date, barber.name);
  var timeOff = closed ? [] : readTimeOff_(date, barber.name);
  return {
    ok: true,
    date: date,
    closed: closed,
    closed_label: closed ? WEEKDAYS[weekdayOf_(date)] : '',
    barber: { id: barber.id, name: barber.name },
    service: { id: svcs[0].id, name: servicesLabel_(svcs), minutes: minutes,
               price: totalPrice_(svcs), desc: svcs[0].desc },
    services: svcs.map(function (v) {
      return { id: v.id, name: v.name, minutes: Number(v.minutes),
               price: (v.price === null ? null : Number(v.price)), desc: String(v.desc || '') };
    }),
    minutes: minutes,
    slots: buildSlots_(date, minutes, bookings, s, now, barber, timeOff, closed),
    today: now.date,
    now_minutes: now.minutes
  };
}

function book_(params) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return { ok: false, code: 'busy', message: 'السيرفر مشغول، جرّب تاني بعد لحظة' };
  }
  try {
    var s = readSettings_();
    var now = nowParts_(s);
    var barber = findBarber_(s, params.barber);
    var langB = String(params.lang || 'ar').toLowerCase() === 'en' ? 'en' : 'ar';
    var svcs = resolveServices_(s, params);
    var minutes = totalMinutes_(svcs);
    var price = totalPrice_(svcs);
    var lang = langB;
    var svcLabel = lang === 'en'
      ? svcs.map(function (v) { return v.name_en || v.name; }).join(' + ')
      : servicesLabel_(svcs);
    var date = String(params.date || '');
    var start = String(params.start || '');
    var name = String(params.name || '').trim();
    var phone = String(params.phone || '').replace(/[^\d]/g, '');

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, code: 'bad_date', message: 'التاريخ غير صحيح' };
    if (!/^\d{2}:\d{2}$/.test(start)) return { ok: false, code: 'bad_time', message: msg_(langB, 'الوقت غير صحيح', 'That time is not valid') };
    if (name.length < 2 || name.length > 40) return { ok: false, code: 'bad_name', message: msg_(langB, 'اكتب اسمك (حرفين على الأقل)', 'Enter your name (at least two letters)') };
    if (phone.length < 8 || phone.length > 15) return { ok: false, code: 'bad_phone', message: msg_(langB, 'رقم الموبايل مش صحيح', 'That mobile number is not valid') };

    var startM = hm2min_(start);
    var endM = startM + minutes;
    var hrs = barberHours_(s, barber);
    var openM = hm2min_(hrs.open);
    var closeM = hm2min_(hrs.close);
    if (closeM <= openM) closeM += 24 * 60;
    if (startM < openM || endM > closeM) {
      return { ok: false, code: 'out_of_hours',
        message: msg_(langB,
          'الميعاد ده مش كفاية للخدمات المختارة قبل ما المحل يقفل — اختار وقت أبدري',
          'There is not enough time before closing for the services you picked — pick an earlier time') };
    }
    if (date < now.date) return { ok: false, code: 'past', message: msg_(langB, 'اليوم ده عدّى', 'That day has passed') };
    if (date === now.date && startM <= now.minutes) return { ok: false, code: 'past', message: msg_(langB, 'الوقت ده عدّى، اختار وقت تاني', 'That time has passed, pick another') };

    if (isClosedDay_(s, date)) {
      return {
        ok: false, code: 'closed',
        message: langB === 'en'
          ? 'The shop is closed on ' + WEEKDAYS_EN[weekdayOf_(date)] + ', pick another day'
          : 'المحل مقفول يوم ' + WEEKDAYS[weekdayOf_(date)] + '، اختار يوم تاني'
      };
    }

    // القراءة جوه القفل: أي حجز تاني اتحفظ قبل كده هيظهر هنا
    var bookings = readBookings_(date, barber.name);
    var timeOff = readTimeOff_(date, barber.name);
    for (var k = 0; k < timeOff.length; k++) {
      if (startM < timeOff[k].to && timeOff[k].from < endM) {
        return {
          ok: false,
          code: 'blocked',
          message: langB === 'en'
            ? (barber.name_en || barber.name) + ' is not available at that time (time off). Nearest free times:'
            : 'الوقت ده مش متاح مع ' + barber.name + ' (إجازة). دي أقرب المواعيد الفاضية:',
          alternatives: nearestFree_(date, minutes, bookings, startM, s, now, barber, timeOff)
        };
      }
    }
    var clash = null;
    for (var i = 0; i < bookings.length; i++) {
      if (startM < bookings[i].end && bookings[i].start < endM) { clash = bookings[i]; break; }
    }
    if (clash) {
      return {
        ok: false,
        code: 'taken',
        message: langB === 'en'
          ? 'That time was just booked with ' + (barber.name_en || barber.name) + '. Nearest free times:'
          : 'الوقت ده اتحجز خلاص مع ' + barber.name + '. دي أقرب المواعيد الفاضية:',
        alternatives: nearestFree_(date, minutes, bookings, startM, s, now, barber)
      };
    }

    var code = 'OK-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase();
    var sheet = getSpreadsheet_().getSheetByName(BOOK_SHEET);
    var rowAt = sheet.getLastRow() + 1;
    try {
      sheet.getRange(rowAt, 2, 1, 3).setNumberFormat('@');   // التاريخ والوقت كنص
      sheet.getRange(rowAt, 8).setNumberFormat('@');
    } catch (e) {}
    sheet.appendRow([
      code, date, min2hm_(startM), min2hm_(endM), barber.name, svcLabel,
      minutes, (price === null ? '' : price), name, phone,
      Utilities.formatDate(new Date(), s.timezone, 'yyyy-MM-dd HH:mm:ss'),
      ST_ACTIVE, ''
    ]);

    var booking = {
      code: code,
      date: date,
      day_label: lang === 'en' ? dayLabelEn_(date) : dayLabel_(date),
      lang: lang,
      start: min2hm_(startM),
      end: min2hm_(endM),
      start_label: lang === 'en' ? timeLabelEn_(startM) : timeLabel_(startM),
      end_label: lang === 'en' ? timeLabelEn_(endM) : timeLabel_(endM),
      barber: langB === 'en' ? (barber.name_en || barber.name) : barber.name,
      service: svcLabel,
      services: svcs.map(function (v) {
        return { id: v.id, name: v.name, minutes: Number(v.minutes),
                 price: (v.price === null ? null : Number(v.price)) };
      }),
      minutes: minutes,
      price: price,
      name: name,
      phone: phone
    };
    var waNum = String(barber.whatsapp || '').replace(/[^\d]/g, '') || String(s.shop_whatsapp || '');
    return {
      ok: true,
      booking: booking,
      whatsapp_number: waNum,
      whatsapp_text: whatsappText_(booking, barber, s)
    };
  } finally {
    lock.releaseLock();
  }
}

/* ================== الإجازات / إيقاف ساعات ================== */

function readTimeOff_(date, barberName) {
  var sh = getSpreadsheet_().getSheetByName(TO_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, TO_HEADERS.length).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!String(r[0] || '').trim()) continue;
    if (cellDate_(r[2]) !== String(date)) continue;
    if (String(r[1]).trim() !== String(barberName).trim()) continue;
    var f = hm2min_(cellHM_(r[3]));
    var t = hm2min_(cellHM_(r[4]));
    if (t <= f) t += 24 * 60;
    out.push({ id: String(r[0]), from: f, to: t, note: String(r[5] || '') });
  }
  return out;
}

/* ================== الحجوزات ================== */

function readBookings_(date, barberName) {
  var sh = getSpreadsheet_().getSheetByName(BOOK_SHEET);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var d = cellDate_(r[1]);
    if (d !== String(date)) continue;
    if (String(r[4]).trim() !== String(barberName).trim()) continue;
    if (String(r[11] || '').trim() === ST_CANCELLED) continue;   // الملغي بيحرّر الميعاد
    out.push({ start: hm2min_(cellHM_(r[2])), end: hm2min_(cellHM_(r[3])) });
  }
  return out;
}

/* ================== السلات ================== */

function barberHours_(s, barber) {
  var o = (barber && barber.open) ? barber.open : s.open;
  var cl = (barber && barber.close) ? barber.close : s.close;
  return { open: o, close: cl };
}

function buildSlots_(date, duration, bookings, s, now, barber, timeOff, closed) {
  if (closed) return [];
  timeOff = timeOff || [];
  var hrs = barberHours_(s, barber);
  var openM = hm2min_(hrs.open);
  var closeM = hm2min_(hrs.close);
  if (closeM <= openM) closeM += 24 * 60;
  var step = Math.max(5, s.slot_minutes);
  var slots = [];
  for (var m = openM; m + duration <= closeM; m += step) {
    var status = 'free';
    for (var i = 0; i < bookings.length; i++) {
      if (m < bookings[i].end && bookings[i].start < m + duration) { status = 'busy'; break; }
    }
    if (status === 'free') {
      for (var k = 0; k < timeOff.length; k++) {
        if (m < timeOff[k].to && timeOff[k].from < m + duration) { status = 'blocked'; break; }
      }
    }
    if (status === 'free' && date < now.date) status = 'past';
    if (status === 'free' && date === now.date && m <= now.minutes) status = 'past';
    slots.push({ t: min2hm_(m), m: m, status: status, label: timeLabel_(m) });
  }
  return slots;
}

function nearestFree_(date, duration, bookings, fromM, s, now, barber, timeOff) {
  var slots = buildSlots_(date, duration, bookings, s, now, barber, timeOff || [], false);
  var free = slots.filter(function (x) { return x.status === 'free'; });
  // الأقرب الأول، وبيفضّل اللي بعده على اللي فات
  free.sort(function (a, b) {
    function k(x) { return x.m >= fromM ? (x.m - fromM) : (100000 + (fromM - x.m)); }
    return k(a) - k(b);
  });
  return free.slice(0, 3).map(function (x) { return { t: x.t, label: x.label }; });
}

/* ================== helpers ================== */

function findBarber_(s, id) {
  var key = String(id || '');
  for (var i = 0; i < s.barbers.length; i++) if (s.barbers[i].id === key) return s.barbers[i];
  for (var j = 0; j < s.barbers.length; j++) if (s.barbers[j].name === key) return s.barbers[j];
  return s.barbers[0];
}

function findService_(s, id) {
  var key = String(id || '');
  for (var i = 0; i < s.services.length; i++) if (s.services[i].id === key) return s.services[i];
  for (var j = 0; j < s.services.length; j++) if (s.services[j].name === key) return s.services[j];
  return s.services[0];
}


/* خدمة واحدة أو أكتر في نفس الحجز */
function findServiceStrict_(s, id) {
  var key = String(id || '').trim();
  if (!key) return null;
  for (var i = 0; i < s.services.length; i++) {
    if (s.services[i].id === key || s.services[i].name === key) return s.services[i];
  }
  return null;
}

function resolveServices_(s, params) {
  var raw = String((params && params.services) || (params && params.service) || '');
  var ids = raw.split(/[,\s]+/);
  var list = [], seen = {};
  for (var i = 0; i < ids.length; i++) {
    if (!ids[i]) continue;
    var svc = findServiceStrict_(s, ids[i]);
    if (!svc || seen[svc.id]) continue;
    seen[svc.id] = 1;
    list.push(svc);
  }
  if (!list.length) list.push(s.services[0]);
  return list;
}

function totalMinutes_(list) {
  var t = 0;
  for (var i = 0; i < list.length; i++) t += Number(list[i].minutes) || 0;
  return t;
}

/* السعر الإجمالي — null لو أي خدمة سعرها مش متحدد */
function totalPrice_(list) {
  var sum = 0;
  for (var i = 0; i < list.length; i++) {
    if (list[i].price === null || list[i].price === undefined || list[i].price === '') return null;
    sum += Number(list[i].price) || 0;
  }
  return sum > 0 ? sum : null;
}

function servicesLabel_(list) {
  var names = [];
  for (var i = 0; i < list.length; i++) names.push(list[i].name);
  return names.join(' + ');
}

/* خلايا الشيت بترجع أحيانًا Date (جوجل بيحوّل التاريخ/الوقت لوحده) — دي بتوحّدها لنص */
function ssTz_() {
  if (__TZ_CACHE) return __TZ_CACHE;
  try { __TZ_CACHE = getSpreadsheet_().getSpreadsheetTimeZone() || 'Africa/Cairo'; } catch (e) { __TZ_CACHE = 'Africa/Cairo'; }
  return __TZ_CACHE;
}
function cellDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, ssTz_(), 'yyyy-MM-dd');
  return String(v === null || v === undefined ? '' : v).trim().slice(0, 10);
}
function cellHM_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, ssTz_(), 'HH:mm');
  var s = String(v === null || v === undefined ? '' : v).trim();
  var m = s.match(/(\d{1,2}):(\d{2})/);
  return m ? (m[1].length < 2 ? '0' + m[1] : m[1]) + ':' + m[2] : '00:00';
}
function cellNum_(v) {
  if (v === null || v === undefined || v === '') return null;
  var n = Number(String(v).replace(/[^\d.]/g, ''));
  return isNaN(n) || n === 0 ? null : n;
}

function hm2min_(str) {
  var p = String(str).split(':');
  return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
}

function min2hm_(m) {
  var mm = ((m % 1440) + 1440) % 1440;
  var h = Math.floor(mm / 60), mi = mm % 60;
  return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
}

function timeLabel_(m) {
  var mm = ((m % 1440) + 1440) % 1440;
  var h = Math.floor(mm / 60), mi = mm % 60;
  var suffix = h < 12 ? 'ص' : 'م';
  var h12 = h % 12; if (h12 === 0) h12 = 12;
  return h12 + ':' + (mi < 10 ? '0' : '') + mi + ' ' + suffix;
}

function nowParts_(s) {
  var tz = s.timezone || DEFAULTS.TIMEZONE;
  var now = new Date();
  var date = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var mins = hm2min_(Utilities.formatDate(now, tz, 'HH:mm'));
  var openM = hm2min_(s.open);
  if (mins < openM) mins += 24 * 60;   // بعد منتصف الليل لسه جوه مواعيد الليل
  return { date: date, minutes: mins };
}

var WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June',
                 'July', 'August', 'September', 'October', 'November', 'December'];

function dayLabelEn_(date) {
  var p = String(date).split('-');
  var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
  return WEEKDAYS_EN[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS_EN[d.getMonth()] + ' ' + p[0];
}

function timeLabelEn_(m) {
  var mm = ((m % 1440) + 1440) % 1440;
  var h = Math.floor(mm / 60), mi = mm % 60;
  var suffix = h < 12 ? 'AM' : 'PM';
  var h12 = h % 12; if (h12 === 0) h12 = 12;
  return h12 + ':' + (mi < 10 ? '0' : '') + mi + ' ' + suffix;
}

function dayLabel_(date) {
  var p = date.split('-');
  var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  return WEEKDAYS[d.getDay()] + ' ' + Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1] + ' ' + p[0];
}

/* رسائل الخطأ حسب لغة العميل */
function msg_(lang, ar, en) { return lang === 'en' ? en : ar; }

function whatsappText_(b, barber, s) {
  if (b.lang === 'en') {
    var barberEn = barber.name_en || barber.name;
    return 'Hello ' + barberEn + ' 👋\n' +
      'New booking at ' + (s.shop || DEFAULTS.SHOP_NAME) + '\n' +
      '————————————\n' +
      'Name: ' + b.name + '\n' +
      'Phone: ' + b.phone + '\n' +
      'Barber: ' + barberEn + '\n' +
      'Services: ' + b.service + ' (' + b.minutes + ' min' + (b.price ? ' — ' + b.price + ' EGP' : '') + ')\n' +
      'Day: ' + b.day_label + '\n' +
      'Time: ' + b.start_label + ' to ' + b.end_label + '\n' +
      'Booking no: ' + b.code;
  }
  return 'أهلاً ' + barber.name + ' 👋\n' +
    'حجز جديد في ' + (s.shop || DEFAULTS.SHOP_NAME) + '\n' +
    '————————————\n' +
    'الاسم: ' + b.name + '\n' +
    'الموبايل: ' + b.phone + '\n' +
    'الحلاق: ' + b.barber + '\n' +
    'الخدمات: ' + b.service + ' (' + b.minutes + ' دقيقة' + (b.price ? ' — ' + b.price + ' ج.م' : '') + ')\n' +
    'اليوم: ' + b.day_label + '\n' +
    'الساعة: ' + b.start_label + ' إلى ' + b.end_label + '\n' +
    'رقم الحجز: ' + b.code;
}

/* تشغيل يدوي مرة واحدة من المحرر عشان يتعمل الشيت والإعدادات */
function whatsappCancelText_(b, s) {
  if (b.lang === 'en') {
    return 'Hello ' + b.barber + ' 👋\n' +
      'I cancelled my booking at ' + (s.shop || DEFAULTS.SHOP_NAME) + '\n' +
      '————————————\n' +
      'Name: ' + b.name + '\n' +
      'Day: ' + b.day_label + '\n' +
      'Time: ' + b.start_label + '\n' +
      'Service: ' + b.service + '\n' +
      'Booking no: ' + b.code;
  }
  return 'أهلاً ' + b.barber + ' 👋\n' +
    'ألغيت حجزي في ' + (s.shop || DEFAULTS.SHOP_NAME) + '\n' +
    '————————————\n' +
    'الاسم: ' + b.name + '\n' +
    'اليوم: ' + b.day_label + '\n' +
    'الساعة: ' + b.start_label + '\n' +
    'الخدمة: ' + b.service + '\n' +
    'رقم الحجز: ' + b.code;
}

/* إلغاء حجز: لازم رقم الحجز + نفس الموبايل اللي اتحجز بيه */
function cancel_(params) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return { ok: false, code: 'busy', message: 'السيرفر مشغول، جرّب تاني بعد لحظة' };
  }
  try {
    var s = readSettings_();
    var langC = String(params.lang || 'ar').toLowerCase() === 'en' ? 'en' : 'ar';
    var code = String(params.code || '').trim().toUpperCase();
    var phone = String(params.phone || '').replace(/[^\d]/g, '');
    if (code.length < 3) return { ok: false, code: 'bad_code', message: msg_(langC, 'اكتب رقم الحجز زي ما هو مكتوب في التأكيد', 'Enter the booking number exactly as shown in the confirmation') };
    if (phone.length < 8) return { ok: false, code: 'bad_phone', message: msg_(langC, 'اكتب رقم الموبايل اللي حجزت بيه', 'Enter the mobile number you booked with') };

    var sh = getSpreadsheet_().getSheetByName(BOOK_SHEET);
    var last = sh.getLastRow();
    if (last < 2) return { ok: false, code: 'not_found', message: msg_(langC, 'مفيش حجز بالرقم ده', 'No booking with that number') };
    var rows = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();

    var hit = -1;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim().toUpperCase() === code) { hit = i; break; }
    }
    if (hit < 0) return { ok: false, code: 'not_found', message: msg_(langC, 'مفيش حجز بالرقم ده. راجع رقم الحجز في رسالة التأكيد', 'No booking with that number. Check the number in your confirmation') };

    var r = rows[hit];
    if (last9_(r[9]) !== last9_(phone)) {
      return { ok: false, code: 'wrong_phone', message: msg_(langC, 'رقم الموبايل مش مطابق للرقم اللي اتحجز بيه', 'That mobile number does not match the booking') };
    }

    var d = cellDate_(r[1]);
    var lang = String(params.lang || 'ar').toLowerCase() === 'en' ? 'en' : 'ar';

    var booking = {
      code: String(r[0]),
      date: d,
      lang: lang,
      day_label: lang === 'en' ? dayLabelEn_(d) : dayLabel_(d),
      start_label: lang === 'en' ? timeLabelEn_(hm2min_(cellHM_(r[2]))) : timeLabel_(hm2min_(cellHM_(r[2]))),
      end_label: lang === 'en' ? timeLabelEn_(hm2min_(cellHM_(r[3]))) : timeLabel_(hm2min_(cellHM_(r[3]))),
      barber: String(r[4]),
      service: String(r[5]),
      service_en: '',
      minutes: Number(r[6]) || 0,
      price: cellNum_(r[7]),
      name: String(r[8]),
      phone: String(r[9])
    };

    if (String(r[11] || '').trim() === ST_CANCELLED) {
      return {
        ok: true, code: 'already', already: true, booking: booking,
        message: msg_(langC, 'الحجز ده ملغي خلاص من قبل كده. لو عايز تحجز تاني اختار ميعاد جديد.', 'This booking is already cancelled. Book a new time if you want one.')
      };
    }

    sh.getRange(hit + 2, HEADERS.length - 1, 1, 2)
      .setValues([[ST_CANCELLED, Utilities.formatDate(new Date(), s.timezone, 'yyyy-MM-dd HH:mm:ss')]]);

    var barber = findBarber_(s, booking.barber) || { name: booking.barber, whatsapp: '' };
    var waNum = String(barber.whatsapp || '').replace(/[^\d]/g, '') || String(s.shop_whatsapp || '');
    return {
      ok: true,
      code: 'cancelled',
      booking: booking,
      whatsapp_number: waNum,
      whatsapp_text: whatsappCancelText_(booking, s)
    };
  } finally {
    lock.releaseLock();
  }
}

function last9_(v) {
  var d = String(v || '').replace(/[^\d]/g, '');
  return d.length > 9 ? d.slice(-9) : d;
}


/* ================== لوحة تحكم صاحب المحل ================== */

const ADMIN_PIN_DEFAULT = '2580';
const TOKEN_HOURS = 24;
const PIN_MIN_LEN = 6;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

/* الـ PIN بيتخزن في خصائص السكربت على السيرفر بس — مفيش أي نسخة منه في ملفات الموقع */
function getPin_() {
  var v = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  return v ? String(v) : ADMIN_PIN_DEFAULT;
}

function setPin_(pin) {
  PropertiesService.getScriptProperties().setProperty('ADMIN_PIN', String(pin));
}

/* الـ PIN متعيّن بس لو صاحب المحل حطّه بنفسه من شاشة أول مرة — مفيش PIN افتراضي */
function pinIsSet_() {
  return PropertiesService.getScriptProperties().getProperty('PIN_OWNER') === '1';
}

function markPinOwner_() {
  PropertiesService.getScriptProperties().setProperty('PIN_OWNER', '1');
}

/* PIN قوي: ٦ أرقام على الأقل، مش متكرر، مش متسلسل، ومش الافتراضي */
function pinWeak_(pin) {
  var p = String(pin || '');
  if (!/^\d{4,8}$/.test(p)) return 'الـ PIN لازم يكون أرقام بس (٦ لـ ٨)';
  if (p.length < PIN_MIN_LEN) return 'الـ PIN لازم ٦ أرقام على الأقل';
  if (p === ADMIN_PIN_DEFAULT) return 'الـ PIN ده هو الافتراضي، اختار واحد تاني';
  if (/^(\d)\1+$/.test(p)) return 'مينفعش كل الأرقام زي بعضها';
  var seqUp = true, seqDown = true;
  for (var i = 1; i < p.length; i++) {
    if (Number(p[i]) !== Number(p[i - 1]) + 1) seqUp = false;
    if (Number(p[i]) !== Number(p[i - 1]) - 1) seqDown = false;
  }
  if (seqUp || seqDown) return 'مينفعش أرقام متسلسلة زي 123456';
  return '';
}

/* قفل بعد محاولات غلط كتير */
function pinLocked_() {
  var props = PropertiesService.getScriptProperties();
  var until = Number(props.getProperty('PIN_LOCK_UNTIL') || 0);
  if (until > Date.now()) {
    return Math.max(1, Math.ceil((until - Date.now()) / 60000));
  }
  return 0;
}

function pinFail_() {
  var props = PropertiesService.getScriptProperties();
  var n = Number(props.getProperty('PIN_FAILS') || 0) + 1;
  if (n >= MAX_FAILS) {
    props.setProperty('PIN_LOCK_UNTIL', String(Date.now() + LOCK_MINUTES * 60000));
    props.setProperty('PIN_FAILS', '0');
  } else {
    props.setProperty('PIN_FAILS', String(n));
  }
}

/* أول ما صاحب المحل يحدد الـ PIN، بنلغي كل الجلسات القديمة */
function clearTokens_() {
  var props = PropertiesService.getScriptProperties();
  var all = props.getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('T_') === 0) props.deleteProperty(k);
  });
}

function pinReset_() {
  var props = PropertiesService.getScriptProperties();
  props.setProperty('PIN_FAILS', '0');
  props.deleteProperty('PIN_LOCK_UNTIL');
}

function newToken_() {
  var t = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties()
    .setProperty('T_' + t, String(Date.now() + TOKEN_HOURS * 3600 * 1000));
  return t;
}

function tokenOk_(t) {
  if (!t) return false;
  var v = PropertiesService.getScriptProperties().getProperty('T_' + String(t));
  if (!v) return false;
  if (Number(v) < Date.now()) {
    PropertiesService.getScriptProperties().deleteProperty('T_' + String(t));
    return false;
  }
  return true;
}

function needToken_(params) {
  if (!tokenOk_(params.token)) {
    return { ok: false, code: 'auth', message: 'الجلسة خلصت، اكتب الـ PIN تاني' };
  }
  return null;
}

function adminLogin_(params) {
  if (!pinIsSet_()) {
    return { ok: false, code: 'needs_setup', message: 'حدد الـ PIN بتاعك الأول' };
  }
  var mins = pinLocked_();
  if (mins) {
    return { ok: false, code: 'locked', message: 'محاولات كتير غلط. جرّب تاني بعد ' + mins + ' دقيقة' };
  }
  var pin = String(params.pin || '').trim();
  if (!pin) return { ok: false, code: 'bad_pin', message: 'اكتب الـ PIN' };
  if (pin !== getPin_()) {
    pinFail_();
    var left = MAX_FAILS - Number(PropertiesService.getScriptProperties().getProperty('PIN_FAILS') || 0);
    return {
      ok: false, code: 'bad_pin',
      message: left > 0 ? 'الـ PIN غلط — فاضل ' + left + ' محاولات قبل القفل' : 'الـ PIN غلط'
    };
  }
  pinReset_();
  var weak = pinWeak_(getPin_());
  return {
    ok: true,
    token: newToken_(),
    must_change_pin: !!weak,
    pin_note: weak || '',
    data: adminData_()
  };
}

/* شاشة أول مرة: هل الـ PIN متعيّن؟ */
function adminPinStatus_() {
  return { ok: true, needs_setup: !pinIsSet_() };
}

/* أول مرة: صاحب المحل يحدد الـ PIN بنفسه — مفيش PIN افتراضي */
function adminSetupPin_(params) {
  if (pinIsSet_()) {
    return { ok: false, code: 'already_set', message: 'الـ PIN متعيّن خلاص — اكتبه وسجّل دخول' };
  }
  var mins = pinLocked_();
  if (mins) {
    return { ok: false, code: 'locked', message: 'محاولات كتير غلط. جرّب تاني بعد ' + mins + ' دقيقة' };
  }
  var pin = String(params.pin || '').trim();
  var pin2 = String(params.pin2 || '').trim();
  var weak = pinWeak_(pin);
  if (weak) return { ok: false, code: 'bad_data', message: weak };
  if (pin !== pin2) return { ok: false, code: 'bad_data', message: 'الرقمين مش زي بعض' };
  setPin_(pin);
  markPinOwner_();
  pinReset_();
  clearTokens_();
  return { ok: true, token: newToken_(), data: adminData_() };
}

function adminData_() {
  var s = readSettings_();
  var now = nowParts_(s);
  return {
    shop: s.shop,
    shop_whatsapp: s.shop_whatsapp,
    open: s.open,
    close: s.close,
    slot_minutes: s.slot_minutes,
    days_ahead: s.days_ahead,
    today: now.date,
    now_minutes: now.minutes,
    barbers: s.barbers.map(function (b) {
      return { id: b.id, name: b.name, name_en: String(b.name_en || ''), whatsapp: String(b.whatsapp || ''),
               open: b.open, close: b.close, has_hours: !!b.has_hours };
    }),
    closed_days: s.closed_days || [],
    services: s.services.map(function (v) {
      return { id: v.id, name: v.name, name_en: String(v.name_en || ''), minutes: Number(v.minutes),
               price: (v.price === null ? null : Number(v.price)),
               desc: String(v.desc || ''), desc_en: String(v.desc_en || ''), hidden: !!v.hidden };
    }),
    time_off: adminTimeOff_(now),
    bookings: adminBookings_(s, now)
  };
}

function adminBookings_(s, now) {
  var sh = getSpreadsheet_().getSheetByName(BOOK_SHEET);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!String(r[0] || '').trim()) continue;
    var d = cellDate_(r[1]);
    var startM = hm2min_(cellHM_(r[2]));
    var isPast = (d < now.date) || (d === now.date && startM + (Number(r[6]) || 0) <= now.minutes);
    if (isPast && String(r[11] || '').trim() === ST_CANCELLED) continue;
    out.push({
      code: String(r[0]),
      date: d,
      day_label: dayLabel_(d),
      start: cellHM_(r[2]),
      end: cellHM_(r[3]),
      start_label: timeLabel_(startM),
      barber: String(r[4]),
      service: String(r[5]),
      minutes: Number(r[6]) || 0,
      price: cellNum_(r[7]),
      name: String(r[8]),
      phone: String(r[9]),
      created: String(r[10]),
      status: String(r[11] || ST_ACTIVE),
      cancelled_at: String(r[12] || ''),
      is_past: isPast
    });
  }
  out.sort(function (a, b) { return (a.date + a.start).localeCompare(b.date + b.start); });
  return out;
}

/* إيجاد صف عنوان قسم في شيت الإعدادات */
function findHeading_(values, prefix) {
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0] === null ? '' : values[i][0]).trim().indexOf(prefix) === 0) return i; // 0-based
  }
  return -1;
}

function sectionRows_(sh, values, prefix) {
  var h = findHeading_(values, prefix);
  if (h < 0) return null;
  var startRow = h + 3;                    // 1-based first data row (heading, header, data)
  var row = startRow;
  var last = sh.getLastRow();
  while (row <= last) {
    var v = values[row - 1];
    if (!v || String(v[0] === null ? '' : v[0]).trim() === '') break;
    row++;
  }
  return { startRow: startRow, count: Math.max(0, row - startRow) };
}

function writeServices_(list) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(SET_SHEET);
  var values = sh.getDataRange().getValues();
  var sec = sectionRows_(sh, values, 'الخدمات');
  if (!sec) throw new Error('قسم الخدمات مش موجود في شيت الإعدادات');
  var need = list.length;
  if (need > sec.count) {
    if (sec.count === 0) sh.insertRowsBefore(sec.startRow, need);
    else sh.insertRowsAfter(sec.startRow + sec.count - 1, need - sec.count);
  } else if (need < sec.count) {
    sh.deleteRows(sec.startRow + need, sec.count - need);
  }
  if (need > 0) {
    var data = list.map(function (s) {
      return [
        String(s.name || '').trim(),
        Number(s.minutes) || 30,
        (s.price === null || s.price === '' || s.price === undefined ? '' : Number(s.price)),
        String(s.desc || ''),
        (s.hidden ? 'لا' : 'نعم'),
        String(s.name_en || '').trim(),
        String(s.desc_en || '').trim()
      ];
    });
    sh.getRange(sec.startRow, 1, need, 7).setValues(data);
  }
}

function writeBarbers_(list) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(SET_SHEET);
  var values = sh.getDataRange().getValues();
  var sec = sectionRows_(sh, values, 'الحلاقين');
  if (!sec) throw new Error('قسم الحلاقين مش موجود في شيت الإعدادات');
  var need = list.length;
  if (need > sec.count) {
    if (sec.count === 0) sh.insertRowsBefore(sec.startRow, need);
    else sh.insertRowsAfter(sec.startRow + sec.count - 1, need - sec.count);
  } else if (need < sec.count) {
    sh.deleteRows(sec.startRow + need, sec.count - need);
  }
  if (need > 0) {
    var data = list.map(function (b) {
      return [String(b.name || '').trim(), String(b.whatsapp || '').replace(/[^\d]/g, ''),
              String(b.open || ''), String(b.close || ''), String(b.name_en || '').trim()];
    });
    sh.getRange(sec.startRow, 1, need, 5).setValues(data);
  }
}

function writeShopField_(label, value) {
  var sh = getSpreadsheet_().getSheetByName(SET_SHEET);
  var values = sh.getDataRange().getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0] === null ? '' : values[i][0]).trim().indexOf(label) === 0) {
      sh.getRange(i + 1, 2).setValue(value);
      return true;
    }
  }
  return false;
}

function adminSaveServices_(params) {
  var bad = needToken_(params); if (bad) return bad;
  var list;
  try { list = JSON.parse(params.services || '[]'); } catch (e) { list = []; }
  if (!list.length) return { ok: false, code: 'bad_data', message: 'مفيش خدمات للحفظ' };
  for (var i = 0; i < list.length; i++) {
    if (!String(list[i].name || '').trim()) return { ok: false, code: 'bad_data', message: 'فيه خدمة من غير اسم' };
    if (!(Number(list[i].minutes) > 0)) return { ok: false, code: 'bad_data', message: 'مدة الخدمة لازم تكون أكبر من صفر' };
  }
  writeServices_(list);
  return { ok: true, data: adminData_() };
}

function adminSaveShop_(params) {
  var bad = needToken_(params); if (bad) return bad;
  var shop = String(params.shop || '').trim();
  var open = timeOf_(params.open, '');
  var close = timeOf_(params.close, '');
  var slot = toInt_(params.slot_minutes, 0);
  var days = toInt_(params.days_ahead, 0);
  if (!shop) return { ok: false, code: 'bad_data', message: 'اسم المحل مش فاضي' };
  if (!open || !close) return { ok: false, code: 'bad_data', message: 'وقت الفتح والإغلاق لازم يكونوا بصيغة 13:00' };
  if (slot < 5 || slot > 120) return { ok: false, code: 'bad_data', message: 'مدة السلة من 5 لـ 120 دقيقة' };
  if (days < 1 || days > 60) return { ok: false, code: 'bad_data', message: 'عدد الأيام من 1 لـ 60' };

  writeShopField_('اسم المحل', shop);
  writeShopField_('رقم واتساب المحل', String(params.shop_whatsapp || '').replace(/[^\d]/g, ''));
  writeShopField_('وقت الفتح', open);
  writeShopField_('وقت الإغلاق', close);
  writeShopField_('مدة السلة', slot);
  writeShopField_('عدد أيام', days);

  if (params.closed_days !== undefined && params.closed_days !== null) {
    var parts = String(params.closed_days).split(/[^0-9]+/);
    var cd = [];
    for (var z = 0; z < parts.length; z++) {
      var n2 = parseInt(parts[z], 10);
      if (!isNaN(n2) && n2 >= 0 && n2 <= 6) cd.push(n2);
    }
    if (!writeShopField_('أيام إغلاق', cd.join(','))) {
      return { ok: false, code: 'bad_data', message: 'صف «أيام إغلاق» مش موجود في شيت الإعدادات' };
    }
  }

  var barbers;
  try { barbers = JSON.parse(params.barbers || '[]'); } catch (e) { barbers = []; }
  if (barbers.length) writeBarbers_(barbers);

  return { ok: true, data: adminData_() };
}

function adminTimeOff_(now) {
  var sh = getSpreadsheet_().getSheetByName(TO_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, TO_HEADERS.length).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var d = cellDate_(r[2]);
    if (!String(r[0] || '').trim() || !d) continue;
    out.push({
      id: String(r[0]),
      barber: String(r[1]),
      date: d,
      day_label: dayLabel_(d),
      from: cellHM_(r[3]),
      to: cellHM_(r[4]),
      note: String(r[5] || ''),
      created: String(r[6] || '')
    });
  }
  out.sort(function (a, b) { return (a.date + a.from).localeCompare(b.date + b.from); });
  return out;
}

function adminAddTimeOff_(params) {
  var bad = needToken_(params); if (bad) return bad;
  var s = readSettings_();
  var barber = findBarber_(s, params.barber);
  var date = String(params.date || '');
  var from = String(params.from || '');
  var to = String(params.to || '');
  var note = String(params.note || '').trim().slice(0, 80);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, code: 'bad_data', message: 'اختار التاريخ' };
  if (!/^\d{1,2}:\d{2}$/.test(from) || !/^\d{1,2}:\d{2}$/.test(to)) {
    return { ok: false, code: 'bad_data', message: 'اكتب الساعة بصيغة 14:00' };
  }
  var f = hm2min_(from), t = hm2min_(to);
  if (t <= f) return { ok: false, code: 'bad_data', message: 'وقت النهاية لازم يكون بعد البداية' };
  if (isClosedDay_(s, date)) {
    return { ok: false, code: 'closed', message: 'اليوم ده مقفول أصلًا (' + WEEKDAYS[weekdayOf_(date)] + ')' };
  }
  var code = 'TO-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase();
  var sh = getSpreadsheet_().getSheetByName(TO_SHEET);
  var rowAt = sh.getLastRow() + 1;
  try { sh.getRange(rowAt, 1, 1, TO_HEADERS.length).setNumberFormat('@'); } catch (e) {}
  sh.appendRow([
    code, barber.name, date, min2hm_(f), min2hm_(t), note,
    Utilities.formatDate(new Date(), s.timezone, 'yyyy-MM-dd HH:mm:ss')
  ]);
  return { ok: true, code: code, message: 'اتسجلت الإجازة', data: adminData_() };
}

function adminDeleteTimeOff_(params) {
  var bad = needToken_(params); if (bad) return bad;
  var id = String(params.id || '').trim().toUpperCase();
  if (!id) return { ok: false, code: 'bad_data', message: 'مفيش رقم إجازة' };
  var sh = getSpreadsheet_().getSheetByName(TO_SHEET);
  var last = sh.getLastRow();
  if (last < 2) return { ok: false, code: 'not_found', message: 'مفيش إجازات' };
  var rows = sh.getRange(2, 1, last - 1, TO_HEADERS.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toUpperCase() === id) {
      sh.deleteRow(i + 2);
      return { ok: true, message: 'اتشالت الإجازة', data: adminData_() };
    }
  }
  return { ok: false, code: 'not_found', message: 'مفيش إجازة بالرقم ده' };
}

/* فحص مشاركة ملف الشيت — للمالك بس */
function adminDriveCheck_(params) {
  var bad = needToken_(params); if (bad) return bad;
  var ss = getSpreadsheet_();
  var out = { id: ss.getId(), name: ss.getName() };
  try {
    var f = DriveApp.getFileById(ss.getId());
    out.access = String(f.getSharingAccess());
    out.permission = String(f.getSharingPermission());
    var eds = f.getEditors().map(function (u) { return u.getEmail(); });
    var vws = f.getViewers().map(function (u) { return u.getEmail(); });
    out.editors = eds;
    out.viewers = vws;
    out.owner = f.getOwner() ? f.getOwner().getEmail() : '';
  } catch (e) { out.error = String(e); }
  return { ok: true, drive: out };
}

/* مسح حجز واحد بالكود (لصاحب المحل، لو حصل حجز غلط) */
function adminDeleteBooking_(params) {
  var bad = needToken_(params); if (bad) return bad;
  var code = String(params.code || '').trim().toUpperCase();
  if (!code) return { ok: false, code: 'bad_data', message: 'مفيش رقم حجز' };
  var sh = getSpreadsheet_().getSheetByName(BOOK_SHEET);
  var last = sh.getLastRow();
  if (last < 2) return { ok: false, code: 'not_found', message: 'مفيش حجوزات' };
  var rows = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toUpperCase() === code) {
      sh.deleteRow(i + 2);
      return { ok: true, message: 'اتمسح الحجز', data: adminData_() };
    }
  }
  return { ok: false, code: 'not_found', message: 'مفيش حجز بالرقم ده' };
}

function adminCancel_(params) {
  var bad = needToken_(params); if (bad) return bad;
  var code = String(params.code || '').trim().toUpperCase();
  if (!code) return { ok: false, code: 'bad_data', message: 'مفيش رقم حجز' };
  var s = readSettings_();
  var sh = getSpreadsheet_().getSheetByName(BOOK_SHEET);
  var last = sh.getLastRow();
  if (last < 2) return { ok: false, code: 'not_found', message: 'مفيش حجوزات' };
  var rows = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toUpperCase() !== code) continue;
    if (String(rows[i][11] || '').trim() === ST_CANCELLED) {
      return { ok: true, code: 'already', message: 'الحجز ملغي بالفعل', data: adminData_() };
    }
    sh.getRange(i + 2, HEADERS.length - 1, 1, 2)
      .setValues([[ST_CANCELLED, Utilities.formatDate(new Date(), s.timezone, 'yyyy-MM-dd HH:mm:ss')]]);
    return { ok: true, code: 'cancelled', message: 'اتلغى الحجز', data: adminData_() };
  }
  return { ok: false, code: 'not_found', message: 'مفيش حجز بالرقم ده' };
}

function adminChangePin_(params) {
  var bad = needToken_(params); if (bad) return bad;
  var mins = pinLocked_();
  if (mins) return { ok: false, code: 'locked', message: 'محاولات كتير غلط. جرّب تاني بعد ' + mins + ' دقيقة' };
  var oldPin = String(params.old_pin || '').trim();
  var newPin = String(params.new_pin || '').trim();
  if (oldPin !== getPin_()) {
    pinFail_();
    return { ok: false, code: 'bad_pin', message: 'الـ PIN الحالي غلط' };
  }
  var weak = pinWeak_(newPin);
  if (weak) return { ok: false, code: 'bad_data', message: weak };
  setPin_(newPin);
  markPinOwner_();
  pinReset_();
  return { ok: true, message: 'اتغير الـ PIN — احفظه في مكان آمن' };
}

function setup() {
  var ss = getSpreadsheet_();
  return ss.getUrl();
}


