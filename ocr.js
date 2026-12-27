/* قراية الاسكرين شوت على الجهاز نفسه (Tesseract)، والصورة ما بتتبعتش لأي مكان.
   محرك العربي بيغلط في الأرقام اللي وسط الكلام، فبنقرا مرتين: مرة للعربي، ومرة للأرقام والإنجليزي، وندمجهم بالمكان. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(root); else root.Ocr = factory(root); })(typeof self !== 'undefined' ? self : this, function (win) {
  'use strict';
  const AR = /[\u0621-\u064a]/, NUMISH = /^[*xX#.,:;()\/\-+]*\d[\d.,:\/\-*]*[.,:;)]*$/, clean = s => s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  const words = d => (d.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words))).map(w => ({ t: clean(w.text), c: w.confidence, x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1 })).filter(w => w.t && w.x1 > w.x0);
  const over = (a, b) => { const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return x > 0 && y > 0 ? x * y / Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0)) : 0; };
  const median = l => l.slice().sort((a, b) => a - b)[l.length >> 1] || 0;
  /** كلمات القرايتين → رسايل: [{text, low}] */
  function compose(ara, eng) {
    // من القراية الإنجليزي ناخد الأرقام، والكلام اللاتيني الواضح
    const pick = eng.filter(w => NUMISH.test(w.t) ? w.c > 35 : /^[A-Za-z][A-Za-z0-9&.'@_:,-]*$/.test(w.t) && w.t.length > 1 && w.c > 70);
    const keep = ara.filter(a => { const hit = pick.filter(e => over(a, e) > .4); if (!hit.length) return AR.test(a.t) || /[\d٠-٩]/.test(a.t); return AR.test(a.t) && a.c > 60 && !/\d/.test(a.t) && hit.every(e => !NUMISH.test(e.t) && e.c < a.c); });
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
    const w = await win.Tesseract.createWorker('ara', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.replace(/\/$/, ''), workerBlobURL: false, logger: m => { if (m.status === 'recognizing text') progress && progress(from + m.progress / 2); } });
    try { const a = await w.recognize(img, {}, { blocks: true, text: false }); from = .5; await w.reinitialize('eng', 1); const e = await w.recognize(img, {}, { blocks: true, text: false }); return tag(compose(words(a.data), words(e.data))); } finally { w.terminate(); }
  }
  return { compose, words, useful, tag, read };
});
