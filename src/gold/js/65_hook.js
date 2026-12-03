/* 65_hook.js — "the hook" (v7): small, true reasons to play one more round. Client side only; no server change.
   1) Revenge: a hero who robs you gets a red ⚔ over its head (for you, for the rest of the round). Robbing it back adds a bonus to
      your SCORE only (+50 % of what you take back, toast "⚔ Revenge +N"); gold is never created (G.total() === minted holds).
      The bonus is credited while the score stays within the server's rule score <= banked x 3 (g3); the rest waits for your next bank.
      The end screen: "⚔ Robbed most by <flag> <name>" and, online when that hero is a real player, a Revenge .sec button that puts you
      in a friend room (90_online's G.online.play(againRoom)) and opens its invite link (G.online.invite()).
   2) Near-miss: one short line from the round's real numbers ("12 score from #2", "You led until 0:08", "Won by 30", "8 from your best").
   3) Haptics (Telegram.WebApp.HapticFeedback): light on a coin (at most 4 a second), success on a bank, heavy on being robbed (the core),
      selectionChanged on a hero change and on a tab tap. A Haptics on/off row in Me next to Sound (localStorage hg_haptics, default on);
      off silences every haptic of the game (the Telegram methods are wrapped).
   4) Streak: consecutive local days with a finished round (localStorage hg_streak {d, n}); "🔥 N" chip beside the day-god chip on home
      when N >= 2.
   Test hooks: G.hook = { marks, robbedBy, bonus, pending, nearMiss, streak, haptics, hlog, day } */
(function () {
  const G = window.G; if (!G || !G.on) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const REV = 0.5;   // the revenge bonus: half of what you take back, as score

  /* ================= CSS ================= */
  const css = document.createElement('style');
  css.textContent = [
    '#hkEnd{display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;max-width:100%;min-width:0}',
    '#hkEnd .hkL{font:600 15px/1.25 var(--f);color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
    '#hkEnd .hkL.g{color:var(--gold)}',
    '#hkEnd .hkR{display:flex;align-items:center;justify-content:center;gap:10px;max-width:100%;min-width:0}',
    '#hkEnd .hkR span{font:500 13px/1.25 var(--f);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}',
    '#hkEnd .hkR span b{color:var(--red);font-weight:700}',
    '#hkEnd .sec{width:auto;flex:none;min-height:44px;padding:0 16px;font:600 15px var(--f)}',
    '#hkRow{display:flex;align-items:center;justify-content:center;gap:8px;max-width:100%;min-width:0}',
    '#hkStreak{display:inline-flex;align-items:center;gap:4px;min-height:44px;padding:0 14px;border-radius:999px;flex:none;background:var(--glass);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);',
    '  box-shadow:inset 0 0 0 .5px rgba(255,255,255,.12);color:var(--ink);font:700 15px/1 var(--f);font-variant-numeric:tabular-nums;white-space:nowrap}',
    '#hkRow>.dg-ban{min-width:0;overflow:hidden}',
    '#hgHaptic i{transition:opacity .2s}#hgHaptic:not(.on) i{opacity:.5}',
    '@media (max-height:520px) and (max-aspect-ratio:1/1){#hkEnd{gap:2px}#hkEnd .hkL{font-size:14px}}',
    '@media (max-height:380px) and (min-aspect-ratio:4/3){#hkEnd{gap:2px}#hkEnd .hkL{font-size:13px}#hkEnd .hkR span{font-size:12px}#hkStreak{min-height:36px;padding:0 10px}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ================= 3) haptics ================= */
  let hapOn = ls.get('hg_haptics') !== 'off';
  const hlog = [];   // tests: what reached Telegram
  const TG = G.TG, HF = TG && TG.HapticFeedback;
  const raw = {};
  let lastHap = 0, lastPr = 0, lastGod = G.god;
  const tnow = () => performance.now();
  /* every haptic of the game goes through here: off = silent; two in the same 60 ms = one (the first wins unless the second is stronger) */
  function fire(kind, arg) {
    if (!hapOn || !HF) return false;
    const pr = kind === 'notificationOccurred' || arg === 'heavy' ? 3 : arg === 'medium' || arg === 'rigid' ? 2 : 1;
    const t = tnow(); if (t - lastHap < 60 && pr <= lastPr) return false; lastHap = t; lastPr = pr;   // a stronger one still comes through
    let f = raw[kind];
    if (typeof f !== 'function') {   // an old client: fall back to an impact
      f = raw.impactOccurred; if (typeof f !== 'function') return false;
      kind = 'impactOccurred'; arg = arg === 'error' ? 'heavy' : arg === 'success' ? 'medium' : 'light'; }
    hlog.push(kind + (arg ? ':' + arg : '')); if (hlog.length > 200) hlog.shift();
    try { f.call(HF, arg); } catch (e) {}
    return true;
  }
  if (HF) for (const k of ['impactOccurred', 'notificationOccurred', 'selectionChanged']) {
    raw[k] = HF[k];
    try {
      HF[k] = function (arg) {
        // the core's hero change (‹ › or a swipe on home) is an impact: Telegram's "selection" fits it better
        if (k === 'impactOccurred' && (!G.S || G.S.over) && G.god !== lastGod) { lastGod = G.god; return fire('selectionChanged'); }
        return fire(k, arg);
      };
    } catch (e) {}
  }
  const hap = (kind, arg) => fire(kind, arg);
  function setHap(v) { hapOn = !!v; ls.set('hg_haptics', hapOn ? 'on' : 'off'); label(); if (hapOn) hap('selectionChanged'); }
  /* the Me row, next to Sound (core moves any extra #titleLinks button into #meList; we then place it after #hgSound) */
  const hb = document.createElement('button'); hb.type = 'button'; hb.className = 'ib'; hb.id = 'hgHaptic'; hb.innerHTML = '<i>📳</i><span>Haptics</span>';
  function label() { hb.classList.toggle('on', hapOn); hb.setAttribute('aria-pressed', String(hapOn)); hb.setAttribute('aria-label', hapOn ? 'Haptics on' : 'Haptics off'); }
  label();
  hb.addEventListener('click', () => setHap(!hapOn));
  const links = $('titleLinks'); if (links) links.appendChild(hb);
  const place = () => { const snd = $('hgSound'), ml = $('meList'); if (snd && ml && snd.parentNode === ml) { if (snd.nextSibling !== hb) ml.insertBefore(hb, snd.nextSibling); } else if (ml && hb.parentNode !== ml) ml.appendChild(hb); };
  window.addEventListener('load', () => setTimeout(place, 0));
  if (document.readyState === 'complete') setTimeout(place, 0);
  /* a tab tap */
  if (links) links.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && b !== hb) hap('selectionChanged'); }, true);
  /* a coin: light, at most 4 a second */
  let lastCoin = -1e9;
  G.on('pickup', p => { const S = G.S; if (!S || p !== S.me) return; const t = tnow(); if (t - lastCoin < 250) return; lastCoin = t; hap('impactOccurred', 'light'); });
  /* a bank: success (it comes before the core's own impact, which the 60 ms rule then drops) */
  G.on('bank', p => { const S = G.S; if (S && p === S.me) { hap('notificationOccurred', 'success'); } });
  G.on('title', () => { lastGod = G.god; });
  G.on('start', () => { lastGod = G.god; });

  /* ================= 1) revenge ================= */
  let marks = new Set(), robbedBy = new Map(), bonus = 0, owed = 0, raw0 = 0, cur = null;
  let ledT = -1, prevBest = 0;
  const cap = me => Math.max(0, Math.min(owed, me.bank * 3 - raw0));   // never past banked x 3 (the g3 rule)
  function arm(S) {
    cur = S; marks = new Set(); robbedBy = new Map(); bonus = 0; owed = 0; ledT = -1;
    prevBest = +(ls.get('hg_best') || 0) || 0;
    const me = S && S.me; if (!me) return;
    raw0 = +me.score || 0;
    /* the score as the core and the online module see it: the plain score (raw0) plus the credited revenge bonus.
       A solo round or the host adds to the score (score = old + gain): the bonus already inside is taken out again.
       A client takes the host's number as it is (the host knows nothing of my bonus). */
    try {
      Object.defineProperty(me, 'score', { configurable: true, enumerable: true,
        get() { return raw0 + (cur === S ? cap(me) : 0); },
        set(v) { v = +v || 0; raw0 = S.client ? v : v - (cur === S ? cap(me) : 0); } });
    } catch (e) {}
  }
  G.on('start', arm);
  G.on('rob', (L, H, take) => {
    const S = G.S; if (!S || S !== cur) return; const me = S.me;
    if (H === me && L !== me) { marks.add(L); robbedBy.set(L, (robbedBy.get(L) || 0) + (take || 0)); return; }
    if (L === me && marks.has(H) && take > 0) {
      const b = Math.max(1, Math.ceil(take * REV)), before = cap(me); owed += b; bonus += b;
      const got = cap(me) - before;
      G.toast(got >= b ? '⚔ Revenge +' + b : '⚔ Revenge +' + b + ' · bank it', 1800);
      G.fx({ kind: 'text', x: me.x, y: me.y - 56, s: '⚔ +' + b, c: '#ff6a5a', life: 1.2 });
    }
  });
  /* the ⚔ over a hero that robbed you (world → screen: x*k + ox) */
  G.on('draw', (ctx, k, ox, oy) => {
    const S = G.S; if (!S || S !== cur || S.over || !marks.size) return;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const fs = Math.round(Math.max(13, 16 * Math.min(1.2, k)));
    ctx.font = '800 ' + fs + 'px -apple-system, system-ui, sans-serif';
    for (const p of marks) {
      if (p.inv > S.t) continue;   // a vanished Loki stays vanished
      const r = G.radius(p) * k, sx = p.x * k + ox, sy = p.y * k + oy - r - 34;
      if (sx < -40 || sx > G.W + 40 || sy < -40 || sy > G.H + 40) continue;
      ctx.fillStyle = 'rgba(255,59,48,.9)'; ctx.beginPath(); ctx.arc(sx, sy - fs * 0.35, fs * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText('⚔', sx, sy);
    }
    ctx.restore();
  });
  /* who leads: the last moment I held the top score alone */
  G.on('step', () => { const S = G.S; if (!S || S !== cur || S.over) return; const me = S.me, ms = me.score || 0; if (ms <= 0) return;
    for (const p of S.ps) if (p !== me && (p.score || 0) >= ms) return; ledT = S.t; });

  /* ================= 2) near-miss + the end lines ================= */
  const clock = t => { const left = Math.max(0, Math.ceil((G.ROUND || 150) - t)); return Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); };
  function nearMiss(S, res) {
    const me = S.me, sc = me.score || 0, order = S.ps.slice().sort((a, b) => (b.score || 0) - (a.score || 0) || b.bank - a.bank), r = order.indexOf(me) + 1;
    if (r === 1) { const two = order[1]; if (!two) return ''; const m = sc - (two.score || 0); return m > 0 ? 'Won by ' + m : ''; }
    const up = order[r - 2], gap = (up.score || 0) - sc, close = gap <= Math.max(10, Math.round((up.score || 0) * 0.2));
    const newBest = sc > 0 && sc > prevBest;
    if (gap <= 0) return sc > 0 ? 'Tied with #' + (r - 1) : '';
    if (close) return gap + ' score from #' + (r - 1);
    if (ledT >= 0 && ledT < (G.ROUND || 150) - 0.5) return 'You led until ' + clock(ledT);
    if (!newBest && prevBest > 0 && sc > 0 && prevBest - sc <= Math.max(10, Math.round(prevBest * 0.15))) return (prevBest - sc) + ' from your best';
    if (newBest) return '';   // the core already says "New best!"
    return gap + ' score from #' + (r - 1);
  }
  function mostBy() { let best = null, n = 0; for (const [p, v] of robbedBy) if (v > n) { n = v; best = p; } return best ? { p: best, n } : null; }
  G.on('end', (S, res) => {
    const ex = $('endExtra'); if (!ex || !S || S !== cur) return;
    let box = $('hkEnd'); if (box) box.remove();
    box = document.createElement('div'); box.id = 'hkEnd';
    const nm = nearMiss(S, res);
    if (nm) { const l = document.createElement('div'); l.className = 'hkL' + (/^Won|^You led/.test(nm) ? ' g' : ''); l.textContent = nm; box.appendChild(l); }
    const mb = mostBy();
    if (mb) {
      const p = mb.p, row = document.createElement('div'); row.className = 'hkR';
      const sp = document.createElement('span'); sp.innerHTML = '<b>⚔</b> Robbed most by ' + esc((p.flag ? p.flag + ' ' : '') + p.name) + (p.bot ? ' · bot' : '');
      row.appendChild(sp);
      if (S.online && !p.bot && !p.tag && G.online && typeof G.online.play === 'function') {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'sec'; b.id = 'hkRevenge'; b.textContent = 'Revenge';
        b.addEventListener('click', revenge); row.appendChild(b);
      }
      box.appendChild(row);
    }
    if (box.firstChild) ex.appendChild(box);
    hook.last = { near: nm, most: mb ? { name: mb.p.name, n: mb.n, bot: !!mb.p.bot } : null };
    streakBump();
  });
  G.on('start', () => { const b = $('hkEnd'); if (b) b.remove(); });
  /* Revenge: the friend room of this round (the robber played in it), then its invite link */
  let revT = 0;
  function revenge() {
    const O = G.online; if (!O) return;
    const end = $('end'), title = $('title'); if (end) end.classList.remove('on'); if (title) title.classList.add('on');
    const code = typeof O.againRoom === 'function' ? O.againRoom() : '';
    try { O.play(code || undefined); } catch (e) { G.showErr('hook: ' + e.message); return; }
    clearInterval(revT); let n = 0;
    revT = setInterval(() => {
      if (O.room && O.phase === 'wait') { clearInterval(revT); try { O.invite(); } catch (e) {} return; }
      if (++n > 60 || O.phase === 'err' || O.phase === 'off') clearInterval(revT);
    }, 250);
  }

  /* ================= 4) the streak ================= */
  const dayNo = d => { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };   // the local calendar day
  function readStreak() { try { const o = JSON.parse(ls.get('hg_streak') || 'null'); if (o && isFinite(o.d) && isFinite(o.n)) return { d: o.d | 0, n: Math.max(0, o.n | 0) }; } catch (e) {} return { d: 0, n: 0 }; }
  function streak() { const o = readStreak(), t = hook.day(); return t - o.d <= 1 && t >= o.d ? o.n : 0; }   // alive while today or yesterday was played
  function streakBump() { const o = readStreak(), t = hook.day(); if (o.d === t) return; o.n = t - o.d === 1 ? o.n + 1 : 1; o.d = t; ls.set('hg_streak', JSON.stringify(o)); chip(); }
  function chip() {
    const n = streak(), box = $('titleExtra'); let c = $('hkStreak');
    if (n < 2 || !box) { if (c) c.remove(); const row = $('hkRow'); if (row) { const b = $('dgBanner'); if (b) row.parentNode.insertBefore(b, row); row.remove(); } return; }
    if (!c) { c = document.createElement('div'); c.id = 'hkStreak'; c.setAttribute('role', 'img'); }
    c.textContent = '🔥 ' + n; c.setAttribute('aria-label', n + ' days in a row');
    let row = $('hkRow'); const ban = $('dgBanner');
    if (!row) { row = document.createElement('div'); row.id = 'hkRow'; if (ban && ban.parentNode === box) box.insertBefore(row, ban); else box.appendChild(row); }
    if (ban && ban.parentNode !== row) row.appendChild(ban);
    if (c.parentNode !== row) row.appendChild(c);
  }
  G.on('title', () => setTimeout(chip, 0));
  window.addEventListener('load', () => setTimeout(chip, 50));

  const hook = G.hook = {
    get marks() { return [...marks].map(p => p.id); }, get robbedBy() { const o = {}; for (const [p, v] of robbedBy) o[p.id] = v; return o; },
    get bonus() { return bonus; }, get pending() { const S = G.S; return S && S === cur ? owed - cap(S.me) : 0; },
    nearMiss: () => (G.S ? nearMiss(G.S) : ''), streak, chip, get haptics() { return hapOn; }, set haptics(v) { setHap(v); }, hlog,
    day: () => dayNo(), last: null
  };
})();
