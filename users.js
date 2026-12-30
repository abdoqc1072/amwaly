/* حساب برقم الموبايل والباسورد.
   الباسورد ما بيخرجش من الجهاز: بنطلع منه مفتاحين، واحد بنثبت بيه للسكريبت إننا إحنا، والتاني بيفك مفتاح البيانات.
   كل صف بيتشفر هنا قبل ما يتبعت، فصاحب الشيت بيشوف كلام متشفر بس. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'), require('./sheet.js'));
  else root.Users = factory(root.Core, root.SheetLib).live(root);
})(typeof self !== 'undefined' ? self : this, function (C, L) {
  'use strict';
  const ROUNDS = 310000, te = new TextEncoder(), td = new TextDecoder(), S = () => crypto.subtle;
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const b64 = b => { b = new Uint8Array(b); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const aes = raw => S().importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  /** الـid داخل في التشفير، فصف ما ينفعش يتحط مكان صف تاني */
  async function seal(key, text, id) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await S().encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(id) }, key, typeof text === 'string' ? te.encode(text) : text)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return b64(o); }
  async function unseal(key, s, id) { const b = un64(s); return S().decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: te.encode(id) }, key, b.subarray(12)); }
  async function derive(pass, salt) {
    const k = await S().importKey('raw', te.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']), b = await S().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salt), iterations: ROUNDS }, k, 512);
    return { kek: await aes(b.slice(0, 32)), auth: hex(b.slice(32)) };
  }
  /** كود الاسترجاع: 20 حرف من غير الحروف اللي بتتلخبط */
  const ABC = 'ABCDEFGHJKMNPQRSTVWXYZ23456789AB'.slice(0, 30);
  function newCode() { let s = ''; while (s.length < 20) { const x = crypto.getRandomValues(new Uint8Array(1))[0]; if (x < 240) s += ABC[x % 30]; } return s.match(/.{5}/g).join('-'); }
  const tidyCode = s => C.digits(String(s || '')).toUpperCase().replace(/[^A-Z0-9]/g, '');
  async function fromCode(code) { const h = async t => S().digest('SHA-256', te.encode(t + ':' + tidyCode(code))); return { rkey: await aes(await h('key')), rauth: hex(await h('auth')) }; }
  const salt = () => hex(crypto.getRandomValues(new Uint8Array(16)));

  function live(win) {
    const url = (win.AMWALY && win.AMWALY.accounts) || '', ok = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,200}\/exec$/.test(url) && !!(win.crypto && crypto.subtle);
    let keys = new Map();
    async function call(body) {
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), 45000);
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ac.signal, credentials: 'omit' });
        let j; try { j = await r.json(); } catch { throw { code: 'reply' }; }
        if (j.error) throw { ...j, code: j.error }; return j;
      } catch (e) { throw e && typeof e.code === 'string' ? e : { code: 'net' }; } finally { clearTimeout(t); }
    }
    const say = e => ({
      nouser: 'الرقم ده مش مضاف. كلّم صاحب التطبيق يضيفك.', off: 'صاحب التطبيق وقف الحساب ده.', late: 'عدّى أسبوع من غير ما تعمل باسورد. اطلب من صاحب التطبيق يفتح لك الحساب تاني.',
      pass: `مش صح.${e.left ? ` فاضل ${e.left === 1 ? 'محاولة واحدة' : e.left === 2 ? 'محاولتين' : e.left + ' محاولات'}.` : ''}`, wait: `محاولات كتير غلط. استنى ${e.mins || 15} دقيقة وجرّب تاني.`, slow: 'فيه ضغط على الدخول دلوقتي. جرّب بعد 10 دقايق.', exists: 'الرقم ده عامل باسورد قبل كده. ادخل بيه.',
      key: 'الحسابات لسه مش متفعّلة. صاحب التطبيق محتاج يحدّث سكريبت الشيت.', net: 'مقدرناش نوصل. اتأكد من الإنترنت وجرّب تاني.', busy: 'فيه ضغط دلوقتي. جرّب بعد شوية.', auth: 'محتاج تدخل تاني بالباسورد.', gone: 'صاحب التطبيق وقف الحساب ده.'
    }[e.code] || 'حصلت مشكلة في الاتصال. جرّب تاني بعد شوية.');
    const keyOf = c => { if (!keys.has(c.dek)) keys.set(c.dek, aes(un64(c.dek))); return keys.get(c.dek); };
    /** أخطاء الجلسة بلغة محرك المزامنة: auth يقف ويسأل، gone يقف خالص */
    const send = async (c, b) => { try { return await call({ ...b, phone: c.phone, token: c.token }); } catch (e) { if (e.code === 'session') throw { code: 'auth' }; if (e.code === 'off') { E.onOff && E.onOff(); throw { code: 'gone' }; } throw e; } };
    const lockRow = async (k, [id, v]) => [id, v && id !== 'root' ? await seal(k, v, id) : v];
    const E = L.engine(win, {
      name: 'amwaly_user', id: c => c.id, say, valid: c => ok && !!c && /^\w{8,40}$/.test(c.id || '') && /^\d{8,15}$/.test(c.phone || '') && !!c.token && !!c.dek && !!c.auth,
      async sync(c, b) {
        const k = await keyOf(c), r = await send(c, { op: 'usync', since: b.since, ops: await Promise.all((b.ops || []).map(o => lockRow(k, o))) });
        const docs = await Promise.all(r.docs.map(async ([id, v]) => { if (!v || id === 'root') return [id, v]; try { return [id, td.decode(await unseal(k, v, id))]; } catch { throw { code: 'server', message: 'صف ما بيتفكش' }; } }));
        return { ...r, docs };
      },
      async replace(c, b) { const k = await keyOf(c); return send(c, { op: 'ureplace', epoch: b.epoch, onlyIfEmpty: b.onlyIfEmpty, docs: await Promise.all(b.docs.map(o => lockRow(k, o))) }); },
      tables: async () => { } // مفيش جداول مقروءة: البيانات متشفرة
    });
    const cfgOf = (r, phone, dek, s, auth) => ({ id: r.id, phone, name: r.name, token: r.token, dek: b64(dek), salt: s, auth });
    E.enabled = ok;
    E.strong = (p, phone) => p.length < 8 ? 'الباسورد لازم 8 حروف أو أرقام على الأقل.' : new Set(p).size < 4 || /^(?:0?12345678\d*|password\d*|qwerty\w*)$/i.test(p) || String(phone).endsWith(C.digits(p).replace(/^0/, '')) ? 'الباسورد ده سهل يتخمّن. اختار حاجة أصعب.' : '';
    E.begin = phone => call({ op: 'ustart', phone });
    /** أول مرة: بيرجّع {cfg، code}. الكود بيتعرض مرة واحدة ومش محفوظ في أي مكان */
    E.create = async (phone, pass) => {
      const s = salt(), d = await derive(pass, s), dek = crypto.getRandomValues(new Uint8Array(32)), code = newCode(), rc = await fromCode(code);
      const r = await call({ op: 'ucreate', phone, salt: s, auth: d.auth, wrap: await seal(d.kek, dek, 'dek'), rauth: rc.rauth, rwrap: await seal(rc.rkey, dek, 'dek') });
      return { cfg: cfgOf(r, phone, dek, s, d.auth), code };
    };
    E.login = async (phone, pass, s) => { const d = await derive(pass, s), r = await call({ op: 'ulogin', phone, auth: d.auth }); return cfgOf(r, phone, new Uint8Array(await unseal(d.kek, r.wrap, 'dek')), s, d.auth); };
    E.recover = async (phone, code, pass) => {
      const rc = await fromCode(code), r0 = await call({ op: 'urecover', phone, rauth: rc.rauth }), dek = new Uint8Array(await unseal(rc.rkey, r0.rwrap, 'dek')), s = salt(), d = await derive(pass, s);
      const r = await call({ op: 'urecover', phone, rauth: rc.rauth, salt: s, auth: d.auth, wrap: await seal(d.kek, dek, 'dek') }); return cfgOf(r, phone, dek, s, d.auth);
    };
    /** فتح القفل على الجهاز، وبيشتغل من غير نت */
    E.right = async pass => { const c = E.cfg(); return (await derive(pass, c.salt)).auth === c.auth; };
    E.change = async (old, pass) => { const c = E.cfg(), o = await derive(old, c.salt), s = salt(), d = await derive(pass, s); await call({ op: 'uset', phone: c.phone, token: c.token, old: o.auth, salt: s, auth: d.auth, wrap: await seal(d.kek, un64(c.dek), 'dek') }); E.keep({ ...c, salt: s, auth: d.auth }); };
    E.recode = async old => { const c = E.cfg(), o = await derive(old, c.salt), code = newCode(), rc = await fromCode(code); await call({ op: 'uset', phone: c.phone, token: c.token, old: o.auth, rauth: rc.rauth, rwrap: await seal(rc.rkey, un64(c.dek), 'dek') }); return code; };
    const un = E.unlink; E.unlink = async () => { const c = E.cfg(); if (c) await Promise.race([call({ op: 'uout', phone: c.phone, token: c.token }).catch(() => { }), new Promise(r => setTimeout(r, 4000))]); await un(); };
    return E;
  }
  return { live, seal, unseal, derive, newCode, tidyCode };
});
