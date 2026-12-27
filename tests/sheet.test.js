const test = require('node:test'), A = require('node:assert/strict'), C = require('../core.js'), K = require('../sheet.js'), G = require('./gas-mock.js');
const T = '2026-12-27', KEY = 'k'.repeat(32);
const client = g => { const c = { docs: new Map(), rev: 0, sync(ops) { const r = g.post({ op: 'sync', key: KEY, since: c.rev, ops: ops || [] }); if (r.full) c.docs = new Map(); r.docs.forEach(([i, s]) => s ? c.docs.set(i, s) : c.docs.delete(i)); c.rev = r.rev; return r; }, st: () => K.fromDocs(c.docs) }; return c; };
const boot = () => { const g = G(KEY), s = C.blank(); A.ok(g.post({ op: 'replace', key: KEY, epoch: 'e001', docs: K.whole(s, 'e001') }).ok); return g; };
const spend = (s, a) => C.post(s, { type: 'expense', amount: a, date: T, accountId: 'cash', cat: 'food' });
test('مفتاح غلط مرفوض', () => { const g = boot(); A.equal(g.post({ op: 'sync', key: 'x' }).error, 'key'); A.equal(g.raw('{').error, 'bad'); });
test('جهازين يكتبوا مع بعض من غير ما حاجة تضيع', () => {
  const g = boot(), p = client(g), l = client(g); p.sync(); l.sync(); A.deepEqual(p.st().accounts.map(a => a.id), ['cash', 'cib', 'vf']); A.equal(p.st().categories.length, 16);
  const a = p.st(), b = l.st(); spend(a, 500); a.accounts[2].name = 'y'; spend(b, 700); b.accounts[1].name = 'x';
  p.sync(K.diff(p.docs, a)); l.sync(K.diff(l.docs, b)); p.sync();
  A.equal(C.balances(p.st()).cash, -1200); A.deepEqual(p.st().accounts.map(x => x.name).slice(1), ['x', 'y']); A.deepEqual(p.st(), l.st()); A.ok(C.check(p.st()));
});
test('إعادة إرسال نفس التعديل ما تكررهوش', () => { const g = boot(), p = client(g); p.sync(); const a = p.st(); spend(a, 500); const d = K.diff(p.docs, a); p.sync(d); p.sync(d); A.equal(p.st().txs.length, 1); A.equal(K.diff(p.docs, p.st()).length, 0); });
test('إلغاء من الجهازين يتحسب مرة', () => { const g = boot(), p = client(g), l = client(g); p.sync(); const a = p.st(), t = spend(a, 500); p.sync(K.diff(p.docs, a)); l.sync(); const x = p.st(), y = l.st(); C.reverse(x, t.id); C.reverse(y, t.id); p.sync(K.diff(p.docs, x)); l.sync(K.diff(l.docs, y)); p.sync(); A.equal(C.balances(p.st()).cash, 0); });
test('حذف يوصل للجهاز التاني', () => { const g = boot(), p = client(g), l = client(g); p.sync(); l.sync(); const a = p.st(); a.accounts.pop(); p.sync(K.diff(p.docs, a)); l.sync(); A.equal(l.st().accounts.length, 2); });
test('استبدال: القديم يتمسح وتعديل متأخر من جهاز قديم يتجاهل', () => {
  const g = boot(), p = client(g), l = client(g); p.sync(); l.sync(); const o = l.st(); spend(o, 900); const late = K.diff(l.docs, o); const n = C.blank(); spend(n, 100);
  A.ok(g.post({ op: 'replace', key: KEY, epoch: 'e002', docs: K.whole(n, 'e002') }).ok); l.sync(late); A.equal(C.balances(l.st()).cash, -100); A.ok(g.rows('_data').slice(1).every(r => r[0] === 'root' || r[0].startsWith('e002~')));
  A.equal(g.post({ op: 'replace', key: KEY, epoch: 'e003', docs: [], onlyIfEmpty: true }).error, 'exists');
});
test('الجداول المقروءة، والنص اللي شكله معادلة ما يشتغلش', () => { const g = boot(), s = C.blank(); C.post(s, { type: 'expense', amount: 12345, date: T, accountId: 'cash', desc: '=IMPORTXML("x")' }); s.gams.push({ id: 'g', name: 'ج', share: 100000, count: 10, turn: 2, first: '2026-12-01', freq: 'month' }); A.ok(g.post({ op: 'tables', key: KEY, tables: K.tables(s) }).ok); const r = g.rows('الحركات')[1]; A.equal(r[2], 123.45); A.equal(r[8], '\'=IMPORTXML("x")'); A.equal(g.rows('الجمعيات')[1][5], 10000); });
test('الدعوات: كود وإيميل، وإيقاف، من غير أي بيانات', () => {
  const g = boot(), p = client(g); p.sync(); const a = p.st(), code = C.secret(); a.invites.push({ id: 'i1', name: 'سارة', email: 'sara@gmail.com', phone: '201012345678', code, date: T }); p.sync(K.diff(p.docs, a));
  const ask = (c, e) => g.post({ op: 'invite', code: c, email: e }); A.equal(ask(C.secret(), 'sara@gmail.com').error, 'invite'); A.equal(ask(code, 'x@gmail.com').error, 'email'); A.deepEqual(ask(code, 'Sara@gmail.com'), { ok: true }); A.equal(ask('', 'sara@gmail.com').error, 'invite');
  A.ok(g.post({ op: 'joined', key: KEY }).joined.i1); A.equal(g.post({ op: 'joined' }).error, 'key'); const b = p.st(); b.invites[0].off = true; p.sync(K.diff(p.docs, b)); A.equal(ask(code, 'sara@gmail.com').error, 'invite');
});
