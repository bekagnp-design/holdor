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
    ok(s.on && s.god === 'hermes' && s.name === 'Hermes' && s.play === 'Play as Hermes' && s.sk === 'DASH' && /4 s/.test(s.cd) && s.line === 'A burst of speed' && s.story === 2 && s.flags.length > 0, 'a tap on the medallion opens the sheet: name, skill word, cooldown chip, one line (no repeated skill word), two story lines, flags', s);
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
    let r = await pg.evaluate(() => ({ done: document.querySelectorAll('#hhRoad .hh-node.done').length, cur: (document.querySelector('#hhRoad .hh-node.cur') || {}).dataset, gifts: [...document.querySelectorAll('#hhRoad .hh-gift')].map(x => x.textContent), offer: [...document.querySelectorAll('#hhOffer button')].map(x => x.dataset.perk), pend: G.train.get('thor').pending,
      pill: !G.$('hhPend').hidden && G.$('hhPend').textContent, next: G.$('hhNextR').textContent, stats: G.$('hhStats').textContent }));
    ok(r.done === 5 && r.cur && r.cur.lv === '5' && r.gifts[1] === 'Reach +5%' && r.gifts[2] === 'Strike +4%' && r.gifts[3] === 'Pick' && r.gifts[4] === 'Pick' && r.gifts[5] === 'Gift' && r.offer.length === 2 && r.pend === 2,
      'the road at Lv 5: the gifts taken in order with their numbers, "Pick" on the pending levels, two choices', r);
    ok(r.pill === '🎁 2 gifts' && r.next === '170 XP → Lv 6 · Gold ring at Lv 7' && r.stats === 'Reach 179 · Strike 26%', 'a "🎁 2 gifts" pill, the next reward line, the trained numbers', r);
    const ob0 = await pg.evaluate(() => G.$('hhOffer').getBoundingClientRect().top);
    await pg.locator('#hhPend').tap(); await pg.waitForTimeout(700);
    const ob = await pg.evaluate(() => { const o = G.$('hhOffer').getBoundingClientRect(), p = G.$('hhPlay').getBoundingClientRect(); return { top: o.top, bottom: o.bottom, playT: p.top }; });
    ok(ob.bottom <= ob.playT + 1 && ob.top < ob0, 'a tap on the pill scrolls the gifts into view', { ob0, ob });
    await pg.locator('#hhOffer button').first().tap(); await pg.waitForTimeout(150);
    r = await pg.evaluate(() => ({ pend: G.train.get('thor').pending, g4: document.querySelectorAll('#hhRoad .hh-gift')[3].textContent, hist: G.train.history('thor'), pill: G.$('hhPend').textContent }));
    ok(r.pend === 1 && r.g4 !== 'Pick' && r.hist.length === 3 && r.pill === '🎁 1 gift', 'a tap on a gift takes it: one pending left, Lv 4 shows the gift', r);
    /* the next level's choices are shown ahead once nothing is pending */
    await pg.locator('#hhOffer button').first().tap(); await pg.waitForTimeout(150);
    r = await pg.evaluate(() => { const n = document.querySelector('#hhRoad .hh-node[data-lv="6"]'); return { nx: n.classList.contains('nx'), txt: n.textContent, up: G.train.upcoming('thor').map(id => G.train.PERKS[id].what).join(' / '), pill: G.$('hhPend').hidden, offer: G.$('hhOffer').children.length }; });
    ok(r.nx && r.txt === '6' + r.up && r.pill && !r.offer, 'nothing pending: Lv 6 shows its two choices ahead, the pill and the gifts go', r);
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
    /* the "Lv N ›" capsule under the name is a 44 px button that opens the sheet */
    await pg.evaluate(() => G.heroes.close());
    const lb = await pg.evaluate(() => { const r = G.$('hgStLv').getBoundingClientRect(); return { h: r.height, w: r.width, tag: G.$('hgStLv').tagName }; });
    await pg.locator('#hgStLv').tap(); await pg.waitForTimeout(150);
    ok(lb.h >= 44 && lb.w >= 44 && lb.tag === 'BUTTON' && await pg.evaluate(() => G.heroes.on && G.heroes.god === G.god), 'the "Lv N ›" capsule (a ≥ 44 px button) opens the sheet', lb);
    /* the home overlay stops drawing while another screen covers the home screen */
    await pg.evaluate(() => G.heroes.close()); await pg.waitForTimeout(200);
    const hm0 = await pg.evaluate(() => G.heroes.frames.home); await pg.waitForTimeout(500); const hm1 = await pg.evaluate(() => G.heroes.frames.home);
    await pg.locator('#hgTitleBoard').tap(); await pg.waitForTimeout(300);
    const hb0 = await pg.evaluate(() => G.heroes.frames.home); await pg.waitForTimeout(600); const hb1 = await pg.evaluate(() => G.heroes.frames.home);
    await pg.evaluate(() => { for (const sc of document.querySelectorAll('.scr.on')) if (sc.id !== 'title') sc.classList.remove('on'); }); await pg.waitForTimeout(2600); const hc = await pg.evaluate(() => G.heroes.frames.home);
    ok(hm1 > hm0 && hb1 === hb0 && hc > hb1, 'the home medallion overlay animates on the bare home screen, stops under Boards, resumes after', { home: hm1 - hm0, boards: hb1 - hb0, after: hc - hb1 });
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
    const s = await pg.evaluate(() => { const o = {}; for (const g of ['robin', 'koroglu', 'dali', 'amirani']) { G.heroes.open(g); const l = G.$('hhLock'); o[g] = { lock: l ? l.textContent : null, play: G.$('hhPlay').textContent, dis: G.$('hhPlay').disabled, own: !!document.querySelector('#hhFlags .own'), box: G.$('hhRoadBox').textContent, road: !!G.$('hhRoad') }; } return o; });
    ok(s.robin.lock === '🔒 3 rounds' && s.koroglu.lock === '🔒 6 rounds' && s.robin.dis && s.robin.play === 'Locked' && s.robin.box === 'Play 3 more rounds to unlock' && !s.robin.road && s.dali.road,
      'a locked legend: "🔒 N rounds", no level road but "Play N more rounds to unlock", the button says Locked and is disabled', s);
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
    const home = await pg.evaluate(() => ({ lvl: G.$('hgStLv').dataset.lvl, txt: G.$('hgStLv').textContent, ep: !!G.$('hgStLv').querySelector('.ep'), dot: !!G.$('hgStLv').querySelector('.hh-dot8'), cardDot: G.$('gods').querySelector('.god[data-god="hermes"]').classList.contains('trn-pend'), crowned: G.$('stage').classList.contains('hh-crowned'), fx: G.heroes.frames.home }));
    ok(home.lvl === String(L) && home.txt === (L >= 10 ? 'the Golden›' : 'Lv ' + L + '›') && home.ep === (L >= 10) && home.dot === (L > 1) && home.cardDot === (L > 1) && home.crowned === (L >= 10) && home.fx > 0,
      'Lv ' + L + ': the home capsule says "' + (L >= 10 ? 'the Golden' : 'Lv ' + L) + ' ›"' + (L > 1 ? ', a gold dot (gifts wait) on it and on the card' : '') + ', the medallion overlay runs', home);
    await pg.evaluate(() => G.heroes.open('hermes')); await pg.waitForTimeout(200);
    const sh = await pg.evaluate(() => ({ done: document.querySelectorAll('#hhRoad .hh-node.done').length, picks: [...document.querySelectorAll('#hhRoad .pk')].length, looks: [3, 5, 7, 10].map(l => { const n = document.querySelector('#hhRoad .hh-node[data-lv="' + l + '"]'), cv = n && n.querySelector('canvas[data-look]'); return (n && n.classList.contains('done') ? '+' : '-') + (cv ? cv.dataset.look + ':' + (cv.width > 0) : '?'); }), cap: G.$('hhLv').textContent, ep: G.$('hhEp').textContent, offer: document.querySelectorAll('#hhOffer button').length, looksApi: G.heroes.looks('hermes') }));
    const want = [['aura', 3], ['sparks', 5], ['ring', 7], ['crown', 10]].map(([id, lv]) => (L >= lv ? '+' : '-') + id + ':true');
    ok(sh.done === L && sh.picks === L - 1 && JSON.stringify(sh.looks) === JSON.stringify(want) && sh.ep === (L >= 10 ? 'the Golden' : '') && sh.offer === (L > 1 ? 2 : 0) && sh.looksApi.length === want.filter(x => x[0] === '+').length && sh.cap === (L >= 10 ? 'Lv 10MAX' : 'Lv ' + L),
      'Lv ' + L + ': the road (' + L + ' done, ' + (L - 1) + ' to pick), the looks drawn in their nodes (greyed until reached)' + (L >= 10 ? ', MAX' : ''), sh);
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
      const crownPx = px(d.sx, d.crown ? d.crownY : d.sy - d.r - 8), auraPx = px(d.sx, d.sy + d.r + 8);
      G.joy.on = false; return { d, crownPx, auraPx, sparks: G.heroes.sparks, lift: G.mod('lift', G.S.me, 0), botLift: G.mod('lift', G.S.ps.find(p => p.bot), 0) };
    });
    const gold = q => q[0] > 170 && q[1] > 110 && q[2] < 140;
    ok(rd.d.lvl === L && rd.d.aura === (L >= 3) && (rd.d.sparks > 0) === (L >= 5) && rd.d.ring === (L >= 7) && rd.d.crown === (L >= 10), 'Lv ' + L + ': in a round the hero has ' + (['aura', 'sparks', 'ring', 'crown'].filter((x, i) => L >= [3, 5, 7, 10][i]).join(', ') || 'no looks'), rd.d);
    ok(gold(rd.crownPx) === (L >= 10), 'Lv ' + L + ': pixel check on the disc\'s top edge: ' + (L >= 10 ? 'a gold crown' : 'no crown'), rd.crownPx);
    ok((L >= 10 ? rd.lift > 8 : rd.lift === 0) && rd.botLift === 0, 'Lv ' + L + ': the hero\'s labels ' + (L >= 10 ? 'lift above the crown' : 'stay where they are') + ' (a bot\'s never move)', { lift: rd.lift, bot: rd.botLift });
    if (L === 10) await pg.screenshot({ path: path.join(SHOTS, 'heroes_round_lv10_390x844.png') });
    ok(!pg.errs.length && await pg.evaluate(() => getComputedStyle(G.$('err')).display) === 'none', 'no page errors (Lv ' + L + ')', pg.errs);
    await pg.ctx.close();
  }

  /* ---- D. the legends' gifts: two each, on their own numbers, the human hero only, within 15 % ---- */
  {
    const P = { dali: ['hasteT', 3], robin: ['outlawT', 4], koroglu: ['dash', 0.5], wukong: ['leapD', 320], anansi: ['webR', 200], kitsune: ['foxT', 3], anubis: ['judgeT', 2.5], perun: ['strikeShare', 0.3] };
    /* every gift of every legend taken (the save seeded before the page loads; the order lists come from the module itself) */
    const ORD = { dali: ['d_hunt', 'd_speed'], robin: ['r_outlaw', 'r_cd'], koroglu: ['k_dash', 'k_cd'], wukong: ['w_leap', 'w_cd'], anansi: ['n_web', 'n_webT'], kitsune: ['f_fox', 'f_cd'], anubis: ['b_judge', 'b_cd'], perun: ['p_strike', 'p_cd'] };
    const T = { v: 1, g: {} }; for (const g in ORD) { const p = {}; for (const id of ORD[g].concat(['bank', 'purse'])) p[id] = 99; T.g[g] = { xp: 99999, p }; }
    const pg = await page(b, 390, 844, { rounds: 99, train: T });
    const r = await pg.evaluate(P => { const out = {}; for (const g in P) out[g] = { own: Object.keys(G.train.PERKS).filter(id => G.train.PERKS[id].god === g), order: G.train.order(g) }; return out; }, P);
    ok(JSON.stringify(Object.fromEntries(Object.keys(ORD).map(g => [g, r[g].own]))) === JSON.stringify(ORD) && await pg.evaluate(() => G.train.get('wukong').perks.w_leap === 3), 'the seeded save reads back: every legend gift taken 3 times', r);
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
      return { scroll: t.scrollHeight - t.clientHeight, hs: document.documentElement.scrollWidth - innerWidth, playB: p.bottom, tbTop: tb.top, playH: p.height, lvIn: lv.top >= nm.bottom - 8 && lv.bottom <= innerHeight && lv.width > 0 && lv.height >= 44, arw: Math.min(G.$('stPrev').offsetWidth, G.$('stPrev').offsetHeight) }; });
    ok(fh.scroll <= 0 && fh.hs <= 0 && fh.playB <= fh.tbTop + 1 && fh.playH >= 44 && fh.lvIn && fh.arw >= 44, w + 'x' + h + ': the home screen fits (no scroll, PLAY above the tab bar, the 44 px "Lv N ›" capsule under the name, ‹ › ≥ 44 px)', fh);
    await pg.screenshot({ path: path.join(SHOTS, 'heroes_home_' + w + 'x' + h + '.png') });
    if (w === 375) { await pg.ctx.close(); continue; }
    await pg.locator('#stCv').tap(); await pg.waitForTimeout(700);
    const fs_ = await pg.evaluate(() => { const sh = G.$('hgHero'), q = s => sh.querySelector(s).getBoundingClientRect(), tb = G.$('titleLinks').getBoundingClientRect(), pl = q('#hhPlay'), hd = q('.sheetH'), vd = q('#hhVid'), x = q('.xbtn'), rd = q('#hhRoad'), ar = q('#hhPrev');
      const wide = [...sh.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('#hhRoad'); }).map(e => e.id || e.className);
      return { on: G.heroes.on, roadT: rd.top, arw: Math.min(ar.width, ar.height), playT: pl.top, playB: pl.bottom, playH: pl.height, tbTop: tb.top, headT: hd.top, xw: x.width, vidH: vd.height, vidW: vd.width, vidB: vd.bottom, wide }; });
    ok(fs_.on && fs_.playB <= fs_.tbTop + 1 && fs_.playH >= 44 && fs_.headT >= 0 && fs_.xw >= 44 && fs_.vidH >= 100 && fs_.vidB <= fs_.playT + 1 && !fs_.wide.length && fs_.roadT + 40 <= fs_.playT && fs_.arw >= 44, w + 'x' + h + ': the sheet fits (header, the video ≥ 100 px tall, the level road\'s dots on screen, ‹ › ≥ 44 px, Play above the tab bar, nothing wider than the screen)', fs_);
    await pg.screenshot({ path: path.join(SHOTS, 'heroes_sheet_' + w + 'x' + h + '.png') });
    ok(!pg.errs.length && await pg.evaluate(() => getComputedStyle(G.$('err')).display) === 'none', w + 'x' + h + ': no page errors, #err hidden', pg.errs);
    await pg.ctx.close();
  }
  await b.close(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
