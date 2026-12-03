// tests/gold/t_shop.js — FLEECE's Stars shop (src/gold/js/95_shop.js; backend/holdor_g4.sql; the Edge Function's op 'hg_invoice').
// The server (Supabase RPCs: tg_login, hg_profile_get, hg_shop, hg_shop_equip) and the Edge Function `stars` are mocked with page.route;
// Telegram.WebApp (initData, openInvoice) is faked in an init script, and the test plays Telegram: it marks the item as paid on the
// mocked server, then answers the invoice callback with 'paid' / 'cancelled' / 'failed'. Checks: the 🛍 Shop row in Me, the sheet
// (cards with animated canvas previews, the server's titles and prices "⭐ 50", Equip / Equipped), outside Telegram "Open in Telegram"
// and nothing sent, buying (the invoice request carries only the token and the sku; openInvoice gets the server's link; after 'paid'
// the item shows owned and is worn), cancel / fail, equip one per kind (saved locally and on the server), the looks drawn on the
// player's hero in a round and on the home overlay, cosmetics change no number (the same seeded round with and without looks),
// layout (portrait and landscape: ≥ 44 px buttons, no sideways scroll), no page errors and #err hidden.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FILE = path.resolve(process.env.GOLD_HTML || path.join(__dirname, '..', '..', 'beta', 'index.html'));
const SHOTS = path.join(__dirname, '..', '..', '.shots'); fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); if (!c) fails++; };
const TOKEN = '6f0c2a9e-1b7d-4c3e-9a51-0d2e8f4b7c11', TGID = 918273645;
const ITEMS = [
  { sku: 'aura_ember', kind: 'aura', title: 'Ember aura', description: 'x', stars: 50 }, { sku: 'aura_frost', kind: 'aura', title: 'Frost aura', description: 'x', stars: 50 },
  { sku: 'aura_jade', kind: 'aura', title: 'Jade aura', description: 'x', stars: 75 }, { sku: 'trail_sparks', kind: 'trail', title: 'Spark trail', description: 'x', stars: 40 },
  { sku: 'trail_stars', kind: 'trail', title: 'Star trail', description: 'x', stars: 75 }, { sku: 'trail_petals', kind: 'trail', title: 'Petal trail', description: 'x', stars: 60 },
  { sku: 'frame_gold', kind: 'frame', title: 'Gold frame', description: 'x', stars: 25 }, { sku: 'medal_enamel', kind: 'medal', title: 'Enamel medal', description: 'x', stars: 150 }];

async function setup(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const M = { calls: [], fn: [], owned: (o.owned || []).slice(), equipped: [], n: 0, down: !!o.down, failEq: false, items: o.items || ITEMS };
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/telegram|ERR_FAILED|Failed to load resource/i.test(m.text())) errs.push(m.text()); });
  await pg.route(/telegram\.org/, r => r.abort());
  await pg.route(/supabase\.co/, async route => {
    if (M.down) return route.abort();
    const rq = route.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    let body = null; try { body = JSON.parse(rq.postData() || 'null'); } catch (e) {}
    const send = (j, st) => route.fulfill({ status: st || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(j) });
    if (/\/functions\/v1\/stars$/.test(rq.url())) {   // the Edge Function
      M.fn.push({ body, key: rq.headers().apikey || '' });
      if (!body || body.op !== 'hg_invoice' || body.token !== TOKEN) return send({ error: 'auth' }, 401);
      const it = ITEMS.find(i => i.sku === body.sku); if (!it) return send({ error: 'bad_item' }, 400);
      if (M.owned.includes(it.sku)) return send({ error: 'owned' }, 400);
      const id = '00000000-0000-4000-8000-00000000000' + (++M.n);
      return send({ ok: true, link: 'https://t.me/$test_hg:' + id, id, sku: it.sku, stars: it.stars });
    }
    const mm = rq.url().match(/\/rest\/v1\/rpc\/(\w+)$/); if (!mm) return route.abort();
    const name = mm[1]; M.calls.push({ name, body });
    if (name === 'tg_login') return send({ token: TOKEN, tg_id: TGID, name: 'Nino Test' });
    if (body && body.token && body.token !== TOKEN) return send({ error: 'auth' });
    if (name === 'hg_profile_get') return send({ name: 'Nino', country: 'GE' });
    if (name === 'hg_shop') return send({ items: M.items, owned: M.owned.slice().sort(), equipped: M.equipped.filter(s => M.owned.includes(s)).sort() });
    if (name === 'hg_shop_equip') {
      if (M.failEq) return send({ message: 'busy' }, 503);
      if (body.sku && !M.owned.includes(body.sku)) return send({ error: 'not_owned' });
      const k = s => (ITEMS.find(i => i.sku === s) || {}).kind;
      if (!body.sku) M.equipped = []; else { M.equipped = M.equipped.filter(s => k(s) !== k(body.sku)); if (body.wear) M.equipped.push(body.sku); }
      return send({ ok: true, equipped: M.equipped.slice().sort() });
    }
    return send({ message: 'no function ' + name }, 404);
  });
  if (o.tg) await pg.addInitScript(u => {
    const init = 'query_id=AAE1&user=' + encodeURIComponent(JSON.stringify(u)) + '&auth_date=1763900000&hash=0f1e2d3c4b5a69788796a5b4c3d2e1f0';
    window.__inv = [];
    window.Telegram = { WebApp: { initData: init, initDataUnsafe: { user: u, auth_date: 1763900000 }, platform: 'android', version: '8.0', ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {}, disableVerticalSwipes() {},
      HapticFeedback: { impactOccurred() {} }, openTelegramLink() {}, openInvoice(url, cb) { window.__inv.push({ url, cb }); } } };
  }, { id: TGID, first_name: 'Nino', language_code: 'en' });
  if (o.local) await pg.addInitScript(v => { if (!sessionStorage.getItem('t_seeded')) { localStorage.setItem('hg_shop', JSON.stringify(v)); sessionStorage.setItem('t_seeded', '1'); } }, o.local);
  await pg.goto('file://' + FILE); await pg.waitForFunction(() => window.G && G.net && G.shop);
  if (o.tg) await pg.waitForFunction(() => G.net.on, null, { timeout: 5000 }).catch(() => {});
  await pg.waitForTimeout(300);
  return { ctx, pg, M, errs, n: name => M.calls.filter(c => c.name === name) };
}
const tap = async (pg, sel) => { await pg.evaluate(s => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel); await pg.locator(sel).first().tap({ force: true }); await pg.waitForTimeout(250); };   // centred: the fixed tab bar covers the bottom edge
const cards = pg => pg.evaluate(() => [...document.querySelectorAll('#shGrid .shCard')].map(c => ({ sku: c.dataset.sku, title: c.querySelector('b').textContent, btn: c.querySelector('.shBtn').textContent, dis: c.querySelector('.shBtn').disabled, own: c.classList.contains('own'), wear: c.classList.contains('wear') })));
const card = async (pg, sku) => (await cards(pg)).find(c => c.sku === sku);
const toast = pg => pg.evaluate(() => document.getElementById('toast').textContent);
const errHidden = pg => pg.evaluate(() => getComputedStyle(document.getElementById('err')).display === 'none');
const inkOf = (pg, sel) => pg.evaluate(s => { const cv = document.querySelector(s); if (!cv || !cv.width) return 0; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 20) n++; return n; }, sel);
async function layout(pg, label) {
  const r = await pg.evaluate(() => { const scr = document.getElementById('hgShop'), bs = [...scr.querySelectorAll('.shBtn, .xbtn')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
    return { minH: Math.min(...bs.map(b => b.height)), minW: Math.min(...bs.map(b => b.width)), sideways: document.documentElement.scrollWidth - innerWidth, scrSide: scr.scrollWidth - scr.clientWidth,
      title: scr.querySelector('h2').textContent, pri: scr.querySelectorAll('.pri').length, cards: scr.querySelectorAll('.shCard').length,
      long: [...scr.querySelectorAll('b, .shBtn, #shNote, h2')].map(e => e.textContent).filter(t => [...t].length > 24) }; });
  ok(r.minH >= 44 && r.minW >= 44 && r.sideways <= 0 && r.scrSide <= 0, label + ': every button ≥ 44 px, no sideways scroll', r);
  ok(r.title === 'Shop' && r.pri <= 1 && r.cards === 8 && !r.long.length, label + ': a 1-word title, at most one .pri, 8 cards, short texts only', r);
}

(async () => {
  const b = await chromium.launch({ executablePath: EXE });
  try {
    /* ---------- 1. outside Telegram ---------- */
    { const { pg, M, errs, ctx } = await setup(b, {});
      await pg.waitForTimeout(400);
      const row = await pg.evaluate(() => { const e = document.getElementById('hgShopBtn'), me = document.getElementById('meScr'); me.classList.add('on'); const r = e.getBoundingClientRect(); const o = { inMe: e.parentElement.id, ib: e.classList.contains('ib'), i: e.querySelector('i').textContent, s: e.querySelector('span').textContent, h: r.height, vis: r.width > 0 }; me.classList.remove('on'); return o; });
      ok(row.inMe === 'meList' && row.ib && row.i === '🛍' && row.s === 'Shop' && row.h >= 44 && row.vis, 'the 🛍 Shop row sits in the Me page list (moved there by the core), ≥ 44 px', row);
      await tap(pg, '#tabMe'); await tap(pg, '#hgShopBtn');
      const on = await pg.evaluate(() => ({ shop: document.getElementById('hgShop').classList.contains('on'), me: document.getElementById('meScr').classList.contains('on') }));
      ok(on.shop && !on.me, 'tapping the row opens the Shop sheet (Me closes)', on);
      const cs = await cards(pg);
      ok(cs.length === 8 && cs.every(c => c.btn === 'Open in Telegram' && !/⭐/.test(c.btn)), 'offline with no server answer: 8 looks, no price invented, the button says Open in Telegram', cs.map(c => c.btn));
      await tap(pg, '#shGrid .shCard[data-sku="aura_jade"] .shBtn');
      ok(/Open in Telegram/.test(await toast(pg)) && M.fn.length === 0 && M.calls.length === 0, 'a tap outside Telegram: the toast "Open in Telegram", nothing sent', { t: await toast(pg), fn: M.fn.length, calls: M.calls.length });
      ok(/Open in Telegram/.test(await pg.textContent('#shNote')), 'the hint line: Open in Telegram to buy');
      await pg.waitForTimeout(400);
      const pv = await pg.evaluate(() => G.shop.drawn.preview);
      ok(pv > 16 && (await inkOf(pg, '#shGrid .shCard[data-sku="trail_stars"] canvas')) > 30 && (await inkOf(pg, '#shGrid .shCard[data-sku="medal_enamel"] canvas')) > 30, 'every card has a canvas preview drawn and animated', pv);
      const a1 = await inkOf(pg, '#shGrid .shCard[data-sku="aura_frost"] canvas'); const img1 = await pg.evaluate(() => document.querySelector('#shGrid .shCard[data-sku="trail_sparks"] canvas').toDataURL());
      await pg.waitForTimeout(300); const img2 = await pg.evaluate(() => document.querySelector('#shGrid .shCard[data-sku="trail_sparks"] canvas').toDataURL());
      ok(a1 > 30 && img1 !== img2, 'the previews move (the trail card changes between frames)');
      await layout(pg, 'portrait 390×844');
      await pg.screenshot({ path: path.join(SHOTS, 'shop_offline.png') });
      await tap(pg, '#hgShopX');
      ok(!(await pg.evaluate(() => document.getElementById('hgShop').classList.contains('on'))), '✕ closes the sheet');
      ok(!errs.length && await errHidden(pg), 'outside Telegram: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 2. inside Telegram: prices, buying, equipping ---------- */
    { const { pg, M, errs, ctx, n } = await setup(b, { tg: true, owned: ['frame_gold'] });
      ok(await pg.evaluate(() => G.shop.canPay()), 'inside Telegram with a session: payments are possible');
      await pg.evaluate(() => G.shop.open()); await pg.waitForTimeout(500);
      const cs = await cards(pg), price = s => (cs.find(c => c.sku === s) || {}).btn;
      ok(n('hg_shop').length >= 1 && n('hg_shop')[0].body.token === TOKEN, 'opening the sheet asks hg_shop with the session token', n('hg_shop').map(c => c.body));
      ok(price('aura_ember') === '⭐ 50' && price('medal_enamel') === '⭐ 150' && price('trail_sparks') === '⭐ 40' && cs.every(c => c.title === ITEMS.find(i => i.sku === c.sku).title), 'the cards carry the server\'s titles and prices ("⭐ 50")', cs.map(c => [c.title, c.btn]));
      ok(price('frame_gold') === 'Equip' && (await card(pg, 'frame_gold')).own, 'an owned look says Equip', await card(pg, 'frame_gold'));
      ok((await pg.textContent('#shNote')) === 'Looks only · no power', 'the hint line: Looks only · no power');
      const keep = await pg.evaluate(() => JSON.parse(localStorage.getItem('hg_shop')));
      ok(keep && keep.items.length === 8 && keep.owned.join() === 'frame_gold', 'the answer is kept in localStorage (for offline drawing)', keep && keep.owned);

      // buy: the trail of stars, paid
      await tap(pg, '#shGrid .shCard[data-sku="trail_stars"] .shBtn');
      await pg.waitForFunction(() => window.__inv.length === 1, null, { timeout: 4000 }).catch(() => {});
      const inv = await pg.evaluate(() => window.__inv.map(x => x.url));
      ok(M.fn.length === 1 && JSON.stringify(Object.keys(M.fn[0].body).sort()) === JSON.stringify(['op', 'sku', 'token']) && M.fn[0].body.op === 'hg_invoice' && M.fn[0].body.sku === 'trail_stars' && M.fn[0].body.token === TOKEN && M.fn[0].key,
        'the invoice request: op hg_invoice with the token and the sku only (no price from the client)', M.fn.map(f => f.body));
      ok(inv.length === 1 && inv[0] === 'https://t.me/$test_hg:00000000-0000-4000-8000-000000000001', 'Telegram.WebApp.openInvoice gets the server\'s link', inv);
      ok((await card(pg, 'trail_stars')).btn === '…' && (await card(pg, 'aura_jade')).dis, 'while the invoice is open: the card waits, other prices are disabled');
      M.owned.push('trail_stars');                                     // Telegram tells the server (successful_payment → hg_pay_confirm)
      await pg.evaluate(() => window.__inv[0].cb('paid'));
      await pg.waitForFunction(() => G.shop.state.owned.includes('trail_stars') && !G.shop.state.busy, null, { timeout: 6000 }).catch(() => {});
      await pg.waitForTimeout(400);
      const c1 = await card(pg, 'trail_stars');
      ok(c1.own && c1.wear && c1.btn === 'Equipped', 'after paid: hg_shop is asked again, the look is owned and worn (Equipped)', c1);
      ok(/Star trail · yours/.test(await toast(pg)), 'a short toast: ⭐ Star trail · yours', await toast(pg));
      ok(n('hg_shop_equip').some(c => c.body.sku === 'trail_stars' && c.body.wear === true && c.body.token === TOKEN) && M.equipped.includes('trail_stars'), 'the equip is saved on the server (hg_shop_equip)', n('hg_shop_equip').map(c => c.body));
      ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('hg_shop')).equipped)).includes('trail_stars'), 'and in localStorage');

      // cancel and fail
      await tap(pg, '#shGrid .shCard[data-sku="aura_ember"] .shBtn');
      await pg.waitForFunction(() => window.__inv.length === 2, null, { timeout: 4000 }).catch(() => {});
      await pg.evaluate(() => window.__inv[1].cb('cancelled')); await pg.waitForTimeout(300);
      ok(/Payment cancelled/.test(await toast(pg)) && !(await card(pg, 'aura_ember')).own && (await card(pg, 'aura_ember')).btn === '⭐ 50', 'cancelled: a toast, nothing owned, the price is back', await card(pg, 'aura_ember'));
      await tap(pg, '#shGrid .shCard[data-sku="aura_ember"] .shBtn');
      await pg.waitForFunction(() => window.__inv.length === 3, null, { timeout: 4000 }).catch(() => {});
      await pg.evaluate(() => window.__inv[2].cb('failed')); await pg.waitForTimeout(300);
      ok(/Payment failed/.test(await toast(pg)) && !(await card(pg, 'aura_ember')).own, 'failed: a toast, nothing owned', await toast(pg));

      // an already owned look (bought on another phone): the server says owned → the client reloads and wears it
      M.owned.push('aura_ember', 'aura_frost', 'medal_enamel');
      await tap(pg, '#shGrid .shCard[data-sku="aura_ember"] .shBtn'); await pg.waitForTimeout(600);
      ok((await card(pg, 'aura_ember')).wear && (await pg.evaluate(() => window.__inv.length)) === 3, 'the server says owned: no invoice, the look is loaded and worn', await card(pg, 'aura_ember'));

      // equip one per kind, take off
      await tap(pg, '#shGrid .shCard[data-sku="aura_frost"] .shBtn'); await pg.waitForTimeout(300);
      const eq1 = await pg.evaluate(() => G.shop.looks().slice().sort());
      ok(eq1.join() === 'aura_frost,trail_stars' && (await card(pg, 'aura_frost')).btn === 'Equipped' && (await card(pg, 'aura_ember')).btn === 'Equip', 'one per kind: the frost aura takes the ember aura off, the trail stays', eq1);
      await tap(pg, '#shGrid .shCard[data-sku="frame_gold"] .shBtn'); await tap(pg, '#shGrid .shCard[data-sku="medal_enamel"] .shBtn'); await pg.waitForTimeout(300);
      ok((await pg.evaluate(() => document.getElementById('stName').classList.contains('shFrame'))), 'the gold name frame shows on the home name');
      await tap(pg, '#shGrid .shCard[data-sku="frame_gold"] .shBtn'); await pg.waitForTimeout(300);
      ok((await card(pg, 'frame_gold')).btn === 'Equip' && !(await pg.evaluate(() => document.getElementById('stName').classList.contains('shFrame'))) && !M.equipped.includes('frame_gold'), 'a tap on Equipped takes it off (home name and server too)', M.equipped);
      await tap(pg, '#shGrid .shCard[data-sku="frame_gold"] .shBtn'); await pg.waitForTimeout(300);
      ok(JSON.stringify(M.equipped.slice().sort()) === JSON.stringify(['aura_frost', 'frame_gold', 'medal_enamel', 'trail_stars']), 'the server holds the worn set', M.equipped);
      await pg.screenshot({ path: path.join(SHOTS, 'shop_tg.png') });

      // the home overlay: drawn only while the bare home screen shows
      await tap(pg, '#hgShopX'); await pg.evaluate(() => { document.getElementById('meScr').classList.remove('on'); }); await pg.waitForTimeout(500);
      const h1 = await pg.evaluate(() => G.shop.drawn.home); await pg.waitForTimeout(400); const h2 = await pg.evaluate(() => G.shop.drawn.home);
      ok(h2 > h1 && (await inkOf(pg, '#hgShopFx')) > 50, 'home: the overlay draws the worn looks round the medallion', [h1, h2]);
      await pg.screenshot({ path: path.join(SHOTS, 'shop_home.png') });
      await pg.evaluate(() => G.shop.open()); await pg.waitForTimeout(300);
      const h3 = await pg.evaluate(() => G.shop.drawn.home); await pg.waitForTimeout(400); const h4 = await pg.evaluate(() => G.shop.drawn.home);
      ok(h3 === h4 && (await inkOf(pg, '#hgShopFx')) === 0, 'another screen over home: the overlay stops and is cleared', [h3, h4]);
      await pg.evaluate(() => G.shop.close());

      // a round: the looks on the player's hero
      await pg.evaluate(() => { G.start('thor'); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' })); });
      await pg.waitForTimeout(900);
      const rd = await pg.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd' })); return { n: G.shop.drawn.round, t: G.S.t }; });
      ok(rd.n > 10, 'in a round the worn looks are drawn on the player\'s hero (G.on draw)', rd);
      { const a = await pg.evaluate(() => G.shop.drawn.home); await pg.waitForTimeout(300); const z = await pg.evaluate(() => G.shop.drawn.home); ok(a === z, 'during a round the home overlay is not drawn', [a, z]); }
      await pg.screenshot({ path: path.join(SHOTS, 'shop_round.png') });
      await pg.evaluate(() => G.finish()); await pg.waitForTimeout(300);
      ok(!errs.length && await errHidden(pg), 'inside Telegram: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 3. cosmetics change no number: the same seeded round with and without looks ---------- */
    { const { pg, errs, ctx } = await setup(b, { local: { items: ITEMS, owned: ['aura_jade', 'trail_petals', 'frame_gold', 'medal_enamel'], equipped: ['aura_jade', 'trail_petals', 'frame_gold', 'medal_enamel'] } });
      ok((await pg.evaluate(() => G.shop.looks().slice().sort().join())) === 'aura_jade,frame_gold,medal_enamel,trail_petals', 'offline: the looks kept in localStorage are worn (drawn on this phone only)');
      await pg.evaluate(() => G.shop.open()); await pg.waitForTimeout(200);
      const off = await cards(pg);
      ok(off.find(c => c.sku === 'aura_ember').btn === '⭐ 50' && off.find(c => c.sku === 'aura_jade').btn === 'Equipped', 'offline with a kept server answer: its prices and the owned looks show', off.map(c => c.btn));
      await pg.evaluate(() => G.shop.close());
      const res = await pg.evaluate(() => {
        const cv = document.createElement('canvas'); cv.width = 390; cv.height = 844; const c = cv.getContext('2d');
        const run = withLooks => {
          if (!withLooks) { G.shop.state.equipped.length = 0; }
          G.setMap(7); G.rnd.seed(12345); G.start('thor'); const S = G.S; let drawn0 = G.shop.drawn.round;
          for (let i = 0; i < 1800; i++) {
            if (i % 300 === 0) { for (const k of ['w', 'a', 's', 'd']) window.dispatchEvent(new KeyboardEvent('keyup', { key: k })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'wasd'[(i / 300) % 4] })); }
            G.step(1);
            if (i % 3 === 0) G.emit('draw', c, 1, 195 - S.me.x, 422 - S.me.y);
          }
          for (const k of ['w', 'a', 's', 'd']) window.dispatchEvent(new KeyboardEvent('keyup', { key: k }));
          const snap = JSON.stringify({ t: S.t, minted: S.minted, total: G.total(), ps: S.ps.map(p => [p.name, p.god, +p.x.toFixed(6), +p.y.toFixed(6), p.carry, p.bank, p.score || 0, +(p.mult || 1).toFixed(6), p.robs, p.lost]), coins: S.coins.map(q => [+q.x.toFixed(3), +q.y.toFixed(3), q.v]) });
          G.finish(); return { snap, drawn: G.shop.drawn.round - drawn0 };
        };
        const a = run(true), bb = run(false);
        window.__ctl = false; G.on('draw', () => { if (window.__ctl) G.rnd(); }); window.__ctl = true; const ctl = run(false); window.__ctl = false;   // control: a draw hook that did touch the game's dice would show
        return { same: a.snap === bb.snap, control: ctl.snap !== bb.snap, drawnWith: a.drawn, drawnWithout: bb.drawn, conserved: JSON.parse(a.snap).total === JSON.parse(a.snap).minted, len: a.snap.length };
      });
      ok(res.drawnWith > 100 && res.drawnWithout === 0, 'the seeded round ran with the looks drawn (and without them, none)', res);
      ok(res.same && res.conserved && res.control, 'cosmetics change no number: the same seeded round gives the same positions, carry, bank, score, robs and coins (a control hook that rolls G.rnd does change them)', res);
      await pg.evaluate(() => G.setMap(null));
      ok(!errs.length && await errHidden(pg), 'the seeded rounds: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 5. inside Telegram with no connection: not "Open in Telegram" ---------- */
    { const { pg, M, errs, ctx } = await setup(b, { tg: true, down: true });
      ok(await pg.evaluate(() => G.shop.inTG() && !G.shop.canPay()), 'in Telegram with the server down: inTG, no payments');
      await pg.evaluate(() => G.shop.open()); await pg.waitForTimeout(300);
      const cs = await cards(pg);
      ok(cs.every(c => c.btn === 'Offline' && !c.dis), 'no cached answer: the buttons say Offline (tappable), never Open in Telegram', cs.map(c => c.btn));
      ok(/No connection/.test(await pg.textContent('#shNote')), 'the hint line: No connection', await pg.textContent('#shNote'));
      await tap(pg, '#shGrid .shCard[data-sku="aura_jade"] .shBtn');
      ok(/No connection · try again/.test(await toast(pg)) && M.fn.length === 0, 'a tap: the toast No connection · try again, nothing sent to the Edge Function', await toast(pg));
      M.down = false; await pg.evaluate(() => G.net.login(true)); await pg.waitForFunction(() => G.shop.canPay() && G.shop.state.items.length === 8, null, { timeout: 5000 }).catch(() => {});
      await pg.waitForTimeout(300);
      ok((await card(pg, 'aura_jade')).btn === '⭐ 75', 'the connection back: the server\'s prices show', await card(pg, 'aura_jade'));
      ok(!errs.length && await errHidden(pg), 'no connection: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 6. another account's local looks, a withdrawn look, equip replay, an invoice with no callback, 320×480 ---------- */
    { const items = ITEMS.map(i => Object.assign({ sold: i.sku !== 'trail_petals' && i.sku !== 'aura_jade' }, i)).filter(i => i.sku !== 'aura_jade');
      const { pg, M, errs, ctx, n } = await setup(b, { tg: true, w: 320, h: 480, owned: ['trail_petals'], items, local: { u: 'someone_else', items: ITEMS, owned: ['aura_jade', 'medal_enamel'], equipped: ['aura_jade', 'medal_enamel'] } });
      ok(!(await pg.evaluate(() => G.shop.state.owned.includes('aura_jade') || G.shop.state.owned.includes('medal_enamel'))), 'a localStorage entry of another Telegram account is ignored (its looks are not worn)', await pg.evaluate(() => G.shop.state.owned));
      await pg.evaluate(() => G.shop.open()); await pg.waitForTimeout(500);
      const cs = await cards(pg);
      ok(cs.length === 7 && (cs.find(c => c.sku === 'trail_petals') || {}).btn === 'Equip' && !cs.some(c => c.sku === 'aura_jade'), 'a withdrawn look I own shows with Equip and no price; one I do not own is not shown', cs.map(c => [c.sku, c.btn]));
      const lay = await pg.evaluate(() => { const scr = document.getElementById('hgShop'); scr.scrollTop = scr.scrollHeight;
        const ts = [...scr.querySelectorAll('.shCard b')].map(e => ({ t: e.textContent, cut: e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 }));
        const nr = document.getElementById('shNote').getBoundingClientRect(), pl = document.getElementById('tabPlay'), pr = pl && pl.offsetParent ? pl.getBoundingClientRect() : null;
        const cv = scr.querySelector('.shCard canvas');
        return { cut: ts.filter(x => x.cut).map(x => x.t), under: pr ? !(nr.bottom <= pr.top || nr.top >= pr.bottom || nr.right <= pr.left || nr.left >= pr.right) : false, cw: cv.clientWidth, w: cv.width }; });
      ok(!lay.cut.length, '320×480: every server title is read whole (no ellipsis)', lay);
      ok(!lay.under, '320×480: the last line is not under the raised Play tab', lay);
      ok(lay.w === Math.round(lay.cw * 2), 'the previews are drawn at the card\'s CSS size × DPR', lay);
      await pg.screenshot({ path: path.join(SHOTS, 'shop_320.png') });
      // equip while the server fails: pending, replayed when the net comes back
      M.failEq = true;
      await tap(pg, '#shGrid .shCard[data-sku="trail_petals"] .shBtn'); await pg.waitForTimeout(400);
      ok((await pg.evaluate(() => G.shop.state.pendingEq && G.shop.looks().join() === 'trail_petals')) && !M.equipped.length, 'an equip whose call fails stays worn locally and pending', M.equipped);
      await pg.evaluate(() => G.shop.load()); await pg.waitForTimeout(400);
      ok((await pg.evaluate(() => G.shop.looks().join())) === 'trail_petals', 'a load() does not throw the pending equip away');
      M.failEq = false; await pg.evaluate(() => G.emit('net', true)); await pg.waitForTimeout(800);
      ok(M.equipped.join() === 'trail_petals' && !(await pg.evaluate(() => G.shop.state.pendingEq)), 'the net back: the pending equip is replayed to the server', M.equipped);
      // quick toggles: the server ends with the last tap
      await pg.evaluate(() => { G.shop.equip('trail_petals', false); G.shop.equip('trail_petals', true); G.shop.equip('trail_petals', false); }); await pg.waitForTimeout(800);
      ok(!M.equipped.length && !(await pg.evaluate(() => G.shop.looks().length)), 'three quick taps: the server and the phone end on the last one (off)', M.equipped);
      // an invoice whose callback never comes
      await pg.evaluate(() => { G.shop.invoiceWait = 600; }); const before = n('hg_shop').length;
      await tap(pg, '#shGrid .shCard[data-sku="aura_ember"] .shBtn');
      await pg.waitForFunction(() => window.__inv.length === 1, null, { timeout: 4000 }).catch(() => {});
      await pg.waitForFunction(() => !G.shop.state.busy, null, { timeout: 8000 }).catch(() => {});
      ok(!(await pg.evaluate(() => G.shop.state.busy)) && n('hg_shop').length > before && (await card(pg, 'aura_ember')).btn === '⭐ 50' && !(await card(pg, 'aura_ember')).dis, 'Telegram never calls back: the shop unlocks after the timeout and asks the server again', await card(pg, 'aura_ember'));
      ok(!errs.length && await errHidden(pg), '320×480: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 4. landscape ---------- */
    { const { pg, errs, ctx } = await setup(b, { tg: true, w: 844, h: 390 });
      await pg.evaluate(() => G.shop.open()); await pg.waitForTimeout(500);
      await layout(pg, 'landscape 844×390');
      await pg.screenshot({ path: path.join(SHOTS, 'shop_landscape.png') });
      ok(!errs.length && await errHidden(pg), 'landscape: no page errors, #err hidden', errs);
      await ctx.close(); }
  } catch (e) { ok(false, 'exception: ' + (e && e.stack || e)); }
  finally { await b.close(); }
  console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
