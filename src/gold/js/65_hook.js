/* 65_hook.js — "the hook" (v7): small, true reasons to play one more round. Client side only; no server change.
   1) Revenge: a hero who robs you gets a red ⚔ over its head (for you) until you have robbed it back. Solo, robbing it back adds a bonus
      to your SCORE only: half of each take, at most half of what that hero took from you; gold is never created (G.total() === minted).
      The bonus is credited within the server's rule score <= banked x 3 (g3); the rest waits for your next bank and the toast says so
      ("⚔ Revenge +N when you bank"); the end screen says what came in ("⚔ Revenge +X · +Y unbanked"). Online there is no bonus (the host's
      numbers are every phone's truth), only the mark and the end line. The first robbery of a session explains the mark.
      The end screen: "⚔ <flag> <name> robbed you most" and, online when that hero is a real player in a room of friends (opened by a link,
      or a room whose invite you sent), a Revenge .sec button: back to that room (G.online.play(code)) and its invite link, in the tap.
   2) Near-miss: one short true line ("12 score from #2", "You led with 0:08 left", "Won by 30", "8 from your best"), or none.
   3) Haptics (Telegram.WebApp.HapticFeedback): light on a coin (at most 4 a second), success on a bank, heavy on being robbed (the core),
      selectionChanged on a hero change and on a tab tap. A Haptics row (On / Off) in Me next to Sound, only where HapticFeedback exists
      (localStorage hg_haptics, default on); off silences every haptic of the game (the Telegram methods are wrapped; G.hook.wrapped).
   4) Streak: consecutive local days with a finished round (localStorage hg_streak {d, n}); a "🔥 N" chip beside the day-god chip on home
      when N >= 2; a tap says "N days in a row". Online the chip shows the server's UTC days instead (66_golden.js calls
      G.hook.setServer(days, {claimed}) from hg_streak; the tap then says "(UTC)" and the 7-day gift, a 🎁 badge at 6+ days while it is
      unclaimed). Offline (setServer(null)) it keeps the last server answer (localStorage hg_streak_srv {d: UTC day, n}, +1 for a round on
      a later UTC day) while it is from today or yesterday, and the local count otherwise. G.hook.row() = the day-god row #hkRow.
   Test hooks: G.hook = { marks, robbedBy, bonus, pending, nearMiss, streak, haptics, hlog, wrapped, friendRooms, day, last } */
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
    '#hkEnd .hkR{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 10px;max-width:100%;min-width:0}',
    '#hkEnd .hkR span{font:500 13px/1.25 var(--f);color:var(--muted);text-align:center;overflow-wrap:anywhere;min-width:0;max-width:100%}',
    '#hkEnd .hkR span b{color:var(--red);font-weight:700}',
    '#hkEnd .sec{width:auto;flex:none;min-height:44px;padding:0 16px;font:600 15px var(--f)}',
    '#hkRow{display:flex;align-items:center;justify-content:center;gap:8px;max-width:100%;min-width:0}',
    '#hkStreak{display:inline-flex;border:0;cursor:pointer;align-items:center;gap:4px;min-height:44px;padding:0 14px;border-radius:999px;flex:none;background:var(--glass);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);',
    '  box-shadow:inset 0 0 0 .5px rgba(255,255,255,.12);color:var(--ink);font:700 15px/1 var(--f);font-variant-numeric:tabular-nums;white-space:nowrap}',
    '#hkRow>.dg-ban{min-width:0;overflow:hidden}',
    '#hgHaptic i{transition:opacity .2s}#hgHaptic:not(.on) i{opacity:.5}',
    '#meList>#hgHaptic::after{content:none}#hgHaptic .hkSw{margin-left:auto;font:600 15px var(--f);font-style:normal;color:var(--dim)}#hgHaptic.on .hkSw{color:var(--gold)}',
    '#hkEnd .hkL.r{font-size:13px;color:var(--muted)}',
    '@media (max-height:520px) and (max-aspect-ratio:1/1){#hkEnd{gap:2px}#hkEnd .hkL{font-size:14px}}',
    '@media (max-height:380px) and (min-aspect-ratio:4/3){#hkEnd{gap:2px}#hkEnd .hkL{font-size:13px}#hkEnd .hkR span{font-size:12px}#hkStreak{min-height:36px;padding:0 10px}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ================= 3) haptics ================= */
  let hapOn = ls.get('hg_haptics') !== 'off';
  const hlog = [];   // tests: what reached Telegram
  const TG = G.TG, HF = TG && TG.HapticFeedback;
  const raw = {};
  let lastHap = 0, lastPr = 0, lastGod = G.god, medQ = false, notifN = 0;
  const tnow = () => performance.now();
  /* every haptic of the game goes through here: off = silent; two in the same 60 ms = one (the first wins unless the second is stronger) */
  function fire(kind, arg) {
    if (kind === 'notificationOccurred') notifN++;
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
  /* an online client's bank: 90_online calls the medium impact just before emitting 'bank' (success); a medium impact waits one
     microtask and is dropped when a notification came in the same tick */
  let wrapped = !!HF;
  if (HF) for (const k of ['impactOccurred', 'notificationOccurred', 'selectionChanged']) {
    raw[k] = HF[k];
    const w = function (arg) {
      // the core's hero change (‹ › or a swipe on home) is an impact: Telegram's "selection" fits it better
      if (k === 'impactOccurred' && (!G.S || G.S.over) && G.god !== lastGod) { lastGod = G.god; return fire('selectionChanged'); }
      if (k === 'impactOccurred' && arg === 'medium' && G.S && G.S.client && !G.S.over) {
        if (medQ) return false; medQ = true; const n0 = notifN;
        Promise.resolve().then(() => { medQ = false; if (notifN === n0) fire(k, arg); }); return true; }
      return fire(k, arg);
    };
    try { HF[k] = w; } catch (e) {}
    if (HF[k] !== w) { try { Object.defineProperty(HF, k, { value: w, configurable: true, writable: true }); } catch (e) {} }
    if (HF[k] !== w) wrapped = false;   // a frozen object: Haptics off then silences this module only (G.hook.wrapped tells)
  }
  const hap = (kind, arg) => fire(kind, arg);
  function setHap(v, quiet) { hapOn = !!v; ls.set('hg_haptics', hapOn ? 'on' : 'off'); label(); if (hapOn) hap('selectionChanged'); if (!quiet) G.toast(hapOn ? '📳 Haptics on' : 'Haptics off', 1400); }
  /* the Me row, next to Sound (core moves any extra #titleLinks button into #meList; we then place it after #hgSound) */
  const hb = document.createElement('button'); hb.type = 'button'; hb.className = 'ib'; hb.id = 'hgHaptic'; hb.innerHTML = '<i>📳</i><span>Haptics</span><em class="hkSw"></em>';
  function label() { hb.classList.toggle('on', hapOn); hb.querySelector('.hkSw').textContent = hapOn ? 'On' : 'Off'; hb.setAttribute('aria-pressed', String(hapOn)); hb.setAttribute('aria-label', hapOn ? 'Haptics on' : 'Haptics off'); }
  label();
  hb.addEventListener('click', () => setHap(!hapOn));
  const links = $('titleLinks'); if (links && HF) links.appendChild(hb);   // no HapticFeedback (a plain browser): no row
  const place = () => { if (!HF) return; const snd = $('hgSound'), ml = $('meList'); if (snd && ml && snd.parentNode === ml) { if (snd.nextSibling !== hb) ml.insertBefore(hb, snd.nextSibling); } else if (ml && hb.parentNode !== ml) ml.appendChild(hb); };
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
  /* Solo only for the score: online the host's numbers are the truth for every phone, so a bonus only one phone knows would show two
     different rankings (two "You won"). Online the ⚔ mark and the end line stay, with no score.
     Per robber: what it took from you, half of it back as score at most (owed); paid out of what you take back (half of each take),
     and the mark goes once it is paid. Credited within the server's rule score <= banked x 3 (g3); the rest waits for your next bank
     and the toast says so. */
  let marks = new Set(), robbedBy = new Map(), owedBy = new Map(), bonus = 0, pend = 0, cur = null, solo = true, told = false;
  let ledT = -1, ledDur = 0, prevBest = 0;
  const room = me => Math.max(0, me.bank * 3 - (me.score || 0));
  function credit(me) { const c = Math.min(pend, room(me)); if (c > 0) { me.score = (me.score || 0) + c; pend -= c; bonus += c; } return c; }
  function arm(S) {
    cur = S; marks = new Set(); robbedBy = new Map(); owedBy = new Map(); bonus = 0; pend = 0; ledT = -1; ledDur = 0;
    solo = !!(S && !S.online);
    prevBest = +(ls.get('hg_best') || 0) || 0;
  }
  G.on('start', arm);
  G.on('rob', (L, H, take) => {
    const S = G.S; if (!S || S !== cur || S.over) return; const me = S.me;
    if (H === me && L !== me) {
      marks.add(L); robbedBy.set(L, (robbedBy.get(L) || 0) + (take || 0));
      owedBy.set(L, (owedBy.get(L) || 0) + Math.max(1, Math.ceil((take || 0) * REV)));
      if (!told) { told = true; const msg = solo ? '⚔ Rob it back for bonus score' : '⚔ marks who robbed you';
        setTimeout(() => { if (G.S === S && !S.over) G.toast(msg, 2000); }, 1400); }
      return;
    }
    if (L === me && marks.has(H) && take > 0) {
      const left = owedBy.get(H) || 0, b = Math.min(left, Math.max(1, Math.ceil(take * REV)));
      owedBy.set(H, left - b); if (left - b <= 0) marks.delete(H);   // paid back: the mark goes
      if (!solo || b <= 0) return;
      pend += b; const c = credit(me), w = pend;
      G.toast(w > 0 ? (c > 0 ? '⚔ Revenge +' + c + ' · +' + w + ' when you bank' : '⚔ Revenge +' + w + ' when you bank') : '⚔ Revenge +' + c, 2000);
      G.fx({ kind: 'text', x: me.x, y: me.y - 56, s: '⚔ +' + b, c: '#ff6a5a', life: 1.2 });
    }
  });
  /* a bank makes room under banked x 3: the waiting bonus goes in (the core already added the bank's own score) */
  G.on('bank', p => { const S = G.S; if (!S || S !== cur || p !== S.me || !pend) return; const c = credit(p);
    if (c > 0) G.fx({ kind: 'text', x: p.x, y: p.y - 70, s: '⚔ +' + c, c: '#ff6a5a', life: 1.4 }); });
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
  /* who leads: the last moment I held the top score alone, and for how long in all */
  let lastT = 0;
  G.on('step', () => { const S = G.S; if (!S || S !== cur || S.over) return; const me = S.me, ms = me.score || 0, dt = Math.max(0, S.t - lastT); lastT = S.t; if (ms <= 0) return;
    for (const p of S.ps) if (p !== me && (p.score || 0) >= ms) return; if (ledT >= 0) ledDur += dt; ledT = S.t; });
  G.on('start', S => { lastT = S ? S.t || 0 : 0; });

  /* ================= 2) near-miss + the end lines ================= */
  const left = t => { const l = Math.max(0, Math.floor((G.ROUND || 150) - t)); return Math.floor(l / 60) + ':' + String(l % 60).padStart(2, '0'); };   // floor, as the HUD
  /* the most motivating TRUE line, or nothing: a win margin, a tie, a close gap, a lead you held, a near best. Never a far gap. */
  function nearMiss(S) {
    const me = S.me, sc = me.score || 0, order = S.ps.slice().sort((a, b) => (b.score || 0) - (a.score || 0) || b.bank - a.bank), r = order.indexOf(me) + 1;
    if (r === 1) { const two = order[1]; if (!two) return ''; const m = sc - (two.score || 0); return m > 0 ? 'Won by ' + m : ''; }
    const up = order[r - 2], gap = (up.score || 0) - sc, close = gap <= Math.max(10, Math.round((up.score || 0) * 0.2));
    const newBest = sc > 0 && sc > prevBest;
    if (gap <= 0) return sc > 0 ? 'Tied with #' + (r - 1) : '';
    if (close) return gap + ' score from #' + (r - 1);
    if (ledT >= 0 && ledDur >= 3 && ledT < (G.ROUND || 150) - 0.5) return 'You led with ' + left(ledT) + ' left';
    if (!newBest && prevBest > 0 && sc > 0 && prevBest - sc <= Math.max(10, Math.round(prevBest * 0.15))) return (prevBest - sc) + ' from your best';
    return '';   // a new best: the core already says "New best!"; a far gap: nothing
  }
  function mostBy() { let best = null, n = 0; for (const [p, v] of robbedBy) if (v > n) { n = v; best = p; } return best ? { p: best, n } : null; }
  const online = () => !!(G.online && typeof G.online.play === 'function' && G.net && G.net.on && G.TG);
  G.on('end', (S) => {
    const ex = $('endExtra'); if (!ex || !S || S !== cur) return;
    let box = $('hkEnd'); if (box) box.remove();
    box = document.createElement('div'); box.id = 'hkEnd';
    const line = (t, c) => { const l = document.createElement('div'); l.className = 'hkL' + (c ? ' ' + c : ''); l.textContent = t; box.appendChild(l); };
    const nm = nearMiss(S);
    if (nm) line(nm, /^Won|^You led/.test(nm) ? 'g' : '');
    if (solo && (bonus || pend)) line('⚔ Revenge +' + bonus + (pend ? ' · +' + pend + ' unbanked' : ''), 'r');
    const mb = mostBy(); let btn = false;
    if (mb) {
      const p = mb.p, row = document.createElement('div'); row.className = 'hkR';
      const sp = document.createElement('span'); sp.innerHTML = '<b>⚔</b> ' + esc((p.flag ? p.flag + ' ' : '') + p.name) + (S.online && p.bot ? ' (bot)' : '') + ' robbed you most';
      row.appendChild(sp);
      /* Revenge only where it can reach the robber: a real player in a room of friends (opened by a link, or one you sent the link of) */
      const code = G.online && typeof G.online.againRoom === 'function' ? G.online.againRoom() : '';
      if (S.online && !p.bot && !p.tag && code && friendRooms.has(code) && online()) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'sec'; b.id = 'hkRevenge'; b.textContent = 'Revenge';
        b.addEventListener('click', () => revenge(code)); row.appendChild(b); btn = true;
      }
      box.appendChild(row);
    }
    if (box.firstChild) ex.appendChild(box);
    hook.last = { near: nm, most: mb ? { name: mb.p.name, n: mb.n, bot: !!mb.p.bot } : null, revenge: solo ? { got: bonus, unbanked: pend } : null, button: btn };
    streakBump();
  });
  G.on('start', () => { const b = $('hkEnd'); if (b) b.remove(); });
  /* rooms of friends: the room of the link this app was opened with, and any room whose invite link you sent */
  const friendRooms = new Set();
  try { const u = G.TG && G.TG.initDataUnsafe; let sp = (u && u.start_param) || ''; if (!sp) sp = new URLSearchParams(location.search).get('tgWebAppStartParam') || '';
    const m = /^room_([a-z0-9]{4,10})$/i.exec(String(sp)); if (m) friendRooms.add(m[1].toLowerCase()); } catch (e) {}
  document.addEventListener('click', e => { const t = e.target && e.target.closest && e.target.closest('#onInvite'); if (t && G.online && G.online.room) friendRooms.add(G.online.room); }, true);
  /* Revenge: back to that room and its invite link, both inside the tap (a share sheet needs the user's tap) */
  let revT = 0;
  function revenge(code) {
    const O = G.online; if (!O || !online()) return;
    const end = $('end'), title = $('title'); if (end) end.classList.remove('on'); if (title) title.classList.add('on');
    try { O.play(code); } catch (e) { G.showErr('hook: ' + e.message); return; }
    clearInterval(revT);
    if (O.room && O.phase === 'wait') { try { O.invite(); } catch (e) {} return; }
    let n = 0;   // the profile gate or a slow join: the invite when the room is there (a fallback; Telegram may still open it)
    revT = setInterval(() => {
      if (O.room && O.phase === 'wait') { clearInterval(revT); try { O.invite(); } catch (e) {} return; }
      if (++n > 60 || O.phase === 'err' || O.phase === 'off') clearInterval(revT);
    }, 250);
  }

  /* ================= 4) the streak ================= */
  const dayNo = d => { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };   // the local calendar day
  function readStreak() { try { const o = JSON.parse(ls.get('hg_streak') || 'null'); if (o && isFinite(o.d) && isFinite(o.n)) return { d: o.d | 0, n: Math.max(0, o.n | 0) }; } catch (e) {} return { d: 0, n: 0 }; }
  /* online: the server's days (66_golden: hg_streak, UTC days) and its gift state; offline: the last server answer (kept with its UTC
     day, plus one when a round finished on a later UTC day), and the pure local count only when the server never answered */
  let srv = null, gift = null;
  const utcDay = () => Math.floor(Date.now() / 864e5);
  function readSnap() { try { const o = JSON.parse(ls.get('hg_streak_srv') || 'null'); if (o && isFinite(o.d) && isFinite(o.n)) return { d: o.d | 0, n: Math.max(0, o.n | 0) }; } catch (e) {} return null; }
  function streak() {
    if (srv != null) return srv;
    const s = readSnap(), t = utcDay();
    if (s && t - s.d <= 1 && t >= s.d) { const u = +(ls.get('hg_streak_u') || 0) || 0; return s.n + (t > s.d && u === t ? 1 : 0); }
    const o = readStreak(), d = hook.day(); return d - o.d <= 1 && d >= o.d ? o.n : 0;   // alive while today or yesterday was played
  }
  function setServer(n, g) {
    const v = n == null || !isFinite(n) ? null : Math.max(0, n | 0);
    if (v != null) ls.set('hg_streak_srv', JSON.stringify({ d: utcDay(), n: v }));
    const gv = g && typeof g === 'object' ? { claimed: !!g.claimed } : (v == null ? gift : null);
    if (v === srv && JSON.stringify(gv) === JSON.stringify(gift)) return; srv = v; gift = gv; chip();
  }
  function streakBump() { ls.set('hg_streak_u', String(utcDay())); const o = readStreak(), t = hook.day(); if (o.d === t) { chip(); return; } o.n = t - o.d === 1 ? o.n + 1 : 1; o.d = t; ls.set('hg_streak', JSON.stringify(o)); chip(); }
  /* the day-god row (#hkRow): the day-god chip, the 🔥 chip, 66_golden's Golden Hero chip; it exists while one of the two others does */
  function row() {
    const box = $('titleExtra'); if (!box) return null;
    let r = $('hkRow'); const ban = $('dgBanner');
    if (!r) { r = document.createElement('div'); r.id = 'hkRow'; if (ban && ban.parentNode === box) box.insertBefore(r, ban); else box.appendChild(r); }
    if (ban && ban.parentNode !== r) r.insertBefore(ban, r.firstChild);
    return r;
  }
  function chip() {
    const n = streak(), box = $('titleExtra'); let c = $('hkStreak');
    if (n < 2 || !box) {
      if (c) c.remove(); const r = $('hkRow');
      if (r && !r.querySelector('#gdChip')) { const b = $('dgBanner'); if (b) r.parentNode.insertBefore(b, r); r.remove(); }
      return;
    }
    if (!c) { c = document.createElement('button'); c.type = 'button'; c.id = 'hkStreak';
      c.addEventListener('click', () => { const k = streak(); hap('selectionChanged');
        const tail = gift && !gift.claimed ? (k >= 7 ? ' · 🎁 gift ready in the shop' : ' · 🎁 gift at 7') : ' · play daily to keep it';
        G.toast('🔥 ' + k + (srv != null ? ' days in a row (UTC)' : ' days in a row') + tail, 2400); }); }
    const badge = !!(gift && !gift.claimed && n >= 6);
    c.textContent = '🔥 ' + n + (badge ? ' 🎁' : ''); c.setAttribute('aria-label', n + ' days in a row' + (badge ? ', a gift at 7' : ''));
    const r = row(); const g = $('gdChip');
    if (c.parentNode !== r) { if (g && g.parentNode === r) r.insertBefore(c, g); else r.appendChild(c); }
  }
  G.on('title', () => setTimeout(chip, 0));
  window.addEventListener('load', () => setTimeout(chip, 50));

  const hook = G.hook = {
    get marks() { return [...marks].map(p => p.id); }, get robbedBy() { const o = {}; for (const [p, v] of robbedBy) o[p.id] = v; return o; },
    get bonus() { return bonus; }, get pending() { return pend; }, friendRooms,
    nearMiss: () => (G.S ? nearMiss(G.S) : ''), streak, chip, row, setServer, get haptics() { return hapOn; }, set haptics(v) { setHap(v, true); }, hlog, wrapped,
    day: () => dayNo(), last: null
  };
})();
