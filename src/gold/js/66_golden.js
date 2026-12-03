/* FLEECE — the Golden Hero and the streak gift (66_golden.js; backend/holdor_g5.sql). v9.
   Server data only: nothing here is invented or kept as a number of its own.
   - hg_golden(token) → {week, until, hero:{name, flag, country, god, score} | null, mine, me_best_this_week, leader_this_week | null}:
     the Golden Hero = the best single round of the previous full UTC week. On home, only while there is a hero, a glass chip
     (#gdChip: 👑, a small "GOLDEN HERO" caption over "<flag> <name>", or "You" when it is me) beside the day-god chip, in the same row
     (65_hook's #hkRow), so it never adds a row and never moves PLAY; where the row is narrow the name hides (👑 + the caption; the
     name is in the aria-label and the sheet). A tap opens the sheet #gdSheet (.scr + .sheetH "Golden Hero" + ✕): the hero (flag,
     name, his best round), a list (this week's leader, my best this week), one line how to win it and when this week ends (from
     `until`, the server's time).
   - When I am the hero (mine), my hero wears a laurel-gold crown: in a round (G.on('draw'), my own hero only, drawn on my screen only)
     and on the home medallion (an overlay canvas #gdFx, drawn only while the bare home screen shows). It is a wreath of gold laurel
     leaves on the disc's upper rim, open at the top, so it never meets 45_heroes' Lv 10 crown (on the disc's top centre) nor the
     hero's labels; a look only (no G.rnd, no modifier, nothing written to G.S).
   - The streak: hg_streak(token) → {days, claimed, can_claim}. Online, 65_hook's 🔥 chip shows the server's days (G.hook.setServer);
     offline it keeps the last server answer (65_hook). The 🔥 tap names the gift (G.hook.setServer(days, {claimed})). At 7 days a one-time claim: a "🎁 Streak gift" row in Me (#gdClaim, only while can_claim) and the
     shop's laurel card ("🎁 Claim", or "🔥 N/7" before) call hg_streak_claim, which gives the look 'trail_laurel' (then Equip in the shop).
   - Loads: when the net comes on, on the title (at most once a minute), and 3 s after a round ends (the round is submitted by then).
   - mine() = I am the hero and his week has not ended (until > now): the crown stops with the week even while the app stays open.
   - G.golden = { load, claim, open, close, state, crown(ctx, x, y, r, t, a), drawn: {round, home}, mine(), streak() } (tests). */
(function () {
  const G = window.G; if (!G || !G.on) return;
  const $ = id => document.getElementById(id);
  const TAU = Math.PI * 2;
  const RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const still = () => !!RM.matches;
  const online = () => !!(G.net && G.net.on);
  const st = { gold: null, streak: null, at: 0, busy: false };
  const drawn = { round: 0, home: 0 };
  const flagOk = f => (typeof f === 'string' && /^[\u{1F1E6}-\u{1F1FF}]{2}$/u.test(f)) ? f : '';
  const num = v => (typeof v === 'number' && isFinite(v)) ? Math.round(v) : null;
  const fmt = v => v == null ? '—' : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const live = () => !!(st.gold && st.gold.hero && (!st.gold.until || st.gold.until > Date.now()));   // the hero's week still runs
  const mine = () => live() && !!st.gold.mine;

  /* ---------- the server ---------- */
  function adoptGold(r) {
    if (!r || typeof r !== 'object' || r.error) return false;
    const h = r.hero && typeof r.hero === 'object' && r.hero.name ? { name: String(r.hero.name).slice(0, 24), flag: flagOk(r.hero.flag), god: String(r.hero.god || ''), score: num(r.hero.score) } : null;
    const l = r.leader_this_week && typeof r.leader_this_week === 'object' && r.leader_this_week.name ? { name: String(r.leader_this_week.name).slice(0, 24), flag: flagOk(r.leader_this_week.flag), score: num(r.leader_this_week.score) } : null;
    const until = Date.parse(r.until || '') || 0;
    st.gold = { hero: h, mine: !!(h && r.mine === true), until, best: num(r.me_best_this_week), leader: l };
    return true;
  }
  function adoptStreak(r) {
    if (!r || typeof r !== 'object' || r.error || typeof r.days !== 'number') return false;
    st.streak = { days: Math.max(0, r.days | 0), claimed: r.claimed === true, can: r.can_claim === true };
    return true;
  }
  let loadP = null;
  function load(force) {
    if (!online()) { st.gold = st.gold && st.gold.until > Date.now() ? st.gold : null; paint(); return Promise.resolve(false); }
    if (loadP) return loadP;
    if (!force && Date.now() - st.at < 60000) return Promise.resolve(true);
    st.at = Date.now();
    loadP = Promise.all([G.net.rpc('hg_golden', { token: null }), G.net.rpc('hg_streak', { token: null })]).then(([g, s]) => {
      const a = adoptGold(g), b = adoptStreak(s); paint(); return a || b;
    }).catch(() => false).then(v => { loadP = null; return v; });
    return loadP;
  }
  async function claim() {
    if (st.busy) return false;
    if (!online()) { G.toast('No connection · try again', 1800); return false; }
    st.busy = true; paint();
    try {
      const r = await G.net.rpc('hg_streak_claim', { token: null });
      if (r && r.ok) {
        st.streak = Object.assign({}, st.streak || { days: r.days | 0 }, { claimed: true, can: false });
        G.toast('🎁 Laurel trail · yours', 2200); try { G.haptic && G.haptic('medium'); } catch (e) {}
        if (G.shop && G.shop.load) { try { await G.shop.load(); } catch (e) {} }
        return true;
      }
      if (r && r.error === 'claimed') { st.streak = Object.assign({}, st.streak, { claimed: true, can: false }); if (G.shop && G.shop.load) G.shop.load(); }
      else if (r && r.error === 'not_yet') { st.streak = Object.assign({}, st.streak, { days: r.days | 0, can: false }); G.toast('🔥 ' + (r.days | 0) + '/7 days', 1800); }
      else G.toast('No connection · try again', 1800);
      return false;
    } finally { st.busy = false; paint(); }
  }

  /* ---------- the crown: gold laurel leaves on the upper rim, open at the top ---------- */
  function leaf(c, x, y, an, L, W) {   // a leaf at (x, y), pointing along an, length L
    c.save(); c.translate(x, y); c.rotate(an);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * 0.5, -W, L, 0); c.quadraticCurveTo(L * 0.5, W, 0, 0); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(110,70,0,.55)'; c.lineWidth = Math.max(0.6, W * 0.22); c.beginPath(); c.moveTo(L * 0.1, 0); c.lineTo(L * 0.85, 0); c.stroke();
    c.restore();
  }
  /* (x, y) the disc's centre, r its radius; t time (s); a alpha. Each branch runs from the side (±25° below the horizontal) up to 40°
     from the top: the top centre (Lv 10 crown, labels) stays free. */
  function crown(c, x, y, r, t, a) {
    const R = r + Math.max(2, r * 0.08), L = Math.max(8, r * 0.34), W = L * 0.38, n = r < 24 ? 5 : 7;   // a small hero: fewer, bigger leaves
    c.save(); c.globalAlpha = a == null ? 1 : a; c.lineCap = 'round';
    const g = c.createLinearGradient(x, y - R - L, x, y + R * 0.3); g.addColorStop(0, '#fff1b0'); g.addColorStop(0.45, '#f5c451'); g.addColorStop(1, '#b8801a');
    for (const s of [-1, 1]) {   // s = -1 the left branch, 1 the right
      const a0 = s < 0 ? Math.PI * (180 - 25) / 180 : Math.PI * 25 / 180, a1 = s < 0 ? Math.PI * (270 - 48) / 180 : Math.PI * (270 + 48) / 180 - TAU;
      c.strokeStyle = '#c8901c'; c.lineWidth = Math.max(2, r * 0.06); c.beginPath();
      if (s < 0) c.arc(x, y, R, a0, a1, false); else c.arc(x, y, R, a0, a1, true); c.stroke();
      c.fillStyle = g;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, an = a0 + (a1 - a0) * u, px = x + Math.cos(an) * R, py = y + Math.sin(an) * R;
        const dir = an + (a1 > a0 ? 1 : -1) * Math.PI / 2, size = L * (1 - 0.25 * u);   // the way the branch grows (up)
        leaf(c, px, py, dir - 0.55, size, W); leaf(c, px, py, dir + 0.55, size * 0.85, W * 0.85);   // a pair of leaves, splayed
      }
      const ex = x + Math.cos(a1) * R, ey = y + Math.sin(a1) * R;   // a berry at the branch's tip
      c.fillStyle = '#fff6d0'; c.beginPath(); c.arc(ex, ey, Math.max(1.8, r * 0.07), 0, TAU); c.fill();
    }
    if (!still()) {   // a glint runs along the leaves
      const u = (t * 0.35) % 1, s = u < 0.5 ? -1 : 1, v = (u % 0.5) * 2, a0 = s < 0 ? Math.PI * 155 / 180 : Math.PI * 25 / 180, a1 = s < 0 ? Math.PI * 222 / 180 : -Math.PI * 42 / 180;
      const an = a0 + (a1 - a0) * v, gx = x + Math.cos(an) * R, gy = y + Math.sin(an) * R, gr = Math.max(3, r * 0.22);
      const gl = c.createRadialGradient(gx, gy, 0, gx, gy, gr); gl.addColorStop(0, 'rgba(255,250,220,.85)'); gl.addColorStop(1, 'rgba(255,250,220,0)');
      c.globalCompositeOperation = 'lighter'; c.fillStyle = gl; c.beginPath(); c.arc(gx, gy, gr, 0, TAU); c.fill();
    }
    c.restore();
  }

  /* ---------- in a round: my own hero only ---------- */
  G.on('draw', (ctx, k, ox, oy) => {
    const S = G.S; if (!S || !S.me || S.me.bot || !mine()) return;
    const me = S.me, r = G.radius(me) * k, sx = me.x * k + ox, sy = me.y * k + oy;
    if (sx < -r - 40 || sx > G.W + r + 40 || sy < -r - 40 || sy > G.H + r + 40) return;
    crown(ctx, sx, sy, r, S.t || 0, me.inv > S.t ? 0.35 : 1); drawn.round++;
  });

  /* ---------- home: an overlay over the medallion ---------- */
  const stage = $('stage'), stCv = $('stCv');
  const fx = document.createElement('canvas'); fx.id = 'gdFx'; fx.setAttribute('aria-hidden', 'true');
  if (stage && stCv) stage.appendChild(fx);
  let fxSize = 0;
  function layoutHome() {
    if (!stCv || !stCv.offsetParent) return; const w = stCv.offsetWidth, size = Math.round(w * 1.4), dpr = Math.min(2, window.devicePixelRatio || 1);
    fx.style.width = fx.style.height = size + 'px'; fx.style.left = Math.round(stCv.offsetLeft + w / 2 - size / 2) + 'px'; fx.style.top = Math.round(stCv.offsetTop + stCv.offsetHeight / 2 - size / 2) + 'px';
    const px = Math.round(size * dpr); if (fx.width !== px) fx.width = fx.height = px; fxSize = size;
  }
  const isOn = e => !!e && e.classList.contains('on');
  const homeOn = () => isOn($('title')) && !isOn($('hud')) && !document.querySelector('.scr.on:not(#title)') && !document.hidden && mine();
  let raf = 0, was = false, lastF = 0;
  function frame(now) {
    raf = 0; const on = homeOn();
    if (!on) { if (was) { const c = fx.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fx.width, fx.height); } was = false; return; }
    raf = requestAnimationFrame(frame);
    if (now - lastF < 40 && was) return; lastF = now;   // 25 fps is plenty for a glint
    was = true; if (!fxSize) layoutHome(); if (!fxSize) return;
    const c = fx.getContext('2d'), k = fx.width / fxSize, R0 = stCv.offsetWidth * 150 / 320;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fx.width, fx.height); c.setTransform(k, 0, 0, k, 0, 0);
    crown(c, fxSize / 2, fxSize / 2, R0, now / 1000, 1); drawn.home++;
    if (still()) { cancelAnimationFrame(raf); raf = 0; }   // one still frame
  }
  const kick = () => { if (!raf && (homeOn() || was)) raf = requestAnimationFrame(frame); };
  try { new MutationObserver(kick).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true }); } catch (e) {}
  document.addEventListener('visibilitychange', kick);
  window.addEventListener('resize', () => { layoutHome(); kick(); });

  /* ---------- UI ---------- */
  const css = document.createElement('style');
  css.textContent = [
    '#gdFx{position:absolute;pointer-events:none;z-index:1}#stage>.arw{position:relative;z-index:3}',   /* the wreath under the ‹ › buttons */
    '#gdChip{display:inline-flex;align-items:center;gap:6px;min-height:44px;max-width:100%;min-width:44px;padding:0 14px 0 10px;border:0;border-radius:999px;cursor:pointer;flex:0 1 auto;',
    '  background:var(--glass);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);box-shadow:inset 0 0 0 .5px rgba(245,196,81,.45),0 0 18px rgba(245,196,81,.16);',
    '  color:var(--ink);font:600 15px/1 var(--f);letter-spacing:-.01em;white-space:nowrap;transition:transform .15s}',
    '#gdChip:active{transform:scale(.97)}#gdChip .gdI{font-size:18px;line-height:1;flex:none}',
    '#gdChip .gdTx{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-width:0;text-align:left}',
    '#gdChip .gdT{font:700 10px/1 var(--f);letter-spacing:.07em;text-transform:uppercase;color:var(--gold);white-space:nowrap}',
    '#gdChip .gdN{font:600 14px/1.1 var(--f);max-width:min(120px,30vw);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#gdChip.mine{box-shadow:inset 0 0 0 1.5px var(--gold),0 0 22px rgba(245,196,81,.3)}',
    /* the day-god row holds the chip: one row of 44 px, the chips shrink (the day-god rule ellipsised), never a second row */
    '#hkRow{flex-wrap:nowrap}#hkRow>.dg-ban{flex:0 1 auto;min-width:44px}#hkRow>.dg-ban span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
    '#hkRow>#hkStreak,#hkRow>#gdChip{flex:none}',   /* the day-god chip gives way first: a tap on it unfolds its rule */
    /* a narrow row (a small upright phone, a phone held sideways below ~700 px): 👑 + the caption, the name hides (aria-label, sheet) */
    '@media (max-width:379px) and (max-aspect-ratio:1/1),(max-width:700px) and (min-aspect-ratio:4/3){#gdChip .gdN{display:none}#gdChip{padding:0 12px 0 10px}}',
    '@media (max-width:330px) and (max-aspect-ratio:1/1),(max-width:520px) and (min-aspect-ratio:4/3){#gdChip .gdTx{display:none}#gdChip{width:44px;padding:0;justify-content:center;flex:none}}',
    '#gdSheet{z-index:21;justify-content:flex-start}#gdSheet>.sheetH{width:min(100%,520px)}',
    '#gdSheet .gdBody{width:min(100%,520px);display:flex;flex-direction:column;align-items:center;gap:12px;padding-bottom:40px}',
    '#gdHero{width:100%;display:flex;flex-direction:column;align-items:center;gap:4px;padding:16px;border-radius:var(--r2);background:linear-gradient(180deg,rgba(245,196,81,.14),rgba(245,196,81,0) 70%),var(--card);box-shadow:inset 0 .5px 0 rgba(255,255,255,.12)}',
    '#gdHero .gdC{font-size:34px;line-height:1}#gdHero .gdW{font:500 13px var(--f);color:var(--muted)}',
    '#gdHero .gdNm{font:700 22px/1.2 var(--f);letter-spacing:-.02em;color:var(--ink);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#gdHero .gdSc{font:800 28px/1.1 var(--f);color:var(--gold);font-variant-numeric:tabular-nums}',
    '#gdList>div{justify-content:space-between}#gdList b{font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink);white-space:nowrap}',
    '#gdList span{color:var(--muted);white-space:nowrap}#gdList em{font-style:normal;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;text-align:right}',
    '#gdHow{text-align:center;color:var(--muted);font:500 13px/1.35 var(--f);text-wrap:balance}#gdHow b{color:var(--ink);font-weight:600;white-space:nowrap}',
    '#meList>#gdClaim .gdNew{margin-left:auto;font:700 13px var(--f);font-style:normal;color:#1a1206;background:var(--gold);border-radius:999px;padding:4px 10px}#meList>#gdClaim::after{content:none}',
    '@media (max-height:500px) and (min-aspect-ratio:4/3){#gdHero{flex-direction:row;justify-content:center;gap:12px;padding:10px 16px}#gdHero .gdC{font-size:26px}#gdHero .gdSc{font-size:22px}#gdSheet .gdBody{gap:8px}}'
  ].join('\n');
  document.head.appendChild(css);

  const chipB = document.createElement('button'); chipB.type = 'button'; chipB.id = 'gdChip';
  chipB.innerHTML = '<span class="gdI">👑</span><span class="gdTx"><span class="gdT">Golden Hero</span><span class="gdN"></span></span>';
  chipB.addEventListener('click', () => { try { G.haptic && G.haptic('light'); } catch (e) {} open(); });

  const scr = document.createElement('div'); scr.className = 'scr'; scr.id = 'gdSheet';
  scr.innerHTML = '<div class="sheetH"><h2>Golden Hero</h2><button class="xbtn" id="gdX" aria-label="Close"></button></div>'
    + '<div class="gdBody"><div id="gdHero"><div class="gdC">👑</div><div class="gdW">Last week</div><div class="gdNm"></div><div class="gdSc"></div></div>'
    + '<div class="list" id="gdList"><div><span>👑 This week</span><em id="gdLead"></em></div><div><span>Your best</span><b id="gdMe"></b></div></div>'
    + '<div id="gdHow"><span>Best round this week wins the crown</span> <b id="gdEnd"></b></div></div>';
  document.body.appendChild(scr);
  $('gdX').addEventListener('click', close);

  const claimB = document.createElement('button'); claimB.type = 'button'; claimB.className = 'ib'; claimB.id = 'gdClaim';
  claimB.innerHTML = '<i>🎁</i><span>Streak gift</span><em class="gdNew">Claim</em>';
  claimB.addEventListener('click', () => { claim(); });

  function open() {
    for (const sc of document.querySelectorAll('.scr.on')) if (sc !== scr && sc.id !== 'title') sc.classList.remove('on');
    const t = $('title'); if (t && (!G.S || G.S.over)) t.classList.add('on');
    scr.classList.add('on'); scr.scrollTop = 0; sheet(); load(true).then(sheet);
  }
  function close() { scr.classList.remove('on'); }
  function sheet() {
    const g = st.gold, h = g && g.hero;
    scr.querySelector('.gdNm').textContent = h ? (h.flag ? h.flag + ' ' : '') + h.name : '—';
    scr.querySelector('.gdSc').textContent = h && h.score != null ? fmt(h.score) : '';
    scr.querySelector('.gdW').textContent = g && g.mine ? 'Last week · you' : 'Last week';
    const l = g && g.leader; $('gdLead').innerHTML = '';
    if (l) { $('gdLead').textContent = (l.flag ? l.flag + ' ' : '') + l.name + ' '; const b = document.createElement('b'); b.textContent = fmt(l.score); $('gdLead').appendChild(b); }
    else $('gdLead').textContent = '—';
    $('gdMe').textContent = g ? fmt(g.best) : '—';
    $('gdEnd').textContent = g && g.until > Date.now() ? '· ends in ' + left(g.until - Date.now()) : '';
  }
  function left(ms) { const h = Math.floor(ms / 36e5); return h >= 48 ? Math.floor(h / 24) + ' d' : h >= 1 ? h + ' h' : Math.max(1, Math.ceil(ms / 6e4)) + ' min'; }
  function paint() {
    const box = $('titleExtra'), g = st.gold, h = live() ? g.hero : null;
    if (box) {
      if (h) {
        chipB.querySelector('.gdN').textContent = g.mine ? 'You' : (h.flag ? h.flag + ' ' : '') + h.name;
        chipB.classList.toggle('mine', !!g.mine); chipB.setAttribute('aria-label', 'Golden Hero: ' + h.name);
        const row = G.hook && G.hook.row ? G.hook.row() : null;   // beside the day-god chip (and the 🔥 chip), in the same row
        if (row) { if (chipB.parentNode !== row || chipB.nextSibling) row.appendChild(chipB); }
        else { const anchor = $('dgBanner'); if (anchor && anchor.parentNode === box) { if (anchor.nextSibling !== chipB) box.insertBefore(chipB, anchor.nextSibling); } else if (chipB.parentNode !== box) box.appendChild(chipB); }
      } else if (chipB.parentNode) { chipB.remove(); if (G.hook && G.hook.chip) G.hook.chip(); }
    }
    /* the streak: the server's days for 65_hook's chip, the claim row in Me */
    if (G.hook && typeof G.hook.setServer === 'function') G.hook.setServer(online() && st.streak ? st.streak.days : null, online() && st.streak ? { claimed: st.streak.claimed } : null);
    const me = $('meList'), can = !!(online() && st.streak && st.streak.can);
    if (can && me) { if (claimB.parentNode !== me) me.insertBefore(claimB, me.firstChild); claimB.disabled = st.busy; }
    else if (claimB.parentNode) claimB.remove();
    if (G.shop && G.shop.render) { try { G.shop.render(); } catch (e) {} }
    if (isOn(scr)) sheet();
    layoutHome(); kick();
  }

  G.on('net', on => { if (on) load(true); else paint(); });
  G.on('title', () => { load(false); setTimeout(paint, 0); });
  G.on('end', () => { setTimeout(() => load(true), 3000); });
  window.addEventListener('load', () => { setTimeout(() => { layoutHome(); paint(); }, 60); });

  G.golden = { load, claim, open, close, state: st, crown, drawn, paint, mine, streak: () => st.streak };
})();
