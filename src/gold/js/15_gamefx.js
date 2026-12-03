/* 15_gamefx.js — FLEECE in-round light and motion (the owner, 2026-12-03: "polish every detail: lighting and animations ... in the
   game too"). Draw only: it never changes a rule, a number, a timer, gold (G.total() === S.minted) or G.step's determinism (no
   G.rnd(), only Math.random for looks; nothing written into game objects). Two layers through the core's hooks:
   - 'under' (after the ground and vaults, before coins and heroes): a warm light around you, vault light pools that breathe and flare
     on a bank, a rotating light ring when vaults are about to move (and the next spot fading in), soft shadows under heroes, a
     carried-gold glow under each hero that grows with carry and heats from gold to orange to white-gold as the greed multiplier rises,
     dash / haste speed streaks;
   - 'draw' (over everything the core draws): coin glints, pickup sparks and a "+N" pop, the bank burst (ring + flash + rising coins),
     the robbery (a red flash on the victim, coins flying to the thief, a tiny screen shake when it is you), each skill's light
     signature, embers on a hot carrier, chains / outlaw glows, a soft edge vignette and full-screen tints (red when robbed, gold
     when you bank, blue on your thunder).
   HUD: the ×N chip heats and pulses, carry / score bounce when they grow, the clock turns red and ticks in the last 10 s, the skill
   button breathes when ready (a pseudo-element: the button itself never moves).
   Cheap: every glow is a pre-rendered 64 px sprite; no shadowBlur, no filters; at most 240 particles and 48 bursts; nothing runs
   while the page is hidden or the round is over. prefers-reduced-motion: no shake, no flying / rising coins, no embers, no CSS pulses;
   the light stays. G.gamefx = { parts, bursts, drawn, shake, reduced, MAXP } for tests. */
(() => {
  const G = window.G; if (!G) return;
  const TAU = Math.PI * 2, MAXP = 240, MAXB = 48;
  const RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => !!(RM && RM.matches);
  const cv = G.$('c');
  const CF = { pools: 1, shadows: 1, heat: 1, streaks: 1, glints: 1, embers: 1 };   // switches (tests, profiling)

  /* ---------- sprites, rendered once ---------- */
  const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
  const glows = {};
  const glow = rgb => glows[rgb] || (glows[rgb] = mk(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(' + rgb + ',1)'); g.addColorStop(0.22, 'rgba(' + rgb + ',.6)'); g.addColorStop(0.55, 'rgba(' + rgb + ',.18)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }));
  const SHADOW = mk(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(0.5, 'rgba(0,0,0,.32)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const SPARK = mk(48, 48, c => { const g = c.createRadialGradient(24, 24, 0, 24, 24, 12); g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(1, 'rgba(255,214,110,0)'); c.fillStyle = g; c.fillRect(0, 0, 48, 48);
    c.fillStyle = 'rgba(255,248,220,.95)'; for (const [w, h] of [[24, 2.2], [2.2, 24]]) { c.beginPath(); c.moveTo(24 - w, 24); c.quadraticCurveTo(24, 24, 24, 24 - h); c.quadraticCurveTo(24, 24, 24 + w, 24); c.quadraticCurveTo(24, 24, 24, 24 + h); c.quadraticCurveTo(24, 24, 24 - w, 24); c.fill(); } });
  const COIN = mk(24, 24, c => { const g = c.createRadialGradient(9, 8, 1, 12, 12, 11); g.addColorStop(0, '#fff3c4'); g.addColorStop(0.45, '#f5c451'); g.addColorStop(1, '#b07a16'); c.fillStyle = g; c.beginPath(); c.arc(12, 12, 10.5, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(90,60,10,.8)'; c.lineWidth = 1.2; c.stroke(); c.strokeStyle = 'rgba(255,245,210,.7)'; c.beginPath(); c.arc(12, 12, 7, -2.6, -1.2); c.stroke(); });
  /* the vignette (a warm centre where you stand, darker edges) and the full-screen tints are DOM layers at the bottom of #hud:
     the compositor blends them, the canvas pays nothing; pointer-events none; they exist only while the HUD shows (a round) */
  const hud = G.$('hud'), vigEl = document.createElement('div'), tintEl = document.createElement('div');
  vigEl.id = 'hgVig'; tintEl.id = 'hgTint'; vigEl.setAttribute('aria-hidden', 'true'); tintEl.setAttribute('aria-hidden', 'true');
  if (hud) { hud.insertBefore(tintEl, hud.firstChild); hud.insertBefore(vigEl, hud.firstChild); }

  /* ---------- colours ---------- */
  const rgbOf = {}; const hexRgb = h => rgbOf[h] || (rgbOf[h] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(','));
  const godRgb = g => hexRgb((G.GODS[g] && G.GODS[g].c) || '#f5c451');
  const lerp = (a, b, u) => a + (b - a) * u;
  /* greed heat: x1 gold, about x2 orange, x3 white-gold; quantised to 12 steps so the sprite cache stays small */
  const heatRgb = mult => { const u = Math.round(Math.max(0, Math.min(1, ((mult || 1) - 1) / 2)) * 11) / 11; const A = [245, 196, 81], B = [255, 128, 36], C = [255, 238, 196];
    const q = u < 0.55 ? A.map((x, i) => lerp(x, B[i], u / 0.55)) : B.map((x, i) => lerp(x, C[i], (u - 0.55) / 0.45)); return q.map(Math.round).join(','); };
  const heatU = mult => Math.max(0, Math.min(1, ((mult || 1) - 1) / 2));

  /* ---------- state: particles P, bursts B, texts T ---------- */
  let P = [], B = [], T = [], roundS = null, now = performance.now() / 1000, lastNow = now, K = 1, shake = { until: 0, amp: 0, set: false };
  const drawn = { under: 0, top: 0, bursts: 0, parts: 0, glows: 0, shadows: 0, glints: 0, tints: 0, tint: '' };
  const fresh = () => { P = []; B = []; T = []; tintEl.className = ''; shake.until = 0; if (shake.set) { cv.style.transform = ''; shake.set = false; } };
  G.on('start', S => { roundS = S; fresh(); hudPrev.c = 0; hudPrev.s = 0; });
  const live = () => { const S = G.S; return S && S === roundS && !S.over && !document.hidden; };
  /* only what the camera can see takes a slot (a robbery across the map costs nothing) */
  const near = (x, y) => { const S = G.S; if (!S) return false; const k = K || 1; return Math.abs(x - S.camX) < G.W / 2 / k + 160 && Math.abs(y - S.camY) < G.H / 2 / k + 160; };
  const part = o => { if (P.length >= MAXP) P.shift(); P.push(o); drawn.parts++; };
  const burst = o => { if (B.length >= MAXB) B.shift(); o.t0 = now; B.push(o); drawn.bursts++; };
  const hidden = p => { const S = G.S; return p !== S.me && p.inv > S.t; };   // a vanished rival shows nothing (no glow gives him away)

  const sparks = (x, y, n, rgb, sp, life) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = sp * (0.4 + Math.random() * 0.8); part({ k: 's', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: life * (0.7 + Math.random() * 0.5), age: 0, sz: 2 + Math.random() * 2.5, rgb }); } };

  /* ---------- events ---------- */
  G.on('pickup', (p, c) => { if (!live() || !near(c.x, c.y) || hidden(p)) return; const S = G.S;
    sparks(c.x, c.y, p === S.me ? 7 : 4, '255,214,110', 90, 0.42); burst({ k: 'flash', x: c.x, y: c.y, r: 26, rgb: '255,214,110', dur: 0.25, a: 0.7 });
    if (p === S.me) T.push({ x: c.x, y: c.y - 14, s: '+' + c.v, col: '#ffd36a', t0: now, dur: 0.8, sz: 14 }); });
  G.on('bank', (p, amt, gain) => { if (!live()) return; const S = G.S; const v = G.nearestVault(p); if (v) vflare.set(v, now);
    if (!near(p.x, p.y)) return;
    burst({ k: 'ring', x: p.x, y: p.y, r: (v ? v.r : 90) * 1.25, rgb: '255,214,110', dur: 0.55, w: 5 });
    burst({ k: 'flash', x: p.x, y: p.y, r: 150, rgb: '255,220,140', dur: 0.4, a: 0.9 });
    if (!reduced()) { const n = Math.min(14, 4 + Math.round(amt / 6)); for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6, sp = 120 + Math.random() * 140; part({ k: 'c', x: p.x + (Math.random() - 0.5) * 30, y: p.y, vx: Math.cos(a) * sp * 0.6, vy: Math.sin(a) * sp, g: 260, life: 0.8 + Math.random() * 0.3, age: 0, sz: 9 + Math.random() * 4 }); } }
    sparks(p.x, p.y, 10, '255,232,170', 160, 0.5);
    if (p === S.me) flash('gold'); });
  G.on('rob', (L, H, take, loss) => { if (!live()) return; const S = G.S, mine = L === S.me || H === S.me; if (!mine && !near(H.x, H.y)) return;
    burst({ k: 'flash', x: H.x, y: H.y, r: G.radius(H) * 2.6 + 30, rgb: '255,70,58', dur: 0.4, a: 0.95 });
    burst({ k: 'ring', x: H.x, y: H.y, r: G.radius(H) + 40, rgb: '255,90,80', dur: 0.35, w: 4 });
    if (!reduced()) { const n = Math.min(10, 2 + Math.round(take / 4)); for (let i = 0; i < n; i++) part({ k: 'f', x: H.x, y: H.y, to: L, life: 0.38 + i * 0.035, age: 0, ox: (Math.random() - 0.5) * 24, oy: (Math.random() - 0.5) * 24, arc: 50 + Math.random() * 50, sz: 10 }); }
    else burst({ k: 'flash', x: L.x, y: L.y, r: 60, rgb: '255,214,110', dur: 0.35, a: 0.7 });
    if (H === S.me) { flash('red'); kick(4); }
    else if (L === S.me) kick(2); });
  G.on('thunder', (p, q) => { if (!live() || (!near(p.x, p.y) && !near(q.x, q.y))) return; bolt(p, q, '200,215,255'); burst({ k: 'flash', x: q.x, y: q.y, r: 90, rgb: '170,190,255', dur: 0.35, a: 0.9 }); });
  const vflare = new WeakMap();
  const lastPos = new WeakMap();   // the hero's spot one step ago (Sun Wukong's leap leaves a trail from there)
  G.on('step', () => { const S = G.S; if (!S) return; for (const p of S.ps) { let q = lastPos.get(p); if (!q) lastPos.set(p, q = { x: p.x, y: p.y }); q.x = p.x; q.y = p.y; } });
  function bolt(a, b, rgb) { const pts = []; const n = 7, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
    for (let i = 0; i <= n; i++) { const u = i / n, j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * Math.min(60, d * 0.22); pts.push([a.x + dx * u + nx * j, a.y + dy * u + ny * j]); }
    burst({ k: 'bolt', pts, rgb, dur: 0.32 }); }
  G.on('skill', p => { if (!live() || !near(p.x, p.y) || hidden(p) && p.god !== 'loki') return; const S = G.S, rgb = godRgb(p.god), g = p.god, me = p === S.me;
    burst({ k: 'flash', x: p.x, y: p.y, r: 110, rgb, dur: 0.3, a: 0.8 });
    if (g === 'thor') { const R = G.mod('thorR', p, 170); burst({ k: 'ring', x: p.x, y: p.y, r: R, rgb: '200,215,255', dur: 0.5, w: 6 }); burst({ k: 'flash', x: p.x, y: p.y, r: R * 0.8, rgb: '160,185,255', dur: 0.35, a: 0.7 });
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
    else if (g === 'perun') { const f = S.fx.find(f => f.kind === 'text' && f.t === S.t && f.s[0] === '-'); if (f) { const tq = { x: f.x, y: f.y + 30 }; bolt(p, tq, '225,232,240'); burst({ k: 'flash', x: tq.x, y: tq.y, r: 80, rgb: '220,228,240', dur: 0.35, a: 0.9 }); } } });

  const flash = v => { tintEl.className = ''; void tintEl.offsetWidth; tintEl.className = 'on ' + v; drawn.tints++; drawn.tint = v; };   // restart the fade
  const kick = amp => { if (reduced()) return; shake.amp = now < shake.until ? Math.max(amp, shake.amp) : amp; shake.until = now + 0.15; };

  /* ---------- the 'under' layer ---------- */
  G.on('under', (ctx, k, ox, oy) => { const S = G.S; if (!S || S.over) return; K = k; drawn.under++;
    const t = performance.now() / 1000, me = S.me, X = x => x * k + ox, Y = y => y * k + oy;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // vault light pools: they breathe, flare on a bank, brighten while you bank
    if (CF.pools) for (const v of S.vaults) { const sx = X(v.x), sy = Y(v.y); if (sx < -v.r * 3 * k || sx > G.W + v.r * 3 * k || sy < -v.r * 3 * k || sy > G.H + v.r * 3 * k) continue;
      const fl = vflare.get(v), fa = fl ? Math.max(0, 1 - (t - fl) / 0.8) : 0, mine = me.bankT > 0 && G.dist(me, v) < v.r ? Math.min(1, me.bankT / 1.5) : 0;
      const R = v.r * k * (1.3 + 0.25 * fa), a = 0.22 + 0.06 * Math.sin(t * 2.2 + v.x * 0.01) + 0.35 * fa + 0.15 * mine;
      ctx.globalAlpha = a; ctx.drawImage(glow('245,196,81'), sx - R, sy - R, R * 2, R * 2);
      if (v.nx != null) {   // about to move: a light ring turns around the old spot, the next spot fades in
        const left = Math.max(0, (S.vNext || 0) - S.t), u = Math.max(0, Math.min(1, 1 - left / 3)), r = v.r * k, sp = 1.6 + 4 * u;
        ctx.lineWidth = 3 + 2 * u; ctx.strokeStyle = 'rgba(255,214,120,' + (0.35 + 0.4 * u) + ')'; ctx.globalAlpha = 1;
        for (let i = 0; i < 3; i++) { const a0 = t * sp + i * TAU / 3; ctx.beginPath(); ctx.arc(sx, sy, r + 6, a0, a0 + 0.9); ctx.stroke(); }
        const nx = X(v.nx), ny = Y(v.ny); ctx.globalAlpha = 0.08 + 0.22 * u; ctx.drawImage(glow('245,196,81'), nx - r * 1.4, ny - r * 1.4, r * 2.8, r * 2.8);
        ctx.globalAlpha = 1; for (let i = 0; i < 3; i++) { const a0 = -t * sp + i * TAU / 3; ctx.beginPath(); ctx.arc(nx, ny, r + 6, a0, a0 + 0.7); ctx.stroke(); } } }
    ctx.restore();
    // soft shadows, then the carried-gold heat glow, then speed streaks
    const bodies = S.ps.filter(p => !hidden(p)).map(p => ({ p, x: p.x, y: p.y, carry: p.carry, mult: p.mult, a: p.inv > S.t ? 0.35 : 1 }))
      .concat(S.decoys.map(d => ({ p: d.owner, x: d.x, y: d.y, carry: d.carry, mult: d.owner.mult, a: 0.9, decoy: 1 })));
    ctx.save();
    if (CF.shadows) for (const b of bodies) { const r = G.radius({ carry: b.carry }) * k, sx = X(b.x), sy = Y(b.y); if (sx < -r * 3 || sx > G.W + r * 3 || sy < -r * 3 || sy > G.H + r * 3) continue;
      ctx.globalAlpha = 0.75 * b.a; ctx.drawImage(SHADOW, sx - r * 1.25, sy - r * 0.95 + r * 0.32, r * 2.5, r * 1.9); drawn.shadows++; }
    ctx.globalCompositeOperation = 'lighter';
    if (CF.heat) for (const b of bodies) { if (b.carry <= 0 || (b.p !== me || b.decoy) && heatU(b.mult) < 0.3) continue; const r = G.radius({ carry: b.carry }) * k, sx = X(b.x), sy = Y(b.y); if (sx < -r * 4 || sx > G.W + r * 4 || sy < -r * 4 || sy > G.H + r * 4) continue;
      const u = heatU(b.mult), R = r + (10 + Math.sqrt(b.carry) * 1.4 + 16 * u) * k * (1 + 0.06 * Math.sin(t * (3 + 5 * u) + b.x)), self = b.p === me && !b.decoy;
      ctx.globalAlpha = b.a * (self ? 0.5 + 0.35 * u : 0.32 + 0.3 * u); ctx.drawImage(glow(heatRgb(b.mult)), sx - R, sy - R, R * 2, R * 2); drawn.glows++; }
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
    K = k; drawn.top++; const me = S.me, X = x => x * k + ox, Y = y => y * k + oy, RD = reduced();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // coin glints: each coin catches the light now and then (its own phase from its spot)
    if (CF.glints) for (const c of S.coins) { const sx = X(c.x), sy = Y(c.y); if (sx < -20 || sx > G.W + 20 || sy < -20 || sy > G.H + 20) continue;
      const ph = Math.abs(Math.sin(c.x * 12.9898 + c.y * 78.233) * 43758.5453) % 1, g = (now / 2.4 + ph) % 1; if (g > 0.14) continue;
      const s = Math.sin(g / 0.14 * Math.PI), r = (c.v >= 8 ? 8 : c.v >= 4 ? 6.5 : 5) * k + 1, z = (10 + 12 * s) * Math.max(0.8, k);
      ctx.globalAlpha = s; ctx.drawImage(SPARK, sx + r * 0.35 - z / 2, sy - r * 0.45 - z / 2, z, z); drawn.glints++; }
    // embers off a hot carrier (the greed multiplier past about x1.9)
    if (!RD && CF.embers) for (const p of S.ps) { if (hidden(p) || p.carry <= 0) continue; const u = heatU(p.mult); if (u < 0.45 || !near(p.x, p.y)) continue;
      const rate = (u - 0.45) * (p === me ? 46 : 26) * dt; let n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
      const r = G.radius(p); while (n-- > 0) { const a = Math.random() * TAU; part({ k: 's', x: p.x + Math.cos(a) * r * 0.9, y: p.y + Math.sin(a) * r * 0.9, vx: Math.cos(a) * 20, vy: -50 - Math.random() * 60, g: -30, life: 0.5 + Math.random() * 0.4, age: 0, sz: 1.8 + Math.random() * 2, rgb: u > 0.85 ? '255,240,200' : '255,150,60', tw: 1 }); } }
    // Amirani's chains (no robbery while they hold) and Robin's outlaw mark
    for (const p of S.ps) { if (hidden(p)) continue; const sx = X(p.x), sy = Y(p.y), r = G.radius(p) * k; if (sx < -r * 3 || sx > G.W + r * 3 || sy < -r * 3 || sy > G.H + r * 3) continue;
      if (p.imm > S.t) { const R = r + 22 * k; ctx.globalAlpha = 0.28 + 0.12 * Math.sin(now * 6); ctx.drawImage(glow('255,150,90'), sx - R, sy - R, R * 2, R * 2);
        ctx.globalAlpha = 0.9; ctx.strokeStyle = 'rgba(255,200,150,.9)'; ctx.lineWidth = Math.max(1.5, 2 * k); const rr = r + 7, n = 12, rot = RD ? 0 : now * 1.4;
        for (let i = 0; i < n; i++) { const a = rot + i / n * TAU; ctx.beginPath(); ctx.ellipse(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr, 4 * Math.max(0.8, k), 2.2 * Math.max(0.8, k), a + Math.PI / 2, 0, TAU); ctx.stroke(); } }
      if (p.outlaw > S.t) { const R = r + 18 * k; ctx.globalAlpha = 0.25 + 0.15 * Math.sin(now * 5); ctx.drawImage(glow(godRgb(p.god)), sx - R, sy - R, R * 2, R * 2); } }
    // particles
    for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; q.age += dt; if (q.age >= q.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
      const u = q.age / q.life;
      if (q.k === 'f') {   // a coin flying from the victim to the thief (it follows him)
        const to = q.to, e = 1 - (1 - u) * (1 - u), x = lerp(q.x + q.ox, to.x, e), y = lerp(q.y + q.oy, to.y, e) - Math.sin(u * Math.PI) * q.arc, z = q.sz * Math.max(0.8, k);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = u > 0.85 ? (1 - u) / 0.15 : 1; ctx.drawImage(COIN, X(x) - z / 2, Y(y) - z / 2, z, z);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= 0.5; ctx.drawImage(glow('255,214,110'), X(x) - z, Y(y) - z, z * 2, z * 2); continue; }
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.k === 's') { q.vx *= 0.96; q.vy *= q.g ? 1 : 0.96; }
      const sx = X(q.x), sy = Y(q.y);
      if (q.k === 'c') { const z = q.sz * Math.max(0.8, k); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = u > 0.6 ? (1 - u) / 0.4 : 1; ctx.drawImage(COIN, sx - z / 2, sy - z / 2, z, z); ctx.globalCompositeOperation = 'lighter'; continue; }
      const z = q.sz * 3 * Math.max(0.8, k) * (1 - u * 0.5); ctx.globalAlpha = (1 - u) * (q.tw ? 0.6 + 0.4 * Math.sin(now * 30 + i) : 1); ctx.drawImage(glow(q.rgb), sx - z, sy - z, z * 2, z * 2); }
    // bursts
    for (let i = B.length - 1; i >= 0; i--) { const b = B[i], u = (now - b.t0) / b.dur; if (u >= 1) { B.splice(i, 1); continue; } const sx = X(b.x || 0), sy = Y(b.y || 0);
      if (b.k === 'flash') { const R = b.r * k * (0.7 + 0.5 * u); ctx.globalAlpha = b.a * (1 - u) * (1 - u); ctx.drawImage(glow(b.rgb), sx - R, sy - R, R * 2, R * 2); }
      else if (b.k === 'ring') { const e = 1 - (1 - u) * (1 - u), R = b.r * k * (b.inward ? 1.4 - 0.6 * e : 0.35 + 0.65 * e); ctx.globalAlpha = 1 - u;
        ctx.strokeStyle = 'rgba(' + b.rgb + ',.35)'; ctx.lineWidth = b.w * 3 * Math.max(0.7, k); ctx.beginPath(); ctx.arc(sx, sy, R, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(' + b.rgb + ',1)'; ctx.lineWidth = b.w * Math.max(0.7, k) * (1 - u * 0.6); ctx.stroke(); }
      else if (b.k === 'bolt') { ctx.globalAlpha = u < 0.15 ? 1 : (1 - u) / 0.85; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        for (const [w, a] of [[8, 0.25], [2.5, 1]]) { ctx.strokeStyle = 'rgba(' + b.rgb + ',' + a + ')'; ctx.lineWidth = w * Math.max(0.7, k); ctx.beginPath(); b.pts.forEach(([x, y], j) => j ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))); ctx.stroke(); } }
      else if (b.k === 'web') { const R = b.r * k * (0.6 + 0.4 * Math.min(1, u * 3)); ctx.globalAlpha = (1 - u) * 0.9; ctx.strokeStyle = 'rgba(' + b.rgb + ',.9)'; ctx.lineWidth = Math.max(1, 1.6 * k); ctx.beginPath();
        for (let j = 0; j < 8; j++) { const a = j / 8 * TAU; ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * R, sy + Math.sin(a) * R); }
        for (const f of [0.4, 0.7, 1]) for (let j = 0; j <= 8; j++) { const a = j / 8 * TAU, x = sx + Math.cos(a) * R * f, y = sy + Math.sin(a) * R * f; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke(); }
      else if (b.k === 'col') { const w = b.r * k, h = w * 4; ctx.globalAlpha = (u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8) * 0.85; ctx.drawImage(glow(b.rgb), sx - w / 2, sy - h + w * 0.4, w, h); ctx.drawImage(glow('255,255,255'), sx - w / 4, sy - h * 0.8, w / 2, h * 0.8); } }
    ctx.restore();
    // "+N" pops: a quick scale-pop, then a fade up
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; const D = cv.width / (G.W || 1);
    for (let i = T.length - 1; i >= 0; i--) { const q = T[i], u = (now - q.t0) / q.dur; if (u >= 1) { T.splice(i, 1); continue; }
      const sc = RD ? 1 : u < 0.15 ? 0.5 + u / 0.15 * 0.75 : u < 0.3 ? 1.25 - (u - 0.15) / 0.15 * 0.25 : 1, e = 1 - (1 - u) * (1 - u);
      ctx.globalAlpha = u < 0.6 ? 1 : (1 - u) / 0.4; ctx.setTransform(D * sc, 0, 0, D * sc, X(q.x) * D, (Y(q.y) - e * 26) * D);
      ctx.font = '800 ' + q.sz + 'px -apple-system, system-ui, sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(q.s, 0, 0); ctx.fillStyle = q.col; ctx.fillText(q.s, 0, 0); }
    ctx.restore();
    // the tiny screen shake (≤ 4 px, 150 ms): the canvas moves, never the HUD
    if (now < shake.until && !RD) { const a = shake.amp * (shake.until - now) / 0.15; cv.style.transform = 'translate(' + ((Math.random() * 2 - 1) * a).toFixed(1) + 'px,' + ((Math.random() * 2 - 1) * a).toFixed(1) + 'px)'; shake.set = true; }
    else if (shake.set) { cv.style.transform = ''; shake.set = false; }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && shake.set) { cv.style.transform = ''; shake.set = false; } });

  /* ---------- HUD: the ×N chip heats, numbers bounce, the clock ticks red in the last 10 s, the skill button breathes ---------- */
  const css = document.createElement('style');
  css.textContent = '#hgVig,#hgTint{position:absolute;inset:0;pointer-events:none}'
    + '#hgVig{background:radial-gradient(ellipse 75% 60% at 50% 50%,rgba(255,196,120,.07) 0,rgba(255,196,120,0) 38%,rgba(0,0,0,0) 55%,rgba(0,0,0,.22) 78%,rgba(0,0,0,.5) 100%)}'
    + '#hgTint{opacity:0}#hgTint.on{animation:hgTint .45s ease-out both}'
    + '#hgTint.red{background:radial-gradient(ellipse 80% 70% at 50% 50%,rgba(255,52,40,0) 40%,rgba(255,52,40,.32) 78%,rgba(255,52,40,.62) 100%)}'
    + '#hgTint.gold{background:radial-gradient(ellipse 80% 70% at 50% 50%,rgba(255,200,90,.10) 0,rgba(255,200,90,0) 45%,rgba(255,200,90,.28) 100%)}'
    + '#hgTint.blue{background:radial-gradient(ellipse 80% 70% at 50% 50%,rgba(170,190,255,.12) 0,rgba(170,190,255,0) 45%,rgba(150,175,255,.32) 100%)}'
    + '@keyframes hgTint{0%{opacity:0}12%{opacity:1}100%{opacity:0}}'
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
    + '@media (prefers-reduced-motion:reduce){#hTL .mx.hgHeat,#hTL .hgBump,#hTC.hgHot b,#sk.hgRdy::before{animation:none!important}#sk.on:not(.cd)::after{animation:none;opacity:.55}}';
  document.head.appendChild(css);
  const hudPrev = { c: 0, s: 0, cBump: -9, sBump: -9, cd: false };
  const sync = (el, cls, t0, dur) => { if (!el) return; const a = now - t0; if (a < dur) { el.classList.add(cls); el.style.animationDelay = (-a).toFixed(3) + 's'; } };
  G.on('hud', S => { if (!S || S !== roundS) return; now = performance.now() / 1000; const me = S.me, tl = G.$('hTL'), tc = G.$('hTC'), sk = G.$('sk');
    // the score text node "🏦 N" gets a span (the text stays the same)
    const last = tl.lastChild; let sb = null; if (last && last.nodeType === 3) { sb = document.createElement('span'); sb.className = 'hgB'; sb.textContent = last.textContent; tl.replaceChild(sb, last); }
    const c = tl.querySelector('.c'), mx = tl.querySelector('.mx');
    if (me.carry > hudPrev.c) hudPrev.cBump = now; if ((me.score || 0) > hudPrev.s) hudPrev.sBump = now; hudPrev.c = me.carry; hudPrev.s = me.score || 0;
    sync(c, 'hgBump', hudPrev.cBump, 0.34); sync(sb, 'hgBump', hudPrev.sBump, 0.34);
    if (mx) { const u = heatU(me.mult), rgb = heatRgb(me.mult); const ch = (u < 0.5 ? [lerp(245, 255, u * 2), lerp(196, 128, u * 2), lerp(81, 36, u * 2)] : [255, lerp(128, 72, (u - 0.5) * 2), lerp(36, 30, (u - 0.5) * 2)]).map(Math.round).join(',');   // the chip itself: gold → orange → ember red (white text stays readable)
      mx.style.background = 'rgba(' + ch + ',' + (0.22 + 0.5 * u).toFixed(2) + ')'; mx.style.color = u > 0.5 ? '#fff' : '#ffe08a';
      mx.style.boxShadow = '0 0 ' + Math.round(2 + 12 * u) + 'px rgba(' + rgb + ',' + (0.2 + 0.6 * u).toFixed(2) + ')';
      if (u > 0.25) { const per = 1.3 - 0.75 * u; mx.style.setProperty('--hgP', per.toFixed(2) + 's'); mx.classList.add('hgHeat'); mx.style.animationDelay = (-(now % per)).toFixed(3) + 's'; } }
    const left = Math.max(0, (G.ROUND || 150) - S.t); tc.classList.toggle('hgHot', left <= 10 && left > 0);
    if (left <= 10) { const b = tc.querySelector('b'); if (b) b.style.animationDelay = (-(1 - (left % 1))).toFixed(3) + 's'; }
    const cd = sk.classList.contains('cd'); if (hudPrev.cd && !cd) { sk.classList.remove('hgRdy'); void sk.offsetWidth; sk.classList.add('hgRdy'); setTimeout(() => sk.classList.remove('hgRdy'), 500); } hudPrev.cd = cd; });
  G.on('end', () => { G.$('hTC').classList.remove('hgHot'); fresh(); });

  G.gamefx = { CF, get parts() { return P.length; }, get flying() { return P.filter(q => q.k === 'f' || q.k === 'c').length; }, get bursts() { return B.length; }, get texts() { return T.length; }, drawn, get shake() { return { on: now < shake.until, amp: shake.amp, set: shake.set }; }, reduced, MAXP, MAXB, heatRgb };
})();
