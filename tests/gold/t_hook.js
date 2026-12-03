// tests/gold/t_hook.js — FLEECE "the hook" (65_hook.js).
// Revenge: a robber gets a red ⚔ drawn over its head; robbing it back adds +50 % of the take to the SCORE only (gold conserved),
// credited within score <= banked x 3 (the rest waits for a bank); the end screen names who robbed you most, and online (a real
// player) a Revenge button opens the friend room and its invite. Near-miss: one true line. Haptics through Telegram.WebApp.HapticFeedback:
// a coin (<= 4/s), a bank (success), a hero change and a tab tap (selectionChanged); the Me row turns them off (hg_haptics, survives a
// reload). The streak chip "🔥 N" beside the day-god chip from 2 days. Layout at 390x844, 320x480 and 844x390.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FILE = path.resolve(process.env.GOLD_HTML || path.join(__dirname, '..', '..', 'beta', 'index.html'));
const SHOTS = path.join(__dirname, '..', '..', '.shots'); fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); if (!c) fails++; };

/* a Telegram stub with every haptic method logged in window.__hap (not logged in: initData empty, so the game stays offline) */
const TG = () => {
  window.__hap = []; window.__links = [];
  const H = { impactOccurred(s) { window.__hap.push('impact:' + s); }, notificationOccurred(s) { window.__hap.push('notification:' + s); }, selectionChanged() { window.__hap.push('selection'); } };
  window.Telegram = { WebApp: { initData: '', initDataUnsafe: {}, platform: 'ios', version: '8.0', ready() {}, expand() {}, setHeaderColor() {}, setBackgroundColor() {}, disableVerticalSwipes() {}, HapticFeedback: H, openTelegramLink(l) { window.__links.push(l); } } };
  /* count the ⚔ the canvas draws */
  window.__swords = 0; const ft = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { if (t === '⚔') window.__swords++; return ft.call(this, t, ...a); };
};
async function open(b, w, h, pre) {
  const pg = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/telegram|supabase|ERR_FAILED/i.test(m.text())) errs.push(m.text()); });
  await pg.route(/telegram\.org|supabase\.co/, r => r.abort());
  await pg.addInitScript(TG);
  if (pre) await pg.addInitScript(pre);
  await pg.goto('file://' + FILE); await pg.waitForFunction(() => window.G && G.hook);
  await pg.waitForTimeout(150);
  await pg.evaluate(() => { if (G.setDayGod) G.setDayGod('none'); G.beforePlay = () => true; });
  return { pg, errs };
}
/* in the page: a spot far from both vaults, the others parked far away */
const HELP = () => {
  window.__far = S => [[600, 600], [3400, 600], [600, 3400], [3400, 3400], [2000, 600], [600, 2000]].map(([x, y]) => ({ x, y }))
    .sort((m, n) => Math.min(...S.vaults.map(v => Math.hypot(v.x - n.x, v.y - n.y))) - Math.min(...S.vaults.map(v => Math.hypot(v.x - m.x, v.y - m.y))))[0];
  window.__park = (S, keep, q) => { let i = 0; for (const o of S.ps) if (!keep.includes(o)) { i++; const a = i * 0.9; Object.assign(o, { x: Math.max(100, Math.min(3900, q.x + Math.cos(a) * 1500)), y: Math.max(100, Math.min(3900, q.y + Math.sin(a) * 1500)), vx: 0, vy: 0, cd: S.t + 99, carry: 0 }); } };
  window.__give = (p, n) => { p.carry += n; G.S.minted += n; };   // the test mints the gold it hands out, so G.total() === minted stays the check
};
const inView = (r, w, h) => r && r.x >= -0.5 && r.y >= -0.5 && r.x + r.width <= w + 0.5 && r.y + r.height <= h + 0.5;

(async () => {
  const b = await chromium.launch({ executablePath: EXE });

  /* ---------------- revenge, offline ---------------- */
  {
    const { pg, errs } = await open(b, 390, 844);
    await pg.evaluate(HELP);
    const r = await pg.evaluate(() => {
      G.start('hermes'); const S = G.S, me = S.me, B = S.ps.find(p => p.bot), out = {};
      const q = __far(S); __park(S, [me, B], q);
      // 1) B (lighter) robs me
      me.x = q.x; me.y = q.y; B.x = q.x + 20; B.y = q.y; me.vx = me.vy = B.vx = B.vy = 0; B.cd = S.t + 99; me.cd = S.t + 99; B.carry = 0; B.inv = B.imm = me.inv = me.imm = 0;
      const c0 = me.carry; __give(me, 60 - c0 > 0 ? 60 - c0 : 0); S.pairT = {}; G.step(1);
      out.rob1 = { marks: G.hook.marks, by: G.hook.robbedBy, bId: B.id, lost: me.lost, conserved: G.total() === S.minted };
      // 2) I rob B back (I am lighter now): a bonus, nothing banked yet: pending
      B.x = me.x + 20; B.y = me.y; __give(B, 120); me.carry = Math.min(me.carry, 10); S.minted -= 0; const fix = G.total() - S.minted; S.minted += fix;
      const sc0 = me.score; S.pairT = {}; G.step(1);
      out.rob2 = { bonus: G.hook.bonus, pending: G.hook.pending, score: me.score, sc0, robs: me.robs, conserved: G.total() === S.minted, toast: document.getElementById('toast').textContent };
      // 3) bank in a vault: the score gets the gold x greed plus the bonus that now fits under banked x 3
      const v = S.vaults[0]; let n = 0; const bank0 = me.bank;
      while (me.bank === bank0 && n++ < 200) { for (const o of S.ps) if (o !== me && Math.hypot(o.x - v.x, o.y - v.y) < 500) { o.x = v.x + (v.x < 2000 ? 1500 : -1500); o.y = v.y; } me.x = v.x; me.y = v.y; me.vx = me.vy = 0; G.step(1); }
      out.bank = { bank: me.bank, score: me.score, bonus: G.hook.bonus, pending: G.hook.pending, cap: me.bank * 3, conserved: G.total() === S.minted };
      // 4) a frame: the ⚔ drawn over B
      window.__swords = 0;
      return out;
    });
    ok(r.rob1.marks.includes(r.rob1.bId) && r.rob1.by[r.rob1.bId] > 0 && r.rob1.lost > 0 && r.rob1.conserved, 'a bot robs me: it is marked ⚔ and counted, gold conserved', r.rob1);
    ok(r.rob2.robs === 1 && r.rob2.bonus > 0 && r.rob2.score === r.rob2.sc0 && r.rob2.pending === r.rob2.bonus && r.rob2.conserved && /^⚔ Revenge \+\d+/.test(r.rob2.toast),
      'robbing it back: a revenge bonus, held while nothing is banked (score <= banked x 3); toast "⚔ Revenge +N"; gold conserved', r.rob2);
    ok(r.bank.bank > 0 && r.bank.score <= r.bank.cap && r.bank.score >= r.bank.bank && r.bank.pending === 0 && r.bank.conserved,
      'a bank credits the bonus to the score, within banked..banked x 3; gold conserved', r.bank);
    await pg.evaluate(() => { const S = G.S, B = S.ps.find(p => G.hook.marks.includes(p.id)); S.camX = B.x; S.camY = B.y; S.me.x = B.x + 60; S.me.y = B.y; });
    await pg.waitForTimeout(250);
    const sw = await pg.evaluate(() => window.__swords);
    ok(sw > 0, 'the ⚔ is drawn over the robber', sw);
    await pg.screenshot({ path: path.join(SHOTS, 'hook_sword.png') });
    const e = await pg.evaluate(() => { G.finish(); const x = document.getElementById('hkEnd'); return { t: x && x.textContent, btn: !!document.getElementById('hkRevenge'), last: G.hook.last, conserved: G.total() === G.S.minted }; });
    ok(e.t && /Robbed most by .+ · bot/.test(e.t) && !e.btn && e.conserved, 'the end screen: "Robbed most by <name> · bot", no Revenge button offline', e);
    ok(e.last && typeof e.last.near === 'string', 'a near-miss line is computed', e.last);
    await pg.screenshot({ path: path.join(SHOTS, 'hook_end_390.png') });

    /* near-miss: the true line for each case */
    const nm = await pg.evaluate(() => {
      const out = {}; G.start('hermes'); const S = G.S, me = S.me, bots = S.ps.filter(p => p.bot);
      for (const p of bots) p.score = 0; bots[0].score = 100; me.bank = 40; me.score = 90; out.close = G.hook.nearMiss();
      me.score = 130; out.won = G.hook.nearMiss();
      G.step(3);   // I lead for a moment
      bots[0].score = 1000; me.score = 130; G.step(1); out.led = G.hook.nearMiss();
      for (const p of bots) p.score = 0; me.score = 0; out.tie = G.hook.nearMiss();
      return out; });
    ok(nm.close === '10 score from #1', 'near-miss: "10 score from #1"', nm.close);
    ok(nm.won === 'Won by 30', 'near-miss: "Won by 30" for the winner', nm.won);
    ok(/^You led until \d:\d\d$/.test(nm.led), 'near-miss: "You led until m:ss" when far behind after leading', nm.led);
    ok(nm.tie === '' || /^Tied with #\d$|^Won by/.test(nm.tie), 'near-miss: nothing invented with no scores', nm.tie);
    ok(!errs.length && await pg.evaluate(() => getComputedStyle(document.getElementById('err')).display === 'none'), 'no page errors, #err hidden', errs);
    await pg.close();
  }

  /* ---------------- revenge online: a real player robbed me most → the Revenge button ---------------- */
  for (const [w, h] of [[390, 844], [320, 480], [844, 390]]) {
    const { pg, errs } = await open(b, w, h);
    const r = await pg.evaluate(() => {
      G.start('hermes', { seats: [{ u: 'ana000a1', name: 'Ana', god: 'thor', flag: '🇬🇪', me: false }, { u: 'meee00a1', name: 'Tester', god: 'hermes', flag: '🇬🇪', me: true }], map: 3 });
      const S = G.S, me = S.me, A = S.ps.find(p => p.name === 'Ana'), Bt = S.ps.find(p => p.bot);
      G.emit('rob', Bt, me, 3, 6); G.emit('rob', A, me, 9, 18);   // Ana took more
      window.__calls = [];
      G.online.againRoom = () => 'abcd12';
      G.online.play = c => { window.__calls.push('play:' + c); G.online.room = c; G.online.phase = 'wait'; };
      G.online.invite = () => { window.__calls.push('invite'); };
      G.finish();
      const x = document.getElementById('hkEnd'); return { t: x && x.textContent, marks: G.hook.marks.length };
    });
    const bb = await pg.locator('#hkRevenge').boundingBox();
    const again = await pg.locator('#again').boundingBox();
    const over = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    ok(r.t && r.t.indexOf('Robbed most by 🇬🇪 Ana') >= 0 && bb && bb.height >= 44 && inView(bb, w, h) && inView(again, w, h) && !over,
      w + 'x' + h + ': online, "Robbed most by 🇬🇪 Ana" and a Revenge button ≥ 44 px on screen, PLAY AGAIN on screen', { r, bb, again, over });
    await pg.screenshot({ path: path.join(SHOTS, 'hook_end_online_' + w + '.png') });
    if (w === 390) {
      await pg.locator('#hkRevenge').tap(); await pg.waitForTimeout(600);
      const c = await pg.evaluate(() => window.__calls);
      ok(c[0] === 'play:abcd12' && c.includes('invite'), 'Revenge: the friend room, then its invite link', c);
    }
    ok(!errs.length, w + 'x' + h + ': no page errors', errs);
    await pg.close();
  }

  /* ---------------- haptics ---------------- */
  {
    const { pg, errs } = await open(b, 390, 844);
    await pg.evaluate(HELP);
    const row = await pg.evaluate(() => { document.getElementById('meScr').classList.add('on'); const hb = document.getElementById('hgHaptic'), r = hb && hb.getBoundingClientRect();
      const o = { inMe: !!hb && hb.parentNode.id === 'meList', afterSound: !!hb && hb.previousElementSibling && hb.previousElementSibling.id === 'hgSound', h: r && r.height, on: hb && hb.classList.contains('on'), txt: hb && hb.textContent };
      document.getElementById('meScr').classList.remove('on'); return o; });
    ok(row.inMe && row.afterSound && row.h >= 44 && row.on && /Haptics/.test(row.txt), 'Me: a "Haptics" row after Sound, ≥ 44 px, on by default', row);
    // a hero change on home
    await pg.evaluate(() => { window.__hap.length = 0; });
    await pg.locator('#stNext').tap(); await pg.waitForTimeout(120);
    const hc = await pg.evaluate(() => window.__hap.slice());
    ok(hc.includes('selection') && !hc.some(x => /^impact/.test(x)), 'a hero change: selectionChanged', hc);
    // a tab tap
    await pg.evaluate(() => { window.__hap.length = 0; }); await pg.locator('#tabMe').tap(); await pg.waitForTimeout(120);
    const tt = await pg.evaluate(() => window.__hap.slice());
    ok(tt.includes('selection'), 'a tab tap: selectionChanged', tt);
    await pg.evaluate(() => { for (const s of document.querySelectorAll('.scr.on')) s.classList.remove('on'); document.getElementById('title').classList.add('on'); });
    // coins: light, at most 4 a second
    const co = await pg.evaluate(async () => { G.start('hermes'); const me = G.S.me; window.__hap.length = 0;
      const t0 = performance.now(); while (performance.now() - t0 < 1000) { G.emit('pickup', me, { v: 1 }); await new Promise(r => setTimeout(r, 20)); }
      return window.__hap.filter(x => x === 'impact:light').length; });
    ok(co >= 1 && co <= 4, 'coins: impact light, at most 4 in a second', co);
    // a bank: success (the core's own impact dropped)
    const bk = await pg.evaluate(() => { const S = G.S, me = S.me, v = S.vaults[0]; window.__hap.length = 0; __give(me, 30);
      for (const o of S.ps) if (o !== me) { o.x = v.x + (v.x < 2000 ? 1500 : -1500); o.y = v.y; o.cd = S.t + 99; }
      const b0 = me.bank; for (let i = 0; i < 200 && me.bank === b0; i++) { me.x = v.x; me.y = v.y; me.vx = me.vy = 0; G.step(1); }
      return { hap: window.__hap.slice(), banked: me.bank > b0 }; });
    ok(bk.banked && bk.hap.includes('notification:success') && !bk.hap.includes('impact:medium'), 'a bank: notificationOccurred success', bk);
    // robbed: heavy
    await pg.waitForTimeout(100);
    const rb = await pg.evaluate(() => { const S = G.S, me = S.me, B = S.ps.find(p => p.bot), q = __far(S); __park(S, [me, B], q); window.__hap.length = 0;
      me.x = q.x; me.y = q.y; B.x = q.x + 20; B.y = q.y; B.carry = 0; __give(me, 50); B.inv = B.imm = me.imm = me.inv = 0; S.pairT = {}; G.step(1); return { hap: window.__hap.slice(), lost: me.lost, mc: me.carry, bc: B.carry }; });
    ok(rb.hap.includes('impact:heavy'), 'being robbed: heavy', rb);
    // off: silent, and it survives a reload
    await pg.evaluate(() => { G.leave(); document.getElementById('meScr').classList.add('on'); });
    await pg.locator('#hgHaptic').tap(); await pg.waitForTimeout(100);
    const off = await pg.evaluate(() => { window.__hap.length = 0; G.start('hermes'); const me = G.S.me; G.emit('pickup', me, { v: 1 }); G.haptic('heavy');
      return { hap: window.__hap.slice(), ls: localStorage.getItem('hg_haptics'), on: document.getElementById('hgHaptic').classList.contains('on') }; });
    ok(!off.hap.length && off.ls === 'off' && !off.on, 'Haptics off: nothing reaches Telegram, saved as hg_haptics=off', off);
    await pg.reload(); await pg.waitForFunction(() => window.G && G.hook);
    const rl = await pg.evaluate(() => { window.__hap.length = 0; G.haptic('light'); return { hap: window.__hap.slice(), on: G.hook.haptics }; });
    ok(!rl.hap.length && rl.on === false, 'after a reload Haptics stays off', rl);
    ok(!errs.length, 'haptics: no page errors', errs);
    await pg.close();
  }

  /* ---------------- the streak ---------------- */
  for (const [w, h] of [[390, 844], [320, 480], [844, 390]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2 });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/telegram\.org|supabase\.co/, r => r.abort()); await pg.addInitScript(TG);
    await pg.goto('file://' + FILE); await pg.waitForFunction(() => window.G && G.hook);
    const day = await pg.evaluate(() => G.hook.day());
    const chipAt = async (o) => { await pg.evaluate(s => localStorage.setItem('hg_streak', s), JSON.stringify(o)); await pg.reload(); await pg.waitForFunction(() => window.G && G.hook); await pg.waitForTimeout(300);
      return pg.evaluate(() => { const c = document.getElementById('hkStreak'), r = c && c.getBoundingClientRect(), d = document.getElementById('dgBanner'), dr = d && d.getBoundingClientRect();
        return { t: c && c.textContent, r: r && { x: r.x, y: r.y, width: r.width, height: r.height }, dg: dr && dr.width ? { y: dr.y, h: dr.height } : null, over: document.documentElement.scrollWidth > innerWidth + 1 }; }); };
    const a = await chipAt({ d: day - 1, n: 3 });
    ok(a.t === '🔥 3' && inView(a.r, w, h) && a.r.height >= 36 && !a.over && (!a.dg || Math.abs((a.dg.y + a.dg.h / 2) - (a.r.y + a.r.height / 2)) < 6),
      w + 'x' + h + ': played yesterday, 3 days: "🔥 3" beside the day-god chip, on screen', a);
    if (w === 390) {
      await pg.screenshot({ path: path.join(SHOTS, 'hook_streak_390.png') });
      const n = await pg.evaluate(() => { G.start('hermes'); G.finish(); return JSON.parse(localStorage.getItem('hg_streak')); });
      ok(n.n === 4 && n.d === day, 'a round today: the streak grows to 4', n);
      const n2 = await pg.evaluate(() => { G.start('hermes'); G.finish(); return JSON.parse(localStorage.getItem('hg_streak')); });
      ok(n2.n === 4, 'a second round the same day: still 4', n2);
      const g = await chipAt({ d: day - 3, n: 5 }); ok(!g.t, 'a gap of days: no chip', g);
      const one = await chipAt({ d: day, n: 1 }); ok(!one.t, 'one day: no chip', one);
      const n3 = await pg.evaluate(() => { G.start('hermes'); G.finish(); return JSON.parse(localStorage.getItem('hg_streak')); });
      ok(n3.n === 1, 'still one day after another round today', n3);
    }
    ok(!errs.length, w + 'x' + h + ': streak, no page errors', errs);
    await ctx.close();
  }

  await b.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
