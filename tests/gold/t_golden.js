// tests/gold/t_golden.js — FLEECE v9: the Golden Hero and the streak gift (src/gold/js/66_golden.js; backend/holdor_g5.sql; the
// streak chip of 65_hook.js; the gift card of 95_shop.js). The server (tg_login, hg_profile_get, hg_golden, hg_streak, hg_streak_claim,
// hg_shop, hg_shop_equip) is mocked with page.route and Telegram.WebApp is faked. Checks: offline nothing is sent and no chip shows;
// the chip "👑 <flag> <name> · Golden Hero" only with a hero, right under the day-god chip; its sheet (the hero and his score, this
// week's leader, my best, one line); no hero → no chip; mine → the laurel crown on my hero in a round and on the home medallion, never
// on the top centre (the Lv 10 crown and the labels), and it changes no number of a seeded round; the 🔥 chip uses the server's days
// (local as the offline fallback); at 7 days the one-time claim (a Me row and the shop's card), then the laurel trail owned with a
// "Gift" tag, Equip, drawn; layout at 320×480, 360×640, 375×667, 390×844, 414×736, 480×320, 568×320, 740×360 and 844×390 (≥ 44 px, in
// view, no sideways scroll, the chip in the day-god row: PLAY, the Lv capsule and the map line never move and stay above the tab bar,
// the "Golden Hero" caption readable sideways); review fixes: the crown ends with the week (until) while the app stays open; offline the
// 🔥 chip keeps the last server count; its tap says UTC and the gift, a 🎁 badge at 6+; the sheet says when the week ends.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FILE = path.resolve(process.env.GOLD_HTML || path.join(__dirname, '..', '..', 'beta', 'index.html'));
const SHOTS = path.join(__dirname, '..', '..', '.shots'); fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); if (!c) fails++; };
const TOKEN = '6f0c2a9e-1b7d-4c3e-9a51-0d2e8f4b7c11', TGID = 918273645;
const ITEMS = [{ sku: 'aura_ember', kind: 'aura', title: 'Ember aura', description: 'x', stars: 50, sold: true }, { sku: 'trail_sparks', kind: 'trail', title: 'Spark trail', description: 'x', stars: 40, sold: true },
  { sku: 'frame_gold', kind: 'frame', title: 'Gold frame', description: 'x', stars: 25, sold: true }];
const LAUREL = { sku: 'trail_laurel', kind: 'trail', title: 'Laurel trail', description: 'x', stars: 1, sold: false };
const HERO = { name: 'GoldAnn', flag: '🇬🇪', country: 'GE', god: 'hermes', score: 2140 };
const golden = (o) => Object.assign({ week: '2026-11-23', until: new Date(Date.now() + 3 * 864e5).toISOString(), hero: HERO, mine: false, me_best_this_week: 880, leader_this_week: { name: 'GoldEd', flag: '🇺🇸', score: 1730 } }, o || {});

async function setup(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const M = { calls: [], golden: o.golden === undefined ? golden() : o.golden, streak: o.streak || { days: 3, claimed: false, can_claim: false }, owned: [], equipped: [] };
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/telegram|ERR_FAILED|Failed to load resource/i.test(m.text())) errs.push(m.text()); });
  await pg.route(/telegram\.org/, r => r.abort());
  await pg.route(/supabase\.co/, async route => {
    const rq = route.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    let body = null; try { body = JSON.parse(rq.postData() || 'null'); } catch (e) {}
    const send = (j, st) => route.fulfill({ status: st || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(j) });
    const mm = rq.url().match(/\/rest\/v1\/rpc\/(\w+)$/); if (!mm) return route.abort();
    const name = mm[1]; M.calls.push({ name, body });
    if (name === 'tg_login') return send({ token: TOKEN, tg_id: TGID, name: 'Nino Test' });
    if (body && body.token && body.token !== TOKEN) return send({ error: 'auth' });
    if (name === 'hg_profile_get') return send({ name: 'Nino', country: 'GE' });
    if (name === 'hg_golden') return M.golden ? send(M.golden) : send({ message: 'no function' }, 404);
    if (name === 'hg_streak') return send(M.streak);
    if (name === 'hg_streak_claim') {
      if (M.streak.claimed) return send({ error: 'claimed' });
      if (M.streak.days < 7) return send({ error: 'not_yet', days: M.streak.days });
      M.streak = Object.assign({}, M.streak, { claimed: true, can_claim: false }); M.owned.push('trail_laurel'); return send({ ok: true, sku: 'trail_laurel', days: M.streak.days });
    }
    if (name === 'hg_shop') return send({ items: ITEMS.concat(M.owned.includes('trail_laurel') ? [LAUREL] : []), owned: M.owned.slice().sort(), equipped: M.equipped.slice().sort() });
    if (name === 'hg_shop_equip') {
      if (body.sku && !M.owned.includes(body.sku)) return send({ error: 'not_owned' });
      if (!body.sku) M.equipped = []; else { M.equipped = M.equipped.filter(s => s !== body.sku); if (body.wear) M.equipped.push(body.sku); }
      return send({ ok: true, equipped: M.equipped.slice().sort() });
    }
    return send({ message: 'no function ' + name }, 404);
  });
  if (o.tg !== false) await pg.addInitScript(u => {
    const init = 'query_id=AAE1&user=' + encodeURIComponent(JSON.stringify(u)) + '&auth_date=1763900000&hash=0f1e2d3c4b5a69788796a5b4c3d2e1f0';
    window.Telegram = { WebApp: { initData: init, initDataUnsafe: { user: u, auth_date: 1763900000 }, platform: 'android', version: '8.0', ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {}, disableVerticalSwipes() {},
      HapticFeedback: { impactOccurred() {}, notificationOccurred() {}, selectionChanged() {} }, openTelegramLink() {}, openInvoice() {} } };
  }, { id: TGID, first_name: 'Nino', language_code: 'en' });
  if (o.local) await pg.addInitScript(v => { try { localStorage.setItem('hg_streak', v); } catch (e) {} }, o.local);
  await pg.goto('file://' + FILE); await pg.waitForFunction(() => window.G && G.golden && G.hook);
  if (o.tg !== false) await pg.waitForFunction(() => G.net.on, null, { timeout: 5000 }).catch(() => {});
  await pg.evaluate(() => { if (G.setDayGod) G.setDayGod('thor'); G.beforePlay = () => true; G.emit('title'); });
  await pg.waitForTimeout(500);
  return { ctx, pg, M, errs, n: name => M.calls.filter(c => c.name === name) };
}
const tap = async (pg, sel) => { await pg.evaluate(s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel); await pg.locator(sel).first().tap({ force: true }); await pg.waitForTimeout(300); };
const errHidden = pg => pg.evaluate(() => getComputedStyle(document.getElementById('err')).display === 'none');
const chipInfo = pg => pg.evaluate(() => { const c = document.getElementById('gdChip'); if (!c || !c.isConnected) return null; const r = c.getBoundingClientRect(), pr = document.getElementById('play').getBoundingClientRect();
  const cap = c.querySelector('.gdT'), capR = cap && cap.getBoundingClientRect();
  const d = document.getElementById('dgBanner'), dr = d && d.offsetParent ? d.getBoundingClientRect() : null;
  return { text: c.textContent, parent: c.parentElement.id, prev: c.previousElementSibling && c.previousElementSibling.id, x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom,
    vis: r.width > 0 && getComputedStyle(c).visibility !== 'hidden', play: { top: pr.top, bottom: pr.bottom, left: pr.left, right: pr.right }, dg: dr && { bottom: dr.bottom, top: dr.top },
    sideways: document.documentElement.scrollWidth - innerWidth, W: innerWidth, H: innerHeight, mine: c.classList.contains('mine'),
    hit: (() => { const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!(e && c.contains(e)); })(), name: c.getAttribute('aria-label'),
    caption: !!(capR && capR.width > 0 && capR.right <= r.right + 0.5 && capR.left >= r.left - 0.5) }; });
/* the home's layout: PLAY, the Lv capsule, the map line, the tab bar (to compare with and without the chip) */
const homeBox = pg => pg.evaluate(() => { const R = id => { const e = document.getElementById(id); if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return r.height ? { top: r.top, bottom: r.bottom } : null; };
  const t = document.getElementById('title'); return { play: R('play'), lv: R('hgStLv'), best: R('best'), bar: R('titleLinks'), scroll: t.scrollHeight - t.clientHeight }; });
const inkOf = (pg, sel) => pg.evaluate(s => { const cv = document.querySelector(s); if (!cv || !cv.width) return 0; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 20) n++; return n; }, sel);

(async () => {
  const b = await chromium.launch({ executablePath: EXE });
  try {
    /* ---------- 1. outside Telegram: nothing sent, no chip, the local streak ---------- */
    { const { pg, M, errs, ctx } = await setup(b, { tg: false, local: JSON.stringify({ d: Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 864e5), n: 4 }) });
      ok(M.calls.length === 0 && !(await chipInfo(pg)), 'outside Telegram: no call, no Golden Hero chip', M.calls.map(c => c.name));
      const s = await pg.evaluate(() => { const c = document.getElementById('hkStreak'); return c && c.textContent; });
      ok(s === '🔥 4', 'offline the 🔥 chip keeps the local count', s);
      ok(!(await pg.evaluate(() => document.getElementById('gdClaim') && document.getElementById('gdClaim').isConnected)), 'offline: no claim row');
      ok(!errs.length && await errHidden(pg), 'offline: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 2. inside Telegram, another player is the Golden Hero ---------- */
    { const { pg, M, errs, ctx, n } = await setup(b, { local: JSON.stringify({ d: 1, n: 9 }) });
      ok(n('hg_golden').length >= 1 && n('hg_golden')[0].body.token === TOKEN && n('hg_streak').length >= 1, 'online: hg_golden and hg_streak are asked with the session token', M.calls.map(c => c.name));
      const ci = await chipInfo(pg);
      ok(ci && ci.text === '👑Golden Hero🇬🇪 GoldAnn' && ci.parent === 'hkRow' && !ci.mine, 'the chip "👑 GOLDEN HERO / 🇬🇪 GoldAnn" sits in the day-god row (#hkRow)', ci);
      ok(ci && ci.dg && Math.abs(ci.y - ci.dg.top) < 1, 'beside the day-god chip, in the same row (no row of its own)', ci);
      const s = await pg.evaluate(() => { const c = document.getElementById('hkStreak'); return c && c.textContent; });
      ok(s === '🔥 3', 'online the 🔥 chip shows the server\'s days (3), not the local 9', s);
      await tap(pg, '#hkStreak');
      const tt = await pg.evaluate(() => document.getElementById('toast').textContent);
      ok(/3 days in a row \(UTC\)/.test(tt) && /gift at 7/.test(tt), 'a tap on 🔥: "3 days in a row (UTC) · 🎁 gift at 7"', tt);
      await pg.evaluate(() => G.emit('net', false)); await pg.waitForTimeout(100);
      const s2 = await pg.evaluate(() => document.getElementById('hkStreak') && document.getElementById('hkStreak').textContent);
      ok(s2 === '🔥 3', 'the connection drops: the 🔥 chip keeps the last server count (3), not the local 9', s2);
      await pg.evaluate(() => G.emit('net', true)); await pg.waitForTimeout(400);
      await tap(pg, '#gdChip');
      const sh = await pg.evaluate(() => { const s = document.getElementById('gdSheet'), bs = [...s.querySelectorAll('button')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
        return { on: s.classList.contains('on'), h2: s.querySelector('h2').textContent, name: s.querySelector('.gdNm').textContent, score: s.querySelector('.gdSc').textContent, lead: document.getElementById('gdLead').textContent,
          me: document.getElementById('gdMe').textContent, how: document.getElementById('gdHow').textContent, pri: s.querySelectorAll('.pri').length, minB: Math.min(...bs.map(r => Math.min(r.width, r.height))),
          side: s.scrollWidth - s.clientWidth, txt: s.innerText }; });
      ok(sh.on && sh.h2 === 'Golden Hero' && sh.name === '🇬🇪 GoldAnn' && sh.score === '2 140', 'a tap opens the sheet: the hero with his best round', sh);
      ok(sh.lead === '🇺🇸 GoldEd 1 730' && sh.me === '880' && /^Best round this week wins the crown · ends in [23] d$/.test(sh.how), 'this week\'s leader, my best this week, one line how to win it and when the week ends', sh);
      ok(sh.pri === 0 && sh.minB >= 44 && sh.side <= 0 && !/\b9\d{8}\b/.test(sh.txt), 'the sheet: no .pri, ✕ ≥ 44 px, no sideways scroll, no Telegram id', sh);
      await pg.screenshot({ path: path.join(SHOTS, 'golden_sheet_390.png') });
      await tap(pg, '#gdX');
      ok(!(await pg.evaluate(() => document.getElementById('gdSheet').classList.contains('on'))), '✕ closes the sheet');
      const r = await pg.evaluate(() => { G.start('hermes'); for (let i = 0; i < 30; i++) { G.step(1); G.emit('draw', document.createElement('canvas').getContext('2d'), 1, 0, 0); } const d = G.golden.drawn.round; G.finish(); return d; });
      ok(r === 0, 'not mine: no crown drawn in a round', r);
      ok(!errs.length && await errHidden(pg), 'another hero: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 3. no hero last week (and a server without g5): no chip ---------- */
    for (const g of [golden({ hero: null, mine: false }), null]) {
      const { pg, errs, ctx } = await setup(b, { golden: g });
      ok(!(await chipInfo(pg)), g ? 'no Golden Hero last week: no chip' : 'a server without hg_golden: no chip, nothing breaks');
      ok(!errs.length && await errHidden(pg), 'no chip: no page errors, #err hidden', errs);
      await ctx.close();
    }

    /* ---------- 4. I am the Golden Hero: the crown ---------- */
    { const { pg, errs, ctx } = await setup(b, { golden: golden({ hero: Object.assign({}, HERO, { name: 'Nino' }), mine: true }) });
      const ci = await chipInfo(pg);
      ok(ci && ci.mine && ci.text === '👑Golden HeroYou' && /Nino/.test(ci.name), 'mine: the chip says "GOLDEN HERO / You" (aria-label names me)', ci);
      await pg.waitForTimeout(400);
      const home = await pg.evaluate(() => G.golden.drawn.home);
      const ink = await inkOf(pg, '#gdFx');
      ok(home > 0 && ink > 50, 'the crown is drawn on the home medallion (#gdFx)', { home, ink });
      await pg.screenshot({ path: path.join(SHOTS, 'golden_home_mine_390.png') });
      await pg.evaluate(() => document.getElementById('meScr').classList.add('on')); await pg.waitForTimeout(300);
      const h1 = await pg.evaluate(() => G.golden.drawn.home); await pg.waitForTimeout(300); const h2 = await pg.evaluate(() => G.golden.drawn.home);
      ok(h1 === h2 && (await inkOf(pg, '#gdFx')) === 0, 'another page over home: the overlay stops and is cleared', { h1, h2 });
      await pg.evaluate(() => document.getElementById('meScr').classList.remove('on'));
      /* the crown's geometry: never on the top centre (the Lv 10 crown spans ±0.55 r there, the labels sit above) */
      const geo = await pg.evaluate(() => { const cv = document.createElement('canvas'); cv.width = cv.height = 200; const c = cv.getContext('2d'); const r = 40;
        G.golden.crown(c, 100, 100, r, 0, 1); const d = c.getImageData(0, 0, 200, 200).data; let top = 0, all = 0, below = 0;
        for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) { const a = d[(y * 200 + x) * 4 + 3]; if (a < 30) continue; all++; if (Math.abs(x - 100) <= r * 0.55 && y < 100 - r * 0.5) top++; if (y > 100 + r * 0.8) below++; }
        return { top, all, below }; });
      ok(geo.all > 400 && geo.top === 0 && geo.below === 0, 'the laurel crown is a wreath on the upper rim, open at the top centre (no overlap with the Lv 10 crown nor the labels)', geo);
      /* in a round, my hero only; no number changes */
      const res = await pg.evaluate(() => {
        const cv = document.createElement('canvas'); cv.width = 390; cv.height = 844; const c = cv.getContext('2d');
        const run = withCrown => {
          G.golden.state.gold.mine = withCrown;
          G.setMap(7); G.rnd.seed(4242); G.start('thor'); const S = G.S, d0 = G.golden.drawn.round;
          for (let i = 0; i < 1200; i++) {
            if (i % 300 === 0) { for (const k of ['w', 'a', 's', 'd']) window.dispatchEvent(new KeyboardEvent('keyup', { key: k })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'wasd'[(i / 300) % 4] })); }
            G.step(1); if (i % 3 === 0) G.emit('draw', c, 1, 195 - S.me.x, 422 - S.me.y);
          }
          for (const k of ['w', 'a', 's', 'd']) window.dispatchEvent(new KeyboardEvent('keyup', { key: k }));
          const snap = JSON.stringify({ t: S.t, minted: S.minted, total: G.total(), ps: S.ps.map(p => [p.name, +p.x.toFixed(6), +p.y.toFixed(6), p.carry, p.bank, p.score || 0, p.robs, p.lost]), coins: S.coins.map(q => [+q.x.toFixed(3), +q.y.toFixed(3), q.v]) });
          G.finish(); return { snap, drawn: G.golden.drawn.round - d0 };
        };
        const a = run(true), bb = run(false); G.golden.state.gold.mine = true; G.setMap(null);
        return { same: a.snap === bb.snap, drawnWith: a.drawn, drawnWithout: bb.drawn, conserved: JSON.parse(a.snap).total === JSON.parse(a.snap).minted };
      });
      ok(res.drawnWith > 100 && res.drawnWithout === 0, 'mine: the crown is drawn on my hero in a round (and not when not mine)', res);
      ok(res.same && res.conserved, 'the crown changes no number: the same seeded round with and without it', res);
      /* the week ends while the app stays open: no chip, no crown at home or in a round */
      const exp = await pg.evaluate(async () => { const g = G.golden.state.gold, u0 = g.until; g.until = Date.now() - 1000; G.golden.paint(); await new Promise(r => setTimeout(r, 300));
        const h1 = G.golden.drawn.home; await new Promise(r => setTimeout(r, 300)); const h2 = G.golden.drawn.home;
        const cv = document.createElement('canvas'); cv.width = 390; cv.height = 844; G.start('hermes'); const d0 = G.golden.drawn.round; for (let i = 0; i < 10; i++) { G.step(1); G.emit('draw', cv.getContext('2d'), 1, 0, 0); } const d1 = G.golden.drawn.round - d0; G.finish();
        const chip = !!(document.getElementById('gdChip') && document.getElementById('gdChip').isConnected), mine = G.golden.mine();
        g.until = u0; G.golden.paint(); return { h1, h2, d1, chip, mine }; });
      ok(!exp.mine && !exp.chip && exp.h1 === exp.h2 && exp.d1 === 0, 'the week ends while the app is open: mine() false, no chip, the crown stops at home and in rounds', exp);
      /* a visible frame in a round */
      await pg.evaluate(() => { G.start('hermes'); G.step(30); });
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: path.join(SHOTS, 'golden_round_mine.png') });
      await pg.evaluate(() => G.finish());
      ok(!errs.length && await errHidden(pg), 'mine: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 5. the streak gift ---------- */
    { const { pg, errs, ctx } = await setup(b, { streak: { days: 6, claimed: false, can_claim: false } });
      const s6 = await pg.evaluate(() => document.getElementById('hkStreak').textContent);
      ok(s6 === '🔥 6 🎁', 'at 6 days, unclaimed: the 🔥 chip shows a 🎁 badge', s6);
      await ctx.close(); }
    { const { pg, M, errs, ctx, n } = await setup(b, { streak: { days: 4, claimed: false, can_claim: false } });
      await pg.evaluate(() => G.shop.open()); await pg.waitForTimeout(400);
      const c4 = await pg.evaluate(() => { const c = document.querySelector('#shGrid .shCard[data-sku="trail_laurel"]'); return c && { btn: c.querySelector('.shBtn').textContent, dis: c.querySelector('.shBtn').disabled, gift: !!c.querySelector('.shGift'), n: document.querySelectorAll('#shGrid .shCard').length }; });
      ok(c4 && c4.btn === '🔥 4/7' && c4.dis && c4.gift && c4.n === 4, 'before 7 days: the laurel card says "🔥 4/7" (disabled), tagged Gift, no price', c4);
      ok(!(await pg.evaluate(() => !!(document.getElementById('gdClaim') && document.getElementById('gdClaim').isConnected))), 'before 7 days: no claim row in Me');
      await pg.evaluate(() => G.shop.close());
      await ctx.close(); }
    { const { pg, M, errs, ctx, n } = await setup(b, { streak: { days: 7, claimed: false, can_claim: true } });
      const s = await pg.evaluate(() => document.getElementById('hkStreak').textContent);
      ok(s === '🔥 7 🎁', 'the 🔥 chip: 7 (the server), the 🎁 badge while the gift waits', s);
      await tap(pg, '#tabMe');
      const row = await pg.evaluate(() => { const e = document.getElementById('gdClaim'); if (!e || !e.isConnected) return null; const r = e.getBoundingClientRect(); return { parent: e.parentElement.id, text: e.textContent, h: r.height, w: r.width }; });
      ok(row && row.parent === 'meList' && row.text === '🎁Streak giftClaim' && row.h >= 44, 'at 7 days: a "🎁 Streak gift · Claim" row in Me (≥ 44 px)', row);
      await pg.screenshot({ path: path.join(SHOTS, 'golden_claim_me.png') });
      await pg.evaluate(() => G.shop.open()); await pg.waitForTimeout(300);
      const c7 = await pg.evaluate(() => { const c = document.querySelector('#shGrid .shCard[data-sku="trail_laurel"]'); return c && { btn: c.querySelector('.shBtn').textContent, dis: c.querySelector('.shBtn').disabled }; });
      ok(c7 && c7.btn === '🎁 Claim' && !c7.dis, 'the shop\'s laurel card: "🎁 Claim"', c7);
      await tap(pg, '#shGrid .shCard[data-sku="trail_laurel"] .shBtn'); await pg.waitForTimeout(500);
      const after = await pg.evaluate(() => { const c = document.querySelector('#shGrid .shCard[data-sku="trail_laurel"]'); return { btn: c && c.querySelector('.shBtn').textContent, gift: !!(c && c.querySelector('.shGift')), own: c && c.classList.contains('own'),
        owned: G.shop.owned(), row: !!(document.getElementById('gdClaim') && document.getElementById('gdClaim').isConnected), toast: document.getElementById('toast').textContent, n: document.querySelectorAll('#shGrid .shCard').length }; });
      ok(n('hg_streak_claim').length === 1 && n('hg_streak_claim')[0].body.token === TOKEN, 'a tap calls hg_streak_claim once with the token', n('hg_streak_claim').map(c => c.body));
      ok(after.owned.includes('trail_laurel') && after.own && after.btn === 'Equip' && after.gift && !after.row && after.n === 4 && /Laurel trail/.test(after.toast), 'claimed: the laurel trail is owned ("Gift" tag, Equip), the Me row is gone', after);
      await tap(pg, '#shGrid .shCard[data-sku="trail_laurel"] .shBtn');
      const eq = await pg.evaluate(() => ({ looks: G.shop.looks(), btn: document.querySelector('#shGrid .shCard[data-sku="trail_laurel"] .shBtn').textContent }));
      ok(eq.looks.includes('trail_laurel') && eq.btn === 'Equipped' && M.equipped.includes('trail_laurel'), 'Equip: worn, and saved on the server', eq);
      await pg.waitForTimeout(400);
      ok((await inkOf(pg, '#shGrid .shCard[data-sku="trail_laurel"] canvas')) > 30, 'the laurel card has a drawn preview');
      await pg.screenshot({ path: path.join(SHOTS, 'golden_shop_laurel.png') });
      await pg.evaluate(() => G.shop.close());
      const d = await pg.evaluate(() => { const cv = document.createElement('canvas'); cv.width = 390; cv.height = 844; const c = cv.getContext('2d'); G.start('hermes'); const S = G.S, d0 = G.shop.drawn.round;
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' })); for (let i = 0; i < 60; i++) { G.step(1); G.emit('draw', c, 1, 195 - S.me.x, 422 - S.me.y); } window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd' }));
        const r = G.shop.drawn.round - d0; G.finish(); return r; });
      ok(d > 30, 'the laurel trail is drawn behind my hero in a round', d);
      ok(await pg.evaluate(() => G.golden.claim()) === false && n('hg_streak_claim').length === 2, 'a second claim is refused by the server (claimed) and changes nothing');
      ok(!errs.length && await errHidden(pg), 'the streak gift: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 6. layout ---------- */
    for (const [w, h] of [[320, 480], [360, 640], [375, 667], [390, 844], [414, 736], [480, 320], [568, 320], [740, 360], [844, 390]]) {
      const { pg, errs, ctx } = await setup(b, { w, h, streak: { days: 5, claimed: false, can_claim: false }, golden: golden({ hero: Object.assign({}, HERO, { name: 'Sixteen_chars_ab' }), mine: false }) });
      const ci = await chipInfo(pg), withC = await homeBox(pg);
      const free = ci && (ci.bottom <= ci.play.top + 0.5 || ci.y >= ci.play.bottom - 0.5 || ci.right <= ci.play.left + 0.5 || ci.x >= ci.play.right - 0.5);
      ok(ci && ci.vis && ci.h >= 44 && ci.w >= 44 && ci.x >= -0.5 && ci.right <= w + 0.5 && ci.y >= 0 && ci.bottom <= h && ci.sideways <= 0 && free && ci.hit && ci.parent === 'hkRow', w + '×' + h + ': the chip is in the day-god row, in view, ≥ 44 px, off PLAY, no sideways scroll', ci);
      ok(ci && ci.name === 'Golden Hero: Sixteen_chars_ab', w + '×' + h + ': the chip names the hero (aria-label)', ci && ci.name);
      if (w >= 740 || (w > 330 && h > w)) ok(ci && ci.caption, w + '×' + h + ': the "Golden Hero" caption is shown, inside the chip', ci);
      const bar = withC.bar ? withC.bar.top : h;
      ok(withC.play && withC.play.bottom <= bar + 0.5 && (!withC.lv || withC.lv.bottom <= bar + 0.5) && (!withC.best || withC.best.bottom <= bar + 0.5) && withC.scroll <= 0,
        w + '×' + h + ': PLAY, the Lv capsule and the map line stay above the tab bar; home does not scroll', withC);
      await pg.screenshot({ path: path.join(SHOTS, 'golden_home_' + w + 'x' + h + '.png') });
      const without = await pg.evaluate(() => { const s = G.golden.state.gold; G.golden.state.gold = null; G.golden.paint(); return s; }).then(async s => { const r = await homeBox(pg); await pg.evaluate(v => { G.golden.state.gold = v; G.golden.paint(); }, s); return r; });
      ok(without.play && Math.abs(without.play.top - withC.play.top) < 0.5 && (!without.lv || Math.abs(without.lv.top - withC.lv.top) < 0.5), w + '×' + h + ': the chip moves nothing (PLAY and the Lv capsule at the same place with and without it)', { withC, without });
      await tap(pg, '#gdChip');
      const sh = await pg.evaluate(() => { const s = document.getElementById('gdSheet'), bs = [...s.querySelectorAll('button')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
        const hero = document.getElementById('gdHero').getBoundingClientRect(), how = document.getElementById('gdHow').getBoundingClientRect();
        return { on: s.classList.contains('on'), minB: Math.min(...bs.map(r => Math.min(r.width, r.height))), side: s.scrollWidth - s.clientWidth, page: document.documentElement.scrollWidth - innerWidth, heroR: hero.right, howVisible: how.height > 0 }; });
      ok(sh.on && sh.minB >= 44 && sh.side <= 0 && sh.page <= 0 && sh.heroR <= w + 0.5 && sh.howVisible, w + '×' + h + ': the sheet fits (≥ 44 px, no sideways scroll)', sh);
      await pg.screenshot({ path: path.join(SHOTS, 'golden_sheet_' + w + 'x' + h + '.png') });
      ok(!errs.length && await errHidden(pg), w + '×' + h + ': no page errors, #err hidden', errs);
      await ctx.close();
    }
  } catch (e) { ok(false, 'exception: ' + (e && e.stack || e)); }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
