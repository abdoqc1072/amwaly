// node --test tests/
const test = require('node:test'), A = require('node:assert/strict'), C = require('../core.js');
const T = '2026-12-27', E = x => x * 100;
const S = () => { const s = C.blank(); s.accounts[0].opening = E(1000); s.accounts[1].opening = E(9000); s.accounts[2].opening = 0; return s; };
const av = s => C.available(s, T);

test('AC-001/002/005 رصيد افتتاحي ودخل ومصروف', () => {
  const s = S(); A.equal(C.balances(s).cib, E(9000));
  C.post(s, { type: 'income', amount: E(500), date: T, accountId: 'cib' }); A.equal(C.balances(s).cib, E(9500));
  C.post(s, { type: 'expense', amount: E(200), date: T, accountId: 'cib', cat: 'food' }); A.equal(C.balances(s).cib, E(9300));
});
test('AC-003/004 المرتب المتوقع', () => {
  const s = S(), b = av(s);
  s.incomes.push({ id: 'sal', name: 'المرتب', kind: 'salary', amount: E(12000), freq: 'month', first: '2026-12-25', accountId: 'cib' });
  A.equal(av(s).total, b.total); A.equal(av(s).avail, b.avail);
  A.equal(av(s).window.salary, '2027-01-25');
  const d = { type: 'income', amount: E(12000), date: T, accountId: 'cib', cat: 'salary', link: { kind: 'income', id: 'sal', n: 0 } };
  C.post(s, d); A.throws(() => C.post(s, d)); A.equal(C.balances(s).cib, E(21000));
});
test('AC-006/015 التحويل', () => {
  const s = S(); C.post(s, { type: 'transfer', amount: E(300), fee: E(5), date: T, accountId: 'cib', toAccountId: 'vf' });
  const b = C.balances(s); A.equal(b.cib, E(8695)); A.equal(b.vf, E(300));
  const r = C.report(s); A.equal(r.income, 0); A.equal(r.expense, E(5)); A.deepEqual(r.byCat, { fees: E(5) });
});
test('AC-007/008/020 الالتزامات والمتاح', () => {
  const s = S();
  s.plans.push({ id: 'p', item: 'موبايل', installment: E(2000), count: 3, first: '2026-12-31', freq: 'month', accountId: 'cib' });
  s.gams.push({ id: 'g', name: 'جمعية', share: E(1500), count: 10, first: '2026-12-01', freq: 'month', turn: 3, paidBefore: 0, accountId: 'cash' });
  // مفيش مرتب: 30 يوم => 26 يناير: قسط 31/12 + جمعية 1/12 (متأخرة) + 1/1
  A.equal(av(s).held, E(2000 + 3000)); A.equal(av(s).items.filter(x => x.overdue).length, 1);
  const before = av(s).avail;
  C.post(s, { type: 'expense', amount: E(2000), date: T, accountId: 'cib', cat: 'installments', link: { kind: 'plan', id: 'p', n: 0 } });
  A.equal(av(s).avail, before);
  A.equal(C.dueOf(s.plans[0], 2), '2027-02-28');
  A.equal(C.gamReceive(s.gams[0]), '2027-02-01'); A.equal(C.gamTotal(s.gams[0]), E(15000));
});
test('AC-009 الرصيد السالب مسموح', () => { const s = S(); C.post(s, { type: 'expense', amount: E(5000), date: T, accountId: 'cash' }); A.equal(C.balances(s).cash, E(-4000)); });
test('AC-010..013/021 الرسائل', () => {
  const s = S(), b0 = JSON.stringify(C.balances(s));
  const m = C.addMessage(s, 'CIB: تم خصم مبلغ EGP 200.00 من بطاقتك عند CARREFOUR بتاريخ 20/12/2026 رقم العملية 998877 الرصيد المتاح EGP 9000.00', 'paste', T);
  A.equal(m.status, 'pending'); A.equal(m.amount, E(200)); A.equal(m.date, '2026-12-20'); A.equal(m.ref, '998877'); A.equal(m.merchant, 'CARREFOUR'); A.equal(m.accountId, 'cib');
  A.equal(JSON.stringify(C.balances(s)), b0);
  const t = C.approve(s, m.id, { type: 'expense', amount: m.amount, date: m.date, accountId: 'cib', cat: 'shopping' });
  A.equal(C.balances(s).cib, E(8800)); A.equal(C.report(s, { from: '2026-12-01', to: '2026-12-31' }).expense, E(200));
  A.throws(() => C.approve(s, m.id, { type: 'expense', amount: m.amount, date: m.date, accountId: 'cib' }));
  const d = C.addMessage(s, 'CIB: عملية شراء بمبلغ EGP 200.00 رقم العملية 998877', 'paste', T);
  A.equal(d.status, 'dup'); A.throws(() => C.approve(s, d.id, { type: 'expense', amount: E(200), date: T, accountId: 'cib' }));
  C.reverse(s, t.id); A.equal(C.balances(s).cib, E(9000)); A.equal(s.messages[0].status, 'pending'); A.equal(s.txs.length, 2);
});
test('AC-014 الرصيد قبل المبلغ', () => {
  A.equal(C.parseMessage('CIB: رصيدك المتاح EGP 9000.00 بعد عملية شراء بقيمة 200 جنيه', S(), T).amount, E(200));
  const m = C.parseMessage('VF-Cash: تم استلام مبلغ 150.50 جنيه من رقم 01012345678. رسوم الخدمة 1 جنيه. رصيدك الحالي 700 جنيه. رقم العملية: 0011223344', S(), T);
  A.equal(m.amount, 15050); A.equal(m.fee, 100); A.equal(m.kind, 'incoming'); A.equal(m.accountId, 'vf'); A.equal(m.ref, '0011223344');
});
test('AC-016 البيانات الحساسة', () => {
  const s = S();
  for (const x of ['CIB: رمز التحقق OTP 482913 لعملية شراء بمبلغ EGP 500.00', 'كود التأكيد الخاص بك لشراء EGP 50 هو 1234', 'Your verification code is 123456', 'الرقم السري الجديد 9981']) { A.ok(C.addMessage(s, x).blocked, x); }
  A.equal(s.messages.length, 0);
  const m = C.parseMessage('CIB: تم خصم مبلغ EGP 10 من بطاقة 4111 1111 1111 1111. لا تشارك الرقم السري مع أحد', s, T);
  A.ok(!m.text.includes('4111')||m.text.includes('****1111')); A.ok(!/4111 1111/.test(m.text)); A.equal(m.last4, '1111');
});
test('رسائل غير واضحة أو فاشلة', () => {
  const s = S();
  A.equal(C.parseMessage('CIB: لم تتم عملية شراء بمبلغ EGP 750.00 لعدم كفاية الرصيد', s, T).status, 'fix');
  const v = C.parseMessage('CIB: تم خصم مبلغ EGP 300.00 من بطاقتك عند VODAFONE EGYPT بتاريخ 05/12/2026', s, T);
  A.equal(v.source, 'cib'); A.equal(v.status, 'pending'); A.equal(v.merchant, 'VODAFONE EGYPT');
  A.equal(C.parseMessage('CIB: تم سحب مبلغ EGP 1000 من ماكينة ATM', s, T).kind, 'withdraw');
  A.equal(C.parseMessage('CIB: EGP 1000', s, T).status, 'fix');
  A.equal(C.parseMessage('CIB: تم تنفيذ تحويل لحظي بمبلغ EGP 1000 إلى حسابك', s, T).kind, 'incoming');
  A.equal(C.parseMessage('CIB: تم تنفيذ تحويل لحظي بمبلغ EGP 1000 من حسابك رقم مرجعي 123456789012', s, T).kind, 'sent');
});
test('AC-017/018/019 جمعية وديون', () => {
  const s = S();
  C.post(s, { type: 'in', amount: E(15000), date: T, accountId: 'cash', link: { kind: 'gamin', id: 'g', n: 0 } });
  s.debts.push({ id: 'd', type: 'lent', person: 'أحمد', total: E(1000), date: T, due: '2026-12-10' }, { id: 'e', type: 'owed', person: 'علي', total: E(900), date: T, due: '2026-12-10' });
  C.post(s, { type: 'in', amount: E(400), date: T, accountId: 'cash', link: { kind: 'debt', id: 'd', n: 0 } });
  C.post(s, { type: 'in', amount: E(100), date: T, accountId: 'cash', link: { kind: 'debt', id: 'd', n: 0 } });
  A.equal(C.debtLeft(s, s.debts[0]), E(500)); A.equal(C.report(s).income, 0); A.equal(C.report(s).settleIn, E(15500));
  A.ok(av(s).items.find(x => x.kind === 'debt' && x.overdue));
});
test('بطاقة ائتمان: الشراء يقلل المتاح مرة واحدة والسداد لا يغيره', () => {
  const s = S(); s.accounts.push({ id: 'cc', name: 'كريديت', type: 'credit', opening: 0, limit: E(20000), dueDay: 5 });
  const a0 = av(s); C.post(s, { type: 'expense', amount: E(700), date: T, accountId: 'cc' });
  A.equal(av(s).total, a0.total); A.equal(av(s).avail, a0.avail - E(700)); A.equal(av(s).cards[0].due, '2027-01-05');
  C.post(s, { type: 'transfer', amount: E(700), date: T, accountId: 'cib', toAccountId: 'cc' });
  A.equal(av(s).avail, a0.avail - E(700)); A.equal(av(s).cards.length, 0); A.equal(C.report(s).expense, E(700));
});
test('AC-022 نسخة احتياطية', () => {
  const s = S(); C.post(s, { type: 'expense', amount: 12345, date: T, accountId: 'cash' });
  const p = JSON.parse(JSON.stringify(C.pack(s))); A.deepEqual(C.unpack(p), s);
  p.data.txs[0].amount = 1; A.throws(() => C.unpack(p)); A.throws(() => C.unpack({}));
});
test('AC-023 تعديل يحافظ على الأثر', () => {
  const s = S(), t = C.post(s, { type: 'expense', amount: E(50), date: T, accountId: 'cash', link: { kind: 'bill', id: 'b', n: 0 } });
  C.amend(s, t.id, { type: 'expense', amount: E(70), date: T, accountId: 'cash' });
  A.equal(s.txs.length, 3); A.equal(C.balances(s).cash, E(930)); A.equal(C.report(s).expense, E(70)); A.ok(s.audit.length >= 3); A.equal(s.txs[2].link.id, 'b');
});
test('تسجيل بالكلام', () => {
  const s = S(), q = x => C.parseQuick(x, s, T);
  let r = q('صرفت 50 جنيه مواصلات من الكاش'); A.equal(r.length, 1); A.deepEqual([r[0].type, r[0].amount, r[0].cat, r[0].accountId, r[0].desc], ['expense', 5000, 'transport', 'cash', 'مواصلات']);
  r = q('خمسين جنيه كشري وعشرين مواصلات'); A.deepEqual(r.map(x => [x.amount, x.cat]), [[5000, 'food'], [2000, 'transport']]);
  r = q('دفعت مية وعشرين فاتورة النت من CIB امبارح'); A.deepEqual([r[0].amount, r[0].cat, r[0].accountId, r[0].date], [12000, 'bills', 'cib', '2026-12-26']);
  r = q('قبضت المرتب 12000 على CIB'); A.deepEqual([r[0].type, r[0].amount, r[0].cat, r[0].accountId], ['income', E(12000), 'salary', 'cib']);
  r = q('حولت 500 من CIB لفودافون كاش'); A.deepEqual([r[0].type, r[0].accountId, r[0].toAccountId], ['transfer', 'cib', 'vf']);
  r = q('سحبت الف جنيه من CIB'); A.deepEqual([r[0].type, r[0].amount, r[0].accountId, r[0].toAccountId], ['transfer', E(1000), 'cib', 'cash']);
  A.equal(q('اشتريت هدوم بألف وخمسمية')[0]?.amount ?? 0, E(1500));
  A.equal(q('تلات تلاف ايجار')[0].amount, E(3000)); A.equal(q('صرفت ٧٥٫٥ على القهوة')[0].amount, 7550);
  A.deepEqual(q('جبت خضار ب 80 وفراخ ب 210').map(x => [x.amount, x.desc]), [[8000, 'خضار'], [21000, 'فراخ']]);
  A.equal(q('دفعت 90 فاتورة')[0].desc, 'فاتورة');
  A.equal(q('كلام من غير رقم').length, 0);
});
test('نقل بيانات النسخة القديمة', () => {
  const s = C.unpack({ income: [{ id: 'a', kind: 'مرتب', amount: 100, date: '2026-12-01' }], expenses: [{ id: 'b', title: 'x', category: 'صحة', amount: 30.5, date: '20/12/2026' }], groups: [{ id: 'g', name: 'ج', total: 1000, installment: 100, payDay: 31, receiveDate: '2027-05-01', startDate: '2026-11-05', count: 10, paid: 2 }], debts: [{ id: 'd', type: 'owed', person: 'p', total: 50, paid: 20, date: '2026-12-01', dueDate: '' }], settings: { salaryDay: '25', salaryAmount: '9000' } });
  A.ok(C.check(s)); A.equal(C.balances(s).cash, 0); A.equal(C.report(s, { from: '2026-12-01', to: '2026-12-31' }).expense, 3050);
  A.equal(s.gams[0].first, '2026-11-30'); A.equal(C.debtLeft(s, s.debts[0]), 3000); A.equal(s.incomes.length, 1);
});
test('تواريخ', () => { A.equal(C.addMonths('2026-01-31', 1), '2026-02-28'); A.equal(C.addMonths('2026-12-15', 1), '2027-01-15'); A.equal(C.nextDay(31, '2026-02-10'), '2026-02-28'); A.equal(C.nextDay(5, '2026-12-27'), '2027-01-05'); });

const REAL = ['يرجى العلم انه تم تنفيذ تحويل لحظي بمبلغ 19333.00 جم إلى حسابك المنتهي بـ ********7735 من فلان علان ح برقم مرجعي 8b8450da بتاريخ 2026-12-07 00:06 للمزيد، برجاء الاتصال بـ 19666', 'تم خصم مبلغ EGP 250.00 من بطاقة الخصم المباشر المنتهية بـ **6939 عند VODAFONE EGYPT في 07/12/26 20:59 ، الرصيد المتاح EGP 22662.24', 'يرجى العلم انه تم تنفيذ تحويل لحظي بمبلغ 1000.00 جم من حسابك المنتهي بـ ********7735 برقم مرجعي 408e7240 بتاريخ 2026-12-07 22:52 للمزيد، برجاء الاتصال بـ 19666', 'تم سحب مبلغ EGP 4000.00 من بطاقة الخصم المباشر المنتهية بـ **6939 من AAIB في 07/12/26 23:15 ، الرصيد المتاح EGP 17656.24'];
test('رسايل CIB الحقيقية: آخر 4 أرقام بتميّز الكارت من الحساب', () => {
  const s = S(), l = REAL.map(x => C.addMessage(s, x, 'paste', T)); A.deepEqual(l.map(m => [m.amount / 100, m.kind, m.date, m.last4, m.plastic]), [[19333, 'incoming', '2026-12-07', '7735', false], [250, 'purchase', '2026-12-07', '6939', true], [1000, 'sent', '2026-12-07', '7735', false], [4000, 'withdraw', '2026-12-07', '6939', true]]); A.ok(l.every(m => m.flags.includes('tail')));
  const k = C.learn(s, l[1], 'cib'); A.equal(s.cards.length, 1); A.equal(C.learn(s, l[2], 'cib'), null); A.equal(s.accounts[1].last4, '7735'); A.equal(C.learn(s, l[3], 'cib'), null); A.equal(s.cards.length, 1);
  const p = REAL.map(x => C.parseMessage(x, s, T)); A.deepEqual(p.map(m => [m.accountId, m.cardId]), [['cib', ''], ['cib', k], ['cib', ''], ['cib', k]]); A.ok(p.every(m => m.status === 'pending'));
  s.cards.push({ id: 'c2', name: 'كارت تاني', last4: '1234', accountId: 'cib' }); A.equal(C.parseMessage(REAL[1].replace('6939', '1234'), s, T).cardId, 'c2'); A.equal(C.parseMessage(REAL[1].replace('**6939', '69390'), s, T).cardId, k);
  C.approve(s, l[1].id, { type: 'expense', amount: 25000, date: T, accountId: 'cib', cardId: k }); A.equal(l[1].text, ''); A.deepEqual(C.report(s).byCard, { [k]: 25000 }); C.reject(s, l[0].id); A.ok(!JSON.stringify(s).includes('فلان')); A.equal(C.addMessage(s, REAL[1], 'paste', T).status, 'dup');
});
test('الأرقام الطويلة ما بتتخزنش كاملة', () => { const m = C.parseMessage('VF-Cash: تم استلام مبلغ 150 جنيه من رقم 01012345678. رقم العملية: 001122334455', S(), T); A.ok(!m.text.includes('01012345678') && m.text.includes('****5678') && m.text.includes('001122334455')); });
test('نفس العملية من صورة ومن رسالة ما بتتسجلش مرتين، والرقم اللي مش واضح بيتسأل عنه', () => {
  const s = S(); C.addMessage(s, REAL[2], 'paste', T); const d = C.addMessage(s, REAL[2].replace('408e7240', '40867240'), 'shot', T); A.equal(d.status, 'dup'); A.equal(d.text, '');
  A.notEqual(C.addMessage(s, REAL[2].replace('22:52', '22:53').replace('408e7240', '508e7240'), 'shot', T).status, 'dup'); A.notEqual(C.addMessage(s, REAL[1], 'paste', T).status, 'dup'); A.notEqual(C.addMessage(s, REAL[1].replace('**6939', '**1111'), 'shot', T).status, 'dup');
  const m = C.parseMessage(REAL[0].replace('********7735', ''), s, T); A.ok(m.flags.includes('notail') && m.status === 'fix');
});
test('قفل السنة: الأرصدة الجديدة بتبدأ، والقديمة محفوظة ومقفولة، والفتح بيرجّع كل حاجة', () => {
  const s = C.blank(), N = '2027-01-03'; s.accounts.forEach(a => a.openDate = '2026-05-01'); s.accounts[1].opening = 500000; s.accounts.push({ id: 'cr', name: 'كريدت', type: 'credit', opening: 0, openDate: '2026-05-01', limit: 2000000, dueDay: 10 });
  s.gams.push({ id: 'g', name: 'جمعية', share: 1000, count: 10, turn: 9, first: '2026-11-05', freq: 'month', every: 1, accountId: 'cash' });
  const old = C.post(s, { type: 'expense', amount: 100000, date: '2026-12-20', accountId: 'cib', cat: 'food' }); C.post(s, { type: 'out', amount: 1000, date: '2026-11-05', accountId: 'cash', link: { kind: 'gam', id: 'g', n: 0 } });
  A.equal(C.yearDue(s, '2026-12-27'), 0); A.equal(C.yearDue(s, N), 2026); A.throws(() => C.closeYear(s, 2025, {}, N));
  C.post(s, { type: 'expense', amount: 5000, date: '2027-01-02', accountId: 'cib', cat: 'food' });
  const before = C.balances(s); C.closeYear(s, 2026, { cash: 25000, cib: 380000, vf: 0, cr: -70000 }, N);
  A.deepEqual(C.balances(s), { cash: 25000, cib: 380000, vf: 0, cr: -70000 }); A.equal(C.yearDue(s, N), 0); A.equal(C.closedTo(s), '2026-12-31');
  A.equal(C.balancesAt(s, '2026-12-31').cib, 400000); const r = C.report(s, { from: '2027-01-01', to: '2027-12-31' }); A.deepEqual([r.income, r.expense, r.settleIn, r.settleOut, r.fix], [0, 5000, 0, 0, 25000 + 1000 - 15000 - 70000]);
  A.throws(() => C.reverse(s, old.id), /مقفولة/); A.throws(() => C.amend(s, old.id, { type: 'expense', amount: 1, date: N, accountId: 'cib' }), /مقفولة/); A.throws(() => C.post(s, { type: 'expense', amount: 1, date: '2026-12-31', accountId: 'cib' }), /مقفولة/); A.ok(C.live(old));
  A.deepEqual(C.commitments(s, '2027-01-10', N).map(x => [x.n, x.overdue]), [[1, true], [2, false]]);
  A.ok(C.check(C.unpack(C.pack(s)))); const two = C.clone(s), y = two.txs.find(t => t.link && t.link.kind === 'yopen' && t.accountId === 'cib'); two.txs.push({ ...C.clone(y), id: 'zz', createdAt: '2099' }); C.heal(two); A.deepEqual(C.balances(two), C.balances(s));
  C.reopenYear(s, 2026); A.deepEqual(C.balances(s), before); C.reverse(s, old.id); A.equal(C.yearDue(s, N), 2026); A.equal(C.report(s, {}).fix, 0);
});
test('الإشعارات: قبل الميعاد بالأيام اللي اخترتها، ويومه للتأكيد، وبتقف بعد التأكيد', () => {
  const s = C.blank(), t0 = '2026-12-27'; s.accounts.push({ id: 'cr', name: 'فيزا', type: 'credit', opening: -90000, openDate: t0, limit: 100000, dueDay: 5, remind: 3 });
  s.incomes.push({ id: 'i', name: 'المرتب', kind: 'salary', amount: 1500000, first: '2026-12-28', freq: 'month', every: 1, accountId: 'cib' }); s.plans.push({ id: 'p', item: 'موبايل', installment: 50000, count: 3, first: '2026-12-31', freq: 'month', every: 1, accountId: 'cash' });
  s.settings.notify = { before: 2, at: '09:30' }; const l = C.alerts(s, t0), at = o => l.filter(x => x.open === o).map(x => x.at);
  A.deepEqual(at('pay:income:i:0'), ['2026-12-28T09:30', '2026-12-29T09:30', '2026-12-31T09:30']); A.deepEqual(at('pay:plan:p:0'), ['2026-12-29T09:30', '2026-12-31T09:30', '2027-01-01T09:30', '2027-01-03T09:30']); A.deepEqual(at('pay:card:cr:0'), ['2027-01-02T09:30', '2027-01-05T09:30']); A.deepEqual(at('year'), ['2027-01-01T09:30']);
  A.equal(l.find(x => x.open === 'pay:card:cr:0').title, 'سداد فيزا بعد 3 أيام'); A.equal(C.notify(s).daily, '21:00');
  C.post(s, { type: 'income', amount: 1500000, date: '2026-12-28', accountId: 'cib', link: { kind: 'income', id: 'i', n: 0 } }); A.ok(!C.alerts(s, t0).some(x => x.open === 'pay:income:i:0'));
});
test('إكسل: الأرصدة بتقفل صح', () => {
  const X = require('../excel.js'), s = S(); C.post(s, { type: 'income', amount: 70000, fee: 100, date: T, accountId: 'cib', cat: 'salary' }); C.post(s, { type: 'expense', amount: 3000, fee: 50, date: T, accountId: 'cash', cat: 'food', desc: '=HYPERLINK("x")' });
  C.movement(s, T.slice(0, 7) + '-01', T).forEach(x => A.equal(x.open + x.in - x.out, x.close)); const b = X.file(s, T.slice(0, 7), T), t = new TextDecoder().decode(b); A.equal(b[0], 0x50); A.ok(t.includes('=HYPERLINK(&quot;x&quot;)</t>') && !t.includes('<f>=') && !t.includes('<f>HYPER'));
});
