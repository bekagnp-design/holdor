/* Heavy Gold — chat (35_chat.js): the world chat and the player's own country chat (src/gold/GOLD.md, Wave 5).
   - Buttons: a 💬 "Chat" icon button (.ib), the first link in #titleLinks, and during a round a round 44 px button in #hudExtra on the right, under the live board
     (#hTR; clear of the clock, the board, the skill button, the minimap and the day chip at 390×844, 844×390 and 640×360).
     A red dot on both when a channel has a message from someone else newer than the last one this player saw.
   - The panel (GOLD.md "UI rules": icons and 1–3 words; no title, the tabs say it; "Design": iMessage-like): two tabs as the core's
     .seg, 🌍 World and the player's country (flag + name), and the round ✕ (.xbtn); each message is a bubble (yours gold on the
     right, others --card2 on the left) under a caption with the flag, the name (👑 for last week's champion) and a short time
     (HH:MM today, "21 Nov" before); a run from one sender within 5 minutes shares one caption (.cont); a rounded field
     ("Message", 200 characters at most) with a round ↑ (send, the screen's one primary button) and a 1–3 word line for each error
     ('rate' → "Too fast", 'too_long' → "Too long", 'auth' → "Not signed in", no network → "Offline").
     · On the title (no round): a full screen (.scr, z 20).
     · During a round the game keeps running, so the panel docks: a bottom sheet (42 % of the height, left of the skill button) in
       portrait, a side panel (≤ 40 % of the width, under the live board #hTR, above the skill button) on the right in landscape. The hero at the centre, the
       skill button and the free side stay uncovered, so the drag-anywhere joystick still works there. The round's end closes it.
       Landscape with the keyboard up (≤ 300 px tall): while typing, the panel drops its tabs and ✕ so the input and SEND show.
   - Server (G.net.rpc): hg_chat_list(token, channel, since) every 3 s for the open tab (the first call of each open, and one every
     30 s after it, is since 0: a refresh that drops what the server now hides, e.g. a message reported 3 times; otherwise since =
     the highest id seen), the other tab every 20 s; while closed and online, both channels every 20 s (every 60 s during a round)
     (since-based) for the unread dot. An answer of a full page (50) after since may have skipped older messages, so it replaces
     what is stored instead of being joined onto it (no silent gap). hg_chat_send(token, channel, body).
     channel = 'world' or 'c:XX' (XX = G.profile.country).
   - A long press (or the ⋯ on a message from someone else) opens an action sheet over the dimmed chat (the message quoted) with Report (hg_chat_report(token, id): hidden for this player at once)
     and Block (hg_chat_block(token, name): that name's messages go).
   - Offline (no Telegram): "Open in Telegram", nothing is sent and the round has no chat button.
   - Every user text (names, bodies) goes into the page with textContent; this file never uses innerHTML. Only id, name, country,
     body, at, mine and crown are read from a message (never a Telegram id).
   - localStorage: 'hg_chat_seen' {channel: last seen id}, 'hg_chat_hidden' [ids this player reported].
   - G.chat = { open(tab), close(), toggle(), poll(), tab, isOpen, mode ('full' | 'dock'), channel(tab), msgs(channel), unread(channel),
     seen, OPEN_MS (3000), CLOSED_MS (20000), FIRST_MS (3000: the first closed poll after coming online), FULL_MS (30000: the open tab's
     refresh from since 0) }. Tests may shorten the *_MS. */
(function () {
  const G = window.G; if (!G || !G.on) return;
  const MAXLEN = 200, KEEP = 200, PAGE = 50, LONG_MS = 550, SEEN_K = 'hg_chat_seen', HIDE_K = 'hg_chat_hidden';
  const ERR = {
    rate: 'Too fast',
    too_long: 'Too long',
    empty: 'Empty',
    no_profile: 'No profile',
    bad_channel: 'Not your country',
    auth: 'Not signed in',
    net: 'Offline'
  };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ---- helpers ---- */
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const code = v => { const s = String(v == null ? '' : v).toUpperCase(); return /^[A-Z]{2}$/.test(s) ? s : ''; };
  const flag = c => (c && typeof G.flag === 'function' ? G.flag(c) : '') || '';
  const cname = c => (c && typeof G.countryName === 'function' && G.countryName(c)) || c || '';
  const online = () => !!(G.net && G.net.on);
  const hasTG = () => { try { return !!(G.TG && typeof G.TG.initData === 'string' && G.TG.initData.length); } catch (e) { return false; } };
  const myCountry = () => code(G.profile && G.profile.country);
  const inRound = () => { const h = G.$('hud'); return !!(G.S && !G.S.over && h && h.classList.contains('on')); };
  const clen = s => [...s].length;
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  function atMs(at) {
    let ms = NaN;
    if (typeof at === 'number') ms = at < 1e11 ? at * 1000 : at;
    else if (typeof at === 'string' && /^\d+$/.test(at)) { const n = +at; ms = n < 1e11 ? n * 1000 : n; }
    else if (at) ms = Date.parse(String(at));
    return ms;
  }
  function when(at) {
    const ms = atMs(at);
    if (!isFinite(ms)) return '';
    const d = new Date(ms), n = new Date(), p = v => String(v).padStart(2, '0');
    return d.toDateString() === n.toDateString() ? p(d.getHours()) + ':' + p(d.getMinutes()) : d.getDate() + ' ' + MON[d.getMonth()];
  }
  /* only these keys are ever read from a server message */
  const clean = m => {
    if (!m || typeof m !== 'object') return null; const id = Number(m.id); if (!isFinite(id) || id <= 0) return null;
    return { id, name: String(m.name == null ? '' : m.name), country: code(m.country), body: String(m.body == null ? '' : m.body), at: m.at, mine: !!m.mine, crown: !!m.crown };
  };

  /* ---- state ---- */
  const C = G.chat = { OPEN_MS: 3000, CLOSED_MS: 20000, FIRST_MS: 3000, FULL_MS: 30000 };
  const store = {};             // channel → { msgs, since, loaded, err, busy, ver, fullAt }
  const st = ch => store[ch] || (store[ch] = { msgs: [], since: 0, loaded: false, err: null, busy: null, ver: 0 });
  const seen0 = load(SEEN_K, {}), seen = seen0 && typeof seen0 === 'object' && !Array.isArray(seen0) ? seen0 : {};
  const hid0 = load(HIDE_K, []), hidden = new Set((Array.isArray(hid0) ? hid0 : []).map(Number).filter(isFinite));
  let tab = 'world', isOpen = false, mode = 'full', sending = false, fullNext = {}, lastOther = 0;
  const chan = t => t === 'world' ? 'world' : (myCountry() ? 'c:' + myCountry() : '');
  const shown = s => s.msgs.filter(m => !hidden.has(m.id));
  const unread = ch => { if (!ch || !store[ch]) return false; const sn = +seen[ch] || 0; return store[ch].msgs.some(m => m.id > sn && !m.mine && !hidden.has(m.id)); };
  /* stored messages with id >= from are replaced by the list (from = 0: replace everything; Infinity: merge) */
  function add(ch, list, from = Infinity) {
    const s = st(ch), by = new Map(s.msgs.filter(m => m.id < from).map(m => [m.id, m]));
    for (const m of list) by.set(m.id, m);
    const next = [...by.values()].sort((a, b) => a.id - b.id).slice(-KEEP);
    const same = next.length === s.msgs.length && next.every((m, i) => m.id === s.msgs[i].id && m.crown === s.msgs[i].crown);
    s.msgs = next; if (!same) s.ver++;
  }
  /* one list call per channel at a time; full = since 0 (a refresh that also drops messages the server now hides);
     keepOld (the periodic refresh while open): older stored messages the newest page no longer reaches stay for scrolling back */
  async function fetchCh(ch, full, keepOld) {
    const s = st(ch);
    if (s.busy) { const r = await s.busy; if (!full) return r; }
    const p = (async () => {
      const prev = s.since;
      const r = await G.net.rpc('hg_chat_list', { token: null, channel: ch, since: full ? 0 : prev });
      if (r == null || typeof r !== 'object') { s.err = 'net'; return { ok: false }; }
      if (!Array.isArray(r) && r.error) { s.err = String(r.error); return { ok: false }; }
      const list = (Array.isArray(r) ? r : Array.isArray(r.msgs) ? r.msgs : []).map(clean).filter(Boolean);
      s.err = null; s.loaded = true;
      const before = s.ver;
      /* what the answer covers: a short page everything after since; a full page (the newest 50) only the ids from its oldest up.
         A periodic refresh that reaches back to what is stored keeps the older stored messages; any other full page replaces them. */
      const lo = list.reduce((a, m) => Math.min(a, m.id), Infinity);
      const from = list.length < PAGE ? (full ? 0 : Infinity) : (full && keepOld && lo <= prev ? lo : 0);
      if (full || list.length) add(ch, list, from);
      if (full) s.fullAt = Date.now();
      for (const m of list) if (m.id > s.since) s.since = m.id;
      return { ok: true, changed: s.ver !== before };
    })().catch(() => ({ ok: false })).then(v => { if (s.busy === p) s.busy = null; return v; });
    s.busy = p; return p;
  }
  function markSeen(ch) {
    if (!ch || !store[ch]) return; const s = store[ch];
    const mx = s.since;   // the highest id the server has listed (your own messages never count as unread)
    if (mx > (+seen[ch] || 0)) { seen[ch] = mx; keep(SEEN_K, seen); }
    paintDots();
  }

  /* ---- the poll loop: every 3 s while open, every 20 s while closed (only when online and the page is visible) ---- */
  let loopT = 0, gen = 0;
  function kick(ms) { clearTimeout(loopT); const g = ++gen; loopT = setTimeout(() => tick(g), Math.max(0, ms | 0)); }
  async function tick(g) {
    try {
      if (online() && !document.hidden) {
        if (isOpen) {
          const ch = chan(tab);
          if (ch) { const fresh = !!fullNext[ch], full = fresh || Date.now() - (st(ch).fullAt || 0) >= C.FULL_MS; const r = await fetchCh(ch, full, !fresh); if (r && r.ok && full) fullNext[ch] = false; }
          if (isOpen) render();
          const oc = chan(tab === 'world' ? 'country' : 'world');
          if (oc && Date.now() - lastOther >= C.CLOSED_MS) { lastOther = Date.now(); await fetchCh(oc, false); paintDots(); }
        } else {
          lastOther = Date.now();
          await fetchCh('world', false); const cc = chan('country'); if (cc) await fetchCh(cc, false);
          paintDots();
        }
      }
    } catch (e) {}
    if (g === gen) kick(isOpen ? C.OPEN_MS : (inRound() ? 3 : 1) * C.CLOSED_MS);
  }

  /* ---- styles ---- */
  const css = document.createElement('style');
  css.textContent = [
    /* GOLD.md "Design": an iMessage-like sheet. Tabs = the core's .seg, ✕ = .xbtn, bubbles (mine gold on the right, others --card2
       on the left under a flag + name caption), a rounded field with a round send button, report / block as an action sheet */
    '#hgChat.full{z-index:20;background:radial-gradient(120% 70% at 50% 0%,rgba(245,196,81,.07),rgba(0,0,0,0) 60%),var(--bg)}',
    '.hgCh{flex:1 1 auto;min-height:0;width:min(100%,640px);display:flex;flex-direction:column;gap:8px;position:relative}',
    '.hgChBar{display:grid;grid-template-columns:minmax(0,1fr) 44px;grid-template-areas:"tabs x";gap:8px;align-items:center;min-height:44px}',
    '.hgChTabs{grid-area:tabs;min-width:0}.hgChTabs[hidden]{display:none}',
    '.hgChTabs.seg>.hgChTab{min-width:0;min-height:44px;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 10px;font:600 15px var(--f);letter-spacing:-.01em;transition:background .2s}',
    '.hgChTab .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.hgChTab .f{font-size:16px;line-height:1;flex:none}',
    '.hgChX{grid-area:x}',
    '.hgChWrap{position:relative;flex:1 1 auto;min-height:0;display:flex}',
    '.hgChList{flex:1 1 auto;min-height:60px;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain;padding:6px 2px 10px 0;display:flex;flex-direction:column}',
    /* a short conversation sits on the input (iMessage), not under the tabs; margin-top:auto keeps the list scrollable */
    '.hgChList>.hgCm:first-child{margin-top:auto}',
    /* a message: the caption (flag, name, 👑, time) over the bubble; a dim ⋯ (report / block) right after someone else\'s bubble */
    '.hgCm{display:block;padding:8px 0 0;flex:none;-webkit-touch-callout:none}',
    '.hgCm.cont{padding-top:2px}.hgCm.cont .hgCmh{display:none}',
    '.hgCm.me{padding-right:2px}',
    '.hgCmc{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:3px}.hgCm.me .hgCmc{align-items:flex-end}',
    '.hgCml{display:flex;align-items:center;width:100%;min-width:0}.hgCm.me .hgCml{justify-content:flex-end}',
    '.hgCmh{display:flex;align-items:center;gap:5px;max-width:100%;min-width:0;padding:0 12px;white-space:nowrap;font:500 12px/1.3 var(--f);color:var(--muted)}',
    '.hgCmh .f{font-size:13px;flex:none}.hgCmh .n{font-weight:600;overflow:hidden;text-overflow:ellipsis;min-width:0}.hgCmh .cr{flex:none;font-size:12px}.hgCmh .t{flex:none;color:var(--dim);font-weight:500}',
    '.hgCm.me .hgCmh .f,.hgCm.me .hgCmh .n,.hgCm.me .hgCmh .cr{display:none}',
    '.hgCmb{display:block;flex:0 1 auto;min-width:0;max-width:min(80%,460px);padding:8px 13px;border-radius:19px 19px 19px 6px;background:var(--card2);color:var(--ink);font:400 16px/1.32 var(--f);white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}',
    '.hgCm.cont:not(.me) .hgCmb{border-top-left-radius:6px}',
    '.hgCm.me .hgCmb{border-radius:19px 19px 6px 19px;background:linear-gradient(180deg,#ffd76a,#f0b43a);color:#1a1100}.hgCm.me.cont .hgCmb{border-top-right-radius:6px}',
    '.hgCmo{flex:none;width:36px;height:44px;margin:-4px 0 -4px 2px;border:0;background:transparent;color:var(--dim);font:700 17px/1 var(--f);cursor:pointer;padding:0;border-radius:50%}.hgCmo:active{color:var(--ink)}',
    '.hgChNote{margin:auto 0;padding:24px 12px;text-align:center;font:400 15px/1.4 var(--f);color:var(--muted);display:flex;flex-direction:column;align-items:center;gap:12px}',
    '.hgChNote .sec{width:auto;min-width:140px;padding:0 20px}',
    '.hgChNew{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);min-height:44px;padding:0 18px;border:0;border-radius:999px;background:var(--glass);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);color:var(--gold);font:600 14px var(--f);cursor:pointer;white-space:nowrap;box-shadow:var(--sh),inset 0 0 0 .5px rgba(255,255,255,.14)}.hgChNew[hidden]{display:none}',
    '.hgChMsg{font:500 13px/1.3 var(--f);color:var(--muted);min-height:17px;text-align:center}.hgChMsg.bad{color:var(--red)}.hgChMsg.good{color:var(--green)}',
    /* the field: a rounded grey capsule, the send button a round gold arrow (the screen\'s one .pri) */
    '.hgChForm{display:flex;gap:8px;align-items:center;margin:0}.hgChForm[hidden]{display:none}',
    '.hgChIn{flex:1 1 auto;min-width:0;min-height:44px;border-radius:22px;border:0;background:var(--fill);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.1);color:var(--ink);font:400 16px var(--f);padding:0 16px;outline:none;user-select:text;-webkit-user-select:text;touch-action:manipulation;transition:box-shadow .15s}',
    '.hgChIn:focus{box-shadow:inset 0 0 0 1px rgba(245,196,81,.55)}.hgChIn::placeholder{color:var(--dim)}',
    '.hgChForm .pri{width:44px;min-width:44px;height:44px;min-height:44px;flex:none;padding:0;border-radius:50%;display:grid;place-items:center;font:800 21px/1 var(--f);letter-spacing:0;box-shadow:0 4px 14px rgba(245,180,58,.28),inset 0 1px 0 rgba(255,255,255,.45)}.hgChForm .pri:disabled{opacity:.5}',
    /* report / block: an iOS action sheet over a dimmed chat. Portrait: one group (the message quoted, Report, Block; hairlines),
       Cancel apart below it in bold. A short landscape window: the three side by side under the quote */
    '.hgChScrim{position:absolute;inset:0;z-index:4;background:rgba(0,0,0,.45);border-radius:inherit}.hgChScrim[hidden]{display:none}',
    '#hgChat.menu .hgChForm .pri{box-shadow:none}',
    '.hgChMenu{position:absolute;left:0;right:0;bottom:0;z-index:5;display:flex;flex-direction:column;align-items:stretch;gap:0;padding:0 0 4px}.hgChMenu[hidden]{display:none}',
    '.hgChMenu .q{font:400 13px/1.35 var(--f);color:var(--muted);text-align:center;padding:12px 16px;background:var(--card2);border-radius:var(--r2) var(--r2) 0 0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;word-break:break-word}',
    '.hgChActs{display:flex;flex-direction:column;width:100%}.hgChActs .sec{position:relative;flex:none;width:100%;min-width:0;min-height:52px;padding:0 12px;border:0;border-radius:0;background:var(--card2);box-shadow:none;color:var(--red);font:400 19px var(--f);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.hgChActs .sec::before{content:"";position:absolute;left:0;right:0;top:0;height:.5px;background:var(--sep)}',
    '.hgChActs #hgChBlock{border-radius:0 0 var(--r2) var(--r2)}',
    '.hgChActs #hgChCancel{margin-top:8px;border-radius:var(--r2);color:var(--ink);font-weight:600}.hgChActs #hgChCancel::before{display:none}',
    '.hgChActs .sec:active{background:#3a3a3c}',
    '@media (orientation:landscape) and (max-height:540px){.hgChMenu{gap:6px;padding:8px;border-radius:var(--r2);background:var(--card2);box-shadow:0 -8px 30px rgba(0,0,0,.5)}.hgChMenu .q{padding:2px 8px 0;background:none;-webkit-line-clamp:1}',
    '.hgChActs{flex-direction:row;gap:6px}.hgChActs .sec,.hgChActs #hgChBlock,.hgChActs #hgChCancel{flex:1 1 0;width:auto;min-height:46px;margin:0;border-radius:var(--r1);background:var(--fill);font-size:16px;font-weight:600}.hgChActs .sec::before{display:none}}',
    '.hgDot{position:absolute;top:-3px;right:-3px;width:12px;height:12px;border-radius:50%;background:var(--red);border:2px solid var(--bg);pointer-events:none;box-sizing:border-box}.hgDot[hidden]{display:none}',
    '.hgChTab .hgDot{position:static;width:8px;height:8px;border:0;flex:none}',
    '#hgChatBtn{position:relative}#hgChatBtn .hgDot{top:5px;right:5px}',
    '#hgChatHud{position:absolute;right:calc(10px + env(safe-area-inset-right));top:calc(108px + env(safe-area-inset-top));width:44px;height:44px;border-radius:50%;border:0;background:var(--glass);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);color:var(--ink);display:none;place-items:center;pointer-events:auto;cursor:pointer;padding:0;touch-action:manipulation;box-shadow:inset 0 0 0 .5px rgba(255,255,255,.14),0 4px 14px rgba(0,0,0,.35);transition:transform .12s}',
    '#hgChatHud.under{visibility:hidden}#hgChatHud:active{transform:scale(.94)}#hgChatHud.on{display:grid}#hgChatHud svg{display:block}#hgChatHud .hgDot{top:0;right:0}',
    /* docked during a round: a glass panel, the game keeps running around it */
    '#hgChat.dock{inset:auto;left:calc(8px + env(safe-area-inset-left));right:calc(8px + env(safe-area-inset-right));bottom:calc(8px + env(safe-area-inset-bottom));top:auto;height:min(42%,420px);padding:8px;z-index:6;gap:0;overflow:hidden;background:rgba(28,28,30,.88);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);border-radius:var(--r3);box-shadow:var(--sh),inset 0 0 0 .5px rgba(255,255,255,.14)}',
    '#hgChat.dock>.hgCh{margin:0;width:100%;gap:6px}',
    '#hgChat.dock .hgChMsg:empty{display:none}#hgChat.dock .hgChList{min-height:40px;padding:2px 0 6px}',
    '#hgChat.dock .hgCm{padding-top:6px}#hgChat.dock .hgCm.cont{padding-top:2px}#hgChat.dock .hgCmb{font-size:14px;padding:6px 11px;border-radius:16px 16px 16px 5px}#hgChat.dock .hgCm.me .hgCmb{border-radius:16px 16px 5px 16px}',
    '#hgChat.dock .hgCmh{font-size:11px;padding:0 10px}',
    '#hgChat.dock .hgChNote{padding:10px 8px;font-size:14px;gap:8px}',
    /* docked: flag-only tabs (the name is the aria-label), never "🇬🇪 Geor…" */
    '#hgChat.dock .hgChTabs.seg>.hgChTab{padding:0 6px;gap:4px;font-size:14px}#hgChat.dock .hgChTab .n{display:none}#hgChat.dock .hgChTab .f{font-size:20px}',
    '#hgChat.dock .hgChTab{position:relative}#hgChat.dock .hgChTab .hgDot{position:absolute;top:6px;right:6px}',
    '#hgChat.dock .hgChMenu .q{-webkit-line-clamp:1}',
    /* portrait: the sheet stops left of the skill button (#sk: 88 px, 18 px from the right edge) */
    '#hgChat.dock.port{right:calc(116px + env(safe-area-inset-right))}',
    '#hgChat.dock.port.kb{top:calc(6px + env(safe-area-inset-top));height:auto}#hgChat.dock.port.kb .hgChBar{display:none}',
    /* landscape: a side panel right of the hero, from under the live board (#hTR; --hgTop = its bottom + 8 px) down to just above
       the skill button (#sk; --hgBot = the space under its top + 6 px), both measured by placeHud */
    '#hgChat.dock.land{left:max(58%,calc(100% - 368px - env(safe-area-inset-right)));top:var(--hgTop,calc(96px + env(safe-area-inset-top)));bottom:var(--hgBot,calc(122px + env(safe-area-inset-bottom)));width:auto;height:auto}',
    /* landscape with the soft keyboard up (the WebView shrinks to the space above it): typing, the panel takes the full height and
       drops the tabs and ✕, so the list, the input and SEND stay visible; they come back when the keyboard goes */
    /* a short landscape window: no tab row over the list; ✕ and the two flag tabs stand in a 44 px column on the left (✕ on top,
       the tabs down by the input), so the list gets the panel\'s full height above the input */
    '@media (max-height:540px){#hgChat.dock.land{padding:4px}',
    '#hgChat.dock.land>.hgCh{display:grid;grid-template-columns:44px minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto auto;grid-template-areas:"bar wrap" "bar msg" "bar form";gap:4px 6px}',
    '#hgChat.dock.land .hgChBar{grid-area:bar;display:flex;flex-direction:column;justify-content:space-between;align-items:stretch;gap:0;min-height:0}',
    '#hgChat.dock.land .hgChX{order:-1}#hgChat.dock.land .hgChTabs.seg{flex-direction:column;padding:0;gap:0;border-radius:12px}#hgChat.dock.land .hgChTabs.seg>.hgChTab{flex:none;height:44px;padding:0;border-radius:12px}',
    '#hgChat.dock.land .hgChWrap{grid-area:wrap}#hgChat.dock.land .hgChMsg{grid-area:msg}#hgChat.dock.land .hgChForm{grid-area:form}#hgChat.dock.land .hgChList{padding:0 2px 4px 0}}',
    '@media (max-height:300px){#hgChat.dock.land.typing{top:calc(6px + env(safe-area-inset-top));bottom:calc(6px + env(safe-area-inset-bottom))}#hgChat.dock.land.typing .hgChBar{display:none}#hgChat.dock.land.typing .hgChList{min-height:0}',
    '#hgChat.dock.land.typing>.hgCh{grid-template-columns:minmax(0,1fr);grid-template-areas:"wrap" "msg" "form"}}',
    '@media (orientation:landscape) and (max-height:540px){#hgChat.full .hgChNote{padding:10px 12px}#hgChat.full .hgCh{gap:6px}.hgChActs .sec,.hgChActs #hgChBlock,.hgChActs #hgChCancel{padding:0 4px;font-size:15px}}',
    '@media (max-height:340px){#hgChat.dock.land .hgChTab.on{display:none}}',
    'body.hgTyping #titleLinks{display:none!important}#hgChat.full.typing{padding-bottom:calc(8px + env(safe-area-inset-bottom))}@media (orientation:landscape) and (max-height:300px){#hgChat.full.typing .hgChBar{display:none}#hgChat.full.typing{padding-top:calc(6px + env(safe-area-inset-top))}}',
    /* light and motion (the owner, 2026-12-03: "polish every detail"): transform / opacity only, nothing on the tapped buttons' boxes.
       The sheet rises in (240 ms), the docked panel slides up from the bottom edge; a new message from someone else pops in with a
       short light flash over its bubble; your own bubbles carry a gold edge and a soft top light; the send arrow has a static glow;
       the unread dot sends a slow ring out (a pseudo-element, so the button under it never moves) */
    '#hgChat.full.on>.hgCh{animation:hgChUp .24s cubic-bezier(.2,.8,.2,1) backwards}',
    '#hgChat.dock.on{animation:hgChDock .22s cubic-bezier(.2,.8,.2,1) backwards}',
    '@keyframes hgChUp{from{opacity:.35;transform:translateY(18px)}}@keyframes hgChDock{from{opacity:.4;transform:translateY(24px)}}',
    '#hgChat.full::before{content:"";position:absolute;left:50%;top:0;width:min(120%,760px);height:46%;transform:translateX(-50%);pointer-events:none;z-index:-1;background:radial-gradient(60% 70% at 50% 0%,rgba(245,196,81,.10),rgba(245,196,81,0) 70%)}',
    '.hgCm.me .hgCmb{position:relative;box-shadow:inset 0 1px 0 rgba(255,255,255,.55),inset 0 0 0 1px rgba(255,236,170,.35),0 3px 12px rgba(245,180,58,.22)}',
    '.hgCm:not(.me) .hgCmb{box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}',
    '.hgCm.hgNew .hgCmb{position:relative;animation:hgChPop .3s cubic-bezier(.2,1.2,.3,1) backwards}',
    '.hgCm.hgNew .hgCmb::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(120% 140% at 20% 0%,rgba(255,240,190,.55),rgba(255,240,190,0) 70%);animation:hgChFlash .6s ease-out both}',
    '.hgCm.me.hgNew .hgCmb{transform-origin:100% 100%}.hgCm.hgNew:not(.me) .hgCmb{transform-origin:0 100%}',
    '@keyframes hgChPop{from{opacity:0;transform:translateY(8px) scale(.92)}}@keyframes hgChFlash{from{opacity:1}to{opacity:0}}',
    '.hgChForm{position:relative}.hgChForm .pri{position:relative}',
    '.hgChForm::after{content:"";position:absolute;right:-6px;top:50%;width:56px;height:56px;margin-top:-28px;border-radius:50%;pointer-events:none;z-index:-1;background:radial-gradient(circle,rgba(245,196,81,.45),rgba(245,196,81,0) 68%)}',
    '.hgChForm[hidden]::after,#hgChat.menu .hgChForm::after{display:none}',
    '.hgChNew{animation:hgChUp .22s cubic-bezier(.2,.8,.2,1) backwards}',
    '.hgDot::after{content:"";position:absolute;inset:-2px;border-radius:50%;border:2px solid var(--red);opacity:0;pointer-events:none;animation:hgDotRing 2.4s ease-out infinite}',
    '.hgChTab .hgDot{position:relative}',
    '@keyframes hgDotRing{0%{opacity:.7;transform:scale(.6)}70%,100%{opacity:0;transform:scale(2.2)}}',
    '.hgChMenu:not([hidden]){animation:hgChUp .2s cubic-bezier(.2,.8,.2,1) backwards}.hgChScrim:not([hidden]){animation:hgChFade .2s ease-out backwards}@keyframes hgChFade{from{opacity:0}}',
    '@media (prefers-reduced-motion:reduce){#hgChat.full.on>.hgCh,#hgChat.dock.on,.hgCm.hgNew .hgCmb,.hgChNew,.hgChMenu:not([hidden]),.hgDot::after{animation:none}.hgCm.hgNew .hgCmb::after{animation:hgChFlash .6s ease-out both}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---- the panel ---- */
  const scr = el('div', 'scr'); scr.id = 'hgChat'; scr.setAttribute('role', 'dialog'); scr.setAttribute('aria-label', 'Chat');
  const box = el('div', 'hgCh');
  const bar = el('div', 'hgChBar');   // no "CHAT" title: the tabs say it
  const tabsEl = el('div', 'seg hgChTabs'); tabsEl.id = 'hgChTabs'; tabsEl.setAttribute('role', 'tablist');
  const mkTab = (t, id) => { const b = el('button', 'hgChTab'); b.type = 'button'; b.id = id; b.dataset.tab = t; b.setAttribute('role', 'tab'); return b; };
  const tW = mkTab('world', 'hgChTabW'), tC = mkTab('country', 'hgChTabC');
  const wDot = el('i', 'hgDot'), cDot = el('i', 'hgDot'); wDot.hidden = cDot.hidden = true;
  tW.append(el('span', 'f', '🌍'), el('span', 'n', 'World'), wDot); tW.setAttribute('aria-label', 'World');
  const tCf = el('span', 'f'), tCn = el('span', 'n'); tC.append(tCf, tCn, cDot);
  tabsEl.append(tW, tC);
  const xB = el('button', 'xbtn hgChX'); xB.type = 'button'; xB.id = 'hgChX'; xB.setAttribute('aria-label', 'Close');
  bar.append(tabsEl, xB);
  const wrap = el('div', 'hgChWrap');
  const list = el('div', 'hgChList'); list.id = 'hgChList'; list.setAttribute('aria-live', 'polite');
  const pill = el('button', 'hgChNew', '↓ New'); pill.type = 'button'; pill.id = 'hgChNew'; pill.hidden = true;
  wrap.append(list, pill);
  const msgEl = el('div', 'hgChMsg'); msgEl.id = 'hgChMsg'; msgEl.setAttribute('role', 'status');
  const form = el('form', 'hgChForm'); form.id = 'hgChForm'; form.setAttribute('autocomplete', 'off');
  const input = el('input', 'hgChIn'); input.id = 'hgChIn'; input.type = 'text'; input.setAttribute('enterkeyhint', 'send'); input.setAttribute('autocomplete', 'off');
  input.setAttribute('autocorrect', 'on'); input.setAttribute('aria-label', 'Message'); input.maxLength = MAXLEN * 2;   // the 200-character rule counts code points (below)
  const sendB = el('button', 'pri', '↑'); sendB.type = 'submit'; sendB.id = 'hgChSend'; sendB.setAttribute('aria-label', 'Send');
  form.append(input, sendB);
  const menu = el('div', 'hgChMenu'); menu.id = 'hgChMenu'; menu.hidden = true;
  const mq = el('div', 'q'); const acts = el('div', 'hgChActs');
  const repB = el('button', 'sec', 'Report'); repB.type = 'button'; repB.id = 'hgChReport';
  const blkB = el('button', 'sec', 'Block'); blkB.type = 'button'; blkB.id = 'hgChBlock';
  const canB = el('button', 'sec', 'Cancel'); canB.type = 'button'; canB.id = 'hgChCancel';
  acts.append(repB, blkB, canB); menu.append(mq, acts);
  const scrim = el('div', 'hgChScrim'); scrim.id = 'hgChScrim'; scrim.hidden = true;   // dims the chat under the action sheet; a tap closes it
  box.append(bar, wrap, msgEl, form, menu); scr.append(box, scrim); document.body.appendChild(scr);

  /* the core's keys (space / J = skill, WASD) must not see what is typed here; Escape closes */
  input.addEventListener('focus', () => { scr.classList.add('typing'); document.body.classList.add('hgTyping'); });
  input.addEventListener('blur', () => { scr.classList.remove('typing'); document.body.classList.remove('hgTyping'); scr.classList.remove('kb'); });
  /* the orientation from the height before the soft keyboard: an upright phone typing is wider than tall but stays upright */
  let baseH = innerHeight; const land = () => innerWidth > baseH;
  const orient = () => { scr.classList.toggle('land', land()); scr.classList.toggle('port', !land()); scr.classList.toggle('kb', document.activeElement === input && innerHeight < baseH - 100); };
  addEventListener('resize', () => { if (document.activeElement !== input) baseH = innerHeight; orient(); under(); });
  new MutationObserver(() => { if (isOpen && !scr.classList.contains('on')) close(); }).observe(scr, { attributes: true, attributeFilter: ['class'] });
  for (const t of ['keydown', 'keyup', 'keypress']) input.addEventListener(t, e => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') { if (!menu.hidden) closeMenu(); else close(); } });
  window.addEventListener('keydown', e => { if (isOpen && e.key === 'Escape') { if (!menu.hidden) closeMenu(); else close(); } });

  /* ---- buttons outside the panel ---- */
  const tBtn = el('button', 'ib'); tBtn.id = 'hgChatBtn'; tBtn.type = 'button';
  const tDot = el('b', 'hgDot'); tDot.hidden = true; tBtn.append(el('i', null, '💬'), el('span', null, 'Chat'), tDot);
  const links = G.$('titleLinks'); if (links) links.insertBefore(tBtn, links.firstChild);   // first: its dot must be on screen (landscape)
  tBtn.addEventListener('click', () => { for (const sc of document.querySelectorAll('.scr.on')) if (sc !== scr && sc.id !== 'title') sc.classList.remove('on'); open(); });
  const hb = el('button'); hb.id = 'hgChatHud'; hb.type = 'button'; hb.setAttribute('aria-label', 'Chat');
  { const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'); sv.setAttribute('viewBox', '0 0 24 24'); sv.setAttribute('width', '22'); sv.setAttribute('height', '22'); sv.setAttribute('aria-hidden', 'true');
    const pa = document.createElementNS(NS, 'path'); pa.setAttribute('d', 'M4.5 4.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.8V16.5h-1A1.5 1.5 0 0 1 3 15V6a1.5 1.5 0 0 1 1.5-1.5z');
    pa.setAttribute('fill', 'none'); pa.setAttribute('stroke', 'currentColor'); pa.setAttribute('stroke-width', '2'); pa.setAttribute('stroke-linejoin', 'round'); sv.appendChild(pa);
    for (const x of [8, 12, 16]) { const ci = document.createElementNS(NS, 'circle'); ci.setAttribute('cx', String(x)); ci.setAttribute('cy', '10.5'); ci.setAttribute('r', '1.4'); ci.setAttribute('fill', 'currentColor'); sv.appendChild(ci); }
    hb.appendChild(sv); }
  const hDot = el('i', 'hgDot'); hDot.hidden = true; hb.appendChild(hDot);
  hb.addEventListener('pointerdown', e => e.stopPropagation());
  hb.addEventListener('click', () => { try { hb.blur(); } catch (e) {} if (isOpen) close(); else open(); });
  const hx = G.$('hudExtra'); if (hx) hx.appendChild(hb);
  const paintHud = () => { hb.classList.toggle('on', hasTG()); };
  /* right under the live board (#hTR), never down onto the skill button */
  let hbTop = -1, trTop = -1, skBot = -1;
  function placeHud() {
    const tr = G.$('hTR'), sk = G.$('sk'); if (!tr || !tr.offsetHeight) return;
    const tb = tr.offsetTop + tr.offsetHeight; if (tb + 8 !== trTop) { trTop = tb + 8; scr.style.setProperty('--hgTop', trTop + 'px'); }
    let t = tb + 10;
    if (sk && sk.offsetHeight) { const skTop = sk.getBoundingClientRect().top; t = Math.min(t, Math.round(skTop) - 52);
      const bt = Math.max(8, Math.round(innerHeight - skTop + 6)); if (bt !== skBot) { skBot = bt; scr.style.setProperty('--hgBot', bt + 'px'); } }
    t = Math.max(0, Math.round(t)); if (t !== hbTop) { hbTop = t; hb.style.top = t + 'px'; }
  }

  /* ---- painting ---- */
  function paintDots() {
    const cc = chan('country'), uw = unread('world'), uc = cc ? unread(cc) : false;
    const any = isOpen ? (tab === 'world' ? uc : uw) : (uw || uc);
    tDot.hidden = !any; hDot.hidden = !any;
    wDot.hidden = !(isOpen && tab !== 'world' && uw); cDot.hidden = !(isOpen && tab !== 'country' && uc);
    tBtn.setAttribute('aria-label', any ? 'Chat, new messages' : 'Chat');
  }
  function paintTabs() {
    const c = myCountry();
    tCf.textContent = c ? flag(c) : '🏳'; tCn.textContent = c ? cname(c) : 'Country'; tC.setAttribute('aria-label', tCn.textContent);
    tW.classList.toggle('on', tab === 'world'); tC.classList.toggle('on', tab === 'country');
    tW.setAttribute('aria-selected', String(tab === 'world')); tC.setAttribute('aria-selected', String(tab === 'country'));
    input.placeholder = 'Message';
  }
  /* the line under the list: kind 'bad' (an error, the default), 'good' (done) or 'soft' (a hint) */
  function msg(codeOrNull, text, kind) {
    const t = text != null ? text : (codeOrNull ? (ERR[codeOrNull] || 'Not sent') : ''), k = t ? (kind || 'bad') : '';
    msgEl.textContent = t; msgEl.classList.toggle('bad', k === 'bad'); msgEl.classList.toggle('good', k === 'good'); msgEl.dataset.code = codeOrNull || '';
  }
  const nearBottom = () => list.scrollHeight - list.scrollTop - list.clientHeight < 12;
  function note(text, retry, pick) {
    list.textContent = ''; pill.hidden = true;
    const n = el('div', 'hgChNote'); n.id = 'hgChNote'; n.appendChild(el('div', null, text));
    if (retry) { const b = el('button', 'sec', '↻ Retry'); b.type = 'button'; b.id = 'hgChRetry'; b.addEventListener('click', retry); n.appendChild(b); }
    if (pick) { const b = el('button', 'sec', 'Profile'); b.type = 'button'; b.id = 'hgChPick'; b.addEventListener('click', () => { close(); if (G.profileUI && G.profileUI.open) G.profileUI.open(false); }); n.appendChild(b); }
    list.appendChild(n);
  }
  /* a run of messages from one sender within 5 minutes: one caption, the bubbles stacked (iMessage) */
  const cont = (m, p) => { if (!p || p.mine !== m.mine || p.name !== m.name || p.country !== m.country) return false; const a = atMs(p.at), b = atMs(m.at); return isFinite(a) && isFinite(b) && b - a < 300000; };
  function row(m, prev) {
    const r = el('div', 'hgCm' + (m.mine ? ' me' : '') + (cont(m, prev) ? ' cont' : '')); r.dataset.id = String(m.id);
    const c = el('div', 'hgCmc'), h = el('span', 'hgCmh');
    const f = flag(m.country); if (f) h.appendChild(el('span', 'f', f));
    h.appendChild(el('span', 'n', m.name || '—'));
    if (m.crown) { const cr = el('span', 'cr', '👑'); cr.title = "Last week's champion"; h.appendChild(cr); }
    const t = when(m.at); if (t) h.appendChild(el('span', 't', t));
    const ln = el('div', 'hgCml'); ln.appendChild(el('span', 'hgCmb', m.body));
    if (!m.mine) { const o = el('button', 'hgCmo', '⋯'); o.type = 'button'; o.setAttribute('aria-label', 'Report or block'); ln.appendChild(o); }
    c.append(h, ln); r.appendChild(c);
    return r;
  }
  let shownKey = '', shownCh = '';
  function paintList() {
    const ch = chan(tab), s = st(ch), key = ch + '#' + s.ver + '#' + hidden.size;
    if (key === shownKey) return;
    const first = ch !== shownCh || !list.querySelector('.hgCm'), atB = first || nearBottom(), top = list.scrollTop;
    const lastShown = +((list.querySelector('.hgCm:last-child') || {}).dataset || {}).id || 0;
    list.textContent = '';
    const ms = shown(s);
    if (!ms.length) note('No messages yet');
    else { const fr = document.createDocumentFragment(); let pv = null;
      /* the messages that arrived since the last paint of this channel pop in with a light flash (a handful at most; never on the first paint) */
      const fresh = first || !lastShown ? 0 : ms.filter(m => m.id > lastShown && !m.mine).length, pop = fresh > 0 && fresh <= 6;
      for (const m of ms) { const r = row(m, pv); if (pop && m.id > lastShown && !m.mine) r.classList.add('hgNew'); fr.appendChild(r); pv = m; } list.appendChild(fr); }
    shownKey = key; shownCh = ch;
    if (atB) { list.scrollTop = list.scrollHeight; pill.hidden = true; if (isOpen && !document.hidden) markSeen(ch); }
    else { list.scrollTop = top; if (ms.some(m => m.id > lastShown && !m.mine)) pill.hidden = false; }
  }
  /* landscape: the docked panel lies over the HUD button (under the board); hide it there so its dot does not peek out */
  const under = () => hb.classList.toggle('under', isOpen && mode === 'dock' && land());
  function render() {
    paintTabs(); under(); orient();
    if (!isOpen) { paintDots(); return; }
    scr.classList.toggle('dock', mode === 'dock'); scr.classList.toggle('full', mode === 'full');
    const ch = chan(tab); let txt = null, retry = null, pick = false, showForm = true, showTabs = true;
    if (!hasTG()) { txt = 'Open in Telegram'; showForm = false; showTabs = false; }
    else if (!online()) {
      showForm = false; showTabs = false;
      if (G.net && G.net.pending) txt = 'Connecting…';
      else { txt = 'Offline'; retry = () => { if (G.net) { const p = G.net.login(true); render(); p.then(() => { render(); kick(0); }); } }; }
    }
    else if (!ch) { txt = 'No country yet'; pick = mode === 'full'; showForm = false; }
    else {
      const s = st(ch);
      if (s.err === 'bad_channel') { txt = 'Not your country'; showForm = false; }
      else if (!s.loaded) { if (s.err) { txt = 'Not loaded'; retry = () => { fullNext[ch] = true; s.err = null; render(); kick(0); }; } else txt = 'Loading…'; }
    }
    tabsEl.hidden = !showTabs; form.hidden = !showForm;
    if (txt) { note(txt, retry, pick); shownKey = ''; shownCh = ''; }
    else paintList();
    paintDots();
  }

  /* ---- open / close / tabs ---- */
  function open(t) {
    if (t === 'world' || t === 'country') tab = t;
    if (tab === 'country' && !myCountry() && t !== 'country') tab = 'world';
    isOpen = true; mode = inRound() ? 'dock' : 'full'; fullNext = {}; fullNext.world = true; const cc = chan('country'); if (cc) fullNext[cc] = true;
    closeMenu(); msg(null); shownKey = ''; shownCh = '';
    scr.classList.add('on'); if (mode === 'dock') placeHud(); render();
    if (!online() && hasTG() && G.net && !G.net.pending) { const p = G.net.login(true); render(); p.then(() => { if (isOpen) render(); kick(0); }); }
    kick(0);
  }
  function close() {
    if (!isOpen) return;
    isOpen = false; closeMenu(); try { input.blur(); } catch (e) {} document.body.classList.remove('hgTyping');
    scr.classList.remove('on', 'dock', 'full'); msg(null); paintDots(); under();
    kick(C.CLOSED_MS);
  }
  function setTab(t) { if (t === tab) return; tab = t; closeMenu(); msg(null); shownKey = ''; render(); kick(0); }
  tW.addEventListener('click', () => setTab('world'));
  tC.addEventListener('click', () => setTab('country'));
  xB.addEventListener('click', close);
  pill.addEventListener('click', () => { list.scrollTop = list.scrollHeight; pill.hidden = true; markSeen(chan(tab)); });
  list.addEventListener('scroll', () => { if (isOpen && nearBottom() && list.querySelector('.hgCm')) { pill.hidden = true; markSeen(chan(tab)); } }, { passive: true });

  /* ---- sending ---- */
  input.addEventListener('input', () => {
    const v = input.value; if (clen(v) > MAXLEN) input.value = [...v].slice(0, MAXLEN).join('');
    const left = MAXLEN - clen(input.value);
    if (left <= 20) msg(null, left + ' left', 'soft');
    else if (msgEl.textContent && !sending) msg(null);
  });
  for (const ev of ['pointerdown', 'mousedown']) sendB.addEventListener(ev, e => e.preventDefault());   // keep the keyboard up
  form.addEventListener('submit', e => { e.preventDefault(); send(); });
  async function send() {
    if (sending) return;
    const ch = chan(tab); if (!ch) return;
    const body = input.value.trim();
    if (!body) { msg('empty'); return; }
    if (clen(body) > MAXLEN) { msg('too_long'); return; }
    if (!online()) { msg('net'); return; }
    sending = true; sendB.disabled = true;
    let r = null; try { r = await G.net.rpc('hg_chat_send', { token: null, channel: ch, body }); } catch (e) { r = null; }
    sending = false; sendB.disabled = false;
    if (r && typeof r === 'object' && r.ok) {
      if (input.value.trim() === body) input.value = '';
      msg(null);
      const m = clean(r.msg); if (m) { m.mine = true; add(ch, [m]); }
      if (isOpen && chan(tab) === ch) { shownKey = ''; render(); list.scrollTop = list.scrollHeight; pill.hidden = true; markSeen(ch); }
      kick(400);
    } else msg(r && typeof r === 'object' && r.error ? String(r.error)
      : (G.net && (!G.net.on || /session|^auth$/i.test(String(G.net.err || ''))) ? 'auth' : 'net'));   // 10_net logs in again once on 'auth'; null after that = still not signed in
  }

  /* ---- report / block: the ⋯ on a message or a long press ---- */
  let menuMsg = null, lp = null;
  function openMenu(id) {
    const ch = chan(tab), m = ch && st(ch).msgs.find(x => x.id === id);
    if (!m || m.mine) return;
    menuMsg = m;
    const f = flag(m.country); mq.textContent = (f ? f + ' ' : '') + (m.name || '—') + ': ' + m.body;
    menu.hidden = false; scrim.hidden = false; scr.classList.add('menu');
  }
  function closeMenu() { menu.hidden = true; scrim.hidden = true; scr.classList.remove('menu'); menuMsg = null; }
  scrim.addEventListener('click', closeMenu);
  canB.addEventListener('click', closeMenu);
  repB.addEventListener('click', async () => {
    const m = menuMsg; if (!m) return; closeMenu();
    const r = online() ? await G.net.rpc('hg_chat_report', { token: null, id: m.id }) : null;
    if (r && typeof r === 'object' && r.ok) {
      hidden.add(m.id); keep(HIDE_K, [...hidden].slice(-300)); shownKey = ''; render(); msg(null, 'Reported', 'good');
    } else msg(null, r && r.error ? 'Not reported' : 'Offline');
  });
  blkB.addEventListener('click', async () => {
    const m = menuMsg; if (!m) return; closeMenu();
    const r = online() ? await G.net.rpc('hg_chat_block', { token: null, name: m.name }) : null;
    if (r && typeof r === 'object' && r.ok) {
      const lo = m.name.toLowerCase();
      for (const k in store) { const s = store[k], n = s.msgs.length; s.msgs = s.msgs.filter(x => x.mine || x.name.toLowerCase() !== lo); if (s.msgs.length !== n) s.ver++; }
      shownKey = ''; render(); msg(null, 'Blocked', 'good');
    } else msg(null, r && r.error ? 'Not blocked' : 'Offline');
  });
  list.addEventListener('click', e => { const o = e.target.closest && e.target.closest('.hgCmo'), r = o && o.closest('.hgCm'); if (r) openMenu(+r.dataset.id); });
  const lpStop = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
  list.addEventListener('pointerdown', e => {
    const r = e.target.closest && e.target.closest('.hgCm'); lpStop();
    if (!r || r.classList.contains('me') || (e.target.closest && e.target.closest('.hgCmo'))) return;
    const id = +r.dataset.id; lp = { x: e.clientX, y: e.clientY, t: setTimeout(() => { lp = null; openMenu(id); }, LONG_MS) };
  });
  list.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) lpStop(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) list.addEventListener(ev, lpStop);
  list.addEventListener('contextmenu', e => { const r = e.target.closest && e.target.closest('.hgCm'); if (!r) return; e.preventDefault(); lpStop(); if (!r.classList.contains('me')) openMenu(+r.dataset.id); });

  /* ---- the game's events ---- */
  G.on('start', () => { paintHud(); hbTop = -1; if (isOpen && mode === 'full') { mode = 'dock'; shownKey = ''; render(); } });
  G.on('end', () => { if (isOpen && mode === 'dock') close(); });
  G.on('hud', placeHud);
  G.on('title', () => { paintTabs(); paintDots(); if (!isOpen && online() && Date.now() - lastOther >= C.CLOSED_MS) kick(0); });   // back from a round's slower polling
  G.on('net', on => { paintHud(); if (isOpen) { render(); if (on) kick(0); } else if (on) kick(C.FIRST_MS); });
  G.on('profile', () => {
    const cc = chan('country'); if (cc && !(cc in fullNext) && isOpen) fullNext[cc] = true;
    if (isOpen) { shownKey = ''; render(); kick(0); } else paintTabs();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && online()) kick(isOpen ? 0 : 1000); });

  Object.assign(C, {
    open, close, toggle: () => (isOpen ? close() : open()), poll: () => kick(0), render,
    channel: t => chan(t || tab), msgs: ch => (store[ch || chan(tab)] ? shown(store[ch || chan(tab)]).map(m => Object.assign({}, m)) : []),
    unread: ch => (ch ? unread(ch) : unread('world') || unread(chan('country'))), seen
  });
  Object.defineProperties(C, { tab: { get: () => tab, enumerable: true }, isOpen: { get: () => isOpen, enumerable: true }, mode: { get: () => mode, enumerable: true } });
  paintHud(); paintTabs(); paintDots();
  if (online()) kick(C.FIRST_MS);
})();
