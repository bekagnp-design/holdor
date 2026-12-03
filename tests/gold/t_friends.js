// tests/gold/t_friends.js — FLEECE Friends (src/gold/js/67_friends.js; backend/holdor_g6.sql).
// The server (tg_login, hg_profile_get, hg_friend_code, hg_friend_add, hg_friend_remove, hg_seen, hg_friends) is mocked with page.route;
// Telegram.WebApp (initData, initDataUnsafe.start_param, openTelegramLink) is faked in an init script. Checks: outside Telegram the
// Online page says "Open in Telegram" and sends nothing; inside it the list (avatar canvas, flag + name, status dot + word, online
// first), the refresh on open and every period while open (not while closed), the heartbeat (at login, on a period, playing = true
// in a round, false after), "＋ Add friends" (the share sheet with startapp=f_<code> and a short line), the start_param f_<code>
// (after login the app peeks whose code it is and asks "Invites you · ADD FRIEND"; ADD adds with a toast, ✕ drops it; once per
// launch; already friends / own / bad links; no profile: ADD goes through the profile sheet; the code survives a launch in
// localStorage; 'room_' links never add a friend), a long press on Add takes a new code, the heartbeat stops while Telegram says
// the app is not active, the empty state, a friend's sheet (PLAY TOGETHER for an online friend: a new room + its invite link
// through G.online; "In a round now" and no button for a playing friend; nothing for an away friend), Remove with a second tap,
// no Telegram id anywhere on the page, the layout (320x480, 390x844, 844x390, 667x375, 640x360: the page does not scroll, the list
// does, nothing under the tab bar, buttons >= 44 px, one .pri; the friend's sheet fits and covers the tab bar), no page errors.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FILE = path.resolve(process.env.GOLD_HTML || path.join(__dirname, '..', '..', 'beta', 'index.html'));
const SHOTS = path.join(__dirname, '..', '..', '.shots'); fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); if (!c) fails++; };
const TOKEN = '5b1d7c2e-3a4f-4e6d-8b9a-0c1d2e3f4a5b', TGID = 731905264, CODE = 'k7m2qpz9', CODE2 = 'n3wcde22';
const F = (fid, name, country, god, status, ago_min, best_week) => ({ fid: '00000000-0000-4000-8000-' + String(fid).padStart(12, '0'), name, country, flag: '', god, status, ago_min, best_week });
const FRIENDS = () => [
  F(3, 'Luka', 'DE', 'loki', 'today', 125, null), F(1, 'Ana', 'UA', 'hermes', 'online', 0, 240), F(2, 'Giorgi', 'GE', 'thor', 'playing', 0, 90),
  F(4, 'Mariam', 'FR', null, 'week', 3 * 1440 + 100, null), F(5, 'Dato', 'GE', 'amirani', 'away', null, null)];
const MANY = () => Array.from({ length: 14 }, (_, i) => F(100 + i, 'Friend' + i, ['GE', 'UA', 'DE', 'TR'][i % 4], ['thor', 'loki', 'hermes', 'amirani'][i % 4], ['online', 'playing', 'today', 'week', 'away'][i % 5], i % 5 < 2 ? 0 : i * 40, null));

async function setup(b, o) {
  o = o || {};
  const ctx = await b.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: true, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const M = { calls: [], friends: o.friends ? o.friends() : FRIENDS(), profile: o.noProfile ? {} : { name: 'Nino', country: 'GE' } };
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/telegram|ERR_FAILED|Failed to load resource|WebSocket/i.test(m.text())) errs.push(m.text()); });
  await pg.route(/telegram\.org/, r => r.abort());
  await pg.route(/supabase\.co/, async route => {
    const rq = route.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    let body = null; try { body = JSON.parse(rq.postData() || 'null'); } catch (e) {}
    const send = (j, st) => route.fulfill({ status: st || 200, contentType: 'application/json', headers: cors, body: JSON.stringify(j) });
    const mm = rq.url().match(/\/rest\/v1\/rpc\/(\w+)$/); if (!mm) return route.abort();
    const name = mm[1]; M.calls.push({ name, body, at: Date.now() });
    if (name === 'tg_login') return send({ token: TOKEN, tg_id: TGID, name: 'Nino Test' });
    if (body && body.token && body.token !== TOKEN) return send({ error: 'auth' });
    if (name === 'hg_profile_get') return send(M.profile);
    if (name === 'hg_profile_set') { M.profile = { name: body.name, country: body.country }; return send({ ok: true, name: body.name, country: body.country }); }
    if (name === 'hg_friend_code') { if (!M.profile.name) return send({ error: 'no_profile' }); if (body.renew) M.code = CODE2; return send({ code: M.code || CODE }); }
    if (name === 'hg_friends') return send({ friends: M.friends, max: 100 });
    if (name === 'hg_seen') return send({ ok: true, saved: true });
    if (name === 'hg_friend_add') {
      const c = String(body.code || '').toLowerCase().replace(/^f_/, '');
      if (c === CODE) return send({ error: 'self' });
      if (c !== 'abcd2345') return send({ error: 'bad_code' });
      const f = F(77, 'Tamar', 'GE', 'hermes', 'online', 0, null), had = M.friends.some(x => x.fid === f.fid);
      if (body.peek) return send({ ok: true, peek: true, already: had, friend: { name: 'Tamar', country: 'GE', flag: '🇬🇪', god: 'hermes' } });
      if (!M.profile.name) return send({ error: 'no_profile' });
      if (had) return send({ ok: true, already: true, friend: { fid: f.fid, name: 'Tamar', country: 'GE', flag: '🇬🇪' } });
      M.friends.unshift(f);
      return send({ ok: true, friend: { fid: f.fid, name: 'Tamar', country: 'GE', flag: '🇬🇪' } });
    }
    if (name === 'hg_friend_remove') { const n = M.friends.length; M.friends = M.friends.filter(f => f.fid !== body.fid); return send({ ok: true, removed: M.friends.length < n }); }
    return send({ message: 'no function ' + name }, 404);
  });
  await pg.addInitScript(p => { window.HG_FRIENDS_MS = p.fr; window.HG_SEEN_MS = p.seen; }, { fr: o.frMs || 30000, seen: o.seenMs || 60000 });
  if (o.tg) await pg.addInitScript(a => {
    const init = 'query_id=AAE1&user=' + encodeURIComponent(JSON.stringify(a.u)) + '&auth_date=1763900000&hash=0f1e2d3c4b5a69788796a5b4c3d2e1f0';
    window.__links = []; window.__ev = {};
    const un = { user: a.u, auth_date: 1763900000 }; if (a.sp) un.start_param = a.sp;
    window.Telegram = { WebApp: { initData: init, initDataUnsafe: un, platform: 'android', version: '8.0', ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {}, disableVerticalSwipes() {},
      HapticFeedback: { impactOccurred() {}, notificationOccurred() {}, selectionChanged() {} }, openTelegramLink(u) { window.__links.push(u); },
      onEvent(n, f) { (window.__ev[n] = window.__ev[n] || []).push(f); }, offEvent(n, f) { window.__ev[n] = (window.__ev[n] || []).filter(x => x !== f); } } };
  }, { u: { id: TGID, first_name: 'Nino', language_code: 'en' }, sp: o.sp || '' });
  if (o.pend) await pg.addInitScript(c => { try { localStorage.setItem('hg_fr_pend', JSON.stringify({ c, t: Date.now(), acc: false })); } catch (e) {} }, o.pend);
  if (o.online) await pg.addInitScript(() => { window.HG_ONLINE_URL = 'ws://127.0.0.1:9/realtime'; });
  await pg.goto('file://' + FILE); await pg.waitForFunction(() => window.G && G.friends);
  if (o.tg) await pg.waitForFunction(() => G.net.on, null, { timeout: 5000 }).catch(() => {});
  await pg.waitForTimeout(400);
  return { ctx, pg, M, errs, n: name => M.calls.filter(c => c.name === name) };
}
const tap = async (pg, sel) => { await pg.locator(sel).first().tap({ force: true }); await pg.waitForTimeout(250); };
const toast = pg => pg.evaluate(() => document.getElementById('toast').textContent);
const errHidden = pg => pg.evaluate(() => getComputedStyle(document.getElementById('err')).display === 'none');
const rows = pg => pg.evaluate(() => [...document.querySelectorAll('#frList .frR')].map(r => ({ fid: r.dataset.fid, n: r.querySelector('.frN').textContent, s: r.querySelector('.frS').textContent,
  cls: r.querySelector('.frS').className, dot: getComputedStyle(r.querySelector('.frS'), '::before').backgroundColor, h: r.getBoundingClientRect().height })));
const ink = (pg, sel) => pg.evaluate(s => { const cv = document.querySelector(s); if (!cv || !cv.width) return 0; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 20) n++; return n; }, sel);
const openOnline = async pg => { await tap(pg, '#tabOnline'); await pg.waitForTimeout(400); };
const sheet = pg => pg.evaluate(() => ({ on: document.getElementById('frSheet').classList.contains('on'), name: document.querySelector('#frSheet h2').textContent, st: document.getElementById('frSt').textContent,
  go: getComputedStyle(document.getElementById('frGo')).display !== 'none' ? document.getElementById('frGo').textContent : '', rm: getComputedStyle(document.getElementById('frRm')).display !== 'none',
  hint: getComputedStyle(document.getElementById('frHint')).display !== 'none' ? document.getElementById('frHint').textContent : '' }));
const waitSheet = pg => pg.waitForFunction(() => document.getElementById('frSheet').classList.contains('on'), null, { timeout: 4000 }).catch(() => {});
async function sheetFits(pg, label) {
  const r = await pg.evaluate(() => {
    const s = document.getElementById('frSheet'), at = id => { const e = document.getElementById(id); if (!e || getComputedStyle(e).display === 'none') return true; const q = e.getBoundingClientRect();
      if (q.bottom > innerHeight || q.top < 0) return false; for (const fy of [0.2, 0.5, 0.8]) for (const fx of [0.1, 0.5, 0.9]) { const h = document.elementFromPoint(q.left + q.width * fx, q.top + q.height * fy); if (!h || !(h === e || e.contains(h))) return false; } return true; };
    return { over: s.scrollHeight - s.clientHeight, go: at('frGo'), rm: at('frRm'), x: at('frX'), inner: innerWidth + 'x' + innerHeight };
  });
  ok(r.over <= 1 && r.go && r.rm && r.x, label + ": the friend's sheet fits, and its buttons (PLAY TOGETHER, Remove, ✕) are on top of everything (nothing of the tab bar)", r);
}
async function layout(pg, label) {
  const r = await pg.evaluate(() => {
    const s = document.getElementById('onlineScr'), L = document.getElementById('frList'), tb = document.getElementById('titleLinks').getBoundingClientRect(), disc = document.getElementById('tabPlay');
    const dr = disc ? disc.getBoundingClientRect() : null, box = document.getElementById('frBox').getBoundingClientRect();
    const btns = [...s.querySelectorAll('button')].filter(e => e.offsetParent && getComputedStyle(e).display !== 'none').map(e => { const q = e.getBoundingClientRect(); return { id: e.id, h: Math.round(q.height), w: Math.round(q.width) }; });
    const rowsV = [...L.querySelectorAll('.frR')].map(e => e.getBoundingClientRect());
    const vis = [...s.children].filter(e => getComputedStyle(e).display !== 'none').map(e => { const q = e.getBoundingClientRect(); return { id: e.id || e.className, t: Math.round(q.top), b: Math.round(q.bottom), l: Math.round(q.left), r: Math.round(q.right) }; });
    const lr = L.getBoundingClientRect();
    return { pageScroll: s.scrollHeight - s.clientHeight, side: document.documentElement.scrollWidth - innerWidth, scrSide: s.scrollWidth - s.clientWidth, listScrolls: L.scrollHeight > L.clientHeight + 2,
      boxBottom: Math.round(box.bottom), listBottom: Math.round(lr.bottom), tabTop: Math.round(tb.top), discTop: dr ? Math.round(dr.top) : 9999, discL: dr ? dr.left : 0, discR: dr ? dr.right : 0, boxL: box.left, boxR: box.right,
      minBtn: Math.min(...btns.map(x => Math.min(x.h, x.w))), btns, rowsShown: rowsV.filter(q => q.top >= lr.top - 1 && q.bottom <= lr.bottom + 1).length, rowH: rowsV.length ? Math.round(rowsV[0].height) : 0,
      pri: s.querySelectorAll('.pri').length, vis, inner: innerWidth + 'x' + innerHeight };
  });
  const overDisc = r.discL < r.boxR && r.discR > r.boxL;   // the raised Play disc sits over the list's columns
  ok(r.pageScroll <= 1 && r.side <= 0 && r.scrSide <= 0, label + ': the Online page does not scroll (no sideways either)', r);
  ok(r.boxBottom <= r.tabTop && (!overDisc || r.boxBottom <= r.discTop + 1), label + ': the friends box ends above the tab bar and its raised disc', { box: r.boxBottom, tab: r.tabTop, disc: r.discTop, overDisc });
  ok(r.listScrolls && r.rowsShown >= 2 && r.rowH >= 48, label + ': the list scrolls by itself and shows at least 2 rows of >= 48 px', { scrolls: r.listScrolls, shown: r.rowsShown, rowH: r.rowH });
  ok(r.minBtn >= 44 && r.pri === 1, label + ': every button >= 44 px, one .pri (PLAY ONLINE)', { min: r.minBtn, pri: r.pri, btns: r.btns });
  return r;
}

(async () => {
  const b = await chromium.launch({ executablePath: EXE });
  try {
    /* ---------- 1. outside Telegram ---------- */
    { const { pg, M, errs, ctx } = await setup(b, {});
      await openOnline(pg);
      const v = await pg.evaluate(() => ({ note: document.getElementById('frNote').textContent, noteOn: !document.getElementById('frNote').hidden, add: !document.getElementById('frAdd').hidden,
        list: !document.getElementById('frList').hidden, head: document.querySelector('#frHead b').firstChild.textContent, inPage: document.getElementById('frBox').parentElement.id }));
      ok(v.inPage === 'onlineScr' && v.head === 'Friends', 'the Friends box sits on the Online page under PLAY ONLINE, titled "Friends"', v);
      ok(v.note === 'Open in Telegram' && v.noteOn && !v.add && !v.list, 'outside Telegram: one line "Open in Telegram", no Add button, no list', v);
      ok(M.calls.length === 0, 'outside Telegram nothing is sent', M.calls.map(c => c.name));
      const below = await pg.evaluate(() => { const p = document.getElementById('onPlay').getBoundingClientRect(), f = document.getElementById('frBox').getBoundingClientRect(); return f.top >= p.bottom; });
      ok(below, 'the Friends box is below PLAY ONLINE');
      await pg.screenshot({ path: path.join(SHOTS, 'friends_offline.png') });
      ok(!errs.length && await errHidden(pg), 'outside Telegram: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 2. inside Telegram: the list, refresh, heartbeat, Add ---------- */
    { const { pg, M, errs, ctx, n } = await setup(b, { tg: true, frMs: 1500, seenMs: 2000 });
      await pg.waitForTimeout(300);
      ok(n('hg_seen').length >= 1 && n('hg_seen')[0].body.token === TOKEN && n('hg_seen')[0].body.playing === false, 'a heartbeat at login: hg_seen(token, playing false)', n('hg_seen').map(c => c.body));
      ok(n('hg_friends').length === 0, 'the list is not asked while the Online page is closed', n('hg_friends').length);
      await openOnline(pg);
      ok(n('hg_friends').length === 1 && n('hg_friends')[0].body.token === TOKEN, 'opening the Online page asks hg_friends with the session token', n('hg_friends').map(c => c.body));
      const rs = await rows(pg);
      ok(rs.map(r => r.n).join('|') === '🇺🇦 Ana|🇬🇪 Giorgi|🇩🇪 Luka|🇫🇷 Mariam|🇬🇪 Dato', 'rows: flag + name, online first, then playing, today, week, away', rs.map(r => r.n));
      ok(rs.map(r => r.s).join('|') === 'Online|Playing|2 h ago|3 d ago|Away', 'statuses: Online, Playing, 2 h ago, 3 d ago, Away', rs.map(r => r.s));
      ok(rs[0].dot === 'rgb(48, 209, 88)' && rs[1].dot === 'rgb(245, 196, 81)' && rs[2].dot !== rs[0].dot && rs[2].dot !== rs[1].dot, 'the dot: green Online, gold Playing, grey otherwise', rs.map(r => r.dot));
      ok(rs.every(r => r.h >= 48), 'every row >= 48 px', rs.map(r => r.h));
      ok(await ink(pg, '#frList .frR:nth-child(1) canvas') > 40 && await ink(pg, '#frList .frR:nth-child(4) canvas') > 40, 'avatars are drawn (a god disc, and a letter disc for a friend with no round yet)');
      ok((await pg.textContent('#frHead small')) === '2 online', 'the header counts the friends on now ("2 online")', await pg.textContent('#frHead small'));
      ok(n('hg_friend_code').length >= 1, 'the friend code is fetched when the page opens');
      await pg.waitForTimeout(3400);
      const k = n('hg_friends').length;
      ok(k >= 3, 'while open, the list refreshes on its period', k);
      const beats = n('hg_seen').length;
      ok(beats >= 2, 'the heartbeat repeats on its period while the app is visible', beats);
      // Add friends
      await tap(pg, '#frAdd');
      const L = await pg.evaluate(() => window.__links.slice());
      const u = L.length ? new URL(L[0]) : null;
      ok(u && u.origin + u.pathname === 'https://t.me/share/url' && u.searchParams.get('url') === 'https://t.me/HoldorTDBot/play?startapp=f_' + CODE && u.searchParams.get('text').length <= 40 && !/HOLDOR|undefined/i.test(u.searchParams.get('text')),
        '＋ Add friends opens the Telegram share sheet with startapp=f_<code> and one short line', L);
      ok(!L.join().includes(String(TGID)), 'the link carries no Telegram id');
      ok(!(await pg.evaluate(() => document.getElementById('frAdd').disabled)), 'the Add button is enabled once the code is there');
      // a long press on Add: a new code (old links stop)
      await pg.evaluate(() => document.getElementById('frAdd').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await pg.waitForTimeout(1000);
      await pg.evaluate(() => document.getElementById('frAdd').dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));
      ok(n('hg_friend_code').some(c => c.body.renew === true) && (await pg.evaluate(() => G.friends.shareUrl())).endsWith('f_' + CODE2) && /New invite link/.test(await toast(pg)),
        'a long press on Add asks a new code (renew) and the next link carries it', [n('hg_friend_code').map(c => c.body), await toast(pg)]);
      // Telegram says the app is not active (minimised): no heartbeat; back: one at once
      await pg.evaluate(() => { Telegram.WebApp.isActive = false; }); const b0 = n('hg_seen').length; await pg.waitForTimeout(2600);
      ok(n('hg_seen').length === b0, 'not active (minimised in Telegram): no heartbeat', [b0, n('hg_seen').length]);
      await pg.evaluate(() => { Telegram.WebApp.isActive = true; for (const f of window.__ev.activated || []) f(); }); await pg.waitForTimeout(300);
      ok(n('hg_seen').length === b0 + 1, "active again ('activated'): a heartbeat at once", [b0, n('hg_seen').length]);
      await pg.screenshot({ path: path.join(SHOTS, 'friends_list.png') });
      // close the page: no more refreshes
      await tap(pg, '#onlineX'); const k1 = n('hg_friends').length; await pg.waitForTimeout(2200);
      ok(n('hg_friends').length === k1, 'closed: the list is not refreshed any more', [k1, n('hg_friends').length]);
      // a round: playing = true, after it false
      await pg.evaluate(() => G.start('thor')); await pg.waitForTimeout(3000);
      ok(n('hg_seen').some(c => c.body.playing === true), 'during a round the heartbeat says playing true', n('hg_seen').map(c => c.body.playing));
      await pg.evaluate(() => G.finish()); await pg.waitForTimeout(3000);
      const last = n('hg_seen').slice(-1)[0];
      ok(last && last.body.playing === false, 'after the round it says playing false again', n('hg_seen').map(c => c.body.playing));
      const gaps = n('hg_seen').slice(1).map((c, i) => c.at - n('hg_seen')[i].at);
      ok(gaps.every(g => g >= 1400), 'heartbeats never come in bursts (spaced by the period / the 12 s floor)', gaps);
      ok(!(await pg.evaluate(t => document.body.innerText.includes(t), String(TGID))), 'no Telegram id anywhere on the page');
      ok(!errs.length && await errHidden(pg), 'inside Telegram: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 3. the invite link: start_param f_<code> ---------- */
    { const { pg, M, errs, ctx, n } = await setup(b, { tg: true, sp: 'f_ABCD2345' });
      await waitSheet(pg);
      const pk = n('hg_friend_add');
      ok(pk.length === 1 && pk[0].body.code === 'abcd2345' && pk[0].body.peek === true && pk[0].body.token === TOKEN, 'start_param f_<code>: after login the app asks whose code it is (peek), nothing added yet', pk.map(c => c.body));
      const s0 = await sheet(pg);
      ok(s0.on && s0.name === '🇬🇪 Tamar' && s0.st === 'Invites you' && s0.go === 'ADD FRIEND' && !s0.rm && !s0.hint, 'the invite: "🇬🇪 Tamar · Invites you" with ADD FRIEND, no Remove', s0);
      ok(await pg.evaluate(() => document.querySelectorAll('#frSheet .pri').length === 1), 'ADD FRIEND is the sheet\'s one .pri');
      ok(await ink(pg, '#frBig') > 200, 'the inviter\'s avatar is drawn');
      await pg.screenshot({ path: path.join(SHOTS, 'friends_invite.png') });
      await tap(pg, '#frGo'); await pg.waitForTimeout(400);
      const ad = n('hg_friend_add').filter(c => !c.body.peek);
      ok(ad.length === 1 && ad[0].body.code === 'abcd2345' && (await toast(pg)) === '🤝 Tamar added' && !(await sheet(pg)).on, 'ADD FRIEND: hg_friend_add, a toast "🤝 Tamar added", the sheet closes', [ad.map(c => c.body), await toast(pg)]);
      ok(await pg.evaluate(() => G.friends.pending() === null), 'the code is no longer kept once added');
      ok(!(await pg.evaluate(() => G.online && G.online.phase !== 'off')), 'a friend link does not open an online room');
      await openOnline(pg);
      ok((await rows(pg)).slice(0, 2).some(r => r.n === '🇬🇪 Tamar'), 'the new friend is in the list, with the online ones at the top', (await rows(pg)).map(r => r.n));
      await pg.reload(); await pg.waitForFunction(() => window.G && G.friends && G.net.on, null, { timeout: 5000 }).catch(() => {}); await pg.waitForTimeout(600);
      ok(n('hg_friend_add').length === 2 && !(await sheet(pg)).on, 'a reload in the same launch asks nothing again', n('hg_friend_add').length);
      ok(!errs.length && await errHidden(pg), 'f_ link: no page errors', errs);
      await ctx.close(); }
    { const { pg, ctx, n } = await setup(b, { tg: true, sp: 'f_abcd2345' });
      await waitSheet(pg); await tap(pg, '#frX');
      ok(!(await sheet(pg)).on && n('hg_friend_add').every(c => c.body.peek) && await pg.evaluate(() => G.friends.pending() === null), '✕ on the invite: nothing added, the code dropped');
      await ctx.close(); }
    { const { pg, ctx, n } = await setup(b, { tg: true, sp: 'f_abcd2345', friends: () => [F(77, 'Tamar', 'GE', 'hermes', 'online', 0, null)] });
      await pg.waitForTimeout(500);
      ok(!(await sheet(pg)).on && /Already friends/.test(await toast(pg)) && n('hg_friend_add').length === 1, 'a link of someone already a friend: "Already friends", no sheet', await toast(pg));
      await ctx.close(); }
    { const { pg, ctx, n } = await setup(b, { tg: true, sp: 'f_zzzz2345' });
      await pg.waitForTimeout(500);
      ok(!(await sheet(pg)).on && (await toast(pg)) === 'Invite link not valid', 'a bad or dead link: "Invite link not valid"', await toast(pg));
      await ctx.close(); }
    { const { pg, ctx, n } = await setup(b, { tg: true, sp: 'room_abc123' });
      await pg.waitForTimeout(400);
      ok(n('hg_friend_add').length === 0, "a room_ link never adds a friend (90_online's room links unchanged)");
      await pg.evaluate(() => G.online && G.online.leave && G.online.leave());
      await ctx.close(); }
    { const { pg, ctx, n, M } = await setup(b, { tg: true, sp: 'f_abcd2345', noProfile: true });
      await waitSheet(pg);
      ok((await sheet(pg)).go === 'ADD FRIEND', 'no profile yet: the invite shows all the same');
      await tap(pg, '#frGo'); await pg.waitForTimeout(300);
      const pf = await pg.evaluate(() => ({ pend: G.friends.pending(), prof: !!document.querySelector('.hgScr.on'), sheet: document.getElementById('frSheet').classList.contains('on') }));
      ok(pf.pend && pf.pend.acc === true && pf.prof && !pf.sheet && n('hg_friend_add').filter(c => !c.body.peek).length === 0, 'ADD without a profile: the profile sheet opens first, the accepted code is kept', pf);
      M.profile = { name: 'Nino', country: 'GE' };
      await pg.evaluate(() => { G.profile = G.profile || {}; G.profile.name = 'Nino'; G.profile.country = 'GE'; G.emit('profile', G.profile); });
      await pg.waitForTimeout(500);
      ok(n('hg_friend_add').filter(c => !c.body.peek).length === 1 && /Tamar added/.test(await toast(pg)), 'the profile is set: the friend is added then', [n('hg_friend_add').length, await toast(pg)]);
      await ctx.close(); }
    { const { pg, ctx, n } = await setup(b, { tg: true, pend: 'abcd2345' });
      await waitSheet(pg);
      ok((await sheet(pg)).name === '🇬🇪 Tamar' && n('hg_friend_add').length === 1, 'a later launch without the link: the kept code still shows the invite', n('hg_friend_add').map(c => c.body));
      await ctx.close(); }
    { const { pg, ctx, n } = await setup(b, { tg: true, sp: 'f_' + CODE });
      await pg.waitForTimeout(500);
      ok(n('hg_friend_add').length === 1 && !(await sheet(pg)).on && !/added|valid/.test(await toast(pg)), 'my own link: sent once, the server says self, no sheet, no toast', await toast(pg));
      await ctx.close(); }

    /* ---------- 4. a friend's sheet: PLAY TOGETHER, Remove ---------- */
    { const { pg, M, errs, ctx, n } = await setup(b, { tg: true, online: true });
      await openOnline(pg);
      await tap(pg, '#frList .frR[data-fid$="000000000004"]');   // Mariam, 3 days ago
      const s1 = await pg.evaluate(() => ({ on: document.getElementById('frSheet').classList.contains('on'), name: document.querySelector('#frSheet h2').textContent, st: document.getElementById('frSt').textContent,
        go: getComputedStyle(document.getElementById('frGo')).display, rm: document.getElementById('frRm').textContent }));
      ok(s1.on && s1.name === '🇫🇷 Mariam' && s1.st === '3 d ago' && s1.go === 'none' && s1.rm === 'Remove friend', 'an away friend: the sheet shows the status and Remove, no PLAY TOGETHER', s1);
      await tap(pg, '#frX');
      await tap(pg, '#frList .frR[data-fid$="000000000002"]');   // Giorgi, in a round
      const sp2 = await sheet(pg);
      ok(sp2.st === 'Playing' && !sp2.go && sp2.hint === 'In a round now' && sp2.rm, 'a playing friend: "In a round now", no PLAY TOGETHER (a room would not wait for him)', sp2);
      await tap(pg, '#frX');
      await tap(pg, '#frList .frR[data-fid$="000000000001"]');   // Ana, online
      const s2 = await pg.evaluate(() => ({ name: document.querySelector('#frSheet h2').textContent, st: document.getElementById('frSt').textContent, go: getComputedStyle(document.getElementById('frGo')).display,
        hint: document.getElementById('frHint').textContent, best: document.getElementById('frBest').textContent, pri: document.querySelectorAll('#frSheet .pri').length, big: 0 }));
      ok(s2.name === '🇺🇦 Ana' && s2.st === 'Online' && s2.go !== 'none' && s2.pri === 1 && s2.best === '🏆 240 this week', 'an online friend: PLAY TOGETHER (the one .pri) and her best this week from the server', s2);
      ok(/Telegram/.test(s2.hint) && [...s2.hint].length <= 32, 'the hint is honest: the player picks the friend in Telegram', s2.hint);
      ok(await ink(pg, '#frBig') > 200, 'the sheet draws her avatar big');
      await pg.screenshot({ path: path.join(SHOTS, 'friends_sheet.png') });
      await tap(pg, '#frGo'); await pg.waitForTimeout(300);
      const g = await pg.evaluate(() => ({ room: G.online.room, phase: G.online.phase, links: window.__links.slice(), sheet: document.getElementById('frSheet').classList.contains('on'), hgOn: document.getElementById('hgOn').classList.contains('on'),
        fr: G.hook && G.hook.friendRooms ? [...G.hook.friendRooms] : [] }));
      const lu = g.links.length ? new URL(g.links[g.links.length - 1]) : null;
      ok(/^[0-9a-z]{6}$/.test(g.room || '') && g.phase === 'wait' && g.hgOn && !g.sheet, 'PLAY TOGETHER opens a new room of ours (the online wait sheet shows)', g);
      ok(lu && lu.searchParams.get('url') === 'https://t.me/HoldorTDBot/play?startapp=room_' + g.room, 'and opens the share sheet with that room\'s invite link (G.online.invite)', g.links);
      ok(g.fr.includes(g.room), 'the room counts as a friends\' room for the end screen (G.hook.friendRooms)', g.fr);
      await pg.evaluate(() => G.online.leave()); await pg.waitForTimeout(200);
      // Remove: the first tap arms, the second removes
      await openOnline(pg);
      await tap(pg, '#frList .frR[data-fid$="000000000003"]');   // Luka
      await tap(pg, '#frRm');
      const arm = await pg.evaluate(() => ({ t: document.getElementById('frRm').textContent, sent: 0 }));
      ok(arm.t === 'Tap again to remove' && n('hg_friend_remove').length === 0, 'Remove asks again first (nothing sent)', arm);
      await tap(pg, '#frRm'); await pg.waitForTimeout(400);
      const rm = n('hg_friend_remove');
      ok(rm.length === 1 && rm[0].body.fid === '00000000-0000-4000-8000-000000000003' && rm[0].body.token === TOKEN && Object.keys(rm[0].body).sort().join() === 'fid,token', 'the second tap: hg_friend_remove(token, fid) with the opaque fid only', rm.map(c => c.body));
      ok(!(await rows(pg)).some(r => /Luka/.test(r.n)) && (await toast(pg)) === 'Removed' && !(await pg.evaluate(() => document.getElementById('frSheet').classList.contains('on'))), 'Luka leaves the list, a toast "Removed", the sheet closes', (await rows(pg)).map(r => r.n));
      // a long press opens the sheet too
      await pg.evaluate(() => { const r = document.querySelector('#frList .frR[data-fid$="000000000002"]'), b = r.getBoundingClientRect(); r.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: b.left + 20, clientY: b.top + 10 })); });
      await pg.waitForTimeout(800);
      ok(await pg.evaluate(() => document.getElementById('frSheet').classList.contains('on') && document.querySelector('#frSheet h2').textContent === '🇬🇪 Giorgi'), 'a long press on a row opens the friend\'s sheet');
      await pg.evaluate(() => document.querySelector('#frList .frR[data-fid$="000000000002"]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true })));
      // the sheet covers the tab bar: a tap there lands on the sheet; a tab switch (core) still closes it
      const cov = await pg.evaluate(() => { const q = document.getElementById('tabMe').getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !!(h && h.closest('#frSheet')); });
      ok(cov, 'the open sheet covers the tab bar (no tap goes through to a tab or the Play disc)');
      await pg.evaluate(() => document.getElementById('tabMe').click()); await pg.waitForTimeout(200);
      ok(!(await pg.evaluate(() => document.getElementById('frSheet').classList.contains('on') || G.friends.state.sheet)), 'a tab switch closes the friend\'s sheet and forgets it');
      ok(!errs.length && await errHidden(pg), 'sheet: no page errors, #err hidden', errs);
      await ctx.close(); }

    /* ---------- 5. empty ---------- */
    { const { pg, ctx, errs } = await setup(b, { tg: true, friends: () => [] });
      await openOnline(pg);
      const v = await pg.evaluate(() => ({ note: document.getElementById('frNote').textContent, add: getComputedStyle(document.getElementById('frAdd')).display !== 'none', list: document.getElementById('frList').hidden }));
      ok(v.note === 'No friends yet' && v.add && v.list, 'no friends: one line "No friends yet" and the Add button', v);
      await pg.screenshot({ path: path.join(SHOTS, 'friends_empty.png') });
      ok(!errs.length, 'empty: no page errors', errs);
      await ctx.close(); }

    /* ---------- 6. layout with 14 friends ---------- */
    for (const [w, h] of [[320, 480], [390, 844], [844, 390], [667, 375], [640, 360]]) {
      const { pg, ctx, errs } = await setup(b, { tg: true, w, h, friends: MANY });
      await openOnline(pg);
      await layout(pg, w + 'x' + h);
      await pg.evaluate(() => G.friends.open('00000000-0000-4000-8000-000000000100')); await pg.waitForTimeout(200);   // Friend0, online
      await sheetFits(pg, w + 'x' + h);
      await pg.screenshot({ path: path.join(SHOTS, 'friends_sheet_' + w + 'x' + h + '.png') });
      await pg.evaluate(() => G.friends.close());
      const t = await pg.evaluate(() => ({ title: document.querySelector('#onlineScr h2').textContent, play: document.getElementById('onPlay').getBoundingClientRect().height }));
      ok(t.title === 'Online' && t.play >= 44, w + 'x' + h + ': the page keeps its title and PLAY ONLINE', t);
      await pg.screenshot({ path: path.join(SHOTS, 'friends_' + w + 'x' + h + '.png') });
      ok(!errs.length && await errHidden(pg), w + 'x' + h + ': no page errors', errs);
      await ctx.close();
    }
  } catch (e) { ok(false, 'exception: ' + (e && e.stack || e)); }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'ALL OK'); process.exit(fails ? 1 : 0);
})();
