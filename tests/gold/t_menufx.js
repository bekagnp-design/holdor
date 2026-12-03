// tests/gold/t_menufx.js — 12_menufx.js: light and motion on the menu pages. The decor never takes a tap, never moves a layout
// box (every box of the core pages is the same with the module's CSS switched off), never adds a scroll at 6 window sizes;
// the dust loop runs only while a bare menu page shows (stops under a sheet, in a round, hidden); the tab light follows the page;
// a hero change spins the medallion in ≤ 350 ms; the end screen counts the gold up to the exact number and bursts coins for a
// top-3 finish behind the text; prefers-reduced-motion keeps the light and stops every infinite motion. No page errors.
const { chromium } = require('playwright'); const path = require('path');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FILE = path.resolve(process.env.GOLD_HTML || path.join(__dirname, '..', '..', 'beta', 'index.html'));
const SHOTS = path.join(__dirname, '..', '..', '.shots');
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); if (!c) fails++; };
const prep = async (b, w, h, o = {}) => {
  const pg = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2, reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/telegram|ERR_FAILED/i.test(m.text())) errs.push(m.text()); });
  await pg.route(/telegram\.org/, r => r.abort());
  await pg.goto('file://' + FILE); await pg.waitForFunction(() => window.G && G.menufx);
  await pg.evaluate(() => { if (G.setDayGod) G.setDayGod('none'); G.beforePlay = null; try { localStorage.setItem('hg_profile', JSON.stringify({ name: 'Tester', country: 'GE' })); } catch (e) {} });
  await pg.waitForTimeout(500); pg.errs = errs; return pg;
};
/* every core box and scroll, with the module's CSS on and off (animations finished) */
const BOXES = () => { const ids = ['play', 'tabPlay', 'tabOnline', 'tabMe', 'stCv', 'stPrev', 'stNext', 'stName', 'gods', 'gdesc', 'best', 'onPlay', 'onCv', 'meList', 'helpOk', 'hCv', 'hCap', 'again', 'eRank', 'eGold', 'eLines', 'endLinks', 'titleLinks'];
  const one = () => { const o = {}; for (const id of ids) { const e = document.getElementById(id); if (!e || !e.offsetParent) continue; const r = e.getBoundingClientRect(); o[id] = [r.left, r.top, r.width, r.height].map(Math.round).join(','); }
    for (const s of document.querySelectorAll('.scr.on')) o['scroll_' + s.id] = s.scrollHeight - s.clientHeight; return o; };
  for (const a of document.getAnimations()) try { a.finish(); } catch (e) { a.cancel(); }   // infinite ones throw: cancel them
  const st = document.getElementById('mfxCss'), bc = document.getElementById('mfxBurst'); const on = one(); st.disabled = true; const bd = bc.style.display; bc.style.display = 'none'; const off = one(); st.disabled = false; bc.style.display = bd;
  const diff = Object.keys(off).filter(k => on[k] !== off[k]).map(k => k + ': ' + on[k] + ' vs ' + off[k]); return { diff, n: Object.keys(off).length }; };
(async () => {
  const b = await chromium.launch({ executablePath: EXE });
  /* -- 390x844: the home page -- */
  {
    const pg = await prep(b, 390, 844);
    const s0 = await pg.evaluate(() => { const bg = document.getElementById('mfxBg'), cs = getComputedStyle(bg), p = document.getElementById('play').getBoundingClientRect(), t = document.getElementById('tabPlay').getBoundingClientRect(), c = document.getElementById('stCv').getBoundingClientRect();
      const hit = (r, id) => { const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !!e.closest('#' + id); };
      return { on: G.menufx.on, vis: cs.display, pe: cs.pointerEvents, z: +cs.zIndex, hitPlay: hit(p, 'play'), hitTab: hit(t, 'tabPlay'), hitCv: hit(c, 'stCv'), motes: G.menufx.motes(), tabAnim: getComputedStyle(document.getElementById('tabPlay')).animationName,
        decorPE: [...document.querySelectorAll('#mfxBg, #mfxBg *, #mfxBurst')].every(e => getComputedStyle(e).pointerEvents === 'none'), pseudo: ['::before', '::after'].map(p2 => getComputedStyle(document.getElementById('play'), p2).pointerEvents) }; });
    ok(s0.on && s0.vis === 'block' && s0.pe === 'none' && s0.z < 10 && s0.decorPE && s0.pseudo.every(x => x === 'none'), 'the light layer shows under the home page and takes no tap (pointer-events:none on every decor)', s0);
    const c0 = await pg.evaluate(() => ({ c: getComputedStyle(document.getElementById('c')).visibility, tight: G.menufx.tight, rays: getComputedStyle(document.getElementById('mfxRays')).backgroundImage.slice(0, 24) }));
    ok(c0.c === 'hidden' && !c0.tight && /conic/.test(c0.rays), 'home: the frozen game canvas is hidden under the light; PLAY clear of the disc glow; CSS rays', c0);
    ok(s0.hitPlay && s0.hitTab && s0.hitCv && s0.tabAnim === 'none' && s0.motes >= 14 && s0.motes <= 28, 'a tap at PLAY, the Play disc and the medallion lands on them; the disc has no repaint animation; 14-28 motes', s0);
    await pg.waitForTimeout(600); const f1 = await pg.evaluate(() => ({ r: G.menufx.running, f: G.menufx.frames }));
    ok(f1.r && f1.f > 5, 'the dust loop runs on the bare home page (≈ 24 fps)', f1);
    await pg.screenshot({ path: path.join(SHOTS, 'mfx_title_390.png') });
    /* a hero change: the medallion spins in, done in ≤ 350 ms; PLAY answers at once */
    const g0 = await pg.evaluate(() => G.god); await pg.locator('#stNext').tap();
    const sp = await pg.evaluate(() => { const a = document.getElementById('stCv').getAnimations(); return { god: G.god, n: a.length, dur: a.map(x => x.effect.getTiming().duration) }; });
    ok(sp.god !== g0 && sp.n >= 1 && sp.dur.every(d => d <= 350), 'a tap on › changes the hero and the medallion spins in (≤ 350 ms)', sp);
    /* the tab light follows the page */
    await pg.locator('#tabOnline').tap(); await pg.waitForTimeout(450);
    const tl = await pg.evaluate(() => { const tb = document.getElementById('titleLinks'), r = document.getElementById('tabOnline').getBoundingClientRect(), rt = tb.getBoundingClientRect(); return { io: tb.style.getPropertyValue('--mfx-io'), ix: parseFloat(tb.style.getPropertyValue('--mfx-ix')), want: r.left + r.width / 2 - rt.left, cur: G.menufx.curTab(), on: G.menufx.on, run: G.menufx.running }; });
    ok(tl.io === '1' && Math.abs(tl.ix - tl.want) < 2 && tl.cur === 'tabOnline' && tl.on && tl.run, 'Online: the tab light slides under 🌐 and the light layer stays', tl);
    await pg.screenshot({ path: path.join(SHOTS, 'mfx_online_390.png') });
    await pg.locator('#tabMe').tap(); await pg.waitForTimeout(450);
    const tm = await pg.evaluate(() => ({ cur: G.menufx.curTab(), io: document.getElementById('titleLinks').style.getPropertyValue('--mfx-io') }));
    ok(tm.cur === 'tabMe' && tm.io === '1', 'Me: the light moves to 👤', tm);
    await pg.locator('#meX').tap(); await pg.waitForTimeout(300);
    const th = await pg.evaluate(() => ({ cur: G.menufx.curTab(), io: document.getElementById('titleLinks').style.getPropertyValue('--mfx-io') }));
    ok(th.cur === 'tabPlay' && th.io === '0', 'home: the gold disc is the light, the slider fades out', th);
    /* a sheet over home: the loop stops; back: it runs again */
    await pg.locator('#hgTitleBoard').tap(); await pg.waitForTimeout(300);
    const cov = await pg.evaluate(() => ({ r: G.menufx.running, cur: G.menufx.curTab(), paused: document.documentElement.classList.contains('mfx-paused') }));
    ok(!cov.r && cov.paused && cov.cur === 'hgTitleBoard', 'Boards over home: the dust loop stops, the CSS motion pauses, the 🏆 tab is lit', cov);
    await pg.evaluate(() => { const x = document.getElementById('hgClose'); if (x) x.click(); else for (const s of document.querySelectorAll('.scr.on')) if (s.id !== 'title') s.classList.remove('on'); }); await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => G.menufx.running), 'closing the sheet starts the loop again', null);
    /* PLAY: a real tap starts a round; the layer hides and stops */
    await pg.locator('#play').tap(); await pg.waitForTimeout(300);
    const rd = await pg.evaluate(() => ({ S: !!G.S && !G.S.over, on: G.menufx.on, r: G.menufx.running, vis: getComputedStyle(document.getElementById('mfxBg')).display }));
    ok(rd.S && !rd.on && !rd.r && rd.vis === 'none', 'a real tap on PLAY starts the round; the menu light is off during play', rd);
    const cv = await pg.evaluate(() => getComputedStyle(document.getElementById('c')).visibility);
    ok(cv === 'visible', 'in the round the game canvas #c shows (it is hidden only under the opaque menu light)', cv);
    /* the end screen: #1 → the gold counts up to the exact score, a coin burst behind the text, then it stops */
    await pg.evaluate(() => { G.S.me.score = 315; G.S.me.bank = 315; for (const p of G.S.ps) if (p !== G.S.me) p.score = 5; G.finish(); });
    const g0t = await pg.evaluate(() => ({ t: document.getElementById('eGold').textContent, c: document.getElementById('eGold').classList.contains('mfx-counting') }));
    ok(/🏦\s*315$/.test(g0t.t) && g0t.c, 'the end: #eGold holds the final number at once; the count runs on an overlay', g0t);
    await pg.waitForTimeout(80);
    const mid = await pg.evaluate(() => ({ t: document.getElementById('eGold').textContent, v: +document.getElementById('eGold').getAttribute('data-mfx-v'), af: getComputedStyle(document.getElementById('eGold'), '::after').content }));
    ok(/🏦\s*315$/.test(mid.t) && mid.v >= 0 && mid.v < 315 && /\d/.test(mid.af), 'mid-count: the text stays 315, the overlay shows the running number', mid);
    await pg.waitForTimeout(240);
    const e0 = await pg.evaluate(() => ({ burst: G.menufx.bursting, top: document.getElementById('end').classList.contains('mfx-top'), cv: getComputedStyle(document.getElementById('mfxBurst')).zIndex, rank: document.getElementById('eRank').textContent }));
    await pg.screenshot({ path: path.join(SHOTS, 'mfx_end_390.png') });
    ok(e0.burst && e0.top && e0.cv === '-1' && e0.rank === '#1 of 8', 'a #1 finish: a gold burst behind the text (z-index −1 inside #end), the rank text untouched', e0);
    await pg.waitForTimeout(1600);
    const e1 = await pg.evaluate(() => ({ gold: document.getElementById('eGold').textContent, burst: G.menufx.bursting, d: getComputedStyle(document.getElementById('mfxBurst')).display }));
    ok(/🏦\s*315$/.test(e1.gold) && !e1.burst && e1.d === 'none', 'the gold counted up to exactly 315; the burst ended and its canvas hid', e1);
    ok(!pg.errs.length && await pg.evaluate(() => getComputedStyle(document.getElementById('err')).display === 'none'), '390x844: no page errors, #err hidden', pg.errs);
    await pg.close();
  }
  /* -- six window sizes: no box moves, no scroll appears, on every core page -- */
  for (const [w, h] of [[320, 480], [360, 640], [390, 844], [568, 320], [640, 360], [844, 390]]) {
    const pg = await prep(b, w, h); const bad = [];
    const check = async tag => { const r = await pg.evaluate(BOXES); if (r.diff.length) bad.push(tag + ': ' + r.diff.join('; ')); return r.n; };
    let n = await check('title');
    await pg.locator('#tabOnline').tap(); await pg.waitForTimeout(300); n += await check('online');
    await pg.locator('#tabMe').tap(); await pg.waitForTimeout(300); n += await check('me');
    await pg.locator('#helpB').tap(); await pg.waitForTimeout(300); n += await check('help');
    await pg.locator('#helpX').tap(); await pg.waitForTimeout(200);
    await pg.evaluate(() => { G.start('thor'); G.step(30); G.S.me.score = 90; G.S.me.bank = 90; for (const p of G.S.ps) if (p !== G.S.me) p.score = 200; G.S.ps[1].score = 50; G.finish(); }); await pg.waitForTimeout(300); n += await check('end');
    ok(!bad.length && n > 20, w + 'x' + h + ': every core box and scroll is the same with the light on and off (title, online, me, rules, end)', bad.length ? bad : n);
    ok(!pg.errs.length, w + 'x' + h + ': no page errors', pg.errs);
    if (w === 844) await pg.screenshot({ path: path.join(SHOTS, 'mfx_end_844.png') });
    await pg.close();
  }
  /* -- reduced motion: the light stays, the motion stops -- */
  {
    const pg = await prep(b, 390, 844, { reduce: true }); await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => { const inf = document.getAnimations().filter(a => a.effect && a.effect.getTiming().iterations === Infinity && a.playState === 'running');
      return { on: G.menufx.on, still: G.menufx.still(), inf: inf.map(a => (a.effect.target && (a.effect.target.id || a.effect.target.className)) + ':' + a.animationName), f0: G.menufx.frames, halo: document.getElementById('mfxHalo').classList.contains('on') }; });
    await pg.waitForTimeout(500); const f1 = await pg.evaluate(() => G.menufx.frames);
    const own = r.inf.filter(s => /mfx/.test(s));
    ok(r.on && r.still && r.halo && !own.length && f1 === r.f0, 'reduced motion: the light layer and the halo stay; no infinite light motion, no dust frames', { own, f: [r.f0, f1] });
    await pg.locator('#stNext').tap(); const sp = await pg.evaluate(() => document.getElementById('stCv').getAnimations().length);
    ok(sp === 0, 'reduced motion: a hero change does not spin the medallion', sp);
    await pg.evaluate(() => { G.start('thor'); G.S.me.score = 77; G.S.me.bank = 77; for (const p of G.S.ps) if (p !== G.S.me) p.score = 1; G.finish(); }); await pg.waitForTimeout(60);
    const e = await pg.evaluate(() => ({ gold: document.getElementById('eGold').textContent, burst: G.menufx.bursting }));
    ok(/🏦\s*77$/.test(e.gold) && !e.burst, 'reduced motion: the gold shows at once, no burst', e);
    ok(!pg.errs.length, 'reduced motion: no page errors', pg.errs);
    await pg.close();
  }
  await b.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
