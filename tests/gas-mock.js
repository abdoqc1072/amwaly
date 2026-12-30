// بديل بسيط لخدمات Google عشان نختبر Code.gs من غير نت
const fs = require('fs'), vm = require('vm'), path = require('path');
module.exports = key => {
  const S = {}, sheet = n => { let R = [], max = 1000; const pad = i => { while (R.length < i) R.push([]); }; const o = {
    R, getLastRow: () => { let i = R.length; while (i && !R[i - 1].some(x => x !== '' && x !== undefined)) i--; return i; }, getMaxRows: () => max, insertRowsAfter: (_, k) => { max += k; }, deleteRows: (a, k) => { R.splice(a - 1, k); max -= k; },
    getRange: (r, c, h, w) => typeof r === 'string' ? { setNumberFormat() { } } : { getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => (R[r - 1 + i] || [])[c - 1 + j] ?? '')), setValues(v) { if (v.length !== h || v.some(x => x.length !== w)) throw Error('size'); if (r + h - 1 > max) throw Error('out of range'); pad(r - 1 + h); v.forEach((x, i) => x.forEach((y, j) => { if (String(y).length > 50000) throw Error('cell'); R[r - 1 + i][c - 1 + j] = y; })); }, setFontWeight() { } },
    clear() { R.length = 0; return o; }, clearContents() { R.length = 0; }, setFrozenRows() { }, hideSheet() { }, setRightToLeft: () => o, autoResizeColumn: () => o, setColumnWidth: () => o }; return o; };
  const props = { KEY: key }, ss = { getSheetByName: n => S[n] || null, insertSheet: n => S[n] = sheet(n), deleteSheet: x => { Object.keys(S).forEach(k => { if (S[k] === x) delete S[k]; }); } }, cache = {};
  const cx = { console: { error() { } }, SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() { } }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => props[k] = v, getProperties: () => ({ ...props }), deleteProperty: k => delete props[k] }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() { } }) }, Utilities: { getUuid: () => require('crypto').randomUUID(), DigestAlgorithm: { SHA_256: 1 }, computeDigest: (_, s) => [...new Int8Array(require('crypto').createHash('sha256').update(s, 'utf8').digest())] }, CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) }, ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) } };
  vm.createContext(cx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../google-sheet/Code.gs'), 'utf8'), cx); cx.setup();
  const raw = b => JSON.parse(cx.doPost({ postData: { contents: b } }).t);
  return { raw, post: b => raw(JSON.stringify(b)), rows: n => S[n].R, props, sheets: S, cache };
};
