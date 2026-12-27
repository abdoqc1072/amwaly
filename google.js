/* الدخول بجوجل، وحفظ البيانات في شيت على Drive الشخص نفسه.
   الإذن drive.file: التطبيق بيشوف الملفات اللي هو عملها بس.
   _data هنا سجل بيتضاف عليه وما بيتعدلش: آخر صف لكل معرف هو الصح، فالجهازين ما بيكتبوش فوق بعض. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'), require('./sheet.js'));
  else root.Drive = factory(root.Core, root.SheetLib).live(root);
})(typeof self !== 'undefined' ? self : this, function (C, L) {
  'use strict';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file', DRIVE = 'https://www.googleapis.com/drive/v3/', SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
  const VIEWS = ['الحسابات', 'الحركات', 'الجمعيات', 'الأقساط', 'الديون', 'الفواتير', 'الدخل الثابت'], DATA = 101, HEAD = 'id';
  const cell = v => ({ userEnteredValue: { stringValue: String(v) } }), row = a => ({ values: a.map(cell) });
  const setGen = g => ({ updateCells: { start: { sheetId: DATA, rowIndex: 0, columnIndex: 2 }, rows: [row([g])], fields: 'userEnteredValue' } });
  const addView = (n, i) => ({ addSheet: { properties: { sheetId: 201 + i, title: n, index: i, rightToLeft: true, gridProperties: { rowCount: n === 'الحركات' ? 5200 : 1000, columnCount: 12, frozenRowCount: 1 } } } });
  const epochOf = m => { try { return JSON.parse(m.get('root') || '{}').epoch || ''; } catch { return ''; } };

  /** api(الطريقة، الرابط، الجسم) → JSON، وبيرمي {code} لو فشل */
  function transport(api) {
    const vals = (f, r) => api('GET', SHEETS + f + '/values:batchGet?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE&' + r.map(x => 'ranges=' + encodeURIComponent(x)).join('&')).then(j => j.valueRanges.map(v => v.values || []));
    async function pull(f, since) {
      let part = null;
      if (since && since.n) {
        // بنبدأ من آخر صف نعرفه. لو اتغيّر، يبقى الشيت اتعدل بإيد أو رجع لنسخة أقدم، فبنقرا من الأول
        try { const [g, r] = await vals(f, ['_data!C1', `_data!A${since.n + 1}:B`]); if (((g[0] || [])[0]) === since.gen && r.length && r[0][0] === since.last) part = r.slice(1); } catch (e) { if (e.code !== 'range') throw e; }
      }
      const full = !part; let gen = since && since.gen, n = since ? since.n : 0, last = since && since.last;
      if (full) { const [g, r] = await vals(f, ['_data!C1', '_data!A1:B']); gen = (g[0] || [])[0]; if ((r[0] || [])[0] !== HEAD) throw { code: 'gone' }; part = r.slice(1); n = 0; last = HEAD; }
      const m = new Map(); part.forEach(r => { if (r[0]) m.set(String(r[0]), r[1] ? String(r[1]) : ''); });
      if (part.length) { n += part.length; last = part[part.length - 1][0]; }
      return { ok: true, full, rev: { n, gen, last }, docs: [...m], epoch: full ? epochOf(m) : '' };
    }
    const push = (f, reqs) => api('POST', SHEETS + f + ':batchUpdate', { requests: reqs });
    const append = l => ({ appendCells: { sheetId: DATA, rows: l.map(row), fields: 'userEnteredValue' } });
    return {
      async sync(c, b) {
        let ops = b.ops || [], since = b.since || null, first = null;
        if (ops.length && b.retry) {
          // المحاولة اللي فاتت ممكن تكون وصلت من غير ما نعرف
          first = await pull(c.file, since); const m = new Map(first.docs); ops = ops.filter(([id, v]) => !m.has(id)); since = first.rev;
        }
        if (ops.length) { if (ops.some(o => o[1] && o[1].length > 49000)) throw { code: 'server', message: 'السجل أكبر من المسموح' }; await push(c.file, [append(ops.map(([id, v]) => [id, v || '']))]); }
        const r = await pull(c.file, since); if (!first || r.full) return r;
        const m = new Map(first.docs); r.docs.forEach(([k, v]) => m.set(k, v)); return { ...r, full: first.full, epoch: first.full ? epochOf(m) : '', docs: [...m] };
      },
      async replace(c, b) {
        const old = await pull(c.file, null); if (b.onlyIfEmpty && old.epoch) throw { code: 'exists' };
        const gen = 'g' + C.uid(), rows = b.docs.concat([['root', JSON.stringify({ epoch: b.epoch })]]), reqs = [append(rows)];
        if (old.rev.n) reqs.push({ deleteDimension: { range: { sheetId: DATA, dimension: 'ROWS', startIndex: 1, endIndex: old.rev.n + 1 } } });
        await push(c.file, reqs.concat(setGen(gen))); // كله مرة واحدة أو ولا حاجة
        return { ok: true, rev: { n: rows.length, gen, last: 'root' } };
      },
      async tables(c, t) {
        const go = async () => { await api('POST', SHEETS + c.file + '/values:batchClear', { ranges: VIEWS.map(n => `'${n}'`) }); await api('POST', SHEETS + c.file + '/values:batchUpdate', { valueInputOption: 'RAW', data: VIEWS.map(n => ({ range: `'${n}'!A1`, values: t[n] })) }); };
        try { await go(); } catch (e) { if (e.code !== 'range') throw e; const j = await api('GET', SHEETS + c.file + '?fields=sheets.properties'), have = j.sheets.map(s => s.properties); const miss = VIEWS.map((n, i) => [n, i]).filter(([n, i]) => !have.some(p => p.title === n)); if (!miss.length) throw e; await push(c.file, miss.map(([n, i]) => { const q = addView(n, i); if (have.some(p => p.sheetId === 201 + i)) delete q.addSheet.properties.sheetId; delete q.addSheet.properties.index; return q; })); await go(); }
      },
      /** يلاقي شيت «أموالي» على Drive الشخص، أو يعمله */
      async open() {
        const email = (await api('GET', DRIVE + 'about?fields=user(emailAddress)')).user.emailAddress;
        const find = async () => (await api('GET', DRIVE + 'files?orderBy=createdTime&pageSize=10&fields=files(id)&q=' + encodeURIComponent("appProperties has { key='amwaly' and value='db' } and trashed=false"))).files;
        let l = await find();
        if (!l.length) { await api('POST', DRIVE + 'files?fields=id', { name: 'أموالي', mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { amwaly: 'db' } }); for (let i = 0; i < 4 && !(l = await find()).length; i++) await new Promise(r => setTimeout(r, 800 * (i + 1))); }
        if (!l.length) throw { code: 'server', message: 'الملف اتعمل بس لسه مش ظاهر. جرّب تاني بعد دقيقة.' };
        const file = l[0].id, meta = (await api('GET', SHEETS + file + '?fields=sheets.properties')).sheets.map(s => s.properties);
        if (!meta.some(p => p.sheetId === DATA)) await push(file, [...VIEWS.map(addView), { addSheet: { properties: { sheetId: DATA, title: '_data', hidden: true, gridProperties: { rowCount: 1000, columnCount: 3, frozenRowCount: 1 } } } },
          { updateCells: { start: { sheetId: DATA, rowIndex: 0, columnIndex: 0 }, rows: [row([HEAD, 'json', 'g' + C.uid()])], fields: 'userEnteredValue' } },
          ...VIEWS.map((n, i) => ({ repeatCell: { range: { sheetId: 201 + i, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } })), ...meta.map(p => ({ deleteSheet: { sheetId: p.sheetId } }))]);
        return { file, email };
      },
      me: async () => (await api('GET', DRIVE + 'about?fields=user(emailAddress)')).user.emailAddress
    };
  }
  /** معنى أخطاء جوجل */
  function errorOf(status, j) {
    const e = (j && j.error) || {}, why = JSON.stringify(e);
    if (status === 401) return { code: 'auth' };
    if (status === 429 || status >= 500 || /rateLimit|RATE_LIMIT/i.test(why)) return { code: 'busy' };
    if (status === 404) return { code: 'gone' };
    if (status === 400 && /range|grid limits/i.test(e.message || '')) return { code: 'range' };
    return { code: 'server', message: String(e.message || status).slice(0, 200) };
  }

  function live(win) {
    const TOK = 'amwaly_gtok', id = (win.AMWALY && win.AMWALY.googleClientId) || '', ok = /^[\w-]+\.apps\.googleusercontent\.com$/.test(id);
    let tok = null, client = null, wait = null, loading = null; try { tok = JSON.parse(localStorage.getItem(TOK)); } catch { }
    const keep = t => { tok = t; try { t ? localStorage.setItem(TOK, JSON.stringify(t)) : localStorage.removeItem(TOK); } catch { } };
    async function api(method, url, body) {
      if (!tok || Date.now() > tok.exp - 60000) throw { code: 'auth' };
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), 45000); let r, j = null;
      try { r = await fetch(url, { method, headers: { Authorization: 'Bearer ' + tok.t, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: ac.signal, credentials: 'omit' }); try { j = await r.json(); } catch { } } catch { throw { code: 'net' }; } finally { clearTimeout(t); }
      if (r.ok) return j || {}; const e = errorOf(r.status, j); if (e.code === 'auth') keep(null); throw e;
    }
    const tp = transport(api);
    const say = e => ({ auth: 'الدخول بجوجل خلص وقته. دوس «كمّل بجوجل».', net: 'مقدرناش نوصل لجوجل. اتأكد من الإنترنت.', busy: 'جوجل مشغولة دلوقتي. جرّب بعد شوية.', gone: 'مش لاقيين شيت «أموالي» على Drive بتاعك. لو مسحته، رجّعه من سلة المهملات وحدّث الصفحة.', scope: 'محتاجين موافقتك على إنشاء ملف «أموالي» على Drive. ادخل تاني وعلّم على الإذن.', closed: 'نافذة جوجل اتقفلت قبل ما تكمل. جرّب تاني.', popup: 'المتصفح منع نافذة جوجل. اسمح بالنوافذ المنبثقة للموقع، أو افتح اللينك من Chrome أو Safari.', other: 'ده أكونت مختلف عن اللي بياناتك عليه.', exists: 'فيه بيانات على الأكونت ده بالفعل. جرّب تاني.', load: 'صفحة الدخول بتاعة جوجل لسه بتحمّل. استنى ثانية وجرّب تاني.', server: 'جوجل رجّعت خطأ: ' + (e.message || '') }[e.code] || 'الدخول بجوجل ما كملش. جرّب تاني.');
    const E = L.engine(win, { ...tp, name: 'amwaly_google', id: c => c.file, valid: c => !!c && /^[\w-]{10,200}$/.test(c.file || '') && typeof c.email === 'string', say });
    const settle = (k, v) => { const w = wait; wait = null; if (w) w[k](v); };
    E.enabled = ok;
    /** نحمّل مكتبة جوجل بدري، عشان النافذة تفتح مع الضغطة على طول */
    E.prepare = () => {
      if (!ok || client) return; if (loading) return loading;
      return loading = new Promise(res => {
        const s = win.document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
        s.onerror = () => { loading = null; s.remove(); res(false); };
        s.onload = () => {
          client = win.google.accounts.oauth2.initTokenClient({ client_id: id, scope: SCOPE, callback(r) { if (r.error) return settle('rej', { code: r.error === 'access_denied' ? 'closed' : 'server', message: r.error }); if (!String(r.scope || '').split(' ').includes(SCOPE)) return settle('rej', { code: 'scope' }); keep({ t: r.access_token, exp: Date.now() + Number(r.expires_in || 0) * 1000 }); settle('res'); }, error_callback(e) { settle('rej', { code: e && e.type === 'popup_failed_to_open' ? 'popup' : 'closed' }); } }); res(true);
        };
        win.document.head.append(s);
      });
    };
    /** لازم تتنده من ضغطة المستخدم مباشرة */
    E.sign = email => { if (!client) { E.prepare(); return Promise.reject({ code: 'load' }); } settle('rej', { code: 'closed' }); return new Promise((res, rej) => { wait = { res, rej }; client.requestAccessToken(email ? { prompt: '', login_hint: email } : { prompt: 'select_account' }); }); };
    E.openFile = tp.open; E.me = tp.me; E.forget = () => keep(null);
    E.resume = async () => { const c = E.cfg(); await E.sign(c.email); if ((await tp.me()).toLowerCase() !== c.email.toLowerCase()) { keep(null); throw { code: 'other' }; } await E.sync(); };
    const un = E.unlink; E.unlink = async () => { keep(null); await un(); };
    return E;
  }
  return { transport, errorOf, live, SCOPE };
});
