// tests/gold/t_gamefx.js — FLEECE in-round light and motion (15_gamefx.js).
// A real tap starts a round; the 'under' and 'draw' layers run; a robbery on you flashes red, flies coins to the thief and shakes the
// canvas (≤ 4 px, back to rest after 150 ms); your bank flashes gold with rising coins; every god's skill leaves a light signature;
// particles stay capped; gold stays conserved and G.step stays deterministic with the effects on; the HUD ×N chip heats and pulses,
// the clock ticks red in the last 10 s, the skill button itself never animates (only a pseudo-element); the decor layers take no
// touch and cover nothing; a spill shows one "+N" counter; the danger edge points at a lighter rival nearby (not a vanished one, and
// coins never follow a vanished thief); prefers-reduced-motion: no shake, no flying coins, sparks fade in place, no CSS pulses (the light stays).
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FILE = path.resolve(process.env.GOLD_HTML || path.join(__dirname, '..', '..', 'beta', 'index.html'));
const SHOTS = path.join(__dirname, '..', '..', '.shots'); fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'OK   ' : 'FAIL ') + m + (i !== undefined ? '  ' + JSON.stringify(i) : '')); if (!c) fails++; };

async function open(b, w, h, rm) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 2, reducedMotion: rm ? 'reduce' : 'no-preference' });
  const pg = await ctx.newPage(); pg.ctx = ctx;
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/telegram|supabase|ERR_FAILED/i.test(m.text())) errs.push(m.text()); }); pg.errs = errs;
  await pg.route(/telegram\.org|supabase\.co/, r => r.abort());
  await pg.goto('file://' + FILE); await pg.waitForFunction(() => window.G && G.gamefx);
  await pg.evaluate(s => { if (G.setDayGod) G.setDayGod('none'); G.beforePlay = () => true; window.STAGE_ = eval('(' + s + ')'); }, STAGE.toString());
  await pg.locator('#play').tap(); await pg.waitForTimeout(250);
  await pg.evaluate(() => { if (!G.S || G.S.over) G.start(G.god); });
  return pg;
}
/* a spot far from both vaults (a hero in a vault cannot be robbed), with the camera on it and the others away */
const STAGE = () => { const S = G.S, me = S.me;
  const far = [[600, 600], [3400, 600], [600, 3400], [3400, 3400], [2000, 2000]].map(([x, y]) => ({ x, y })).sort((m, n) => Math.min(...S.vaults.map(v => Math.hypot(v.x - n.x, v.y - n.y))) - Math.min(...S.vaults.map(v => Math.hypot(v.x - m.x, v.y - m.y))))[0];
  for (const p of S.ps) { p.x = 3950 - p.id * 10; p.y = 3950; p.ai.t = 1e9; p.cd = S.t + 99; p.inv = p.imm = 0; p.vx = p.vy = 0; }
  me.x = far.x; me.y = far.y; S.camX = me.x; S.camY = me.y; S.pairT = {}; return far; };
const frames = (pg, n) => pg.evaluate(n => new Promise(r => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

(async () => {
  const b = await chromium.launch({ executablePath: EXE });
  {
    const pg = await open(b, 390, 844);
    const L = await pg.evaluate(() => { const v = G.$('hgVig'), t = G.$('hgTint'), r = v.getBoundingClientRect();
      return { on: !!G.S && !G.S.over, inHud: v.parentElement.id === 'hud' && t.parentElement.id === 'hud', first: G.$('hud').firstElementChild === v, pe: [getComputedStyle(v).pointerEvents, getComputedStyle(t).pointerEvents], w: r.width, h: r.height }; });
    await frames(pg, 3);
    const d0 = await pg.evaluate(() => Object.assign({}, G.gamefx.drawn));
    ok(L.on && L.inHud && L.first && L.pe.join() === 'none,none' && L.w === 390 && L.h === 844 && d0.under > 0 && d0.top > 0,
      'a real tap starts a round; both canvas layers draw; the vignette and tint layers sit under the HUD and take no touch', { L, d0 });
    // a tap on the arena still drives the joystick through the decor layers
    const p0 = await pg.evaluate(() => ({ x: G.S.me.x }));
    await pg.mouse.move(120, 600); await pg.mouse.down(); await pg.mouse.move(170, 600, { steps: 4 }); await pg.waitForTimeout(400);
    const p1 = await pg.evaluate(() => ({ x: G.S.me.x })); await pg.mouse.up();
    ok(p1.x - p0.x > 30, 'a drag over the decor layers still moves the hero', { dx: Math.round(p1.x - p0.x) });

    // a robbery on you: a red flash on you, coins fly to the thief, the red tint, a tiny shake that returns to rest
    await pg.evaluate(STAGE);
    const rob = await pg.evaluate(async () => { const S = G.S, me = S.me, a = S.ps[1]; me.carry = 200; a.carry = 0; a.x = me.x + 20; a.y = me.y; const n0 = G.gamefx.drawn.tints, off = G.total() - S.minted, b0 = G.gamefx.drawn.bursts;
      G.step(1); const bn = G.gamefx.drawn.bursts - b0; const took = 200 - me.carry; const tr = new Set(); let maxA = 0;
      await new Promise(r => { let i = 0; const f = () => { const s = G.$('c').style.transform; if (s) { tr.add(s); const m = s.match(/-?[\d.]+/g); if (m) maxA = Math.max(maxA, ...m.map(x => Math.abs(+x))); } if (++i < 8) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      const mid = { parts: G.gamefx.parts, bursts: bn, tint: G.gamefx.drawn.tint, tints: G.gamefx.drawn.tints - n0, cls: G.$('hgTint').className };
      await new Promise(r => setTimeout(r, 400));
      return { took, mid, shook: tr.size, maxA, rest: G.$('c').style.transform, conserved: G.total() - S.minted === off }; });
    ok(rob.took > 0 && rob.mid.parts > 0 && rob.mid.bursts > 0 && rob.mid.tint === 'red' && rob.mid.tints === 1 && /on red/.test(rob.mid.cls) && rob.shook > 0 && rob.maxA <= 4 && rob.rest === '' && rob.conserved,
      'robbed: red flash, coins fly to the thief, the red tint, a shake of at most 4 px that returns to rest; gold conserved', rob);
    await pg.screenshot({ path: path.join(SHOTS, 'gamefx_robbed_390x844.png') });

    // your bank: the gold tint, a burst, rising coins
    const bank = await pg.evaluate(async () => { const S = G.S, me = S.me, v = S.vaults[0]; for (const p of S.ps) if (p !== me) { p.x = 3950; p.y = 3950 - p.id * 60; }
      me.carry = 60; me.mult = 2.4; me.x = v.x; me.y = v.y; S.camX = v.x; S.camY = v.y; const s0 = me.score || 0, off = G.total() - S.minted, b0 = G.gamefx.drawn.bursts;
      for (let i = 0; i < 120 && me.carry > 0; i++) { me.x = v.x; me.y = v.y; me.vx = me.vy = 0; G.step(1); }
      const bn = G.gamefx.drawn.bursts - b0; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { gained: (me.score || 0) - s0, tint: G.gamefx.drawn.tint, parts: G.gamefx.flying, bursts: bn, conserved: G.total() - S.minted === off }; });
    ok(bank.gained > 0 && bank.tint === 'gold' && bank.parts > 0 && bank.bursts > 0 && bank.conserved, 'your bank: a gold flash, a burst ring, rising coins; gold conserved', bank);
    await pg.waitForTimeout(120); await pg.screenshot({ path: path.join(SHOTS, 'gamefx_bank_390x844.png') });

    // every god's skill leaves a light signature (a burst) near the camera
    const sk = await pg.evaluate(async () => { const S = G.S, me = S.me, out = {}, g0 = me.god; let bad = 0; await new Promise(r => setTimeout(r, 700));
      const q = S.ps[2]; for (const g of Object.keys(G.GODS)) { await new Promise(r => setTimeout(r, 80)); q.x = me.x + 90; q.y = me.y; q.carry = 120; q.imm = q.inv = 0; me.carry = 10; me.god = g; me.cd = 0; me.inv = me.imm = 0;
        const b0 = G.gamefx.drawn.bursts, p0 = G.gamefx.drawn.parts, o1 = G.total() - S.minted; const used = G.useSkill(me); if (G.total() - S.minted !== o1) bad++; out[g] = used && G.gamefx.drawn.bursts - b0 >= 1 && G.gamefx.drawn.bursts - b0 + G.gamefx.drawn.parts - p0 >= 2 ? 1 : [used, G.gamefx.drawn.bursts - b0, G.gamefx.drawn.parts - p0, Math.round(me.x), Math.round(S.camX), S.over, me.inv > S.t]; }
      me.carry = 10; me.god = g0; return { out, conserved: bad === 0 }; });
    ok(Object.values(sk.out).every(x => x === 1) && sk.conserved, 'every god\'s skill leaves its light signature (' + Object.keys(sk.out).length + ' gods); gold conserved', sk.out);
    await pg.screenshot({ path: path.join(SHOTS, 'gamefx_skills_390x844.png') });

    // a spill: one "+N" counter that adds up (not a cloud of "+1"); flashes are drawn on the 'under' layer (under names and numbers)
    const pk = await pg.evaluate(async () => { STAGE_(); await new Promise(r => setTimeout(r, 800)); const S = G.S, me = S.me; const f0 = G.gamefx.drawn.flashes; for (let i = 0; i < 9; i++) G.emit('pickup', me, { x: me.x + i * 4, y: me.y, v: i < 3 ? 2 : 1 });
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const mid = { texts: G.gamefx.texts, n: G.gamefx.pk && G.gamefx.pk.n, flashes: G.gamefx.drawn.flashes - f0 };
      await new Promise(r => setTimeout(r, 900)); await new Promise(r => requestAnimationFrame(r)); return { mid, after: G.gamefx.texts }; });
    ok(pk.mid.texts === 1 && pk.mid.n >= 12 && pk.mid.flashes > 0 && pk.after === 0, 'a spill shows one "+N" counter that adds up and fades; flashes draw under the heroes', pk);

    // the danger edge: a lighter rival (he can rob you) within 250 units lights the screen edge on his side; none when he is far or vanished
    const dg = await pg.evaluate(async () => { const far = STAGE_(), S = G.S, me = S.me, q = S.ps[3]; me.carry = 100; q.carry = 0; q.inv = 0; q.x = me.x + 150; q.y = me.y; S.hudT = -1;
      await new Promise(r => setTimeout(r, 250)); const near = G.gamefx.danger, on = G.$('hgDanger').classList.contains('on'), pe = getComputedStyle(G.$('hgDanger')).pointerEvents;
      q.inv = S.t + 5; S.hudT = -1; await new Promise(r => setTimeout(r, 250)); const inv = G.gamefx.danger.on; q.inv = 0;
      q.x = me.x + 600; S.hudT = -1; await new Promise(r => setTimeout(r, 250)); const gone = G.gamefx.danger.on;
      // a vanished thief: the coins do not follow him
      const L = S.ps[4]; me.carry = 200; L.carry = 0; L.x = me.x + 20; L.y = me.y; L.inv = S.t + 5; S.pairT = {}; G.emit('rob', L, me, 40, 60); const follow = G.gamefx.follows(L); L.inv = 0;
      return { on, near, pe, inv, gone, follow }; });
    ok(dg.on && dg.near.on && dg.near.sides[1] > 0.4 && dg.near.sides[3] === 0 && dg.pe === 'none' && !dg.inv && !dg.gone && dg.follow === 0,
      'danger: the edge toward a lighter rival within 250 lights up (right side here), not for a vanished or far rival; coins never follow a vanished thief', dg);

    // particles stay capped under a storm of events
    const cap = await pg.evaluate(async () => { const S = G.S, me = S.me, a = S.ps[1]; for (let i = 0; i < 80; i++) { G.emit('rob', a, me, 40, 80); G.emit('bank', me, 80, 160); G.emit('pickup', me, { x: me.x, y: me.y, v: 8 }); }
      await new Promise(r => requestAnimationFrame(r)); return { parts: G.gamefx.parts, bursts: G.gamefx.bursts, MAXP: G.gamefx.MAXP, MAXB: G.gamefx.MAXB }; });
    ok(cap.parts <= cap.MAXP && cap.bursts <= cap.MAXB && cap.parts > 100, 'particles and bursts stay capped (' + cap.MAXP + ' / ' + cap.MAXB + ')', cap);

    // the HUD: the ×N chip heats and pulses; numbers keep their text; the clock ticks red in the last 10 s; #sk itself never animates
    const hud = await pg.evaluate(async () => { const S = G.S, me = S.me; me.carry = 50; me.mult = 2.8; await new Promise(r => setTimeout(r, 260));
      const mx = G.$('hTL').querySelector('.mx'), cs = mx && getComputedStyle(mx), text = G.$('hTL').textContent, heat = mx && mx.classList.contains('hgHeat'), anim = cs && cs.animationName, glow = cs && cs.boxShadow;
      const t0 = S.t; S.t = G.ROUND - 5.5; S.hudT = 0; await new Promise(r => setTimeout(r, 260)); const hot = G.$('hTC').classList.contains('hgHot'), b = G.$('hTC').querySelector('b'), bc = getComputedStyle(b), tick = bc.animationName, col = bc.color;
      S.t = t0; S.hudT = 0; S.veins = []; S.fx = []; await new Promise(r => setTimeout(r, 260)); const cool = !G.$('hTC').classList.contains('hgHot');
      return { heat, anim, glow, text, hot, tick, col, cool, skAnim: getComputedStyle(G.$('sk')).animationName, skTr: getComputedStyle(G.$('sk')).transform }; });
    ok(hud.heat && hud.anim === 'hgMx' && /rgba?\(255/.test(hud.glow) && /💰 \d+ ×(2\.8|2\.9)/.test(hud.text) && /🏦 \d+/.test(hud.text), 'HUD: the ×N chip heats and pulses at ×2.8; carry and score keep their text', hud);
    ok(hud.hot && hud.tick === 'hgTick' && /255, 69, 58/.test(hud.col) && hud.cool && hud.skAnim === 'none' && hud.skTr === 'none', 'HUD: the clock ticks red in the last 10 s (and stops after); the skill button itself never animates', hud);

    // determinism: the same map and the same steps give the same round with the effects running
    const det = await pg.evaluate(async () => { const lay = () => JSON.stringify([G.S.veins.map(c => [Math.round(c.x), Math.round(c.y), c.reward]), G.S.vaults.map(v => [Math.round(v.x), Math.round(v.y)]), G.S.minted]);   // what the map's own random draws (bots use the round's)
      const g = G.S.me.god, cv = G.$('c'), cx = cv.getContext('2d'), D = cv.width / G.W; G.setMap(9); G.start(g);
      for (let i = 0; i < 20; i++) { G.step(30); for (const p of G.S.ps) if (p.cd <= G.S.t) G.useSkill(p); cx.setTransform(D, 0, 0, D, 0, 0); G.emit('under', cx, 0.9, 0, 0); G.emit('draw', cx, 0.9, 0, 0); } const a = lay();
      G.start(g); for (let i = 0; i < 20; i++) { G.step(30); for (const p of G.S.ps) if (p.cd <= G.S.t) G.useSkill(p); } const c0 = lay(); void c0;
      const c = c0; G.setMap(null); return { same: a === c, conserved: G.total() === G.S.minted }; });
    ok(det.same && det.conserved, 'G.step stays deterministic with the effects drawing between steps; gold conserved', det);
    const er = await pg.evaluate(() => getComputedStyle(G.$('err')).display === 'none' ? '' : G.$('err').textContent);
    ok(!pg.errs.length && !er, '390x844: no page errors, #err hidden', { errs: pg.errs, er });
    await pg.ctx.close();
  }

  // every size: the decor layers cover the viewport, take no touch, and nothing moves the HUD pieces off screen
  for (const [w, h] of [[320, 480], [360, 640], [390, 844], [568, 320], [640, 360], [844, 390]]) {
    const pg = await open(b, w, h);
    await pg.evaluate(() => { const S = G.S; S.me.carry = 80; S.me.mult = 2.9; }); await pg.waitForTimeout(300);
    const r = await pg.evaluate(() => { const box = id => { const e = G.$(id).getBoundingClientRect(); return { x: e.left, y: e.top, r: e.right, b: e.bottom }; };
      const v = box('hgVig'), hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      return { v, W: innerWidth, H: innerHeight, hit: hit && hit.id, inView: ['hTL', 'hTC', 'hTR', 'sk'].every(id => { const q = box(id); return q.x >= 0 && q.y >= 0 && q.r <= innerWidth + 0.5 && q.b <= innerHeight + 0.5; }),
        scroll: document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight }; });
    ok(r.v.x === 0 && r.v.y === 0 && r.v.r === r.W && r.v.b === r.H && r.hit === 'c' && r.inView && r.scroll, w + 'x' + h + ': the vignette fills the view, a tap in the middle reaches the arena, the HUD stays on screen, no scroll', r);
    if (w === 390 || w === 844) await pg.screenshot({ path: path.join(SHOTS, 'gamefx_hot_' + w + 'x' + h + '.png') });
    ok(!pg.errs.length, w + 'x' + h + ': no page errors', pg.errs);
    await pg.ctx.close();
  }

  // prefers-reduced-motion: no shake, no flying coins, no CSS pulses; the light (bursts, tint) stays
  {
    const pg = await open(b, 390, 844, true);
    await pg.evaluate(STAGE);
    const rm = await pg.evaluate(async () => { const S = G.S, me = S.me, a = S.ps[1]; me.carry = 200; a.carry = 0; a.x = me.x + 20; a.y = me.y; G.step(1); let shook = 0;
      await new Promise(r => { let i = 0; const f = () => { if (G.$('c').style.transform) shook++; if (++i < 8) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      me.carry = 50; me.mult = 2.8; await new Promise(r => setTimeout(r, 260)); const mx = G.$('hTL').querySelector('.mx');
      return { reduced: G.gamefx.reduced(), robbed: me.lost > 0, shook, moving: G.gamefx.moving, fly: G.gamefx.flying, bursts: G.gamefx.bursts, tint: G.gamefx.drawn.tint, mxAnim: mx && getComputedStyle(mx).animationName, skAfter: getComputedStyle(G.$('sk'), '::after').animationName }; });
    ok(rm.reduced && rm.robbed && rm.shook === 0 && rm.fly === 0 && rm.moving === 0 && rm.bursts > 0 && rm.tint === 'red' && rm.mxAnim === 'none' && rm.skAfter === 'none', 'reduced motion: no shake, no flying coins, sparks fade in place, no pulses; the flashes stay', rm);
    ok(!pg.errs.length, 'reduced motion: no page errors', pg.errs);
    await pg.ctx.close();
  }
  await b.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
