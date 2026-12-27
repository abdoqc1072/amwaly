/* قراية الاسكرين شوت على الجهاز نفسه (Tesseract)، والصورة ما بتتبعتش لأي مكان.
   محرك العربي بيغلط في الأرقام اللي وسط الكلام، فبنقرا مرتين: مرة للعربي، ومرة للأرقام والإنجليزي، وندمجهم بالمكان. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(root); else root.Ocr = factory(root); })(typeof self !== 'undefined' ? self : this, function (win) {
  'use strict';
  const AR = /[\u0621-\u064a]/, NUMISH = /^[*xX#.,:;()\/\-+]*\d[\d.,:\/\-*]*[.,:;)]*$/, HEX = /^(?=.*\d)(?=.*[a-f])[0-9a-f]{6,16}$/, clean = s => s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  const words = d => (d.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words))).map(w => ({ t: clean(w.text), c: w.confidence, x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1 })).filter(w => w.t && w.x1 > w.x0);
  const over = (a, b) => { const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return x > 0 && y > 0 ? x * y / Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0)) : 0; };
  const median = l => l.slice().sort((a, b) => a - b)[l.length >> 1] || 0;
  /** كلمات القرايتين → رسايل: [{text, low}] */
  function compose(ara, eng) {
    // من القراية الإنجليزي ناخد الأرقام، والكلام اللاتيني الواضح
    const pick = eng.filter(w => NUMISH.test(w.t) || HEX.test(w.t) ? w.c > 35 : /^[A-Za-z][A-Za-z0-9&.'@_:,-]*$/.test(w.t) && w.t.length > 1 && w.c > 70);
    const keep = ara.filter(a => { const hit = pick.filter(e => over(a, e) > .4); if (!hit.length) return AR.test(a.t) || /[\d٠-٩]/.test(a.t); return AR.test(a.t) && a.c > 60 && !/\d/.test(a.t) && hit.every(e => !NUMISH.test(e.t) && !HEX.test(e.t) && e.c < a.c); });
    const all = pick.filter(e => !keep.some(a => AR.test(a.t) && over(a, e) > .4)).concat(keep); if (!all.length) return [];
    const h = median(all.filter(w => AR.test(w.t) || w.t.length > 2).map(w => w.y1 - w.y0)) || 20, lines = [];
    all.sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1)).forEach(w => { const m = (w.y0 + w.y1) / 2, l = lines.find(q => Math.abs(q.m - m) < h * .6); if (l) { l.w.push(w); l.m = l.w.reduce((s, x) => s + (x.y0 + x.y1) / 2, 0) / l.w.length; } else lines.push({ m, w: [w] }); });
    lines.sort((a, b) => a.m - b.m);
    const step = median(lines.slice(1).map((l, i) => l.m - lines[i].m)), out = [];
    lines.forEach((l, i) => {
      const rtl = l.w.some(w => AR.test(w.t)); l.w.sort((a, b) => rtl ? b.x1 - a.x1 : a.x0 - b.x0);
      // جوه السطر العربي، الكلام اللاتيني المتتابع بيتقري من الشمال لليمين
      const o = []; for (let k = 0; k < l.w.length;) { let j = k; while (rtl && j < l.w.length && /[A-Za-z]/.test(l.w[j].t)) j++; if (j > k + 1) { o.push(...l.w.slice(k, j).reverse()); k = j; } else o.push(l.w[k++]); }
      const gap = i && l.m - lines[i - 1].m > Math.max(step * 1.45, h * 2.4); if (!i || gap) out.push([]);
      out[out.length - 1].push(...o);
    });
    return out.map(w => ({ text: w.map(x => x.t).join(' ').replace(/\s+([.,،])/g, '$1'), low: w.some(x => /\d/.test(x.t) && x.c < 70) }));
  }
  /** الأماكن اللي محتاجة قراية تانية لوحدها: آخر 4 أرقام بعد "المنتهي بـ". كل مكان بكذا احتمال بالترتيب */
  function spots(ara) {
    const out = [], wide = Math.max(0, ...ara.filter(w => w.c > 60).map(w => w.x1));
    ara.filter(q => q.c > 50 && /منتهي/.test(q.t)).forEach(q => {
      const h = q.y1 - q.y0, m = (q.y0 + q.y1) / 2, at = y => ara.filter(w => Math.abs((w.y0 + w.y1) / 2 - y) < h * .6), sure = w => w.c > 60 && /^[\u0621-\u064a]{2,}[.،]?$/.test(w.t);
      const here = at(m), ba = here.find(w => /^ب[ـ]?$/.test(w.t) && w.x1 <= q.x0 && q.x0 - w.x1 < h * 1.5), edge = (ba || q).x0 - 2, left = Math.min(...ara.filter(w => sure(w) && Math.abs((w.y0 + w.y1) / 2 - m) < h * 5).map(w => w.x0));
      const x0 = Math.max(left - h * .3, ...here.filter(w => sure(w) && w.x1 < edge).map(w => w.x1 + 2)), tries = [];
      // نفس السطر، وبعده أول السطر اللي تحت. ولو النجوم كتير بتلخبط القراية، ناخد حتة الأرقام بس
      const add = (a, b, y) => { const box = (l, r) => tries.push({ x0: Math.max(0, Math.round(l)), x1: Math.round(r), y0: Math.max(0, Math.round(y - h * .62)), y1: Math.round(y + h * .62) }); box(a, b); if (b - a > h * 3) [2.5, 2.8].forEach(k => { box(a, a + h * k); box(b - h * k, b); }); };
      if (edge - x0 > h * 2.2) add(x0, edge, m);
      const next = ara.filter(w => (w.y0 + w.y1) / 2 > m + h * .7 && (w.y0 + w.y1) / 2 < m + h * 2.2).map(w => (w.y0 + w.y1) / 2);
      if (next.length && edge - x0 < h * 3.4) { const y = median(next), x1 = wide + h * .2; add(Math.max(x1 - h * 9, ...at(y).filter(sure).map(w => w.x1 + 2).filter(x => x < x1 - h * 2.2)), x1, y); }
      if (tries.length) out.push(tries);
    });
    return out;
  }
  /** أربع أرقام بالظبط، أو '' لو مش واضحة (نسأل أحسن ما نخمّن) */
  const settle = text => { const l = clean(text || '').split(/[^\d]+/).filter(x => x.length === 4); return l.length === 1 ? l[0] : ''; };
  /** نحط القراية التانية مكان أي حاجة اتقرت في نفس المكان */
  function patch(ara, eng, got) {
    got.filter(g => g.text).forEach(g => { const inside = w => { const x = (w.x0 + w.x1) / 2, y = (w.y0 + w.y1) / 2; return x > g.x0 && x < g.x1 && y > g.y0 && y < g.y1; }; ara = ara.filter(w => !inside(w)); eng = eng.filter(w => !inside(w)).concat({ t: '**' + g.text, c: g.c, x0: g.x0, x1: g.x1, y0: g.y0 + 4, y1: g.y1 - 4 }); });
    return [ara, eng];
  }
  /** المحرك → رسايل. `w` عامل Tesseract شغال عربي */
  async function run(w, img, step) {
    const a = words((await w.recognize(img, {}, { blocks: true, text: false })).data); step && step(); await w.reinitialize('eng', 1); const e = words((await w.recognize(img, {}, { blocks: true, text: false })).data), got = [];
    await w.setParameters({ tessedit_char_whitelist: '0123456789*', tessedit_pageseg_mode: '7' });
    for (const tries of spots(a).slice(0, 40)) for (const s of tries) { const r = (await w.recognize(img, { rectangle: { left: s.x0, top: s.y0, width: s.x1 - s.x0, height: s.y1 - s.y0 } })).data, text = settle(r.text); got.push({ ...s, raw: r.text, text: r.confidence > 45 ? text : '', c: r.confidence }); if (got[got.length - 1].text) break; }
    const out = tag(compose(...patch(a, e, got))); out.spots = got; return out;
  }
  /** نسيب الرسايل اللي فيها مبلغ بس، ونرمي اسم المرسل والساعة وأزرار الشاشة */
  const useful = l => { const r = l.filter(m => /\d/.test(m.text) && /egp|le\b|جني|ج\.?م|مبلغ|بقيم|رصيد|خصم|شراء|تحويل|استلام|سحب|charged|debited|credited|balance/i.test(m.text) && m.text.length > 15); return r.length ? r : l.filter(m => m.text.length > 25); };

  /** تجهيز الصورة: تكبير الصغير، وعكس ألوان الوضع الغامق */
  async function canvas(file) {
    const b = await win.createImageBitmap(file), k = Math.min(3, Math.max(.4, 1170 / b.width)), c = win.document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.min(9000, Math.round(b.height * k));
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, b.width * k, b.height * k); b.close();
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data; let s = 0; for (let i = 0; i < p.length; i += 4) { p[i] = p[i + 1] = p[i + 2] = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11; s += p[i]; }
    if (s / (p.length / 4) < 115) for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 255 - p[i];
    g.putImageData(d, 0, 0); return c;
  }
  let lib = null; const load = () => lib = lib || new Promise((res, rej) => { const s = win.document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = res; s.onerror = () => { lib = null; rej(new Error('load')); }; win.document.head.append(s); });
  /** اسم البنك المكتوب فوق في شاشة الرسايل */
  const sender = l => { const h = l.find(m => m.text.length < 40 && /\bcib\b|vf-?\s?cash|vodafone|فودافون/i.test(m.text)); return !h ? '' : /cib/i.test(h.text) ? 'CIB' : 'VF-Cash'; };
  const tag = l => { const s = sender(l); return useful(l).map(m => s && !/\bcib\b|vf-?\s?cash|vodafone cash|فودافون كاش/i.test(m.text) ? { ...m, text: s + ': ' + m.text } : m); };
  async function read(file, progress) {
    await load(); const base = new URL('ocr/', win.location.href).href, img = await canvas(file); let from = 0;
    const w = await win.Tesseract.createWorker('ara', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.replace(/\/$/, ''), workerBlobURL: false, logger: m => { if (m.status === 'recognizing text') progress && progress(Math.min(1, from + m.progress / 2)); } });
    try { return await run(w, img, () => { from = .5; }); } finally { w.terminate(); }
  }
  return { compose, words, useful, tag, spots, settle, patch, run, read };
});
