/**
 * أموالي: الوسيط بين التطبيق وGoogle Sheet.
 * الصق الكود ده كله في Extensions > Apps Script، وشغّل setup مرة واحدة.
 *
 * @OnlyCurrentDoc  الكود يقدر يفتح الشيت ده بس، مش باقي ملفاتك.
 */
const DATA = '_data';      // قاعدة البيانات نفسها. ما تعدلش فيها بإيدك
const LINK = 'الربط';      // فيها مفتاح الربط
const VIEWS = ['الحسابات', 'الحركات', 'الجمعيات', 'الأقساط', 'الديون', 'الفواتير', 'الدخل الثابت']; // للعرض بس، بتتكتب من جديد كل مرة

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  data_(ss);
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('KEY')) p.setProperty('KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  const s = ss.getSheetByName(LINK) || ss.insertSheet(LINK, 0);
  s.clear();
  s.getRange(1, 1, 3, 2).setValues([
    ['مفتاح الربط', p.getProperty('KEY')],
    ['مهم', 'أي حد معاه المفتاح ورابط Web app يقدر يشوف بياناتك. ما تبعتهمش لحد، وما تحطهمش على GitHub.'],
    ['لو اتسرب', 'شغّل newKey من Apps Script، واربط أجهزتك بالمفتاح الجديد.']
  ]);
  s.setRightToLeft(true).autoResizeColumn(1).setColumnWidth(2, 620);
}

/** مفتاح جديد: كل الأجهزة هتتفصل لحد ما تربطها بيه */
function newKey() {
  PropertiesService.getScriptProperties().deleteProperty('KEY');
  setup();
}

function doGet() {
  return ContentService.createTextOutput('أموالي: الرابط شغال. انسخه وحطه في إعدادات التطبيق.');
}

function doPost(e) {
  let q;
  try { q = JSON.parse(e.postData.contents); } catch (x) { return out_({ error: 'bad' }); }
  if (q && q.op === 'invite') return out_(invite_(q)); // للمدعوين: من غير مفتاح، ومش بيرجّع أي بيانات
  const user = q && Object.prototype.hasOwnProperty.call(USER_OPS, String(q.op)) ? USER_OPS[q.op] : null; // المستخدمين: برقم الموبايل، من غير مفتاح الشيت
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!user && (!key || !q || q.key !== key)) return out_({ error: 'key' });
  const lock = LockService.getScriptLock(); // جهاز واحد بس يكتب في اللحظة
  if (!lock.tryLock(20000)) return out_({ error: 'busy' });
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (user) return out_(user(ss, q));
    if (String(q.op).indexOf('user') === 0) return out_(users_(ss, q));
    if (q.op === 'sync') return out_(sync_(ss, q));
    if (q.op === 'replace') return out_(replace_(ss, q));
    if (q.op === 'joined') return out_({ ok: true, joined: joined_() });
    if (q.op === 'tables') return out_(tables_(ss, q));
    return out_({ error: 'bad' });
  } catch (x) {
    console.error(x);
    return out_({ error: 'server', message: String(x && x.message || x) });
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/**
 * الدعوات: كل دعوة ليها كود سري وإيميل واحد. أول ما الشخص يدخل، الكود بيتقفل عليه.
 * الرد نعم أو لا بس.
 */
function invite_(q) {
  const code = String(q.code || ''), email = String(q.email || '').trim().toLowerCase();
  if (!/^\w{24,80}$/.test(code) || !/^[^\s@]{1,64}@[^\s@]{3,120}$/.test(email)) return { error: 'invite' };
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DATA);
  if (!s) return { error: 'invite' };
  const d = read_(s), pre = epoch_(d) + '~invites~';
  let v = null;
  d.rows.forEach(r => { if (r[1] && String(r[0]).indexOf(pre) === 0) { const x = JSON.parse(r[1]).v; if (x && x.code === code) v = x; } });
  if (!v || v.off) return { error: 'invite' };
  if (String(v.email || '').toLowerCase() !== email) return { error: 'email' };
  const p = PropertiesService.getScriptProperties(), k = 'J_' + v.id;
  if (!p.getProperty(k)) p.setProperty(k, JSON.stringify({ at: new Date().toISOString() }));
  return { ok: true };
}

function joined_() {
  const all = PropertiesService.getScriptProperties().getProperties(), o = {};
  Object.keys(all).forEach(k => { if (k.indexOf('J_') === 0) o[k.slice(2)] = JSON.parse(all[k]).at; });
  return o;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** كل صف: المعرف، البيانات (فاضية = محذوف)، رقم التعديل */
function data_(ss, name) {
  name = name || DATA;
  let s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    s.getRange('A:B').setNumberFormat('@');
    s.getRange(1, 1, 1, 3).setValues([['id', 'json', 'rev']]);
    s.setFrozenRows(1);
    s.hideSheet();
  }
  return s;
}

function read_(s) {
  const n = s.getLastRow() - 1;
  const rows = n > 0 ? s.getRange(2, 1, n, 3).getValues() : [];
  let rev = 0;
  const at = {};
  rows.forEach((r, i) => { at[r[0]] = i; rev = Math.max(rev, Number(r[2]) || 0); });
  return { rows, at, rev };
}

function epoch_(d) {
  const i = d.at.root;
  try { return i === undefined ? '' : JSON.parse(d.rows[i][1]).epoch || ''; } catch (x) { return ''; }
}

function append_(s, rows) {
  if (!rows.length) return;
  const from = s.getLastRow() + 1, need = from + rows.length - 1 - s.getMaxRows();
  if (need > 0) s.insertRowsAfter(s.getMaxRows(), need + 200);
  s.getRange(from, 1, rows.length, 3).setValues(rows);
}

function sync_(ss, q, name) {
  const s = data_(ss, name), d = read_(s), epoch = epoch_(d);
  // تعديل جاي من جهاز لسه على نسخة قديمة (قبل استرجاع أو مسح) بنتجاهله
  const ops = (q.ops || []).filter(o => epoch && String(o[0]).indexOf(epoch + '~') === 0);
  const since = Number(q.since) || 0, full = since > d.rev || !since;
  if (ops.length) {
    const rev = d.rev + 1, add = [];
    ops.forEach(o => {
      const row = [String(o[0]), o[1] ? String(o[1]) : '', rev], i = d.at[row[0]];
      if (row[1].length > 49000) throw new Error('السجل أكبر من المسموح');
      if (i === undefined) { if (row[1]) { d.at[row[0]] = d.rows.length; d.rows.push(row); add.push(row); } }
      else {
        d.rows[i] = row;
        const k = add.findIndex(x => x[0] === row[0]);
        if (k >= 0) add[k] = row; else s.getRange(i + 2, 1, 1, 3).setValues([row]);
      }
    });
    append_(s, add);
    d.rev = rev;
  }
  return { ok: true, rev: d.rev, epoch: epoch, full: full, docs: d.rows.filter(r => full ? r[1] : r[2] > since).map(r => [r[0], r[1]]) };
}

/** استبدال كل البيانات: الجديد يتكتب الأول، وبعده root يتحول عليه، والقديم يتمسح في الآخر */
function replace_(ss, q, name) {
  const s = data_(ss, name), d = read_(s), rev = d.rev + 1, epoch = String(q.epoch || '');
  if (!/^\w{4,60}$/.test(epoch) || !Array.isArray(q.docs)) return { error: 'bad' };
  if (q.onlyIfEmpty && epoch_(d)) return { error: 'exists' };
  const rows = q.docs.map(o => [String(o[0]), String(o[1]), rev]);
  if (rows.some(r => r[0].indexOf(epoch + '~') !== 0 || r[1].length > 49000)) return { error: 'bad' };
  const old = d.rows.length;
  append_(s, rows.concat([['root', JSON.stringify({ epoch: epoch }), rev]]));
  SpreadsheetApp.flush();
  if (old) s.deleteRows(2, old);
  return { ok: true, rev: rev };
}

/** جداول مقروءة ليك. التعديل فيها ما بيأثرش على التطبيق */
function tables_(ss, q) {
  VIEWS.forEach(name => {
    const t = q.tables && q.tables[name];
    if (!Array.isArray(t) || !t.length) return;
    const w = t[0].length, s = ss.getSheetByName(name) || ss.insertSheet(name);
    // علامة ' بتمنع أي نص يبدأ بـ = إنه يشتغل كمعادلة
    const v = t.map(r => r.slice(0, w).map(x => typeof x === 'number' ? x : /^[=+\-@]/.test(String(x)) ? "'" + x : String(x)));
    s.clearContents();
    if (s.getMaxRows() < v.length) s.insertRowsAfter(s.getMaxRows(), v.length - s.getMaxRows());
    s.getRange(1, 1, v.length, w).setValues(v);
    s.getRange(1, 1, 1, w).setFontWeight('bold');
    s.setFrozenRows(1);
    s.setRightToLeft(true);
  });
  return { ok: true };
}

/* ---------- المستخدمين: رقم موبايل وباسورد ----------
   الباسورد نفسه عمره ما بيوصل هنا. الجهاز بيبعت بصمة منه، وإحنا بنحفظ بصمة البصمة.
   وبيانات كل مستخدم بتوصل متشفرة بمفتاح عنده هو، في صفحة لوحدها اسمها u_... */
const TRIES = 5, WAIT = 15 * 60000, OPEN_DAYS = 7, STAY_DAYS = 120;
const HEX = /^[0-9a-f]{64}$/, B64 = /^[A-Za-z0-9+\/=]{20,400}$/;

const USER_OPS = {
  /** الرقم ده مضاف؟ وعمل باسورد ولا لسه؟ */
  ustart: (ss, q) => {
    const c = CacheService.getScriptCache(), n = Number(c.get('asks')) || 0;
    if (n > 200) return { error: 'slow' }; // حد بيجرب أرقام كتير
    c.put('asks', String(n + 1), 600);
    const u = user_(q.phone); if (!u) return { error: 'nouser' };
    if (u.off) return { error: 'off' };
    if (u.auth) return { ok: true, state: 'active', salt: u.salt };
    return Date.now() > u.until ? { error: 'late' } : { ok: true, state: 'new', name: u.name };
  },
  ucreate: (ss, q) => {
    const u = user_(q.phone); if (!u) return { error: 'nouser' };
    if (u.off) return { error: 'off' }; if (u.auth) return { error: 'exists' }; if (Date.now() > u.until) return { error: 'late' };
    if (!creds_(u, q) || !recover_(u, q)) return { error: 'bad' };
    u.joined = new Date().toISOString(); u.fails = 0; u.tokens = [];
    return enter_(u);
  },
  ulogin: (ss, q) => {
    const u = user_(q.phone); if (!u || !u.auth) return { error: 'nouser' };
    return check_(u, u.auth, q.auth) || enter_(u);
  },
  /** نسي الباسورد: كود الاسترجاع بيرجّع المفتاح المتشفر، والجهاز يفكه ويبعت باسورد جديد */
  urecover: (ss, q) => {
    const u = user_(q.phone); if (!u || !u.auth) return { error: 'nouser' };
    const no = check_(u, u.rauth, q.rauth); if (no) return no;
    if (!q.auth) return { ok: true, rwrap: u.rwrap };
    if (!creds_(u, q)) return { error: 'bad' };
    u.tokens = []; return enter_(u);
  },
  /** تغيير الباسورد أو كود الاسترجاع، والباسورد الحالي مطلوب */
  uset: (ss, q) => {
    const u = user_(q.phone), no = member_(u, q) || check_(u, u.auth, q.old); if (no) return no;
    if (q.auth) { if (!creds_(u, q)) return { error: 'bad' }; u.tokens = u.tokens.filter(t => t.h === sha_(q.token)); } // باقي الأجهزة تدخل من جديد
    else if (!recover_(u, q)) return { error: 'bad' };
    put_(u); return { ok: true };
  },
  usync: (ss, q) => {
    const u = user_(q.phone), no = member_(u, q); if (no) return no;
    const day = Math.floor(Date.now() / 86400000), t = u.tokens.find(x => x.h === sha_(q.token));
    if (t.d !== day || u.seen !== day) { t.d = u.seen = day; put_(u); }
    return sync_(ss, q, 'u_' + u.id);
  },
  ureplace: (ss, q) => { const u = user_(q.phone); return member_(u, q) || replace_(ss, q, 'u_' + u.id); },
  uout: (ss, q) => { const u = user_(q.phone); if (!member_(u, q)) { u.tokens = u.tokens.filter(t => t.h !== sha_(q.token)); put_(u); } return { ok: true }; }
};

/** الأدمن بس (بمفتاح الشيت): إضافة وإيقاف وحذف. مفيش طريقة يشوف بيها بيانات حد */
function users_(ss, q) {
  const p = PropertiesService.getScriptProperties();
  const drop = id => { const s = ss.getSheetByName('u_' + id); if (s) ss.deleteSheet(s); };
  if (q.op === 'users') {
    const all = p.getProperties();
    return { ok: true, users: Object.keys(all).filter(k => k.indexOf('U_') === 0).map(k => JSON.parse(all[k])).sort((a, b) => a.at < b.at ? 1 : -1)
      .map(u => ({ phone: u.phone, name: u.name, at: u.at, off: !!u.off, joined: u.joined || '', seen: u.seen ? new Date(u.seen * 86400000).toISOString().slice(0, 10) : '', late: !u.auth && Date.now() > u.until })) };
  }
  let u = user_(q.phone);
  if (q.op === 'userAdd') {
    const name = String(q.name || '').trim().slice(0, 40);
    if (!/^[1-9]\d{7,14}$/.test(String(q.phone)) || !name) return { error: 'bad' };
    if (u && u.auth) return { error: 'exists' };
    u = u || { id: Utilities.getUuid().replace(/-/g, '').slice(0, 16), phone: String(q.phone), at: new Date().toISOString() };
    u.name = name; u.off = false; u.until = Date.now() + OPEN_DAYS * 86400000;
    put_(u); return { ok: true };
  }
  if (!u) return { error: 'nouser' };
  if (q.op === 'userOff') { u.off = !!q.off; put_(u); return { ok: true }; }
  if (q.op === 'userReset') { drop(u.id); put_({ id: Utilities.getUuid().replace(/-/g, '').slice(0, 16), phone: u.phone, name: u.name, at: u.at, until: Date.now() + OPEN_DAYS * 86400000 }); return { ok: true }; }
  if (q.op === 'userDel') { drop(u.id); p.deleteProperty('U_' + u.phone); return { ok: true }; }
  return { error: 'bad' };
}

function user_(phone) {
  if (!/^[1-9]\d{7,14}$/.test(String(phone))) return null;
  const s = PropertiesService.getScriptProperties().getProperty('U_' + phone);
  return s ? JSON.parse(s) : null;
}
function put_(u) { PropertiesService.getScriptProperties().setProperty('U_' + u.phone, JSON.stringify(u)); }
function sha_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s)).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
function creds_(u, q) {
  if (!HEX.test(q.auth) || !/^\w{16,64}$/.test(q.salt) || !B64.test(q.wrap)) return false;
  u.salt = q.salt; u.auth = sha_(q.auth); u.wrap = q.wrap; u.fails = 0; return true;
}
function recover_(u, q) {
  if (!HEX.test(q.rauth) || !B64.test(q.rwrap)) return false;
  u.rauth = sha_(q.rauth); u.rwrap = q.rwrap; return true;
}
/** null لو صح. بعد 5 محاولات غلط الدخول بيقف ربع ساعة */
function check_(u, want, got) {
  if (u.off) return { error: 'off' };
  if (u.stop && Date.now() < u.stop) return { error: 'wait', mins: Math.ceil((u.stop - Date.now()) / 60000) };
  if (HEX.test(got) && sha_(got) === want) { if (u.fails || u.stop) { u.fails = 0; u.stop = 0; put_(u); } return null; }
  u.fails = (u.fails || 0) + 1; if (u.fails >= TRIES) { u.fails = 0; u.stop = Date.now() + WAIT; }
  put_(u); return u.stop && Date.now() < u.stop ? { error: 'wait', mins: Math.ceil(WAIT / 60000) } : { error: 'pass', left: TRIES - u.fails };
}
function enter_(u) {
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), day = Math.floor(Date.now() / 86400000);
  u.tokens = (u.tokens || []).filter(t => day - t.d < STAY_DAYS).slice(-7).concat({ h: sha_(token), d: day }); u.seen = day; put_(u);
  return { ok: true, token: token, id: u.id, name: u.name, wrap: u.wrap };
}
function member_(u, q) {
  if (!u) return { error: 'session' };
  if (u.off) return { error: 'off' };
  const h = sha_(q.token || ''), day = Math.floor(Date.now() / 86400000);
  return (u.tokens || []).some(t => t.h === h && day - t.d < STAY_DAYS) ? null : { error: 'session' };
}
