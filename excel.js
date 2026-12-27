/* ملفات إكسل حقيقية (xlsx) بتتعمل على الجهاز نفسه، من غير أي مكتبة ومن غير ما حاجة تتبعت. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js')); else root.Excel = factory(root.Core); })(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const enc = s => new TextEncoder().encode(s);
  const xml = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- ملف zip من غير ضغط ---------- */
  const TAB = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const parts = [], dir = []; let at = 0;
    const head = (n, f) => { const b = new Uint8Array(n), v = new DataView(b.buffer); f(v); return b; };
    files.forEach(([name, text]) => {
      const n = enc(name), d = enc(text), k = crc(d);
      const meta = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 6, 0, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, k, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, n.length, true); };
      dir.push(head(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); meta(v, 6); v.setUint32(42, at, true); }), n);
      parts.push(head(30, v => { v.setUint32(0, 0x04034b50, true); meta(v, 4); }), n, d); at += 30 + n.length + d.length;
    });
    const size = dir.reduce((s, x) => s + x.length, 0), end = head(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true); });
    const all = parts.concat(dir, end), out = new Uint8Array(at + size + 22); let p = 0; all.forEach(x => { out.set(x, p); p += x.length; }); return out;
  }

  /* ---------- الخلايا ----------
     نص، أو رقم، أو {m: قرش}، أو {d: تاريخ}، أو {f: معادلة، v: قيمتها بالقرش}. s بيغيّر الشكل */
  const S = { text: 0, title: 1, head: 2, money: 3, date: 4, sum: 5, bold: 6, int: 7, note: 8, pct: 9, str: 10 };
  const col = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const serial = d => C.diffDays('1899-12-30', d);
  function cell(v, ref) {
    if (v === '' || v == null) return '';
    if (typeof v === 'number') return `<c r="${ref}" s="${S.int}"><v>${v}</v></c>`;
    if (typeof v === 'string') return `<c r="${ref}" s="${S.str}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
    if (v.f) return `<c r="${ref}" s="${v.s ?? S.sum}"><f>${xml(v.f)}</f><v>${v.s === S.pct ? v.v : v.v / 100}</v></c>`;
    if (v.d) return `<c r="${ref}" s="${S.date}"><v>${serial(v.d)}</v></c>`;
    if ('m' in v) return `<c r="${ref}" s="${v.s ?? S.money}"><v>${v.m / 100}</v></c>`;
    return `<c r="${ref}" s="${v.s}" t="inlineStr"><is><t xml:space="preserve">${xml(v.t)}</t></is></c>`;
  }
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]\\-#,##0.00"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/></numFmts><fonts count="5"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="16"/><color rgb="FF47296B"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font><font><sz val="10"/><color rgb="FF6B6375"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF47296B"/></patternFill></fill></fills><borders count="2"><border/><border><top style="thin"><color rgb="FF47296B"/></top></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="11"><xf/><xf fontId="1" applyFont="1" applyAlignment="1"><alignment horizontal="right" readingOrder="2"/></xf><xf fontId="2" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/></xf><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="164" fontId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/><xf fontId="3" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" readingOrder="2"/></xf><xf numFmtId="1" applyNumberFormat="1"/><xf fontId="4" applyFont="1" applyAlignment="1"><alignment horizontal="right" readingOrder="2"/></xf><xf numFmtId="9" applyNumberFormat="1"/><xf applyAlignment="1"><alignment horizontal="right" readingOrder="2"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  /** sheets: [{name, rows, widths, freeze: صف العناوين (من 1), filter}] → بايتات الملف */
  function make(sheets) {
    const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const body = s => {
      const w = s.widths || [], fz = s.freeze;
      return `${X}<worksheet ${ns}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="1" workbookViewId="0">${fz ? `<pane ySplit="${fz}" topLeftCell="A${fz + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/>${w.length ? `<cols>${w.map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${x}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${s.rows.map((r, i) => `<row r="${i + 1}"${r[0] && r[0].s === S.title ? ' ht="26" customHeight="1"' : ''}>${r.map((v, j) => cell(v, col(j) + (i + 1))).join('')}</row>`).join('')}</sheetData>${s.filter && s.rows.length > fz ? `<autoFilter ref="A${fz}:${col(s.rows[fz - 1].length - 1)}${s.rows.length}"/>` : ''}<pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
    };
    return zip([
      ['[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${X}<workbook ${ns} xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', STYLES], ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, body(s)])
    ]);
  }

  /* ---------- التقرير ---------- */
  const TX = { income: 'دخل', expense: 'مصروف', transfer: 'تحويل', in: 'فلوس دخلت', out: 'فلوس خرجت' }, ACC = { cash: 'كاش', bank: 'بنك', wallet: 'محفظة', saving: 'ادخار', credit: 'بطاقة ائتمان', prepaid: 'بطاقة مدفوعة مقدماً' };
  const monthName = m => new Date(m + '-01T12:00').toLocaleDateString('ar-EG-u-nu-latn', { month: 'long' });
  /** key: 'YYYY' للسنة، أو 'YYYY-MM' للشهر */
  function sheets(st, key, t0) {
    t0 = t0 || C.today();
    const year = key.length === 4, from = year ? key + '-01-01' : key + '-01', to = year ? key + '-12-31' : C.addDays(C.addMonths(from, 1), -1), title = year ? 'سنة ' + key : monthName(key) + ' ' + key.slice(0, 4);
    const H = l => l.map(t => ({ t, s: S.head })), T = t => [{ t, s: S.title }], N = t => [{ t, s: S.note }], B = t => ({ t, s: S.bold }), m = v => ({ m: v || 0 }), sum = (c, a, b, v) => ({ f: `SUM(${c}${a}:${c}${b})`, v });
    const nm = id => (st.accounts.find(a => a.id === id) || {}).name || '', cat = id => (st.categories.find(c => c.id === id) || {}).name || '', card = id => { const k = st.cards.find(x => x.id === id); return k ? k.name + (k.last4 ? ' ' + k.last4 : '') : ''; };
    const r = C.report(st, { from, to }), mv = C.movement(st, from, to), tot = f => mv.reduce((s, x) => s + f(x), 0), out = [];

    // الملخص
    const a = [T('أموالي: ' + title), N(to > t0 ? 'لحد يوم ' + t0 + '. الفترة لسه ما خلصتش.' : `من ${from} إلى ${to}`), [], H(['الملخص', 'المبلغ (ج.م)']), ['الدخل', m(r.income)], ['المصروفات', m(r.expense)], [B('الفرق'), { f: 'B5-B6', v: r.net }], ['جمعيات وديون (دخلت ناقص خرجت)', m(r.settleIn - r.settleOut)], ['ضبط أرصدة', m(r.fix)], [], H(['الحساب', 'النوع', 'آخر 4 أرقام', 'أول المدة', 'دخل', 'خرج', 'آخر المدة', 'الحد الائتماني', 'المتاح من الحد'])];
    const s0 = a.length + 1; mv.forEach((x, i) => { const n = s0 + i, cr = x.a.type === 'credit' && x.a.limit; a.push([x.a.name, ACC[x.a.type] || '', x.a.last4 || '', m(x.open), m(x.in), m(x.out), { f: `D${n}+E${n}-F${n}`, v: x.close, s: S.money }, cr ? m(x.a.limit) : '', cr ? { f: `H${n}+G${n}`, v: x.a.limit + x.close, s: S.money } : '']); });
    if (mv.length) { const e = a.length; a.push([B('الإجمالي'), B(''), B(''), sum('D', s0, e, tot(x => x.open)), sum('E', s0, e, tot(x => x.in)), sum('F', s0, e, tot(x => x.out)), sum('G', s0, e, tot(x => x.close))]); }
    a.push([], N('الرصيد بالسالب على بطاقة الائتمان معناه فلوس عليك. التحويل بين حساباتك داخل في «دخل» و«خرج» هنا، ومش محسوب دخل ولا مصروف.'));
    out.push({ name: 'الملخص', rows: a, widths: [34, 18, 14, 15, 15, 15, 15, 16, 16] });

    // المصروفات والدخل حسب النوع
    const kinds = [['المصروفات', 'byCat', r.expense], ['الدخل', 'byIncomeCat', r.income]], c = [];
    if (year) {
      const mo = Array.from({ length: 12 }, (_, i) => key + '-' + String(i + 1).padStart(2, '0')), R = mo.map(x => C.report(st, { from: x + '-01', to: x + '-31' }));
      const b = [T('شهور ' + key), [], H(['الشهر', 'الدخل', 'المصروفات', 'الفرق'])]; mo.forEach((x, i) => b.push([monthName(x), m(R[i].income), m(R[i].expense), { f: `B${i + 4}-C${i + 4}`, v: R[i].net, s: S.money }]));
      b.push([B('الإجمالي'), sum('B', 4, 15, r.income), sum('C', 4, 15, r.expense), sum('D', 4, 15, r.net)]); out.push({ name: 'الشهور', rows: b, widths: [18, 16, 16, 16], freeze: 3 });
      c.push(T('حسب النوع: ' + title), []);
      kinds.forEach(([t, k, all]) => {
        const l = Object.entries(r[k]).sort((x, y) => y[1] - x[1]); if (!l.length) return; c.push(H([t, ...mo.map(monthName), 'الإجمالي'])); const s = c.length + 1;
        l.forEach(([id, v]) => { const n = c.length + 1; c.push([cat(id) || id, ...R.map(x => m(x[k][id])), { f: `SUM(B${n}:M${n})`, v }]); }); const e = c.length;
        c.push([B('الإجمالي'), ...R.map((x, i) => sum(col(i + 1), s, e, Object.values(x[k]).reduce((p, q) => p + q, 0))), sum('N', s, e, all)], []);
      });
      out.push({ name: 'حسب النوع', rows: c, widths: [22, ...mo.map(() => 12), 15] });
    } else {
      c.push(T('حسب النوع: ' + title), []);
      kinds.forEach(([t, k, all]) => { const l = Object.entries(r[k]).sort((x, y) => y[1] - x[1]); if (!l.length) return; c.push(H([t, 'المبلغ', 'النسبة'])); const s = c.length + 1, e = c.length + l.length; l.forEach(([id, v], i) => c.push([cat(id) || id, m(v), { f: `B${s + i}/B$${e + 1}`, v: v / all, s: S.pct }])); c.push([B('الإجمالي'), sum('B', s, e, all)], []); });
      out.push({ name: 'حسب النوع', rows: c.length > 2 ? c : c.concat([['مفيش مصروفات ولا دخل في الفترة دي.']]), widths: [24, 16, 12] });
    }

    // الحركات
    const tx = st.txs.filter(t => C.live(t) && t.date >= from && t.date <= to).sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : x.createdAt < y.createdAt ? -1 : 1);
    out.push({ name: 'الحركات', rows: [H(['التاريخ', 'النوع', 'الوصف', 'التصنيف', 'الحساب', 'الكارت', 'إلى حساب', 'المبلغ', 'الرسوم', 'رقم المرجع']), ...tx.map(t => [{ d: t.date }, TX[t.type], t.desc || '', cat(t.cat), nm(t.accountId), card(t.cardId), t.toAccountId ? nm(t.toAccountId) : '', m(t.amount), t.fee ? m(t.fee) : '', t.ref || ''])], widths: [13, 14, 34, 16, 18, 20, 18, 14, 10, 18], freeze: 1, filter: true });

    // المواعيد: اللي اتأكد واللي لسه
    const paid = new Map(); st.txs.forEach(t => { if (C.live(t) && t.link) paid.set(t.link.kind + ':' + t.link.id + ':' + (t.link.n ?? 0), t); });
    const due = [], set = C.done(st), take = (kind, list, label, name, amount) => list.forEach(p => C.schedule(st, kind, p, to, set).filter(o => o.due >= from).forEach(o => { const t = paid.get(kind + ':' + p.id + ':' + o.n), many = p.count > 1; due.push([{ d: o.due }, label, name(p), many ? `${o.n + 1} من ${p.count}` : '', m(amount(p)), t ? m(t.amount) : '', t ? { d: t.date } : '', t ? 'اتأكد' : (p.skip || []).includes(o.n) ? 'اتخطى' : o.done ? 'مدفوع قبل التسجيل' : o.due < t0 ? 'متأخر' : 'لسه']); }));
    take('income', st.incomes, 'دخل', p => p.name, p => p.amount); take('gam', st.gams, 'جمعية', p => p.name, p => p.share); take('plan', st.plans, 'قسط', p => p.item, p => p.installment); take('bill', st.bills, 'فاتورة', p => p.name, p => p.amount);
    if (due.length) out.push({ name: 'المواعيد', rows: [H(['الميعاد', 'النوع', 'الاسم', 'رقم القسط', 'المطلوب', 'اللي اتدفع أو اتقبض', 'تاريخ التأكيد', 'الحالة']), ...due.sort((x, y) => x[0].d < y[0].d ? -1 : x[0].d > y[0].d ? 1 : 0)], widths: [13, 12, 28, 12, 14, 20, 15, 18], freeze: 1, filter: true });
    return { title, sheets: out };
  }
  const file = (st, key, t0) => make(sheets(st, key, t0).sheets);
  return { zip, make, sheets, file, monthName };
});
