/* FLEECE — the Stars shop (95_shop.js; backend/holdor_g4.sql, backend/edge/stars/handler.js op 'hg_invoice').
   Cosmetics only, paid with Telegram Stars: a look never changes a number of the game (no G.addMod, no G.rnd, no write to G.S).
   - The way in: a 🛍 "Shop" .ib appended to #titleLinks; the core moves it into the Me page list (#meList).
   - The sheet #hgShop (.scr + .sheetH "Shop" + ✕): a grid of item cards, each with an animated preview of the look drawn on a canvas
     (the player's own hero, his god's colour and sign), the server's title, and one button: "⭐ 50" (buy), "Equip" (owned) or
     "Equipped" (worn; a tap takes it off). One short hint line. No .pri: the cards' buttons are the actions.
   - Prices and titles are the server's only (hg_shop); with no server answer yet the cards show no price ("Open in Telegram" when
     outside Telegram, "Offline" inside it with no connection: a tap tries again). A withdrawn look the player owns comes with
     sold:false: shown with Equip / Equipped and no price. The last answer is kept in localStorage ('hg_shop': items, owned,
     equipped, a pending-equip flag, and u = a hash of the Telegram user id: another account's entry is ignored) for offline drawing.
     The local copy is only drawn on this player's own screen (nothing is broadcast), so editing it changes nothing anyone else sees
     and no number of the game; the server's answer replaces it at the first load.
   - Buying: only inside Telegram (G.TG.openInvoice and a session): POST {op:'hg_invoice', token, sku} to the Edge Function `stars`
     ({G.net.url}/functions/v1/stars) → {link}; Telegram.WebApp.openInvoice(link, status). 'paid' (or 'pending') → hg_shop is asked
     again until the item shows as owned (Telegram tells the server a moment later), then it is worn. Outside Telegram a price tap
     says "Open in Telegram"; inside Telegram with no connection, "No connection · try again" (and the login is tried again).
     The invoice callback is raced with a 5 min timeout and with the app coming back to the foreground (some clients never call
     back): then the shop just asks the server again.
   - Equip: one look per kind (aura, trail, frame, medal); saved at once in localStorage and sent to the server (hg_shop_equip). Each
     request carries a sequence number and only the latest answer is adopted; an equip made offline (or whose call failed) is kept
     as pending and replayed when the net comes back, and a load() does not overwrite it.
   - Drawing: in a round, G.on('draw') draws the worn looks on the player's own hero only (aura glow, its arcs at r + 10 outside the
     bank ring (r + 5) and dimmed while banking; trail particles faint (alpha <= 0.5) and never within another hero's disc + 6; a gold
     frame round "You"; enamel jewels outside the bank ring, never over it); on the home screen an overlay canvas #hgShopFx under the
     ‹ › buttons and the name, clipped to a circle of 1.35 x the medallion (the aura, the medal rim, the trail as orbiting particles;
     the frame as a gold capsule round #stName), drawn only while the bare home screen shows. Previews are drawn at the card's
     CSS size x DPR (at least 2). Particles use Math.random, never G.rnd, so a round's numbers are the same with or without a look.
   - Gift looks (v9, backend/holdor_g5.sql), never sold: 'trail_laurel' (the 7-day streak gift, 66_golden.js) shows, once owned, as a
     card with a "Gift" tag instead of a price and Equip / Equipped like any look; before that, while the server's streak is known,
     its card says "🔥 N/7" (disabled) or "🎁 Claim" (G.golden.claim()). The Golden Hero's 'crown_golden' is drawn by 66_golden.js,
     not here (not in LOOKS, so the shop neither lists nor toggles it).
   - G.shop = { open, close, load, buy, equip, state, looks(), owned(), LOOKS, drawn: {round, home, preview}, canPay(), render }. */
(function () {
  const G = window.G; if (!G || !G.on) return;
  const $ = id => document.getElementById(id);
  const TAU = Math.PI * 2, FONT = '-apple-system, system-ui, sans-serif', KEY = 'hg_shop';
  const RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const still = () => !!RM.matches;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /* the looks this client can draw, by sku (the server's catalogue names which are sold and at what price) */
  const LOOKS = {
    aura_ember:   { kind: 'aura',  c: '#ff7a3d', c2: '#ff9a5a' },   // c2 never the bank ring's gold (#ffd36a)
    aura_frost:   { kind: 'aura',  c: '#7fd8ff', c2: '#e6f7ff' },
    aura_jade:    { kind: 'aura',  c: '#3fd69a', c2: '#c9ffe6' },
    trail_sparks: { kind: 'trail', p: 'spark', c: '#ffb347' },
    trail_stars:  { kind: 'trail', p: 'star',  c: '#fff2b8' },
    trail_petals: { kind: 'trail', p: 'petal', c: '#ff9ec7' },
    frame_gold:   { kind: 'frame', c: '#f5c451' },
    medal_enamel: { kind: 'medal', jewels: ['#1f6fd1', '#d12f4a', '#1fa37a', '#f5c451'] },
    trail_laurel: { kind: 'trail', p: 'laurel', c: '#ffd45e', c2: '#ffeaa0' } };   // bright gold leaves, a light rim (no olive: it read as brown on the dark)
  const GIFT = { trail_laurel: true };   // never sold: earned (a "Gift" tag instead of a price)
  const KINDS = ['aura', 'trail', 'frame', 'medal'];
  const kindOf = sku => (LOOKS[sku] && LOOKS[sku].kind) || null;

  /* ---------- state: the server's answer, kept locally ---------- */
  const st = { items: [], owned: [], equipped: [], fresh: false, busy: null, err: null, pendingEq: false };
  const uid = (() => { try { const u = G.TG && G.TG.initDataUnsafe && G.TG.initDataUnsafe.user; if (!u || u.id == null) return ''; let h = 5381; for (const ch of 'hg' + u.id) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; return h.toString(36); } catch (e) { return ''; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ u: uid, items: st.items, owned: st.owned, equipped: st.equipped, pe: st.pendingEq })); } catch (e) {} };
  const clean = a => (Array.isArray(a) ? a : []).map(String).filter(s => /^[a-z][a-z0-9_]{1,31}$/.test(s));
  const cleanItems = a => (Array.isArray(a) ? a : []).filter(i => i && typeof i === 'object' && /^[a-z][a-z0-9_]{1,31}$/.test(String(i.sku)))
    .map(i => ({ sku: String(i.sku), kind: String(i.kind || kindOf(i.sku) || ''), title: String(i.title || '').slice(0, 32), stars: Math.max(0, Math.round(Number(i.stars) || 0)), sold: i.sold !== false }));
  const oneEach = eq => { const by = {}; for (const s of eq) { const k = kindOf(s); if (k) by[k] = s; } return Object.values(by); };   // one per kind (the last wins)
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && (o.u || '') === uid) { st.pendingEq = !!o.pe; st.items = cleanItems(o.items); st.owned = clean(o.owned); st.equipped = oneEach(clean(o.equipped).filter(s => st.owned.includes(s))); } } catch (e) {}
  const worn = () => st.equipped.filter(s => st.owned.includes(s) && LOOKS[s]);
  const wornKind = k => worn().find(s => kindOf(s) === k) || null;

  const online = () => !!(G.net && G.net.on);
  const inTG = () => { try { return !!(G.TG && typeof G.TG.openInvoice === 'function' && typeof G.TG.initData === 'string' && G.TG.initData.length); } catch (e) { return false; } };
  const canPay = () => inTG() && online() && !!G.net.token;
  function retryNet() {   // inside Telegram with no connection: a tap tries the login again (G.on('net') then loads)
    render(); try { if (G.net && G.net.login) Promise.resolve(G.net.login(true)).then(on => { if (on) load(); else render(); }, () => render()); } catch (e) {}
  }

  function adopt(r) {   // a hg_shop / hg_shop_equip answer
    if (!r || typeof r !== 'object' || r.error) return false;
    if (Array.isArray(r.items)) { st.items = cleanItems(r.items); st.fresh = true; }
    if (Array.isArray(r.owned)) st.owned = clean(r.owned);
    if (st.pendingEq) st.equipped = st.equipped.filter(s => st.owned.includes(s));   // a local equip not sent yet wins over the server's
    else if (Array.isArray(r.equipped)) st.equipped = oneEach(clean(r.equipped));
    save(); render(); paintName();
    if (st.pendingEq) replay();
    return true;
  }
  let loadP = null;
  function load() {
    if (!online()) { render(); return Promise.resolve(false); }
    if (loadP) return loadP;
    const q = eqSeq;
    loadP = G.net.rpc('hg_shop', { token: null }).then(r => { if (q !== eqSeq && r && Array.isArray(r.equipped)) r = Object.assign({}, r, { equipped: st.equipped }); const ok = adopt(r); if (!ok) st.err = 'busy'; return ok; }).catch(() => false).then(v => { loadP = null; render(); return v; });
    return loadP;
  }

  /* ---------- equip ---------- */
  let eqSeq = 0, eqChain = Promise.resolve(), replaying = null;
  function sendEq(sku, on, q) {   // one call at a time (eqChain), so the server sees the taps in order; only the latest answer is adopted
    const run = () => Promise.resolve(G.net.rpc('hg_shop_equip', { token: null, sku, wear: !!on })).then(r => {
      if (!r || !Array.isArray(r.equipped)) return false;
      if (q === eqSeq && !replaying) { st.pendingEq = false; st.equipped = oneEach(clean(r.equipped)); save(); render(); paintName(); }
      return true;
    }, () => false);
    const p = eqChain.then(run); eqChain = p.then(() => {}, () => {}); return p;
  }
  function replay() {   // the local looks as the whole truth: all off, then each worn one on
    if (replaying) return replaying;
    if (!online()) return Promise.resolve(false);
    const want = worn(), q = ++eqSeq;
    replaying = (async () => {
      let ok = await sendEq(null, false, q);
      for (const s of want) ok = (await sendEq(s, true, q)) && ok;
      return ok;
    })().then(ok => {
      replaying = null;
      if (ok && q === eqSeq) { st.pendingEq = false; save(); } else if (ok && st.pendingEq) replay();   // tapped again meanwhile: send the newer set
      return ok;
    });
    return replaying;
  }
  function equip(sku, on) {
    const k = kindOf(sku); if (!k || !st.owned.includes(sku)) return false;
    st.equipped = st.equipped.filter(s => kindOf(s) !== k); if (on) st.equipped.push(sku);
    st.pendingEq = true; save(); render(); paintName(); try { G.haptic && G.haptic('light'); } catch (e) {}
    if (online()) { if (replaying) { ++eqSeq; replaying.then(() => { if (st.pendingEq) replay(); }); } else { const q = ++eqSeq; sendEq(sku, on, q); } }
    return true;
  }

  /* ---------- buy (inside Telegram only) ---------- */
  async function invoice(sku) {
    const N = G.net, ctl = typeof AbortController === 'function' ? new AbortController() : null, to = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} }, 15000);
    try {
      const r = await fetch(N.url + '/functions/v1/stars', { method: 'POST', headers: { apikey: N.key, Authorization: 'Bearer ' + N.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'hg_invoice', token: N.token, sku }), signal: ctl ? ctl.signal : undefined });
      const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
      return { status: r.status, j };
    } catch (e) { return { status: 0, j: null }; }
    finally { clearTimeout(to); }
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function settle(sku, tries) {   // Telegram tells the server a moment after 'paid': ask until the item is ours
    for (let i = 0; i < tries; i++) {
      if (i) await wait(1500);
      const r = await G.net.rpc('hg_shop', { token: null });
      if (adopt(r) && st.owned.includes(sku)) return true;
    }
    return false;
  }
  async function buy(sku) {
    if (st.busy) return;
    if (!inTG()) { G.toast('Open in Telegram', 1800); return; }
    if (!canPay()) { G.toast('No connection · try again', 2000); retryNet(); return; }
    if (st.owned.includes(sku)) { equip(sku, true); return; }
    st.busy = sku; render();
    try {
      let x = await invoice(sku);
      if (x.status === 401) { await G.net.rpc('hg_shop', { token: null }); x = await invoice(sku); }   // a dead session: G.net logs in again on 'auth'
      const j = x.j || {};
      if (j.error === 'owned') { await load(); equip(sku, true); return; }
      if (!j.link) { G.toast(x.status === 0 || x.status >= 500 ? 'No connection · try again' : 'Not available now', 2200); return; }
      const status = await invoiceStatus(j.link);
      if (status === 'unknown') { st.busy = 'wait'; render(); if (await settle(sku, 3)) { equip(sku, true); G.toast('⭐ ' + titleOf(sku) + ' · yours', 2200); } return; }
      if (status === 'paid' || status === 'pending') {
        st.busy = 'wait'; render();
        if (await settle(sku, status === 'paid' ? 12 : 4)) { equip(sku, true); G.toast('⭐ ' + titleOf(sku) + ' · yours', 2200); try { G.haptic && G.haptic('medium'); } catch (e) {} }
        else G.toast('⭐ Paid · it arrives soon', 2400);
      } else if (status === 'failed') G.toast('Payment failed · no Stars taken', 2400);
      else if (status === 'cancelled') G.toast('Payment cancelled', 1600);
      else G.toast('Telegram could not open it', 2000);
    } finally { st.busy = null; render(); }
  }
  /* Telegram's callback, raced with a 5 min timeout and with the app coming back to the foreground (some clients never call back) */
  const INVOICE_WAIT = 300000;
  function invoiceStatus(link) {
    return new Promise(res => {
      let done = false, hidden = document.hidden, tmr = 0, back = 0;
      const fin = s => { if (done) return; done = true; clearTimeout(tmr); clearTimeout(back); document.removeEventListener('visibilitychange', vis); try { G.TG.offEvent && G.TG.offEvent('activated', act); } catch (e) {} res(s); };
      const act = () => { clearTimeout(back); back = setTimeout(() => fin('unknown'), 4000); };   // back in the app: give the callback 4 s
      const vis = () => { if (document.hidden) hidden = true; else if (hidden) act(); };
      tmr = setTimeout(() => fin('unknown'), (G.shop && G.shop.invoiceWait) || INVOICE_WAIT);
      document.addEventListener('visibilitychange', vis);
      try { G.TG.onEvent && G.TG.onEvent('activated', act); } catch (e) {}
      try { G.TG.openInvoice(link, s => fin(String(s || ''))); } catch (e) { fin('error'); }
    });
  }
  const titleOf = sku => { const i = st.items.find(x => x.sku === sku); return (i && i.title) || sku; };

  /* ---------- drawing the looks (shared by the round, the home overlay and the previews) ---------- */
  function aura(c, L, x, y, r, t, a, ar, ga) {   // ar: the arcs' radius (default r * 1.22); ga: the glow's alpha factor (default 1)
    const pulse = 0.75 + 0.25 * Math.sin(t * 2.4), R = r * (1.55 + 0.08 * Math.sin(t * 1.7));
    c.save(); c.globalAlpha = a; c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y, r * 0.98, x, y, R); g.addColorStop(0, L.c); g.addColorStop(0.35, L.c + '66'); g.addColorStop(1, L.c + '00');
    c.globalAlpha = a * 0.55 * pulse * (ga == null ? 1 : ga); c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, TAU); c.arc(x, y, r * 0.98, 0, TAU, true); c.fill();
    c.globalAlpha = a * 0.8; c.strokeStyle = L.c2; c.lineWidth = Math.max(1.2, r * 0.06); c.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const s = t * 1.3 + i * TAU / 3; c.beginPath(); c.arc(x, y, ar || r * 1.22, s, s + 0.7); c.stroke(); }
    c.restore();
  }
  function medal(c, L, x, y, r, t, a, ring) {   // ring: the radius the jewels sit on
    const n = 8, rr = ring || r * 1.3, js = Math.max(2.2, r * 0.11);
    c.save(); c.globalAlpha = a;
    c.strokeStyle = '#f5c451'; c.lineWidth = Math.max(1, r * 0.035); c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke();
    for (let i = 0; i < n; i++) {
      const an = i / n * TAU + t * 0.25, jx = x + Math.cos(an) * rr, jy = y + Math.sin(an) * rr;
      c.fillStyle = L.jewels[i % L.jewels.length]; c.beginPath(); c.moveTo(jx, jy - js); c.lineTo(jx + js, jy); c.lineTo(jx, jy + js); c.lineTo(jx - js, jy); c.closePath(); c.fill();
      c.strokeStyle = '#f5c451'; c.lineWidth = Math.max(1, js * 0.35); c.stroke();
      const sh = 0.5 + 0.5 * Math.sin(t * 3 + i); c.fillStyle = 'rgba(255,255,255,' + (0.5 * sh).toFixed(3) + ')'; c.beginPath(); c.arc(jx - js * 0.25, jy - js * 0.3, js * 0.28, 0, TAU); c.fill();
    }
    c.restore();
  }
  function frame(c, L, x, y, w, a) {   // a gold capsule round a label whose baseline is y (12 px text)
    const h = 18, rx = x - w / 2 - 7, ry = y - 13, rw = w + 14;
    c.save(); c.globalAlpha = a; c.strokeStyle = L.c; c.lineWidth = 1.6; c.fillStyle = 'rgba(245,196,81,.12)';
    c.beginPath(); if (c.roundRect) c.roundRect(rx, ry, rw, h, 9); else c.rect(rx, ry, rw, h); c.fill(); c.stroke();
    c.fillStyle = L.c; for (const sx of [rx, rx + rw]) { c.beginPath(); c.moveTo(sx, ry + h / 2 - 3.5); c.lineTo(sx + 3.5, ry + h / 2); c.lineTo(sx, ry + h / 2 + 3.5); c.lineTo(sx - 3.5, ry + h / 2); c.closePath(); c.fill(); }
    c.restore();
  }
  /* particles: a pool per surface, in that surface's own coordinates */
  const mkPool = () => ({ ps: [], last: null, acc: 0 });
  function emit(pool, L, x, y, dt, rate, r, sp) {
    pool.acc += dt * rate;
    while (pool.acc >= 1 && pool.ps.length < 90) { pool.acc -= 1; if (L.p === 'laurel' && Math.random() < 0.5) continue;   // laurel: fewer, larger leaves
      const a = Math.random() * TAU, v = (sp || 1) * (6 + Math.random() * 14);
      pool.ps.push({ x: x + Math.cos(a) * r * 0.5, y: y + Math.sin(a) * r * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (L.p === 'petal' ? 4 : 0), age: 0, life: 0.6 + Math.random() * 0.6, rot: Math.random() * TAU, s: 0.7 + Math.random() * 0.6 }); }
    if (pool.acc > 1) pool.acc = 1;
  }
  function particles(c, pool, L, dt, scale, a, k, ox, oy, hide) {   // k, ox, oy: world → screen (1, 0, 0 on a surface of its own); hide(x, y): skip one
    k = k || 1; ox = ox || 0; oy = oy || 0;
    const ps = pool.ps; c.save();
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]; p.age += dt; if (p.age >= p.life) { ps.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 3; const u = p.age / p.life, al = a * (1 - u), s = scale * p.s, X = p.x * k + ox, Y = p.y * k + oy;
      if (hide && hide(p.x, p.y)) continue;
      c.globalAlpha = al;
      if (L.p === 'spark') { const sl = 0.05 * Math.max(1, scale); c.strokeStyle = L.c; c.lineCap = 'round'; c.lineWidth = Math.max(1.2, 1.8 * s); c.beginPath(); c.moveTo(X, Y); c.lineTo(X - p.vx * sl * k, Y - p.vy * sl * k); c.stroke(); c.fillStyle = '#fff6d0'; c.beginPath(); c.arc(X, Y, 0.8 * s, 0, TAU); c.fill(); }
      else if (L.p === 'star') { const R = 4.2 * s; c.fillStyle = L.c; c.beginPath(); for (let k = 0; k < 10; k++) { const an = p.rot + k * Math.PI / 5, rr = k % 2 ? R * 0.45 : R; c.lineTo(X + Math.cos(an) * rr, Y + Math.sin(an) * rr); } c.closePath(); c.fill(); }
      else if (L.p === 'laurel') {   // a pointed gold leaf: a light rim, a darker vein, a glint while it is young
        const ln = 7 * s, w = ln * 0.4, cr = Math.cos(p.rot), sr = Math.sin(p.rot), ax = X - cr * ln, ay = Y - sr * ln, bx = X + cr * ln, by = Y + sr * ln, nx = -sr * w, ny = cr * w;
        c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(X + nx, Y + ny, bx, by); c.quadraticCurveTo(X - nx, Y - ny, ax, ay); c.closePath();
        c.fillStyle = p.s > 1 ? L.c : '#f5c451'; c.fill(); c.strokeStyle = L.c2; c.lineWidth = Math.max(0.8, 0.45 * s); c.stroke();
        c.strokeStyle = 'rgba(150,95,10,.7)'; c.lineWidth = Math.max(0.6, 0.35 * s); c.beginPath(); c.moveTo(ax + cr * ln * 0.3, ay + sr * ln * 0.3); c.lineTo(bx - cr * ln * 0.2, by - sr * ln * 0.2); c.stroke();
        if (u < 0.35) { c.fillStyle = 'rgba(255,250,225,' + (0.9 * (1 - u / 0.35)).toFixed(3) + ')'; c.beginPath(); c.arc(X + nx * 0.3, Y + ny * 0.3, Math.max(0.8, 0.9 * s), 0, TAU); c.fill(); } }
      else { c.fillStyle = L.c; c.beginPath(); c.ellipse(X, Y, 3.4 * s, 1.8 * s, p.rot, 0, TAU); c.fill(); }
    }
    c.restore();
  }

  /* ---------- in a round: the player's own hero only ---------- */
  const roundPool = mkPool(); let roundT = 0, lastNow = 0, lastRoundS = null;
  const drawn = { round: 0, home: 0, preview: 0 };
  G.on('start', () => { roundPool.ps.length = 0; roundPool.last = null; });
  G.on('draw', (ctx, k, ox, oy) => {
    const S = G.S; if (!S || !S.me) return;
    const looks = worn(); if (!looks.length) return;
    const me = S.me, now = performance.now(), dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0; lastNow = now; roundT += dt;
    if (S !== lastRoundS) { lastRoundS = S; roundPool.ps.length = 0; roundPool.last = null; }
    const r = G.radius(me) * k, sx = me.x * k + ox, sy = me.y * k + oy, a = me.inv > S.t ? 0.35 : 1, t = still() ? 0 : roundT;
    if (sx < -r - 80 || sx > G.W + r + 80 || sy < -r - 80 || sy > G.H + r + 80) return;
    const au = wornKind('aura'), tr = wornKind('trail'), fr = wornKind('frame'), md = wornKind('medal');
    if (tr) {   // world-anchored particles: emitted where the hero is, drawn in world coordinates
      const L = LOOKS[tr], p0 = roundPool.last, moved = p0 ? Math.hypot(me.x - p0.x, me.y - p0.y) : 0; roundPool.last = { x: me.x, y: me.y };
      if (!still() && moved > 0.5 && me.inv <= S.t) emit(roundPool, L, me.x, me.y, dt, 26, G.radius(me), 1);
      const others = (S.ps || []).filter(q => q !== me), hide = others.length ? (x, y) => others.some(q => Math.hypot(q.x - x, q.y - y) < G.radius(q) + 6) : null;
      particles(ctx, roundPool, L, still() ? 0 : dt, 1.2, Math.min(0.5, a), k, ox, oy, hide);   // faint, and never over another hero
    }
    if (au) aura(ctx, LOOKS[au], sx, sy, r, t, a, r + 10, me.bankT > 0 ? 0.35 : 1);   // arcs outside the bank ring (r + 5); the glow dims while banking
    if (md) medal(ctx, LOOKS[md], sx, sy, r, t, a, r + 11 + 4 * k);   // outside the bank ring (r + 5) and Amirani's ring (r + 7)
    if (fr) { const lift = Math.max(0, +G.mod('lift', me, 0) || 0); ctx.save(); ctx.font = '700 12px ' + FONT; const w = ctx.measureText('You').width; ctx.restore(); frame(ctx, LOOKS[fr], sx, sy - r - 18 - lift, w, a); }
    drawn.round++;
  });

  /* ---------- the home screen: an overlay over the medallion, the frame on the name ---------- */
  const stage = $('stage'), stCv = $('stCv');
  const fx = document.createElement('canvas'); fx.id = 'hgShopFx'; fx.setAttribute('aria-hidden', 'true');
  if (stage && stCv) stage.appendChild(fx);
  const homePool = mkPool(); let fxSize = 0, homeT = 0, homeLast = 0;
  function layoutHome() {
    if (!stCv || !stCv.offsetParent) return; const w = stCv.offsetWidth, size = Math.round(w * 1.6), dpr = Math.min(2, window.devicePixelRatio || 1);
    fx.style.width = fx.style.height = size + 'px'; fx.style.left = Math.round(stCv.offsetLeft + w / 2 - size / 2) + 'px'; fx.style.top = Math.round(stCv.offsetTop + stCv.offsetHeight / 2 - size / 2) + 'px';
    const px = Math.round(size * dpr); if (fx.width !== px) fx.width = fx.height = px; fxSize = size;
  }
  function paintName() { const n = $('stName'); if (n) n.classList.toggle('shFrame', !!wornKind('frame')); }
  function homeFrame(now) {
    if (!fxSize) layoutHome(); if (!fxSize) return;
    const dt = homeLast ? Math.min(0.1, (now - homeLast) / 1000) : 0; homeLast = now; homeT += still() ? 0 : dt;
    const c = fx.getContext('2d'), k = fx.width / fxSize, s = fxSize, cx = s / 2, cy = s / 2, R0 = stCv.offsetWidth * 150 / 320, t = homeT;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fx.width, fx.height); c.setTransform(k, 0, 0, k, 0, 0);
    c.save(); c.beginPath(); c.arc(cx, cy, R0 * 1.35, 0, TAU); c.clip();   // never past 1.35 x the medallion: off the ‹ › buttons and the wordmark
    const au = wornKind('aura'), tr = wornKind('trail'), md = wornKind('medal');
    if (au) aura(c, LOOKS[au], cx, cy, R0 * 1.02, t, 0.8, R0 * 1.12);   // just outside the medallion's rim, never over it
    if (tr) { const L = LOOKS[tr], an = t * 1.6, ex = cx + Math.cos(an) * R0 * 1.05, ey = cy + Math.sin(an) * R0 * 1.05;   // the trail circles the medallion
      if (!still()) emit(homePool, L, ex, ey, dt, 30, 10, 0.8); particles(c, homePool, L, still() ? 0 : dt, Math.max(1, R0 / 60), 1); }
    if (md) medal(c, LOOKS[md], cx, cy, R0, t, 1, R0 * 1.04);
    c.restore();
    drawn.home++;
  }
  function clearHome() { const c = fx.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fx.width, fx.height); homePool.ps.length = 0; homeLast = 0; }

  /* ---------- the sheet ---------- */
  const css = document.createElement('style');
  css.textContent = [
    '#hgShopFx{position:absolute;pointer-events:none;z-index:1}',
    '#stage>#stPrev,#stage>#stNext,#stage>#stName{position:relative;z-index:3}',
    '#stName.shFrame{padding:2px 14px;border-radius:999px;box-shadow:inset 0 0 0 1.5px var(--gold),0 0 14px rgba(245,196,81,.25);background:rgba(245,196,81,.08)}',
    '#hgShop{z-index:21}',
    '#hgShop .shBody{width:min(100%,560px);display:flex;flex-direction:column;gap:10px;padding-bottom:40px}',
    '#shGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;width:100%}',
    '@media (min-width:560px){#shGrid{grid-template-columns:repeat(3,minmax(0,1fr))}}',
    '@media (max-height:500px) and (min-aspect-ratio:4/3){#hgShop .shBody{width:min(100%,860px)}#shGrid{grid-template-columns:repeat(4,minmax(0,1fr))}}',
    '.shCard{position:relative;display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:8px 8px 10px;border-radius:var(--r2);background:var(--card);box-shadow:inset 0 .5px 0 rgba(255,255,255,.12)}',
    '.shCard.own{background:linear-gradient(180deg,rgba(245,196,81,.10),rgba(245,196,81,0) 60%),var(--card)}',
    '.shCard.wear{box-shadow:inset 0 0 0 1.5px var(--gold)}',
    '.shCard canvas{width:100%;aspect-ratio:3/2;height:auto;border-radius:12px;background:#0d1219;display:block}',
    '.shCard b{font:600 15px/1.2 var(--f);color:var(--ink);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;padding:0 2px}',
    '.q-narrow .shCard b,html.q-narrow .shCard b{font-size:13.5px}',
    '@media (max-width:360px){.shCard b{font-size:13.5px}}',
    '.shBtn{min-height:44px;border:0;border-radius:999px;background:var(--fill);color:var(--ink);font:700 15px var(--f);font-variant-numeric:tabular-nums;cursor:pointer;transition:transform .15s,background .15s}',
    '.shBtn:active{transform:scale(.97)}.shBtn.buy{color:var(--gold)}.shBtn.eq{background:rgba(245,196,81,.18);color:var(--gold)}.shBtn.on{background:var(--gold);color:#1a1206}',
    '.shBtn[disabled]{opacity:.55}',
    '#shNote{min-height:18px;text-align:center}',
    '.shGift{position:absolute;left:14px;top:14px;padding:3px 8px;border-radius:999px;background:rgba(0,0,0,.55);color:var(--gold);font:700 11px/1.2 var(--f);font-style:normal;letter-spacing:.02em;pointer-events:none}' ].join('\n');
  document.head.appendChild(css);

  const scr = el('div', 'scr'); scr.id = 'hgShop';
  scr.innerHTML = '<div class="sheetH"><h2>Shop</h2><button class="xbtn" id="hgShopX" aria-label="Close"></button></div><div class="shBody"><div id="shGrid"></div><div class="small" id="shNote"></div></div>';
  document.body.appendChild(scr);
  const grid = scr.querySelector('#shGrid'), note = scr.querySelector('#shNote');
  const btn = el('button', 'ib'); btn.id = 'hgShopBtn'; btn.type = 'button'; btn.innerHTML = '<i>🛍</i><span>Shop</span>';
  const tl = $('titleLinks'); if (tl) { const help = $('helpB'); if (help && help.parentNode === tl) tl.insertBefore(btn, help); else tl.appendChild(btn); }

  const previews = new Map();   // sku → {cv, card, t, b, pool}
  function cards() {   // the server's items; before any answer, the looks this client knows (no price)
    if (st.items.length) {
      const l = st.items.filter(i => LOOKS[i.sku] && (i.sold || st.owned.includes(i.sku)));   // a withdrawn look only for its owner
      const sk = G.golden && G.golden.streak && G.golden.streak();   // the streak gift, not owned yet: its card while the server's streak is known
      if (sk && online() && !st.owned.includes('trail_laurel') && !l.some(i => i.sku === 'trail_laurel')) l.push({ sku: 'trail_laurel', kind: 'trail', title: '', stars: 0, sold: false, gift: sk });
      return l;
    }
    return Object.keys(LOOKS).filter(sku => !GIFT[sku]).map(sku => ({ sku, kind: LOOKS[sku].kind, title: '', stars: 0 }));
  }
  const NAMES = { aura_ember: 'Ember aura', aura_frost: 'Frost aura', aura_jade: 'Jade aura', trail_sparks: 'Spark trail', trail_stars: 'Star trail', trail_petals: 'Petal trail', frame_gold: 'Gold frame', medal_enamel: 'Enamel medal', trail_laurel: 'Laurel trail' };
  function render() {   // the cards are kept per sku and updated in place (a button never moves under a finger)
    if (!scr.classList.contains('on')) return;
    const list = cards(), pay = canPay(), tg = inTG(), keep = new Set(list.map(i => i.sku));
    for (const [sku, p] of previews) if (!keep.has(sku)) { p.card.remove(); previews.delete(sku); }
    for (const i of list) {
      let p = previews.get(i.sku);
      if (!p) { const cv = el('canvas'); cv.width = 480; cv.height = 320; const card = el('div', 'shCard'); card.dataset.sku = i.sku;
        const t = el('b'), b = el('button', 'shBtn'); b.type = 'button'; b.dataset.sku = i.sku; card.append(cv, t, b);
        if (GIFT[i.sku]) card.appendChild(el('em', 'shGift', 'Gift'));
        p = { cv, card, t, b, pool: mkPool() }; previews.set(i.sku, p); }
      grid.appendChild(p.card);   // keeps the server's order
      const own = st.owned.includes(i.sku), on = own && st.equipped.includes(i.sku), b = p.b;
      p.card.className = 'shCard' + (own ? ' own' : '') + (on ? ' wear' : '');
      p.t.textContent = i.title || NAMES[i.sku] || i.sku;
      let txt, cls = 'shBtn', dis = false;
      if (own) { cls += on ? ' on' : ' eq'; txt = on ? 'Equipped' : 'Equip'; }
      else if (i.gift) { cls += ' buy'; txt = i.gift.can ? '🎁 Claim' : '🔥 ' + Math.min(7, i.gift.days) + '/7'; dis = !i.gift.can || !!(G.golden.state && G.golden.state.busy); }   // earned, never sold
      else if (i.stars > 0 && i.sold) { cls += ' buy'; txt = '⭐ ' + i.stars; dis = !!st.busy; }   // the server's price (or its last answer)
      else { cls += ' buy'; txt = !tg ? 'Open in Telegram' : pay ? '…' : 'Offline'; dis = pay; }   // no server answer yet: no price is shown
      if (st.busy === i.sku || (st.busy === 'wait' && !own)) { txt = '…'; dis = true; }
      b.className = cls; b.textContent = txt; b.disabled = dis;
      if (own) b.setAttribute('aria-pressed', on ? 'true' : 'false'); else b.removeAttribute('aria-pressed');
    }
    note.textContent = st.busy === 'wait' ? '⭐ Confirming…' : pay ? 'Looks only · no power' : tg ? 'No connection · tap a price to retry' : 'Open in Telegram to buy';
  }
  grid.addEventListener('click', e => {
    const b = e.target.closest('.shBtn'); if (!b || b.disabled) return; const sku = b.dataset.sku;
    if (st.owned.includes(sku)) { equip(sku, !st.equipped.includes(sku)); return; }
    if (GIFT[sku]) { if (G.golden && G.golden.claim) G.golden.claim(); return; }   // a gift is claimed, never bought
    buy(sku);
  });
  function previewFrame(now) {
    const t = still() ? 0.6 : now / 1000, god = G.god && G.GODS[G.god] ? G.god : Object.keys(G.GODS)[0], col = G.GODS[god].c;
    const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 1));
    for (const [sku, p] of previews) {
      if (!p.cv.isConnected) continue;
      const cw = p.cv.clientWidth; if (cw > 0) { const pw = Math.round(cw * dpr), ph = Math.round(pw * 2 / 3); if (p.cv.width !== pw) { p.cv.width = pw; p.cv.height = ph; } }   // sharp at the card's own size
      const L = LOOKS[sku], c = p.cv.getContext('2d'), W = 240, H = 160, z = p.cv.width / W;
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, p.cv.width, p.cv.height); c.setTransform(z, 0, 0, z, 0, 0);
      const r = Math.round(H * 0.22), run = L.kind === 'trail' ? (still() ? 0 : t) : 0, x = L.kind === 'trail' ? W / 2 + Math.sin(run * 1.3) * 62 : W / 2, y = L.kind === 'frame' ? H / 2 + 16 : H / 2 + (L.kind === 'trail' ? Math.sin(run * 2.6) * 12 : 0);
      if (L.kind === 'trail') { const dt = p.last ? Math.min(0.1, (now - p.last) / 1000) : 0; p.last = now; if (!still()) emit(p.pool, L, x, y, dt, 40, r, 1.8); particles(c, p.pool, L, still() ? 0 : dt, 2, 1); }
      if (L.kind === 'aura') aura(c, L, x, y, r, t, 1, r * 1.25);
      c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.lineWidth = 3; c.strokeStyle = '#ffffff'; c.stroke();
      try { G.sym(c, god, x, y, r * 0.78); } catch (e) {}
      if (L.kind === 'medal') medal(c, L, x, y, r, t, 1, r + 12);
      if (L.kind === 'frame') { c.font = '700 12px ' + FONT; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.8)'; const ly = y - r - 14, w = c.measureText('You').width; frame(c, L, x, ly, w, 1); c.strokeText('You', x, ly); c.fillStyle = '#e9eef5'; c.fillText('You', x, ly); }
      drawn.preview++;
    }
  }

  /* ---------- one loop: the previews while the sheet shows, the home overlay while the bare home screen shows ---------- */
  const isOn = e => !!e && e.classList.contains('on');
  const homeOn = () => isOn($('title')) && !isOn($('hud')) && !document.querySelector('.scr.on:not(#title)') && !document.hidden && worn().some(s => kindOf(s) !== 'frame');
  const sheetOn = () => isOn(scr) && !document.hidden;
  let raf = 0, wasHome = false;
  function loop(now) {
    raf = 0; const so = sheetOn(), ho = homeOn();
    if (wasHome && !ho) clearHome(); wasHome = ho;
    if (!so && !ho) return;
    raf = requestAnimationFrame(loop);
    if (so) previewFrame(now);
    if (ho) homeFrame(now);
  }
  const kick = () => { if (!raf && (sheetOn() || homeOn() || wasHome)) raf = requestAnimationFrame(loop); };
  try { new MutationObserver(kick).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true }); } catch (e) {}
  document.addEventListener('visibilitychange', kick);
  window.addEventListener('resize', () => { layoutHome(); kick(); });
  window.addEventListener('load', () => { layoutHome(); paintName(); kick(); if (online()) load(); });

  function open() {
    for (const sc of document.querySelectorAll('.scr.on')) if (sc !== scr && sc.id !== 'title') sc.classList.remove('on');
    const t = $('title'); if (t && (!G.S || G.S.over)) t.classList.add('on');
    scr.classList.add('on'); scr.scrollTop = 0; render(); load(); kick();
  }
  function close() { scr.classList.remove('on'); kick(); }
  btn.addEventListener('click', open);
  $('hgShopX').addEventListener('click', close);
  G.on('net', on => { if (on) load().then(() => { if (st.pendingEq) replay(); }); else render(); });
  G.on('title', () => { paintName(); kick(); });

  G.shop = { open, close, load, buy, equip, render, state: st, looks: worn, owned: () => st.owned.slice(), LOOKS, drawn, canPay, inTG, layoutHome, replay, invoiceWait: 0 };
})();
