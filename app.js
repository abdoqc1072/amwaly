/* واجهة التطبيق. كل الحسابات في core.js، والملف ده بيعرض وبيستقبل بس. */
(() => {
  'use strict';
  const C = Core, KEY = 'myFinanceDB_v3', OLD = 'myFinanceDB', Native = window.Native || null, GD = !Native && window.Drive || null, US = window.Users || null, Cloud = window.Sheet && Sheet.on ? Sheet : US && US.on ? US : GD && GD.on ? GD : null, GUEST = 'amwaly_guest', PASS = 'amwaly_pass', CF = window.AMWALY || {}, web = location.protocol.startsWith('http'), only = !!CF.inviteOnly && !Native && web, LOCK = 'amwaly_lock', BIO = 'amwaly_bio', PHONE = 'amwaly_phone', FRESH = 'amwaly_in';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- التخزين: الحالة كلها بتتحفظ مرة واحدة أو ما تتحفظش خالص ---------- */
  const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };
  let db, page = 'home', tab = 'all', locked = false, notice = '';
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch { notice = 'المتصفح مانع الحفظ، فالبيانات هتضيع لما تقفل الصفحة.'; }
    if (raw) {
      try { const d = JSON.parse(raw); if (C.check(d)) { db = C.scrub(d); return; } } catch { }
      try { localStorage.setItem(KEY + '_broken', raw); } catch { }
      notice = 'البيانات المحفوظة فيها مشكلة. احتفظنا بنسخة منها جنب التطبيق وبدأنا من جديد. استرجع آخر نسخة احتياطية من الإعدادات.';
      db = C.blank(); return;
    }
    try {
      const o = JSON.parse(localStorage.getItem(OLD));
      if (o && ((o.income || []).length || (o.expenses || []).length || (o.groups || []).length || (o.debts || []).length || (o.transactions || []).length)) {
        db = C.migrate(o); localStorage.setItem(KEY, JSON.stringify(db));
        notice = 'نقلنا بياناتك من النسخة القديمة، والنسخة الأصلية لسه موجودة. ادخل على حساباتي واكتب رصيد كل حساب دلوقتي.'; return;
      }
    } catch { }
    db = C.blank();
  }
  function commit(fn) {
    const next = C.clone(db), out = fn(next);
    if (Cloud) { Cloud.save(next); db = next; render(); return out; }
    try { localStorage.setItem(KEY, JSON.stringify(next)); }
    catch { C.fail('مقدرناش نحفظ. مساحة المتصفح خلصت أو الحفظ ممنوع.'); }
    db = next; render(); return out;
  }
  window.addEventListener('storage', e => { if (!Cloud && e.key === KEY && e.newValue) { try { const d = JSON.parse(e.newValue); if (C.check(d)) { db = d; render(); } } catch { } } });

  /* ---------- عرض ---------- */
  const num = v => (v / 100).toLocaleString('en-US', { minimumFractionDigits: v % 100 ? 2 : 0, maximumFractionDigits: 2 });
  const M = (v, cls) => `<span class="mm"><span class="m ${cls || ''}">${num(v)}</span> ج.م</span>`;
  const signed = (v, cls) => `<span class="m ${cls || ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v))}</span>`;
  const plain = v => (v / 100).toString();
  const T = () => C.today();
  const D = d => { if (!d) return ''; const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', ...(String(y) !== T().slice(0, 4) && Math.abs(C.diffDays(T(), d)) > 150 ? { year: 'numeric' } : {}) }); };
  const plural = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many;
  const days = n => plural(n, 'يوم', 'يومين', 'أيام', 'يوم');
  const when = d => { const n = C.diffDays(T(), d); return n === 0 ? 'النهارده' : n === 1 ? 'بكرة' : n < 0 ? 'متأخر ' + days(-n) : n <= 14 ? 'بعد ' + days(n) : D(d); };
  const acc = id => db.accounts.find(a => a.id === id), accName = id => (acc(id) || {}).name || 'حساب محذوف';
  const cat = id => (db.categories.find(c => c.id === id) || {}).name || '';
  const COL = { gam: '--gam', gamin: '--gam', plan: '--plan', bill: '--bill', debt: '--debt', lent: '--debt', card: '--card5', income: '--free' };
  const KIND = { gam: 'جمعية', gamin: 'قبض جمعية', plan: 'قسط', bill: 'فاتورة', debt: 'دين عليك', lent: 'فلوس ليك', card: 'بطاقة ائتمان', income: 'دخل' };
  const c = k => `style="--c:var(${COL[k] || '--line'})"`;
  const IC = {
    home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z', tx: 'M4 7h13l-3-3M20 17H7l3 3', due: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4', more: 'M5 7h14M5 12h14M5 17h14', plus: 'M12 5v14M5 12h14',
    acc: 'M3 7h18v12H3zM3 11h18M7 15h4', inc: 'M12 4v12M7 11l5 5 5-5M5 20h14', msg: 'M4 5h16v11H9l-5 4z', rep: 'M5 20V11M12 20V5M19 20v-6', set: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 4.5v5M7 14.5v5', mic: 'M9 4h6v9H9zM5 11c0 4 3 6 7 6s7-2 7-6M12 17v4', x: 'M6 6l12 12M18 6 6 18'
  };
  Object.assign(IC, { wallet: 'M4 7h15v12H4zM4 7l11-3v3M15 13h4', warn: 'M12 4 2.5 20h19zM12 10v5M12 17.5v.1', cash: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M6 12h.1M18 12h.1', bank: 'M3 10l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 20h18', phone: 'M7 3h10v18H7zM11 18h2' });
  IC.finger = 'M12 11v3c0 2.5-.6 4.6-1.8 6.5M8.5 19c.9-1.6 1.3-3.300 1.300-5v-3a2.200 2.200 0 0 1 4.400 0v2.500c0 2-.3 3.800-1 5.500M6 16.500c.4-1.200.6-2.500.6-4V11a5.400 5.400 0 0 1 10.800 0v2c0 1.700-.1 3.200-.5 4.700M4.500 8A8.300 8.300 0 0 1 12 3.300 8.300 8.300 0 0 1 19.500 8';
  const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
  const PAGES = [['home', 'الرئيسية', 'home', 1], ['tx', 'الحركات', 'tx', 1], ['due', 'التزاماتي', 'due', 1], ['acc', 'حساباتي', 'acc'], ['inc', 'الدخل والمرتب', 'inc'], ['msg', 'رسائل البنك', 'msg'], ['rep', 'التقارير', 'rep'], ['set', 'الإعدادات', 'set']];
  const waiting = () => db.messages.filter(m => ['pending', 'fix'].includes(m.status)).length;
  function toast(t, undo) {
    const e = $('#toast'); e.textContent = t; if (undo) { const x = document.createElement('button'); x.textContent = 'تراجع'; x.onclick = () => { e.classList.remove('on'); try { undo(); toast('اتلغت'); } catch (er) { toast(er.user ? er.message : 'مقدرناش نلغيها. الغيها من الحركات.'); } }; e.append(x); }
    e.classList.toggle('do', !!undo); e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), undo ? 8000 : 4200);
  }
  /** يسجل حركات على طول ويسيب فرصة للتراجع */
  function record(l, say) { let ids; commit(s => { ids = l.map(x => C.post(s, x).id); }); toast(say, () => commit(s => ids.forEach(i => C.reverse(s, i, 'تراجع')))); }
  const sinks = l => { const st = C.clone(db), x = C.balances(st); l.forEach(d => C.post(st, d)); const y = C.balances(st); return st.accounts.some(a => (a.type === 'credit' ? a.limit && a.limit + y[a.id] < 0 : y[a.id] < 0) && y[a.id] < x[a.id]); };
  const empty = (t, a, b, d) => `<div class="empty"><p>${t}</p>${a ? `<button data-a="${a}" ${d || ''}>${b}</button>` : ''}</div>`;

  function render() {
    plan(); if (locked) return; if (hello) return showHello(); if (shut) return showShut();
    // نحافظ على اللي بيتكتب لو الشاشة اترسمت تاني (مثلاً وصل تعديل من جهاز تاني)
    const keep = ['q', 'raw'].map(i => [i, ($('#' + i) || {}).value]), foc = document.activeElement && ['q', 'raw', 'fq'].includes(document.activeElement.id) ? document.activeElement : null, fid = foc && foc.id, pos = foc && foc.selectionStart;
    const w = waiting(), bd = w ? `<i class="badge" style="font-style:normal">${w}</i>` : '';
    $('#nav').innerHTML = `<b class="logo"><img src="icons/logo.png" alt="" width="34" height="34">أموالي</b>` + PAGES.map(([id, n, i, nar], k) =>
      (k === 2 ? `<button class="add" data-a="new" aria-label="إضافة">${ic('plus')}<span>إضافة</span></button>` : '') +
      `<button class="${nar ? '' : 'wide'}" data-a="go" data-p="${id}" ${page === id ? 'aria-current="page"' : ''}>${ic(i)}${n}${id === 'msg' ? bd : ''}</button>`).join('') +
      `<button class="narrow" data-a="more" ${['acc', 'inc', 'msg', 'rep', 'set'].includes(page) ? 'aria-current="page"' : ''}>${ic('more')}المزيد${bd}</button>`;
    $('#view').innerHTML = (notice ? `<div class="note row"><span class="grow">${esc(notice)}</span><button class="txt" data-a="hush">تمام</button></div>` : '') + VIEWS[page]();
    if (page === 'tx') drawTx();
    keep.forEach(([i, v]) => { const e = $('#' + i); if (e && v) e.value = v; });
    if (fid && $('#' + fid)) { $('#' + fid).focus({ preventScroll: true }); try { $('#' + fid).setSelectionRange(pos, pos); } catch { } }
    if (Cloud) showSync();
  }
  let sync = 'saved', hello = null, shut = '', joined = null;
  function showSync() { const e = $('#sync'); if (!e) return; const t = { saved: '', saving: '', offline: 'مش واصلين للشيت. تعديلاتك محفوظة على الجهاز ده وهتتبعت أول ما الاتصال يرجع.', stale: 'مش واصلين للشيت دلوقتي، ممكن اللي قدامك يكون قديم.', key: 'مفتاح الشيت اتغيّر، والمزامنة واقفة. اربط تاني من الإعدادات.', broken: 'فيه مشكلة في صفحة _data، والمزامنة واقفة.', auth: 'الدخول بجوجل خلص وقته. تعديلاتك محفوظة على الجهاز لحد ما تكمّل.', gone: 'مش لاقيين شيت «أموالي» على Drive. لو مسحته، رجّعه من سلة المهملات وحدّث الصفحة.' }[sync]; const t2 = Cloud !== US ? t : sync === 'auth' ? 'محتاج تدخل تاني بالباسورد. تعديلاتك محفوظة على الجهاز.' : sync === 'gone' ? 'صاحب التطبيق وقف الحساب ده.' : sync === 'broken' ? 'فيه مشكلة في بياناتك المحفوظة، والمزامنة واقفة.' : t && t.replace('مش واصلين للشيت', 'مفيش اتصال'); e.textContent = t2; e.hidden = !t2; if (sync === 'auth') e.insertAdjacentHTML('beforeend', Cloud === US ? ' <button data-a="urelog">ادخل</button>' : ' <button data-a="gresume">كمّل بجوجل</button>'); }
  function go(p, t) { page = p; if (p === 'set' && Cloud && Cloud === Sheet) loadUsers(); if (p === 'set' && Cloud && Cloud === Sheet && db.invites.length) Sheet.joined().then(j => { if (JSON.stringify(j) !== JSON.stringify(joined)) { joined = j; if (page === 'set' && !sheet.open) render(); } }).catch(() => { }); if (t) tab = t; else if (p === 'due') tab = 'all'; closeSheet(); render(); scrollTo(0, 0); $('#view').focus({ preventScroll: true }); }

  /* ---------- الصفحات ---------- */
  function dueRow(o) {
    const n = o.count ? ` ${o.n + 1} من ${o.count}` : '';
    const inn = ['income', 'gamin', 'lent'].includes(o.kind);
    return `<li><i class="dot" ${c(o.kind)}></i><div class="t"><b>${esc(o.title)}</b><small>${KIND[o.kind]}${n}، <span class="${o.overdue ? 'bad' : ''}">${o.due ? when(o.due) : 'من غير ميعاد'}</span></small></div><span class="m">${num(o.amount)}</span><button data-a="pay" data-k="${o.kind}" data-id="${o.id}" data-n="${o.n}">${inn ? 'استلمت' : 'دفعت'}</button></li>`;
  }
  function txRow(t, dated) {
    const e = C.effects(t), v = t.type === 'transfer' ? 0 : e[0][1];
    const lbl = t.desc || cat(t.cat) || { transfer: 'تحويل', in: 'فلوس دخلت', out: 'فلوس خرجت' }[t.type];
    const sub = t.type === 'transfer' ? `من ${esc(accName(t.accountId))} إلى ${esc(accName(t.toAccountId))}` : [t.cat && cat(t.cat) !== lbl ? cat(t.cat) : '', cardName(t) || accName(t.accountId)].filter(Boolean).map(esc).join('، ');
    return `<li class="tap ${C.live(t) ? '' : 'void'}"><button class="tapb" data-a="tx" data-id="${t.id}"><div class="t"><b>${esc(lbl)}</b><small>${sub}${dated ? '، ' + (t.date === T() ? 'النهارده' : D(t.date)) : ''}${C.live(t) ? '' : '، ملغية'}</small></div>${t.type === 'transfer' ? `<span class="m">${num(t.amount)}</span>` : signed(v, t.link && ['adjust', 'yopen'].includes(t.link.kind) ? '' : v > 0 ? 'ok' : 'bad')}</button></li>`;
  }
  const TILE = { cash: ['cash', '--ok'], bank: ['bank', '--blue'], wallet: ['phone', '--bad'], saving: ['bank', '--ok'], prepaid: ['acc', '--warn'], credit: ['acc', '--act'] };
  /** صف الالتزام في الرئيسية: "دفعت" بتسجل على طول لو الرصيد يكفي */
  function homeRow(o) {
    const inn = ['income', 'gamin', 'lent'].includes(o.kind), n = o.due ? C.diffDays(T(), o.due) : null, cls = o.overdue && !inn ? 'bad' : n !== null && n <= 3 ? 'warn' : '';
    return `<li class="${n !== null && n <= 0 ? 'side ' + (cls === 'bad' ? 'red' : '') : ''}"><i class="dot" ${c(o.kind)}></i><div class="t"><b>${esc(o.title)}</b><small>${KIND[o.kind]}${o.count ? ` ${o.n + 1} من ${o.count}` : ''}</small><span class="chip ${cls}">${o.due ? when(o.due) : 'من غير ميعاد'}</span></div><span class="m">${num(o.amount)}</span><button data-a="payNow" data-k="${o.kind}" data-id="${o.id}" data-n="${o.n}" aria-label="${inn ? 'استلمت' : 'دفعت'} ${esc(o.title)}">${inn ? 'استلمت' : 'دفعت'}</button></li>`;
  }
  const HUES = ['#8b5cf6', '#38bdf8', '#f59e0b', '#10b981', '#f472b6', '#64748b'];
  /** المصاريف: دايرة ونسب، ومعاهم متوسط اليوم ونسبة اللي اتسدد */
  function minis(r, day) {
    const set = C.done(db); let paid = 0, all = 0;
    [['gam', db.gams, 'share'], ['plan', db.plans, 'installment']].forEach(([k, l, f]) => l.filter(p => !p.closed).forEach(p => C.schedule(db, k, p, '9999-12-31', set).forEach(x => { all += p[f]; if (x.done) paid += p[f]; })));
    const part = all ? Math.floor(paid / all * 100) : 0;
    const mini = `<div class="box minis"><div><small>متوسط الصرف في اليوم</small>${M(Math.round(r.expense / day / 100) * 100)}</div>${all ? `<div><small>سددت من الجمعيات والأقساط</small><span><b class="m">${part}%</b> <span class="mute small">${num(paid)} من ${num(all)}</span></span><div class="meter" role="img" aria-label="${part}%"><i style="width:${part}%;--c:var(--ok)"></i></div></div>` : ''}</div>`;
    return mini;
  }
  function spent(r) {
    let l = Object.entries(r.byCat).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]).map(([k, v]) => [cat(k) || k, v]);
    if (!l.length) return empty('لسه ما سجلتش مصاريف الشهر ده.');
    if (l.length > 6) l = l.slice(0, 5).concat([['باقي الأنواع', l.slice(5).reduce((s, x) => s + x[1], 0)]]);
    const sum = l.reduce((s, x) => s + x[1], 0), hue = i => HUES[l[i][0] === 'باقي الأنواع' ? 5 : i], pc = v => { const p = v / sum * 100; return p > 0 && p < 1 ? '<1' : Math.round(p); }; let at = 0;
    const arcs = l.map(([, v], i) => { const p = v / sum * 100, g = l.length > 1 ? Math.min(.8, p / 3) : 0, o = `<circle cx="21" cy="21" r="15.9155" stroke="${hue(i)}" stroke-dasharray="${(p - g).toFixed(3)} ${(100 - p + g).toFixed(3)}" stroke-dashoffset="${(-at).toFixed(3)}"/>`; at += p; return o; }).join('');
    return `<div class="box"><div class="spent"><div class="donut"><svg viewBox="0 0 42 42" role="img" aria-label="${l.map(([n, v]) => `${esc(n)} ${esc(String(pc(v)))}%`).join('، ')}">${arcs}</svg><div><small>إجمالي المصاريف</small><b class="m">${num(sum)}</b><small>ج.م</small></div></div>
      <div>${l.map(([n, v], i) => `<div class="cat" style="--c:${hue(i)}"><div><span class="key">${esc(n)}</span><span>${M(v)} <span class="mute small"><bdi dir="ltr">${esc(String(pc(v)))}%</bdi></span></span></div><div class="meter"><i style="width:${(v / sum * 100).toFixed(2)}%"></i></div></div>`).join('')}</div></div></div>`;
  }
  const VIEWS = {
    home() {
      const a = C.available(db), w = a.window, t0 = T(), b = C.balances(db);
      const till = w.mode === 'salary' ? `لحد المرتب يوم ${D(w.salary)}` : w.mode === 'month' ? 'لحد آخر الشهر' : `خلال ${days(w.mode === 'nosalary' ? 30 : db.settings.windowDays)}`;
      const gap = a.held - a.total, cover = a.held ? Math.max(0, Math.min(100, Math.floor(a.total / a.held * 100))) : 100, live = db.accounts.filter(x => !x.archived);
      const started = db.txs.length || db.accounts.some(x => x.opening), hasSal = db.incomes.some(x => !x.closed), hasDue = db.gams.length + db.plans.length + db.bills.length + db.debts.length;
      const lateIn = C.expected(db, t0, t0), late = C.commitments(db, t0, t0), wait = waiting(), rem = db.reminders.filter(r => !r.done && r.date <= t0);
      const next = C.commitments(db, C.addDays(t0, 45), t0).filter(x => x.due > t0).concat(a.cards).sort((x, y) => (x.due || '9') < (y.due || '9') ? -1 : 1).slice(0, 5);
      const month = t0.slice(0, 7), r = C.report(db, { from: month + '-01', to: month + '-31' });
      return `<section class="hero" aria-label="معاك دلوقتي">
        <p class="cap">${ic('wallet')}معاك دلوقتي</p>
        <strong class="big ${a.total < 0 ? 'bad' : ''}"><span class="m">${a.total < 0 ? '−' : ''}${num(Math.abs(a.total))}</span> <small>ج.م</small></strong>
        <p class="where">${live.filter(x => x.type !== 'credit').map(x => `<span>${esc(x.name)}: ${M(b[x.id], b[x.id] < 0 ? 'bad' : '')}</span>`).join('')}</p>
        ${a.held ? `<div class="cmp"><div class="ends"><span style="--c:var(--ok)">معاك ${M(a.total)}</span><button data-a="gapV" style="--c:var(--act)">محجوز لالتزاماتك ${M(a.held)}</button></div>
          <div class="cbar" role="img" aria-label="اللي معاك بيغطي ${cover}% من التزاماتك"><i class="${gap > 0 ? '' : 'all'}" style="width:${gap > 0 ? cover : Math.round(a.total / (a.total + a.held) * 100)}%"></i></div>
          <p class="small mute">${gap > 0 ? `اللي معاك بيغطي ${cover}% من التزاماتك ${till}` : `هيفضل معاك ${M(-gap)} بعد التزاماتك${a.perDay >= 100 ? `، حوالي ${M(Math.floor(a.perDay / 100) * 100)} في اليوم ${till}` : ''}`}</p></div>` : started ? `<p class="small mute" style="margin-top:12px">مفيش التزامات محجوزة ${till}${a.perDay >= 100 ? `، يعني حوالي ${M(Math.floor(a.perDay / 100) * 100)} في اليوم` : ''}.</p>` : ''}
        ${gap > 0 ? `<button class="gap" data-a="gapV">${ic('warn')}<span>محتاج تأجل التزام أو تزود رصيد بقيمة ${M(gap)}</span><u>التفاصيل</u></button>` : ''}
      </section>
      <form class="quick" id="quick"><input name="q" id="q" autocomplete="off" aria-label="سجّل بالكلام" placeholder="صرفت 50 مواصلات و20 قهوة"><button type="button" class="mic" data-a="mic" aria-label="سجّل بصوتك">${ic('mic')}</button><button class="pri">سجّل</button></form>
      ${Native && !Cloud ? '<div class="note"><p>عندك بيانات على الموقع أو اللاب؟ اربط التطبيق وهتلاقيها هنا.</p><div class="act" style="margin-top:8px"><button data-a="linkF">اربط بياناتي</button></div></div>' : ''}
      ${!started || !hasSal || !hasDue ? `<section class="sec box"><h2>جهّز حسابك</h2><ol class="steps">
        <li class="${started ? 'done' : ''}"><span class="grow">اكتب معاك كام في كل حساب دلوقتي</span><button data-a="go" data-p="acc">حساباتي</button></li>
        <li class="${hasSal ? 'done' : ''}"><span class="grow">ضيف مرتبك وميعاد نزوله</span><button data-a="incF">أضف المرتب</button></li>
        <li class="${hasDue ? 'done' : ''}"><span class="grow">ضيف جمعية أو قسط أو دين</span><button data-a="newDue">أضف التزام</button></li></ol></section>` : ''}
      ${C.yearDue(db, t0) ? `<section class="sec box"><h2>سنة ${C.yearDue(db, t0)} خلصت</h2><p class="mute" style="margin-top:4px">اكتب معاك كام دلوقتي، وهنقفل السنة اللي فاتت ونبدأ ${C.yearDue(db, t0) + 1}. السنة القديمة هتنزل لك في ملف إكسل.</p><div class="act"><button class="pri" data-a="yearF">ابدأ ${C.yearDue(db, t0) + 1}</button></div></section>` : ''}
      ${Native && Native.alertState && Native.alertState() !== 'on' && !ls.get('amwaly_noalert') ? `<section class="sec box"><h2>شغّل الإشعارات</h2><p class="mute" style="margin-top:4px">نفكّرك بميعاد المرتب والأقساط والجمعيات، وكل يوم تسجّل اللي صرفته.</p><div class="act"><button class="pri" data-a="alertOn">شغّل الإشعارات</button><button data-a="alertNo">مش دلوقتي</button></div></section>` : ''}
      ${late.length || lateIn.length || wait || rem.length ? `<section class="sec"><header><h2>محتاج منك حاجة</h2>${late.filter(x => x.overdue).length ? `<span class="chip bad">${plural(late.filter(x => x.overdue).length, 'التزام متأخر', 'التزامين متأخرين', 'التزامات متأخرة', 'التزام متأخر')}</span>` : ''}</header><ul class="list need">
        ${wait ? `<li><div class="t"><b>${plural(wait, 'رسالة', 'رسالتين', 'رسائل', 'رسالة')} مستنية مراجعتك</b></div><button data-a="go" data-p="msg">راجع</button></li>` : ''}
        ${late.concat(lateIn).map(homeRow).join('')}
        ${rem.map(r => `<li><div class="t"><b>${esc(r.title)}</b><small>تذكير، ${when(r.date)}</small></div><button data-a="remDone" data-id="${r.id}">خلصت</button></li>`).join('')}</ul></section>` : ''}
      ${canInstall() && !ls.get('amwaly_noinst') ? `<section class="sec box"><header><div><h2>ثبّت أموالي على جهازك</h2><p class="mute small">يفتح من أيقونة زي أي تطبيق، ويشتغل من غير نت.</p></div></header><div class="act"><button class="pri" data-a="install">ثبّت التطبيق</button><button data-a="noinst">مش دلوقتي</button></div></section>` : ''}
      <div class="two"><section class="sec"><header><h2>حساباتي</h2><button class="txt" data-a="go" data-p="acc">كل الحسابات</button></header><div class="tiles">${live.map(x => { const cr = x.type === 'credit' && x.limit, v = cr ? x.limit + b[x.id] : b[x.id], [i, k] = TILE[x.type] || TILE.bank; return `<button class="tile" style="--c:var(${k})" data-a="accV" data-id="${x.id}"><span class="top"><span>${esc(x.name)}</span>${ic(i)}</span><span class="${v < 0 ? 'bad' : ''}">${M(v)}</span>${cr ? '<small>المتاح من الحد</small>' : ''}</button>`; }).join('')}</div>${minis(r, Number(t0.slice(8)))}</section>
      <section class="sec"><header><h2>الجاي عليك</h2><button class="txt" data-a="go" data-p="due">كل الالتزامات</button></header>${next.length ? `<ul class="list">${next.map(homeRow).join('')}</ul>` : empty('مفيش حاجة عليك في الـ45 يوم الجايين.')}</section></div>
      <section class="sec"><header><h2>آخر الحركات</h2><button class="txt" data-a="go" data-p="tx">كل الحركات</button></header>${db.txs.length ? `<ul class="list">${sorted().filter(t => C.live(t) && t.date > C.closedTo(db)).slice(0, 6).map(t => txRow(t, true)).join('')}</ul>` : empty('أول مصروف تسجله هيظهر هنا.', 'txF', 'سجّل مصروف')}</section>
      <section class="sec"><header><h2>تحليل المصاريف هذا الشهر</h2><span>${M(r.expense)}</span></header>${spent(r)}</section>`;
    },
    tx() {
      const o = db.accounts.map(a => `<option value="${a.id}">${esc(a.name)}${a.last4 ? ' •• ' + esc(a.last4) : ''}</option>`).join('') + db.cards.map(k => `<option value="card:${k.id}">${esc(k.name)} •• ${esc(k.last4 || '----')}</option>`).join('');
      return `<div class="head"><h1>الحركات</h1><div class="row"><button data-a="xls">ملف إكسل</button><button class="pri" data-a="txF">سجّل حركة</button></div></div>
      <div class="filters"><input type="search" id="fq" placeholder="دوّر في الحركات" aria-label="بحث"><input type="month" id="fm" aria-label="الشهر" value="${F.m}"><select id="fa" aria-label="الحساب أو الكارت"><option value="">كل الحسابات والكروت</option>${o}</select>
      <select id="ft" aria-label="النوع"><option value="">كل الأنواع</option><option value="expense">مصروف</option><option value="income">دخل</option><option value="transfer">تحويل</option><option value="settle">جمعيات وديون وضبط</option></select></div><div id="txs"></div>${C.closedTo(db) ? `<p class="mute small" style="margin-top:14px">دي حركات السنة الحالية. عشان تشوف سنة مقفولة، اختار شهر منها فوق.</p>` : ''}`;
    },
    due() {
      const t0 = T(), tabs = [['all', 'الجاي'], ['gam', 'جمعيات'], ['plan', 'أقساط'], ['debt', 'ديون'], ['bill', 'فواتير واشتراكات']];
      const btn = { all: ['newDue', 'أضف التزام'], gam: ['gamF', 'أضف جمعية'], plan: ['planF', 'أضف قسط'], debt: ['debtF', 'أضف دين'], bill: ['billF', 'أضف فاتورة'] }[tab];
      return `<div class="head"><h1>التزاماتي</h1><div class="row"><button data-a="ics">أضف للتقويم</button><button class="pri" data-a="${btn[0]}">${btn[1]}</button></div></div>
      <div class="tabs">${tabs.map(([k, n]) => `<button data-a="tab" data-t="${k}" aria-pressed="${tab === k}">${n}</button>`).join('')}</div>${DUE[tab](t0)}`;
    },
    acc() {
      const b = C.balances(db), on = db.accounts.filter(a => !a.archived), box = (l, k) => `<div class="accs">${l.map(a => accCard(a, b)).join('')}${k || ''}</div>`;
      const nc = on.filter(a => !['credit', 'prepaid'].includes(a.type)), cr = on.filter(a => ['credit', 'prepaid'].includes(a.type)), off = db.accounts.filter(a => a.archived);
      const total = on.filter(a => a.type !== 'credit').reduce((s, a) => s + b[a.id], 0);
      return `<div class="head"><div><h1>حساباتي</h1><p class="mute">معاك فعلاً ${M(total)}</p></div><div class="row"><button data-a="txF" data-t="transfer">حوّل بين حساباتي</button><button class="pri" data-a="accF">أضف حساب</button></div></div>
      ${box(nc)}<section class="sec"><header><h2>بطاقاتي البنكية</h2><button data-a="cardF">أضف بطاقة</button></header>
      ${cr.length || db.cards.length ? box(cr, db.cards.map(k => `<button class="acc debit" data-a="cardF" data-id="${k.id}"><b>${esc(k.name)}</b><small>خصم مباشر من ${esc(accName(k.accountId))}</small><span class="no m">•••• ${esc(k.last4 || '----')}</span></button>`).join('')) : empty('ضيف بطاقات الخصم والائتمان. بنطلب آخر 4 أرقام بس، ومش محتاجين الرقم الكامل ولا الـCVV.', 'cardF', 'أضف بطاقة')}</section>
      ${off.length ? `<section class="sec"><header><h2>حسابات مقفولة</h2></header>${box(off)}</section>` : ''}`;
    },
    inc() {
      const t0 = T(), y = t0.slice(0, 4), up = C.expected(db, C.addDays(t0, 45), t0), r = C.report(db, { from: y + '-01-01', to: y + '-12-31' }), set = C.done(db);
      return `<div class="head"><h1>الدخل والمرتب</h1><div class="row"><button data-a="txF" data-t="income">سجّل دخل وصل</button><button class="pri" data-a="incF">أضف دخل ثابت</button></div></div>
      ${db.incomes.filter(p => !p.closed).map(p => {
        const nx = C.schedule(db, 'income', p, C.addDays(t0, 400), set).find(o => !o.done);
        return `<article class="box"><header><div><h2>${esc(p.name)}</h2><p class="mute small">${esc(p.employer || '')}</p></div><div class="row"><button data-a="incF" data-id="${p.id}">تعديل</button></div></header>
        <dl class="facts"><div><dt>الصافي</dt><dd>${M(p.amount)}</dd></div>${p.base ? `<div><dt>الأساسي</dt><dd>${M(p.base)}</dd></div>` : ''}${p.plus ? `<div><dt>بدلات وإضافي</dt><dd>${M(p.plus)}</dd></div>` : ''}${p.minus ? `<div><dt>خصومات وتأمينات</dt><dd>${M(p.minus)}</dd></div>` : ''}<div><dt>بينزل على</dt><dd>${esc(accName(p.accountId))}</dd></div><div><dt>الميعاد الجاي</dt><dd>${nx ? when(nx.due) : 'خلص'}</dd></div></dl>
        ${nx ? `<button class="pri" data-a="pay" data-k="income" data-id="${p.id}" data-n="${nx.n}">استلمت ${p.kind === 'salary' ? 'المرتب' : 'الدخل'}</button>` : ''}</article>`;
      }).join('') || empty('ضيف مرتبك بالتفصيل وميعاد نزوله. هيفضل متوقع وما يدخلش رصيدك غير لما تأكد إنك استلمته.', 'incF', 'أضف المرتب')}
      <section class="sec"><header><h2>فلوس متوقعة</h2></header>${up.length ? `<ul class="list">${up.map(dueRow).join('')}</ul>` : empty('مفيش فلوس متوقعة في الـ45 يوم الجايين.')}</section>
      <section class="sec"><header><h2>دخلك في ${y}</h2><span>${M(r.income)}</span></header>${cats(r.byIncomeCat, r.income)}</section>`;
    },
    msg() {
      const L = db.messages.slice().reverse(), w = L.filter(m => ['pending', 'fix'].includes(m.status)), o = L.filter(m => !['pending', 'fix'].includes(m.status)).slice(0, 60);
      const S = { approved: ['متسجلة', 'ok'], rejected: ['مرفوضة', 'mute'], dup: ['مكررة', 'warn'] };
      return `<div class="head"><h1>رسائل البنك</h1></div>
      ${Native ? '<div class="note" style="margin-bottom:12px"><p>التطبيق مش بيقرا رسايلك ولا إشعاراتك. لو عايز تضيف رسالة بنفسك: من تطبيق الرسايل، دوس ضغطة طويلة على رسالة البنك، واختار مشاركة، وبعدها أموالي. وينفع نفس الشيء مع الاسكرين شوت.</p></div>' : ''}
      <form class="box" id="paste"><label for="raw"><h2>الصق رسالة</h2></label><p class="mute small">رسالة CIB أو Vodafone Cash. مفيش حاجة بتتسجل قبل ما توافق عليها.</p><textarea id="raw" name="raw" required></textarea><div class="act"><button class="pri">اقرأ الرسالة</button>${canShot ? '<button type="button" data-a="shot">ارفع اسكرين شوت</button><input type="file" id="shot" accept="image/*" multiple hidden>' : ''}</div>${canShot ? '<p class="mute small" style="margin-top:8px">الصورة بتتقري على جهازك، وما بتتبعتش ولا بتتحفظ.' + (Native ? '' : ' أول مرة بتحمّل حوالي 9 ميجا.') + '</p>' : ''}</form>
      <section class="sec"><header><h2>مستنية مراجعتك</h2></header>${w.map(msgBox).join('') || empty('مفيش رسائل مستنية.')}</section>
      ${o.length ? `<section class="sec"><header><h2>رسائل سابقة</h2></header><ul class="list">${o.map(m => `<li><div class="t"><b>${m.amount ? M(m.amount) : 'من غير مبلغ'}</b><small>${esc(srcName(m))}، ${D(m.date)}، <span class="${S[m.status][1]}">${S[m.status][0]}</span></small></div>${m.status === 'approved' ? `<button data-a="tx" data-id="${m.txId}">الحركة</button>` : `<button data-a="unrej" data-id="${m.id}">${m.status === 'dup' ? 'مش مكررة' : 'رجّعها'}</button>`}</li>`).join('')}</ul></section>` : ''}`;
    },
    rep() {
      const r = C.report(db, { from: R.from, to: R.to }), t = r.settleIn - r.settleOut;
      const mo = Array.from({ length: 6 }, (_, i) => C.addMonths(T().slice(0, 7) + '-01', i - 5)).map(d => ({ d, ...C.report(db, { from: d, to: d.slice(0, 7) + '-31' }) })), mx = Math.max(1, ...mo.flatMap(x => [x.income, x.expense]));
      const ex = db.categories.filter(x => x.kind === 'expense' && db.budgets[x.id]), mr = mo[5];
      return `<div class="head"><h1>التقارير</h1><div class="row"><button data-a="budF">حدد ميزانية</button><button class="pri" data-a="xls">نزّل ملف إكسل</button></div></div>
      <div class="filters"><div><label for="rf" class="small">من</label><input type="date" id="rf" value="${R.from}"></div><div><label for="rt" class="small">إلى</label><input type="date" id="rt" value="${R.to}"></div></div>
      <div class="nums"><div style="--c:var(--ok)">الدخل<span class="m">${num(r.income)}</span></div><div style="--c:var(--plan)">المصروفات<span class="m">${num(r.expense)}</span></div><div style="--c:var(--act)">الفرق<span class="m ${r.net < 0 ? 'bad' : ''}">${r.net < 0 ? '−' : ''}${num(Math.abs(r.net))}</span></div><div style="--c:var(--gam)">جمعيات وديون<span class="m">${t < 0 ? '−' : ''}${num(Math.abs(t))}</span></div></div>
      <p class="mute small">الجمعيات وأصل الديون والتحويل بين حساباتك مش محسوبين دخل ولا مصروف.</p>
      <div class="two"><section class="sec"><header><h2>المصروفات حسب النوع</h2></header>${cats(r.byCat, r.expense)}</section>
      <section class="sec"><header><h2>المصروفات حسب الحساب</h2></header>${cats(r.byAccount, r.expense, false, accName)}</section></div>
      ${db.cards.length ? `<section class="sec"><header><h2>المصروفات حسب الكارت</h2></header>${cats(r.byCard, r.expense, false, k => cardName({ cardId: k }) || 'كارت محذوف')}</section>` : ''}
      <section class="sec"><header><h2>ميزانية ${new Date().toLocaleDateString('ar-EG', { month: 'long' })}</h2></header>${ex.length ? `<div class="box">${ex.map(x => { const s = mr.byCat[x.id] || 0, g = db.budgets[x.id], p = Math.round(s / g * 100); return `<div class="cat"><div><b>${esc(x.name)}</b><span>${M(s)} من ${M(g)}</span></div><div class="meter" style="--c:var(${p > 100 ? '--bad' : '--act'})"><i style="width:${Math.min(100, p)}%"></i></div><small class="${p > 100 ? 'bad' : 'mute'}">${p > 100 ? 'عدّيت الميزانية بـ ' + num(s - g) : 'باقي ' + num(g - s)} ج.م (${p}%)</small></div>`; }).join('')}</div>` : empty('حدد حد شهري لأي نوع مصروف وتابع فاضل كام.', 'budF', 'حدد ميزانية')}</section>
      <section class="sec"><header><h2>آخر 6 شهور</h2></header><div class="box">${mo.map(x => `<div class="cat"><div><b>${new Date(x.d + 'T12:00').toLocaleDateString('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' })}</b></div>${[['دخل', x.income, '--ok'], ['مصروف', x.expense, '--plan']].map(q => `<div class="row small" style="flex-wrap:nowrap"><span style="width:52px">${q[0]}</span><div class="meter grow" style="margin:0;--c:var(${q[2]})"><i style="width:${q[1] / mx * 100}%"></i></div><span class="m" style="width:84px;text-align:left">${num(q[1])}</span></div>`).join('')}</div>`).join('')}</div></section>`;
    },
    set() {
      const s = db.settings, opt = (v, n) => `<option value="${v}" ${s.window === v ? 'selected' : ''}>${n}</option>`;
      return `<div class="head"><h1>الإعدادات</h1></div>
      <section class="box"><h2>حساب المتاح للصرف</h2><p class="mute small">بنخصم الالتزامات اللي ميعادها قبل:</p><div class="filters" style="margin-top:8px"><select id="sw" aria-label="فترة الالتزامات">${opt('salary', 'المرتب الجاي')}${opt('month', 'آخر الشهر')}${opt('days', 'عدد أيام')}</select>${s.window === 'days' ? `<input id="sd" type="number" min="1" max="365" value="${s.windowDays}" aria-label="عدد الأيام">` : ''}</div><p class="mute small">الالتزامات المتأخرة واللي على بطاقات الائتمان بتتخصم دايماً.</p></section>
      ${alertBox()}
      ${yearBox()}
      ${!window.Sheet ? '' : syncBox()}
      ${Cloud && Cloud === Sheet ? usersBox() + `<details class="box" ${db.invites.length ? 'open' : ''}><summary>دعوة بحساب جوجل (الطريقة القديمة)</summary>${inviteBox()}</details>` : ''}
      ${web && !Native && !standalone() ? `<section class="box"><h2>تثبيت التطبيق</h2><p class="mute small">يفتح من أيقونة على جهازك، ويشتغل من غير نت. على أندرويد تقدر كمان تشارك الاسكرين شوت معاه على طول.</p><div class="act"><button class="pri" data-a="install">ثبّت التطبيق</button></div></section>` : ''}
      <section class="box"><h2>نسخة احتياطية</h2><p class="mute small">${Cloud === US ? 'بياناتك محفوظة أونلاين متشفرة، ومنها نسخة على الجهاز ده. خد نسخة احتياطية برضه كل فترة.' : Cloud ? 'بياناتك في Google Sheet بتاعك، ومنها نسخة على الجهاز ده. خد نسخة احتياطية برضه كل فترة.' : 'بياناتك على الجهاز ده بس. لو مسحت بيانات المتصفح أو ضاع الجهاز، النسخة دي هي اللي هترجعها.'} الملف مش متشفر، فاحفظه في مكان آمن.</p><p class="small">${s.lastBackup ? 'آخر نسخة: ' + D(s.lastBackup) : 'لسه ما أخدتش نسخة.'}</p><div class="act"><button class="pri" data-a="backup">احفظ نسخة</button><button data-a="restore">استرجع نسخة</button><input type="file" id="file" accept=".json,application/json" hidden></div></section>
      ${lockBox()}
      <section class="box"><header><h2>تذكيرات</h2><button data-a="remF">أضف تذكير</button></header>${db.reminders.filter(r => !r.done).map(r => `<div class="cat"><div><span>${esc(r.title)}</span><span class="mute">${when(r.date)}</span></div></div>`).join('') || '<p class="mute small">مفيش تذكيرات.</p>'}</section>
      <section class="box"><header><h2>أنواع المصروف والدخل</h2><button data-a="catF">أضف نوع</button></header><div class="row" style="margin-top:12px">${db.categories.filter(x => !x.archived).map(x => `<button data-a="catF" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div></section>
      <section class="box"><h2>المظهر</h2><div class="filters" style="margin-top:8px"><select id="th" aria-label="المظهر">${[['auto', 'غامق'], ['light', 'فاتح'], ['device', 'زي الجهاز']].map(([v, n]) => `<option value="${v}" ${(s.theme === 'dark' ? 'auto' : s.theme) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div></section>
      <section class="box"><h2>سجل التعديلات</h2>${db.audit.slice(-12).reverse().map(x => `<div class="cat small"><div><span>${{ create: 'تسجيل', reverse: 'إلغاء', approve: 'اعتماد رسالة', reject: 'رفض رسالة', save: 'حفظ', remove: 'حذف', close: 'قفل', import: 'نقل بيانات', restore: 'استرجاع نسخة' }[x.action] || esc(x.action)} ${x.after && x.after.name ? esc(x.after.name) : ''} ${(x.after || x.before || {}).amount ? num((x.after || x.before).amount) + ' ج.م' : ''} ${x.reason ? '(' + esc(x.reason) + ')' : ''}</span><span class="mute">${D(C.iso(new Date(x.at)))}</span></div></div>`).join('') || '<p class="mute small">فاضي.</p>'}</section>
      <section class="box"><h2>مسح كل البيانات</h2><p class="mute small">${Cloud ? 'بيمسح كل حاجة من الشيت ومن كل أجهزتك.' : 'بيمسح كل حاجة من الجهاز نهائياً.'}</p><button class="del" data-a="wipe">امسح كل البيانات</button></section>`;
    }
  };
  const clock = t => { const [h, m] = t.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' }); };
  function alertBox() {
    const n = C.notify(db), s = Native && Native.alertState ? Native.alertState() : '';
    const p = 'Notification' in window ? Notification.permission : '';
    return `<section class="box"><header><h2>الإشعارات</h2><button data-a="alertF">غيّر المواعيد</button></header>
      <dl class="facts"><div><dt>سجّل مصاريف اليوم</dt><dd>${n.daily ? 'كل يوم ' + clock(n.daily) : 'مقفول'}</dd></div><div><dt>قبل الأقساط والجمعيات والفواتير</dt><dd>${days(n.before)}</dd></div><div><dt>المواعيد بتوصل</dt><dd>${clock(n.at)}</dd></div></dl>
      <p class="mute small">يوم الميعاد هيوصلك إشعار تأكد منه إن المرتب نزل أو إنك دفعت. لو ما أكدتش، هنفكّرك تاني.</p>
      ${s === 'on' ? '<div class="act"><button data-a="alertTest">ابعت إشعار تجربة</button></div><p class="mute small" style="margin-top:8px">لو الإشعارات بتتأخر أو ما بتوصلش، اسمح للتطبيق يشتغل في الخلفية من إعدادات البطارية.</p>' : s ? '<p class="warn small" style="margin-top:8px">الإشعارات مقفولة على الموبايل ده.</p><div class="act"><button class="pri" data-a="alertOn">شغّل الإشعارات</button></div>'
        : `<p class="warn small" style="margin-top:8px">من المتصفح، التنبيه بيظهر لما تفتح التطبيق بس. عشان يوصلك وهو مقفول: استخدم تطبيق الأندرويد، أو ضيف المواعيد لتقويم الموبايل.</p><div class="act"><button data-a="ics">ضيفها للتقويم</button>${p === 'default' ? '<button data-a="notif">فعّل تنبيهات المتصفح</button>' : ''}</div>`}</section>`;
  }
  function yearBox() {
    const y = Number(T().slice(0, 4)), due = C.yearDue(db), l = db.settings.years || [];
    return `<section class="box"><h2>السنة المالية</h2>${due ? `<p class="small" style="margin-top:4px">سنة ${due} خلصت ولسه ما اتقفلتش.</p><div class="act"><button class="pri" data-a="yearF">اقفل ${due} وابدأ ${due + 1}</button></div>` : `<p class="mute small" style="margin-top:4px">إنت في سنة ${y}. من يوم 1 يناير ${y + 1} هنطلب منك أرصدتك ونقفلها.</p>`}
      <div class="act"><button data-a="xls">نزّل ملف إكسل لشهر أو سنة</button></div>
      ${l.length ? `<ul class="list" style="margin-top:14px">${l.slice().reverse().map((x, i) => `<li><div class="t"><b>${x.y}</b><small>اتقفلت ${D(x.at)}</small></div><button data-a="xlsGo" data-k="${x.y}">إكسل</button>${i ? '' : `<button data-a="yearX" data-y="${x.y}">افتحها</button>`}</li>`).join('')}</ul>` : ''}</section>`;
  }
  function syncBox() {
    const st = Cloud && `<p class="mute small">${Cloud.last ? 'آخر مزامنة ' + new Date(Cloud.last).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' }) : 'لسه ما زامناش'}${Cloud.pending() ? '، وفيه تعديلات مستنية' : ''}</p>`;
    if (!Cloud) return `<section class="box"><h2>المزامنة بين أجهزتك</h2><p class="mute small">بياناتك دلوقتي على الجهاز ده بس.</p>${GD && GD.enabled ? `<p class="mute small" style="margin-top:8px">ادخل بجوجل، وهنعمل لك شيت اسمه «أموالي» على Drive بتاعك.</p>` : ''}<div class="act">${GD && GD.enabled ? '<button class="pri" data-a="gjoin">ادخل بجوجل</button>' : ''}<button data-a="linkF">اربط شيت بمفتاح</button></div></section>`;
    if (Cloud === US) { const u = US.cfg(); return `<section class="box"><h2>حسابي</h2><p class="small">${esc(u.name)}، <bdi>${esc(nice(u.phone))}</bdi></p>${st}<p class="mute small">بياناتك بتتشفر على جهازك قبل ما تتحفظ، ومحدش يقدر يقراها غيرك.</p><div class="act"><button class="pri" data-a="syncNow">زامن دلوقتي</button><button data-a="passF">غيّر الباسورد</button><button data-a="codeF">كود استرجاع جديد</button><button class="del" data-a="unlink">سجّل خروج</button></div></section>`; }
    if (Cloud === GD) return `<section class="box"><h2>حساب جوجل</h2><p class="small"><bdi>${esc(GD.cfg().email)}</bdi></p>${st}<p class="mute small">بياناتك في شيت «أموالي» على Drive بتاعك. على أي جهاز تاني افتح نفس الموقع وادخل بنفس الأكونت.</p><div class="act"><button class="pri" data-a="syncNow">زامن دلوقتي</button><a class="btn" href="https://docs.google.com/spreadsheets/d/${esc(GD.cfg().file)}/edit" target="_blank" rel="noopener noreferrer">افتح الشيت</a><button class="del" data-a="unlink">سجّل خروج</button></div></section>`;
    return `<section class="box"><h2>Google Sheet</h2>${st}<div class="act"><button class="pri" data-a="devLink">اربط جهاز تاني</button><button data-a="syncNow">زامن دلوقتي</button><button class="del" data-a="unlink">افصل الشيت</button></div></section>`;
  }
  const nice = p => /^20(1\d{9})$/.test(p) ? '0' + p.slice(2) : '+' + p;
  /* المستخدمين: الأدمن بيضيف الرقم، وصاحبه يعمل الباسورد بنفسه */
  let people = null, peopleErr = '';
  async function loadUsers() {
    try { people = (await Sheet.admin('users')).users; peopleErr = ''; } catch (e) { peopleErr = e.code === 'bad' ? 'old' : 'net'; }
    if (page === 'set' && !sheet.open && !locked && db) render();
  }
  const usersBox = () => `<section class="box"><header><div><h2>المستخدمين</h2><p class="mute small">ضيف رقم الموبايل، وصاحبه يدخل بيه ويعمل باسورد لنفسه. بياناته متشفرة ومش هتقدر تشوفها.</p></div>${peopleErr === 'old' ? '' : '<button class="pri" data-a="userF">أضف مستخدم</button>'}</header>
    ${peopleErr === 'old' ? '<p class="warn small" style="margin-top:10px">محتاج تحدّث سكريبت الشيت الأول، والخطوات في README.</p>' : peopleErr ? '<p class="warn small" style="margin-top:10px">مقدرناش نجيب القايمة. اتأكد من الإنترنت.</p>' : ''}
    ${people && people.length ? `<ul class="list" style="margin-top:14px">${people.map(u => `<li><div class="t"><b>${esc(u.name)}</b><small><bdi>${esc(nice(u.phone))}</bdi></small><span class="chip ${u.off ? 'bad' : u.joined ? 'good' : u.late ? 'warn' : ''}">${u.off ? 'موقوف' : u.joined ? 'شغال' + (u.seen ? '، آخر دخول ' + D(u.seen) : '') : u.late ? 'المدة خلصت، ضيفه تاني' : 'لسه ما عملش باسورد'}</span></div><button data-a="userV" data-p="${esc(u.phone)}">إدارة</button></li>`).join('')}</ul>` : people ? '<p class="mute small" style="margin-top:10px">لسه ما ضفتش حد.</p>' : ''}</section>`;
  const userText = u => `أهلاً ${u.name}، ده تطبيق أموالي لمتابعة المصاريف والأقساط والجمعيات.\nافتح اللينك، وادخل برقمك ${nice(u.phone)}، واعمل باسورد ليك. لازم تعمله خلال أسبوع:\n${site()}#phone=${u.phone}`;
  /* البصمة: بتفتح القفل على الجهاز ده بس */
  let bioOk = false;
  const bioOn = () => !!ls.get(BIO), rnd = n => crypto.getRandomValues(new Uint8Array(n)), toB = b => btoa(String.fromCharCode(...new Uint8Array(b))), unB = t => Uint8Array.from(atob(t), x => x.charCodeAt(0));
  async function bioCan() { try { return Native ? !!Native.bioState && Native.bioState() === 'on' : web && !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } }
  const bioNative = () => new Promise(res => { window.onBio = v => { window.onBio = null; res(!!v); }; Native.bioAsk(); });
  async function bioSet() {
    if (Native) { if (!await bioNative()) return false; ls.set(BIO, 'native'); return true; }
    try {
      const c = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'أموالي' }, user: { id: rnd(16), name: 'amwaly', displayName: 'أموالي' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
      ls.set(BIO, toB(c.rawId)); return true;
    } catch { return false; }
  }
  async function bioAsk() {
    if (ls.get(BIO) === 'native') return !!Native && !!Native.bioAsk && bioNative();
    try {
      const ch = rnd(32), c = await navigator.credentials.get({ publicKey: { challenge: ch, allowCredentials: [{ type: 'public-key', id: unB(ls.get(BIO)), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
      const got = JSON.parse(new TextDecoder().decode(c.response.clientDataJSON)).challenge, want = toB(ch).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return got === want && (new Uint8Array(c.response.authenticatorData)[32] & 4) !== 0; // الموبايل أكد البصمة فعلاً
    } catch { return false; }
  }
  const lockBox = () => `<section class="box"><h2>${Cloud === US && US ? 'الدخول بالبصمة' : 'قفل التطبيق'}</h2><p class="mute small">${Cloud === US && US ? 'كل ما تفتح التطبيق بيطلب الباسورد. لو فعّلت البصمة، هتفتح بيها على الجهاز ده.' : 'رقم سري أو بصمة عشان محدش يفتح التطبيق على جهازك.'} القفل بيخفي الشاشة، وما بيشفرش النسخة اللي على الجهاز.</p><div class="act">${bioOn() ? '<button class="del" data-a="bioOff">الغِ البصمة</button>' : bioOk ? '<button class="pri" data-a="bioF">فعّل البصمة</button>' : ''}${Cloud === US && US ? '' : `<button data-a="lockF">${lk() ? 'غيّر الرقم السري' : 'اعمل رقم سري'}</button>${lk() ? '<button class="del" data-a="lockOff">الغِ القفل</button>' : ''}`}</div>${bioOn() || bioOk ? '' : '<p class="mute small" style="margin-top:8px">البصمة مش متاحة هنا. اتأكد إنك مسجّل بصمة في إعدادات الموبايل.</p>'}</section>`;
  const inviteBox = () => `<section style="margin-top:8px"><h2>ادعُ بحساب جوجل</h2><p class="mute small">كل واحد بياناته على Drive بتاعه هو. مش هتشوف بياناته، ومش هيشوف بياناتك.</p>${CF.googleClientId ? `<div class="act"><button class="pri" data-a="invF">اعمل دعوة</button></div>` : '<p class="warn small" style="margin-top:8px">ناقص إعداد الدخول بجوجل مرة واحدة. الخطوات في README.</p>'}${db.invites.length ? `<ul class="list" style="margin-top:14px">${db.invites.slice().reverse().map(i => `<li><div class="t"><b>${esc(i.name)}</b><small><bdi>${esc(i.email)}</bdi></small><small>${i.off ? '<span class="bad">موقوف</span>' : joined && joined[i.id] ? '<span class="ok">دخل</span>' : 'لسه ما دخلش'}، ${D(i.date)}</small></div><button data-a="invV" data-id="${i.id}">اللينك</button><button class="${i.off ? '' : 'del'}" data-a="invO" data-id="${i.id}">${i.off ? 'شغّله' : 'وقّفه'}</button></li>`).join('')}</ul>` : ''}</section>`;
  const site = () => Native && CF.site ? CF.site : location.origin + location.pathname.replace(/index\.html$/, '');
  const inviteUrl = i => site() + '#invite=' + C.inviteCode(i.name, db.settings.myName, Sheet.cfg().url, i.code);
  /** لينك دعوة اتحط مكان لينك الربط: الدعوة محتاجة دخول بجوجل، وده بيشتغل من المتصفح بس */
  function asInvite(v) {
    const t = String(v || '').replace(/%23/g, '#').replace(/\s+/g, ' '), k = [(/invite=([\w-]+)/.exec(t) || [])[1], ...(t.match(/[\w-]{80,}/g) || [])].find(x => x && C.inviteRead(x)); if (!k) return false;
    open('ده لينك دعوة', `<p>الدعوة بتشتغل من المتصفح، مش من هنا. افتحها في Chrome وادخل بجوجل بالإيميل اللي اتبعتت له، وبعدها تقدر تثبّت أموالي من Chrome.</p><p class="mute small" style="margin-top:10px">لو إنت صاحب التطبيق وعايز بياناتك هنا، هات لينك «اربط جهاز تاني» من إعدادات الجهاز المربوط.</p><div class="act"><a class="btn pri" href="${esc(site() + '#invite=' + k)}" target="_blank" rel="noopener noreferrer">افتح الدعوة في المتصفح</a><button data-a="close">إلغاء</button></div>`);
    return true;
  }
  const inviteText = i => `أهلاً ${i.name}، ده تطبيق أموالي لمتابعة المصاريف والأقساط والجمعيات.\nافتح اللينك وادخل بجوجل بالإيميل ${i.email}، وبياناتك هتتحفظ على Drive بتاعك إنت بس. اللينك ليك لوحدك:\n${inviteUrl(i)}`;
  const F = { q: '', m: '', a: '', t: '' }, R = { from: T().slice(0, 7) + '-01', to: T() };
  const sorted = () => db.txs.slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  function filteredTx() {
    const q = C.norm(F.q);
    return sorted().filter(t => !t.reversalOf && (F.m ? t.date.startsWith(F.m) : t.date > C.closedTo(db)) && (!F.a || (F.a.startsWith('card:') ? t.cardId === F.a.slice(5) : t.accountId === F.a || t.toAccountId === F.a)) && (!F.t || (F.t === 'settle' ? ['in', 'out'].includes(t.type) : t.type === F.t)) &&
      (!q || C.norm([t.desc, cat(t.cat), accName(t.accountId), t.ref, t.amount / 100].join(' ')).includes(q)));
  }
  let lim = 200;
  function drawTx() {
    $('#fq').value = F.q; $('#fa').value = F.a; $('#ft').value = F.t;
    const l = filteredTx(); let h = '', d = '';
    l.slice(0, lim).forEach(t => { if (t.date !== d) { h += (d ? '</ul>' : '') + `<h2 class="day">${t.date === T() ? 'النهارده' : D(t.date)}</h2><ul class="list">`; d = t.date; } h += txRow(t); });
    $('#txs').innerHTML = l.length ? h + '</ul>' + (l.length > lim ? '<div class="act"><button data-a="moreTx">اعرض أكتر</button></div>' : '') : db.txs.length ? empty('مفيش حركات بالاختيارات دي.') : empty('لسه ما سجلتش حركات.', 'txF', 'سجّل أول حركة');
  }
  function cats(o, total, top, nm) {
    const l = Object.entries(o).sort((a, b) => b[1] - a[1]);
    if (!l.length) return empty('مفيش حاجة متسجلة في الفترة دي.');
    return `<div class="box">${l.slice(0, top ? 5 : 30).map(([k, v]) => `<div class="cat"><div><span>${esc((nm || cat)(k) || k)}</span><span>${M(v)} <span class="mute small"><bdi dir="ltr">${Math.round(v / total * 100)}%</bdi></span></span></div><div class="meter"><i style="width:${Math.max(0, v / total * 100)}%"></i></div></div>`).join('')}</div>`;
  }
  const ATY = { cash: 'كاش', bank: 'حساب بنكي', wallet: 'محفظة', prepaid: 'بطاقة مدفوعة مقدماً', credit: 'بطاقة ائتمان', saving: 'ادخار' };
  function accCard(a, b) {
    const v = b[a.id];
    if (a.type === 'credit') return `<button class="acc credit" data-a="accV" data-id="${a.id}"><b>${esc(a.name)}</b>${a.limit ? `<small style="margin-top:6px">المتاح من الحد</small><span class="m" style="font-size:24px">${num(a.limit + v)}</span><div class="meter use" role="img" aria-label="مستخدم ${Math.round(Math.max(0, -v) / a.limit * 100)}% من الحد"><i style="width:${Math.min(100, Math.max(0, -v / a.limit * 100))}%"></i></div><small>الحد ${num(a.limit)}، عليك ${num(Math.max(0, -v))}</small>` : `<small>عليك ${num(Math.max(0, -v))} ج.م. اكتب الحد الائتماني عشان نحسب المتاح.</small>`}${a.dueDay ? `<small>السداد ${v < 0 ? when(C.nextDay(a.dueDay, T())) : 'يوم ' + a.dueDay + ' من الشهر'}</small>` : ''}<span class="no m">•••• ${esc(a.last4 || '----')}</span></button>`;
    return `<button class="acc" data-a="accV" data-id="${a.id}"><b>${esc(a.name)}</b><small class="mute">${ATY[a.type]}${a.last4 ? ' •••• ' + esc(a.last4) : ''}</small><span class="m ${v < 0 ? 'bad' : ''}">${v < 0 ? '−' : ''}${num(Math.abs(v))}</span></button>`;
  }
  const srcName = m => m.source === 'cib' ? 'CIB' : m.source === 'vf' ? 'Vodafone Cash' : 'مصدر غير معروف';
  /** "كارت CIB •• 6939" أو "•• 6939" لو لسه مش معروف */
  const tailName = m => { if (!m.last4) return ''; const x = db.cards.find(k => k.last4 === m.last4) || db.accounts.find(a => a.last4 === m.last4); return (x ? x.name : m.plastic ? 'كارت' : 'حساب') + ' •• ' + m.last4; };
  const cardName = t => { const k = t.cardId && db.cards.find(x => x.id === t.cardId); return k ? k.name + (k.last4 ? ' •• ' + k.last4 : '') : ''; };
  const FLAG = { amount: 'مش لاقيين المبلغ', amounts: 'فيها أكتر من مبلغ، اتأكد من الصح', direction: 'مش واضح دخلت ولا خرجت', failed: 'شكلها عملية فاشلة أو ملغية', account: 'اختار الحساب', date: 'مفيش تاريخ في الرسالة، حطينا يوم ما وصلت', tail: 'كارت أو حساب جديد علينا، اختار بتاع مين', notail: 'آخر 4 أرقام مش واضحة، اختار الكارت بنفسك' };
  const MK = { purchase: 'شراء', incoming: 'فلوس دخلت', withdraw: 'سحب نقدي', sent: 'تحويل خرج', unknown: 'محتاجة تحديد' };
  const msgBox = m => `<article class="box"><header><div><h3>${m.amount ? M(m.amount) : 'مبلغ غير واضح'}</h3><p class="mute small">${MK[m.kind]}، ${esc(tailName(m) || srcName(m))}، ${D(m.date)}${m.merchant ? '، ' + esc(m.merchant) : ''}</p></div></header>${m.flags.length ? `<p class="warn small">${m.flags.map(f => FLAG[f]).join('، ')}.</p>` : ''}${m.text ? `<p class="msg">${esc(m.text)}</p>` : ''}<div class="row"><button class="pri" data-a="msgF" data-id="${m.id}">راجع وسجّل</button><button class="del" data-a="rej" data-id="${m.id}">ارفض</button></div></article>`;

  const DUE = {
    all(t0) {
      const l = C.commitments(db, C.addDays(t0, 90), t0).concat(C.cardDues(db, t0)), late = l.filter(x => x.overdue), nx = l.filter(x => !x.overdue).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1);
      const free = db.debts.filter(d => !d.closed && d.type === 'owed' && !d.due && C.debtLeft(db, d)).map(d => ({ kind: 'debt', id: d.id, n: 0, due: '', amount: C.debtLeft(db, d), title: d.person }));
      const sum = x => x.reduce((s, y) => s + y.amount, 0), sec = (n, x) => x.length ? `<section class="sec"><header><h2>${n}</h2><span>${M(sum(x))}</span></header><ul class="list">${x.map(dueRow).join('')}</ul></section>` : '';
      return sec('متأخر', late) + sec('الـ90 يوم الجايين', nx) + sec('ديون من غير ميعاد (مش مخصومة من المتاح)', free) || empty('مفيش التزامات. ضيف جمعياتك وأقساطك وديونك عشان نحسب المتاح صح.', 'newDue', 'أضف التزام');
    },
    gam(t0) {
      const set = C.done(db);
      return db.gams.filter(g => !g.closed).map(g => {
        const s = C.schedule(db, 'gam', g, '9999-12-31', set), paid = s.filter(x => x.done).length, nx = s.find(x => !x.done), rec = C.gamReceive(g), got = g.receivedBefore || set.has('gamin:' + g.id + ':0');
        return `<article class="box"><header><div><h2>${esc(g.name)}</h2><p class="mute small">${g.organizer ? 'مع ' + esc(g.organizer) + '، ' : ''}${g.freq === 'week' ? 'كل أسبوع' : 'كل شهر'}</p></div><button data-a="gamF" data-id="${g.id}">تعديل</button></header>
        <div class="pips" ${c('gam')} aria-label="مدفوع ${paid} من ${g.count}">${s.slice(0, 60).map(x => `<i class="${x.done ? 'd' : x.due < t0 ? 'o' : ''} ${x.n === g.turn - 1 ? 'r' : ''}" title="${D(x.due)}">${x.n + 1}</i>`).join('')}</div><small class="mute">الدور اللي عليه إطار هو دورك في القبض.</small>
        <dl class="facts"><div><dt>القسط</dt><dd>${M(g.share)}</dd></div><div><dt>هتقبض</dt><dd>${M(C.gamTotal(g))}</dd></div><div><dt>${got ? 'قبضتها' : 'ميعاد القبض'}</dt><dd>${got ? 'أيوه' : D(rec)}</dd></div><div><dt>دفعت</dt><dd>${paid} من ${g.count}</dd></div><div><dt>باقي عليك</dt><dd>${M((g.count - paid) * g.share)}</dd></div><div><dt>القسط الجاي</dt><dd>${nx ? when(nx.due) : 'خلصت'}</dd></div></dl>${g.note ? `<p class="msg">${esc(g.note)}</p>` : ''}
        <div class="row">${nx ? `<button class="pri" data-a="pay" data-k="gam" data-id="${g.id}" data-n="${nx.n}">دفعت قسط ${nx.n + 1}</button>` : ''}${got ? '' : `<button data-a="pay" data-k="gamin" data-id="${g.id}" data-n="0">قبضت الجمعية</button>`}</div></article>`;
      }).join('') || empty('ضيف الجمعية: القسط، وعدد الأدوار، ودورك كام. وهنحسب ميعاد القبض والباقي.', 'gamF', 'أضف جمعية');
    },
    plan(t0) {
      const set = C.done(db);
      return db.plans.filter(p => !p.closed).map(p => {
        const s = C.schedule(db, 'plan', p, '9999-12-31', set), paid = s.filter(x => x.done).length, nx = s.find(x => !x.done), all = (p.down || 0) + p.installment * p.count, extra = p.price ? all - p.price : 0;
        return `<article class="box"><header><div><h2>${esc(p.item)}</h2><p class="mute small">${esc(p.store || '')}</p></div><button data-a="planF" data-id="${p.id}">تعديل</button></header>
        <div class="pips" ${c('plan')} aria-label="مدفوع ${paid} من ${p.count}">${s.slice(0, 60).map(x => `<i class="${x.done ? 'd' : x.due < t0 ? 'o' : ''}" title="${D(x.due)}">${x.n + 1}</i>`).join('')}</div>
        <dl class="facts"><div><dt>القسط</dt><dd>${M(p.installment)}</dd></div>${p.price ? `<div><dt>سعر الكاش</dt><dd>${M(p.price)}</dd></div>` : ''}<div><dt>المقدم</dt><dd>${M(p.down || 0)}</dd></div><div><dt>الإجمالي بالقسط</dt><dd>${M(all)}</dd></div>${extra > 0 ? `<div><dt>زيادة التقسيط</dt><dd>${M(extra)} <span class="small">(${(extra / p.price * 100).toFixed(1)}%)</span></dd></div>` : ''}<div><dt>دفعت</dt><dd>${paid} من ${p.count}</dd></div><div><dt>باقي عليك</dt><dd>${M((p.count - paid) * p.installment)}</dd></div><div><dt>القسط الجاي</dt><dd>${nx ? when(nx.due) : 'خلص'}</dd></div><div><dt>آخر قسط</dt><dd>${D(C.dueOf(p, p.count - 1))}</dd></div></dl>${p.note ? `<p class="msg">${esc(p.note)}</p>` : ''}
        ${nx ? `<button class="pri" data-a="pay" data-k="plan" data-id="${p.id}" data-n="${nx.n}">دفعت قسط ${nx.n + 1}</button>` : ''}</article>`;
      }).join('') || empty('شاري حاجة بالقسط؟ اكتب السعر والمقدم والقسط، وهنوضح لك الزيادة والباقي.', 'planF', 'أضف قسط');
    },
    debt() {
      const L = db.debts.filter(d => !d.closed), sum = t => L.filter(d => d.type === t).reduce((s, d) => s + C.debtLeft(db, d), 0);
      const row = d => { const p = C.debtPaid(db, d), l = C.debtLeft(db, d); return `<article class="box"><header><div><h2>${esc(d.person)}</h2><p class="mute small">${d.due ? 'الميعاد ' + when(d.due) : 'من غير ميعاد'}${d.note ? '، ' + esc(d.note) : ''}</p></div><button data-a="debtF" data-id="${d.id}">تعديل</button></header><div class="meter" ${c('debt')}><i style="width:${Math.min(100, p / d.total * 100)}%"></i></div><dl class="facts"><div><dt>المبلغ</dt><dd>${M(d.total)}</dd></div><div><dt>${d.type === 'owed' ? 'سددت' : 'رجع لك'}</dt><dd>${M(p)}</dd></div><div><dt>الباقي</dt><dd>${l ? M(l) : 'خلص'}</dd></div></dl>${l ? `<button class="pri" data-a="pay" data-k="${d.type === 'owed' ? 'debt' : 'lent'}" data-id="${d.id}" data-n="0">${d.type === 'owed' ? 'سددت جزء أو الكل' : 'استلمت جزء أو الكل'}</button>` : ''}</article>`; };
      return L.length ? ['owed', 'lent'].map(t => { const l = L.filter(d => d.type === t); return l.length ? `<section class="sec" style="margin-top:12px"><header><h2>${t === 'owed' ? 'عليك' : 'ليك'}</h2><span>${M(sum(t))}</span></header>${l.map(row).join('')}</section>` : ''; }).join('') : empty('سجّل الفلوس اللي عليك أو اللي ليك عند حد.', 'debtF', 'أضف دين');
    },
    bill() {
      const set = C.done(db), t0 = T();
      const l = db.bills.filter(b => !b.closed);
      return l.length ? `<ul class="list">${l.map(b => { const nx = C.schedule(db, 'bill', b, C.addDays(t0, 800), set).find(x => !x.done); return `<li><i class="dot" ${c('bill')}></i><div class="t"><b>${esc(b.name)}</b><small>${freqName(b)}، ${b.stoppedAt ? 'متوقفة' : nx ? when(nx.due) : 'خلصت'}</small></div><span class="m">${num(b.amount)}</span>${nx ? `<button data-a="pay" data-k="bill" data-id="${b.id}" data-n="${nx.n}">دفعت</button>` : ''}<button data-a="billF" data-id="${b.id}">تعديل</button></li>`; }).join('')}</ul>` : empty('ضيف الإيجار والنت والكهربا وأي اشتراك بيتكرر.', 'billF', 'أضف فاتورة');
    }
  };
  const freqName = p => p.freq === 'once' ? 'مرة واحدة' : p.freq === 'week' ? 'كل أسبوع' : p.every === 12 ? 'كل سنة' : p.every === 3 ? 'كل 3 شهور' : p.every > 1 ? `كل ${p.every} شهور` : 'كل شهر';

  /* ---------- النماذج ---------- */
  const sheet = $('#sheet');
  function closeSheet() { if (sheet.open) sheet.close(); }
  function open(title, body) {
    sheet.innerHTML = `<div class="sh"><header><h2 id="sheetTitle">${title}</h2><button class="x" type="button" data-a="close" aria-label="إغلاق">${ic('x')}</button></header>${body}</div>`;
    if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0;
  }
  function ask(title, text, okText, danger) {
    return new Promise(res => {
      const d = $('#ask');
      d.innerHTML = `<form method="dialog" class="sh"><h2>${title}</h2><p style="margin-top:8px">${text}</p><div class="act"><button value="y" class="${danger ? 'del' : 'pri'}">${okText}</button><button value="n" autofocus>رجوع</button></div></form>`;
      d.returnValue = 'n'; d.onclose = () => res(d.returnValue === 'y'); d.showModal();
    });
  }
  /** fields: {k,label,t,opts,v,req,hint,show,full,ph} — v للمبالغ بالقرش */
  function form(o) {
    const html = o.fields.map(f => {
      const id = 'f_' + f.k, r = f.req ? 'required' : '', v = f.t === 'money' ? (f.v ? plain(f.v) : '') : f.v ?? '';
      let i;
      if (f.t === 'select') i = `<select id="${id}" name="${f.k}" ${r}>${f.opts.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
      else if (f.t === 'check') return `<div class="full chk" data-f="${f.k}"><input type="checkbox" id="${id}" name="${f.k}" ${v ? 'checked' : ''}><label for="${id}">${f.label}</label></div>`;
      else if (f.t === 'money') i = `<input id="${id}" name="${f.k}" inputmode="decimal" autocomplete="off" value="${esc(v)}" placeholder="0" ${r}>`;
      else i = `<input id="${id}" name="${f.k}" type="${f.t || 'text'}" value="${esc(v)}" ${r} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.len ? `maxlength="${f.len}"` : ''} ${f.mode ? `inputmode="${f.mode}"` : ''} placeholder="${esc(f.ph || '')}" autocomplete="off">`;
      return `<div class="${f.full ? 'full' : ''} ${f.big ? 'amt full' : ''}" data-f="${f.k}"><label for="${id}">${f.label}</label>${i}${f.hint ? `<small>${f.hint}</small>` : ''}</div>`;
    }).join('');
    open(o.title, `${o.top || ''}<form id="sf" novalidate><div class="f">${html}</div><div class="pre" id="pre"></div><p class="err" id="err" role="alert" hidden></p><div class="act"><button class="pri">${o.ok || 'حفظ'}</button>${(o.extra || []).map(([l, , d], i) => `<button type="button" class="${d ? 'del' : ''}" data-x="${i}">${l}</button>`).join('')}</div></form>`);
    const fm = $('#sf');
    const vals = () => { const v = {}; o.fields.forEach(f => { const e = $('#f_' + f.k, fm); v[f.k] = f.t === 'check' ? e.checked : f.t === 'money' ? (e.value.trim() ? C.toMinor(e.value) : 0) : f.t === 'number' ? (e.value === '' ? null : Number(e.value)) : e.value.trim(); }); return v; };
    const err = m => { const e = $('#err'); e.textContent = m; e.hidden = !m; if (m) e.scrollIntoView({ block: 'nearest' }); };
    const upd = () => { const v = vals(); o.fields.forEach(f => { if (f.show) $(`[data-f="${f.k}"]`, fm).hidden = !f.show(v); }); try { $('#pre').innerHTML = o.preview ? o.preview(v) || '' : ''; } catch { $('#pre').innerHTML = ''; } };
    fm.oninput = () => { err(''); upd(); }; fm.onchange = upd; upd();
    fm.onsubmit = async e => {
      e.preventDefault(); const v = vals(), b = $('.pri', fm);
      for (const f of o.fields) {
        if (f.show && !f.show(v)) continue; const x = v[f.k];
        if (f.t === 'money' && (!Number.isFinite(x) || x < 0)) return bad(f, 'اكتب ' + f.label + ' كرقم، مثال: 1500.');
        if (f.req && !x) return bad(f, 'اكتب ' + f.label + '.');
        if (f.t === 'number' && x != null && (!Number.isInteger(x) || (f.min != null && x < f.min) || (f.max != null && x > f.max))) return bad(f, `${f.label} لازم يكون من ${f.min ?? 0} لـ ${f.max ?? 'أي رقم'}.`);
        if (f.t === 'date' && x && !C.validDate(x)) return bad(f, 'التاريخ مش صحيح.');
      }
      if (b.disabled) return; b.disabled = true;
      try { const r = await o.save(v); if (r !== false) { if ($('#sf') === fm) closeSheet(); if (typeof r === 'string') toast(r); } }
      catch (x) { if (!x.user) console.error(x); err(x.user ? x.message : 'حصلت مشكلة ومتحفظش حاجة. جرّب تاني.'); } finally { b.disabled = false; }
      function bad(f, m) { err(m); $('#f_' + f.k, fm).focus(); }
    };
    fm.onclick = async e => { const x = e.target.closest('[data-x]'); if (!x) return; try { await o.extra[x.dataset.x][1](vals()); } catch (er) { err(er.user ? er.message : 'حصلت مشكلة. جرّب تاني.'); } };
    if (matchMedia('(min-width:700px)').matches) { const f = fm.querySelector('input:not([type=checkbox])'); f && f.focus(); }
  }
  const AHEAD = [[1, 'يوم'], [2, 'يومين'], [3, '3 أيام']];
  const accOpts = (cards, only) => db.accounts.filter(a => !a.archived && (!only || only(a))).map(a => [a.id, a.name + (a.last4 ? ' •• ' + a.last4 : '')]).concat(cards ? db.cards.filter(k => acc(k.accountId) && !acc(k.accountId).archived).map(k => ['card:' + k.id, `${k.name}${k.last4 ? ' •• ' + k.last4 : ''} (من ${accName(k.accountId)})`]) : []);
  const catOpts = k => db.categories.filter(x => x.kind === k && !x.archived).map(x => [x.id, x.name]);
  const src = v => { if (!v.startsWith('card:')) return { accountId: v, cardId: null }; const k = db.cards.find(x => 'card:' + x.id === v); return { accountId: k.accountId, cardId: k.id }; };
  const lastAcc = () => { const t = sorted().find(x => C.live(x) && acc(x.accountId) && !acc(x.accountId).archived); return t ? t.accountId : 'cash'; };
  /** الحسابات اللي هتبقى بالسالب بعد الحركة */
  function minus(d, exceptId) {
    const st = C.clone(db); try { if (exceptId) C.reverse(st, exceptId); const before = C.balances(st); C.post(st, { ...d, link: null, ref: '' }); const b = C.balances(st); return st.accounts.filter(a => a.type !== 'credit' && b[a.id] < 0 && b[a.id] < before[a.id]).map(a => `رصيد ${esc(a.name)} هيبقى ${M(b[a.id], 'bad')}`).concat(st.accounts.filter(a => a.type === 'credit' && a.limit && a.limit + b[a.id] < 0 && b[a.id] < before[a.id]).map(a => `كده هتعدّي حد ${esc(a.name)} بـ ${M(-a.limit - b[a.id], 'bad')}`)); } catch { return []; }
  }
  const warnTx = (d, ex) => { const w = minus(d, ex), s = d.amount > 0 && C.similar(db, { ...d, exceptId: ex }); return w.concat(s ? [`فيه حركة قريبة بنفس المبلغ: ${esc(s.desc || cat(s.cat) || 'تحويل')} يوم ${D(s.date)}`] : []).map(x => `<p class="warn">تنبيه: ${x}.</p>`).join(''); };

  /** بعد ما نعرف كارت جديد، الرسايل المستنية بنفس الأرقام بتتظبط لوحدها */
  function relink(s) {
    s.messages.forEach(m => {
      if (!['pending', 'fix'].includes(m.status) || !m.last4) return; const k = s.cards.find(x => x.last4 === m.last4), a = s.accounts.find(x => x.last4 === m.last4 && !x.archived); if (!k && !a) return;
      m.cardId = a ? '' : k.id; m.accountId = a ? a.id : k.accountId; m.flags = m.flags.filter(f => f !== 'tail' && f !== 'account'); m.status = m.flags.some(f => f !== 'date') ? 'fix' : 'pending';
    });
  }
  function txForm(p = {}, o = {}) {
    const types = [['expense', 'مصروف'], ['income', 'دخل'], ['transfer', 'تحويل بين حساباتي أو سحب نقدي']].concat(['in', 'out'].includes(p.type) || o.settle ? [['in', 'فلوس دخلت ومش دخل (استرداد، سلفة)'], ['out', 'فلوس خرجت ومش مصروف']] : []);
    const mk = v => { const s = src(v.accountId); return { type: v.type, amount: v.amount, fee: v.fee, date: v.date, ...s, toAccountId: v.toAccountId, cat: v.type === 'income' ? v.catI : v.catE, desc: v.desc, ...(o.learn ? { learn: v.learn } : {}) }; };
    form({
      title: o.title || 'سجّل حركة', ok: o.ok || 'سجّل', top: o.top,
      fields: [
        { k: 'type', label: 'النوع', t: 'select', opts: o.pickType ? [['', 'اختار النوع']].concat(types) : types, v: p.type ?? 'expense', full: 1, req: 1 },
        { k: 'amount', label: 'المبلغ', t: 'money', v: p.amount, req: 1, big: 1 },
        { k: 'accountId', label: 'الحساب أو البطاقة', t: 'select', opts: (o.pickAcc ? [['', 'اختار الحساب']] : []).concat(accOpts(true)), v: p.cardId ? 'card:' + p.cardId : p.accountId ?? lastAcc(), req: 1 },
        { k: 'toAccountId', label: 'إلى حساب', t: 'select', opts: [['', 'اختار الحساب']].concat(accOpts()), v: p.toAccountId, show: v => v.type === 'transfer', req: 1 },
        { k: 'catE', label: 'نوع المصروف', t: 'select', opts: catOpts('expense'), v: p.cat || 'food', show: v => v.type === 'expense' },
        { k: 'catI', label: 'نوع الدخل', t: 'select', opts: catOpts('income'), v: p.cat || 'extra', show: v => v.type === 'income' },
        { k: 'date', label: 'التاريخ', t: 'date', v: p.date || T(), req: 1 },
        { k: 'fee', label: 'رسوم (لو فيه)', t: 'money', v: p.fee },
        { k: 'desc', label: 'الوصف', v: p.desc, full: 1, len: 120, ph: 'مثال: غدا مع أصحابي' },
        ...(o.learn ? [{ k: 'learn', label: `افتكر إن •• ${o.learn.last4} تبع الحساب اللي اخترته`, t: 'check', v: true }] : [])
      ],
      preview: v => v.amount > 0 && v.accountId ? warnTx(mk(v), o.editId) : '',
      save: v => { return o.save ? o.save(mk(v)) : (commit(s => C.post(s, mk(v))), 'اتسجلت'); }
    });
  }
  function txView(id) {
    const t = db.txs.find(x => x.id === id); if (!t) return;
    const L = { income: 'دخل', expense: 'مصروف', transfer: 'تحويل', in: 'فلوس دخلت (مش محسوبة دخل)', out: 'فلوس خرجت (مش محسوبة مصروف)' }, k = db.cards.find(x => x.id === t.cardId), row = (a, b) => b ? `<div><dt>${a}</dt><dd>${b}</dd></div>` : '';
    open(L[t.type], `<p style="font-size:28px">${M(t.amount)}</p>${C.live(t) ? '' : '<p class="bad">الحركة دي ملغية ومش محسوبة.</p>'}<dl class="facts">${row('الوصف', esc(t.desc))}${row('النوع', esc(cat(t.cat)))}${row(t.type === 'transfer' ? 'من' : 'الحساب', esc(accName(t.accountId)))}${row('إلى', t.toAccountId && esc(accName(t.toAccountId)))}${row('البطاقة', k && esc(k.name))}${row('التاريخ', D(t.date))}${row('الرسوم', t.fee && M(t.fee))}${row('رقم المرجع', t.ref && `<span class="m">${esc(t.ref)}</span>`)}${row('المصدر', { manual: 'إدخال يدوي', quick: 'تسجيل بالكلام', cib: 'رسالة CIB', vf: 'رسالة Vodafone Cash', other: 'رسالة', import: 'النسخة القديمة' }[t.source])}${row('اتسجلت', D(C.iso(new Date(t.createdAt))))}</dl>
    ${t.date <= C.closedTo(db) ? `<p class="mute small">الحركة دي في سنة مقفولة، فمش بتتعدل.</p>` : C.live(t) ? `<div class="act">${t.link ? '' : `<button data-a="txE" data-id="${t.id}">تعديل</button>`}<button class="del" data-a="txX" data-id="${t.id}">ألغِ الحركة</button></div><p class="mute small">${t.link ? 'الحركة مربوطة بالتزام. لو لغيتها، الالتزام هيرجع مستحق.' : 'الإلغاء بيرجع الرصيد، والحركة بتفضل ظاهرة كملغية.'}</p>` : ''}`);
  }

  /* الدفع والاستلام لكل أنواع الالتزامات */
  function payForm(k, id, n, now) {
    const F0 = { gam: 'gams', gamin: 'gams', plan: 'plans', bill: 'bills', debt: 'debts', lent: 'debts', income: 'incomes', card: 'accounts' }[k], p = db[F0].find(x => x.id === id); if (!p) return;
    const inn = ['income', 'gamin', 'lent'].includes(k), nm = p.name || p.item || p.person, b = C.balances(db);
    const amount = { gam: p.share, gamin: k === 'gamin' && C.gamTotal(p), plan: p.installment, bill: p.amount, income: p.amount, card: k === 'card' && Math.max(0, -b[id]), debt: k === 'debt' && C.debtLeft(db, p), lent: k === 'lent' && C.debtLeft(db, p) }[k];
    const def = p.cardId ? 'card:' + p.cardId : p.accountId && acc(p.accountId) && !acc(p.accountId).archived ? p.accountId : lastAcc();
    const mk = v => {
      const s = src(v.accountId), base = { amount: v.amount, date: v.date, ...s, link: { kind: k === 'lent' ? 'debt' : k, id, n } };
      if (k === 'income') return { ...base, type: 'income', cat: p.kind === 'salary' ? 'salary' : p.kind || 'extra', desc: nm };
      if (k === 'plan' || k === 'bill') return { ...base, type: 'expense', cat: p.cat || (k === 'plan' ? 'installments' : 'bills'), desc: nm + (k === 'plan' ? ` (قسط ${n + 1} من ${p.count})` : '') };
      if (k === 'card') return { ...base, link: null, type: 'transfer', toAccountId: id, desc: 'سداد ' + nm };
      return { ...base, type: inn ? 'in' : 'out', desc: { gam: `${nm} (قسط ${n + 1})`, gamin: 'قبض ' + nm, debt: 'سداد دين ' + nm, lent: 'رجوع فلوس من ' + nm }[k] };
    };
    if (now) {
      // القسط والجمعية والفاتورة مبلغهم ثابت: نسجل على طول. غير كده، أو لو الرصيد مش مكفي، نسأل
      const d = mk({ amount, accountId: def, date: T() });
      if (['gam', 'plan', 'bill'].includes(k) && amount > 0 && !sinks([d])) return record([d], `اتسجل دفع ${num(amount)} ج.م من ${accName(d.accountId)}`);
    }
    form({
      title: { gam: `قسط ${n + 1}: `, gamin: 'قبض ', plan: `قسط ${n + 1}: `, bill: '', debt: 'سداد ', lent: 'استلام من ', income: 'استلام ', card: 'سداد ' }[k] + esc(nm), ok: inn ? 'أكّد الاستلام' : 'أكّد الدفع',
      fields: [
        { k: 'amount', label: 'المبلغ', t: 'money', v: amount, req: 1, big: 1, hint: ['debt', 'lent'].includes(k) ? 'تقدر تكتب جزء من المبلغ' : k === 'income' ? 'عدّله لو نزل أقل أو أكتر' : '' },
        { k: 'accountId', label: inn ? 'دخلت على' : 'دفعت من', t: 'select', opts: accOpts(!inn && k !== 'card', a => k === 'card' ? a.type !== 'credit' : ['plan', 'bill'].includes(k) || a.type !== 'credit'), v: def, req: 1 },
        { k: 'date', label: 'التاريخ', t: 'date', v: T(), req: 1 }],
      preview: v => { const w = minus(mk(v)).map(x => `<p class="warn">تنبيه: ${x}.</p>`).join(''); return (['debt', 'lent'].includes(k) && v.amount > 0 && v.amount < amount ? `<p>الباقي بعدها ${M(amount - v.amount)}</p>` : '') + w; },
      extra: ['income', 'bill'].includes(k) ? [[k === 'income' ? 'مش هينزل المرة دي' : 'مش عليّا المرة دي', async () => { commit(s => { const x = s[F0].find(y => y.id === id); x.skip = (x.skip || []).concat(n); C.audit(s, 'save', F0, id, null, { name: nm }, 'تخطي ميعاد ' + C.dueOf(p, n)); }); closeSheet(); toast('اتخطينا المرة دي'); }]] : [],
      save: v => { if (['debt', 'lent', 'card'].includes(k) && v.amount > amount) C.fail(`المبلغ أكبر من الباقي (${num(amount)} ج.م).`); commit(s => C.post(s, mk(v))); return inn ? 'اتسجل الاستلام' : 'اتسجل الدفع'; }
    });
  }

  /* حفظ أي كيان (حساب، جمعية، قسط...) مع سجل تعديل */
  function put(key, id, data) {
    commit(s => { if (key === 'cards' || key === 'accounts') setTimeout(() => { if (db.messages.some(m => m.flags && m.flags.includes('tail'))) commit(relink); }); const i = s[key].findIndex(x => x.id === id), nm = data.name || data.item || data.person || data.title; if (i < 0) { data.id = C.uid(); s[key].push(data); C.audit(s, 'save', key, data.id, null, { name: nm }); } else { const b = s[key][i]; s[key][i] = { ...b, ...data }; C.audit(s, 'save', key, id, { ...b, skip: undefined }, { name: nm }, 'تعديل'); } });
    return 'اتحفظ';
  }
  async function drop(key, id, name) {
    const used = db.txs.some(t => t.link && t.link.id === id);
    if (!await ask(used ? 'تقفله؟' : 'تحذفه؟', used ? `${esc(name)} عليه حركات متسجلة. هنخفيه من الالتزامات وهتفضل حركاته في السجل.` : `${esc(name)} هيتحذف.`, used ? 'اقفله' : 'احذفه', true)) return;
    commit(s => { if (used) s[key].find(x => x.id === id).closed = true; else s[key] = s[key].filter(x => x.id !== id); C.audit(s, used ? 'close' : 'remove', key, id, null, { name }); });
    closeSheet(); toast(used ? 'اتقفل' : 'اتحذف');
  }
  const rm = (key, x) => x ? [['حذف', () => drop(key, x.id, x.name || x.item || x.person), true]] : [];
  const FREQ = [['1', 'كل شهر'], ['3', 'كل 3 شهور'], ['12', 'كل سنة'], ['week', 'كل أسبوع']];
  const fr = v => v === 'once' ? { freq: 'once', every: 1 } : v === 'week' ? { freq: 'week', every: 1 } : { freq: 'month', every: Number(v) };
  const frv = p => !p ? '1' : p.freq === 'month' ? String(p.every || 1) : p.freq;
  const g = (key, id) => db[key].find(x => x.id === id);

  const ACT = {
    /* المستخدمين */
    userF: () => form({ title: 'أضف مستخدم', ok: 'ضيفه', fields: [{ k: 'name', label: 'اسمه', req: 1, full: 1, len: 40 }, { k: 'phone', label: 'رقم الموبايل', t: 'tel', req: 1, full: 1, ph: '01012345678', hint: 'هيدخل بنفس الرقم ده' }],
      save: async v => { const phone = C.phone(v.phone); if (!phone) C.fail('الرقم مش صحيح. مثال: 01012345678'); await admin('userAdd', { phone, name: v.name }); ACT.userV({ p: phone }); return false; } }),
    userV: d => {
      const u = people.find(x => x.phone === d.p), t = userText(u);
      open(esc(u.name), `${u.joined || u.off ? '' : `<p style="margin-bottom:10px">ابعت له الرسالة دي. أول ما يفتحها هيعمل الباسورد بتاعه.</p><textarea id="cp" readonly style="min-height:150px">${esc(t)}</textarea><div class="act"><a class="btn pri" target="_blank" rel="noopener noreferrer" href="https://wa.me/${encodeURIComponent(u.phone)}?text=${encodeURIComponent(t)}">ابعت على واتساب</a><button data-a="copy">انسخ الرسالة</button></div>`}
        <ul class="list" style="margin-top:18px">${u.late ? `<li><div class="t"><b>افتح له أسبوع كمان</b><small>المدة خلصت قبل ما يعمل باسورد</small></div><button data-a="userAgain" data-p="${u.phone}">افتح</button></li>` : ''}
        <li><div class="t"><b>${u.off ? 'رجّع الحساب' : 'وقّف الحساب'}</b><small>${u.off ? 'هيقدر يدخل تاني ببياناته' : 'مش هيقدر يدخل، وبياناته هتفضل'}</small></div><button data-a="userOff" data-p="${u.phone}">${u.off ? 'رجّعه' : 'وقّفه'}</button></li>
        ${u.joined ? `<li><div class="t"><b>صفّر الحساب</b><small>لو نسي الباسورد وكود الاسترجاع. بياناته بتتمسح</small></div><button class="del" data-a="userReset" data-p="${u.phone}">صفّره</button></li>` : ''}
        <li><div class="t"><b>احذف المستخدم</b></div><button class="del" data-a="userDel" data-p="${u.phone}">احذف</button></li></ul>`);
    },
    userAgain: async d => { await admin('userAdd', { phone: d.p, name: people.find(x => x.phone === d.p).name }); ACT.userV(d); },
    userOff: async d => { const u = people.find(x => x.phone === d.p); await admin('userOff', { phone: d.p, off: !u.off }); closeSheet(); render(); toast(u.off ? 'الحساب رجع' : 'الحساب وقف'); },
    userReset: async d => { const u = people.find(x => x.phone === d.p); if (!await ask('تصفّر الحساب؟', `كل بيانات ${esc(u.name)} هتتمسح نهائياً، وهيعمل باسورد جديد من الأول. لو معاه كود الاسترجاع، يقدر يرجع الباسورد بنفسه من غير ما يخسر حاجة.`, 'امسح وصفّر', true)) return; await admin('userReset', { phone: d.p }); ACT.userV(d); },
    userDel: async d => { const u = people.find(x => x.phone === d.p); if (!await ask('تحذف المستخدم؟', `${esc(u.name)} مش هيقدر يدخل، وكل بياناته هتتمسح نهائياً.`, 'احذفه', true)) return; await admin('userDel', { phone: d.p }); closeSheet(); render(); toast('اتحذف'); },
    /* حساب المستخدم */
    passF: () => form({ title: 'غيّر الباسورد', top: '<p class="mute" style="margin-bottom:12px">أجهزتك التانية هتطلب الباسورد الجديد.</p>', fields: [{ k: 'o', label: 'الباسورد الحالي', t: 'password', req: 1, full: 1 }, { k: 'a', label: 'الباسورد الجديد', t: 'password', req: 1 }, { k: 'b', label: 'اكتبه تاني', t: 'password', req: 1 }], save: async v => { if (v.a !== v.b) C.fail('الباسوردين مش زي بعض.'); const w = US.strong(v.a, US.cfg().phone); if (w) C.fail(w); await us(() => US.change(v.o, v.a), 'الباسورد الحالي '); return 'الباسورد اتغيّر'; } }),
    codeF: () => form({ title: 'كود استرجاع جديد', ok: 'اعمل كود', top: '<p class="mute" style="margin-bottom:12px">الكود القديم هيبطل. الكود ده بيرجعك لو نسيت الباسورد.</p>', fields: [{ k: 'o', label: 'الباسورد', t: 'password', req: 1, full: 1 }], save: async v => { const code = await us(() => US.recode(v.o), 'الباسورد '); open('كود الاسترجاع', codeView(code) + '<div class="act"><button class="pri" data-a="close">حفظته</button></div>'); return false; } }),
    urelog: () => form({ title: 'ادخل تاني', ok: 'ادخل', fields: [{ k: 'p', label: 'الباسورد', t: 'password', req: 1, full: 1 }], save: async v => { const c = US.cfg(), n = await us(async () => US.login(c.phone, v.p, (await US.begin(c.phone)).salt), 'الباسورد '); if (n.id !== c.id) C.fail('الحساب ده اتصفّر من صاحب التطبيق. سجّل خروج وادخل من جديد.'); US.keep(n); inNow(); return false; } }),
    lstep: d => { login = { ...login, step: d.s, err: '' }; render(); },
    lown: () => ACT.linkF(),
    leye: () => { document.querySelectorAll('#lf .pw').forEach(e => { e.type = e.type === 'password' ? 'text' : 'password'; }); },
    lbio: async () => { if (await bioSet()) { toast('البصمة اشتغلت'); inNow(); } else toast('البصمة ما اتسجلتش. جرّب تاني، أو كمّل من غيرها.'); },
    lskip: () => { ls.set('amwaly_nobio', '1'); inNow(); }, lgo: () => login.linked ? afterLogin() : ACT.lstep({ s: 'pass' }),
    bioF: async () => {
      if (Cloud !== US && !lk()) { toast('اعمل رقم سري الأول، عشان تفتح بيه لو البصمة ما اشتغلتش.'); return ACT.lockF(); }
      if (await bioSet()) { render(); toast('البصمة اشتغلت'); } else toast('البصمة ما اتسجلتش. جرّب تاني.');
    },
    bioOff: () => { localStorage.removeItem(BIO); render(); toast('البصمة اتلغت'); },
    payNow: d => payForm(d.k, d.id, Number(d.n), true),
    gapV: () => {
      const a = C.available(db), l = a.items.concat(a.cards), g = a.held - a.total;
      open('محجوز لالتزاماتك', `<p class="mute" style="margin-bottom:12px">الالتزامات المتأخرة، واللي ميعادها لحد ${D(a.window.end)}، وكل اللي عليك على الكريدت.</p><ul class="list">${l.map(o => `<li><i class="dot" ${c(o.kind)}></i><div class="t"><b>${esc(o.title)}</b><small>${KIND[o.kind]}${o.count ? ` ${o.n + 1} من ${o.count}` : ''}، ${o.due ? when(o.due) : 'من غير ميعاد'}</small></div><span class="m">${num(o.amount)}</span></li>`).join('')}</ul>
        <dl class="facts"><div><dt>معاك دلوقتي</dt><dd>${M(a.total)}</dd></div><div><dt>إجمالي المحجوز</dt><dd>${M(a.held)}</dd></div><div><dt>${g > 0 ? 'ناقصك' : 'هيفضل معاك'}</dt><dd class="${g > 0 ? 'warn' : 'ok'}">${M(Math.abs(g))}</dd></div></dl><p class="mute small">المرتب الجاي مش محسوب لحد ما تأكد إنه نزل.</p><div class="act"><button class="pri" data-a="go" data-p="due">افتح التزاماتي</button></div>`);
    },
    close: closeSheet, go: d => go(d.p, d.t), hush: () => { notice = ''; render(); }, tab: d => { tab = d.t; render(); }, moreTx: () => { lim += 300; drawTx(); },
    more: () => open('المزيد', `<ul class="list">${PAGES.slice(3).map(([id, n, i]) => `<li class="tap"><button class="tapb" data-a="go" data-p="${id}">${ic(i)}<div class="t"><b>${n}</b></div>${id === 'msg' && waiting() ? `<i class="badge" style="font-style:normal">${waiting()}</i>` : ''}</button></li>`).join('')}</ul>`),
    new: () => menu('أضف', [['txF', 'مصروف', 't="expense"'], ['txF', 'دخل وصل', 't="income"'], ['txF', 'تحويل أو سحب نقدي', 't="transfer"'], ['newDue', 'جمعية أو قسط أو دين أو فاتورة'], ['incF', 'مرتب أو دخل ثابت'], ['accF', 'حساب بنكي أو محفظة'], ['cardF', 'بطاقة بنكية']]),
    newDue: () => menu('أضف التزام', [['gamF', 'جمعية'], ['planF', 'حاجة شاريها بالقسط'], ['debtF', 'دين عليك أو ليك'], ['billF', 'فاتورة أو اشتراك أو إيجار']]),
    txF: d => txForm({ type: d.t || 'expense' }), tx: d => txView(d.id), pay: d => payForm(d.k, d.id, Number(d.n)),
    txE: d => { const t = g('txs', d.id); txForm(t, { title: 'تعديل الحركة', ok: 'احفظ التعديل', editId: t.id, save: v => { commit(s => C.amend(s, t.id, v)); return 'اتعدلت'; } }); },
    txX: async d => { if (await ask('تلغي الحركة؟', 'الرصيد هيرجع زي ما كان قبلها، والحركة هتفضل في السجل كملغية.', 'ألغِ الحركة', true)) { commit(s => C.reverse(s, d.id, 'إلغاء')); closeSheet(); toast('الحركة اتلغت'); } },

    accF: d => {
      const a = g('accounts', d.id), used = a && db.txs.some(t => t.accountId === a.id || t.toAccountId === a.id), isC = v => (a ? a.type : v.type) === 'credit';
      form({
        title: a ? 'تعديل ' + esc(a.name) : 'أضف حساب', fields: [
          { k: 'name', label: 'اسم الحساب', v: a && a.name, req: 1, len: 40, ph: 'مثال: البنك الأهلي', full: 1 },
          ...(a && ['credit', 'prepaid'].includes(a.type) ? [] : [{ k: 'type', label: 'النوع', t: 'select', opts: [['bank', 'حساب بنكي'], ['wallet', 'محفظة موبايل'], ['cash', 'كاش'], ['saving', 'ادخار']], v: a ? a.type : 'bank' }]),
          { k: 'bank', label: 'البنك', v: a && a.bank, len: 40, show: v => ['bank', 'saving', 'credit', 'prepaid'].includes(a && !v.type ? a.type : v.type) },
          { k: 'last4', label: 'آخر 4 أرقام', v: a && a.last4, len: 4, mode: 'numeric', hint: 'عشان نعرف رسائل الحساب', show: v => v.type !== 'cash' },
          ...(a ? [] : [{ k: 'opening', label: 'الرصيد دلوقتي', t: 'money', big: 1 }]),
          ...(isC({}) ? [{ k: 'limit', label: 'الحد الائتماني', t: 'money', v: a.limit }, { k: 'dueDay', label: 'يوم السداد من الشهر', t: 'number', min: 1, max: 31, v: a.dueDay }, { k: 'remind', label: 'فكّرني قبل السداد بـ', t: 'select', opts: AHEAD, v: a.remind || C.notify(db).before, full: 1 }] : [])],
        extra: a ? [[a.archived ? 'افتح الحساب' : used ? 'اقفل الحساب' : 'حذف', async () => {
          if (!a.archived && C.balances(db)[a.id] !== 0) C.fail('الحساب فيه رصيد. حوّله أو اضبطه على صفر الأول.');
          if (!a.archived && db.cards.some(k => k.accountId === a.id)) C.fail('فيه بطاقة مربوطة بالحساب ده. احذفها الأول.');
          const linked = ['gams', 'plans', 'bills', 'incomes'].some(k => db[k].some(x => !x.closed && x.accountId === a.id));
          if (!a.archived && linked) C.fail('فيه مرتب أو التزام مربوط بالحساب ده. غيّر حسابه الأول.');
          commit(s => { if (!used && !a.archived && s.accounts.length > 1 && !['gams', 'plans', 'bills', 'incomes'].some(k => s[k].some(x => x.accountId === a.id))) s.accounts = s.accounts.filter(x => x.id !== a.id); else s.accounts.find(x => x.id === a.id).archived = !a.archived; C.audit(s, 'close', 'accounts', a.id, null, { name: a.name }); }); closeSheet();
        }, !a.archived]] : [],
        save: v => { chk4(v.last4); const n = { name: v.name, bank: v.bank, last4: C.digits(v.last4), ...(v.type ? { type: v.type } : {}), ...(isC({}) ? { limit: v.limit, dueDay: v.dueDay, remind: Number(v.remind) } : {}) }; if (!a) Object.assign(n, { opening: v.opening, openDate: T() }); return put('accounts', a && a.id, n); }
      });
    },
    accV: d => {
      const a = g('accounts', d.id), b = C.balances(db)[a.id], l = sorted().filter(t => C.live(t) && t.date > C.closedTo(db) && (t.accountId === a.id || t.toAccountId === a.id)).slice(0, 8), cr = a.type === 'credit';
      open(esc(a.name), `<p class="mute">${ATY[a.type]}${a.bank ? '، ' + esc(a.bank) : ''}</p><p style="font-size:30px">${cr && a.limit ? 'المتاح ' + M(a.limit + b, a.limit + b < 0 ? 'bad' : '') : cr ? 'عليك ' + M(Math.max(0, -b)) : M(b, b < 0 ? 'bad' : '')}</p>${cr && a.limit ? `<div class="meter"><i style="width:${Math.min(100, Math.max(0, -b / a.limit * 100))}%"></i></div><dl class="facts"><div><dt>الحد الائتماني</dt><dd>${M(a.limit)}</dd></div><div><dt>عليك</dt><dd>${M(Math.max(0, -b))}</dd></div>${a.dueDay ? `<div><dt>ميعاد السداد</dt><dd>${D(C.nextDay(a.dueDay, T()))}</dd></div><div><dt>هنفكّرك قبلها</dt><dd>${days(a.remind || C.notify(db).before)}</dd></div>` : ''}</dl>` : ''}
      <div class="act">${cr && b < 0 ? `<button class="pri" data-a="pay" data-k="card" data-id="${a.id}" data-n="0">سدد البطاقة</button>` : ''}${a.archived ? '' : `<button data-a="adj" data-id="${a.id}">اضبط الرصيد</button>`}<button data-a="accF" data-id="${a.id}">تعديل البيانات</button></div>
      <h3 class="day">آخر الحركات</h3>${l.length ? `<ul class="list">${l.map(t => txRow(t)).join('')}</ul>` : '<p class="mute">مفيش حركات على الحساب ده.</p>'}`);
    },
    adj: d => {
      const a = g('accounts', d.id), b = C.balances(db)[a.id], cr = a.type === 'credit', used = db.txs.some(t => t.accountId === a.id || t.toAccountId === a.id);
      form({
        title: 'اضبط رصيد ' + esc(a.name), fields: [{ k: 'v', label: cr ? 'عليك كام على البطاقة دلوقتي؟' : 'معاك كام فيه دلوقتي؟', t: 'money', v: Math.abs(b), big: 1 }],
        preview: v => { const x = (cr ? -v.v : v.v) - b; return used && x ? `الفرق ${signed(x)} ج.م هيتسجل كضبط رصيد، ومش هيتحسب دخل ولا مصروف.` : ''; },
        save: v => { const x = (cr ? -v.v : v.v) - b; if (!x) return 'الرصيد زي ما هو'; commit(s => { if (used) C.post(s, { type: x > 0 ? 'in' : 'out', amount: Math.abs(x), date: T(), accountId: a.id, desc: 'ضبط رصيد', link: { kind: 'adjust', id: a.id, n: 0 } }); else { s.accounts.find(y => y.id === a.id).opening = cr ? -v.v : v.v; C.audit(s, 'save', 'accounts', a.id, { opening: a.opening }, { name: a.name }, 'رصيد افتتاحي'); } }); return 'الرصيد اتظبط'; }
      });
    },
    cardF: d => {
      const k = g('cards', d.id), banks = accOpts(false, a => ['bank', 'saving', 'wallet'].includes(a.type));
      form({
        title: k ? 'تعديل البطاقة' : 'أضف بطاقة', fields: [
          ...(k ? [] : [{ k: 'kind', label: 'نوع البطاقة', t: 'select', full: 1, opts: [['debit', 'خصم مباشر من حسابي'], ['credit', 'ائتمان (كريديت)'], ['prepaid', 'مدفوعة مقدماً']], v: d.t || 'debit' }]),
          { k: 'name', label: 'اسم البطاقة', v: k && k.name, req: 1, len: 40, ph: 'مثال: فيزا CIB' },
          { k: 'last4', label: 'آخر 4 أرقام', v: k && k.last4, len: 4, mode: 'numeric' },
          { k: 'accountId', label: 'بتخصم من', t: 'select', opts: banks, v: k ? k.accountId : (banks[0] || [])[0], show: v => k || v.kind === 'debit', full: 1 },
          ...(k ? [] : [{ k: 'limit', label: 'الحد الائتماني (الليمت)', t: 'money', req: 1, show: v => v.kind === 'credit' }, { k: 'dueDay', label: 'يوم السداد من الشهر', t: 'number', min: 1, max: 31, req: 1, show: v => v.kind === 'credit' },
            { k: 'owe', label: 'عليك كام عليها دلوقتي؟', t: 'money', show: v => v.kind === 'credit' }, { k: 'remind', label: 'فكّرني قبل السداد بـ', t: 'select', opts: AHEAD, v: C.notify(db).before, show: v => v.kind === 'credit' }, { k: 'bal', label: 'الرصيد عليها', t: 'money', show: v => v.kind === 'prepaid', full: 1 }])],
        preview: v => !k && v.kind === 'credit' && v.limit ? `المتاح ليك ${M(v.limit - v.owe)}` : '',
        extra: k ? [['حذف', () => drop('cards', k.id, k.name), true]] : [],
        save: v => { chk4(v.last4); const l4 = C.digits(v.last4); if (k || v.kind === 'debit') { if (!v.accountId) C.fail('ضيف الحساب البنكي الأول، وبعدها اربط البطاقة بيه.'); return put('cards', k && k.id, { name: v.name, last4: l4, accountId: v.accountId }); } return put('accounts', null, { name: v.name, type: v.kind, last4: l4, opening: v.kind === 'credit' ? -v.owe : v.bal, openDate: T(), ...(v.kind === 'credit' ? { limit: v.limit, dueDay: v.dueDay, remind: Number(v.remind) } : {}) }); }
      });
    },
    incF: d => {
      const p = g('incomes', d.id), net = v => v.base ? v.base + v.plus - v.minus : v.amount, sal = v => v.kind === 'salary';
      form({
        title: p ? 'تعديل ' + esc(p.name) : 'أضف مرتب أو دخل ثابت', fields: [
          { k: 'kind', label: 'النوع', t: 'select', opts: [['salary', 'مرتب'], ['extra', 'دخل إضافي'], ['bonus', 'مكافأة'], ['otherin', 'دخل آخر']], v: p ? p.kind : 'salary' },
          { k: 'name', label: 'الاسم', v: p ? p.name : 'المرتب', req: 1, len: 40 },
          { k: 'employer', label: 'جهة العمل', v: p && p.employer, len: 60, show: sal, full: 1 },
          { k: 'base', label: 'الأساسي', t: 'money', v: p && p.base, show: sal, hint: 'سيبه فاضي لو تعرف الصافي بس' }, { k: 'plus', label: 'بدلات وإضافي', t: 'money', v: p && p.plus, show: v => sal(v) && v.base },
          { k: 'minus', label: 'خصومات وتأمينات', t: 'money', v: p && p.minus, show: v => sal(v) && v.base },
          { k: 'amount', label: 'الصافي', t: 'money', v: p && p.amount, show: v => !sal(v) || !v.base, big: 1 },
          { k: 'every', label: 'بيتكرر', t: 'select', opts: FREQ.concat([['once', 'مرة واحدة']]), v: frv(p) }, { k: 'first', label: p ? 'أول ميعاد' : 'الميعاد الجاي', t: 'date', v: p && p.first, req: 1 },
          { k: 'accountId', label: 'بينزل على', t: 'select', opts: accOpts(false, a => a.type !== 'credit'), v: p ? p.accountId : (db.accounts.find(a => a.type === 'bank' && !a.archived) || {}).id, full: 1 }],
        preview: v => sal(v) && v.base ? `الصافي ${M(net(v))}` : '', extra: rm('incomes', p),
        save: v => { const b = sal(v) && v.base, n = b ? net(v) : v.amount; if (!(n > 0)) C.fail('الصافي لازم يكون أكبر من صفر.'); return put('incomes', p && p.id, { kind: v.kind, name: v.name, employer: v.employer, base: b ? v.base : 0, plus: b ? v.plus : 0, minus: b ? v.minus : 0, amount: n, first: v.first, accountId: v.accountId, ...fr(v.every) }); }
      });
    },
    gamF: d => {
      const p = g('gams', d.id);
      form({
        title: p ? 'تعديل ' + esc(p.name) : 'أضف جمعية', fields: [
          { k: 'name', label: 'اسم الجمعية', v: p && p.name, req: 1, len: 40, ph: 'مثال: جمعية الشغل' }, { k: 'organizer', label: 'مع مين؟', v: p && p.organizer, len: 40, ph: 'اسم اللي ماسكها' },
          { k: 'share', label: 'القسط', t: 'money', v: p && p.share, req: 1 }, { k: 'freq', label: 'بتدفع', t: 'select', opts: [['month', 'كل شهر'], ['week', 'كل أسبوع']], v: p ? p.freq : 'month' },
          { k: 'count', label: 'عدد الأدوار', t: 'number', min: 2, max: 200, v: p && p.count, req: 1 }, { k: 'turn', label: 'دورك في القبض', t: 'number', min: 1, max: 200, v: p && p.turn, req: 1 },
          { k: 'first', label: 'تاريخ أول قسط', t: 'date', v: p && p.first, req: 1 }, { k: 'paidBefore', label: 'دفعت كام قسط قبل كده؟', t: 'number', min: 0, max: 200, v: p ? p.paidBefore : 0, hint: 'مش هيتخصموا من رصيدك' },
          { k: 'receiveDate', label: 'ميعاد القبض (لو مختلف)', t: 'date', v: p && p.receiveDate }, { k: 'accountId', label: 'بتدفع من', t: 'select', opts: accOpts(false, a => a.type !== 'credit'), v: p ? p.accountId : 'cash' },
          { k: 'receivedBefore', label: 'قبضتها خلاص قبل كده', t: 'check', v: p && p.receivedBefore }, { k: 'note', label: 'ملاحظات', v: p && p.note, full: 1, len: 200 }],
        preview: v => v.share && v.count ? `هتقبض ${M(v.share * v.count)}${v.first && v.turn ? ' يوم ' + D(v.receiveDate || C.dueOf({ first: v.first, freq: v.freq, every: 1 }, v.turn - 1)) : ''}` : '', extra: rm('gams', p),
        save: v => { if (v.turn > v.count) C.fail('دورك أكبر من عدد الأدوار.'); if (v.paidBefore > v.count) C.fail('الأقساط المدفوعة أكبر من عدد الأدوار.'); return put('gams', p && p.id, { ...v, paidBefore: v.paidBefore || 0, every: 1 }); }
      });
    },
    planF: d => {
      const p = g('plans', d.id);
      form({
        title: p ? 'تعديل ' + esc(p.item) : 'أضف حاجة بالقسط', fields: [
          { k: 'item', label: 'اشتريت إيه؟', v: p && p.item, req: 1, len: 60, ph: 'مثال: موبايل' }, { k: 'store', label: 'منين؟', v: p && p.store, len: 60, ph: 'المحل أو شركة التقسيط' },
          { k: 'price', label: 'سعر الكاش', t: 'money', v: p && p.price, hint: 'عشان نحسب زيادة التقسيط' }, { k: 'down', label: 'المقدم', t: 'money', v: p && p.down },
          { k: 'installment', label: 'القسط', t: 'money', v: p && p.installment, req: 1 }, { k: 'count', label: 'عدد الأقساط', t: 'number', min: 1, max: 360, v: p && p.count, req: 1 },
          { k: 'every', label: 'بتدفع', t: 'select', opts: FREQ, v: frv(p) }, { k: 'first', label: 'تاريخ أول قسط', t: 'date', v: p && p.first, req: 1 },
          { k: 'paidBefore', label: 'دفعت كام قسط قبل كده؟', t: 'number', min: 0, max: 360, v: p ? p.paidBefore : 0, hint: 'مش هيتخصموا من رصيدك' }, { k: 'accountId', label: 'بتدفع من', t: 'select', opts: accOpts(true), v: p ? (p.cardId ? 'card:' + p.cardId : p.accountId) : lastAcc() },
          { k: 'cat', label: 'نوع المصروف', t: 'select', opts: catOpts('expense'), v: p ? p.cat : 'installments', full: 1 },
          ...(p ? [] : [{ k: 'payDown', label: 'دفعت المقدم النهارده، اخصمه من الحساب', t: 'check', show: v => v.down > 0 }]), { k: 'note', label: 'ملاحظات', v: p && p.note, full: 1, len: 200 }],
        preview: v => { if (!v.installment || !v.count) return ''; const all = v.down + v.installment * v.count; return `الإجمالي ${M(all)}` + (v.price ? all >= v.price ? `، يعني زيادة ${M(all - v.price)} عن الكاش` : `، وده أقل من سعر الكاش. راجع الأرقام` : ''); }, extra: rm('plans', p),
        save: v => {
          if (v.paidBefore > v.count) C.fail('الأقساط المدفوعة أكبر من العدد.');
          const pd = v.payDown && v.down > 0, s0 = src(v.accountId), x = { item: v.item, store: v.store, price: v.price, down: v.down, installment: v.installment, count: v.count, first: v.first, paidBefore: v.paidBefore || 0, ...s0, cat: v.cat, note: v.note, ...fr(v.every) };
          if (p || !pd) return put('plans', p && p.id, x);
          commit(s => { x.id = C.uid(); s.plans.push(x); C.audit(s, 'save', 'plans', x.id, null, { name: x.item }); C.post(s, { type: 'expense', amount: v.down, date: T(), ...s0, cat: v.cat, desc: 'مقدم ' + v.item, link: { kind: 'down', id: x.id, n: 0 } }); }); return 'اتحفظ والمقدم اتسجل';
        }
      });
    },
    debtF: d => {
      const p = g('debts', d.id);
      form({
        title: p ? 'تعديل الدين' : 'أضف دين', fields: [
          { k: 'type', label: 'الدين', t: 'select', opts: p ? [[p.type, p.type === 'owed' ? 'عليّا' : 'ليّا']] : [['owed', 'عليّا (مستلف)'], ['lent', 'ليّا (مسلّف حد)']], v: p ? p.type : 'owed' }, { k: 'person', label: 'مع مين؟', v: p && p.person, req: 1, len: 60 },
          { k: 'total', label: 'المبلغ', t: 'money', v: p && p.total, req: 1, big: 1 }, { k: 'date', label: 'تاريخ الدين', t: 'date', v: p ? p.date : T(), req: 1 }, { k: 'due', label: 'ميعاد السداد', t: 'date', v: p && p.due },
          { k: 'paidBefore', label: 'اتسدد منه قبل كده', t: 'money', v: p && p.paidBefore },
          ...(p ? [] : [{ k: 'move', label: 'الفلوس اتحركت دلوقتي، سجّلها على حسابي', t: 'check' }, { k: 'accountId', label: 'الحساب', t: 'select', opts: accOpts(false, a => a.type !== 'credit'), v: 'cash', show: v => v.move, full: 1 }]), { k: 'note', label: 'ملاحظات', v: p && p.note, full: 1, len: 200 }],
        preview: v => v.move && v.total ? (v.type === 'owed' ? 'هيزيد رصيدك بالمبلغ، ومش هيتحسب دخل.' : 'هينقص رصيدك بالمبلغ، ومش هيتحسب مصروف.') : '', extra: rm('debts', p),
        save: v => {
          const done = p ? C.debtPaid(db, p) - (p.paidBefore || 0) : 0; if (v.paidBefore + done > v.total) C.fail('المسدد أكبر من مبلغ الدين.');
          const x = { type: v.type, person: v.person, total: v.total, date: v.date, due: v.due, paidBefore: v.paidBefore, note: v.note }; if (p || !v.move) return put('debts', p && p.id, x);
          commit(s => { x.id = C.uid(); s.debts.push(x); C.audit(s, 'save', 'debts', x.id, null, { name: x.person }); C.post(s, { type: v.type === 'owed' ? 'in' : 'out', amount: v.total, date: v.date, accountId: v.accountId, desc: (v.type === 'owed' ? 'سلفة من ' : 'سلّفت ') + v.person, link: { kind: 'debtopen', id: x.id, n: 0 } }); }); return 'اتحفظ';
        }
      });
    },
    billF: d => {
      const p = g('bills', d.id);
      form({
        title: p ? 'تعديل ' + esc(p.name) : 'أضف فاتورة أو اشتراك', fields: [
          { k: 'name', label: 'الاسم', v: p && p.name, req: 1, len: 40, ph: 'مثال: إيجار الشقة' }, { k: 'amount', label: 'المبلغ', t: 'money', v: p && p.amount, req: 1 },
          { k: 'every', label: 'بتتكرر', t: 'select', opts: FREQ.concat([['once', 'مرة واحدة']]), v: frv(p) }, { k: 'first', label: p ? 'أول ميعاد' : 'الميعاد الجاي', t: 'date', v: p && p.first, req: 1 },
          { k: 'cat', label: 'نوع المصروف', t: 'select', opts: catOpts('expense'), v: p ? p.cat : 'bills' }, { k: 'accountId', label: 'بتدفع من', t: 'select', opts: accOpts(true), v: p ? (p.cardId ? 'card:' + p.cardId : p.accountId) : lastAcc() },
          { k: 'count', label: 'عدد المرات', t: 'number', min: 1, max: 600, v: p && p.count, hint: 'سيبه فاضي لو مستمرة' }],
        extra: (p ? [[p.stoppedAt ? 'شغّلها تاني' : 'وقّفها', () => { put('bills', p.id, { stoppedAt: p.stoppedAt ? null : T(), name: p.name }); closeSheet(); toast(p.stoppedAt ? 'اشتغلت تاني' : 'وقفت من النهارده'); }]] : []).concat(rm('bills', p)),
        save: v => put('bills', p && p.id, { name: v.name, amount: v.amount, first: v.first, cat: v.cat, count: v.every === 'once' ? 1 : v.count, ...src(v.accountId), ...fr(v.every) })
      });
    },
    budF: () => form({ title: 'ميزانية شهرية', ok: 'حفظ', top: '<p class="mute" style="margin-bottom:12px">اكتب الحد للأنواع اللي عايز تتابعها بس.</p>', fields: catOpts('expense').map(([k, n]) => ({ k: 'b_' + k, label: esc(n), t: 'money', v: db.budgets[k] })), save: v => { commit(s => { s.budgets = {}; Object.entries(v).forEach(([k, x]) => { if (x) s.budgets[k.slice(2)] = x; }); C.audit(s, 'save', 'budgets', '', null, { name: 'الميزانية' }); }); return 'الميزانية اتحفظت'; } }),
    remF: () => form({ title: 'أضف تذكير', fields: [{ k: 'title', label: 'افتكر إيه؟', req: 1, full: 1, len: 80 }, { k: 'date', label: 'امتى؟', t: 'date', v: T(), req: 1 }, { k: 'rep', label: 'يتكرر', t: 'select', opts: [['', 'لا'], ['1', 'كل شهر'], ['12', 'كل سنة']] }], save: v => put('reminders', null, { title: v.title, date: v.date, rep: v.rep, done: false }) }),
    remDone: d => { commit(s => { const r = s.reminders.find(x => x.id === d.id); if (r.rep) { do r.date = C.addMonths(r.date, Number(r.rep)); while (r.date <= T()); } else r.done = true; }); toast('تمام'); },
    catF: d => { const p = g('categories', d.id); form({ title: p ? 'تعديل النوع' : 'أضف نوع', fields: [{ k: 'name', label: 'الاسم', v: p && p.name, req: 1, len: 30 }, ...(p ? [] : [{ k: 'kind', label: 'لإيه؟', t: 'select', opts: [['expense', 'مصروف'], ['income', 'دخل']] }])], extra: p && !['other', 'otherin', 'fees', 'salary', 'installments', 'bills', 'extra', 'bonus'].includes(p.id) ? [['إخفاء', () => { put('categories', p.id, { archived: true, name: p.name }); closeSheet(); toast('اتخفى من الاختيارات'); }, true]] : [], save: v => put('categories', p && p.id, v) }); },

    msgF: d => {
      const m = g('messages', d.id), type = { purchase: 'expense', incoming: '', withdraw: 'transfer', sent: '' }[m.kind] ?? '';
      const cash = (db.accounts.find(a => a.type === 'cash' && !a.archived) || {}).id;
      txForm({ type, amount: m.amount, fee: m.fee, date: m.date, accountId: m.accountId, cardId: m.cardId, toAccountId: m.kind === 'withdraw' ? cash : '', cat: type === 'expense' ? 'shopping' : null, desc: m.merchant || (m.kind === 'withdraw' ? 'سحب نقدي' : '') }, {
        title: 'راجع الرسالة', ok: 'اعتمد وسجّل', learn: m.flags.includes('tail') ? m : null, settle: 1, pickType: 1, pickAcc: 1, top: `${m.text ? `<p class="msg" style="margin-top:0">${esc(m.text)}</p>` : ''}${m.flags.length ? `<p class="warn" style="margin-bottom:12px">${m.flags.map(f => FLAG[f]).join('، ')}.</p>` : ''}${m.kind === 'incoming' ? '<p class="small mute" style="margin-bottom:12px">لو الفلوس دي جاية من حساب تاني ليك، اختار «تحويل» واختار الحساب اللي خرجت منه.</p>' : ''}`,
        save: async v => { if (m.flags.includes('failed') && !await ask('الفلوس اتحركت فعلاً؟', 'الرسالة شكلها عن عملية فاشلة أو ملغية. سجّلها بس لو الرصيد اتغيّر.', 'أيوه، سجّلها')) return false; commit(s => { if (v.learn) { const id = m.kind === 'incoming' && v.type === 'transfer' ? v.toAccountId : v.accountId, k = C.learn(s, m, id); if (k && v.type !== 'transfer') v.cardId = k; } const { learn, ...d } = v; C.approve(s, m.id, d); relink(s); }); return 'اتسجلت'; }
      });
      // تحويل داخل: الرسالة بتاعة الحساب المستلم، فلما يختار "تحويل" نبدّل الطرفين
      if (m.kind === 'incoming') $('#f_type').addEventListener('change', e => { if (e.target.value === 'transfer') { $('#f_toAccountId').value = m.accountId; $('#f_accountId').value = ''; } else if (m.accountId) $('#f_accountId').value = m.accountId; });
    },
    rej: d => { commit(s => C.reject(s, d.id)); toast('اترفضت، وتقدر ترجعها من الرسائل السابقة'); },
    unrej: d => { commit(s => { const m = s.messages.find(x => x.id === d.id); m.status = 'pending'; C.audit(s, 'save', 'messages', m.id, null, null, 'رجوع للمراجعة'); }); },

    mic: () => {
      if (Native && Native.startVoice) return Native.startVoice();
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return toast('المتصفح ده مش بيدعم التسجيل بالصوت. جرّب Chrome، أو اكتب الجملة.');
      if (ACT.rec) return ACT.rec.stop();
      const r = ACT.rec = new SR(); r.lang = 'ar-EG'; r.interimResults = false; const b = $('.mic'); b.classList.add('on'); toast('اتكلم دلوقتي');
      r.onresult = e => window.onVoice(e.results[0][0].transcript); r.onerror = e => toast(e.error === 'not-allowed' ? 'اسمح للمتصفح يستخدم المايك من إعدادات الموقع.' : e.error === 'network' ? 'التسجيل بالصوت محتاج إنترنت. اكتب الجملة بدالها.' : 'مسمعتش حاجة. جرّب تاني.'); r.onend = () => { ACT.rec = null; const x = $('.mic'); x && x.classList.remove('on'); };
      try { r.start(); } catch { ACT.rec = null; b.classList.remove('on'); }
    },

    /* ملفات الإكسل */
    xls: () => {
      const now = T().slice(0, 7), first = db.txs.reduce((m, t) => t.date.slice(0, 7) < m ? t.date.slice(0, 7) : m, now), l = []; let m = now; while (m >= first && l.length < 120) { l.push([m, Excel.monthName(m) + ' ' + m.slice(0, 4)]); m = C.addMonths(m + '-01', -1).slice(0, 7); }
      const ys = [...new Set(l.map(x => x[0].slice(0, 4)).concat((db.settings.years || []).map(x => String(x.y))))].sort().reverse().map(y => [y, 'سنة ' + y + ' كلها']);
      form({ title: 'ملف إكسل', ok: 'نزّل الملف', top: '<p class="mute" style="margin-bottom:12px">فيه الملخص، والأرصدة، والمصروفات حسب النوع، وكل الحركات والمواعيد.</p>', fields: [{ k: 'k', label: 'الفترة', t: 'select', opts: l.concat(ys), v: now, full: 1 }], save: v => { ACT.xlsGo({ k: v.k }); return true; } });
    },
    xlsGo: d => { saveFile(`amwaly-${d.k}.xlsx`, XL, Excel.file(db, d.k)); if (!Native) toast('الملف نزل على جهازك'); },
    /* قفل السنة */
    yearF: () => {
      const y = C.yearDue(db); if (!y) return toast('مفيش سنة محتاجة تتقفل دلوقتي.');
      const b = C.balances(db), l = db.accounts.filter(a => !a.archived), late = C.commitments(db, y + '-12-31').length;
      form({
        title: 'ابدأ سنة ' + (y + 1), ok: `اقفل ${y} وابدأ ${y + 1}`, top: `<p style="margin-bottom:12px">اكتب معاك كام دلوقتي في كل مكان. الأرقام المكتوبة هي اللي التطبيق حاسبها، صلّحها لو مختلفة.</p>`,
        fields: l.map(a => ({ k: 'b_' + a.id, label: a.type === 'credit' ? 'عليك كام على ' + esc(a.name) : esc(a.name), t: 'money', v: a.type === 'credit' ? Math.max(0, -b[a.id]) : Math.max(0, b[a.id]) })),
        preview: v => `هتبدأ ${y + 1} ومعاك ${M(l.filter(a => a.type !== 'credit').reduce((s, a) => s + (v['b_' + a.id] || 0), 0))}${late ? `<br>${plural(late, 'التزام متأخر', 'التزامين متأخرين', 'التزامات متأخرة', 'التزام متأخر')} من ${y}: هتلاقي كل واحد مستني تأكيدك في الرئيسية.` : ''}`,
        save: async v => {
          commit(s => C.closeYear(s, y, Object.fromEntries(l.map(a => [a.id, a.type === 'credit' ? -v['b_' + a.id] : v['b_' + a.id]]))));
          go('home'); open(`بدأت سنة ${y + 1}`, `<p>سنة ${y} اتقفلت. حركاتها محفوظة وما بتتعدلش، والأرصدة الجديدة اتسجلت.</p><div class="act"><button class="pri" data-a="xlsGo" data-k="${y}">نزّل ملف إكسل ${y}</button><button data-a="cardF" data-t="credit">أضف كريدت كارد</button><button data-a="close">تمام</button></div>`); return false;
        }
      });
    },
    yearX: async d => { const y = Number(d.y); if (await ask(`تفتح سنة ${y} تاني؟`, `هتقدر تعدّل في حركاتها، والأرصدة اللي كتبتها لأول ${y + 1} هتتلغي. حركات ${y + 1} هتفضل زي ما هي، وهتقفل السنة تاني لما تخلص.`, 'افتحها')) { commit(s => C.reopenYear(s, y)); toast(`سنة ${y} اتفتحت`); } },
    /* الإشعارات */
    alertOn: () => Native.alertAsk(), alertTest: () => { Native.alertTest(); }, alertNo: () => { ls.set('amwaly_noalert', '1'); render(); },
    alertF: () => {
      const n = C.notify(db);
      form({ title: 'مواعيد الإشعارات', fields: [
        { k: 'on', label: 'فكّرني كل يوم أسجّل العمليات', t: 'check', v: !!n.daily }, { k: 'daily', label: 'الساعة', t: 'time', v: n.daily || '21:00', req: 1, show: v => v.on, full: 1 },
        { k: 'before', label: 'فكّرني قبل القسط والجمعية والفاتورة بـ', t: 'select', opts: AHEAD, v: n.before, full: 1 }, { k: 'at', label: 'إشعارات المواعيد توصل الساعة', t: 'time', v: n.at, req: 1, full: 1 }],
        top: '<p class="mute" style="margin-bottom:12px">كل كريدت كارد ليها ميعاد تذكير لوحدها، من بيانات البطاقة.</p>',
        save: v => { const ok = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t); if (!ok(v.at) || v.on && !ok(v.daily)) C.fail('اكتب الساعة صح.'); commit(s => { s.settings.notify = { daily: v.on ? v.daily : '', at: v.at, before: Number(v.before) }; }); return 'المواعيد اتحفظت'; } });
    },
    ics: () => {
      const n = C.notify(db), l = C.alerts(db, T(), 180).filter(x => x.at.slice(0, 10) >= T() && !x.title.startsWith('لسه ما أكدتش'));
      const e = s => String(s).replace(/[\\;,]/g, '\\$&').replace(/\n/g, ' '), st = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), at = x => x.replace(/[-:]/g, '') + '00';
      const ev = (id, a, title, body, more) => ['BEGIN:VEVENT', `UID:${id}@amwaly`, 'DTSTAMP:' + st, 'DTSTART:' + at(a), 'DURATION:PT15M', ...(more || []), 'SUMMARY:' + e(title), 'DESCRIPTION:' + e(body), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(title), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'];
      saveFile('amwaly-mawaeed.ics', 'text/calendar', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//amwaly//AR', ...(n.daily ? ev('daily', T() + 'T' + n.daily, 'سجّل مصاريف النهارده', 'أموالي', ['RRULE:FREQ=DAILY']) : []), ...l.flatMap(x => ev((x.open + '-' + x.at).replace(/[^\w-]/g, '-'), x.at, x.title, x.body)), 'END:VCALENDAR'].join('\r\n'));
      toast('افتح الملف على الموبايل وهيتضاف للتقويم');
    },
    backup: () => { if (!shut) commit(s => { s.settings.lastBackup = T(); }); saveFile(`amwaly-backup-${T()}.json`, 'application/json', JSON.stringify(C.pack(db))); },
    invF: () => form({
      title: 'دعوة جديدة', ok: 'اعمل اللينك', fields: [
        { k: 'name', label: 'اسمه', req: 1, len: 40, full: 1 }, { k: 'phone', label: 'رقم الواتساب', t: 'tel', mode: 'tel', req: 1, len: 24, full: 1, ph: '010...', hint: 'لو الرقم من بره مصر، اكتبه بكود الدولة: +966...' },
        { k: 'email', label: 'إيميل جوجل بتاعه', t: 'email', mode: 'email', req: 1, len: 120, full: 1, ph: 'name@gmail.com', hint: 'اللينك هيشتغل بالإيميل ده بس' },
        { k: 'me', label: 'اسمك اللي هيظهر له', v: db.settings.myName, req: 1, len: 40, full: 1 }],
      save: v => { const phone = C.phone(v.phone); if (!phone) C.fail('الرقم مش صحيح. مثال: 01012345678'); const email = C.mail(v.email); if (!email) C.fail('الإيميل مش صحيح.'); let id; commit(s => { s.settings.myName = v.me; const o = s.invites.find(i => i.email === email); if (o) { Object.assign(o, { name: v.name, phone, date: T(), off: false }); id = o.id; } else { id = C.uid(); s.invites.push({ id, name: v.name, phone, email, code: C.secret(), date: T() }); } C.audit(s, 'save', 'invites', id, null, { name: 'دعوة ' + v.name }); }); ACT.invV({ id }); return true; }
    }),
    invV: d => { const i = g('invites', d.id), t = inviteText(i); open('دعوة ' + esc(i.name), `${CF.googleProject ? `<div class="note" style="margin:0 0 14px"><p><b>1. ضيف إيميله عند جوجل</b></p><p class="small">من غير الخطوة دي جوجل مش هتخليه يدخل. انسخ الإيميل، وافتح الصفحة، وتحت Test users دوس Add users والصقه.</p><div class="act" style="margin-top:10px"><button data-a="cpMail" data-id="${i.id}">انسخ الإيميل</button><a class="btn" target="_blank" rel="noopener noreferrer" href="https://console.cloud.google.com/auth/audience?project=${encodeURIComponent(CF.googleProject)}">افتح صفحة جوجل</a></div></div><p style="margin-bottom:8px"><b>2. ابعت له اللينك</b></p>` : ''}<textarea id="cp" readonly style="min-height:150px">${esc(t)}</textarea><div class="act"><a class="btn pri" target="_blank" rel="noopener noreferrer" href="https://wa.me/${encodeURIComponent(i.phone)}?text=${encodeURIComponent(t)}">ابعت على واتساب</a><button data-a="copy">انسخ الرسالة</button></div><p class="mute small" style="margin-top:12px">اللينك شغال بإيميله بس، ومفيهوش مفتاحك ولا أي حاجة من بياناتك. تقدر توقفه في أي وقت.</p>`); },
    cpMail: async d => { try { await navigator.clipboard.writeText(g('invites', d.id).email); toast('الإيميل اتنسخ'); } catch { toast(g('invites', d.id).email); } },
    invO: async d => { const i = g('invites', d.id); if (!i.off && !await ask('توقف الدعوة؟', `${esc(i.name)} مش هيقدر يستخدم التطبيق من أول مرة يفتحه وهو متصل بالنت. بياناته هتفضل على Drive بتاعه.`, 'وقّفها', true)) return; commit(s => { const x = s.invites.find(y => y.id === d.id); x.off = !x.off; C.audit(s, 'save', 'invites', x.id, null, { name: 'دعوة ' + x.name }, x.off ? 'إيقاف' : 'تشغيل'); }); toast(i.off ? 'اشتغلت' : 'وقفت'); },
    install: async () => { if (prompt0) { const p = prompt0; prompt0 = null; p.prompt(); const r = await p.userChoice; if (r.outcome === 'accepted') toast('بيتثبّت على جهازك'); return render(); } open('ثبّت التطبيق', /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? '<ol class="steps"><li><span>افتح الموقع من <b>Safari</b></span></li><li><span>دوس زرار المشاركة تحت</span></li><li><span>اختار <b>إضافة إلى الشاشة الرئيسية</b> (Add to Home Screen)</span></li></ol>' : '<ol class="steps"><li><span>افتح الموقع من <b>Chrome</b> أو Edge</span></li><li><span>افتح قايمة المتصفح (النقط الثلاثة)</span></li><li><span>اختار <b>تثبيت التطبيق</b> (Install) أو الإضافة للشاشة الرئيسية</span></li></ol><p class="mute small">على الكمبيوتر ممكن تلاقي أيقونة التثبيت جنب عنوان الموقع. لو مش ظاهرة، يبقى التطبيق متثبّت بالفعل.</p>'); },
    noinst: () => { ls.set('amwaly_noinst', '1'); render(); },
    shot: () => $('#shot').click(),
    shotX: d => { const e = $('#sr' + d.i); e.remove(); if (!$('#srf textarea')) closeSheet(); },
    invP: () => form({ title: 'عندي دعوة', ok: 'افتح الدعوة', fields: [{ k: 'l', label: 'الصق لينك الدعوة', req: 1, full: 1 }], save: v => { const m = /#invite=([\w-]+)/.exec(v.l), x = m && C.inviteRead(m[1]); if (!x) C.fail('اللينك ناقص. انسخه كله من الرسالة.'); hello = x; ls.set(GUEST, JSON.stringify(x)); closeSheet(); render(); return true; } }),
    invX: async d => { const i = g('invites', d.id); if (await ask('تحذف الدعوة؟', `هنشيل ${esc(i.name)} من القايمة عندك. ده مش بيوقف استخدامه للتطبيق، لأن بياناته على حسابه.`, 'احذف', true)) { commit(s => { s.invites = s.invites.filter(x => x.id !== d.id); C.audit(s, 'remove', 'invites', d.id, null, { name: 'دعوة ' + i.name }); }); toast('اتحذفت'); } },
    gjoin: async () => { try { await GD.sign(); let ps = null;
      if (only) { const me = await GD.me(); try { await Sheet.invite(hello.url, hello.code, me); } catch (e) { GD.forget(); C.fail(gateSay(e, me)); } ps = { url: hello.url, code: hello.code, email: me, at: Date.now() }; }
      toast('بنجهز ملفك على Drive...'); const c = await GD.openFile(); if (ps) ls.set(PASS, JSON.stringify(ps)); await linkTo(c, GD); } catch (e) { if (e.user) throw e; if (!e.code) console.error(e); C.fail(GD.say(e)); } },
    gresume: async () => { try { await GD.resume(); if (sync === 'saved') toast('كله متزامن'); } catch (e) { if (!e.code) console.error(e); C.fail(GD.say(e)); } },
    glocal: () => { try { localStorage.removeItem(GUEST); } catch { } hello = null; render(); },
    linkF: () => form({ title: 'اربط Google Sheet', ok: 'اربط', top: '<p class="mute" style="margin-bottom:12px">الأسهل: من جهاز مربوط، افتح الإعدادات، ودوس «اربط جهاز تاني»، والصق اللينك في الخانة الأولى بس.</p>', fields: [{ k: 'url', label: 'لينك الربط أو رابط Web app', req: 1, full: 1 }, { k: 'key', label: 'مفتاح الربط', full: 1, hint: 'لو حطيت رابط Web app. المفتاح من صفحة «الربط» في الشيت', show: v => !Sheet.find(v.url) && !/link=/.test(v.url) }], save: v => { if (asInvite(v.url)) return false; const x = Sheet.find(v.url) || { url: v.url, key: v.key }; if (!Sheet.valid(x)) C.fail(/^https:\/\/script\.google\.com/.test(v.url) ? 'راجع الرابط والمفتاح. الرابط آخره /exec، والمفتاح من صفحة «الربط» في الشيت.' : 'اللينك ناقص من أوله أو آخره. من الجهاز المربوط دوس زرار «انسخ الرابط»، والصقه هنا كله.'); return linkTo(x); } }),
    devLink: () => { const u = site() + '#link=' + Cloud.code(); open('اربط جهاز تاني', `<p>افتح الرابط ده على الجهاز التاني مرة واحدة، وهيتربط لوحده.</p><p class="note">الرابط فيه مفتاح بياناتك. ابعته لنفسك بس، وامسح الرسالة بعدها.</p><textarea id="cp" readonly style="margin-top:12px;direction:ltr">${esc(u)}</textarea><div class="act"><button class="pri" data-a="copy">انسخ الرابط</button></div>`); },
    syncNow: async () => { if (sync === 'auth') return Cloud === US ? ACT.urelog() : ACT.gresume(); await Cloud.sync(); if (sync === 'auth') return showSync(); render(); toast(sync === 'saved' ? 'كله متزامن' : 'المزامنة ما كملتش. اتأكد من الإنترنت.'); },
    unlink: async () => {
      if (Cloud === US) return logout();
      const p = Cloud.pending(), gd = Cloud === GD;
      if (!await ask(gd ? 'تسجّل خروج؟' : 'تفصل الشيت؟', (p ? 'فيه تعديلات لسه ما اتزامنتش. ' : '') + (gd ? 'بياناتك هتفضل على Drive بتاعك، وهتتشال من الجهاز ده' + (p ? ' ما عدا نسخة فيها التعديلات اللي ما وصلتش.' : '.') : 'بياناتك هتفضل في الشيت، وهتفضل نسخة منها على الجهاز ده من غير مزامنة.'), gd ? 'سجّل خروج' : 'افصل', true)) return;
      if (gd && !p) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(db));
      if (gd) { let q = null; try { q = JSON.parse(ls.get(PASS)); } catch { } localStorage.removeItem(PASS); if (q) ls.set(GUEST, JSON.stringify({ name: '', from: '', url: q.url, code: q.code })); }
      await Cloud.unlink(); location.reload();
    },
    copy: async () => { try { await navigator.clipboard.writeText($('#cp').value); toast('اتنسخ'); } catch { $('#cp').select(); toast('النص متحدد. انسخه من القايمة.'); } },
    restore: () => $('#file').click(),
    lockF: () => {
      if (!(window.crypto && crypto.subtle)) return toast('القفل محتاج تفتح التطبيق من HTTPS أو من الملف نفسه.');
      form({ title: 'قفل التطبيق', ok: 'فعّل القفل', top: '<p class="mute" style="margin-bottom:12px">لو نسيته، الحل الوحيد تمسح بيانات التطبيق وترجّع نسخة احتياطية.</p>', fields: [{ k: 'a', label: 'رقم سري (4 لـ 8 أرقام)', t: 'password', mode: 'numeric', req: 1, len: 8 }, { k: 'b', label: 'اكتبه تاني', t: 'password', mode: 'numeric', req: 1, len: 8 }], save: async v => { const a = C.digits(v.a); if (!/^\d{4,8}$/.test(a)) C.fail('الرقم السري لازم يكون من 4 لـ 8 أرقام.'); if (a !== C.digits(v.b)) C.fail('الرقمين مش زي بعض.'); const salt = C.uid() + C.uid(), h = await pin(a, salt); setLk({ salt, h }); render(); return bioOk && !bioOn() ? 'القفل اشتغل. تقدر تفعّل البصمة دلوقتي.' : 'القفل اشتغل'; } });
    },
    lockOff: async () => { if (await ask('تلغي القفل؟', 'أي حد يفتح جهازك هيقدر يشوف بياناتك.', 'ألغِ القفل', true)) { setLk(null); localStorage.removeItem(BIO); render(); } },
    notif: async () => { await Notification.requestPermission(); render(); remind(); },
    wipe: () => form({ title: 'مسح كل البيانات', ok: 'امسح نهائياً', top: '<p class="bad" style="margin-bottom:12px">مفيش رجوع بعدها غير بنسخة احتياطية.</p>', fields: [{ k: 'w', label: 'اكتب كلمة: امسح', req: 1, full: 1 }], save: async v => { if (v.w !== 'امسح') C.fail('اكتب «امسح» للتأكيد.'); if (Cloud) { const b = C.blank(); await Cloud.replace(b); db = b; setTheme(); go('home'); return 'البيانات اتمسحت'; } try { [KEY, OLD, KEY + '_broken'].forEach(k => localStorage.removeItem(k)); } catch { } db = C.blank(); setTheme(); go('home'); return 'البيانات اتمسحت'; } })
  };
  const chk4 = v => { if (v && !/^\d{4}$/.test(C.digits(v))) C.fail('اكتب آخر 4 أرقام بس.'); };
  const menu = (t, l) => open(t, `<ul class="list">${l.map(([a, n, d]) => `<li class="tap"><button class="tapb" data-a="${a}" ${d ? 'data-' + d : ''}><div class="t"><b>${n}</b></div></button></li>`).join('')}</ul>`);

  /* مراجعة اللي اتقال قبل ما يتسجل */
  function quick(text, now) {
    const l = C.parseQuick(text, db); if (!l.length) return toast('مش لاقي مبلغ في الجملة. جرّب: صرفت 50 مواصلات');
    if (now) {
      const ds = l.map(r => ({ type: r.type, amount: r.amount, date: r.date, accountId: r.accountId, cardId: r.cardId || null, toAccountId: r.type === 'transfer' ? r.toAccountId : null, cat: r.type === 'transfer' ? null : r.cat, desc: r.desc, source: 'quick' }));
      // واضحة والرصيد يكفي: نسجل على طول. ناقصة أو هتخلي الرصيد سالب: نراجعها الأول
      let fine = false; try { fine = ds.every(d => d.accountId && (d.type !== 'transfer' || d.toAccountId)) && !sinks(ds); } catch { }
      if (fine) { record(ds, 'اتسجل: ' + ds.map(d => `${d.desc || cat(d.cat) || 'حركة'} ${num(d.amount)}`).join('، ') + (ds.every(d => d.accountId === ds[0].accountId) ? `، ${ds[0].type === 'income' ? 'على' : 'من'} ${accName(ds[0].accountId)}` : '')); const q = $('#q'); if (q) q.value = ''; return; }
    }
    const sel = (n, i, o, v) => `<select name="${n}${i}" aria-label="${n === 'c' ? 'النوع' : 'الحساب'}">${o.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`, none = [['', 'اختار الحساب']];
    open(l.length > 1 ? `هنسجل ${plural(l.length, 'حركة', 'حركتين', 'حركات', 'حركة')}` : 'هنسجل كده', `<form id="qf">${l.map((r, i) => `<div class="q"><p style="margin-bottom:8px"><b>${{ expense: 'مصروف', income: 'دخل', transfer: 'تحويل' }[r.type]}</b>${r.date !== T() ? '، ' + D(r.date) : ''}</p><div class="f"><input name="a${i}" inputmode="decimal" aria-label="المبلغ" value="${plain(r.amount)}"><input name="d${i}" aria-label="الوصف" value="${esc(r.desc)}" placeholder="الوصف" maxlength="120">${r.type === 'transfer' ? '' : sel('c', i, catOpts(r.type), r.cat)}${sel('s', i, none.concat(accOpts(true)), r.cardId ? 'card:' + r.cardId : r.accountId)}${r.type === 'transfer' ? sel('t', i, none.concat(accOpts()), r.toAccountId) : ''}</div></div>`).join('')}<p class="err" id="err" role="alert" hidden></p><div class="act"><button class="pri">سجّل</button><button type="button" data-a="close">إلغاء</button></div></form>`);
    $('#qf').onsubmit = async e => {
      e.preventDefault(); const f = e.target.elements;
      try {
        const ds = l.map((r, i) => { if (!f['s' + i].value) C.fail('اختار الحساب.'); return { type: r.type, amount: C.toMinor(f['a' + i].value), date: r.date, ...src(f['s' + i].value), toAccountId: r.type === 'transfer' ? f['t' + i].value : null, cat: r.type === 'transfer' ? null : f['c' + i].value, desc: f['d' + i].value.trim(), source: 'quick' }; });
        const st = C.clone(db), b0 = C.balances(st); ds.forEach(x => C.post(st, x)); const b1 = C.balances(st), w = st.accounts.filter(a => a.type !== 'credit' && b1[a.id] < 0 && b1[a.id] < b0[a.id]);
        if (w.length && !await ask('الرصيد هيبقى سالب', w.map(a => `${esc(a.name)}: ${M(b1[a.id], 'bad')}`).join('<br>'), 'سجّل برضه')) return;
        commit(s => ds.forEach(x => C.post(s, x))); closeSheet(); const q = $('#q'); if (q) q.value = ''; toast(ds.length > 1 ? 'اتسجلوا' : 'اتسجلت');
      } catch (x) { const p = $('#err'); p.textContent = x.user ? x.message : 'حصلت مشكلة ومتسجلش حاجة.'; p.hidden = false; }
    };
  }
  window.onVoice = t => { if (locked) return; if (page !== 'home') go('home'); const q = $('#q'); if (q) q.value = t; quick(t); };

  const XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function saveFile(name, type, text) {
    if (Native && typeof text !== 'string') { let s = ''; for (let i = 0; i < text.length; i += 8192) s += String.fromCharCode(...text.subarray(i, i + 8192)); return Native.saveBytes(name, type, btoa(s)); }
    if (Native && Native.saveFile) return Native.saveFile(name, type, text);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: typeof text === 'string' ? type + ';charset=utf-8' : type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function restoreFile(f) {
    try {
      if (f.size > 2e7) C.fail('الملف أكبر من المتوقع.');
      let o; try { o = JSON.parse(await f.text()); } catch { C.fail('الملف ده مش نسخة احتياطية من التطبيق.'); }
      const st = C.unpack(o);
      if (db && !await ask('تسترجع النسخة؟', `فيها ${st.txs.filter(C.live).length} حركة و${st.accounts.length} حساب. هتحل محل كل البيانات الموجودة دلوقتي.`, 'استرجعها', true)) return;
      C.audit(st, 'restore', 'backup', ''); if (Cloud) await Cloud.replace(st); else localStorage.setItem(KEY, JSON.stringify(st)); db = st; setTheme(); go('home'); toast('النسخة رجعت');
    } catch (x) { toast(x.user ? x.message : 'مقدرناش نسترجع الملف، وبياناتك زي ما هي.'); }
  }

  async function linkTo(x, S = Sheet) {
    let r; try { r = await S.probe(x); } catch (e) { C.fail(S.say(e)); }
    const mine = db.txs.length || db.accounts.some(a => a.opening) || db.gams.length + db.plans.length + db.debts.length + db.bills.length + db.incomes.length;
    if (r.has) {
      if (!r.state || !C.check(r.state)) C.fail('فيه مشكلة في بيانات الشيت. رجّعه لنسخة أقدم من File > Version history.');
      if (mine && !await ask('الشيت فيه بيانات', `فيه ${r.state.txs.filter(C.live).length} حركة. هنستخدمها بدل اللي على الجهاز ده. لو محتاج بيانات الجهاز، ارجع وخد نسخة احتياطية الأول.`, 'استخدم بيانات الشيت')) return false;
    }
    // رسايل اتلقطت قبل الربط ولسه ما اتراجعتش: بننقلها معانا
    if (r.has) { const w = db.messages.filter(m => ['pending', 'fix'].includes(m.status)).map(m => ({ t: m.text, d: m.date })); if (w.length) ls.set('amwaly_carry', JSON.stringify(w)); }
    try { await S.link(x, r.has ? null : db); } catch (e) { C.fail(S.say(e)); }
    try { localStorage.removeItem(GUEST); } catch { }
    location.reload(); return false;
  }

  /* التثبيت */
  let prompt0 = null; const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function canInstall() { return !Native && web && !standalone() && (!!prompt0 || /android|iphone|ipad/i.test(navigator.userAgent)); }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt0 = e; if (db && !locked && page === 'home' && !sheet.open) render(); });
  window.addEventListener('appinstalled', () => { prompt0 = null; toast('التطبيق اتثبّت'); if (db) render(); });

  /* الاسكرين شوت */
  const canShot = web && !!window.Ocr && 'WebAssembly' in window;
  async function readShots(files) {
    files = [...files].filter(f => !f.type || f.type.startsWith('image/')).slice(0, 5); if (!files.length) return toast('اختار صورة.');
    if (files.some(f => f.size > 2.5e7)) return toast('الصورة أكبر من المتوقع.');
    let gone = false; const stop = () => { gone = true; }; open('بنقرا الصورة...', '<div class="meter"><i id="op" style="width:4%"></i></div><p class="mute small" style="margin-top:10px">ممكن تاخد كام ثانية، وأول مرة أكتر شوية.</p>'); sheet.addEventListener('close', stop, { once: true });
    let out = [], secret = 0;
    try {
      for (let i = 0; i < files.length; i++) { const l = await Ocr.read(files[i], p => { const e = $('#op'); if (e) e.style.width = Math.max(4, (i + p) / files.length * 100) + '%'; }); if (gone) return; l.forEach(m => C.sanitize(m.text).blocked ? secret++ : out.push(m)); }
    } catch (e) { console.error(e); if (gone) return; return open('مقدرناش نقرا الصورة', '<p>جرّب صورة أوضح، أو اتأكد من الإنترنت لو دي أول مرة. وتقدر تنسخ الرسالة وتلصقها.</p>'); }
    sheet.removeEventListener('close', stop);
    const note = secret ? '<p class="note" style="margin:0 0 12px">شيلنا رسالة فيها كود تأكيد أو رقم سري.</p>' : '';
    if (!out.length) return open('مفيش رسالة بنك في الصورة', note + '<p>ارفع اسكرين شوت باينة فيه الرسالة كاملة، من غير قص في الأطراف.</p>');
    const url = URL.createObjectURL(files[0]);
    open(out.length > 1 ? `لقينا ${plural(out.length, 'رسالة', 'رسالتين', 'رسائل', 'رسالة')}` : 'لقينا رسالة', `${note}<p class="mute">قارن الأرقام بالصورة، وعدّل لو فيه غلط.</p><details style="margin:10px 0"><summary>شوف الصورة</summary><img src="${url}" alt="الاسكرين شوت اللي رفعته" style="width:100%;border-radius:10px;margin-top:8px"></details><form id="srf">${out.map((m, i) => `<div class="q" id="sr${i}"><textarea name="t${i}" aria-label="نص الرسالة ${i + 1}">${esc(m.text)}</textarea>${m.low ? '<p class="warn small">فيه أرقام مش واضحة هنا. راجعها كويس.</p>' : ''}<button type="button" class="del" data-a="shotX" data-i="${i}">شيل الرسالة دي</button></div>`).join('')}<div class="act"><button class="pri">كمّل للمراجعة</button></div></form>`);
    sheet.addEventListener('close', () => URL.revokeObjectURL(url), { once: true });
    $('#srf').onsubmit = e => { e.preventDefault(); const l = [...e.target.querySelectorAll('textarea')].map(x => x.value.trim()).filter(Boolean); if (!l.length) return closeSheet(); try { const r = addRaw(l, 'shot'); go('msg'); toast(r.added ? 'اتقرت. راجعها وسجّلها.' : r.dup ? 'الرسايل دي موجودة قبل كده.' : 'الرسالة فيها كود تأكيد، فما اتخزنتش.'); } catch (x) { toast(x.user ? x.message : 'مقدرناش نحفظ الرسايل.'); } };
  }
  /** الدخول من اختصار الأيقونة، أو من مشاركة صورة للتطبيق */
  let start0 = location.hash;
  async function entry() {
    const w = ls.get('amwaly_carry'); if (w && Cloud && db && !locked) { try { addRaw(JSON.parse(w), 'android'); localStorage.removeItem('amwaly_carry'); } catch (e) { console.error(e); } }
    const h = start0; start0 = ''; if (!['#add', '#bank', '#shared'].includes(h) || locked || hello || shut) { if (locked) start0 = h; return; } history.replaceState(null, '', location.pathname);
    if (h === '#add') return ACT.txF({}); go('msg'); if (h !== '#shared' || !window.caches) return;
    const c = await caches.open('amwaly-share'), i = await c.match('./shared-image'), t = await c.match('./shared-text'); await Promise.all((await c.keys()).map(k => c.delete(k)));
    if (i && canShot) readShots([await i.blob()]); else if (t) $('#raw').value = await t.text();
  }

  /* القفل */
  async function pin(p, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(p), 'PBKDF2', false, ['deriveBits']); const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 200000 }, k, 256); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  const lk = () => { try { return JSON.parse(localStorage.getItem(LOCK)); } catch { return null; } }, setLk = v => v ? localStorage.setItem(LOCK, JSON.stringify(v)) : localStorage.removeItem(LOCK);
  let tries = 0;
  const mustLock = () => !!lk() || bioOn() || Cloud === US && !!US;
  const inNow = () => { try { sessionStorage.setItem(FRESH, '1'); } catch { } location.reload(); };
  function lockNow() {
    if (!mustLock() || locked) return; locked = true; closeSheet(); if ($('#ask').open) $('#ask').close('n'); $('#view').innerHTML = $('#nav').innerHTML = '';
    drawLock();
  }
  function drawLock(lost) {
    const L = $('#lock'), us1 = Cloud === US && !!US, b = bioOn(); L.hidden = false;
    const f = lost ? `<input class="pw" name="c" aria-label="كود الاسترجاع" placeholder="كود الاسترجاع" autocomplete="off" style="direction:ltr"><input class="pw" name="p" type="password" aria-label="الباسورد الجديد" placeholder="باسورد جديد" autocomplete="new-password">`
      : us1 ? '<input class="pw" name="p" type="password" aria-label="الباسورد" placeholder="الباسورد" autocomplete="current-password">' : lk() ? '<input name="p" type="password" inputmode="numeric" maxlength="8" aria-label="الرقم السري" autocomplete="off">' : '';
    L.innerHTML = `<form><img src="icons/logo.png" alt="" width="84" height="84"><h1>${us1 ? 'أهلاً ' + esc(US.cfg().name) : 'أموالي مقفول'}</h1>${b && !lost ? `<button type="button" class="fp" id="fp">${ic('finger')}افتح بالبصمة</button>${f ? '<p class="mute small">أو</p>' : ''}` : ''}${f}<p id="le" class="bad" role="alert"></p>${f ? `<button class="${b && !lost ? '' : 'pri'}" id="lb">${lost ? 'غيّر الباسورد وافتح' : 'افتح'}</button>` : ''}${us1 ? `<div class="row" style="justify-content:center"><button type="button" class="txt" id="ll">${lost ? 'ارجع' : 'نسيت الباسورد؟'}</button><button type="button" class="txt" id="lx">ادخل بحساب تاني</button></div>` : ''}</form>`;
    const say = t => { const e = $('#le'); if (e) e.textContent = t; };
    const done = () => { tries = 0; locked = false; L.hidden = true; L.innerHTML = ''; if (shut || db) render(); else gate('بنجيب بياناتك...'); if (db && !shut) entry(); if (Cloud) showSync(); flush(); };
    const finger = async quiet => { if (await bioAsk()) { if (locked) done(); } else if (!quiet) say(f ? 'البصمة ما اتعرفتش. جرّب تاني، أو اكتب ' + (us1 ? 'الباسورد.' : 'الرقم السري.') : 'البصمة ما اتعرفتش. جرّب تاني.'); };
    if (b && !lost) { $('#fp').onclick = () => finger(); if (!document.hidden) finger(true); } else if ($('input', L)) $('input', L).focus();
    if (us1) { $('#ll').onclick = () => drawLock(!lost); $('#lx').onclick = () => logout(); }
    $('form', L).onsubmit = async e => {
      e.preventDefault(); const i = e.target.elements.p, x = $('#lb'); if (!i || !x || x.disabled || !i.value) return; x.disabled = true; say('');
      let good = false, wait = tries >= 4 ? 15000 : 400;
      try {
        if (lost) { const w = US.strong(i.value, US.cfg().phone); if (w) C.fail(w); const n = await us(() => US.recover(US.cfg().phone, e.target.elements.c.value, i.value), 'الكود '); if (n.id !== US.cfg().id) C.fail('الحساب ده اتصفّر. ادخل من جديد.'); US.keep(n); return inNow(); }
        good = us1 ? await US.right(i.value) : await pin(C.digits(i.value), lk().salt) === lk().h;
      } catch (er) { say(er.user ? er.message : 'حصلت مشكلة. جرّب تاني.'); x.disabled = false; return; }
      if (good) return done();
      tries++; i.value = ''; say((us1 ? 'الباسورد غلط.' : 'الرقم غلط.') + (tries >= 5 ? ' استنى شوية وجرّب تاني.' : '')); setTimeout(() => { x.disabled = false; i.focus(); }, wait);
    };
  }
  async function logout() {
    if (!locked) await Cloud.sync();
    const p = Cloud.pending();
    if (!await ask('تسجّل خروج؟', (p ? '<b class="bad">فيه تعديلات لسه ما اتحفظتش أونلاين، وهتضيع.</b> استنى لحد ما النت يرجع لو محتاجها.<br>' : '') + 'بياناتك هتتشال من الجهاز ده، وهتلاقيها لما تدخل تاني برقمك والباسورد.', 'سجّل خروج', true)) return;
    [BIO, KEY, LOCK, 'amwaly_nobio'].forEach(k => localStorage.removeItem(k)); await US.unlink(); location.reload();
  }

  /* الدخول برقم الموبايل */
  let login = { step: 'phone', phone: '' };
  /** أخطاء السيرفر بكلام مفهوم. what: إيه اللي ممكن يكون غلط */
  async function us(f, what) { try { return await f(); } catch (e) { if (e.user) throw e; if (!e.code) console.error(e); C.fail((e.code === 'pass' ? what : '') + US.say(e)); } }
  async function admin(op, x) { try { await Sheet.admin(op, x); } catch (e) { C.fail({ bad: 'محتاج تحدّث سكريبت الشيت الأول.', exists: 'الرقم ده مضاف وعامل باسورد بالفعل.', nouser: 'المستخدم ده اتحذف.' }[e.code] || Sheet.say(e)); } people = (await Sheet.admin('users')).users; }
  const codeView = c => `<p>لو نسيت الباسورد، الكود ده <b>هو الحاجة الوحيدة</b> اللي بترجّع بياناتك. اكتبه في مكان آمن، أو صوّره. مش هيظهر تاني.</p><input id="cp" readonly class="code" value="${esc(c)}" aria-label="كود الاسترجاع"><div class="act"><button type="button" data-a="copy">انسخ الكود</button></div>`;
  const hasMine = () => db && (db.txs.length || db.accounts.some(a => a.opening) || db.gams.length + db.plans.length + db.debts.length + db.bills.length + db.incomes.length);
  function showLogin() {
    const v = $('#view'), s = login.step, key = s + login.phone; if ($('#lf') && v.dataset.key === key && !login.err) return; v.dataset.key = key; $('#nav').innerHTML = '';
    const eye = '<button type="button" class="txt" data-a="leye">أظهر أو اخفي الباسورد</button>', user = `<input type="text" name="u" autocomplete="username" value="${esc(login.phone)}" hidden>`, who = `<p class="mute">${esc(login.name ? 'أهلاً ' + login.name + '، ' : '')}<bdi>${esc(login.phone ? nice(login.phone) : '')}</bdi> <button type="button" class="txt" data-a="lstep" data-s="phone">غيّر الرقم</button></p>`;
    const B = {
      phone: ['ادخل برقم موبايلك', `<label for="lp">رقم الموبايل</label><input id="lp" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="01012345678" value="${esc(login.phone ? nice(login.phone) : ls.get(PHONE) ? nice(ls.get(PHONE)) : '')}" style="direction:ltr;text-align:right">`, 'كمّل', ''],
      make: ['اعمل باسورد', `${who}${user}<label for="l1">الباسورد</label><input id="l1" class="pw" name="a" type="password" autocomplete="new-password"><small class="mute">8 حروف أو أرقام على الأقل</small><label for="l2">اكتبه تاني</label><input id="l2" class="pw" name="b" type="password" autocomplete="new-password">${eye}`, 'سجّل الباسورد', ''],
      pass: ['اكتب الباسورد', `${who}${user}<label for="l1">الباسورد</label><input id="l1" class="pw" name="a" type="password" autocomplete="current-password">${eye}`, 'ادخل', '<button type="button" class="txt" data-a="lstep" data-s="lost">نسيت الباسورد؟</button>'],
      lost: ['رجّع حسابك', `${who}${user}<label for="l0">كود الاسترجاع</label><input id="l0" name="c" autocomplete="off" placeholder="XXXXX-XXXXX-XXXXX-XXXXX" style="direction:ltr"><small class="mute">الكود اللي ظهر لك لما عملت الباسورد. لو ضاع، كلّم صاحب التطبيق يصفّر الحساب، بس بياناتك هتتمسح.</small><label for="l1">باسورد جديد</label><input id="l1" class="pw" name="a" type="password" autocomplete="new-password">${eye}`, 'غيّر الباسورد وادخل', '<button type="button" class="txt" data-a="lstep" data-s="pass">ارجع</button>'],
      code: ['احفظ كود الاسترجاع', codeView(login.code || ''), '', '<button type="button" class="pri" data-a="lgo">حفظته، كمّل</button>'],
      bio: ['تدخل بالبصمة المرة الجاية؟', '<p>بدل ما تكتب الباسورد كل مرة، افتح التطبيق على الجهاز ده ببصمتك. الباسورد هيفضل شغال برضه.</p>', '', '<button type="button" class="pri" data-a="lbio">فعّل البصمة</button><button type="button" data-a="lskip">مش دلوقتي</button>']
    }[s];
    v.innerHTML = `<form id="lf" class="login box" novalidate><img src="icons/logo.png" alt="" width="96" height="96"><h1>${B[0]}</h1>${B[1]}<p class="bad" id="lerr" role="alert">${esc(login.err || '')}</p><div class="act">${B[2] ? `<button class="pri">${B[2]}</button>` : ''}${B[3]}</div>${s === 'phone' ? '<div class="other"><button type="button" class="txt" data-a="lown">أنا صاحب التطبيق</button>' + (Native ? '' : '<button type="button" class="txt" data-a="invP">عندي دعوة جوجل</button>') + '<a href="privacy.html">الخصوصية</a></div>' : ''}</form>`; login.err = '';
    const i = $('#lf input:not([hidden]):not([readonly])'); if (i && (s !== 'phone' || !Native)) i.focus({ preventScroll: true });
  }
  async function loginGo(f) {
    const e = f.elements, b = $('.pri', f), s = login.step, err = m => { $('#lerr').textContent = m; }; if (b.disabled) return; b.disabled = true; const t = b.textContent; b.textContent = 'لحظة...'; err('');
    try {
      if (s === 'phone') {
        const phone = C.phone(e.phone.value); if (!phone) C.fail('الرقم مش صحيح. مثال: 01012345678');
        const r = await us(() => US.begin(phone), ''); login = { step: r.state === 'new' ? 'make' : 'pass', phone, name: r.name || '', salt: r.salt }; return render();
      }
      if (s === 'make') {
        const p = e.a.value, w = US.strong(p, login.phone); if (w) C.fail(w); if (p !== e.b.value) C.fail('الباسوردين مش زي بعض.');
        const r = await us(() => US.create(login.phone, p), ''); login = { ...login, step: 'code', code: r.code, linked: false };
        try { login.linked = await joinWith(r.cfg); } catch (x) { console.error(x); } if (!login.linked) login.salt = r.cfg.salt; return render();
      }
      if (s === 'lost') { const w = US.strong(e.a.value, login.phone); if (w) C.fail(w); }
      const cfg = s === 'pass' ? await us(() => US.login(login.phone, e.a.value, login.salt), 'الباسورد ') : await us(() => US.recover(login.phone, e.c.value, e.a.value), 'الكود ');
      await us(() => joinWith(cfg), ''); await afterLogin();
    } catch (x) { if (!x.user) console.error(x); err(x.user ? x.message : 'حصلت مشكلة. جرّب تاني.'); } finally { if (document.contains(b)) { b.disabled = false; b.textContent = t; } }
  }
  /** يجهّز الجهاز بالحساب. لو الحساب جديد وعلى الجهاز بيانات، نسأل تتنقل ولا لأ */
  async function joinWith(cfg) {
    const r = await US.probe(cfg); let st = null;
    if (!r.has) { st = C.blank(); if (hasMine() && await ask('تنقل البيانات اللي على الجهاز؟', 'فيه حسابات وحركات متسجلة على الجهاز ده. لو بتاعتك، هننقلها لحسابك.', 'انقلها')) st = db; }
    await US.link(cfg, st); ls.set(PHONE, cfg.phone); [KEY, GUEST, LOCK, BIO].forEach(k => localStorage.removeItem(k)); return true;
  }
  async function afterLogin() { if (await bioCan() && !ls.get('amwaly_nobio')) { login = { ...login, step: 'bio' }; render(); } else inNow(); }
  let hid = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden) hid = Date.now(); else { if (Date.now() - hid > 60000) lockNow(); if (db && !locked && !sheet.open) render(); } });

  /* رسائل بيضيفها صاحبها بنفسه: لصق أو مشاركة أو صورة */
  function addRaw(l, via) {
    let blocked = 0, added = 0, dup = 0;
    commit(s => l.forEach(x => { const m = C.addMessage(s, x.t || x, via, x.d && C.validDate(x.d) ? x.d : undefined); if (m.blocked) blocked++; else if (m.status === 'dup') dup++; else if (m.id) added++; }));
    return { blocked, added, dup };
  }
  window.onAlerts = () => { if (db && !locked && !sheet.open) render(); };
  /** صورة أو لينك ربط جاي من مشاركة أندرويد، أو ضغطة على إشعار */
  window.onNativeShare = (kind, v) => {
    if (locked || !db) { later = [kind, v]; return; }
    if (kind === 'page') return go(v);
    if ((kind === 'text' || kind === 'link') && asInvite(v)) return;
    if (kind === 'text') { go('msg'); const r = addRaw([v], 'android'); return toast(r.blocked ? 'الرسالة فيها كود تأكيد أو رقم سري، فما اتخزنتش.' : r.dup ? 'الرسالة دي موجودة قبل كده.' : 'اتقرت. راجعها وسجّلها.'); }
    if (kind === 'open') return openAlert(v);
    if (kind === 'link') { const x = Sheet.find(v); if (!x) return toast('رابط الربط ناقص. انسخه كله.'); if (Cloud) return toast('الجهاز ده مربوط بالفعل.'); return pair(x); }
    if (kind === 'image') { const b = atob(v), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); go('msg'); readShots([new Blob([a])]); }
  };
  let later = null; const flush = () => { if (later && db && !locked) { const l = later; later = null; window.onNativeShare(...l); } };
  async function pair(x) { if (await ask('تربط الجهاز ده؟', 'هنربطه بالـGoogle Sheet اللي في الرابط، وبياناتك هتتحفظ فيه. وافق بس لو الرابط ده إنت اللي عملته.', 'اربط')) try { await linkTo(x); } catch (e) { toast(e.user ? e.message : 'الربط ما نجحش.'); } }

  /** زرار الرجوع في الأندرويد: يقفل النافذة، وبعدها يرجع للرئيسية */
  window.onBack = () => { if (locked) return false; if ($('#ask').open) { $('#ask').close('n'); return true; } if (sheet.open) { closeSheet(); return true; } if (page !== 'home') { go('home'); return true; } return false; };

  /** دوسة على إشعار: نفتح المكان بتاعه على طول */
  function openAlert(v) {
    const [w, k, id, n] = String(v).split(':'); go('home');
    if (w === 'add') return ACT.new(); if (w === 'year') return C.yearDue(db) ? ACT.yearF() : null; if (w !== 'pay') return;
    const still = k === 'card' ? C.cardDues(db).some(x => x.id === id) : C.commitments(db, C.addDays(T(), 400)).concat(C.expected(db, C.addDays(T(), 400))).some(x => x.kind === k && x.id === id && x.n === Number(n));
    if (still) payForm(k, id, Number(n)); else toast('دي متأكدة قبل كده');
  }
  /** نبعت للموبايل خطة الإشعارات كل ما حاجة تتغير، وهو بيطلعها في ميعادها والتطبيق مقفول */
  let sentPlan = '', planT = 0;
  function plan() {
    if (!Native || !Native.plan || !db) return; clearTimeout(planT);
    planT = setTimeout(() => { try { const n = C.notify(db), p = JSON.stringify({ items: C.alerts(db), daily: n.daily ? { at: n.daily, title: 'سجّلت مصاريف النهارده؟', body: 'اكتب اللي صرفته أو اللي دخل لك قبل ما تنسى', open: 'add' } : null }); if (p !== sentPlan) { Native.plan(p); sentPlan = p; } } catch (e) { console.error(e); } }, 400);
  }
  function remind() {
    if (!('Notification' in window) || Notification.permission !== 'granted' || locked) return;
    const t0 = T(), l = C.alerts(db, t0).filter(x => x.at.slice(0, 10) === t0); try { if (!l.length || localStorage.getItem('amwaly_reminded') === t0) return; new Notification('مواعيدك', { body: l.map(x => `${x.title}: ${x.body}`).join('\n'), icon: 'icons/icon-192.png' }); localStorage.setItem('amwaly_reminded', t0); } catch { }
  }
  const dark = matchMedia('(prefers-color-scheme:dark)');
  function setTheme() { const t = db ? db.settings.theme : 'auto', d = t === 'light' ? 'light' : t === 'device' && !dark.matches ? 'light' : 'dark', m = $('meta[name=theme-color]'); document.documentElement.dataset.t = d; if (m) m.content = d === 'dark' ? '#0f111a' : '#f3f4f9'; }
  dark.addEventListener('change', setTheme);

  /* الأحداث */
  document.addEventListener('click', async e => {
    if (e.target === sheet) return closeSheet();
    const b = e.target.closest('[data-a]'); if (!b || locked || (!db && !['restore', 'begin', 'again', 'relink', 'gresume', 'urelog', 'unlink', 'close'].includes(b.dataset.a))) return;
    try { await ACT[b.dataset.a](b.dataset); } catch (x) { if (!x.user) console.error(x); toast(x.user ? x.message : 'حصلت مشكلة. جرّب تاني.'); }
  });
  document.addEventListener('submit', e => {
    if (e.target.id === 'lf') { e.preventDefault(); return loginGo(e.target); }
    if (e.target.id === 'quick') { e.preventDefault(); const v = e.target.q.value.trim(); v ? quick(v, true) : ACT.txF({}); }
    if (e.target.id === 'paste') {
      e.preventDefault(); const v = e.target.raw.value.trim(); if (!v) return toast('الصق نص الرسالة الأول.');
      try { const r = addRaw([v], 'paste'); $('#raw').value = ''; toast(r.blocked ? 'الرسالة فيها كود تأكيد أو رقم سري، فما اتخزنتش.' : r.dup ? 'الرسالة دي موجودة قبل كده.' : 'اتقرت. راجعها تحت.'); } catch (x) { toast(x.user ? x.message : 'مقدرناش نقرأ الرسالة.'); }
    }
  });
  document.addEventListener('input', e => { if (e.target.id === 'fq') { F.q = e.target.value; lim = 200; drawTx(); } });
  document.addEventListener('change', e => {
    const i = e.target.id, v = e.target.value;
    if (i === 'fm') { F.m = v; drawTx(); } if (i === 'fa') { F.a = v; drawTx(); } if (i === 'ft') { F.t = v; drawTx(); }
    if (i === 'rf' || i === 'rt') { R[i === 'rf' ? 'from' : 'to'] = v; render(); }
    if (i === 'sw') commit(s => { s.settings.window = v; }); if (i === 'sd' && Number(v) >= 1 && Number(v) <= 365) commit(s => { s.settings.windowDays = Math.round(Number(v)); });
    if (i === 'th') { commit(s => { s.settings.theme = v; }); setTheme(); }
    if (i === 'shot' && e.target.files.length) { const l = [...e.target.files]; e.target.value = ''; readShots(l); }
    if (i === 'file' && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ''; restoreFile(f); }
  });

  function gate(t, b) { if (locked) return; $('#nav').innerHTML = ''; $('#view').innerHTML = `<section class="hero" style="margin-top:0"><h1>أموالي</h1><p class="sub" style="margin-top:8px">${esc(t)}</p></section>${b || ''}`; }
  /** صفحة الترحيب لأي حد جاي من دعوة */
  function showHello() {
    gate(hello.from ? `${hello.from} دعاك تستخدم أموالي` : 'اتدعيت تستخدم أموالي', `<section class="sec box"><h2>أهلاً ${esc(hello.name || '')}</h2>
      <p style="margin-top:8px">تابع حساباتك ومصاريفك وأقساطك وجمعياتك، واعرف تقدر تصرف كام لحد المرتب.</p>
      <ul style="padding-inline-start:20px;margin:12px 0"><li>بياناتك بتتحفظ في شيت «أموالي» على Drive بتاعك إنت.</li><li>${hello.from ? esc(hello.from) + ' مش بيشوف' : 'محدش غيرك بيشوف'} بياناتك.</li><li>التطبيق بيوصل للملف ده بس، مش باقي ملفاتك.</li></ul>
      ${GD && GD.enabled ? '' : '<p class="warn">الدخول بجوجل لسه مش متفعّل على الموقع.</p>'}<div class="act">${GD && GD.enabled ? '<button class="pri" data-a="gjoin">ادخل بجوجل</button>' : ''}${only ? '' : '<button data-a="glocal">جرّبه من غير حساب</button>'}</div>
      <p class="mute small" style="margin-top:12px">لو فتحت اللينك من جوه واتساب أو فيسبوك والدخول ما اشتغلش، افتحه من Chrome أو Safari. <a href="privacy.html">الخصوصية</a></p></section>`);
  }
  const gateSay = (e, me) => ({ invite: 'الدعوة دي مش شغالة. اطلب لينك جديد من صاحب التطبيق.', email: `الدعوة مش للإيميل ${me}. ادخل بالإيميل اللي اتبعت لك مع الدعوة.`, key: 'الدعوات لسه مش متفعّلة عند صاحب التطبيق.', net: 'مقدرناش نتأكد من الدعوة. اتأكد من الإنترنت وجرّب تاني.' }[e.code] || 'مقدرناش نتأكد من الدعوة. جرّب تاني بعد شوية.');
  /** الموقع بدعوة: اللي مش صاحبه ولا مدعو بيشوف الصفحة دي بس */
  function showShut() {
    if (shut === 'no' && US && US.enabled) return showLogin();
    if (Cloud === US && US) return gate('صاحب التطبيق وقف الحساب ده.', `<section class="sec box"><p>لو ده بالغلط، كلّمه يرجّعه. تقدر تحفظ نسخة من بياناتك اللي على الجهاز.</p><div class="act">${db ? '<button class="pri" data-a="backup">احفظ نسخة من بياناتي</button>' : ''}<button data-a="again">جرّب تاني</button><button class="del" data-a="unlink">سجّل خروج</button></div></section>`);
    const has = db && (db.txs.length || db.accounts.some(a => a.opening));
    gate(shut === 'off' ? 'صاحب التطبيق وقف الدعوة دي.' : 'التطبيق ده بدعوة بس.', `<section class="sec box"><p>${shut === 'off' ? 'بياناتك لسه موجودة في شيت «أموالي» على Drive بتاعك، وتقدر تحفظ نسخة منها.' : 'لو عندك دعوة، افتح اللينك اللي وصلك، أو الصقه هنا.'}</p><div class="act">${shut === 'off' ? '' : '<button class="pri" data-a="invP">عندي دعوة</button>'}${has ? '<button data-a="backup">احفظ نسخة من بياناتي</button>' : ''}<button data-a="linkF">أنا صاحب التطبيق</button></div></section>`);
  }
  async function checkPass() {
    let p = null; try { p = JSON.parse(ls.get(PASS)); } catch { } if (!p) return;
    try { await Sheet.invite(p.url, p.code, GD.cfg().email); if (shut) { shut = ''; render(); } } catch (e) { if (['invite', 'email'].includes(e.code)) { shut = 'off'; closeSheet(); if (db) render(); } } // من غير نت: نسيبه يكمل
  }
  const back2 = `<div class="act"><button class="pri" data-a="again">جرّب تاني</button><button data-a="relink">غيّر الربط</button></div>`;
  ACT.again = () => location.reload();
  ACT.relink = async () => { if (await ask('تغيّر الربط؟', 'هنفصل الجهاز ده عن الشيت، وبعدها تربطه من الإعدادات. البيانات اللي في الشيت مش هتتأثر.', 'افصل')) { await Cloud.unlink(); location.reload(); } };
  ACT.begin = async () => { const b = C.blank(); await Cloud.replace(b); };
  // رابط "اربط جهاز تاني": نشيل المفتاح من شريط العنوان فوراً
  const iv = /^#invite=([\w-]+)$/.exec(location.hash), lm = /^#link=([\w-]+)$/.exec(location.hash), pm = /^#phone=(\d{8,15})$/.exec(location.hash); if (lm || iv || pm) history.replaceState(null, '', location.pathname + location.search);
  if (!Native && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => { });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  let fresh = false; try { fresh = sessionStorage.getItem(FRESH) === '1'; sessionStorage.removeItem(FRESH); } catch { }
  bioCan().then(v => { bioOk = v; if (v && page === 'set' && db && !locked && !sheet.open) render(); });
  if (Cloud) {
    setTheme(); if (US) US.onOff = () => { if (Cloud === US && shut !== 'off') { shut = 'off'; closeSheet(); if (!locked) render(); } }; if (mustLock() && !fresh) lockNow(); else gate('بنجيب بياناتك...'); if (Cloud === GD) { GD.prepare(); if (only) { if (!ls.get(PASS)) shut = 'no'; checkPass(); } }
    Cloud.start({
      onState(st) {
        if (!st) { if (!db) gate('الشيت مربوط بس لسه فاضي.', '<div class="act"><button class="pri" data-a="begin">ابدأ</button><button data-a="restore">عندي نسخة احتياطية</button><input type="file" id="file" accept=".json,application/json" hidden></div>' + back2); return; }
        const first = !db; if (!first && JSON.stringify(st) === JSON.stringify(db)) return;
        db = st; setTheme(); render(); if (first) { remind(); entry(); flush(); }
      },
      onStatus(x) { sync = x; showSync(); },
      onFail(m, k) { if (shut === 'off') return; if (!db) gate(m, k === 'auth' ? (Cloud === US ? '<div class="act"><button class="pri" data-a="urelog">ادخل</button><button data-a="unlink">سجّل خروج</button></div>' : '<div class="act"><button class="pri" data-a="gresume">كمّل بجوجل</button></div>') : Cloud === US ? '<div class="act"><button class="pri" data-a="again">جرّب تاني</button><button data-a="unlink">سجّل خروج</button></div>' : back2); else toast(m); }
    });
    if (lm || iv || pm && !(Cloud === US && US.cfg().phone === pm[1])) toast('الجهاز ده مربوط بحساب بالفعل.');
    return;
  }
  load(); setTheme();
  if (db.settings.lock) { setLk(db.settings.lock); commit(s => { s.settings.lock = null; }); }
  if (iv) { hello = C.inviteRead(iv[1]); if (hello) ls.set(GUEST, JSON.stringify(hello)); else setTimeout(() => toast('لينك الدعوة ناقص. انسخه كله من الرسالة.'), 300); }
  else try { hello = JSON.parse(localStorage.getItem(GUEST)); } catch { }
  if (Native) hello = null; else if (GD && hello) GD.prepare();
  // تطبيق الأندرويد من غير بيانات: يبدأ من صفحة الدخول
  if (only || Native && US && US.enabled && (!hasMine() || ls.get(PHONE))) shut = 'no';
  if (pm) { login.phone = pm[1]; hello = null; }
  if (mustLock() && !fresh) lockNow(); else { render(); remind(); entry(); flush(); }
  if (lm && window.Sheet) { const x = Sheet.decode(lm[1]); if (x) pair(x); else toast('رابط الربط ناقص. انسخه تاني من الجهاز الأول.'); }
})();
