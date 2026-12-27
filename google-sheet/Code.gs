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
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key || !q || q.key !== key) return out_({ error: 'key' });
  const lock = LockService.getScriptLock(); // جهاز واحد بس يكتب في اللحظة
  if (!lock.tryLock(20000)) return out_({ error: 'busy' });
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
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
function data_(ss) {
  let s = ss.getSheetByName(DATA);
  if (!s) {
    s = ss.insertSheet(DATA);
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

function sync_(ss, q) {
  const s = data_(ss), d = read_(s), epoch = epoch_(d);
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
function replace_(ss, q) {
  const s = data_(ss), d = read_(s), rev = d.rev + 1, epoch = String(q.epoch || '');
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
