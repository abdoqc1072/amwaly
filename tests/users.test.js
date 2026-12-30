const test = require('node:test'), A = require('node:assert/strict'), C = require('../core.js'), U = require('../users.js'), Lib = require('../sheet.js');
const KEY = 'k'.repeat(40), URLX = 'https://script.google.com/macros/s/' + 'A'.repeat(40) + '/exec', P = '201012345678';
/** جهاز وهمي: تخزين لوحده، ونفس السيرفر */
function device(G) {
  const mem = {}; global.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => delete mem[k] };
  global.fetch = async (u, o) => { G.sent.push(o.body); return { json: async () => G.raw(o.body) }; };
  return U.live({ AMWALY: { accounts: URLX }, crypto, document: { hidden: false, addEventListener() { } }, addEventListener() { } });
}
const server = () => { const G = require('./gas-mock.js')(KEY); G.sent = []; return G; };
const code = c => e => e.code === c;
test('المستخدم: إضافة، باسورد أول مرة، دخول، والبيانات متشفرة عند الأدمن', async () => {
  const G = server(), D = device(G);
  await A.rejects(D.begin(P), code('nouser')); A.equal(G.post({ op: 'userAdd', phone: P, name: 'منى' }).error, 'key'); A.ok(G.post({ op: 'userAdd', key: KEY, phone: P, name: 'منى' }).ok);
  A.deepEqual(await D.begin(P), { ok: true, state: 'new', name: 'منى' });
  const { cfg, code: rec } = await D.create(P, 'سر قوي 99'); A.match(rec, /^(\w{5}-){3}\w{5}$/); A.ok(D.valid(cfg)); await A.rejects(D.create(P, 'حد تاني 88'), code('exists'));
  const st = C.blank(); C.post(st, { type: 'expense', amount: 5000, date: C.today(), accountId: 'cash', cat: 'food', desc: 'كشري سري' });
  A.equal((await D.probe(cfg)).has, false); global.indexedDB = { open: () => { const o = {}; setTimeout(() => o.onerror && o.onerror()); return o; } }; await D.link(cfg, st);
  const name = Object.keys(G.sheets).find(n => n.startsWith('u_')), raw = JSON.stringify(G.sheets[name].R) + JSON.stringify(G.props) + G.sent.join('');
  A.ok(!raw.includes('كشري') && !raw.includes('سر قوي') && !raw.includes(rec) && !raw.includes(cfg.dek) && !JSON.stringify(G.props).includes(cfg.token)); A.ok(G.sheets[name].R.length > 5);
  const D2 = device(G), s2 = await D2.begin(P); A.equal(s2.state, 'active'); const c2 = await D2.login(P, 'سر قوي 99', s2.salt), got = await D2.probe(c2); A.equal(got.state.txs[0].desc, 'كشري سري'); A.equal(c2.dek, cfg.dek);
  A.equal(G.post({ op: 'users', key: KEY }).users[0].name, 'منى'); A.ok(!JSON.stringify(G.post({ op: 'users', key: KEY })).includes('auth'));
  A.equal(G.post({ op: 'usync', phone: P, token: 'x'.repeat(64), since: 0, ops: [] }).error, 'session'); A.equal(G.post({ op: 'constructor', phone: P }).error, 'key');
});
test('المستخدم: 5 محاولات غلط بتوقف الدخول، والاسترجاع بالكود، والإيقاف والتصفير', async () => {
  const G = server(), D = device(G); G.post({ op: 'userAdd', key: KEY, phone: P, name: 'منى' }); const { cfg, code: rec } = await D.create(P, 'first-pass-1'); global.indexedDB = { open: () => { const o = {}; setTimeout(() => o.onerror && o.onerror()); return o; } }; await D.link(cfg, C.blank());
  const { salt } = await D.begin(P); for (let i = 4; i; i--) await A.rejects(D.login(P, 'wrong-' + i, salt), e => e.code === 'pass' && e.left === i); await A.rejects(D.login(P, 'wrong', salt), code('wait')); await A.rejects(D.login(P, 'first-pass-1', salt), code('wait'));
  const u = JSON.parse(G.props['U_' + P]); u.stop = 0; G.props['U_' + P] = JSON.stringify(u);
  await A.rejects(D.recover(P, 'AAAAA-AAAAA-AAAAA-AAAAA', 'new-pass-22'), code('pass')); const r = await D.recover(P, rec.toLowerCase().replace(/-/g, ' '), 'new-pass-22'); A.equal(r.dek, cfg.dek);
  await A.rejects(D.probe(cfg), code('auth')); A.ok((await D.probe(r)).has); await A.rejects(D.login(P, 'first-pass-1', (await D.begin(P)).salt), code('pass')); A.ok(await D.login(P, 'new-pass-22', (await D.begin(P)).salt));
  G.post({ op: 'userOff', key: KEY, phone: P, off: true }); await A.rejects(D.probe(r), code('gone')); await A.rejects(D.begin(P), code('off')); G.post({ op: 'userOff', key: KEY, phone: P, off: false }); A.ok((await D.probe(r)).has);
  G.post({ op: 'userReset', key: KEY, phone: P }); A.equal((await D.begin(P)).state, 'new'); A.ok(!Object.keys(G.sheets).some(n => n.startsWith('u_'))); await A.rejects(D.probe(r), code('auth'));
  const v = JSON.parse(G.props['U_' + P]); v.until = 1; G.props['U_' + P] = JSON.stringify(v); await A.rejects(D.begin(P), code('late')); A.ok(G.post({ op: 'userAdd', key: KEY, phone: P, name: 'منى' }).ok); A.equal((await D.begin(P)).state, 'new');
});
test('الباسورد السهل مرفوض', () => { const D = device(server()); A.ok(D.strong('1234567', P) && D.strong('12345678', P) && D.strong('11111111', P) && D.strong('01012345678', P) && !D.strong('قهوة بالليل7', P)); });
