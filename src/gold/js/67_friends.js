/* FLEECE — Friends (67_friends.js; backend/holdor_g6.sql). The owner (2026-12-03): "add friends so I can invite, keep it simple;
   also show whether a player is active".
   - Where: the 🌐 Online page (#onlineScr, core) is the social page. Under PLAY ONLINE: a "Friends" header with "＋ Add friends"
     (.sec, compact) and the list (.list, its own scroll): an avatar disc in the friend's last god's colour with his sign, flag +
     name, a status dot and word: green "Online", gold "Playing", grey "2 h ago" / "3 d ago" / "Away". Online first (the
     server's order). Empty: "No friends yet" + Add. Outside Telegram: "Open in Telegram" (nothing is sent). No connection: "Offline".
     PLAY ONLINE stays the page's one .pri. Short upright windows shrink the page picture and hide its tag line; a low landscape
     window puts the friends in a right column (a grid on #onlineScr while this module's class `frOn` is set). The page never
     scrolls: only the list does, and nothing sits under the tab bar.
   - Add friends: the player's code (hg_friend_code, fetched when the page opens; the button waits while it loads) in the link
     https://t.me/HoldorTDBot/play?startapp=f_<code>, opened in Telegram's share sheet (openTelegramLink of t.me/share/url);
     without openTelegramLink the link is copied. A player without a profile is sent to the profile sheet first.
     A long press on the button takes a new code (hg_friend_code renew; at most once per 10 min): every old link stops working.
   - The link: Telegram start_param 'f_<code>' (or ?tgWebAppStartParam=) is kept in localStorage until the server answers (a new
     player who closes the app before making a profile keeps it). Once logged in, the app asks whose code it is (hg_friend_add
     peek) and shows the invite in #frSheet: the inviter's avatar and name, "Invites you", ADD FRIEND (.pri) and ✕. ADD adds
     both sides (after the profile sheet if there is no profile yet) and toasts "🤝 <name> added"; ✕ drops it. Already
     friends: "Already friends", no sheet. A link to oneself says nothing; a bad or dead code says "Invite link not valid".
     90_online.js and 65_hook.js read only 'room_<code>', so the two never collide.
   - A friend's sheet #frSheet (a tap on a row; a long press too): the avatar, the status, this week's best (server data), and for
     an Online friend PLAY TOGETHER (.pri): G.online.play(<new room code>) and G.online.invite(), so the share sheet opens with
     the room link; the hint says the truth: the player picks the friend in Telegram (an app cannot message him). A Playing
     friend is in a round: "In a round now", no button (a room would not wait for him). "Remove friend" asks again ("Tap again
     to remove", 3 s) and then calls hg_friend_remove with the friendship's opaque fid (the server then refuses his re-add with
     the old link). The sheet covers the tab bar (nothing of it can be tapped through), ✕ closes it.
   - Refresh: hg_friends when the Online page opens and every 30 s while it is open (and the app is visible and active).
   - Heartbeat: hg_seen(token, playing) every 60 s while the app is visible, active (Telegram's isActive: a minimised Mini App
     is not "Online") and logged in, at login, when the app comes back, and when a round starts or ends (playing = a round is
     running; at most one call per 12 s; the server throttles too).
   - Never a Telegram id: rows carry fid, name, country / flag, god, status, ago_min, best_week. Names are set with textContent.
   - G.friends = { state, list(), refresh(), beat(), code(), renew(), add(code), remove(fid), together(fid), open(fid), close(),
     shareUrl(), status(f), invite(), pending(), REFRESH_MS, BEAT_MS } (window.HG_FRIENDS_MS / HG_SEEN_MS override the periods for tests). */
(function () {
  const G = window.G; if (!G || !G.on) return;
  const $ = id => document.getElementById(id);
  const TAU = Math.PI * 2, BOT = 'https://t.me/HoldorTDBot/play';
  const REFRESH_MS = +window.HG_FRIENDS_MS || 30000, BEAT_MS = +window.HG_SEEN_MS || 60000, BEAT_MIN = Math.min(12000, BEAT_MS);   // the floor between two beats (a round start or end beats at once, within it)
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const net = () => G.net || null;
  const inTG = () => !!(G.TG && typeof G.TG.initData === 'string' && G.TG.initData);
  const on = () => !!(net() && net().on && inTG());
  const hasProfile = () => !!(G.profile && G.profile.name && G.profile.country);
  const flagOf = f => { let s = ''; try { if (f.country && typeof G.flag === 'function') s = G.flag(f.country) || ''; } catch (e) {} return s || (typeof f.flag === 'string' && f.flag.length <= 8 ? f.flag : ''); };
  const clean = s => [...String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').trim()].slice(0, 20).join('') || 'Player';
  const okFid = s => /^[0-9a-f-]{36}$/i.test(String(s || ''));
  const toast = (t, ms) => { try { G.toast(t, ms || 2200); } catch (e) {} };
  const hap = k => { try { G.haptic && G.haptic(k); } catch (e) {} };
  const rpc = (n, a) => (net() && typeof net().rpc === 'function' ? net().rpc(n, a) : Promise.resolve(null));

  const st = { friends: null, code: '', loading: false, err: '', calls: 0, beats: 0, lastBeat: 0, lastPlay: null, added: [], sheet: null, invite: null };

  /* ================= styles ================= */
  const css = el('style'); css.id = 'frCss';
  css.textContent = [
    '#onlineScr>*{flex-shrink:0}',
    '#frBox{width:min(100%,520px);display:flex;flex-direction:column;gap:8px;min-height:96px;flex:0 1 auto}',
    '#onlineScr>#frBox{flex-shrink:1}',
    '#frHead{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;flex:none}',
    '#frHead b{font:600 17px var(--f);letter-spacing:-.01em}#frHead b small{font:500 13px var(--f);color:var(--muted);margin-left:6px}',
    '#frAdd{width:auto;min-height:44px;padding:0 16px;border-radius:999px;font:600 15px var(--f);white-space:nowrap;flex:none}#frAdd[hidden]{display:none}',
    '#frList{flex:0 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain}#frList[hidden]{display:none}',
    '#frList>.frR{gap:12px;cursor:pointer;min-height:52px;padding-top:6px;padding-bottom:6px;transition:background .15s}#frList>.frR:active{background:var(--fill2)}',
    '#frList>.frR+.frR::before{left:64px}',
    '.frAv{width:36px;height:36px;flex:none;border-radius:50%}',
    '.frN{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:500 16px var(--f)}',
    '.frS{flex:none;display:inline-flex;align-items:center;gap:6px;font:500 13px var(--f);color:var(--muted);font-variant-numeric:tabular-nums}',
    '.frS::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--dim)}',
    '.frS.online{color:var(--green)}.frS.online::before{background:var(--green);box-shadow:0 0 0 3px rgba(48,209,88,.18)}',
    '.frS.playing{color:var(--gold)}.frS.playing::before{background:var(--gold);box-shadow:0 0 0 3px rgba(245,196,81,.18)}',
    '#frNote{font:400 15px var(--f);color:var(--muted);text-align:center;padding:6px 0;flex:none}#frNote[hidden]{display:none}',
    /* a short upright window: a smaller picture, no tag line, room above the tab bar's raised disc */
    '@media (orientation:portrait) and (max-height:700px){#onlineScr.frOn #onCv{width:min(30vw,15vh,120px);height:min(30vw,15vh,120px)}}',
    '@media (orientation:portrait) and (max-height:600px){#onlineScr.frOn .onTag{display:none}#onlineScr.frOn{padding-bottom:calc(92px + env(safe-area-inset-bottom))}#onlineScr.frOn{gap:10px}}',
    /* a low landscape window: PLAY ONLINE left, the friends right */
    '@media (orientation:landscape) and (max-height:540px){#onlineScr.on.frOn{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto auto;',
    'grid-template-areas:"h h" "cv fr" "tag fr" "play fr" "note fr";column-gap:24px;row-gap:8px;align-content:stretch;justify-items:center}',
    '#onlineScr.frOn>.sheetH{grid-area:h;justify-self:stretch;width:100%}#onlineScr.frOn>#onCv{grid-area:cv;margin:0;align-self:center;width:min(22vh,120px);height:min(22vh,120px)}',
    '#onlineScr.frOn>.onTag{grid-area:tag}#onlineScr.frOn>#onPlay{grid-area:play;margin:0;width:min(100%,360px)}#onlineScr.frOn>#onNote{grid-area:note;margin:0}',
    '#onlineScr.frOn>#frBox{grid-area:fr;margin:0;min-height:0;width:100%;max-width:440px;align-self:stretch}',
    '#onlineScr.on.frOn{padding-bottom:calc(98px + env(safe-area-inset-bottom))}}',   /* the tab bar's raised disc can sit under the right column */
    /* the friend's sheet */
    '#frSheet{z-index:29;justify-content:flex-start;padding-bottom:calc(16px + env(safe-area-inset-bottom))}#frSheet.inv #frGo{margin-bottom:auto}#frAdd:disabled{opacity:.55}#frSheet>.sheetH{width:min(100%,520px);margin-top:0!important}#frSheet .sheetH h2{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:24px}',
    '#frBig{width:96px;height:96px;border-radius:50%;margin-top:auto}',
    '#frSt{font:600 15px var(--f)}#frBest{font:500 15px var(--f);color:var(--muted)}#frBest[hidden],#frGo[hidden],#frHint[hidden],#frRm[hidden]{display:none}',
    '#frRm{color:var(--red);margin-bottom:auto;width:min(100%,360px)}#frRm.arm{background:rgba(255,69,58,.18)}',
    '@media (orientation:landscape) and (max-height:540px){#frBig{width:64px;height:64px}#frSheet{gap:8px}}',
    '@media (prefers-reduced-motion:reduce){#frList>.frR{transition:none}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ================= the list on the Online page ================= */
  const scr = $('onlineScr');
  const box = el('div'); box.id = 'frBox';
  const head = el('div'); head.id = 'frHead';
  const hT = el('b', null, 'Friends'), hN = el('small');
  hT.appendChild(hN);
  const bAdd = el('button', 'sec', '＋ Add friends'); bAdd.id = 'frAdd'; bAdd.type = 'button';
  head.append(hT, bAdd);
  const note = el('div', null, ''); note.id = 'frNote';
  const list = el('div', 'list'); list.id = 'frList';
  box.append(head, note, list);
  if (scr) { scr.appendChild(box); scr.classList.add('frOn'); }

  const STATUS = { online: 'Online', playing: 'Playing' };
  const status = f => {
    if (STATUS[f.status]) return STATUS[f.status];
    const m = f.ago_min; if (m == null || !isFinite(m)) return 'Away';
    if (m < 1) return 'Just now'; if (m < 60) return Math.round(m) + ' min ago';
    if (m < 1440) return Math.max(1, Math.round(m / 60)) + ' h ago';
    return Math.max(1, Math.round(m / 1440)) + ' d ago';
  };
  const RANK = { online: 0, playing: 1, today: 2, week: 3, away: 4 };
  const sortF = a => a.slice().sort((x, y) => (RANK[x.status] ?? 5) - (RANK[y.status] ?? 5) || (x.ago_min ?? 1e9) - (y.ago_min ?? 1e9) || String(x.name).localeCompare(String(y.name)));

  /* an avatar: a disc in the god's colour with his sign; no god yet: a grey disc with the name's first letter */
  function avatar(cv, f, css) {
    const d = Math.max(2, Math.min(3, window.devicePixelRatio || 1)), s = css * d; cv.width = s; cv.height = s;
    const c = cv.getContext('2d'), g = f.god && G.GODS && G.GODS[f.god] ? f.god : null;
    c.clearRect(0, 0, s, s);
    c.fillStyle = g ? G.GODS[g].c : '#3a3a3c'; c.beginPath(); c.arc(s / 2, s / 2, s / 2 - d, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(245,196,81,.85)'; c.lineWidth = 1.5 * d; c.stroke();
    if (g) { try { G.sym(c, g, s / 2, s / 2, s * 0.5); } catch (e) {} }
    else { c.fillStyle = '#ebebf5'; c.font = '700 ' + Math.round(s * 0.42) + 'px -apple-system, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText([...clean(f.name)][0].toUpperCase(), s / 2, s / 2 + d); }
  }

  function paint() {
    const tg = inTG(), fs = st.friends;
    list.textContent = ''; hN.textContent = '';
    if (!tg) { note.textContent = 'Open in Telegram'; note.hidden = false; list.hidden = true; bAdd.hidden = true; return; }
    bAdd.hidden = false; paintAdd();
    if (!fs) { note.textContent = st.loading ? '…' : (on() ? '…' : 'Offline'); note.hidden = false; list.hidden = true; return; }
    if (!fs.length) { note.textContent = 'No friends yet'; note.hidden = false; list.hidden = true; return; }
    note.hidden = true; list.hidden = false;
    const n = fs.filter(f => f.status === 'online' || f.status === 'playing').length;
    hN.textContent = n + ' online';
    for (const f of fs) {
      const r = el('div', 'frR'); r.dataset.fid = f.fid; r.setAttribute('role', 'button'); r.tabIndex = 0;
      const cv = el('canvas', 'frAv'); avatar(cv, f, 36);
      const fl = flagOf(f), nm = el('span', 'frN', (fl ? fl + ' ' : '') + clean(f.name));
      const s = el('span', 'frS ' + (STATUS[f.status] ? f.status : 'off'), status(f));
      r.append(cv, nm, s); list.appendChild(r);
    }
  }

  /* ================= the server ================= */
  let refreshP = null, lastDone = 0;
  function refresh(soft) {
    if (soft && Date.now() - lastDone < 1000) return Promise.resolve(st.friends);   // the page re-shown at once: the answer is fresh
    if (!inTG()) { paint(); return Promise.resolve(null); }
    if (refreshP) return refreshP;
    st.loading = true; if (!st.friends) paint();
    refreshP = (async () => {
      if (!on() && net() && net().login) await net().login();
      if (!on()) return null;
      st.calls++;
      const r = await rpc('hg_friends', { token: null });
      if (r && Array.isArray(r.friends)) { st.friends = sortF(r.friends.filter(f => f && okFid(f.fid))); st.err = ''; }
      else st.err = (r && r.error) || 'offline';
      if (!st.code && hasProfile()) getCode();
      return st.friends;
    })().catch(() => null).then(v => { refreshP = null; lastDone = Date.now(); st.loading = false; paint(); syncSheet(); return v; });
    return refreshP;
  }
  let codeP = null;
  function paintAdd() { bAdd.disabled = !!codeP && !st.code; }   // the code is on its way: the share sheet must open inside the tap
  function getCode() {
    if (st.code) return Promise.resolve(st.code);
    if (codeP) return codeP;
    codeP = (async () => { if (!on()) return ''; const r = await rpc('hg_friend_code', { token: null });
      if (r && typeof r.code === 'string' && /^[a-z0-9]{4,16}$/.test(r.code)) st.code = r.code; return st.code; })().catch(() => '').then(v => { codeP = null; paintAdd(); return v; });
    paintAdd();
    return codeP;
  }
  /* a new code: every old link stops (a link posted too widely); the server allows it once per 10 min */
  async function renew() {
    if (!on() || !hasProfile()) return null;
    const r = await rpc('hg_friend_code', { token: null, renew: true });
    if (r && typeof r.code === 'string' && /^[a-z0-9]{4,16}$/.test(r.code)) { st.code = r.code; toast('🔗 New invite link · old ones stopped', 2600); hap('success'); }
    else if (r && r.error === 'rate') toast('New link later');
    else toast('Offline · try again');
    return r;
  }
  const shareUrl = () => (st.code ? BOT + '?startapp=f_' + st.code : '');
  const SHARE_TEXT = 'Add me in FLEECE · let\'s play';
  function openShare(url, text) {
    try { if (G.TG && typeof G.TG.openTelegramLink === 'function') { G.TG.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text)); return 'tg'; } } catch (e) {}
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text + ' ' + url).catch(() => {}); toast('🔗 Link copied'); return 'copy'; } } catch (e) {}
    toast(url, 4000); return 'shown';
  }
  async function addFriends() {
    hap('light');
    if (!inTG()) { toast('Open in Telegram'); return; }
    if (!hasProfile() || (G.profileUI && G.profileUI.needFix)) { if (G.profileUI) G.profileUI.open(false); return; }
    if (!st.code) { if (!on() && net() && net().login) await net().login(true); await getCode(); }
    if (!st.code) { toast('Offline · try again'); return; }
    openShare(shareUrl(), SHARE_TEXT);
  }
  let addLp = 0, addLpFired = false;
  bAdd.addEventListener('pointerdown', () => { addLpFired = false; clearTimeout(addLp); addLp = setTimeout(() => { addLpFired = true; renew(); }, 700); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) bAdd.addEventListener(ev, () => clearTimeout(addLp));
  bAdd.addEventListener('contextmenu', e => e.preventDefault());
  bAdd.addEventListener('click', () => { if (addLpFired) { addLpFired = false; return; } addFriends(); });

  /* ---- the invite link: start_param 'f_<code>' ---- */
  const startCode = () => { try { const u = G.TG && G.TG.initDataUnsafe; let s = (u && u.start_param) || ''; if (!s) s = new URLSearchParams(location.search).get('tgWebAppStartParam') || '';
    const m = /^f_([a-z0-9]{4,16})$/i.exec(String(s)); return m ? m[1].toLowerCase() : ''; } catch (e) { return ''; } };
  const SP_KEY = 'hg_fr_sp', PEND = 'hg_fr_pend', PEND_MS = 7 * 864e5;
  /* the link's code waits in localStorage until the server has answered (a new player may close the app before his profile) */
  const pend = () => { try { const o = JSON.parse(localStorage.getItem(PEND) || 'null');
    return o && /^[a-z0-9]{4,16}$/.test(o.c) && Date.now() - (+o.t || 0) < PEND_MS ? o : null; } catch (e) { return null; } };
  const setPend = o => { try { localStorage.setItem(PEND, JSON.stringify(o)); } catch (e) {} };
  const clearPend = () => { try { localStorage.removeItem(PEND); } catch (e) {} };
  const settle = r => { if (r && (r.ok || r.error === 'self' || r.error === 'bad_code' || r.error === 'full')) clearPend(); };
  let spBusy = false;
  async function tryLink() {
    if (spBusy || !on()) return;
    let p = pend(); const c = startCode();
    let seen = ''; try { seen = sessionStorage.getItem(SP_KEY) || ''; } catch (e) {}
    if (c && seen !== c) { try { sessionStorage.setItem(SP_KEY, c); } catch (e) {} if (!p || p.c !== c) { p = { c, t: Date.now(), acc: false }; setPend(p); } }
    if (!p || (st.invite && st.invite.c === p.c)) return;
    spBusy = true;
    try {
      if (p.acc) { if (hasProfile()) settle(await add(p.c)); return; }   // he tapped ADD before he had a profile
      const r = await rpc('hg_friend_add', { token: null, code: p.c, peek: true });
      if (!r || r.error === 'rate' || r.error === 'auth') return;   // offline / later: the code stays
      if (r.ok && r.already) { clearPend(); toast('🤝 Already friends'); return; }
      if (r.ok && r.friend) { showInvite(p.c, r.friend); return; }
      clearPend(); if (r.error === 'bad_code') toast('Invite link not valid');
    } finally { spBusy = false; }
  }
  async function add(code) {
    const r = await rpc('hg_friend_add', { token: null, code: String(code || '') });
    if (r && r.ok && r.already) toast('🤝 Already friends');
    else if (r && r.ok && r.friend) { const nm = clean(r.friend.name); st.added.push(nm); toast('🤝 ' + nm + ' added', 2600); hap('success'); refresh(); }
    else if (r && r.error === 'bad_code') toast('Invite link not valid');
    else if (r && r.error === 'full') toast('Friend list full');
    else if (r && r.error === 'rate') toast('Too many tries · later');
    return r;
  }
  async function remove(fid) {
    if (!okFid(fid)) return null;
    const r = await rpc('hg_friend_remove', { token: null, fid });
    if (r && r.ok) { if (st.friends) st.friends = st.friends.filter(f => f.fid !== fid); paint(); toast('Removed'); refresh(); }
    else toast('Offline · try again');
    return r;
  }

  /* ---- the heartbeat ---- */
  const playing = () => { const S = G.S; return !!(S && !S.over && $('hud') && $('hud').classList.contains('on')); };
  const awake = () => !document.hidden && !(G.TG && G.TG.isActive === false);   // a minimised Mini App can stay "visible"
  function beat(force) {
    if (!on() || !awake()) return Promise.resolve(null);
    const t = Date.now(), p = playing();
    if (!force && t - st.lastBeat < BEAT_MS - 500 && p === st.lastPlay) return Promise.resolve(null);
    if (t - st.lastBeat < BEAT_MIN && st.lastBeat) { clearTimeout(beatT); beatT = setTimeout(() => beat(true), BEAT_MIN - (t - st.lastBeat) + 50); return Promise.resolve(null); }
    st.lastBeat = t; st.lastPlay = p; st.beats++;
    return rpc('hg_seen', { token: null, playing: p });
  }
  let beatT = 0;
  setInterval(() => beat(false), Math.min(BEAT_MS, 15000));
  const back = () => { if (awake()) { beat(true); if (isOpen()) refresh(); } };
  document.addEventListener('visibilitychange', back);
  try { if (G.TG && typeof G.TG.onEvent === 'function') G.TG.onEvent('activated', back); } catch (e) {}
  G.on('start', () => setTimeout(() => beat(true), 0));
  G.on('end', () => setTimeout(() => beat(true), 0));

  /* ---- the Online page opens: refresh now and every 30 s while open ---- */
  const isOpen = () => !!(scr && scr.classList.contains('on'));
  let wasOpen = false;
  if (scr) new MutationObserver(() => { const o = isOpen(); if (o && !wasOpen) refresh(true); wasOpen = o; }).observe(scr, { attributes: true, attributeFilter: ['class'] });
  setInterval(() => { if (isOpen() && awake() && Date.now() - lastDone >= REFRESH_MS - 250) refresh(); }, Math.max(250, Math.round(REFRESH_MS / 4)));   // 30 s after the last answer

  G.on('net', v => { paint(); if (v) { beat(true); tryLink(); if (isOpen()) refresh(); } });
  G.on('profile', () => { tryLink(); if (on() && !st.code) getCode(); });

  /* ================= a friend's sheet ================= */
  const sh = el('div', 'scr'); sh.id = 'frSheet';
  const sH = el('div', 'sheetH'), sName = el('h2'), sX = el('button', 'xbtn'); sX.type = 'button'; sX.id = 'frX'; sX.setAttribute('aria-label', 'Close');
  sH.append(sName, sX);
  const big = el('canvas'); big.id = 'frBig';
  const sSt = el('div', 'frS'); sSt.id = 'frSt';
  const sBest = el('div'); sBest.id = 'frBest';
  const bGo = el('button', 'pri', 'PLAY TOGETHER'); bGo.id = 'frGo'; bGo.type = 'button';
  const sHint = el('div', 'small'); sHint.id = 'frHint';
  const bRm = el('button', 'sec', 'Remove friend'); bRm.id = 'frRm'; bRm.type = 'button';
  sh.append(sH, big, sSt, sBest, bGo, sHint, bRm);
  document.body.appendChild(sh);
  let armT = 0;
  const disarm = () => { clearTimeout(armT); bRm.classList.remove('arm'); bRm.textContent = 'Remove friend'; };
  const cur = () => (st.sheet && st.friends ? st.friends.find(f => f.fid === st.sheet) : null);
  function syncSheet() {
    if (!sh.classList.contains('on')) return;
    const iv = st.invite; sh.classList.toggle('inv', !!iv); bRm.hidden = !!iv;
    if (iv) {   // an invite link: whose it is, ADD FRIEND
      const fl = flagOf(iv); sName.textContent = (fl ? fl + ' ' : '') + clean(iv.name);
      avatar(big, iv, 96); sSt.className = 'frS playing'; sSt.textContent = 'Invites you';
      sBest.hidden = true; bGo.hidden = false; bGo.textContent = 'ADD FRIEND'; sHint.hidden = true; return;
    }
    bGo.textContent = 'PLAY TOGETHER';
    const f = cur(); if (!f) { close(); return; }
    const fl = flagOf(f); sName.textContent = (fl ? fl + ' ' : '') + clean(f.name);
    avatar(big, f, 96);
    sSt.className = 'frS ' + (STATUS[f.status] ? f.status : 'off'); sSt.textContent = status(f);
    sBest.hidden = !(f.best_week != null && isFinite(f.best_week)); sBest.textContent = sBest.hidden ? '' : '🏆 ' + Math.round(f.best_week) + ' this week';
    const live = f.status === 'online', busy = f.status === 'playing';   // a friend in a round: a room would not wait ~2 min for him
    bGo.hidden = !live; sHint.hidden = !live && !busy; sHint.textContent = live ? 'Pick ' + clean(f.name) + ' in Telegram' : busy ? 'In a round now' : '';
  }
  function open(fid) { const f = st.friends && st.friends.find(x => x.fid === fid); if (!f) return false; st.invite = null; st.sheet = fid; disarm(); sh.classList.add('on'); syncSheet(); hap('light'); return true; }
  function showInvite(c, f) { st.sheet = null; st.invite = { c, name: f.name, country: f.country, flag: f.flag, god: f.god }; disarm(); sh.classList.add('on'); syncSheet(); hap('light'); }
  function close() { sh.classList.remove('on'); st.sheet = null; st.invite = null; disarm(); }
  /* a tab (core) takes .on away from every .scr: forget what the sheet held (an invite comes back at the next launch) */
  new MutationObserver(() => { if (!sh.classList.contains('on') && (st.sheet || st.invite)) { st.sheet = null; st.invite = null; disarm(); } }).observe(sh, { attributes: true, attributeFilter: ['class'] });
  sX.addEventListener('click', () => { if (st.invite) clearPend(); close(); });   // ✕ on an invite: not now, not again
  function accept() {
    const iv = st.invite; if (!iv) return;
    if (!hasProfile() || (G.profileUI && G.profileUI.needFix)) { setPend({ c: iv.c, t: Date.now(), acc: true }); close(); if (G.profileUI) G.profileUI.open(false); return; }
    close(); add(iv.c).then(settle);
  }
  bRm.addEventListener('click', () => {
    const f = cur(); if (!f) return;
    if (!bRm.classList.contains('arm')) { bRm.classList.add('arm'); bRm.textContent = 'Tap again to remove'; clearTimeout(armT); armT = setTimeout(disarm, 3000); hap('warning'); return; }
    const fid = f.fid; close(); remove(fid);
  });
  bGo.addEventListener('click', () => { if (st.invite) { accept(); return; } const f = cur(); if (f) together(f.fid); });

  /* PLAY TOGETHER: a new room of ours and its invite link, both inside the tap (a share sheet needs the user's tap) */
  const rid = n => { const a = new Uint8Array(n); try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < n; i++) a[i] = Math.random() * 256; } let s = ''; for (const b of a) s += (b % 36).toString(36); return s; };
  let tgT = 0;
  function together(fid) {
    const O = G.online, f = st.friends && st.friends.find(x => x.fid === fid);
    if (!O || typeof O.play !== 'function' || !on()) { toast('Open in Telegram'); return null; }
    const code = rid(6);
    close(); if (scr) scr.classList.remove('on'); const t = $('title'); if (t) t.classList.add('on');
    try { if (G.hook && G.hook.friendRooms && G.hook.friendRooms.add) G.hook.friendRooms.add(code); } catch (e) {}
    try { O.play(code); } catch (e) { G.showErr && G.showErr('friends: ' + e.message); return null; }
    clearInterval(tgT);
    if (O.room === code && O.phase === 'wait') { try { O.invite(); } catch (e) {} }
    else { let n = 0; tgT = setInterval(() => {   // the profile gate or a slow join: the invite once the room is there
      if (O.room === code && O.phase === 'wait') { clearInterval(tgT); try { O.invite(); } catch (e) {} return; }
      if (++n > 60 || O.phase === 'err' || O.phase === 'off') clearInterval(tgT); }, 250); }
    if (f) hap('success');
    return code;
  }

  /* rows: a tap opens the sheet; a long press too (no click after it) */
  let lpT = 0, lpFired = false;
  list.addEventListener('pointerdown', e => { const r = e.target.closest('.frR'); if (!r) return; lpFired = false; clearTimeout(lpT); lpT = setTimeout(() => { lpFired = true; open(r.dataset.fid); }, 550); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) list.addEventListener(ev, () => clearTimeout(lpT));
  list.addEventListener('scroll', () => clearTimeout(lpT), { passive: true });
  list.addEventListener('click', e => { const r = e.target.closest('.frR'); if (!r) return; if (lpFired) { lpFired = false; return; } open(r.dataset.fid); });
  list.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const r = e.target.closest('.frR'); if (r) { e.preventDefault(); open(r.dataset.fid); } });

  paint();
  setTimeout(() => { if (on()) { beat(true); tryLink(); } }, 0);

  G.friends = { state: st, list: () => (st.friends || []).slice(), refresh, beat, code: getCode, renew, add, remove, together, open, close, shareUrl, status, startCode,
    invite: () => (st.invite ? { name: st.invite.name } : null), pending: pend,
    REFRESH_MS, BEAT_MS, paint };
})();
