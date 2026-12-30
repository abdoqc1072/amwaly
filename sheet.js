/* الربط مع Google Sheet. كل حساب أو حركة أو جمعية صف لوحده في _data،
   فتعديل حاجة من الموبايل ما يمسحش حاجة اتعملت من اللاب.
   نسخة من البيانات بتفضل على الجهاز، فالتطبيق بيفتح ويسجل حتى من غير نت، ويزامن بعدين. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else { root.SheetLib = factory(root.Core); root.Sheet = root.SheetLib.live(root); }
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const LOGS = ['txs', 'audit'], ITEMS = ['accounts', 'cards', 'gams', 'plans', 'debts', 'bills', 'incomes', 'reminders', 'messages', 'invites'], ONE = ['categories', 'budgets', 'settings'];
  const strip = t => { const o = { ...t }; delete o.reversedBy; delete o.updatedAt; return o; };
  const stable = v => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])])) : v;
  const same = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));
  const epochOf = d => { try { return JSON.parse(d.get('root') || '{}').epoch || ''; } catch { return ''; } };

  /** الصفوف (معرف → نص JSON) إلى حالة التطبيق. null يعني الشيت لسه فاضي */
  function fromDocs(docs) {
    const e = epochOf(docs); if (!e) return null;
    const st = C.blank(), pre = e + '~'; ITEMS.concat(LOGS).forEach(k => st[k] = []);
    for (const [id, s] of docs) {
      if (!id.startsWith(pre) || !s) continue; const k = id.split('~')[1], d = JSON.parse(s);
      if (LOGS.includes(k)) st[k].push(d); else if (ITEMS.includes(k)) st[k].push([d.o || 0, d.v]); else if (ONE.includes(k)) st[k] = d;
    }
    ITEMS.forEach(k => st[k] = st[k].sort((a, b) => a[0] - b[0] || (a[1].id < b[1].id ? -1 : 1)).map(x => x[1]));
    return C.heal(st);
  }
  /** الفرق بين المحفوظ والجديد: [المعرف، نص JSON أو null للحذف] */
  function diff(docs, st) {
    const pre = epochOf(docs) + '~', out = [], put = (id, v) => out.push([id, JSON.stringify(v)]);
    ONE.forEach(k => { const d = docs.get(pre + k); if (!d || !same(JSON.parse(d), st[k])) put(pre + k, st[k]); });
    LOGS.forEach(k => st[k].forEach(x => { const id = pre + k + '~' + x.id; if (!docs.get(id)) put(id, k === 'txs' ? strip(x) : x); }));
    const now = {}; ITEMS.forEach(k => now[k] = new Set());
    const old = {}; for (const [id, s] of docs) { const p = id.split('~'); if (s && id.startsWith(pre) && ITEMS.includes(p[1])) (old[p[1]] = old[p[1]] || new Map()).set(id, JSON.parse(s)); }
    ITEMS.forEach(k => {
      const was = old[k] || new Map(); let top = 0; was.forEach(d => top = Math.max(top, d.o || 0));
      st[k].forEach(x => { const id = pre + k + '~' + x.id, d = was.get(id); now[k].add(id); if (!d) put(id, { o: ++top, v: x }); else if (!same(d.v, x)) put(id, { o: d.o || 0, v: x }); });
      was.forEach((_, id) => { if (!now[k].has(id)) out.push([id, null]); });
    });
    return out;
  }
  const whole = (st, epoch) => diff(new Map([['root', JSON.stringify({ epoch })]]), st);

  /** الجداول المقروءة في الشيت */
  function tables(st) {
    const b = C.balances(st), n = id => (st.accounts.find(a => a.id === id) || {}).name || '', cat = id => (st.categories.find(c => c.id === id) || {}).name || '', m = v => (v || 0) / 100, set = C.done(st);
    const T = { income: 'دخل', expense: 'مصروف', transfer: 'تحويل', in: 'دخلت (تسوية)', out: 'خرجت (تسوية)' }, A = { cash: 'كاش', bank: 'بنك', wallet: 'محفظة', saving: 'ادخار', credit: 'بطاقة ائتمان', prepaid: 'بطاقة مدفوعة مقدماً' };
    const paid = (k, p) => C.schedule(st, k, p, '9999-12-31', set).filter(x => x.done).length, next = (k, p) => (C.schedule(st, k, p, C.addDays(C.today(), 800), set).find(x => !x.done) || {}).due || '', on = l => l.filter(x => !x.closed);
    return {
      'الحسابات': [['الحساب', 'النوع', 'الرصيد', 'آخر 4 أرقام', 'الحالة', 'الحد الائتماني', 'المتاح من الحد', 'يوم السداد'], ...st.accounts.map(a => [a.name, A[a.type] || '', m(b[a.id]), a.last4 || '', a.archived ? 'مقفول' : 'شغال', a.type === 'credit' ? m(a.limit) : '', a.type === 'credit' && a.limit ? m(a.limit + b[a.id]) : '', a.type === 'credit' && a.dueDay || ''])],
      'الحركات': [['التاريخ', 'النوع', 'المبلغ', 'الرسوم', 'الحساب', 'الكارت', 'إلى حساب', 'التصنيف', 'الوصف', 'المرجع', 'الحالة'], ...st.txs.filter(t => !t.reversalOf).sort((x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : 0).slice(0, 5000).map(t => [t.date, T[t.type], m(t.amount), m(t.fee), n(t.accountId), (st.cards.find(k => k.id === t.cardId) || {}).last4 || '', t.toAccountId ? n(t.toAccountId) : '', cat(t.cat), t.desc || '', t.ref || '', C.live(t) ? '' : 'ملغية'])],
      'الجمعيات': [['الجمعية', 'مع مين', 'القسط', 'عدد الأدوار', 'دورك', 'هتقبض', 'ميعاد القبض', 'مدفوع', 'الباقي', 'القسط الجاي'], ...on(st.gams).map(g => { const p = paid('gam', g); return [g.name, g.organizer || '', m(g.share), g.count, g.turn, m(C.gamTotal(g)), C.gamReceive(g), p, m((g.count - p) * g.share), next('gam', g)]; })],
      'الأقساط': [['الحاجة', 'منين', 'سعر الكاش', 'المقدم', 'القسط', 'عدد الأقساط', 'مدفوع', 'الباقي', 'القسط الجاي'], ...on(st.plans).map(p => { const x = paid('plan', p); return [p.item, p.store || '', m(p.price), m(p.down), m(p.installment), p.count, x, m((p.count - x) * p.installment), next('plan', p)]; })],
      'الديون': [['مع مين', 'النوع', 'المبلغ', 'اتسدد', 'الباقي', 'الميعاد'], ...on(st.debts).map(d => [d.person, d.type === 'owed' ? 'عليك' : 'ليك', m(d.total), m(C.debtPaid(st, d)), m(C.debtLeft(st, d)), d.due || ''])],
      'الفواتير': [['الاسم', 'المبلغ', 'النوع', 'الميعاد الجاي'], ...on(st.bills).map(x => [x.name, m(x.amount), cat(x.cat), next('bill', x)])],
      'الدخل الثابت': [['الاسم', 'الجهة', 'الأساسي', 'بدلات', 'خصومات', 'الصافي', 'الميعاد الجاي'], ...on(st.incomes).map(x => [x.name, x.employer || '', m(x.base), m(x.plus), m(x.minus), m(x.amount), next('income', x)])]
    };
  }

  /** محرك المزامنة نفسه، بيشتغل مع أي طريقة توصيل (tp): Apps Script هنا، أو Drive الشخص في google.js */
  function engine(win, tp) {
    const CFG = tp.name, OUT = tp.name + '_out', get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
    let cfg = get(CFG); if (!tp.valid(cfg)) cfg = null;
    // نسخة الجهاز في IndexedDB عشان مساحتها أكبر
    const idb = (mode, f) => new Promise((res, rej) => { const o = indexedDB.open('amwaly', 1); o.onupgradeneeded = () => o.result.createObjectStore('s'); o.onerror = () => rej(o.error); o.onsuccess = () => { const t = o.result.transaction('s', mode), r = f(t.objectStore('s')); t.oncomplete = () => { res(r && r.result); o.result.close(); }; t.onerror = t.onabort = () => { rej(t.error); o.result.close(); }; }; });
    let H, docs = new Map(), rev = 0, dirty = new Map(), ready = false, dead = false, running = false, again = false, tries = 0, timer, mine = false, tabT, last = 0, paused = false;
    const view = () => { const m = new Map(docs); dirty.forEach((b, id) => b ? m.set(id, b) : m.delete(id)); return m; };
    const stash = () => { try { localStorage.setItem(OUT, JSON.stringify([...dirty])); return true; } catch { return false; } };
    const cache = () => idb('readwrite', s => s.put({ id: tp.id(cfg), rev, docs: [...docs] }, tp.name)).catch(() => { });
    const emit = () => { const st = fromDocs(view()); if (st && !C.check(st)) { dead = true; H.onStatus('broken'); return H.onFail('فيه صف متغيّر أو ناقص في صفحة _data. رجّع الشيت لنسخة أقدم من File > Version history، وبعدها حدّث الصفحة.'); } if (st) H.onState(st); };
    function merge(r) {
      if (r.full) { if (docs.size && !r.epoch) { dead = true; H.onStatus('broken'); H.onFail('صفحة _data في الشيت فاضية، فوقفنا المزامنة عشان بياناتك اللي هنا ما تضيعش. خد نسخة احتياطية من الإعدادات.'); return false; } docs = new Map(); }
      r.docs.forEach(([id, s]) => s ? docs.set(id, s) : docs.delete(id)); rev = r.rev;
      const e = epochOf(docs); if (!e) return true;
      [...docs.keys()].forEach(id => { if (id !== 'root' && !id.startsWith(e + '~')) docs.delete(id); });
      [...dirty.keys()].forEach(id => { if (!id.startsWith(e + '~')) dirty.delete(id); });
      return true;
    }
    async function sync() {
      if (!cfg || dead) return; if (running) { again = true; return; } running = true; again = false; paused = false; clearTimeout(timer);
      const sent = [...dirty].slice(0, 400); if (sent.length) H.onStatus('saving');
      let wait = 20000;
      try {
        const r = await tp.sync(cfg, { since: rev, ops: sent, retry: tries > 0 }), before = r.docs.length || r.full;
        if (dead) return;
        if (!merge(r)) return;
        sent.forEach(([id, b]) => { if (dirty.get(id) === b) dirty.delete(id); }); stash(); if (sent.length) mine = true;
        tries = 0; last = Date.now();
        if (!epochOf(docs)) { ready = true; H.onStatus('saved'); H.onState(null); return; }
        ready = true; if (before) { cache(); emit(); }
        H.onStatus(dirty.size ? 'saving' : 'saved'); if (dirty.size) again = true; else if (mine) { mine = false; clearTimeout(tabT); tabT = setTimeout(pushTables, 5000); }
      } catch (e) {
        tries++; wait = Math.min(120000, 4000 * 2 ** Math.min(tries, 5));
        if (e.code === 'key') { dead = true; H.onStatus('key'); if (!ready) H.onFail(tp.say(e)); return; }
        if (e.code === 'gone') { dead = true; H.onStatus('gone'); H.onFail(tp.say(e)); return; }
        if (e.code === 'auth') { paused = true; H.onStatus('auth'); if (!ready) H.onFail(tp.say(e), 'auth'); return; }
        H.onStatus(dirty.size ? 'offline' : 'stale'); if (!ready) H.onFail(tp.say(e));
        if (!e.code || e.code === 'server') console.error(e.message || e);
      } finally { running = false; if (!dead && !paused) timer = setTimeout(tick, again && !tries ? 0 : wait); }
    }
    const tick = () => { if (win.document.hidden && !dirty.size) { timer = setTimeout(tick, 20000); return; } sync(); };
    async function pushTables() { const st = fromDocs(view()); if (st && !dead) try { await tp.tables(cfg, tables(st)); } catch { mine = true; } }

    return {
      get on() { return !!cfg; }, get last() { return last; },
      valid: tp.valid, say: tp.say, cfg: () => cfg,
      /** أول ربط: لو الشيت فاضي نرفع بيانات الجهاز، ولو فيه بيانات نستخدمها */
      async probe(c) { const r = await tp.sync(c, { since: 0, ops: [] }), m = new Map(r.docs); return { has: !!r.epoch, state: r.epoch ? fromDocs(m) : null }; },
      async link(c, st) {
        if (st) { const epoch = 'e' + C.uid(), s = C.clone(st); s.settings.lock = null; await tp.replace(c, { epoch, docs: whole(s, epoch), onlyIfEmpty: true }); }
        await idb('readwrite', s => s.delete(tp.name)).catch(() => { }); localStorage.removeItem(OUT); localStorage.setItem(CFG, JSON.stringify(c));
      },
      async unlink() { dead = true; clearTimeout(timer); await idb('readwrite', s => s.delete(tp.name)).catch(() => { }); localStorage.removeItem(OUT); localStorage.removeItem(CFG); },
      pending: () => dirty.size,
      /** تغيير بيانات الدخول على الجهاز من غير ما التعديلات المستنية تضيع */
      keep(c) { cfg = c; localStorage.setItem(CFG, JSON.stringify(c)); },
      async start(h) {
        H = h; try { dirty = new Map(get(OUT) || []); } catch { dirty = new Map(); }
        const c = await idb('readonly', s => s.get(tp.name)).catch(() => null);
        if (c && c.id === tp.id(cfg) && epochOf(new Map(c.docs))) { docs = new Map(c.docs); rev = c.rev; ready = true; emit(); }
        sync();
        win.addEventListener('online', () => { tries = 0; sync(); });
        win.document.addEventListener('visibilitychange', () => { if (!win.document.hidden) sync(); });
      },
      sync,
      save(st) {
        if (!ready) C.fail('لسه بنوصل للشيت. جرّب بعد ثواني.');
        if (dead) C.fail('المزامنة واقفة، فالتعديل ما اتسجلش. راجع الربط من الإعدادات.');
        const undo = new Map(dirty); diff(view(), st).forEach(([id, b]) => dirty.set(id, b));
        if (!stash()) { dirty = undo; C.fail('مساحة المتصفح خلصت، فالتعديل ما اتسجلش.'); }
        sync();
      },
      async replace(st) {
        if (!ready || dead) C.fail('مش واصلين للشيت دلوقتي. جرّب تاني لما الإنترنت يرجع.');
        const epoch = 'e' + C.uid(), s = C.clone(st); s.settings.lock = null; const l = whole(s, epoch);
        try { const r = await tp.replace(cfg, { epoch, docs: l }); dirty.clear(); stash(); docs = new Map([['root', JSON.stringify({ epoch })], ...l]); rev = r.rev; } catch (e) { C.fail(tp.say(e)); }
        cache(); emit(); mine = true; sync();
      }
    };
  }

  function live(win) {
    const URLRE = /^https:\/\/script\.google\.com\/(?:a\/)?macros\/(?:[\w.-]+\/)?s\/[\w-]{20,200}\/exec$/;
    const okCfg = c => !!c && URLRE.test(c.url || '') && /^\w{20,200}$/.test(c.key || '');
    async function call(c, body) {
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), 45000);
      try {
        // text/plain عشان المتصفح ما يبعتش طلب OPTIONS، وApps Script مش بيرد عليه
        const r = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, key: c.key }), signal: ac.signal, credentials: 'omit' });
        let j; try { j = await r.json(); } catch { throw { code: 'reply' }; }
        if (j.error) throw { code: j.error, message: j.message }; return j;
      } catch (e) { throw e && e.code && typeof e.code === 'string' ? e : { code: 'net' }; } finally { clearTimeout(t); }
    }
    const say = e => ({ key: 'مفتاح الربط غلط. انسخه تاني من صفحة «الربط» في الشيت.', net: 'مقدرناش نوصل للشيت. اتأكد من الإنترنت، وإن الـDeployment معمول Who has access: Anyone.', reply: 'الرابط رد بحاجة غير متوقعة. اتأكد إنه رابط Web app وآخره /exec، وإن الوصول Anyone.', busy: 'الشيت مشغول دلوقتي. جرّب بعد شوية.', server: 'حصل خطأ في الشيت: ' + (e.message || '') }[e.code] || 'الربط ما نجحش. راجع الخطوات.');
    const E = engine(win, { name: 'amwaly_sheet', id: c => c.url, valid: okCfg, say, sync: (c, b) => call(c, { op: 'sync', since: b.since, ops: b.ops }), replace: (c, b) => call(c, { op: 'replace', ...b }), tables: (c, t) => call(c, { op: 'tables', tables: t }) });
    /** إدارة المستخدمين، للأدمن بس */
    E.admin = (op, x) => call(E.cfg(), { op, ...x });
    E.joined = () => call(E.cfg(), { op: 'joined' }).then(r => r.joined);
    /** المدعو بيسأل: الدعوة دي ليا وشغالة؟ */
    E.invite = (url, code, email) => call({ url, key: '' }, { op: 'invite', code, email });
    E.code = () => { const c = E.cfg(); return c && btoa(JSON.stringify([c.url, c.key])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    /** لينك الربط من أي نص اتلصق: كامل، أو الكود لوحده، أو وسط رسالة، أو مقطوع على سطور */
    E.find = v => {
      const t = String(v || '').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/%23/g, '#').replace(/%3D/gi, '=');
      for (const s of [t, t.replace(/\s+/g, '')]) for (const m of [(/link=([\w-]+)/.exec(s) || [])[1], ...(s.match(/[\w-]{80,}/g) || [])]) { const c = m && E.decode(m); if (c) return c; }
      return null;
    };
    E.decode = s => { try { const [url, key] = JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/'))), c = { url, key }; return okCfg(c) ? c : null; } catch { return null; } };
    return E;
  }
  return { fromDocs, diff, whole, tables, engine, live };
});
