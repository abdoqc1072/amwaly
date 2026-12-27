/* محرك الحسابات: كل قواعد الفلوس هنا، من غير أي كود واجهة.
   المبالغ متخزنة بالقرش (أعداد صحيحة) عشان مفيش كسور تضيع. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- أدوات ---------- */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const clone = o => JSON.parse(JSON.stringify(o));
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const digits = s => String(s ?? '')
    .replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
    .replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c))
    .replace(/٫/g, '.').replace(/٬/g, ',');
  const toMinor = v => {
    const n = Number(digits(v).replace(/,/g, '').trim());
    return Number.isFinite(n) ? Math.round(n * 100) : NaN;
  };
  const daysIn = (y, m) => new Date(y, m, 0).getDate();
  const validDate = s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= daysIn(+m[1], +m[2]);
  };
  const addMonths = (d, n) => {
    const [y, m, day] = d.split('-').map(Number);
    const t = y * 12 + (m - 1) + n, ny = Math.floor(t / 12), nm = t % 12 + 1;
    return ny + '-' + pad(nm) + '-' + pad(Math.min(day, daysIn(ny, nm)));
  };
  const addDays = (d, n) => { const [y, m, x] = d.split('-').map(Number); return iso(new Date(y, m - 1, x + n)); };
  const diffDays = (a, b) => {
    const u = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
    return Math.round((u(b) - u(a)) / 864e5);
  };
  /** أول تاريخ (من from وطالع) يقع في يوم معين من الشهر */
  const nextDay = (day, from) => {
    const [y, m] = from.split('-').map(Number);
    const mk = (yy, mm) => yy + '-' + pad(mm) + '-' + pad(Math.min(day, daysIn(yy, mm)));
    const a = mk(y, m);
    return a >= from ? a : (m === 12 ? mk(y + 1, 1) : mk(y, m + 1));
  };
  const norm = s => digits(s).toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

  /* ---------- الحالة الابتدائية ---------- */
  const CATS = [
    ['food', 'أكل وشرب', 'expense'], ['transport', 'مواصلات', 'expense'], ['home', 'البيت', 'expense'],
    ['bills', 'فواتير', 'expense'], ['health', 'صحة', 'expense'], ['fun', 'ترفيه', 'expense'],
    ['shopping', 'مشتريات', 'expense'], ['education', 'تعليم', 'expense'], ['family', 'أسرة وهدايا', 'expense'],
    ['installments', 'أقساط', 'expense'], ['fees', 'رسوم بنكية', 'expense'], ['other', 'أخرى', 'expense'],
    ['salary', 'مرتب', 'income'], ['bonus', 'مكافأة', 'income'], ['extra', 'دخل إضافي', 'income'], ['otherin', 'دخل آخر', 'income']
  ];
  const VERSION = 3;
  function blank() {
    const t = today();
    return {
      v: VERSION,
      accounts: [
        { id: 'cash', name: 'الكاش', type: 'cash', opening: 0, openDate: t },
        { id: 'cib', name: 'CIB', type: 'bank', bank: 'CIB', opening: 0, openDate: t },
        { id: 'vf', name: 'Vodafone Cash', type: 'wallet', opening: 0, openDate: t }
      ],
      cards: [],
      categories: CATS.map(([id, name, kind]) => ({ id, name, kind })),
      txs: [], incomes: [], gams: [], plans: [], debts: [], bills: [], budgets: {}, reminders: [],
      messages: [], audit: [], invites: [],
      settings: { window: 'salary', windowDays: 30, theme: 'auto', lock: null }
    };
  }

  /* ---------- السجل المالي ---------- */
  // income دخل، expense مصروف، transfer تحويل بين حساباتي،
  // in / out: فلوس دخلت أو خرجت من غير ما تكون دخل أو مصروف (جمعية، أصل دين، ضبط رصيد)
  const TYPES = ['income', 'expense', 'transfer', 'in', 'out'];
  const live = t => !t.reversalOf && !t.reversedBy;
  function effects(t) {
    const s = t.reversalOf ? -1 : 1, fee = t.fee || 0;
    switch (t.type) {
      case 'income': case 'in': return [[t.accountId, s * (t.amount - fee)]];
      case 'expense': case 'out': return [[t.accountId, -s * (t.amount + fee)]];
      case 'transfer': return [[t.accountId, -s * (t.amount + fee)], [t.toAccountId, s * t.amount]];
    }
    return [];
  }
  function balances(st) {
    const b = {};
    st.accounts.forEach(a => b[a.id] = a.opening || 0);
    st.txs.forEach(t => effects(t).forEach(([id, d]) => { if (id in b) b[id] += d; }));
    return b;
  }
  const linkKey = l => l.kind + ':' + l.id + ':' + (l.n ?? 0);
  const FIX = ['adjust', 'yopen'];
  const ONCE = ['gam', 'gamin', 'plan', 'bill', 'income', 'down'];
  function audit(st, action, entity, id, before, after, reason) {
    st.audit.push({ id: uid(), at: new Date().toISOString(), action, entity, ref: id, before: before ?? null, after: after ?? null, reason: reason || '' });
    if (st.audit.length > 3000) st.audit.splice(0, st.audit.length - 3000);
  }
  /** آخر يوم في السنين اللي اتقفلت، أو '' */
  const closedTo = st => { const y = Math.max(0, ...(st.settings.years || []).map(x => x.y)); return y ? y + '-12-31' : ''; };
  const guard = (st, date) => { const c = closedTo(st); if (c && date <= c) fail(`سنة ${date.slice(0, 4)} مقفولة. لو محتاج تعدّل فيها، افتحها من الإعدادات الأول.`); };
  function fail(m) { const e = new Error(m); e.user = true; throw e; }

  function post(st, d) {
    if (!TYPES.includes(d.type)) fail('اختار نوع الحركة.');
    if (!Number.isInteger(d.amount) || d.amount <= 0) fail('اكتب مبلغ أكبر من صفر.');
    const fee = d.fee || 0;
    if (!Number.isInteger(fee) || fee < 0) fail('قيمة الرسوم مش صحيحة.');
    if (!validDate(d.date)) fail('التاريخ مش صحيح.');
    guard(st, d.date);
    const has = id => st.accounts.some(a => a.id === id && !a.archived);
    if (!has(d.accountId)) fail('اختار الحساب.');
    if (d.type === 'transfer') {
      if (!has(d.toAccountId)) fail('اختار الحساب اللي هتحوّل له.');
      if (d.toAccountId === d.accountId) fail('اختار حسابين مختلفين للتحويل.');
    }
    if (d.link && ONCE.includes(d.link.kind)) {
      const k = linkKey(d.link);
      if (st.txs.some(t => live(t) && t.link && linkKey(t.link) === k)) fail('الحركة دي متسجلة قبل كده.');
    }
    if (d.ref && d.source && d.source !== 'manual' &&
      st.txs.some(t => live(t) && t.ref === d.ref && t.source === d.source)) fail('فيه حركة متسجلة بنفس رقم المرجع.');
    const now = new Date().toISOString();
    const t = {
      id: uid(), type: d.type, amount: d.amount, fee, date: d.date, accountId: d.accountId,
      toAccountId: d.type === 'transfer' ? d.toAccountId : null, cardId: d.cardId || null,
      cat: d.type === 'expense' || d.type === 'income' ? (d.cat || (d.type === 'income' ? 'otherin' : 'other')) : null,
      desc: String(d.desc || '').slice(0, 200), source: d.source || 'manual', ref: d.ref || '',
      msgId: d.msgId || null, link: d.link || null, replaces: d.replaces || null, createdAt: now
    };
    st.txs.push(t);
    audit(st, 'create', 'tx', t.id, null, { type: t.type, amount: t.amount, date: t.date });
    return t;
  }
  /** إلغاء بقيد عكسي: الأصل يفضل موجود، والأثر يرجع صفر */
  function reverse(st, id, reason) {
    const t = st.txs.find(x => x.id === id);
    if (!t || !live(t)) fail('الحركة دي ملغية بالفعل.');
    guard(st, t.date);
    const r = { ...clone(t), id: uid(), reversalOf: t.id, link: null, msgId: null, ...(t.link && FIX.includes(t.link.kind) ? { fixed: true } : {}), createdAt: new Date().toISOString() };
    delete r.reversedBy;
    t.reversedBy = r.id; t.updatedAt = r.createdAt;
    st.txs.push(r);
    audit(st, 'reverse', 'tx', t.id, { type: t.type, amount: t.amount, date: t.date }, null, reason);
    if (t.msgId) {
      const m = st.messages.find(x => x.id === t.msgId);
      if (m) { m.status = 'pending'; m.txId = null; }
    }
    return r;
  }
  /** تعديل = إلغاء القديم + تسجيل الجديد في خطوة واحدة */
  function amend(st, id, d) {
    const old = st.txs.find(x => x.id === id);
    if (!old) fail('الحركة مش موجودة.');
    const keep = { link: old.link, msgId: old.msgId, source: old.source, ref: old.ref };
    reverse(st, id, 'تعديل');
    const t = post(st, { ...d, ...keep, replaces: id });
    if (t.msgId) { const m = st.messages.find(x => x.id === t.msgId); if (m) { m.status = 'approved'; m.txId = t.id; } }
    return t;
  }
  function similar(st, d) {
    return st.txs.find(t => live(t) && t.id !== d.exceptId && t.amount === d.amount && Math.abs(diffDays(t.date, d.date)) <= 1 &&
      [t.accountId, t.toAccountId].filter(Boolean).some(a => a === d.accountId || a === d.toAccountId)) || null;
  }

  /* ---------- المواعيد والالتزامات ---------- */
  function dueOf(p, n) {
    if (p.freq === 'once') return p.first;
    if (p.freq === 'week') return addDays(p.first, 7 * n);
    return addMonths(p.first, n * (p.every || 1));
  }
  function done(st) {
    const s = new Set();
    st.txs.forEach(t => { if (live(t) && t.link) s.add(linkKey(t.link)); });
    return s;
  }
  const isDone = (set, kind, p, n) => n < (p.paidBefore || 0) || (p.skip || []).includes(n) || set.has(kind + ':' + p.id + ':' + n);
  function countOf(p) { return p.freq === 'once' ? 1 : (p.count || Infinity); }
  function schedule(st, kind, p, until, set) {
    set = set || done(st);
    if (p.closed) return [];
    const out = [], c = Math.min(countOf(p), 1200);
    for (let n = 0; n < c; n++) {
      const due = dueOf(p, n);
      if (due > until) break;
      if (p.stoppedAt && due >= p.stoppedAt) break;
      out.push({ n, due, done: isDone(set, kind, p, n) });
    }
    return out;
  }
  const debtPaid = (st, d) => (d.paidBefore || 0) + st.txs.filter(t => live(t) && t.link && t.link.kind === 'debt' && t.link.id === d.id).reduce((s, t) => s + t.amount, 0);
  const debtLeft = (st, d) => Math.max(0, d.total - debtPaid(st, d));
  const gamTotal = g => g.share * g.count;
  const gamReceive = g => g.receiveDate || dueOf(g, (g.turn || 1) - 1);

  /** كل اللي عليك ولسه ما اتدفعش لحد تاريخ معين */
  function commitments(st, until, t0) {
    t0 = t0 || today();
    const set = done(st), out = [];
    const each = (list, kind, amount, title) => list.forEach(p => schedule(st, kind, p, until, set).forEach(o => {
      if (!o.done) out.push({ kind, id: p.id, n: o.n, due: o.due, amount: amount(p), title: title(p), accountId: p.accountId, count: Number.isFinite(countOf(p)) ? countOf(p) : null });
    }));
    each(st.gams, 'gam', g => g.share, g => g.name);
    each(st.plans, 'plan', p => p.installment, p => p.item);
    each(st.bills, 'bill', b => b.amount, b => b.name);
    st.debts.forEach(d => {
      const left = debtLeft(st, d);
      if (!d.closed && d.type === 'owed' && left && d.due && d.due <= until) out.push({ kind: 'debt', id: d.id, n: 0, due: d.due, amount: left, title: d.person, accountId: null, count: null });
    });
    out.forEach(o => o.overdue = o.due < t0);
    return out.sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
  }
  /** بطاقات الائتمان: اللي اتصرف بيها دين قائم فعلاً */
  function cardDues(st, t0) {
    t0 = t0 || today();
    const b = balances(st);
    return st.accounts.filter(a => a.type === 'credit' && !a.archived && b[a.id] < 0)
      .map(a => ({ kind: 'card', id: a.id, n: 0, due: a.dueDay ? nextDay(a.dueDay, t0) : null, amount: -b[a.id], title: a.name, overdue: false }));
  }
  /** فلوس متوقعة ولسه ما دخلتش */
  function expected(st, until, t0) {
    t0 = t0 || today();
    const set = done(st), out = [];
    st.incomes.forEach(p => schedule(st, 'income', p, until, set).forEach(o => {
      if (!o.done) out.push({ kind: 'income', id: p.id, n: o.n, due: o.due, amount: p.amount, title: p.name, accountId: p.accountId, salary: p.kind === 'salary' });
    }));
    st.gams.forEach(g => {
      const due = gamReceive(g);
      if (!g.closed && due <= until && !g.receivedBefore && !set.has('gamin:' + g.id + ':0')) out.push({ kind: 'gamin', id: g.id, n: 0, due, amount: gamTotal(g), title: g.name, accountId: g.accountId });
    });
    st.debts.forEach(d => {
      const left = debtLeft(st, d);
      if (!d.closed && d.type === 'lent' && left && d.due && d.due <= until) out.push({ kind: 'lent', id: d.id, n: 0, due: d.due, amount: left, title: d.person });
    });
    out.forEach(o => o.overdue = o.due < t0);
    return out.sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
  }
  /** آخر يوم داخل في حساب المتاح */
  function windowEnd(st, t0) {
    t0 = t0 || today();
    const s = st.settings;
    if (s.window === 'month') { const [y, m] = t0.split('-').map(Number); return { mode: 'month', end: y + '-' + pad(m) + '-' + pad(daysIn(y, m)) }; }
    if (s.window === 'salary') {
      let next = null;
      const set = done(st);
      st.incomes.filter(p => p.kind === 'salary').forEach(p => schedule(st, 'income', p, addDays(t0, 100), set).forEach(o => {
        if (!o.done && o.due > t0 && (!next || o.due < next)) next = o.due;
      }));
      if (next) return { mode: 'salary', end: addDays(next, -1), salary: next };
      return { mode: 'nosalary', end: addDays(t0, 30) };
    }
    return { mode: 'days', end: addDays(t0, s.windowDays || 30) };
  }
  function available(st, t0) {
    t0 = t0 || today();
    const b = balances(st), w = windowEnd(st, t0);
    const total = st.accounts.filter(a => !a.archived && a.type !== 'credit').reduce((s, a) => s + b[a.id], 0);
    const items = commitments(st, w.end, t0), cards = cardDues(st, t0);
    const held = items.concat(cards).reduce((s, x) => s + x.amount, 0);
    const days = Math.max(1, diffDays(t0, w.end) + 1);
    return { total, held, avail: total - held, items, cards, window: w, days, perDay: total - held > 0 ? Math.floor((total - held) / days) : 0 };
  }

  /* ---------- التقارير ---------- */
  function report(st, f) {
    f = f || {};
    const r = { income: 0, expense: 0, settleIn: 0, settleOut: 0, fix: 0, moved: 0, byCat: {}, byIncomeCat: {}, byAccount: {}, byCard: {} };
    const addE = (cat, acc, v) => { r.expense += v; r.byCat[cat] = (r.byCat[cat] || 0) + v; r.byAccount[acc] = (r.byAccount[acc] || 0) + v; };
    st.txs.forEach(t => {
      if (f.from && t.date < f.from || f.to && t.date > f.to) return;
      if (f.accountId && t.accountId !== f.accountId && t.toAccountId !== f.accountId) return;
      const s = t.reversalOf ? -1 : 1;
      if (t.type === 'income') { r.income += s * t.amount; r.byIncomeCat[t.cat] = (r.byIncomeCat[t.cat] || 0) + s * t.amount; }
      if (t.type === 'expense') { addE(t.cat, t.accountId, s * t.amount); if (t.cardId) r.byCard[t.cardId] = (r.byCard[t.cardId] || 0) + s * t.amount; }
      // ضبط الرصيد مش جمعية ولا دين، فبيتحسب لوحده
      const fix = t.link && FIX.includes(t.link.kind) || t.reversalOf && t.fixed;
      if (fix) r.fix += s * (t.type === 'in' ? t.amount : -t.amount);
      else if (t.type === 'in') r.settleIn += s * t.amount;
      else if (t.type === 'out') r.settleOut += s * t.amount;
      if (t.type === 'transfer') r.moved += s * t.amount;
      if (t.fee) addE('fees', t.accountId, s * t.fee);
    });
    [r.byCat, r.byAccount, r.byIncomeCat, r.byCard].forEach(o => Object.keys(o).forEach(k => { if (!o[k]) delete o[k]; }));
    r.net = r.income - r.expense;
    return r;
  }

  /* ---------- السنة المالية ---------- */
  const openedBy = (a, to) => (a.openDate || '') <= to;
  /** رصيد كل حساب في آخر يوم معين */
  function balancesAt(st, to) {
    const b = {}; st.accounts.forEach(a => b[a.id] = openedBy(a, to) ? a.opening || 0 : 0);
    st.txs.forEach(t => { if (t.date <= to) effects(t).forEach(([id, d]) => { if (id in b) b[id] += d; }); });
    return b;
  }
  /** لكل حساب: أول المدة، دخل، خرج، آخر المدة. الحساب اللي اتفتح جوه المدة رصيده الافتتاحي بيتحسب أول المدة */
  function movement(st, from, to) {
    const end = balancesAt(st, to), before = balancesAt(st, addDays(from, -1)), io = {};
    st.txs.forEach(t => { if (t.date >= from && t.date <= to && live(t)) effects(t).forEach(([id, d]) => { const x = io[id] = io[id] || { i: 0, o: 0 }; if (d > 0) x.i += d; else x.o -= d; }); });
    return st.accounts.filter(a => openedBy(a, to) || io[a.id]).map(a => ({ a, open: before[a.id] + (openedBy(a, to) && !openedBy(a, addDays(from, -1)) ? a.opening || 0 : 0), in: (io[a.id] || { i: 0 }).i, out: (io[a.id] || { o: 0 }).o, close: end[a.id] }));
  }
  /** السنة اللي المفروض تتقفل دلوقتي، أو 0 */
  function yearDue(st, t0) {
    const y = Number((t0 || today()).slice(0, 4)) - 1, end = y + '-12-31', c = closedTo(st);
    if (c && c >= end) return 0;
    return st.txs.some(t => t.date <= end && t.date > c) || st.accounts.some(a => a.opening && openedBy(a, end) && (a.openDate || '') > c) ? y : 0;
  }
  /** يقفل السنة ويبدأ الجديدة بالأرصدة اللي معاك فعلاً. الحركات القديمة بتفضل محفوظة، بس ما بتتعدلش */
  function closeYear(st, y, now, t0) {
    t0 = t0 || today();
    if (yearDue(st, t0) !== y) fail(`سنة ${y} مش جاهزة للقفل.`);
    const b = balances(st), first = (y + 1) + '-01-01';
    st.settings.years = (st.settings.years || []).concat({ y, at: t0 });
    Object.entries(now).forEach(([id, v]) => {
      const a = st.accounts.find(x => x.id === id && !x.archived); if (!a) return; if (!Number.isInteger(v)) fail('اكتب الرصيد كرقم.');
      const d = v - b[id]; if (d) post(st, { type: d > 0 ? 'in' : 'out', amount: Math.abs(d), date: first, accountId: id, desc: 'تعديل رصيد أول ' + (y + 1), link: { kind: 'yopen', id, n: y + 1 } });
    });
    audit(st, 'close', 'year', String(y), null, { name: 'سنة ' + y });
  }
  function reopenYear(st, y) {
    const l = st.settings.years || []; if (!l.length || l[l.length - 1].y !== y) fail('افتح آخر سنة مقفولة الأول.');
    st.settings.years = l.slice(0, -1);
    st.txs.filter(t => live(t) && t.link && t.link.kind === 'yopen' && t.link.n === y + 1).forEach(t => reverse(st, t.id, 'فتح سنة ' + y));
    audit(st, 'save', 'year', String(y), null, { name: 'سنة ' + y }, 'فتح من تاني');
  }

  /* ---------- الإشعارات ---------- */
  const NOTIFY = { daily: '21:00', at: '10:00', before: 1 };
  const notify = st => ({ ...NOTIFY, ...(st.settings.notify || {}) });
  const cash = v => (v / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م';
  /** كل الإشعارات الجاية بميعادها. open هو اللي بيتفتح لما تدوس على الإشعار */
  function alerts(st, t0, span) {
    t0 = t0 || today(); const c = notify(st), end = addDays(t0, span || 90), out = [], ahead = n => n === 1 ? 'بكرة' : n === 2 ? 'بعد يومين' : 'بعد ' + n + ' أيام';
    const add = (d, title, body, open) => { if (d >= addDays(t0, -1) && d <= end) out.push({ at: d + 'T' + c.at, title, body, open }); };
    // قبل الميعاد، ويوم الميعاد، ولو ما اتأكدش: بعده بيوم وبتلاتة
    const chain = (x, before, name, askText) => {
      const open = `pay:${x.kind}:${x.id}:${x.n}`, sum = cash(x.amount);
      if (before) add(addDays(x.due, -before), `${name} ${ahead(before)}`, sum, open);
      add(x.due, `${name} النهارده`, `${sum}. ${askText}`, open);
      [1, 3].forEach(n => add(addDays(x.due, n), `لسه ما أكدتش: ${name}`, `${sum}. ${askText}`, open));
    };
    const lim = addDays(end, 3);
    commitments(st, lim, t0).forEach(x => chain(x, c.before, { gam: 'قسط ', plan: 'قسط ', bill: '', debt: 'سداد دين ' }[x.kind] + x.title, 'دفعته؟ دوس للتأكيد'));
    expected(st, lim, t0).forEach(x => chain(x, x.kind === 'income' ? 0 : c.before, x.kind === 'gamin' ? 'قبض ' + x.title : x.kind === 'lent' ? 'فلوسك عند ' + x.title : x.title, x.kind === 'income' ? 'نزل؟ دوس للتأكيد' : 'استلمتها؟ دوس للتأكيد'));
    cardDues(st, t0).filter(x => x.due).forEach(x => {
      const a = st.accounts.find(y => y.id === x.id), n = a.remind || c.before, open = `pay:card:${x.id}:0`;
      add(addDays(x.due, -n), `سداد ${x.title} ${ahead(n)}`, `عليك ${cash(x.amount)}`, open);
      add(x.due, `آخر يوم لسداد ${x.title}`, `عليك ${cash(x.amount)}. سددت؟ دوس للتأكيد`, open);
    });
    st.reminders.filter(r => !r.done).forEach(r => add(r.date, r.title, 'تذكير', 'page:home'));
    const ny = (Number(t0.slice(0, 4)) + (yearDue(st, t0) ? 0 : 1)) + '-01-01';
    add(ny, 'سنة جديدة', `اكتب معاك كام وابدأ ${ny.slice(0, 4)}`, 'year');
    return out.sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0).slice(0, 300);
  }

  /* ---------- تحليل الرسائل ---------- */
  // كلمات معناها إن الرسالة كود تأكيد: الرسالة كلها ما بتتخزنش
  const OTP = /\botp\b|one[- ]?time|رمز (?:ال)?(?:تحقق|تاكيد|تفعيل|مرور)|كود (?:ال)?(?:تحقق|تاكيد|تفعيل)|verification code|security code|passcode/i;
  const SECRET = /(?:\bpin\b|password|كلمه (?:ال)?(?:مرور|سر)|(?:ال)?رقم(?:ك)? (?:ال)?سري|cvv|cvc)[^\d]{0,20}\d{3,}/i;
  const luhn = s => { let a = 0; for (let i = 0; i < s.length; i++) { let d = +s[s.length - 1 - i]; if (i % 2) { d *= 2; if (d > 9) d -= 9; } a += d; } return a % 10 === 0; };
  function sanitize(raw) {
    const s = digits(raw).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1000);
    const n = norm(s);
    if (OTP.test(n) || SECRET.test(n)) return { blocked: true, text: '' };
    return { blocked: false, text: s.replace(/\d(?:[ -]?\d){12,18}/g, m => { const d = m.replace(/\D/g, ''); return luhn(d) ? '****' + d.slice(-4) : m; }) };
  }
  const CUR = '(?:egp|l\\.?e\\.?|ج\\.?\\s?م\\.?|جنيها?|جم)';
  function moneyTokens(n) {
    const re = new RegExp('(?:' + CUR + '\\s*|(?:مبلغ|بقيمه|قيمه)\\s*(?:' + CUR + '\\s*)?)(\\d[\\d,]*(?:\\.\\d{1,2})?)|(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s*' + CUR + '(?![a-z\\u0621-\\u064a])', 'gi');
    const out = []; let m, prev = 0;
    while ((m = re.exec(n))) {
      const before = n.slice(Math.max(prev, m.index - 32), m.index + m[0].search(/\d/));
      const role = /رصيد|متاح|balance|available|limit|الحد/.test(before) ? 'balance' : /رسوم|مصاريف|عموله|fee|charge[s:]/.test(before) ? 'fee' : 'amount';
      out.push({ v: Math.round(Number((m[1] || m[2]).replace(/,/g, '')) * 100), role });
      prev = re.lastIndex;
    }
    return out.filter(x => x.v > 0);
  }
  function msgDate(n, t0) {
    let m = n.match(/\b(20\d{2})[/-](\d{1,2})[/-](\d{1,2})\b/), d = '';
    if (m) d = m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    else if ((m = n.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\b/))) d = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad(m[2]) + '-' + pad(m[1]);
    return validDate(d) && d <= addDays(t0, 1) ? d : '';
  }
  function parseMessage(raw, st, t0) {
    t0 = t0 || today();
    const c = sanitize(raw);
    if (c.blocked) return { blocked: true };
    const s = c.text, n = norm(s), flags = [];
    if (!n) return { empty: true };
    const head = n.split(':')[0].slice(0, 30);
    const VF = /vf-?\s?cash|vodafone cash|فودافون كاش/;
    let source = /\bcib\b/.test(head) || /\b19666\b/.test(n) ? 'cib' : VF.test(head) ? 'vf' : /\bcib\b|التجاري الدولي/.test(n) ? 'cib' : VF.test(n) ? 'vf' : 'other';
    const toks = moneyTokens(n), am = toks.filter(x => x.role === 'amount');
    const amount = am.length ? am[0].v : 0;
    if (!am.length) flags.push('amount'); else if (new Set(am.map(x => x.v)).size > 1) flags.push('amounts');
    const fee = (toks.find(x => x.role === 'fee') || {}).v || 0;
    let kind = 'unknown';
    if (/سحب|atm|withdraw/.test(n)) kind = 'withdraw';
    else if (/استلام|استقبال|ايداع|اضافه|(?:الي|ل)\s?(?:حسابك|محفظتك)|credited|received|deposit/.test(n)) kind = 'incoming';
    else if (/شراء|خصم|تم دفع|purchase|charged|debited|\bpaid\b/.test(n)) kind = 'purchase';
    else if (/تحويل|ارسال|transfer/.test(n)) kind = 'sent';
    if (kind === 'unknown') flags.push('direction');
    if (/لم تتم|لم يتم|فشل|مرفوض|تم رفض|تعذر|ملغ|الغاء|غير ناجح|declined|failed|rejected|cancel|revers|استرداد|refund/.test(n)) flags.push('failed');
    const ref = (n.match(/(?:رقم (?:ال)?عمليه|رقم (?:ال)?مرجعي?|(?:ال)?مرجع|كود (?:ال)?عمليه|\bref(?:erence)?(?:\s*(?:no|number|#))?|transaction id)\s*[.:：#]*\s*(?:هو\s*)?([a-z0-9]*\d[a-z0-9]*)/i) || [])[1] || '';
    let date = msgDate(n, t0);
    if (!date) { date = t0; flags.push('date'); }
    const time = (n.match(/\b([01]?\d|2[0-3]):[0-5]\d\b/) || [])[0] || '';
    const last4 = (n.match(/(?:\*+|x{2,}|ينتهي ب|المنتهيه ب|ending(?: with| in)?|رقم)\s*[*x#]*\s*(\d{4})(?!\d)/) || [])[1] || '';
    const merchant = ((s.match(/(?:عند|لدى|\bat|من)\s+([A-Z][A-Za-z0-9 &.'-]{2,30}?)(?=\s+(?:بتاريخ|يوم|في|on|رقم|الرصيد|رصيدك|EGP)|[،,.]|$)/) || [])[1] || '').trim();
    let accountId = '', cardId = '', tail = last4;
    const plastic = /بطاق|card/.test(n);
    if (st) {
      const act = st.accounts.filter(a => !a.archived);
      // قراية الصور ساعات بتلزق رقم زيادة، فبندور على آخر 4 أرقام اللي نعرفهم في نفس المكان
      const spot = (n.match(/(?:المنتهيه?|ending)\s*(?:ب|with|in)?\s*(.{0,24})/) || [])[1] || '', known = st.cards.concat(act).map(x => x.last4).filter(Boolean);
      if (!known.includes(tail)) { const k = known.find(x => spot.replace(/[^\d]/g, ' ').split(' ').some(d => d.length > 4 && d.length < 7 && d.includes(x))); if (k) tail = k; }
      const byCard = tail && st.cards.find(x => x.last4 === tail && act.some(a => a.id === x.accountId)), byAcc = tail && act.find(a => a.last4 === tail);
      if (byAcc) accountId = byAcc.id;
      else if (byCard) { cardId = byCard.id; accountId = byCard.accountId; }
      else {
        const hit = source === 'cib' ? act.find(a => a.type === 'bank' && /cib|التجاري الدولي/i.test(a.name + ' ' + (a.bank || '')))
          : source === 'vf' ? act.find(a => a.type === 'wallet' && /vodafone|vf|فودافون/i.test(a.name)) : null;
        const named = act.find(a => a.type !== 'cash' && a.name.length > 2 && head.includes(norm(a.name)));
        accountId = (hit || named || {}).id || '';
      }
    }
    if (!accountId) flags.push('account');
    // أول مرة نشوف الأرقام دي: نسأل بدل ما نخمّن
    const fresh = !!tail && !!st && !st.cards.some(x => x.last4 === tail) && !st.accounts.some(a => a.last4 === tail); if (fresh) flags.push('tail');
    if (!tail && /منتهي|\bending\b/.test(n)) flags.push('notail');
    // أي رقم طويل غير رقم العملية (حساب، موبايل) بنسيب منه آخر 4 بس
    const text = s.replace(/\d{9,}/g, d => d === ref ? d : '****' + d.slice(-4));
    const need = flags.some(f => !['date', 'tail'].includes(f));
    return {
      source, text, amount, fee, kind, ref, date, time, last4: tail, plastic, merchant, accountId, cardId, flags,
      fp: hash([source, amount, kind, date, time, n.replace(/[^\p{L}\p{N}]/gu, '')].join('|')), status: need ? 'fix' : 'pending'
    };
  }
  function addMessage(st, raw, via, t0) {
    const m = parseMessage(raw, st, t0);
    if (m.blocked || m.empty) return m;
    const dup = m.ref ? st.messages.find(x => x.ref === m.ref && x.source === m.source && x.status !== 'rejected')
      : st.messages.find(x => x.fp === m.fp);
    // الصورة ممكن تغلط في حرف من رقم العملية، فبنقارن كمان بالمبلغ والدقيقة ونفس الكارت
    const twin = !dup && m.amount && m.time && st.messages.find(x => x.status !== 'rejected' && (via === 'shot' || x.via === 'shot') && x.amount === m.amount && x.kind === m.kind && x.date === m.date && x.time === m.time && (!x.last4 || !m.last4 || x.last4 === m.last4));
    const o = { ...m, id: uid(), via: via || 'paste', at: new Date().toISOString(), txId: null };
    if (dup || twin) { o.status = 'dup'; o.dupOf = (dup || twin).id; o.text = ''; }
    st.messages.push(o);
    return o;
  }
  function approve(st, id, d) {
    const m = st.messages.find(x => x.id === id);
    if (!m) fail('الرسالة مش موجودة.');
    if (m.status === 'approved') fail('الرسالة دي معتمدة قبل كده.');
    const t = post(st, { ...d, source: m.source, ref: m.ref, msgId: m.id });
    m.status = 'approved'; m.txId = t.id; m.decidedAt = t.createdAt; m.text = ''; // خلصنا منه: المبلغ والتاريخ وآخر 4 أرقام كفاية
    audit(st, 'approve', 'message', m.id, null, { txId: t.id });
    return t;
  }
  function reject(st, id) {
    const m = st.messages.find(x => x.id === id);
    if (!m || m.status === 'approved') fail('الرسالة دي معتمدة. ألغِ الحركة نفسها من صفحة الحركات.');
    m.status = 'rejected'; m.text = ''; m.decidedAt = new Date().toISOString();
    audit(st, 'reject', 'message', m.id);
  }

  /* ---------- التسجيل السريع بالكلام ---------- */
  const NUM = {
    واحد: 1, اتنين: 2, اثنين: 2, تلاته: 3, ثلاثه: 3, تلات: 3, ثلاث: 3, تلت: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7,
    تمانيه: 8, ثمانيه: 8, تمن: 8, تمان: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10, حداشر: 11, اتناشر: 12, تلتاشر: 13, تلاتاشر: 13, اربعتاشر: 14, خمستاشر: 15, خمسه_عشر: 15, ستاشر: 16,
    سبعتاشر: 17, تمنتاشر: 18, تسعتاشر: 19, عشرين: 20, تلاتين: 30, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, تمانين: 80, ثمانين: 80, تسعين: 90,
    ميه: 100, مايه: 100, مئه: 100, ميتين: 200, مئتين: 200, تلتميه: 300, تلاتميه: 300, ثلاثمايه: 300, ثلاثميه: 300, ربعميه: 400, اربعميه: 400, اربعمايه: 400, خمسميه: 500, خمسمايه: 500, ستميه: 600, ستمايه: 600,
    سبعميه: 700, سبعمايه: 700, تمنميه: 800, تمانميه: 800, ثمانمايه: 800, تسعميه: 900, تسعمايه: 900, الفين: 2000
  };
  const THOU = /^(?:الف|الاف|تلاف|ثلاف|ت?الاف)$/;
  function wordsToDigits(n) {
    const w = n.split(' ').map(x => { const k = x.replace(/^(و?)ب/, '$1'); return k !== x && (NUM[k.replace(/^و/, '')] !== undefined || THOU.test(k) || /^و?\d/.test(k)) ? k : x; }), out = []; let i = 0;
    const val = x => NUM[x] ?? (/^\d[\d,]*(?:\.\d+)?$/.test(x) ? Number(x.replace(/,/g, '')) : undefined);
    while (i < w.length) {
      const lead = /^و/.test(w[i]) && val(w[i]) === undefined && !THOU.test(w[i]) ? 'و' : '';
      const first = lead ? w[i].slice(1) : w[i];
      if (val(first) === undefined && !THOU.test(first)) { out.push(w[i++]); continue; }
      let total = 0, cur = 0, last = 0, k = i, tok = first;
      for (;;) {
        if (THOU.test(tok)) { total += (cur || 1) * 1000; cur = 0; last = 1000; }
        else { const v = val(tok); cur += v; last = v; }
        k++;
        if (k >= w.length) break;
        if (THOU.test(w[k])) { tok = w[k]; continue; }
        // "مية وعشرين": نكمل نفس الرقم بس لو الجزء الجديد أصغر، ومكتوب كلام
        const nx = w[k].startsWith('و') ? w[k].slice(1) : w[k] === 'و' ? '' : null;
        if (nx && NUM[nx] !== undefined && (last >= 100 ? NUM[nx] < last : last < 10 && NUM[nx] >= 20 && NUM[nx] < 100)) { tok = nx; continue; }
        break;
      }
      out.push(lead + (total + cur)); i = k;
    }
    return out.join(' ');
  }
  const KEYS = {
    food: 'اكل|فطار|غدا|غداء|عشا|عشاء|كشري|قهوه|شاي|مطعم|طلبات|سوبر ?ماركت|بقاله|خضار|فاكهه|لحمه|فراخ|عيش|كافيه|سندوتش|بيتزا|عصير|مشروب',
    transport: 'مواصلات|اوبر|تاكسي|مترو|ميكروباص|اتوبيس|بنزين|جراج|ركنه|كريم|ديدي|قطر|سواق',
    bills: 'فاتوره|فواتير|كهربا|كهرباء|مياه|غاز|نت|انترنت|موبايل|رصيد|شحن|تليفون|اشتراك',
    home: 'ايجار|البيت|صيانه|سباك|كهربائي|نضافه|منظفات|عفش|اثاث',
    health: 'دكتور|دوا|دواء|ادويه|صيدليه|تحاليل|اشعه|مستشفي|كشف|جيم',
    fun: 'سينما|خروجه|نتفلكس|لعبه|العاب|سفر|رحله|فسحه',
    education: 'كورس|مدرسه|جامعه|كتاب|كتب|درس|دروس|مصاريف الدراسه',
    family: 'هديه|هدايا|ماما|بابا|الولاد|العيال|عيديه|صدقه|زكاه',
    shopping: 'هدوم|لبس|جزمه|شنطه|امازون|نون|جوميا|مشتريات|شراء'
  };
  function parseQuick(text, st, t0) {
    t0 = t0 || today();
    let n = wordsToDigits(norm(text).replace(/[؟!]/g, ' ').replace(/(\d)\s*(?:جنيها?|ج\.م|egp|le)(?=\s|$|،|,)/g, '$1 '));
    n = n.replace(/\s+/g, ' ');
    let date = t0;
    if (/اول امبارح|اول امس/.test(n)) date = addDays(t0, -2); else if (/امبارح|امس/.test(n)) date = addDays(t0, -1);
    n = n.replace(/(?:اول )?(?:امبارح|امس)|النهارده|النهاردا|اليوم/g, ' ');
    const act = st.accounts.filter(a => !a.archived);
    const findAcc = s => {
      const vf = /فودافون(?: كاش)?/.exec(s), vfa = vf && act.find(a => a.type === 'wallet' && /vodafone|فودافون/i.test(a.name));
      if (vfa) return { id: vfa.id, w: vf[0] };
      const named = act.map(a => ({ a, k: norm(a.name).replace(/^ال/, '') })).filter(x => x.k.length > 1 && s.includes(x.k)).sort((x, y) => y.k.length - x.k.length)[0];
      if (named) return { id: named.a.id, w: named.k };
      const card = st.cards.map(c => ({ c, k: norm(c.name) })).find(x => x.k.length > 1 && s.includes(x.k));
      if (card) return { id: card.c.accountId, cardId: card.c.id, w: card.k };
      const al = [[/كاش|نقدي|نقديه/, 'cash'], [/فودافون(?: كاش)?|محفظه/, 'wallet'], [/كريديت|ائتمان/, 'credit'], [/البنك|بنك/, 'bank'], [/فيزا|كارت|بطاقه/, 'card']];
      for (const [re, ty] of al) {
        const m = s.match(re); if (!m) continue;
        if (ty === 'card') { const c = act.find(a => a.type === 'credit'); if (st.cards[0]) return { id: st.cards[0].accountId, cardId: st.cards[0].id, w: m[0] }; if (c) return { id: c.id, w: m[0] }; continue; }
        const a = act.find(x => x.type === ty); if (a) return { id: a.id, w: m[0] };
      }
      return null;
    };
    const parts = n.split(/\s*[،؛\n]\s*|,\s+|\s+و\s*(?=\d)|\s+و(?=(?:صرفت|دفعت|قبضت|اشتريت|جبت|حولت|سحبت))/).filter(p => /\d/.test(p)).flatMap(p => {
      // "خضار ب 80 وفراخ ب 210" (السعر بعد الاسم) أو "50 كشري 20 شاي" (السعر قبله)
      if ((p.match(/\d[\d.,]*/g) || []).length < 2) return [p];
      const lead = p.split(/\d/)[0].replace(/(?:^|\s)(?:صرفت|دفعت|اشتريت|جبت|قبضت|استلمت|جالي|ب|في|علي)(?=\s|$)/g, ' ').trim();
      return lead ? p.match(/[^\d]*\d[\d.,]*(?:[^\d]*$)?/g).map((x, i) => i ? x.replace(/^\s*و/, '') : x) : p.split(/\s+(?=\d)/).reduce((a, x) => { if (a.length && !/\d/.test(a[a.length - 1])) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []);
    });
    const orig = {}; digits(text).split(/[\s،؛,]+/).forEach(w => { const k = norm(w); orig[k] = w; if (/^و/.test(k)) orig[k.slice(1)] = orig[k.slice(1)] || w.slice(1); });
    let mode = null; const whole = findAcc(n);
    const firstAcc = act.find(a => a.type === 'cash') || act[0];
    return parts.map(p => {
      if (/قبضت|استلمت|جالي|جاني|كسبت|دخلي/.test(p)) mode = 'income';
      else if (/سحبت/.test(p)) mode = 'withdraw';
      else if (/حولت/.test(p)) mode = 'transfer';
      else if (/صرفت|دفعت|اشتريت|جبت/.test(p) || !mode) mode = /مرتب|مكافاه/.test(p) ? 'income' : 'expense';
      const amount = toMinor((p.match(/\d[\d,]*(?:\.\d+)?/) || ['0'])[0]);
      const r = { type: mode, amount, date, desc: '', cat: null, accountId: '', toAccountId: '', cardId: '' };
      if (mode === 'transfer' || mode === 'withdraw') {
        const [a, b] = p.split(/\s(?:الي|علي|ل(?=\S))\s*/);
        const from = findAcc((a.split(/\sمن\s/)[1]) || (b && b.split(/\sمن\s/)[1]) || (mode === 'withdraw' ? p.replace(/كاش|نقدي/, '') : '')), to = b && findAcc(b.split(/\sمن\s/)[0]);
        const def = mode === 'withdraw' ? act.find(x => x.type === 'bank') : null;
        r.type = 'transfer'; r.accountId = (from || def || {}).id || ''; r.toAccountId = mode === 'withdraw' ? (firstAcc || {}).id || '' : (to || {}).id || '';
        r.desc = mode === 'withdraw' ? 'سحب نقدي' : 'تحويل';
        return r;
      }
      const acc = findAcc(p) || whole;
      r.accountId = acc ? acc.id : (firstAcc || {}).id || ''; r.cardId = (acc && acc.cardId) || '';
      let d = p.replace(/\d[\d,]*(?:\.\d+)?/, ' ').replace(/(?:^|\s)(?:جنيها?|صرفت|دفعت|اشتريت|جبت|قبضت|استلمت|جالي|جاني|كسبت|في|علي|ب|بـ)(?=\s|$)/g, ' ');
      if (acc) d = d.replace(new RegExp('(?:^|\\s)(?:من|ب|عن طريق)?\\s*(?:ال)?' + acc.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=\\s|$)'), ' ').replace(/\sمن\s*$/, ' ');
      r.desc = d.replace(/\s+/g, ' ').trim().split(' ').map(w => orig[w] || w).join(' ');
      if (mode === 'income') r.cat = /مرتب/.test(p) ? 'salary' : /مكافاه|بونص/.test(p) ? 'bonus' : 'extra';
      else {
        const own = st.categories.find(c => c.kind === 'expense' && !c.archived && c.id !== 'other' && p.includes(norm(c.name)));
        r.cat = own ? own.id : (Object.entries(KEYS).find(([, k]) => new RegExp('(?:^|\\s)(?:ال|لل|و)?(?:' + k + ')(?=\\s|$)').test(p)) || ['other'])[0];
      }
      return r;
    }).filter(r => r.amount > 0);
  }

  /* ---------- الدعوات ---------- */
  /** رقم بصيغة واتساب الدولية: 010... يبقى 2010... */
  function phone(v) {
    let d = digits(v).replace(/[\s()+.-]/g, ''); if (!/^\d+$/.test(d)) return '';
    if (d.startsWith('00')) d = d.slice(2); else if (/^01[0125]\d{8}$/.test(d)) d = '2' + d; else if (/^1[0125]\d{8}$/.test(d)) d = '20' + d;
    return /^[1-9]\d{7,14}$/.test(d) ? d : '';
  }
  const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb64 = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));
  const tidy = s => String(s || '').replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 40);
  const GATE = /^(?:a\/)?macros\/(?:[\w.-]+\/)?s\/[\w-]{20,200}\/exec$/, HOST = 'https://script.google.com/';
  const inviteCode = (name, from, url, code) => b64(JSON.stringify([tidy(name), tidy(from), String(url || '').replace(HOST, ''), code || '']));
  const secret = () => { const a = new Uint8Array(24); globalThis.crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); };
  const mail = v => { const s = String(v || '').trim().toLowerCase(); return /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : ''; };
  function inviteRead(s) { try { const [n, f, u, c] = JSON.parse(unb64(s)); if (!GATE.test(u) || !/^\w{24,80}$/.test(c)) return null; return { name: tidy(n), from: tidy(f), url: HOST + u, code: c }; } catch { return null; } }

  /* ---------- نقل بيانات النسخة القديمة ---------- */
  function migrate(o) {
    const st = blank(), t0 = today(), m = v => Math.max(0, Math.round(Number(v || 0) * 100));
    const dt = v => { if (validDate(v)) return v; return msgDate(String(v || ''), '2999-01-01') || t0; };
    const catBy = nm => { let c = st.categories.find(x => x.kind === 'expense' && x.name === nm); if (!c && nm && nm.length < 20) { c = { id: uid(), name: nm, kind: 'expense' }; st.categories.push(c); } return c ? c.id : 'other'; };
    let net = 0;
    (o.income || []).forEach(x => { const a = m(x.amount); if (!a) return; net += a; post(st, { type: 'income', amount: a, date: dt(x.date), accountId: 'cash', cat: x.kind === 'مرتب' ? 'salary' : x.kind === 'مكافأة' ? 'bonus' : 'extra', desc: x.note || x.kind, source: 'import' }); });
    (o.expenses || []).forEach(x => { const a = m(x.amount); if (!a) return; net -= a; post(st, { type: 'expense', amount: a, date: dt(x.date), accountId: 'cash', cat: catBy(x.category), desc: x.title, source: 'import' }); });
    // النسخة القديمة ما كانتش بتسجل الحساب، فبنخلي رصيد الكاش صفر لحد ما صاحبه يضبطه
    st.accounts[0].opening = -net;
    (o.groups || []).forEach(g => {
      const day = Math.min(31, Math.max(1, Number(g.payDay) || 1)), start = dt(g.startDate), first = nextDay(day, start), count = Math.max(1, Math.round(Number(g.count) || 1));
      st.gams.push({ id: g.id || uid(), name: String(g.name || 'جمعية'), share: m(g.installment) || Math.round(m(g.total) / count), count, first, freq: 'month', every: 1, turn: 1, receiveDate: dt(g.receiveDate), paidBefore: Math.min(count, Number(g.paid) || 0), receivedBefore: dt(g.receiveDate) < t0, accountId: 'cash', note: g.note || '' });
    });
    (o.debts || []).forEach(d => st.debts.push({ id: d.id || uid(), type: d.type === 'lent' ? 'lent' : 'owed', person: String(d.person || ''), total: m(d.total), paidBefore: m(d.paid), date: dt(d.date), due: validDate(d.dueDate) ? d.dueDate : '', note: d.note || '' }));
    const s = o.settings || {};
    if (Number(s.salaryDay) && Number(s.salaryAmount)) st.incomes.push({ id: uid(), name: 'المرتب', kind: 'salary', amount: m(s.salaryAmount), freq: 'month', every: 1, first: nextDay(Number(s.salaryDay), t0), accountId: 'cash' });
    (o.transactions || []).filter(x => x.status !== 'approved').forEach(x => addMessage(st, x.raw || '', 'import'));
    audit(st, 'import', 'legacy', '');
    return st;
  }

  /** ما نسيبش نص أي رسالة اتراجعت، ولا نص جوه بصمة التكرار (نسخ قديمة) */
  function scrub(st) { st.messages.forEach(m => { if (m.text && ['approved', 'rejected', 'dup'].includes(m.status)) m.text = ''; if (m.fp && m.fp.includes('|')) m.fp = hash(m.fp); }); return st; }
  /** يربط آخر 4 أرقام بحساب: بطاقة جديدة، أو رقم الحساب نفسه */
  function learn(st, m, accountId) {
    const a = st.accounts.find(x => x.id === accountId); if (!a || !/^\d{4}$/.test(m.last4 || '') || st.cards.some(x => x.last4 === m.last4) || st.accounts.some(x => x.last4 === m.last4)) return null;
    if ((!m.plastic || ['credit', 'prepaid'].includes(a.type)) && !a.last4) { a.last4 = m.last4; audit(st, 'save', 'accounts', a.id, null, { name: a.name + ' •• ' + m.last4 }); return null; }
    const c = { id: uid(), name: (m.plastic ? 'كارت ' : 'حساب ') + (a.bank || a.name), last4: m.last4, accountId }; st.cards.push(c); audit(st, 'save', 'cards', c.id, null, { name: c.name + ' •• ' + m.last4 }); return c.id;
  }
  /** إصلاح الروابط بعد ما البيانات تيجي من أكتر من جهاز:
      علامة "ملغية" وحالة الرسالة بيتحسبوا من القيود نفسها، مش من نسخة ممكن تكون قديمة */
  function heal(st) {
    st.txs.sort((a, b) => a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1);
    const by = new Map(st.txs.map(t => [t.id, t])), seen = new Set();
    st.txs.forEach(t => { delete t.reversedBy; delete t.updatedAt; });
    // لو الجهازين لغوا نفس الحركة، الإلغاء يتحسب مرة واحدة
    st.txs = st.txs.filter(t => { if (!t.reversalOf) return true; if (seen.has(t.reversalOf) || !by.has(t.reversalOf)) return false; seen.add(t.reversalOf); by.get(t.reversalOf).reversedBy = t.id; return true; });
    // لو السنة اتقفلت من جهازين، رصيد أول السنة يتحسب مرة واحدة
    const yo = new Set(), twice = new Set(); st.txs.forEach(t => { if (live(t) && t.link && t.link.kind === 'yopen') { const k = linkKey(t.link); if (yo.has(k)) twice.add(t.id); yo.add(k); } }); if (twice.size) st.txs = st.txs.filter(t => !twice.has(t.id));
    const m = new Map(); st.txs.forEach(t => { if (live(t) && t.msgId) m.set(t.msgId, t.id); });
    st.messages.forEach(x => { if (m.has(x.id)) { x.status = 'approved'; x.txId = m.get(x.id); } else if (x.status === 'approved') { x.status = 'pending'; x.txId = null; } });
    scrub(st);
    st.messages.sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
    st.audit.sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
    return st;
  }

  /* ---------- نسخة احتياطية ---------- */
  const hash = s => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; } return a.toString(16) + '-' + b.toString(16) + '-' + s.length; };
  function pack(st) {
    const data = clone(st); data.settings.lock = null;
    return { app: 'amwaly', v: VERSION, at: new Date().toISOString(), sum: hash(JSON.stringify(data)), data };
  }
  function check(st) {
    if (!st || st.v !== VERSION) return false;
    if (st.invites === undefined) st.invites = []; // نسخ قبل ميزة الدعوات
    for (const k of ['accounts', 'cards', 'categories', 'txs', 'incomes', 'gams', 'plans', 'debts', 'bills', 'reminders', 'messages', 'audit', 'invites']) if (!Array.isArray(st[k])) return false;
    const safe = v => typeof v === 'string' && /^[\w-]{1,60}$/.test(v);
    for (const k of ['accounts', 'cards', 'categories', 'txs', 'incomes', 'gams', 'plans', 'debts', 'bills', 'reminders', 'messages', 'invites']) if (!st[k].every(x => x && safe(x.id))) return false;
    const ids = new Set(st.accounts.map(a => a.id));
    return !!st.settings && typeof st.budgets === 'object' && st.accounts.every(a => Number.isInteger(a.opening)) &&
      st.txs.every(t => TYPES.includes(t.type) && Number.isInteger(t.amount) && t.amount > 0 && validDate(t.date) && ids.has(t.accountId)) &&
      new Set(st.txs.map(t => t.id)).size === st.txs.length;
  }
  function unpack(o) {
    if (o && Array.isArray(o.income) && Array.isArray(o.expenses) && Array.isArray(o.groups) && Array.isArray(o.debts)) return migrate(o);
    if (!o || o.app !== 'amwaly' || !o.data) fail('الملف ده مش نسخة احتياطية من التطبيق.');
    if (o.sum !== hash(JSON.stringify(o.data)) || !check(o.data)) fail('الملف ناقص أو متغيّر، ومش هينفع نسترجعه.');
    return o.data;
  }

  return {
    uid, clone, iso, today, digits, toMinor, validDate, addMonths, addDays, diffDays, nextDay, norm,
    blank, post, reverse, amend, similar, live, effects, balances, audit, fail,
    dueOf, schedule, done, debtPaid, debtLeft, gamTotal, gamReceive, commitments, cardDues, expected, windowEnd, available, report, closedTo, balancesAt, movement, yearDue, closeYear, reopenYear, notify, alerts,
    sanitize, parseMessage, addMessage, approve, reject, parseQuick, phone, mail, secret, inviteCode, inviteRead, migrate, heal, scrub, learn, pack, unpack, check
  };
});
