// tests/gold/t_hook.js — FLEECE "the hook" (65_hook.js).
// Revenge: a robber gets a red ⚔ drawn over its head; solo, robbing it back adds half the take to the SCORE only (at most half of what
// it took; gold conserved), credited within score <= banked x 3 (the rest waits for a bank, and the toast / end line say so); the mark
// goes once paid back. Online: no bonus (every phone shows the host's numbers), the mark and the end line only; a Revenge button only for
// a real player in a room of friends (a link / an invite sent), back to that room and its invite inside the tap. Near-miss: one true line or none. Haptics through Telegram.WebApp.HapticFeedback:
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
      out.rob2 = { bonus: G.hook.bonus, pending: G.hook.pending, score: me.score, sc0, robs: me.robs, conserved: G.total() === S.minted, toast: document.getElementById('toast').textContent, marks: G.hook.marks, owed: 0 };
      // 3) bank in a vault: the score gets the gold x greed plus the bonus that now fits under banked x 3
      const v = S.vaults[0]; let n = 0; const bank0 = me.bank;
      while (me.bank === bank0 && n++ < 200) { for (const o of S.ps) if (o !== me && Math.hypot(o.x - v.x, o.y - v.y) < 500) { o.x = v.x + (v.x < 2000 ? 1500 : -1500); o.y = v.y; } me.x = v.x; me.y = v.y; me.vx = me.vy = 0; G.step(1); }
      out.bank = { bank: me.bank, score: me.score, bonus: G.hook.bonus, pending: G.hook.pending, cap: me.bank * 3, conserved: G.total() === S.minted };
      // keep the mark for the ⚔ frame below: B robs me once more
      for (const o of S.ps) if (o !== me && o !== B) { o.x = q.x + 1500 * (o.x < 2000 ? 1 : -1); o.y = q.y; o.vx = o.vy = 0; o.cd = S.t + 99; } me.x = q.x; me.y = q.y; me.vx = me.vy = B.vx = B.vy = 0; B.x = me.x + 20; B.y = me.y; __give(me, B.carry + 40); B.inv = B.imm = me.inv = me.imm = 0; me.cd = B.cd = S.t + 99; S.pairT = {}; G.step(1);
      // 4) a frame: the ⚔ drawn over B
      window.__swords = 0;
      return out;
    });
    ok(r.rob1.marks.includes(r.rob1.bId) && r.rob1.by[r.rob1.bId] > 0 && r.rob1.lost > 0 && r.rob1.conserved, 'a bot robs me: it is marked ⚔ and counted, gold conserved', r.rob1);
    ok(r.rob2.robs === 1 && r.rob2.bonus === 0 && r.rob2.pending > 0 && r.rob2.score === r.rob2.sc0 && r.rob2.conserved && /^⚔ Revenge \+\d+ when you bank$/.test(r.rob2.toast),
      'robbing it back: a revenge bonus held while nothing is banked (score <= banked x 3); the toast says "⚔ Revenge +N when you bank"; gold conserved', r.rob2);
    ok(r.rob2.pending <= Math.ceil(r.rob1.by[r.rob1.bId] * 0.5) && !r.rob2.marks.includes(r.rob1.bId) === (r.rob2.owed === 0),
      'the bonus is at most half of what the robber took; the mark goes once it is paid back', { rob1: r.rob1, rob2: r.rob2 });
    ok(r.bank.bank > 0 && r.bank.score <= r.bank.cap && r.bank.score >= r.bank.bank && r.bank.pending === 0 && r.bank.bonus === r.rob2.pending && r.bank.conserved,
      'a bank credits the waiting bonus to the score, within banked..banked x 3; gold conserved', r.bank);
    await pg.evaluate(() => { const S = G.S, B = S.ps.find(p => G.hook.marks.includes(p.id)); S.camX = B.x; S.camY = B.y; S.me.x = B.x + 60; S.me.y = B.y; });
    await pg.waitForTimeout(250);
    const sw = await pg.evaluate(() => window.__swords);
    ok(sw > 0, 'the ⚔ is drawn over the robber', sw);
    await pg.screenshot({ path: path.join(SHOTS, 'hook_sword.png') });
    const e = await pg.evaluate(() => { G.finish(); const x = document.getElementById('hkEnd'); return { t: x && x.textContent, btn: !!document.getElementById('hkRevenge'), last: G.hook.last, conserved: G.total() === G.S.minted }; });
    ok(e.t && /⚔ .+ robbed you most/.test(e.t) && !/bot/.test(e.t) && /⚔ Revenge \+\d+/.test(e.t) && !e.btn && e.conserved, 'the end screen: "⚔ <name> robbed you most", "⚔ Revenge +X", no Revenge button offline', e);
    ok(e.last && typeof e.last.near === 'string', 'a near-miss line is computed', e.last);
    await pg.screenshot({ path: path.join(SHOTS, 'hook_end_390.png') });

    /* near-miss: the true line for each case */
    const nm = await pg.evaluate(() => {
      localStorage.setItem('hg_best', '5000');
      const out = {}; G.start('hermes'); const S = G.S, me = S.me, bots = S.ps.filter(p => p.bot);
      for (const p of bots) p.score = 0; bots[0].score = 100; me.bank = 40; me.score = 90; out.close = G.hook.nearMiss();
      me.score = 130; out.won = G.hook.nearMiss();
      bots[0].score = 1000; out.far = G.hook.nearMiss(); bots[0].score = 100;
      G.step(20); out.short = (bots[0].score = 1000, me.score = 130, G.step(1), G.hook.nearMiss());   // a lead of 1/3 s: not worth a line
      bots[0].score = 100; G.step(300);   // I lead for 5 s
      bots[0].score = 1000; me.score = 130; G.step(1); out.led = G.hook.nearMiss(); out.t = G.S.t;
      for (const p of bots) p.score = 0; me.score = 0; out.tie = G.hook.nearMiss();
      return out; });
    ok(nm.close === '10 score from #1', 'near-miss: "10 score from #1"', nm.close);
    ok(nm.far === '', 'near-miss: a far gap says nothing', nm.far);
    ok(nm.won === 'Won by 30', 'near-miss: "Won by 30" for the winner', nm.won);
    { const l = Math.floor(150 - (nm.t - 1 / 60)), want = 'You led with ' + Math.floor(l / 60) + ':' + String(l % 60).padStart(2, '0') + ' left';
      ok(nm.led === want && nm.short === '', 'near-miss: "You led with m:ss left" (floor, as the HUD) after a real lead; nothing for a blink', { nm, want }); }
    ok(nm.tie === '' || /^Tied with #\d$|^Won by/.test(nm.tie), 'near-miss: nothing invented with no scores', nm.tie);
    ok(!errs.length && await pg.evaluate(() => getComputedStyle(document.getElementById('err')).display === 'none'), 'no page errors, #err hidden', errs);
    await pg.close();
  }

  /* ---------------- revenge: the cap and the farm (driven through the 'rob' / 'bank' events, gold untouched) ---------------- */
  {
    const { pg, errs } = await open(b, 390, 844);
    const r = await pg.evaluate(() => {
      const out = {}; G.start('hermes'); const S = G.S, me = S.me, B = S.ps.find(p => p.bot);
      me.bank = 50; me.score = 150;                       // banked at greed x3: no room under banked x 3
      G.emit('rob', B, me, 20, 40);                        // B took 20 from me: at most 10 back as score
      G.emit('rob', me, B, 8, 16); out.a = { score: me.score, bonus: G.hook.bonus, pending: G.hook.pending, toast: document.getElementById('toast').textContent, marks: G.hook.marks.length };
      G.emit('rob', me, B, 30, 60); out.b = { pending: G.hook.pending, marks: G.hook.marks.length };   // 15 would be due: only 6 left of the 10
      G.emit('rob', me, B, 30, 60); out.c = { pending: G.hook.pending };                                // paid back: nothing more
      me.bank += 30; me.score += 90; G.emit('bank', me, 30, 90); out.d = { score: me.score, cap: me.bank * 3, bonus: G.hook.bonus, pending: G.hook.pending };   // a bank at x3: still no room
      me.bank += 10; me.score += 10; G.emit('bank', me, 10, 10); out.e = { score: me.score, cap: me.bank * 3, bonus: G.hook.bonus, pending: G.hook.pending };   // a bank at x1: room for 20
      G.finish(); out.end = document.getElementById('hkEnd').textContent; out.last = G.hook.last;
      return out; });
    ok(r.a.score === 150 && r.a.bonus === 0 && r.a.pending === 4 && r.a.toast === '⚔ Revenge +4 when you bank', 'no room under banked x 3: the toast says "+4 when you bank", nothing promised as score', r.a);
    ok(r.b.pending === 10 && r.b.marks === 0 && r.c.pending === 10, 'the bonus stops at half of what the robber took (10 of 20); the mark goes when paid', { b: r.b, c: r.c });
    ok(r.d.score === r.d.cap && r.d.pending === 10 && r.e.score === 240 + 10 + 10 && r.e.score <= r.e.cap && r.e.bonus === 10 && r.e.pending === 0,
      'a bank at x3 leaves no room; a bank at x1 makes room and the bonus comes in, never past banked x 3', { d: r.d, e: r.e });
    ok(/⚔ Revenge \+10/.test(r.end) && r.last.revenge.got === 10 && r.last.revenge.unbanked === 0, 'the end screen: "⚔ Revenge +10"', r);
    const r2 = await pg.evaluate(() => { G.start('hermes'); const S = G.S, me = S.me, B = S.ps.find(p => p.bot); me.bank = 10; me.score = 30;
      G.emit('rob', B, me, 10, 20); G.emit('rob', me, B, 10, 20); G.finish(); return { end: document.getElementById('hkEnd').textContent, last: G.hook.last }; });
    ok(/⚔ Revenge \+0 · \+5 unbanked/.test(r2.end), 'the end screen says what never came in: "+5 unbanked"', r2);
    ok(!errs.length, 'cap and farm: no page errors', errs);
    await pg.close();
  }

  /* ---------------- revenge online: no bonus (the host's numbers are every phone's truth); a Revenge button only in a room of friends ---------------- */
  for (const [w, h] of [[390, 844], [320, 480], [844, 390]]) {
    const { pg, errs } = await open(b, w, h);
    const NAME = 'Maximilianus_Lon';   // 16 letters, the longest clean name
    const round = (friend) => pg.evaluate(([NAME, friend]) => {
      G.start('hermes', { seats: [{ u: 'ana000a1', name: NAME, god: 'thor', flag: '🇬🇪', me: false }, { u: 'meee00a1', name: 'Tester', god: 'hermes', flag: '🇬🇪', me: true }], map: 3 });
      const S = G.S, me = S.me, A = S.ps.find(p => p.name === NAME), Bt = S.ps.find(p => p.bot);
      G.emit('rob', Bt, me, 3, 6); G.emit('rob', A, me, 9, 18);   // the real player took more
      const sc0 = me.score; G.emit('rob', me, A, 6, 12);              // I rob it back: online, no score
      const rev = { score: me.score, sc0, bonus: G.hook.bonus, pending: G.hook.pending };
      window.__calls = []; G.net.on = true;
      G.online.room = 'abcd12'; G.online.againRoom = () => 'abcd12';
      if (friend) document.getElementById('onInvite').click();   // I sent this room's invite: a room of friends
      G.online.play = c => { window.__calls.push('play:' + c); G.online.room = c; G.online.phase = 'wait'; };
      G.online.invite = () => { window.__calls.push('invite'); };
      G.finish();
      const x = document.getElementById('hkEnd'), sp = x && x.querySelector('.hkR span');
      return { t: x && x.textContent, rev, btn: !!document.getElementById('hkRevenge'), cut: sp ? sp.scrollWidth > sp.clientWidth + 1 : null };
    }, [NAME, friend]);
    const r0 = await round(false);
    ok(r0.rev.score === r0.rev.sc0 && r0.rev.bonus === 0 && r0.rev.pending === 0, w + 'x' + h + ': online, robbing back adds no score (every phone the same ranking)', r0.rev);
    ok(r0.t && r0.t.indexOf('🇬🇪 ' + NAME + ' robbed you most') >= 0 && !r0.btn && !r0.cut, w + 'x' + h + ': a matched room: "<flag> <name> robbed you most" in full, no Revenge button', r0);
    await pg.evaluate(() => { document.getElementById('end').classList.remove('on'); });
    const r = await round(true);
    const bb = await pg.locator('#hkRevenge').boundingBox();
    const again = await pg.locator('#again').boundingBox();
    const over = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    ok(r.t && r.t.indexOf(NAME) >= 0 && !r.cut && bb && bb.height >= 44 && inView(bb, w, h) && inView(again, w, h) && !over,
      w + 'x' + h + ': a room of friends: the full name and a Revenge button ≥ 44 px on screen, PLAY AGAIN on screen', { r, bb, again, over });
    await pg.screenshot({ path: path.join(SHOTS, 'hook_end_online_' + w + '.png') });
    if (w === 390) {
      await pg.locator('#hkRevenge').tap(); await pg.waitForTimeout(50);
      const c = await pg.evaluate(() => window.__calls);
      ok(c[0] === 'play:abcd12' && c[1] === 'invite', 'Revenge: back to the room, its invite link inside the tap', c);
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
    ok(await pg.evaluate(() => G.hook.wrapped), 'the Telegram haptic methods are wrapped (Haptics off reaches every haptic)');
    await pg.evaluate(() => { for (const s of document.querySelectorAll('.scr.on')) s.classList.remove('on'); document.getElementById('title').classList.add('on'); });
    // an online client's bank: 90_online's medium impact, then the bank's success: one haptic
    const cl = await pg.evaluate(async () => { G.start('hermes', { seats: [{ u: 'ana000a1', name: 'Ana', god: 'thor', flag: '', me: false }, { u: 'meee00a1', name: 'Tester', god: 'hermes', flag: '', me: true }], client: true, map: 3 });
      const me = G.S.me; await new Promise(r => setTimeout(r, 100)); window.__hap.length = 0; G.haptic('medium'); G.emit('bank', me, 10, 10); await new Promise(r => setTimeout(r, 100));
      const one = window.__hap.slice(); window.__hap.length = 0; G.haptic('medium'); await new Promise(r => setTimeout(r, 100)); const alone = window.__hap.slice(); G.leave(); return { one, alone }; });
    ok(cl.one.join() === 'notification:success' && cl.alone.join() === 'impact:medium', 'an online client\'s bank: one haptic (success); a medium alone still comes', cl);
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
    const sw = await pg.evaluate(() => ({ t: document.querySelector('#hgHaptic .hkSw').textContent, toast: document.getElementById('toast').textContent }));
    ok(sw.t === 'Off' && /Haptics off/.test(sw.toast), 'the Haptics row says Off, and a toast "Haptics off"', sw);
    const off = await pg.evaluate(() => { window.__hap.length = 0; G.start('hermes'); const me = G.S.me; G.emit('pickup', me, { v: 1 }); G.haptic('heavy');
      return { hap: window.__hap.slice(), ls: localStorage.getItem('hg_haptics'), on: document.getElementById('hgHaptic').classList.contains('on') }; });
    ok(!off.hap.length && off.ls === 'off' && !off.on, 'Haptics off: nothing reaches Telegram, saved as hg_haptics=off', off);
    await pg.reload(); await pg.waitForFunction(() => window.G && G.hook);
    const rl = await pg.evaluate(() => { window.__hap.length = 0; G.haptic('light'); return { hap: window.__hap.slice(), on: G.hook.haptics }; });
    ok(!rl.hap.length && rl.on === false, 'after a reload Haptics stays off', rl);
    ok(!errs.length, 'haptics: no page errors', errs);
    await pg.close();
  }

  /* ---------------- no HapticFeedback (a plain browser): no Haptics row ---------------- */
  {
    const { pg, errs } = await open(b, 390, 844, () => { delete window.Telegram.WebApp.HapticFeedback; });
    const n = await pg.evaluate(() => ({ row: !!document.getElementById('hgHaptic'), snd: !!document.getElementById('hgSound') }));
    ok(!n.row, 'no HapticFeedback: no Haptics row', n);
    ok(!errs.length, 'no HapticFeedback: no page errors', errs);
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
      await pg.locator('#hkStreak').tap(); await pg.waitForTimeout(80);
      const tt = await pg.evaluate(() => document.getElementById('toast').textContent);
      ok(/3 days in a row/.test(tt), 'a tap on the chip: "3 days in a row"', tt);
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
