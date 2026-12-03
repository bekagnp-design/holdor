// tests/gold/t_heroes.js — the heroes page (src/gold/js/45_heroes.js) and the legends' level gifts (src/gold/js/50_training.js):
// real taps open and close the sheet (the medallion, the name, a double tap and a long press on a picker card, the lock tile), ‹ › and a
// swipe switch heroes, the skill video animates (pixels change) and stops when the sheet closes or the page hides, a locked legend says
// "Unlocks in N rounds" and its button is "Locked", the level road at Lv 1/3/5/7/10 (gifts, Pick, looks, "the Golden"), the looks drawn in a
// round for the human hero (aura, sparks, gold ring, crown: hook record + a pixel check), the legend gifts reach the human hero only and stay
// within 15 %, "Play as" picks the hero, the home screen and the sheet fit at 320x568, 390x844, 844x390 and 640x360, no page errors.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FILE = path.resolve(process.env.GOLD_HTML || path.join(__dirname, '..', '..', 'beta', 'index.html'));
const SHOTS = process.env.SHOTS || path.join(__dirname, '..', '..', '.shots'); fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); if (!c) fails++; };
const LV = { 1: 0, 3: 150, 5: 450, 7: 950, 10: 2200 };

async function page(b, w, h, init) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(o => { try { localStorage.setItem('hg_profile', JSON.stringify({ name: 'Aleksandre', country: 'GE' })); localStorage.setItem('hg_rounds_n', String(o.rounds));
    if (o.train) localStorage.setItem('hg_train', JSON.stringify(o.train)); if (o.god) localStorage.setItem('hg_god', o.god); } catch (e) {} }, Object.assign({ rounds: 30 }, init || {}));
  const pg = await ctx.newPage(); pg.errs = [];
  pg.on('pageerror', e => pg.errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/telegram|ERR_FAILED/i.test(m.text())) pg.errs.push(m.text()); });
  await pg.route(/telegram\.org|supabase\.co/, r => r.abort());
  await pg.goto('file://' + FILE); await pg.waitForFunction(() => window.G && G.heroes && G.train); await pg.evaluate(() => { if (G.setDayGod) G.setDayGod('none'); });
  await pg.waitForTimeout(300); pg.ctx = ctx; return pg;
}
const vidHash = () => { const c = G.$('hhVid'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; };
const box = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };

(async () => {
  const b = await chromium.launch({ executablePath: EXE });

  /* ---- A. open / close / switch / video / play as (390x844) ---- */
  {
    const pg = await page(b, 390, 844, { god: 'hermes', train: { v: 1, g: { thor: { xp: 500, p: { t_reach: 1, t_share: 1 }, h: ['t_reach', 't_share'] } } } });
    await pg.locator('#stCv').tap(); await pg.waitForTimeout(250);
    let s = await pg.evaluate(() => ({ on: G.heroes.on, god: G.heroes.god, name: G.$('hhName').textContent, play: G.$('hhPlay').textContent, sk: G.$('hhSk').textContent, cd: G.$('hhCd').textContent, line: G.$('hhLine').textContent, story: G.$('hhStory').querySelectorAll('p').length, flags: G.$('hhFlags').textContent }));
    ok(s.on && s.god === 'hermes' && s.name === 'Hermes' && s.play === 'Play as Hermes' && s.sk === 'DASH' && /4 s/.test(s.cd) && s.line === 'Dash: a burst of speed' && s.story === 2 && s.flags.length > 0, 'a tap on the medallion opens the sheet: name, skill word, cooldown chip, one line, two story lines, flags', s);
    const h1 = await pg.evaluate(vidHash); await pg.waitForTimeout(300); const h2 = await pg.evaluate(vidHash); const f1 = await pg.evaluate(() => G.heroes.frames.vid);
    await pg.waitForTimeout(400); const f2 = await pg.evaluate(() => G.heroes.frames.vid);
    ok(h1 !== h2 && f2 - f1 >= 3 && await pg.evaluate(() => G.heroes.playing), 'the skill video animates (pixels change, frames run)', { h1, h2, frames: f2 - f1 });
    await pg.screenshot({ path: path.join(SHOTS, 'heroes_sheet_hermes_390x844.png') });
    await pg.locator('#hhNext').tap(); await pg.waitForTimeout(150);
    s = await pg.evaluate(() => ({ god: G.heroes.god, name: G.$('hhName').textContent }));
    ok(s.god === 'thor' && s.name === 'Thor', '› switches to the next hero', s);
    await pg.locator('#hhPrev').tap(); await pg.waitForTimeout(150);
    ok(await pg.evaluate(() => G.heroes.god) === 'hermes', '‹ switches back', await pg.evaluate(() => G.heroes.god));
    /* a swipe left on the video */
    const vb = await pg.locator('#hhVid').boundingBox();
    await pg.mouse.move(vb.x + vb.width * 0.8, vb.y + vb.height / 2); await pg.mouse.down(); await pg.mouse.move(vb.x + vb.width * 0.5, vb.y + vb.height / 2, { steps: 4 }); await pg.mouse.move(vb.x + vb.width * 0.2, vb.y + vb.height / 2, { steps: 4 }); await pg.mouse.up();
    await pg.waitForTimeout(150);
    ok(await pg.evaluate(() => G.heroes.god) === 'thor', 'a swipe left switches to the next hero', await pg.evaluate(() => G.heroes.god));
    /* every hero's video draws without an error, and each one moves */
    const all = await pg.evaluate(async () => { const out = {}; for (const g of G.heroes.list()) { G.heroes.open(g); await new Promise(r => setTimeout(r, 160)); const c = G.$('hhVid'), d1 = c.getContext('2d').getImageData(0, 0, c.width, c.height).data.slice();
      await new Promise(r => setTimeout(r, 260)); const d2 = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let diff = 0; for (let i = 0; i < d1.length; i += 4) if (Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]) > 30) diff++; out[g] = diff; } return out; });
    ok(Object.keys(all).length === 12 && Object.values(all).every(n => n > 200), 'all 12 skill videos animate', all);
    /* the level road for Thor (Lv 5, two gifts taken, two pending) and a pick in the sheet */
    await pg.evaluate(() => G.heroes.open('thor')); await pg.waitForTimeout(150);
    let r = await pg.evaluate(() => ({ done: document.querySelectorAll('#hhRoad .hh-node.done').length, cur: (document.querySelector('#hhRoad .hh-node.cur') || {}).dataset, gifts: [...document.querySelectorAll('#hhRoad .hh-gift')].map(x => x.textContent), offer: [...document.querySelectorAll('#hhOffer button')].map(x => x.dataset.perk), pend: G.train.get('thor').pending }));
    ok(r.done === 5 && r.cur && r.cur.lv === '5' && r.gifts[1] === 'Wider thunder' && r.gifts[2] === 'Heavier strike' && r.gifts[3] === 'Pick' && r.gifts[4] === 'Pick' && r.gifts[5] === 'Gift' && r.offer.length === 2 && r.pend === 2, 'the road at Lv 5: the gifts taken in order, "Pick" on the pending levels, two choices', r);
    await pg.locator('#hhOffer button').first().scrollIntoViewIfNeeded(); await pg.locator('#hhOffer button').first().tap(); await pg.waitForTimeout(150);
    r = await pg.evaluate(() => ({ pend: G.train.get('thor').pending, g4: document.querySelectorAll('#hhRoad .hh-gift')[3].textContent, hist: G.train.history('thor') }));
    ok(r.pend === 1 && r.g4 !== 'Pick' && r.hist.length === 3, 'a tap on a gift takes it: one pending left, Lv 4 shows the gift', r);
    /* close: the video stops */
    await pg.locator('#hhX').tap(); await pg.waitForTimeout(200);
    const c1 = await pg.evaluate(() => G.heroes.frames.vid); await pg.waitForTimeout(400); const c2 = await pg.evaluate(() => G.heroes.frames.vid);
    ok(!(await pg.evaluate(() => G.heroes.on)) && c1 === c2 && !(await pg.evaluate(() => G.heroes.playing)), 'the close button closes the sheet and the video stops', { c1, c2 });
    /* hidden page: the video pauses */
    await pg.evaluate(() => G.heroes.open('loki')); await pg.waitForTimeout(150);
    await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await pg.waitForTimeout(150); const p1 = await pg.evaluate(() => G.heroes.frames.vid); await pg.waitForTimeout(350); const p2 = await pg.evaluate(() => G.heroes.frames.vid);
    await pg.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await pg.waitForTimeout(250); const p3 = await pg.evaluate(() => G.heroes.frames.vid);
    ok(p1 === p2 && p3 > p2, 'a hidden page pauses the video, it resumes when shown', { p1, p2, p3 });
    /* the name opens it; Play as Thor picks Thor */
    await pg.evaluate(() => G.heroes.close()); await pg.locator('#stName').tap(); await pg.waitForTimeout(150);
    ok(await pg.evaluate(() => G.heroes.on && G.heroes.god === G.god), 'a tap on the hero name opens the sheet', await pg.evaluate(() => G.heroes.god));
    await pg.evaluate(() => G.heroes.open('thor')); await pg.locator('#hhPlay').tap(); await pg.waitForTimeout(200);
    s = await pg.evaluate(() => ({ on: G.heroes.on, god: G.god, sel: (document.querySelector('#gods .god.sel') || {}).dataset, title: G.$('title').classList.contains('on'), name: G.$('stName').textContent }));
    ok(!s.on && s.god === 'thor' && s.sel && s.sel.god === 'thor' && s.title && s.name === 'Thor', '"Play as Thor" picks Thor and closes the sheet', s);
    /* a double tap and a long press on a picker card */
    await pg.locator('.god[data-god="loki"]').tap(); await pg.locator('.god[data-god="loki"]').tap(); await pg.waitForTimeout(150);
    ok(await pg.evaluate(() => G.heroes.on && G.heroes.god === 'loki'), 'a double tap on a picker card opens that hero', await pg.evaluate(() => [G.heroes.on, G.heroes.god]));
    await pg.locator('#hhX').tap(); await pg.waitForTimeout(100);
    const gb = await pg.locator('.god[data-god="amirani"]').boundingBox(), before = await pg.evaluate(() => G.god);
    await pg.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await pg.mouse.down(); await pg.waitForTimeout(650); await pg.mouse.up(); await pg.waitForTimeout(150);
    ok(await pg.evaluate(b => G.heroes.on && G.heroes.god === 'amirani' && G.god === b, before), 'a long press on a picker card opens that hero without picking it', await pg.evaluate(() => [G.heroes.on, G.heroes.god, G.god]));
    /* a tab closes the sheet (the tab bar stays visible over it) */
    const tb = await pg.evaluate(() => { const t = G.$('titleLinks').getBoundingClientRect(), p = G.$('hhPlay').getBoundingClientRect(); return { vis: getComputedStyle(G.$('titleLinks')).display !== 'none', tbTop: t.top, playB: p.bottom }; });
    ok(tb.vis && tb.playB <= tb.tbTop + 1, 'the tab bar stays visible under the sheet, the primary button above it', tb);
    ok(!pg.errs.length && await pg.evaluate(() => getComputedStyle(G.$('err')).display) === 'none', 'no page errors, #err hidden (A)', pg.errs);
    await pg.ctx.close();
  }

  /* ---- B. locked legends: a new Georgian player (0 rounds) ---- */
  {
    const pg = await page(b, 390, 844, { rounds: 0 });
    const s = await pg.evaluate(() => { const o = {}; for (const g of ['robin', 'koroglu', 'dali', 'amirani']) { G.heroes.open(g); const l = G.$('hhLock'); o[g] = { lock: l ? l.textContent : null, play: G.$('hhPlay').textContent, dis: G.$('hhPlay').disabled, own: !!document.querySelector('#hhLv .hh-own') }; } return o; });
    ok(s.robin.lock === '🔒 Unlocks in 3 rounds' && s.koroglu.lock === '🔒 Unlocks in 6 rounds' && s.robin.dis && s.robin.play === 'Locked', 'a locked legend: "Unlocks in N rounds", the button says Locked and is disabled', s);
    ok(!s.dali.lock && !s.dali.dis && s.dali.own && s.dali.play === 'Play as Dali' && !s.amirani.lock, 'the own country\'s legend is free ("Your legend")', s.dali);
    await pg.evaluate(() => G.heroes.open('robin')); await pg.waitForTimeout(300);
    await pg.screenshot({ path: path.join(SHOTS, 'heroes_sheet_locked_390x844.png') });
    await pg.locator('#hhPlay').click({ force: true }); await pg.waitForTimeout(100);
    ok(await pg.evaluate(() => G.heroes.on && G.god !== 'robin'), 'a tap on Locked does not pick the legend', await pg.evaluate(() => G.god));
    await pg.evaluate(() => G.heroes.close()); await pg.locator('#gods .glock').tap(); await pg.waitForTimeout(150);
    ok(await pg.evaluate(() => G.heroes.on && G.heroes.god === 'robin'), 'the lock tile opens the next locked legend', await pg.evaluate(() => G.heroes.god));
    ok(!pg.errs.length, 'no page errors (B)', pg.errs);
    await pg.ctx.close();
  }

  /* ---- C. the level road and the looks at Lv 1, 3, 5, 7, 10: in the sheet, on the home stage and drawn in a round ---- */
  for (const L of [1, 3, 5, 7, 10]) {
    const pg = await page(b, 390, 844, { god: 'hermes', train: { v: 1, g: { hermes: { xp: LV[L], p: {} } } } });
    await pg.waitForTimeout(200);
    const home = await pg.evaluate(() => ({ cap: (G.$('hgStLv').querySelector('.hh-cap') || {}).textContent, ep: !!G.$('hgStLv').querySelector('.ep'), crowned: G.$('stage').classList.contains('hh-crowned'), fx: G.heroes.frames.home }));
    ok(home.cap === 'Lv ' + L && home.ep === (L >= 10) && home.crowned === (L >= 10) && home.fx > 0, 'Lv ' + L + ': the home stage says "Lv ' + L + '"' + (L >= 10 ? ' + "the Golden"' : '') + ', the medallion overlay runs', home);
    await pg.evaluate(() => G.heroes.open('hermes')); await pg.waitForTimeout(200);
    const sh = await pg.evaluate(() => ({ done: document.querySelectorAll('#hhRoad .hh-node.done').length, picks: [...document.querySelectorAll('#hhRoad .pk')].length, looks: [...document.querySelectorAll('#hhLooks .hh-look')].map(x => (x.classList.contains('lock') ? '-' : '+') + x.dataset.look + ':' + x.querySelector('span').textContent), ep: G.$('hhEp').textContent, offer: document.querySelectorAll('#hhOffer button').length, looksApi: G.heroes.looks('hermes') }));
    const want = [['aura', 3], ['sparks', 5], ['ring', 7], ['crown', 10]].map(([id, lv]) => (L >= lv ? '+' + id + ':✓' : '-' + id + ':Lv ' + lv));
    ok(sh.done === L && sh.picks === L - 1 && JSON.stringify(sh.looks) === JSON.stringify(want) && sh.ep === (L >= 10 ? 'the Golden' : '') && sh.offer === (L > 1 ? 2 : 0) && sh.looksApi.length === want.filter(x => x[0] === '+').length,
      'Lv ' + L + ': the road (' + L + ' done, ' + (L - 1) + ' to pick), the looks unlocked / greyed with their level', sh);
    if (L === 10 || L === 5) await pg.screenshot({ path: path.join(SHOTS, 'heroes_sheet_lv' + L + '_390x844.png') });
    await pg.evaluate(() => G.heroes.close());
    if (L === 10) await pg.screenshot({ path: path.join(SHOTS, 'heroes_home_lv10_390x844.png') });
    /* a round: move right for a second, then read what the draw hook drew for the human hero */
    await pg.locator('.god[data-god="hermes"]').tap(); await pg.locator('#play').tap(); await pg.waitForTimeout(200);
    const rd = await pg.evaluate(async () => {
      const S = G.S; for (const p of S.ps) if (p !== S.me) { p.x = 3900; p.y = 3900; p.bot = true; p.ai.t = 1e9; }
      G.joy.on = true; G.joy.dx = 1; G.joy.dy = 0; G.step(50); await new Promise(r => setTimeout(r, 120));
      const d = Object.assign({}, G.heroes.drawn), cv = G.$('c'), k = cv.width / innerWidth, cx = cv.getContext('2d');
      const px = (x, y) => Array.from(cx.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data);
      const crownPx = px(d.sx, d.sy - d.r - 40), auraPx = px(d.sx, d.sy + d.r + 8);
      G.joy.on = false; return { d, crownPx, auraPx, sparks: G.heroes.sparks };
    });
    const gold = q => q[0] > 170 && q[1] > 110 && q[2] < 140;
    ok(rd.d.lvl === L && rd.d.aura === (L >= 3) && (rd.d.sparks > 0) === (L >= 5) && rd.d.ring === (L >= 7) && rd.d.crown === (L >= 10), 'Lv ' + L + ': in a round the hero has ' + (['aura', 'sparks', 'ring', 'crown'].filter((x, i) => L >= [3, 5, 7, 10][i]).join(', ') || 'no looks'), rd.d);
    ok(gold(rd.crownPx) === (L >= 10), 'Lv ' + L + ': pixel check above the hero: ' + (L >= 10 ? 'a gold crown' : 'no crown'), rd.crownPx);
    if (L === 10) await pg.screenshot({ path: path.join(SHOTS, 'heroes_round_lv10_390x844.png') });
    ok(!pg.errs.length && await pg.evaluate(() => getComputedStyle(G.$('err')).display) === 'none', 'no page errors (Lv ' + L + ')', pg.errs);
    await pg.ctx.close();
  }

  /* ---- D. the legends' gifts: two each, on their own numbers, the human hero only, within 15 % ---- */
  {
    const P = { dali: ['hasteT', 3], robin: ['outlawT', 4], koroglu: ['dash', 0.5], wukong: ['leapD', 320], anansi: ['webR', 200], kitsune: ['foxT', 3], anubis: ['judgeT', 2.5], perun: ['strikeShare', 0.3] };
    const pg = await page(b, 390, 844, { rounds: 99 });
    const r = await pg.evaluate(P => {
      const out = {}, T = { v: 1, g: {} };
      for (const g in P) { const own = Object.keys(G.train.PERKS).filter(id => G.train.PERKS[id].god === g); out[g] = { own, order: G.train.order(g) }; const p = {}; for (const id of G.train.order(g)) p[id] = 99; T.g[g] = { xp: 99999, p }; }
      localStorage.setItem('hg_train', JSON.stringify(T)); return out; }, P);
    const want = await pg.evaluate(() => localStorage.getItem('hg_train'));
    for (let i = 0; i < 4; i++) {   // a localStorage write can race a fast reload: wait, reload, check, retry
      await pg.waitForTimeout(400); await pg.reload(); await pg.waitForFunction(() => window.G && G.heroes && G.train); await pg.evaluate(() => { if (G.setDayGod) G.setDayGod('none'); });
      if (await pg.evaluate(() => (G.train.get('wukong').perks.w_leap || 0) === 3)) break;
      await pg.evaluate(w => localStorage.setItem('hg_train', w), want);
    }
    ok(Object.values(r).every(o => o.own.length === 2 && o.order.length === 4 && o.order.includes('bank') && o.order.includes('purse')), 'every legend has two gifts of his own plus bank / purse', r);
    const m = await pg.evaluate(P => { const out = {};
      for (const g in P) { G.start(g); const S = G.S, me = S.me, bot = S.ps.find(p => p.bot); bot.god = g; const [mod, base] = P[g];
        const cd0 = G.GODS[g].cd; out[g] = { mine: G.mod(mod, me, base) / base, bot: G.mod(mod, bot, base) / base, cd: G.mod('cd', me, cd0) / cd0, speed: G.mod('speed', me, 1), botCd: G.mod('cd', bot, cd0) / cd0 }; }
      return out; }, P);
    const inCap = v => v >= 0.85 - 1e-9 && v <= 1.15 + 1e-9;
    ok(Object.values(m).every(o => o.mine > 1.0001 && inCap(o.mine) && o.bot === 1 && inCap(o.cd) && inCap(o.speed) && o.botCd === 1), 'the legend gifts change the human hero\'s numbers (within ±15 %), never a bot\'s', m);
    /* a real effect: Sun Wukong's leap with "Farther leap" ×3 goes 15 % farther */
    const leap = await pg.evaluate(() => { G.start('wukong'); const S = G.S, me = S.me; me.x = 1000; me.y = 2000; me.fx = 1; me.fy = 0; me.cd = 0; G.useSkill(me); return me.x - 1000; });
    ok(Math.abs(leap - 320 * 1.15) < 1, 'Sun Wukong\'s leap: 368 units with the gift taken 3 times (320 base)', leap);
    ok(!pg.errs.length, 'no page errors (D)', pg.errs);
    await pg.ctx.close();
  }

  /* ---- E. fit: the home screen and the sheet at four sizes ---- */
  for (const [w, h] of [[320, 568], [375, 667], [390, 844], [844, 390], [640, 360]]) {
    const pg = await page(b, w, h, { god: 'amirani', train: { v: 1, g: { amirani: { xp: 2300, p: { a_chain: 3, a_cd: 3, bank: 2 } } } } });
    await pg.waitForTimeout(300);
    const fh = await pg.evaluate(() => { const t = G.$('title'), tb = G.$('titleLinks').getBoundingClientRect(), p = G.$('play').getBoundingClientRect(), lv = G.$('hgStLv').getBoundingClientRect(), nm = G.$('stName').getBoundingClientRect();
      return { scroll: t.scrollHeight - t.clientHeight, hs: document.documentElement.scrollWidth - innerWidth, playB: p.bottom, tbTop: tb.top, playH: p.height, lvIn: lv.top >= nm.bottom - 2 && lv.bottom <= innerHeight && lv.width > 0 }; });
    ok(fh.scroll <= 0 && fh.hs <= 0 && fh.playB <= fh.tbTop + 1 && fh.playH >= 44 && fh.lvIn, w + 'x' + h + ': the home screen fits (no scroll, PLAY above the tab bar, "Lv N" under the name)', fh);
    await pg.screenshot({ path: path.join(SHOTS, 'heroes_home_' + w + 'x' + h + '.png') });
    if (w === 375) { await pg.ctx.close(); continue; }
    await pg.locator('#stCv').tap(); await pg.waitForTimeout(700);
    const fs_ = await pg.evaluate(() => { const sh = G.$('hgHero'), q = s => sh.querySelector(s).getBoundingClientRect(), tb = G.$('titleLinks').getBoundingClientRect(), pl = q('#hhPlay'), hd = q('.sheetH'), vd = q('#hhVid'), x = q('.xbtn');
      const wide = [...sh.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('#hhRoad'); }).map(e => e.id || e.className);
      return { on: G.heroes.on, playT: pl.top, playB: pl.bottom, playH: pl.height, tbTop: tb.top, headT: hd.top, xw: x.width, vidH: vd.height, vidW: vd.width, vidB: vd.bottom, wide }; });
    ok(fs_.on && fs_.playB <= fs_.tbTop + 1 && fs_.playH >= 44 && fs_.headT >= 0 && fs_.xw >= 44 && fs_.vidH >= 100 && fs_.vidB <= fs_.playT + 1 && !fs_.wide.length, w + 'x' + h + ': the sheet fits (header, the video ≥ 100 px tall, Play above the tab bar, nothing wider than the screen)', fs_);
    await pg.screenshot({ path: path.join(SHOTS, 'heroes_sheet_' + w + 'x' + h + '.png') });
    ok(!pg.errs.length && await pg.evaluate(() => getComputedStyle(G.$('err')).display) === 'none', w + 'x' + h + ': no page errors, #err hidden', pg.errs);
    await pg.ctx.close();
  }
  await b.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
