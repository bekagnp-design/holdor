/* 15_gamefx.js — FLEECE in-round light and motion (the owner, 2026-12-03: "polish every detail: lighting and animations ... in the
   game too"). Draw only: it never changes a rule, a number, a timer, gold (G.total() === S.minted) or G.step's determinism (no
   G.rnd(), only Math.random for looks; nothing written into game objects). Two layers through the core's hooks:
   - 'under' (after the ground and vaults, before coins and heroes, so names and numbers stay on top): vault light pools that breathe,
     flare on a bank and tighten toward you while you bank (the core's bank arc glows and thickens), a rotating light ring when vaults
     are about to move, the greed heat under each carrier (gold → deep orange as the multiplier rises, a white-hot rim past ×2.4;
     rivals only from ×2, a cue that they are worth robbing), dash / haste speed streaks, and every light flash (skills, bank, rob);
   - 'draw' (over everything the core draws): coin glints, pickup sparks and one "+N" counter that follows you through a spill, the
     bank (a ring, coins flying from you into the vault), the robbery (coins flying to the thief, a tiny screen shake when it is you),
     each skill's rings / bolts / web / column, embers on a hot carrier, chains / outlaw glows.
   - DOM (compositor only): a soft edge vignette, full-screen tints (red when robbed, gold when you bank, blue on your thunder) and the
     danger edge: the side of the screen toward the nearest lighter rival (the red ring) within 250 units pulses faintly red.
   HUD: the ×N chip heats and pulses, carry / score bounce when they grow, the clock turns red and ticks in the last 10 s, the skill
   button breathes when ready (a pseudo-element: the button itself never moves).
   Cheap: big glows are gradient sprites cached at their exact device size and blitted unscaled (no gradient fills per frame, no
   shadowBlur, no filters), small ones are 64 px sprites; at most 240 particles and 48 bursts; nothing runs while the page is hidden or the round is over.
   prefers-reduced-motion: no shake, no flying coins, no embers, sparks fade in place, the vault ring stands still, no CSS pulses;
   the light stays. G.gamefx = { CF, parts, flying, bursts, texts, drawn, shake, reduced, MAXP, MAXB, heatRgb, danger } for tests. */
(() => {
  const G = window.G; if (!G) return;
  const TAU = Math.PI * 2, MAXP = 240, MAXB = 48;
  const RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => !!(RM && RM.matches);
  const cv = G.$('c');
  const CF = { pools: 1, heat: 1, flashes: 1, streaks: 1, glints: 1, embers: 1 };   // switches (tests, profiling)

  /* ---------- sprites, rendered once ---------- */
  const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
  const glows = {};
  const glow = rgb => glows[rgb] || (glows[rgb] = mk(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(' + rgb + ',1)'); g.addColorStop(0.22, 'rgba(' + rgb + ',.6)'); g.addColorStop(0.55, 'rgba(' + rgb + ',.18)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }));
  const SPARK = mk(48, 48, c => { const g = c.createRadialGradient(24, 24, 0, 24, 24, 12); g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(1, 'rgba(255,214,110,0)'); c.fillStyle = g; c.fillRect(0, 0, 48, 48);
    c.fillStyle = 'rgba(255,248,220,.95)'; for (const [w, h] of [[24, 2.2], [2.2, 24]]) { c.beginPath(); c.moveTo(24 - w, 24); c.quadraticCurveTo(24, 24, 24, 24 - h); c.quadraticCurveTo(24, 24, 24 + w, 24); c.quadraticCurveTo(24, 24, 24, 24 + h); c.quadraticCurveTo(24, 24, 24 - w, 24); c.fill(); } });
  const COIN = mk(24, 24, c => { const g = c.createRadialGradient(9, 8, 1, 12, 12, 11); g.addColorStop(0, '#fff3c4'); g.addColorStop(0.45, '#f5c451'); g.addColorStop(1, '#b07a16'); c.fillStyle = g; c.beginPath(); c.arc(12, 12, 10.5, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(90,60,10,.8)'; c.lineWidth = 1.2; c.stroke(); c.strokeStyle = 'rgba(255,245,210,.7)'; c.beginPath(); c.arc(12, 12, 7, -2.6, -1.2); c.stroke(); });
  /* big glows: radial-gradient sprites rendered once at the exact device-pixel size they are drawn at (quantised to 4 px) and blitted
     unscaled at whole device pixels: a plain blit is about 4x cheaper than filling a gradient or upscaling a bitmap. Sizes stay fixed
     while a glow lives (breathing and fading go through alpha), so the cache stays small; least recently used out past 20 MB. */
  const STOPS = {
    soft: [[0, 1], [0.22, 0.6], [0.55, 0.18], [1, 0]],
    heat: [[0, 1], [0.55, 0.8], [0.8, 0.28], [1, 0]],
    rim: [[0, 1], [0.78, 0.95], [1, 0]],
    pool: [[0, 0.2], [0.6, 0.16], [0.82, 1], [0.88, 0.42], [1, 0]] };   // a ring of light on the vault's rim (r / 1.22r = 0.82), a faint warmth inside
  const SC = new Map(); let scBytes = 0;
  const sprite = (kind, rgb, Rd) => { const key = kind + rgb + '|' + Rd; let c = SC.get(key); if (c) { SC.delete(key); SC.set(key, c); return c; }
    const n = Rd * 2; c = mk(n, n, q => { const g = q.createRadialGradient(Rd, Rd, 0, Rd, Rd, Rd); for (const [o, a] of STOPS[kind]) g.addColorStop(o, 'rgba(' + rgb + ',' + a + ')'); q.fillStyle = g; q.fillRect(0, 0, n, n); });
    SC.set(key, c); scBytes += n * n * 4; drawn.sprites++;
    while (scBytes > 20e6 && SC.size > 1) { const [k0, c0] = SC.entries().next().value; SC.delete(k0); scBytes -= c0.width * c0.height * 4; }
    return c; };
  let D = 1;   // device pixels per CSS pixel of the canvas
  /* call with the identity transform set; sx, sy, R in CSS pixels */
  const blit = (ctx, kind, rgb, sx, sy, R, a) => { if (R <= 0 || a <= 0.004) return; const Rd = Math.max(4, Math.round(R * D / 4) * 4); ctx.globalAlpha = Math.min(1, a); ctx.drawImage(sprite(kind, rgb, Rd), Math.round(sx * D) - Rd, Math.round(sy * D) - Rd); };
  /* the vignette (a warm centre where you stand, darker edges), the full-screen tints and the danger edge are DOM layers at the bottom
     of #hud: the compositor blends them, the canvas pays nothing; pointer-events none; they exist only while the HUD shows (a round) */
  const hud = G.$('hud'), vigEl = document.createElement('div'), tintEl = document.createElement('div'), dgEl = document.createElement('div');
  vigEl.id = 'hgVig'; tintEl.id = 'hgTint'; dgEl.id = 'hgDanger'; for (const e of [vigEl, tintEl, dgEl]) e.setAttribute('aria-hidden', 'true');
  dgEl.innerHTML = '<i class="t"></i><i class="r"></i><i class="b"></i><i class="l"></i>'; const dgSide = [...dgEl.children];
  if (hud) { hud.insertBefore(dgEl, hud.firstChild); hud.insertBefore(tintEl, hud.firstChild); hud.insertBefore(vigEl, hud.firstChild); }

  /* ---------- colours ---------- */
  const rgbOf = {}; const hexRgb = h => rgbOf[h] || (rgbOf[h] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(','));
  const godRgb = g => hexRgb((G.GODS[g] && G.GODS[g].c) || '#f5c451');
  const lerp = (a, b, u) => a + (b - a) * u;
  /* greed heat: x1 gold, x2 orange, x3 a deep orange (the white-hot part is a separate rim); 12 steps keep the gradient cache small */
  const heatU = mult => Math.max(0, Math.min(1, ((mult || 1) - 1) / 2));
  const heatRgb = mult => { const u = Math.round(heatU(mult) * 11) / 11; const A = [245, 196, 81], B = [255, 140, 40], C = [255, 120, 30];
    const q = u < 0.5 ? A.map((x, i) => lerp(x, B[i], u / 0.5)) : B.map((x, i) => lerp(x, C[i], (u - 0.5) / 0.5)); return q.map(Math.round).join(','); };

  /* ---------- state: particles P, bursts B, your pickup counter PK ---------- */
  let P = [], B = [], PK = null, roundS = null, now = performance.now() / 1000, lastNow = now, K = 1, shake = { until: 0, amp: 0, set: false };
  const drawn = { sprites: 0, under: 0, top: 0, bursts: 0, parts: 0, glows: 0, glints: 0, tints: 0, tint: '', flashes: 0, pk: 0 };
  const fresh = () => { P = []; B = []; PK = null; tintEl.className = ''; danger(null); shake.until = 0; if (shake.set) { cv.style.transform = ''; shake.set = false; } };
  G.on('start', S => { roundS = S; fresh(); hudPrev.c = 0; hudPrev.s = 0; });
  const live = () => { const S = G.S; return S && S === roundS && !S.over && !document.hidden; };
  /* only what the camera can see takes a slot (a robbery across the map costs nothing) */
  const near = (x, y) => { const S = G.S; if (!S) return false; const k = K || 1; return Math.abs(x - S.camX) < G.W / 2 / k + 160 && Math.abs(y - S.camY) < G.H / 2 / k + 160; };
  /* under reduced motion a spark fades where it was born */
  const part = o => { if (P.length >= MAXP) P.shift(); if (o.k === 's' && reduced()) { o.vx = o.vy = o.g = 0; } P.push(o); drawn.parts++; };
  const burst = o => { if (B.length >= MAXB) B.shift(); o.t0 = performance.now() / 1000 + (o.dl || 0); B.push(o); drawn.bursts++; };
  const hidden = p => { const S = G.S; return p !== S.me && p.inv > S.t; };   // a vanished rival shows nothing (no glow gives him away)
  const fixed = p => ({ x: p.x, y: p.y });

  const sparks = (x, y, n, rgb, sp, life) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = sp * (0.4 + Math.random() * 0.8); part({ k: 's', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: life * (0.7 + Math.random() * 0.5), age: 0, sz: 2 + Math.random() * 2.5, rgb }); } };

  /* ---------- events ---------- */
  G.on('pickup', (p, c) => { if (!live() || !near(c.x, c.y) || hidden(p)) return; const S = G.S, t = performance.now() / 1000;
    sparks(c.x, c.y, p === S.me ? 5 : 3, '255,214,110', 90, 0.42); burst({ k: 'flash', x: c.x, y: c.y, r: 26, rgb: '255,214,110', dur: 0.25, a: 0.7 });
    if (p === S.me) {   // one counter through a spill: coins within 350 ms add up, it re-pops on each, fades 0.4 s after the last
      if (PK && t - PK.last < 0.35) { PK.n += c.v; PK.last = t; PK.pop = t; } else PK = { n: c.v, t0: t, last: t, pop: t }; drawn.pk++; } });
  G.on('bank', (p, amt) => { if (!live()) return; const S = G.S; const v = G.nearestVault(p); if (v) vflare.set(v, performance.now() / 1000);
    if (!near(p.x, p.y)) return;
    burst({ k: 'ring', x: p.x, y: p.y, r: G.radius(p) + 46, rgb: '255,214,110', dur: 0.45, w: 4 });
    burst({ k: 'flash', x: p.x, y: p.y, r: 84, rgb: '255,220,140', dur: 0.4, a: 0.9 });
    const vc = v ? fixed(v) : { x: p.x, y: p.y - 60 };
    if (!reduced()) { const n = Math.min(12, 4 + Math.round(amt / 8)); for (let i = 0; i < n; i++) part({ k: 'f', x: p.x, y: p.y, to: vc, life: 0.36 + i * 0.03, age: 0, ox: (Math.random() - 0.5) * 26, oy: (Math.random() - 0.5) * 26, arc: 40 + Math.random() * 40, sz: 10 }); }
    burst({ k: 'ring', x: vc.x, y: vc.y, r: (v ? v.r : 90) * 1.1, rgb: '255,214,110', dur: 0.55, w: 5, dl: reduced() ? 0 : 0.4 });   // the vault takes the coins
    burst({ k: 'flash', x: vc.x, y: vc.y, r: (v ? v.r : 90) * 0.9, rgb: '255,226,150', dur: 0.45, a: 0.6, dl: reduced() ? 0 : 0.4 });
    sparks(p.x, p.y, 8, '255,232,170', 150, 0.5);
    if (p === S.me) flash('gold'); });
  G.on('rob', (L, H, take) => { if (!live()) return; const S = G.S, mine = L === S.me || H === S.me; if (!mine && !near(H.x, H.y)) return;
    burst({ k: 'flash', x: H.x, y: H.y, r: G.radius(H) * 2.2 + 26, rgb: '255,70,58', dur: 0.4, a: 0.95 });
    burst({ k: 'ring', x: H.x, y: H.y, r: G.radius(H) + 40, rgb: '255,90,80', dur: 0.35, w: 4 });
    const to = hidden(L) ? fixed(L) : L;   // a vanished thief: the coins go where he stood, they never trace his path
    if (!reduced()) { const n = Math.min(10, 2 + Math.round(take / 4)); for (let i = 0; i < n; i++) part({ k: 'f', x: H.x, y: H.y, to, life: 0.38 + i * 0.035, age: 0, ox: (Math.random() - 0.5) * 24, oy: (Math.random() - 0.5) * 24, arc: 50 + Math.random() * 50, sz: 10 }); }
    else if (!hidden(L)) burst({ k: 'flash', x: L.x, y: L.y, r: 60, rgb: '255,214,110', dur: 0.35, a: 0.7 });
    if (H === S.me) { flash('red'); kick(4); }
    else if (L === S.me) kick(2); });
  G.on('thunder', (p, q) => { if (!live() || (!near(p.x, p.y) && !near(q.x, q.y))) return; bolt(p, q, '200,215,255'); burst({ k: 'flash', x: q.x, y: q.y, r: 80, rgb: '170,190,255', dur: 0.35, a: 0.9 }); });
  const vflare = new WeakMap();
  const lastPos = new WeakMap();   // the hero's spot one step ago (Sun Wukong's leap leaves a trail from there)
  G.on('step', () => { const S = G.S; if (!S) return; for (const p of S.ps) { let q = lastPos.get(p); if (!q) lastPos.set(p, q = { x: p.x, y: p.y }); q.x = p.x; q.y = p.y; } });
  function bolt(a, b, rgb) { const pts = []; const n = 7, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
    for (let i = 0; i <= n; i++) { const u = i / n, j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * Math.min(60, d * 0.22); pts.push([a.x + dx * u + nx * j, a.y + dy * u + ny * j]); }
    burst({ k: 'bolt', pts, rgb, dur: 0.32 }); }
  G.on('skill', p => { if (!live() || !near(p.x, p.y) || hidden(p) && p.god !== 'loki') return; const S = G.S, rgb = godRgb(p.god), g = p.god, me = p === S.me;
    burst({ k: 'flash', x: p.x, y: p.y, r: 66, rgb, dur: 0.3, a: 0.85 });
    if (g === 'thor') { const R = G.mod('thorR', p, 170); burst({ k: 'ring', x: p.x, y: p.y, r: R, rgb: '200,215,255', dur: 0.5, w: 6 }); burst({ k: 'flash', x: p.x, y: p.y, r: R * 0.5, rgb: '160,185,255', dur: 0.35, a: 0.7 });
      for (let i = 0; i < 4; i++) { const a = Math.random() * TAU, rr = R * (0.5 + Math.random() * 0.5); bolt(p, { x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr }, '190,205,255'); }
      if (me) flash('blue'); }
    else if (g === 'hermes' || g === 'koroglu' || g === 'dali') { const a = Math.atan2(-p.fy, -p.fx); for (let i = 0; i < 10; i++) { const da = a + (Math.random() - 0.5) * 0.9, v = 160 + Math.random() * 160; part({ k: 's', x: p.x, y: p.y, vx: Math.cos(da) * v, vy: Math.sin(da) * v, g: 0, life: 0.35 + Math.random() * 0.2, age: 0, sz: 2.5, rgb }); } }
    else if (g === 'loki' || g === 'kitsune') { for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, d = 10 + Math.random() * 40; part({ k: 's', x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, vx: 0, vy: -30 - Math.random() * 50, g: 0, life: 0.5 + Math.random() * 0.4, age: 0, sz: 2 + Math.random() * 2, rgb, tw: 1 }); }
      burst({ k: 'ring', x: p.x, y: p.y, r: 70, rgb, dur: 0.45, w: 3 }); }
    else if (g === 'amirani') burst({ k: 'ring', x: p.x, y: p.y, r: G.radius(p) + 34, rgb: '255,170,110', dur: 0.4, w: 6, inward: 1 });
    else if (g === 'robin') burst({ k: 'ring', x: p.x, y: p.y, r: 80, rgb, dur: 0.45, w: 4 });
    else if (g === 'wukong') { const q = lastPos.get(p); if (q) { const n = 9; for (let i = 0; i < n; i++) { const u = i / (n - 1); part({ k: 's', x: lerp(q.x, p.x, u), y: lerp(q.y, p.y, u), vx: (Math.random() - 0.5) * 30, vy: -20, g: 0, life: 0.45 + u * 0.35, age: 0, sz: 7 + Math.random() * 4, rgb: '255,226,170' }); } } }
    else if (g === 'anansi') burst({ k: 'web', x: p.x, y: p.y, r: G.mod('webR', p, 200), rgb, dur: 0.75 });
    else if (g === 'anubis') { let tq = null; for (const q of S.ps) if (q !== p && q.slow > S.t + 1 && G.dist(p, q) < 260) { if (!tq || q.carry > tq.carry) tq = q; } if (tq) { burst({ k: 'col', x: tq.x, y: tq.y, r: 60, rgb, dur: 0.7 }); burst({ k: 'ring', x: tq.x, y: tq.y, r: G.radius(tq) + 26, rgb, dur: 0.5, w: 4, inward: 1 }); } }
    else if (g === 'perun') { const f = S.fx.find(f => f.kind === 'text' && f.t === S.t && f.s[0] === '-'); if (f) { const tq = { x: f.x, y: f.y + 30 }; bolt(p, tq, '225,232,240'); burst({ k: 'flash', x: tq.x, y: tq.y, r: 70, rgb: '220,228,240', dur: 0.35, a: 0.9 }); } } });

  const flash = v => { tintEl.className = ''; void tintEl.offsetWidth; tintEl.className = 'on ' + v; drawn.tints++; drawn.tint = v; };   // restart the fade
  const kick = amp => { if (reduced()) return; shake.amp = now < shake.until ? Math.max(amp, shake.amp) : amp; shake.until = now + 0.15; };
  /* the danger edge: the side toward the nearest lighter rival (he can rob you) within 250 units, stronger as he closes in */
  const DG = { on: false, sides: [0, 0, 0, 0], who: null };
  function danger(q) { const S = G.S, me = S && S.me;
    if (!q || !me) { if (DG.on) { dgEl.classList.remove('on'); DG.on = false; DG.who = null; } return; }
    const dx = q.x - me.x, dy = q.y - me.y, d = Math.hypot(dx, dy) || 1, s = 0.45 + 0.55 * Math.max(0, 1 - d / 250);
    const sides = [Math.max(0, -dy / d), Math.max(0, dx / d), Math.max(0, dy / d), Math.max(0, -dx / d)].map(v => +(s * Math.min(1, v * 1.25)).toFixed(2));
    for (let i = 0; i < 4; i++) if (sides[i] !== DG.sides[i]) dgSide[i].style.opacity = sides[i];
    DG.sides = sides; DG.who = q.id; if (!DG.on) { dgEl.classList.add('on'); DG.on = true; } }
  const threat = S => { const me = S.me; if (me.carry <= 0 || me.imm > S.t || me.inv > S.t) return null; const v = G.nearestVault(me); if (v && G.dist(me, v) < v.r) return null;   // a hero in a vault cannot be robbed
    let best = null, bd = 250; for (const q of S.ps) { if (q === me || q.carry >= me.carry || q.inv > S.t) continue; const d = G.dist(me, q); if (d < bd) { bd = d; best = q; } } return best; };

  /* ---------- the 'under' layer ---------- */
  G.on('under', (ctx, k, ox, oy) => { const S = G.S; if (!S || S.over) return; K = k; drawn.under++; D = cv.width / (G.W || 1);
    const t = performance.now() / 1000, me = S.me, X = x => x * k + ox, Y = y => y * k + oy, RD = reduced(), W = G.W, H = G.H;
    const off = (sx, sy, R) => sx < -R || sx > W + R || sy < -R || sy > H + R;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // vault light pools: a soft ring of light on the rim (the core fills the inside); they breathe, flare on a bank, brighten while you bank
    if (CF.pools) for (const v of S.vaults) { const sx = X(v.x), sy = Y(v.y), r = v.r * k; if (off(sx, sy, r * 1.3)) continue;
      const fl = vflare.get(v), fa = fl ? Math.max(0, 1 - (t - fl) / 0.8) : 0, bp = me.bankT > 0 && G.dist(me, v) < v.r ? Math.min(1, me.bankT / G.mod('bankT', me, G.BANK_T)) : 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0); blit(ctx, 'pool', '245,196,81', sx, sy, r * 1.22, 0.42 + 0.1 * Math.sin(t * 2.2 + v.x * 0.01) + 0.5 * fa + 0.25 * bp); ctx.setTransform(D, 0, 0, D, 0, 0); ctx.globalAlpha = 1;
      if (v.nx != null) {   // about to move: a light ring turns around the old spot, the next spot fades in (reduced motion: it stands and pulses)
        const left = Math.max(0, (S.vNext || 0) - S.t), u = Math.max(0, Math.min(1, 1 - left / 3)), sp = RD ? 0 : 1.6 + 4 * u, pa = RD ? 0.75 + 0.25 * Math.sin(t * 5) : 1;
        ctx.lineWidth = 3 + 2 * u; ctx.strokeStyle = 'rgba(255,214,120,' + ((0.35 + 0.4 * u) * pa).toFixed(3) + ')';
        for (let i = 0; i < 3; i++) { const a0 = t * sp + i * TAU / 3; ctx.beginPath(); ctx.arc(sx, sy, r + 6, a0, a0 + 0.9); ctx.stroke(); }
        const nx = X(v.nx), ny = Y(v.ny);
        for (let i = 0; i < 3; i++) { const a0 = -t * sp + i * TAU / 3; ctx.beginPath(); ctx.arc(nx, ny, r + 6, a0, a0 + 0.7); ctx.stroke(); } } }
    // banking: your progress arc glows and thickens as it fills, a warm light gathers on you
    if (me.bankT > 0 && !S.over) { const bp = Math.min(1, me.bankT / G.mod('bankT', me, G.BANK_T)), r = G.radius(me) * k, sx = X(me.x), sy = Y(me.y);
      ctx.setTransform(1, 0, 0, 1, 0, 0); blit(ctx, 'soft', '255,214,110', sx, sy, r * 2.2, 0.1 + 0.35 * bp); ctx.setTransform(D, 0, 0, D, 0, 0);
      ctx.globalAlpha = 0.2 + 0.3 * bp; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,214,110,1)'; ctx.lineWidth = 5 + 6 * bp; ctx.beginPath(); ctx.arc(sx, sy, r + 5, -Math.PI / 2, -Math.PI / 2 + TAU * bp); ctx.stroke(); }
    // the greed heat under each carrier (you always; a rival only from x2, brighter from x2.2: worth robbing); a white-hot rim past x2.4
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (CF.heat) { const bodies = S.ps.filter(p => !hidden(p) && p.carry > 0).map(p => ({ p, x: p.x, y: p.y, carry: p.carry, mult: p.mult, a: p.inv > S.t ? 0.35 : 1, self: p === me }))
        .concat(S.decoys.map(d => ({ p: d.owner, x: d.x, y: d.y, carry: d.carry, mult: d.owner.mult, a: 0.9, self: false })));
      for (const b of bodies) { const u = heatU(b.mult); if (b.carry <= 0 || !b.self && u < 0.5) continue; const r = G.radius({ carry: b.carry }) * k, sx = X(b.x), sy = Y(b.y);
        const R = r + (7 + Math.min(12, Math.sqrt(b.carry) * 0.8) + 12 * u) * k; if (off(sx, sy, R)) continue; const br = RD ? 1 : 0.88 + 0.12 * Math.sin(t * (3 + 5 * u) + b.x);
        blit(ctx, 'heat', heatRgb(b.mult), sx, sy, R, b.a * br * (b.self ? 0.32 + 0.4 * u : u >= 0.6 ? 0.5 + 0.4 * (u - 0.6) / 0.4 : 0.34)); drawn.glows++;
        if (u > 0.7) blit(ctx, 'rim', '255,244,214', sx, sy, r + 6 * Math.max(0.8, k), b.a * (u - 0.7) / 0.3 * 0.85); } }
    // every light flash sits here, under the heroes and their labels (rings, bolts, webs and columns stay on top)
    if (CF.flashes) for (const b of B) { if (b.k !== 'flash') continue; const u = (t - b.t0) / b.dur; if (u < 0 || u >= 1) continue; const sx = X(b.x), sy = Y(b.y), R = b.r * k; if (off(sx, sy, R)) continue;
      blit(ctx, 'soft', b.rgb, sx, sy, R, b.a * (1 - u) * (1 - u)); drawn.flashes++; }
    ctx.setTransform(D, 0, 0, D, 0, 0); ctx.globalAlpha = 1;
    // dash / haste speed streaks
    if (CF.streaks) for (const p of S.ps) { if (hidden(p) || !(p.dash > S.t || p.haste > S.t)) continue; const v = Math.hypot(p.vx || 0, p.vy || 0); if (v < 80) continue;
      const r = G.radius(p) * k, sx = X(p.x), sy = Y(p.y), ux = -(p.vx || 0) / v, uy = -(p.vy || 0) / v, L = Math.min(140, v * 0.16) * k, rgb = godRgb(p.god);
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) { const ox_ = -uy * r * 0.6 * i, oy_ = ux * r * 0.6 * i, l = L * (i ? 0.7 : 1), g = ctx.createLinearGradient(sx + ox_, sy + oy_, sx + ox_ + ux * (r + l), sy + oy_ + uy * (r + l));
        g.addColorStop(0, 'rgba(' + rgb + ',.0)'); g.addColorStop(0.35, 'rgba(' + rgb + ',.65)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); ctx.strokeStyle = g; ctx.globalAlpha = p.inv > S.t ? 0.35 : 1; ctx.lineWidth = Math.max(2, 3 * k);
        ctx.beginPath(); ctx.moveTo(sx + ox_ + ux * r * 0.3, sy + oy_ + uy * r * 0.3); ctx.lineTo(sx + ox_ + ux * (r + l), sy + oy_ + uy * (r + l)); ctx.stroke(); } }
    ctx.restore();
  });

  /* ---------- the top layer ---------- */
  G.on('draw', (ctx, k, ox, oy) => { const S = G.S; now = performance.now() / 1000; const dt = Math.min(0.05, Math.max(0, now - lastNow)); lastNow = now;
    if (!S || S.over || S !== roundS) { if (shake.set) { cv.style.transform = ''; shake.set = false; } return; }
    K = k; drawn.top++; D = cv.width / (G.W || 1); const me = S.me, X = x => x * k + ox, Y = y => y * k + oy, RD = reduced();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // coin glints: each coin catches the light now and then (its own phase from its spot)
    if (CF.glints) for (const c of S.coins) { const sx = X(c.x), sy = Y(c.y); if (sx < -20 || sx > G.W + 20 || sy < -20 || sy > G.H + 20) continue;
      const ph = Math.abs(Math.sin(c.x * 12.9898 + c.y * 78.233) * 43758.5453) % 1, g = (now / 2.4 + ph) % 1; if (g > 0.14) continue;
      const s = Math.sin(g / 0.14 * Math.PI), r = (c.v >= 8 ? 8 : c.v >= 4 ? 6.5 : 5) * k + 1, z = (10 + 12 * s) * Math.max(0.8, k);
      ctx.globalAlpha = s; ctx.drawImage(SPARK, sx + r * 0.35 - z / 2, sy - r * 0.45 - z / 2, z, z); drawn.glints++; }
    // embers off a hot carrier (the greed multiplier past about x1.9)
    if (!RD && CF.embers) for (const p of S.ps) { if (hidden(p) || p.carry <= 0) continue; const u = heatU(p.mult); if (u < 0.45 || !near(p.x, p.y)) continue;
      const rate = (u - 0.45) * (p === me ? 40 : 18) * dt; let n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
      const r = G.radius(p); while (n-- > 0) { const a = Math.random() * TAU; part({ k: 's', x: p.x + Math.cos(a) * r * 0.9, y: p.y + Math.sin(a) * r * 0.9, vx: Math.cos(a) * 20, vy: -50 - Math.random() * 60, g: -30, life: 0.5 + Math.random() * 0.4, age: 0, sz: 1.8 + Math.random() * 2, rgb: u > 0.85 ? '255,236,190' : '255,150,60', tw: 1 }); } }
    // Amirani's chains (no robbery while they hold) and Robin's outlaw mark
    for (const p of S.ps) { if (hidden(p)) continue; const sx = X(p.x), sy = Y(p.y), r = G.radius(p) * k; if (sx < -r * 3 || sx > G.W + r * 3 || sy < -r * 3 || sy > G.H + r * 3) continue;
      if (p.imm > S.t) { ctx.setTransform(1, 0, 0, 1, 0, 0); blit(ctx, 'soft', '255,150,90', sx, sy, r + 22 * k, 0.28 + 0.12 * Math.sin(now * 6)); ctx.setTransform(D, 0, 0, D, 0, 0);
        ctx.globalAlpha = 0.9; ctx.strokeStyle = 'rgba(255,200,150,.9)'; ctx.lineWidth = Math.max(1.5, 2 * k); const rr = r + 7, n = 12, rot = RD ? 0 : now * 1.4;
        for (let i = 0; i < n; i++) { const a = rot + i / n * TAU; ctx.beginPath(); ctx.ellipse(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 4 * Math.max(0.8, k), 2.2 * Math.max(0.8, k), a + Math.PI / 2, 0, TAU); ctx.stroke(); } }
      if (p.outlaw > S.t) { ctx.setTransform(1, 0, 0, 1, 0, 0); blit(ctx, 'soft', godRgb(p.god), sx, sy, r + 18 * k, 0.25 + 0.15 * Math.sin(now * 5)); ctx.setTransform(D, 0, 0, D, 0, 0); } }
    // particles
    for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.age += dt; if (q.age >= q.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
      const u = q.age / q.life;
      if (q.k === 'f') {   // a coin flying in an arc (to the thief, who it follows while he is seen, or into the vault)
        const to = q.to, e = 1 - (1 - u) * (1 - u), x = lerp(q.x + q.ox, to.x, e), y = lerp(q.y + q.oy, to.y, e) - Math.sin(u * Math.PI) * q.arc, z = q.sz * Math.max(0.8, k);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = u > 0.85 ? (1 - u) / 0.15 : 1; ctx.drawImage(COIN, X(x) - z / 2, Y(y) - z / 2, z, z);
        ctx.globalCompositeOperation = 'lighter'; const ga = ctx.globalAlpha * 0.5; ctx.setTransform(1, 0, 0, 1, 0, 0); blit(ctx, 'soft', '255,214,110', X(x), Y(y), z, ga); ctx.setTransform(D, 0, 0, D, 0, 0); continue; }
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.k === 's') { q.vx *= 0.96; q.vy *= q.g ? 1 : 0.96; }
      const sx = X(q.x), sy = Y(q.y);
      const z = q.sz * 2.5 * Math.max(0.8, k) * (1 - u * 0.5); ctx.setTransform(1, 0, 0, 1, 0, 0); blit(ctx, 'soft', q.rgb, sx, sy, z, (1 - u) * (q.tw ? 0.6 + 0.4 * Math.sin(now * 30 + i) : 1)); ctx.setTransform(D, 0, 0, D, 0, 0); }
    // bursts (the flashes are drawn on the 'under' layer; here they only expire)
    for (let i = B.length - 1; i >= 0; i--) { const b = B[i], u = (now - b.t0) / b.dur; if (u >= 1) { B.splice(i, 1); continue; } if (u < 0 || b.k === 'flash') continue; const sx = X(b.x || 0), sy = Y(b.y || 0);
      if (b.k === 'ring') { const e = 1 - (1 - u) * (1 - u), R = b.r * k * (b.inward ? 1.4 - 0.6 * e : 0.35 + 0.65 * e); ctx.globalAlpha = 1 - u;
        ctx.strokeStyle = 'rgba(' + b.rgb + ',.35)'; ctx.lineWidth = b.w * 2.2 * Math.max(0.7, k); ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(' + b.rgb + ',1)'; ctx.lineWidth = b.w * Math.max(0.7, k) * (1 - u * 0.6); ctx.stroke(); }
      else if (b.k === 'bolt') { ctx.globalAlpha = u < 0.15 ? 1 : (1 - u) / 0.85; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        for (const [w, a] of [[8, 0.25], [2.5, 1]]) { ctx.strokeStyle = 'rgba(' + b.rgb + ',' + a + ')'; ctx.lineWidth = w * Math.max(0.7, k); ctx.beginPath(); b.pts.forEach(([x, y], j) => j ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))); ctx.stroke(); } }
      else if (b.k === 'web') { const R = b.r * k * (0.6 + 0.4 * Math.min(1, u * 3)); ctx.globalAlpha = (1 - u) * 0.9; ctx.strokeStyle = 'rgba(' + b.rgb + ',.9)'; ctx.lineWidth = Math.max(1, 1.6 * k); ctx.beginPath();
        for (let j = 0; j < 8; j++) { const a = j / 8 * TAU; ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * R, sy + Math.sin(a) * R); }
        for (const f of [0.4, 0.7, 1]) for (let j = 0; j <= 8; j++) { const a = j / 8 * TAU, x = sx + Math.cos(a) * R * f, y = sy + Math.sin(a) * R * f; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke(); }
      else if (b.k === 'col') { const w = b.r * k, h = w * 4; ctx.globalAlpha = (u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8) * 0.85; ctx.drawImage(glow(b.rgb), sx - w / 2, sy - h + w * 0.4, w, h); ctx.drawImage(glow('255,255,255'), sx - w / 4, sy - h * 0.8, w / 2, h * 0.8); } }
    ctx.restore();
    // your pickup counter: one "+N" above your name that climbs through a spill, re-pops on each coin, fades 0.4 s after the last
    if (PK) { const a = now - PK.last; if (a >= 0.65) PK = null; else {
      const r = G.radius(me) * k, lift = Math.max(0, +G.mod('lift', me, 0) || 0), pp = now - PK.pop, ap = now - PK.t0;
      const sc = RD ? 1 : ap < 0.1 ? 0.6 + ap / 0.1 * 0.55 : pp < 0.07 ? 1 + 0.15 * pp / 0.07 : pp < 0.2 ? 1.15 - 0.15 * (pp - 0.07) / 0.13 : 1;
      const fade = a < 0.25 ? 0 : (a - 0.25) / 0.4, rise = RD ? 0 : fade * 14;
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.globalAlpha = 1 - fade;
      ctx.setTransform(D * sc, 0, 0, D * sc, X(me.x) * D, (Y(me.y) - r - 34 - lift - rise) * D);
      ctx.font = '800 15px -apple-system, system-ui, sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; const s = '+' + PK.n; ctx.strokeText(s, 0, 0); ctx.fillStyle = '#ffd36a'; ctx.fillText(s, 0, 0);
      ctx.restore(); } }
    // the tiny screen shake (≤ 4 px, 150 ms): the canvas moves, never the HUD
    if (now < shake.until && !RD) { const a = shake.amp * (shake.until - now) / 0.15; cv.style.transform = 'translate(' + ((Math.random() * 2 - 1) * a).toFixed(1) + 'px,' + ((Math.random() * 2 - 1) * a).toFixed(1) + 'px)'; shake.set = true; }
    else if (shake.set) { cv.style.transform = ''; shake.set = false; }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && shake.set) { cv.style.transform = ''; shake.set = false; } });

  /* ---------- HUD: the ×N chip heats, numbers bounce, the clock ticks red in the last 10 s, the skill button breathes ---------- */
  const css = document.createElement('style');
  css.textContent = '#hgVig,#hgTint,#hgDanger,#hgDanger i{position:absolute;inset:0;pointer-events:none}'
    + '#hgVig{background:radial-gradient(ellipse 75% 60% at 50% 50%,rgba(255,196,120,.07) 0,rgba(255,196,120,0) 38%,rgba(0,0,0,0) 55%,rgba(0,0,0,.22) 78%,rgba(0,0,0,.5) 100%)}'
    + '#hgTint{opacity:0}#hgTint.on{animation:hgTint .45s ease-out both}'
    + '#hgTint.red{background:radial-gradient(ellipse 80% 70% at 50% 50%,rgba(255,52,40,0) 40%,rgba(255,52,40,.32) 78%,rgba(255,52,40,.62) 100%)}'
    + '#hgTint.gold{background:radial-gradient(ellipse 80% 70% at 50% 50%,rgba(255,200,90,.10) 0,rgba(255,200,90,0) 45%,rgba(255,200,90,.28) 100%)}'
    + '#hgTint.blue{background:radial-gradient(ellipse 80% 70% at 50% 50%,rgba(170,190,255,.12) 0,rgba(170,190,255,0) 45%,rgba(150,175,255,.32) 100%)}'
    + '@keyframes hgTint{0%{opacity:0}12%{opacity:1}100%{opacity:0}}'
    + '#hgDanger{opacity:0;transition:opacity .3s}#hgDanger.on{opacity:1;animation:hgDanger .9s ease-in-out infinite}'
    + '#hgDanger i{opacity:0;transition:opacity .25s}'
    + '#hgDanger .t{bottom:auto;height:20%;background:linear-gradient(180deg,rgba(255,52,40,.34),rgba(255,52,40,0))}'
    + '#hgDanger .b{top:auto;height:20%;background:linear-gradient(0deg,rgba(255,52,40,.34),rgba(255,52,40,0))}'
    + '#hgDanger .l{right:auto;width:22%;background:linear-gradient(90deg,rgba(255,52,40,.34),rgba(255,52,40,0))}'
    + '#hgDanger .r{left:auto;width:22%;background:linear-gradient(270deg,rgba(255,52,40,.34),rgba(255,52,40,0))}'
    + '@keyframes hgDanger{0%,100%{opacity:.5}50%{opacity:1}}'
    + '#hTL .c,#hTL .hgB{display:inline-block;transform-origin:0 60%}'
    + '#hTL .mx{display:inline-block;transition:background-color .3s,color .3s,box-shadow .3s}'
    + '#hTL .mx.hgHeat{animation:hgMx var(--hgP,1.2s) ease-in-out infinite}'
    + '@keyframes hgMx{0%,100%{transform:scale(1)}50%{transform:scale(1.13)}}'
    + '#hTL .hgBump{animation:hgBump .34s cubic-bezier(.2,1.5,.4,1) both}'
    + '@keyframes hgBump{0%{transform:scale(1)}35%{transform:scale(1.2);text-shadow:0 0 12px rgba(245,196,81,.85)}100%{transform:scale(1);text-shadow:0 0 0 rgba(245,196,81,0)}}'
    + '#hTC.hgHot b{color:#ff453a!important;text-shadow:0 0 14px rgba(255,69,58,.55);animation:hgTick 1s ease-out infinite}'
    + '@keyframes hgTick{0%{transform:scale(1.16)}30%,100%{transform:scale(1)}}'
    + '#sk::after{content:"";position:absolute;inset:-4px;border-radius:50%;pointer-events:none;box-shadow:0 0 18px 3px rgba(245,196,81,.55),inset 0 0 12px rgba(245,196,81,.25);opacity:0;transition:opacity .25s}'
    + '#sk.on:not(.cd)::after{animation:hgReady 2.4s ease-in-out infinite}'
    + '#sk.hgRdy::before{content:"";position:absolute;inset:-2px;border-radius:50%;pointer-events:none;box-shadow:0 0 0 3px rgba(255,236,180,.9);animation:hgRing .45s ease-out both}'
    + '@keyframes hgReady{0%,100%{opacity:.3}50%{opacity:.8}}@keyframes hgRing{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.35)}}'
    + '@media (prefers-reduced-motion:reduce){#hTL .mx.hgHeat,#hTL .hgBump,#hTC.hgHot b,#sk.hgRdy::before{animation:none!important}#sk.on:not(.cd)::after{animation:none;opacity:.55}#hgDanger.on{animation:none;opacity:.8}}';
  document.head.appendChild(css);
  const hudPrev = { c: 0, s: 0, cBump: -9, sBump: -9, cd: false };
  const sync = (el, cls, t0, dur) => { if (!el) return; const a = now - t0; if (a < dur) { el.classList.add(cls); el.style.animationDelay = (-a).toFixed(3) + 's'; } };
  G.on('hud', S => { if (!S || S !== roundS) return; now = performance.now() / 1000; const me = S.me, tl = G.$('hTL'), tc = G.$('hTC'), sk = G.$('sk');
    // the score text node "🏦 N" gets a span (the text stays the same)
    const last = tl.lastChild; let sb = null; if (last && last.nodeType === 3) { sb = document.createElement('span'); sb.className = 'hgB'; sb.textContent = last.textContent; tl.replaceChild(sb, last); }
    const c = tl.querySelector('.c'), mx = tl.querySelector('.mx');
    if (me.carry > hudPrev.c) hudPrev.cBump = now; if ((me.score || 0) > hudPrev.s) hudPrev.sBump = now; hudPrev.c = me.carry; hudPrev.s = me.score || 0;
    sync(c, 'hgBump', hudPrev.cBump, 0.34); sync(sb, 'hgBump', hudPrev.sBump, 0.34);
    if (mx) { const u = heatU(me.mult), ch = [245, lerp(196, 140, u), lerp(81, 40, u)].map(Math.round).join(',');   // the chip: gold → a deep orange-gold with a white-hot glow (red stays for threat)
      mx.style.background = 'rgba(' + ch + ',' + (0.22 + 0.5 * u).toFixed(2) + ')'; mx.style.color = u > 0.5 ? '#fff' : '#ffe08a'; mx.style.textShadow = u > 0.5 ? '0 1px 2px rgba(60,25,0,.55)' : '';
      mx.style.boxShadow = '0 0 ' + Math.round(2 + 10 * u) + 'px rgba(255,' + Math.round(lerp(196, 150, u)) + ',60,' + (0.2 + 0.5 * u).toFixed(2) + ')' + (u > 0.6 ? ',0 0 ' + Math.round(4 + 10 * (u - 0.6) / 0.4) + 'px rgba(255,240,200,' + (0.25 + 0.4 * (u - 0.6) / 0.4).toFixed(2) + ')' : '');
      if (u > 0.25) { const per = 1.3 - 0.75 * u; mx.style.setProperty('--hgP', per.toFixed(2) + 's'); mx.classList.add('hgHeat'); mx.style.animationDelay = (-(now % per)).toFixed(3) + 's'; } }
    danger(threat(S));
    const left = Math.max(0, (G.ROUND || 150) - S.t); tc.classList.toggle('hgHot', left <= 10 && left > 0);
    if (left <= 10) { const b = tc.querySelector('b'); if (b) b.style.animationDelay = (-(1 - (left % 1))).toFixed(3) + 's'; }
    const cd = sk.classList.contains('cd'); if (hudPrev.cd && !cd) { sk.classList.remove('hgRdy'); void sk.offsetWidth; sk.classList.add('hgRdy'); setTimeout(() => sk.classList.remove('hgRdy'), 500); } hudPrev.cd = cd; });
  G.on('end', () => { G.$('hTC').classList.remove('hgHot'); fresh(); });

  G.gamefx = { CF, get parts() { return P.length; }, get flying() { return P.filter(q => q.k === 'f' || q.k === 'c').length; }, get bursts() { return B.length; }, get texts() { return PK ? 1 : 0; }, get pk() { return PK && { n: PK.n }; }, get danger() { return { on: DG.on, sides: DG.sides.slice(), who: DG.who }; }, follows: p => P.filter(q => q.k === 'f' && q.to === p).length, get moving() { return P.filter(q => q.k === 's' && (q.vx || q.vy)).length; }, drawn, get shake() { return { on: now < shake.until, amp: shake.amp, set: shake.set }; }, reduced, MAXP, MAXB, heatRgb };
})();
