// Drive وSheets مصغّرين: نفس شكل الطلبات والأخطاء، من غير نت
module.exports = () => {
  const files = [], log = []; let seq = 0;
  const err = (s, m) => ({ status: s, body: { error: { code: s, message: m } } }), okk = b => ({ status: 200, body: b || {} });
  const val = c => c && c.userEnteredValue ? c.userEnteredValue.stringValue : '';
  function handle(method, url, auth, body) {
    const email = (/^Bearer tok-(.+)$/.exec(auth || '') || [])[1]; if (!email) return err(401, 'Invalid Credentials'); const u = new URL(url), p = decodeURIComponent(u.pathname); log.push(method + ' ' + p);
    if (p === '/drive/v3/about') return okk({ user: { emailAddress: email } });
    if (p === '/drive/v3/files' && method === 'GET') { if (!/appProperties has/.test(u.searchParams.get('q'))) return err(400, 'q'); return okk({ files: files.filter(f => f.owner === email && f.props.amwaly === 'db').map(f => ({ id: f.id })) }); }
    if (p === '/drive/v3/files') { const f = { id: 'file_' + String(++seq).padStart(10, '0'), owner: email, name: body.name, props: body.appProperties, sheets: [{ sheetId: 0, title: 'Sheet1', rows: [], max: 1000 }] }; files.push(f); return okk({ id: f.id }); }
    const m = /^\/v4\/spreadsheets\/([\w-]+)(.*)$/.exec(p); if (!m) return err(404, 'nf'); const f = files.find(x => x.id === m[1] && x.owner === email); if (!f) return err(404, 'Requested entity was not found.');
    const by = i => f.sheets.find(s => s.sheetId === i), byT = t => f.sheets.find(s => s.title === t);
    if (!m[2]) return okk({ sheets: f.sheets.map(s => ({ properties: { sheetId: s.sheetId, title: s.title } })) });
    if (m[2] === ':batchUpdate') {
      const save = JSON.stringify(f.sheets);
      try { body.requests.forEach(q => { const [k, a] = Object.entries(q)[0]; const need = i => by(i) || (() => { throw 'No grid with id: ' + i; })();
        if (k === 'addSheet') { const s = a.properties; if (byT(s.title) || by(s.sheetId)) throw 'dup'; f.sheets.push({ sheetId: s.sheetId ?? 900 + ++seq, title: s.title, rows: [], max: s.gridProperties.rowCount, hidden: s.hidden }); }
        else if (k === 'deleteSheet') { need(a.sheetId); f.sheets = f.sheets.filter(s => s.sheetId !== a.sheetId); }
        else if (k === 'appendCells') { const s = need(a.sheetId); let n = s.rows.length; while (n && !(s.rows[n - 1] || []).some(x => x !== '')) n--; s.rows.length = n; a.rows.forEach(r => s.rows.push(r.values.map(val))); s.rows.forEach(r => r.forEach(x => { if (String(x).length > 50000) throw 'cell'; })); s.max = Math.max(s.max, s.rows.length); }
        else if (k === 'updateCells') { const s = need(a.start.sheetId); a.rows.forEach((r, i) => { const o = s.rows[a.start.rowIndex + i] = s.rows[a.start.rowIndex + i] || []; r.values.forEach((c, j) => o[a.start.columnIndex + j] = val(c)); }); }
        else if (k === 'deleteDimension') { const g = a.range, s = need(g.sheetId); s.rows.splice(g.startIndex, g.endIndex - g.startIndex); s.max -= g.endIndex - g.startIndex; }
        else if (k === 'repeatCell') need(a.range.sheetId); else throw 'unknown ' + k; }); if (!f.sheets.some(s => !s.hidden)) throw 'no visible'; } catch (e) { f.sheets = JSON.parse(save); return err(400, 'Invalid requests: ' + e); }
      return okk({ replies: [] });
    }
    if (m[2] === '/values:batchGet') { const out = []; for (const r of u.searchParams.getAll('ranges')) { const g = /^(.+)!([A-Z])(\d+)(?::([A-Z])(\d*))?$/.exec(r), s = byT(g[1]); if (!s) return err(400, 'Unable to parse range: ' + r); const from = +g[3]; if (from > s.max) return err(400, `Range (${r}) exceeds grid limits.`); const c0 = g[2].charCodeAt(0) - 65, c1 = g[4] ? g[4].charCodeAt(0) - 65 : c0, l = (g[4] ? s.rows.slice(from - 1) : s.rows.slice(from - 1, from)).map(x => { const y = Array.from({ length: c1 - c0 + 1 }, (_, i) => (x || [])[c0 + i] ?? ''); while (y.length && y[y.length - 1] === '') y.pop(); return y; }); while (l.length && !l[l.length - 1].length) l.pop(); out.push(l.length ? { range: r, values: l } : { range: r }); } return okk({ valueRanges: out }); }
    const nm = r => /^'(.+?)'/.exec(r)[1];
    if (m[2] === '/values:batchClear') { for (const r of body.ranges) { if (!byT(nm(r))) return err(400, 'Unable to parse range: ' + r); byT(nm(r)).rows = []; } return okk(); }
    if (m[2] === '/values:batchUpdate') { if (body.valueInputOption !== 'RAW') return err(400, 'raw'); for (const d of body.data) { const s = byT(nm(d.range)); if (!s) return err(400, 'Unable to parse range'); if (d.values.length > s.max) return err(400, 'exceeds grid limits'); s.rows = d.values; } return okk(); }
    return err(404, 'nf');
  }
  return { handle, files, log };
};
