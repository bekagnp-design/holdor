// tests/gold/t_safe.js — a drawing error never stops or covers the game (the owner's iPhone, 2026-12-04: "draw: The index is not in the
// allowed range." every frame over the whole screen). iOS Safari throws IndexSizeError where Chrome draws nothing; the core guards the
// canvas calls that can throw that way, and a module's draw error is logged once, shown for 4 s, and the round goes on.
const { chromium } = require('playwright'); const path = require('path');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FILE = path.resolve(process.env.GOLD_HTML || path.join(__dirname, '..', '..', 'beta', 'index.html'));
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ executablePath: EXE });
  try {
    const pg = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true });
    const pageErrs = [], consoleErrs = []; pg.on('pageerror', e => pageErrs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/telegram|supabase|ERR_FAILED|Failed to load/i.test(m.text())) consoleErrs.push(m.text()); });
    await pg.route(/telegram\.org|supabase\.co/, r => r.abort());
    await pg.addInitScript(() => localStorage.setItem('hg_profile', JSON.stringify({ name: 'Beqa', country: 'GE' })));
    await pg.goto('file://' + FILE); await pg.waitForFunction(() => window.G);
    // 1) the calls Safari throws on do not throw (and draw nothing)
    const calls = await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 20; const x = c.getContext('2d'), z = document.createElement('canvas'); z.width = 0; z.height = 0; const out = {};
      const t = (k, f) => { try { f(); out[k] = 'ok'; } catch (e) { out[k] = e.name; } };
      t('arcNeg', () => { x.beginPath(); x.arc(5, 5, -3, 0, 6); x.fill(); }); t('arcNaN', () => { x.beginPath(); x.arc(5, 5, NaN, 0, 6); x.fill(); });
      t('ellipseNeg', () => { x.beginPath(); x.ellipse(5, 5, -2, 3, 0, 0, 6); x.fill(); }); t('radialNeg', () => x.createRadialGradient(0, 0, -1, 0, 0, -5));
      t('stopOut', () => x.createLinearGradient(0, 0, 9, 9).addColorStop(1.4, '#fff')); t('stopNaN', () => x.createLinearGradient(0, 0, 9, 9).addColorStop(NaN, '#fff'));
      t('draw0', () => x.drawImage(z, 0, 0)); t('drawSrc0', () => x.drawImage(c, 0, 0, 0, 5, 0, 0, 5, 5)); t('drawNaN', () => x.drawImage(c, NaN, 0));
      t('arcTo', () => { x.beginPath(); x.moveTo(0, 0); x.arcTo(5, 5, 9, 0, -4); }); return out; });
    ok(Object.values(calls).every(v => v === 'ok'), 'negative / NaN radii, out-of-range stops, 0-size images and NaN positions never throw', calls);
    // 2) a module that throws in every frame of a round: the round goes on, the error is logged once and shown for 4 s only
    await pg.evaluate(() => { G.on('draw', () => { if (G.S && !G.S.over) throw new Error('boom every frame'); }); G.beforePlay = null; G.start('thor'); });
    const t0 = await pg.evaluate(() => G.S.t); await pg.waitForTimeout(1500);
    const mid = await pg.evaluate(() => ({ t: G.S.t, err: getComputedStyle(document.getElementById('err')).display, txt: document.getElementById('err').textContent }));
    ok(mid.t > t0 + 1, 'the round keeps running while a draw hook throws', { t0, t: mid.t });
    ok(mid.err === 'block' && (mid.txt.match(/boom every frame/g) || []).length === 1, 'the error shows once (one line, not one per frame)', mid);
    await pg.waitForTimeout(3200);
    const late = await pg.evaluate(() => ({ err: getComputedStyle(document.getElementById('err')).display, t: G.S.t }));
    ok(late.err === 'none' && late.t > mid.t + 2, 'after 4 s the message is gone and the game is still going', late);
    ok(consoleErrs.filter(m => /boom every frame/.test(m)).length === 1 && !pageErrs.length, 'logged to the console exactly once, no page error', { consoleErrs: consoleErrs.slice(0, 3), pageErrs });
    // 3) after a broken frame the canvas still draws (no stuck transform / alpha)
    const px = await pg.evaluate(() => { const c = document.getElementById('c'), x = c.getContext('2d'); return { a: x.globalAlpha, op: x.globalCompositeOperation }; });
    ok(px.a === 1 && px.op === 'source-over', 'the context is reset after a broken frame', px);
    await pg.close();
  } finally { await b.close(); }
  console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
