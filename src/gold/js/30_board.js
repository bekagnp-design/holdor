/* Heavy Gold — boards (30_board.js): the round submit, the weekly / all-time boards, the title podium (src/gold/GOLD.md, UI rules).
   - On `end`, online and with a profile: hg_round_submit(token, r), r = {god, banked, rank, heroes, robs, lost, minted, day, score} (score: g3, gold x greed multiplier).
     #endExtra gets one short line (#hgWeek in #hgEnd): "🏆 #3 · 240" (this week's rank and total, the server's answer), "Connecting…"
     while it waits, "Offline · not counted" without a login, "Not counted · server" when the login worked but the call failed (e.g. a
     missing hg_* function), "Not counted · no name" without a profile, "Not counted · too soon" etc. for a refusal. Nothing else.
   - #titleExtra: the podium, one row of three glass cards #1 #2 #3 (flag + name, then 🥇/🥈/🥉 and the gold; 👑 replaces #1's medal;
     #1 tinted gold), headed "Last week" from hg_board(token, 'last'); "This week" from 'week' when last week has no rounds; nothing when
     neither has rounds or the game is offline. The end line is a glass .chip.
   - Icon buttons: 🏆 "Boards" in #titleLinks (#hgTitleBoard) and in #endLinks (#hgEndBoard).
   - The board screen (#hgBoard, GOLD.md "Design"): .sheetH "Boards" + the player count (a line person glyph, no emoji) + the round ✕
     (.xbtn #hgClose; a module's header link such as the ladder's sits before it as a round glyph like the ✕), two .seg controls (in the
     header row on a landscape phone) Week / Last week / All × Players / Countries,
     rows in a .list: rank · flag · name · gold right-aligned (my row tinted; my own row pinned under the list when I am outside the top 20),
     an empty / offline state as one muted line with a line symbol.
   - Only server data is shown (never a Telegram id: only name, country, total, rounds, players, gold, crown are read).
   - Crowns (g2): a row with crown: true (the champion, last week's #1) gets 👑 right before the flag / name, on the board and the podium.
   - G.emit('submitted', answer, r) once hg_round_submit has answered (answer = the server's JSON, or null), for the ladder.
   - G.board = { open(), close(), load(scope, fresh), render(), podium(), top3(scope) }: top3('title' | 'last' | 'week') returns the rows
     last rendered on the podium ({rank, name, country, flag, total, mine, crown}); top3('end') is [] (the end screen shows no rows). */
(function () {
  const num = v => { const n = Number(v); return isFinite(n) ? Math.round(n) : 0; };
  const fmt = v => num(v).toLocaleString('en-US');
  const code = v => { const s = String(v == null ? '' : v).toUpperCase(); return /^[A-Z]{2}$/.test(s) ? s : ''; };
  const flag = c => (typeof G.flag === 'function' ? G.flag(c) : '') || '';
  const cname = c => (typeof G.countryName === 'function' && G.countryName(c)) || c || '—';
  const arr = v => Array.isArray(v) ? v : [];
  const online = () => !!(G.net && G.net.on);
  const hasTG = () => { try { return !!(G.TG && typeof G.TG.initData === 'string' && G.TG.initData.length); } catch (e) { return false; } };
  const hasProfile = () => !!(G.profile && G.profile.name && G.profile.country);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ib = (id, icon, word) => { const b = el('button', 'ib'); b.id = id; b.type = 'button'; b.append(el('i', null, icon), el('span', null, word)); return b; };
  const MEDAL = ['', '🥇', '🥈', '🥉'];   // the podium cards, left to right (a crown replaces #1's medal)

  /* ---- styles ---- */
  /* GOLD.md "Design": an iOS dark sheet from the core's tokens and classes (.sheetH + .xbtn, .seg, .list, .chip); no boxes, no serif */
  const css = document.createElement('style');
  css.textContent = [
    '.hgScr{z-index:20}',
    '.hgB{flex:1 1 auto;min-height:0;width:min(100%,560px);display:flex;flex-direction:column;gap:12px}',
    /* the header (a grid): "Boards" + the player count on one baseline, (the ladder module's ⚔ link), the round ✕ last;
       the two .seg controls under it in portrait, between the count and the icons in a landscape phone */
    '#hgBoard .hgBtop{flex:none;display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;grid-template-areas:"h t l x" "s s s s";align-items:center;gap:10px 10px}',
    '#hgBoard .hgBtop h2{grid-area:h;align-self:baseline;line-height:44px}',   /* a 44 px line box: the title sits centred with the round buttons, the count on its baseline */
    '.hgTot{grid-area:t;align-self:baseline;min-width:0;display:flex;align-items:baseline;gap:4px;font:500 15px var(--f);color:var(--muted);white-space:nowrap;overflow:hidden;font-variant-numeric:tabular-nums}.hgTot:empty{display:none}',
    '.hgPp{flex:none;width:13px;height:13px;align-self:center;opacity:.9}',
    '.hgBtop .xbtn{grid-area:x}',
    /* a link another module puts in the header (the ladder) draws like the ✕: a round glyph button (its 52 px hit box kept; the label
       stays in the DOM for screen readers and its tests, visually hidden) */
    '#hgBoard .hgBtop>.ib{grid-area:l;margin:-4px;background:transparent;box-shadow:none;min-width:52px;min-height:52px;padding:0;display:grid;place-items:center;position:relative}',
    '#hgBoard .hgBtop>.ib i{width:30px;height:30px;border-radius:50%;background:var(--fill);display:grid;place-items:center;font:normal 15px/1 var(--f);color:var(--gold)}',
    '#hgBoard .hgBtop>.ib span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}#hgBoard .hgBtop>.ib:active i{background:var(--fill2)}',
    '.hgTabs{grid-area:s;min-width:0;display:flex;gap:8px;flex-wrap:wrap}.hgTabs[hidden]{display:none}',
    '.hgTabs .seg{flex:1 1 240px;min-width:0}.hgTabs #hgKind{flex:1 1 160px}',
    /* native-weight segmented controls: a 36 px track and a 32 px thumb drawn inside 44 px tap targets */
    '.hgTabs .seg{position:relative;isolation:isolate;background:transparent;padding:0 2px}',
    '.hgTabs .seg::before{content:"";position:absolute;left:0;right:0;top:4px;bottom:4px;border-radius:9px;background:var(--fill);z-index:-1}',
    '.hgTabs .seg>button{position:relative;isolation:isolate;min-height:44px;min-width:44px;padding:0 6px;background:transparent!important;box-shadow:none!important;font-size:13px;overflow:hidden;text-overflow:ellipsis}',
    '.hgTabs .seg>button::after{content:"";position:absolute;left:0;right:0;top:6px;bottom:6px;border-radius:7px;background:transparent;z-index:-1;transition:background .2s}',
    '.hgTabs .seg>button.on::after{background:#636366;box-shadow:0 3px 8px rgba(0,0,0,.25)}',
    /* the rows: an inset grouped list; rank, flag, name, gold right-aligned and tabular; my row tinted gold */
    '#hgBody{flex:0 1 auto;min-height:64px;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain}',
    '#hgBody.nt{flex:0 0 auto;min-height:0}',
    '.hgB .hgRow{display:grid;grid-template-columns:28px 24px minmax(0,1fr) auto;align-items:center;gap:10px;min-height:48px;padding:6px 16px;font:400 16px/1.25 var(--f);color:var(--ink)}',
    '.hgB .hgRow.c{grid-template-columns:28px 24px minmax(0,1fr) 52px minmax(76px,auto)}',
    '.hgRow .k{font:600 15px var(--f);color:var(--muted);text-align:center;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.hgRow[data-rank="1"] .k,.hgRow[data-rank="2"] .k,.hgRow[data-rank="3"] .k{color:var(--gold)}',
    '.hgRow .fl{font-size:20px;line-height:1;text-align:center}',
    '.hgRow .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.hgRow .v{text-align:right;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.hgRow .pp{display:flex;align-items:center;justify-content:flex-end;gap:3px;font:500 13px var(--f);color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.hgB .hgRow.me .n,.hgB .hgRow.me .v{color:var(--gold);font-weight:600}',
    '#hgPin{flex:none}#hgPin[hidden]{display:none}.hgB #hgPin .hgRow{grid-template-columns:minmax(28px,auto) 24px minmax(0,1fr) auto}#hgPin .k{font-size:13px}',
    /* an empty / offline / error state: one muted line with a symbol (and Retry when it helps) */
    '.hgNote{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px;font:400 15px var(--f);color:var(--muted);text-align:center}',
    '.hgB .hgNote{min-height:56px}.hgNote>div{display:flex;align-items:center;gap:8px}.hgNote svg{flex:none;width:20px;height:20px;opacity:.8}',
    '.hgNote .sec{width:auto;min-height:44px;padding:0 20px;font-size:15px}',
    /* the podium on the title: three cards in a row; medal + gold under the flag and the name; #1 tinted gold */
    '.hgPod{width:100%;display:flex;flex-direction:column;align-items:stretch;gap:6px}.hgPod[hidden]{display:none}',
    '.hgPodH{font:600 13px/1.2 var(--f);color:var(--muted);text-align:center}',
    '.hgPodRow{display:flex;justify-content:center;align-items:stretch;gap:8px;width:100%}',
    '.hgPl{flex:1 1 0;min-width:0;max-width:150px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:7px 6px;border-radius:var(--r1);background:var(--glass);-webkit-backdrop-filter:var(--blur);backdrop-filter:var(--blur);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.12);text-align:center}',
    '.hgPl .ln{display:flex;align-items:center;justify-content:center;max-width:100%;min-width:0}',
    '.hgPl .nm{display:flex;align-items:center;justify-content:center;gap:5px;max-width:100%;min-width:0;white-space:nowrap;font:600 14px/1.25 var(--f);color:var(--ink)}',
    '.hgPl .nm .n{overflow:hidden;text-overflow:ellipsis;min-width:0}.hgPl .nm .f{flex:none;font-size:1em}',
    '.hgPl .ln2{display:flex;align-items:center;justify-content:center;gap:4px}.hgPl .rk{flex:none;font-size:13px;line-height:1}',
    '.hgPl .g{font:600 13px/1.2 var(--f);color:var(--muted);font-variant-numeric:tabular-nums}',
    '.hgPl.p1{background:linear-gradient(180deg,rgba(245,196,81,.22),rgba(245,196,81,.08)),var(--glass);box-shadow:inset 0 0 0 .5px rgba(245,196,81,.45)}',
    '.hgPl.p1 .nm{font-size:15px;font-weight:700;color:var(--gold)}.hgPl.p1 .g{color:var(--ink)}',
    /* my own card: gold name text only (the gold tint and outline belong to #1) */
    '.hgPl.me:not(.p1) .nm{color:var(--gold)}',
    '.hgCr{flex:none;font-style:normal}.hgRow .n .hgCr{margin-right:.3em}.hgPl .nm .hgCr{font-size:.85em}.hgPl.crown .rk{display:none}',
    /* a narrow card (320 px wide, a short landscape window): the crown sits above the name at the card's top, so the champion's name keeps its room */
    '@media (max-width:359px),(max-height:340px){.hgPl.crown{position:relative;padding-top:13px}.hgPl .nm .hgCr{position:absolute;top:1px;left:50%;transform:translateX(-50%);font-size:11px;line-height:1}}',
    '@media (max-height:430px){.hgPl{padding:5px 6px}.hgPl .nm{font-size:13px}.hgPl.p1 .nm{font-size:14px}.hgPl .g{font-size:12px}.hgPodRow{gap:6px}.hgPod{gap:4px}}',
    /* the end screen: one glass chip */
    '.hgEnd{display:flex;justify-content:center;width:100%;min-width:0}',
    '.hgWeek{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}.hgWeek:empty{display:none}.hgWeek.soft{color:var(--muted);font-weight:500}',
    '@media (max-height:340px) and (min-aspect-ratio:4/3){#hgPod{display:none}}',
    '@media (orientation:landscape) and (max-height:540px) and (max-width:700px){.hgTabs .seg>button{font-size:12px;padding:0 4px}}',
    '@media (orientation:landscape) and (max-height:540px) and (max-width:600px){.hgTot{display:none}}',
    '@media (orientation:landscape) and (max-height:540px){.hgBtop h2{font-size:24px}.hgB{gap:8px;width:min(100%,680px)}.hgB .hgRow{min-height:44px;padding:4px 16px}' +
      '#hgBoard .hgBtop{grid-template-columns:auto auto minmax(0,1fr) auto auto;grid-template-areas:"h t s l x";column-gap:8px}.hgTabs{flex-wrap:nowrap;gap:6px}.hgTabs .seg,.hgTabs #hgKind{flex:1 1 auto}.hgTabs .seg>button{flex:1 1 auto}.hgWeek{min-height:28px}}',
    /* ---- light and motion (the owner, 2026-12-03: "lighting and animations on every page"). Only opacity / transform move; every
       glow is a pseudo-element with pointer-events:none, so no box a test taps ever moves; entrances end within 350 ms. ---- */
    '@keyframes hgRise{from{opacity:.35;transform:translateY(10px)}to{opacity:1;transform:none}}',
    '@keyframes hgRowIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '@keyframes hgMeGlow{0%{opacity:0}40%{opacity:1}100%{opacity:.5}}',
    '@keyframes hgSheen{0%,64%{transform:translateX(-140%) skewX(-18deg)}90%,100%{transform:translateX(360%) skewX(-18deg)}}',
    '@keyframes hgGlint{0%,70%,100%{scale:1;rotate:0deg}78%{scale:1.2;rotate:-10deg}86%{scale:1;rotate:0deg}}',
    '@keyframes hgPodIn{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}',
    '@keyframes hgWin{0%{opacity:0}35%{opacity:1}100%{opacity:.45}}',
    /* the sheet rises in; rows follow one by one (the first 7 staggered, the rest with the 7th) */
    '#hgBoard.on .hgB{animation:hgRise .28s cubic-bezier(.2,.8,.2,1) both}',
    '.hgB .hgRow.fx{animation:hgRowIn .22s cubic-bezier(.2,.8,.2,1) backwards;animation-delay:calc(var(--i,0) * 18ms)}',
    /* the player's own row: a gold light from the left that pulses once and stays soft */
    '.hgB .hgRow.me{isolation:isolate}.hgB .hgRow.me::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(90deg,rgba(245,196,81,.24),rgba(245,196,81,.06) 55%,rgba(245,196,81,0));opacity:.5}',
    '.hgB .hgRow.me.fx::after{animation:hgMeGlow 1.1s ease-out .15s backwards}',
    /* the top three ranks: a gold / silver / bronze halo behind the number */
    '.hgB .hgRow[data-rank="1"] .k,.hgB .hgRow[data-rank="2"] .k,.hgB .hgRow[data-rank="3"] .k{position:relative;isolation:isolate}',
    '.hgB .hgRow[data-rank="1"] .k::before,.hgB .hgRow[data-rank="2"] .k::before,.hgB .hgRow[data-rank="3"] .k::before{content:"";position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;z-index:-1;pointer-events:none;background:radial-gradient(closest-side,rgba(245,196,81,.30),rgba(245,196,81,0))}',
    '.hgB .hgRow[data-rank="2"] .k{color:#d9dee8}.hgB .hgRow[data-rank="2"] .k::before{background:radial-gradient(closest-side,rgba(217,222,232,.24),rgba(217,222,232,0))}',
    '.hgB .hgRow[data-rank="3"] .k{color:#dca06c}.hgB .hgRow[data-rank="3"] .k::before{background:radial-gradient(closest-side,rgba(220,160,108,.26),rgba(220,160,108,0))}',
    /* the segmented thumb catches the light: a soft top highlight */
    '.hgTabs .seg>button.on::after{background:linear-gradient(180deg,#717176,#5c5c61);box-shadow:0 3px 8px rgba(0,0,0,.25),inset 0 .5px 0 rgba(255,255,255,.22)}',
    /* the podium: a soft spotlight from above on every card (gold on #1, silver #2, bronze #3), a light sweep over #1 and a glint on
       its crown every few seconds; the cards rise in when the podium changes */
    '.hgPl{position:relative;overflow:hidden;isolation:isolate}',
    '.hgPl::before{content:"";position:absolute;left:50%;top:-25%;width:150%;height:90%;transform:translateX(-50%);pointer-events:none;z-index:-1;background:radial-gradient(closest-side,rgba(255,255,255,.12),rgba(255,255,255,0))}',
    '.hgPl.p1::before{background:radial-gradient(closest-side,rgba(255,220,130,.62),rgba(245,196,81,.16) 60%,rgba(245,196,81,0))}',
    '.hgPl.p2::before{background:radial-gradient(closest-side,rgba(217,222,232,.26),rgba(217,222,232,0))}.hgPl.p2{box-shadow:inset 0 0 0 .5px rgba(217,222,232,.26)}',
    '.hgPl.p3::before{background:radial-gradient(closest-side,rgba(220,160,108,.28),rgba(220,160,108,0))}.hgPl.p3{box-shadow:inset 0 0 0 .5px rgba(220,160,108,.3)}',
    '.hgPl.p1{box-shadow:inset 0 1px 0 rgba(255,216,122,.5),inset 0 0 0 .5px rgba(245,196,81,.55),0 6px 22px rgba(245,196,81,.16)}',
    '.hgPl.p1::after{content:"";position:absolute;top:-10%;bottom:-10%;left:0;width:38%;pointer-events:none;background:linear-gradient(90deg,rgba(255,240,200,0),rgba(255,240,200,.26),rgba(255,240,200,0));transform:translateX(-140%) skewX(-18deg);animation:hgSheen 5.6s ease-in-out 1.2s infinite}',
    '.hgPl.p1 .hgCr{animation:hgGlint 5.6s ease-in-out 1.2s infinite}',
    '.hgPod.fx .hgPl{animation:hgPodIn .24s cubic-bezier(.2,.8,.2,1) backwards}.hgPod.fx .hgPl.p2{animation-delay:50ms}.hgPod.fx .hgPl.p3{animation-delay:90ms}',
    /* the end chip: a gold light behind "🏆 #3 · 240" when the server has counted the round */
    '.hgWeek{position:relative;isolation:isolate}.hgWeek.win{box-shadow:inset 0 0 0 .5px rgba(245,196,81,.5)}',
    '.hgWeek.win::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:inherit;background:radial-gradient(120% 140% at 50% 0%,rgba(245,196,81,.30),rgba(245,196,81,0) 70%);animation:hgWin .9s ease-out both}',
    /* covered by a sheet or the arena: the endless light loops on the title stop (no work under a blurred sheet) */
    'body:has(.scr.on:not(#title)) .hgPl.p1::after,body:has(.scr.on:not(#title)) .hgPl.p1 .hgCr{animation-play-state:paused}',
    '@media (prefers-reduced-motion:reduce){#hgBoard.on .hgB,.hgB .hgRow.fx,.hgB .hgRow.me.fx::after,.hgPl.p1::after,.hgPl.p1 .hgCr,.hgPod.fx .hgPl,.hgWeek.win::after{animation:none!important}.hgWeek.win::after{opacity:.5}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---- data ---- */
  const cache = {}, inflight = {};
  function load(scope, fresh) {
    const c = cache[scope];
    if (!fresh && c && Date.now() - c.at < 30000) return Promise.resolve(c.d);
    if (inflight[scope]) return inflight[scope];
    if (!online()) return Promise.resolve(null);
    inflight[scope] = G.net.rpc('hg_board', { token: null, scope }).then(d => {
      if (d && typeof d === 'object' && !Array.isArray(d) && !d.error) { cache[scope] = { at: Date.now(), d }; return d; }
      return null;
    }).catch(() => null).then(d => { delete inflight[scope]; return d; });
    return inflight[scope];
  }
  const players = d => arr(d && d.players).map((p, i) => ({ rank: i + 1, name: String((p && p.name) || ''), country: code(p && p.country), total: num(p && p.total), rounds: num(p && p.rounds), mine: !!(p && p.mine), crown: !!(p && p.crown === true) }));
  const crown = () => { const c = el('span', 'hgCr', '👑'); c.title = "Last week's champion"; return c; };
  const countries = d => arr(d && d.countries).map(c => ({ country: code(c && c.country), players: num(c && c.players), rounds: num(c && c.rounds), gold: num(c && c.gold) }))
    .sort((a, b) => b.gold - a.gold || b.players - a.players || b.rounds - a.rounds);
  const shown = { title: [], last: [], week: [] };
  const top3rows = d => players(d).slice(0, 3).map(p => ({ rank: p.rank, name: p.name, country: p.country, flag: flag(p.country), total: p.total, mine: p.mine, crown: p.crown }));

  /* ---- the title podium ---- */
  /* the podium sits first in #titleExtra while it has rows, and is taken out otherwise (an empty #titleExtra stays hidden) */
  const pod = el('div', 'hgPod'); pod.id = 'hgPod'; pod.hidden = true;
  const tEx = G.$('titleExtra');
  const podHide = () => { pod.hidden = true; pod.textContent = ''; pod.dataset.sig = ''; if (pod.parentNode) pod.parentNode.removeChild(pod); shown.title = []; shown.last = []; };
  let podSeq = 0;
  async function podium() {
    const my = ++podSeq;
    if (!online()) { podHide(); return; }
    let scope = 'last', d = await load('last'), rows = top3rows(d);
    if (!rows.length) { scope = 'week'; d = await load('week'); rows = top3rows(d); }
    if (my !== podSeq) return;
    if (!rows.length || !online()) { podHide(); return; }
    if (tEx && tEx.firstChild !== pod) tEx.insertBefore(pod, tEx.firstChild);
    const sig = scope + rows.map(p => p.rank + p.name + p.country + p.total + (p.mine ? 1 : 0) + (p.crown ? 1 : 0)).join('|');
    if (pod.hidden || pod.dataset.sig !== sig) { pod.classList.remove('fx'); void pod.offsetWidth; pod.classList.add('fx'); }   // the cards rise in only when the podium changes
    pod.dataset.sig = sig;
    pod.textContent = '';
    pod.dataset.scope = scope;
    pod.appendChild(el('div', 'hgPodH', scope === 'last' ? 'Last week' : 'This week'));
    const row = el('div', 'hgPodRow');
    for (const p of rows) {
      const b = el('div', 'hgPl p' + p.rank + (p.mine ? ' me' : '') + (p.crown ? ' crown' : '')); b.dataset.rank = p.rank;
      const nm = el('div', 'nm');
      if (p.crown) nm.appendChild(crown());
      if (p.flag) nm.appendChild(el('span', 'f', p.flag));
      nm.appendChild(el('span', 'n', p.name));
      const ln = el('div', 'ln'); ln.appendChild(nm); b.appendChild(ln);
      const ln2 = el('div', 'ln2'); if (MEDAL[p.rank]) ln2.appendChild(el('span', 'rk', MEDAL[p.rank])); ln2.appendChild(el('span', 'g', fmt(p.total))); b.appendChild(ln2);
      row.appendChild(b);
    }
    pod.appendChild(row); pod.hidden = false;
    shown.title = rows; shown[scope] = rows; if (scope === 'week') shown.last = [];
  }

  /* ---- the end screen: one line ---- */
  const endBox = el('div', 'hgEnd'); endBox.id = 'hgEnd';
  const weekEl = el('div', 'chip hgWeek'); weekEl.id = 'hgWeek';
  endBox.appendChild(weekEl);
  const eEx = G.$('endExtra'); if (eEx) eEx.appendChild(endBox);
  const OFF = 'Offline · not counted', SRV = 'Not counted · server';
  const ERR = { too_fast: 'Not counted · too soon', bad_round: 'Not counted', no_profile: 'Not counted · no name' };
  const line = (t, soft) => { weekEl.textContent = t; weekEl.classList.toggle('soft', !!soft); weekEl.classList.toggle('win', !soft && /^🏆/.test(t)); };
  let endSeq = 0;
  G.on('start', () => { endSeq++; });
  G.on('end', (S, res) => { submit(res).catch(() => line(OFF, true)); });
  async function submit(res) {
    const my = ++endSeq;
    if (!res || typeof res !== 'object') { line(OFF, true); return; }
    const r = { god: String(res.god || ''), banked: num(res.bank), rank: num(res.rank), heroes: num(res.of), robs: num(res.robs), lost: num(res.lost), minted: num(res.minted), score: num(res.score != null ? res.score : res.bank),
      day: G.dayGod && G.dayGod.key ? String(G.dayGod.key) : '' };
    if (!G.net) { line(OFF, true); return; }
    if (!hasProfile()) { line(ERR.no_profile, true); return; }
    line('Connecting…', true);
    let on = online(); if (!on && hasTG()) { try { on = await G.net.login(); } catch (e) { on = false; } }
    if (my !== endSeq) return;
    if (!on) { line(OFF, true); return; }
    const x = await G.net.rpc('hg_round_submit', { token: null, r });
    try { G.emit('submitted', x, r); } catch (e) {}   // the server has answered (x: its answer, or null): the ladder's end line asks now
    if (my !== endSeq) return;
    if (x && x.ok && x.week) { const w = x.week; line('🏆 #' + fmt(w.rank) + ' · ' + fmt(w.total)); delete cache.week; delete cache.all; }
    else if (x && x.error) line(ERR[x.error] || 'Not counted', true);
    else line(online() ? SRV : OFF, true);   // logged in but no answer (a missing hg_* function, a 5xx, a timeout): not "offline"
    if (scr.classList.contains('on')) { render(); fetchScope(true); }
  }

  /* ---- the board screen ---- */
  const scr = el('div', 'scr hgScr'); scr.id = 'hgBoard';
  const box = el('div', 'hgB');
  const top = el('div', 'sheetH hgBtop'); const h2 = el('h2', null, 'Boards'); const tot = el('div', 'hgTot'); tot.id = 'hgTot';
  const closeB = el('button', 'xbtn'); closeB.id = 'hgClose'; closeB.type = 'button'; closeB.setAttribute('aria-label', 'Close');
  top.append(h2, tot, closeB);   // the .seg controls join the header grid below (their own row in portrait)
  const tabs = el('div', 'hgTabs'); tabs.id = 'hgTabs';
  const seg = (id, items) => { const s = el('div', 'seg'); s.id = id; s.setAttribute('role', 'tablist'); for (const [k, t] of items) { const b = el('button', null, t); b.type = 'button'; b.dataset.k = k; b.setAttribute('role', 'tab'); s.appendChild(b); } return s; };
  const segScope = seg('hgScope', [['week', 'Week'], ['last', 'Last week'], ['all', 'All']]), segKind = seg('hgKind', [['players', 'Players'], ['countries', 'Countries']]);
  tabs.append(segScope, segKind); top.insertBefore(tabs, closeB);
  const body = el('div', 'list hgBody'); body.id = 'hgBody';
  const pin = el('div', 'list hgPin'); pin.id = 'hgPin'; pin.hidden = true;
  box.append(top, body, pin); scr.appendChild(box); document.body.appendChild(scr);
  let scope = 'week', kind = 'players', state = {};   // state[scope] = 'loading' | 'error'
  let fx = false, fxUntil = 0;   // the next paint that has rows lets them rise in one by one (after an open or a tab change);
  /* a cached fetch paints again a moment later (a microtask): repaints inside that short window rise in too, or the stagger is lost */
  segScope.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; scope = b.dataset.k; fx = true; render(); fetchScope(); });
  segKind.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; kind = b.dataset.k; fx = true; render(); });
  closeB.addEventListener('click', () => close());

  const cell = (cls, text) => el('span', cls, text);
  /* a line person glyph in currentColor (the 👤 emoji draws blue, off the palette) before a player count */
  const person = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'hgPp'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4 21a8 8 0 0 1 16 0Z" fill="currentColor"/>'; return s; };
  const count = (e, n, label) => { e.textContent = ''; e.append(person(), fmt(n)); e.setAttribute('aria-label', fmt(n) + ' ' + label); return e; };
  /* SF-like line symbols (inline SVG: no text, so a note's textContent stays the words) */
  const SYM = {
    empty: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4m8-4h3a3 3 0 0 1-3 4M12 13v4m-4 3h8"/>',
    off: '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.5-2.6M19 13a10 10 0 0 0-2.3-1.6M2 9.5a15 15 0 0 1 4.1-2.6M22 9.5A15 15 0 0 0 11 5.1"/><circle cx="12" cy="20" r=".6"/>',
    tg: '<path d="M21 4 3 11l6 2 2 6 3-4 5 4 2-15ZM9 13l9-6"/>',
    err: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5m0 3.2v.3"/>',
    wait: '<path d="M12 3a9 9 0 1 0 9 9"/>'
  };
  const symOf = t => /^No rounds/.test(t) ? 'empty' : /Telegram/.test(t) ? 'tg' : /^Offline/.test(t) ? 'off' : /error/i.test(t) ? 'err' : 'wait';
  function note(text, retry) {
    const n = el('div', 'hgNote'), line = el('div');
    line.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SYM[symOf(text)] + '</svg>';
    line.append(text); n.appendChild(line);
    if (retry) { const b = el('button', 'sec', '↻ Retry'); b.type = 'button'; b.id = 'hgRetry'; b.addEventListener('click', () => { delete state[scope]; open(true); }); n.appendChild(b); }
    body.appendChild(n);
  }
  function pRow(p, rank) {
    const r = el('div', 'hgRow' + (p.mine ? ' me' : '')); r.dataset.rank = rank;
    const n = cell('n'); if (p.crown) { n.appendChild(crown()); r.classList.add('crown'); } n.append(p.name);
    r.append(cell('k', String(rank)), cell('fl', flag(p.country)), n, cell('v', fmt(p.total)));
    return r;
  }
  function render() {
    paint(); const rows = body.querySelectorAll('.hgRow'); body.classList.toggle('nt', !rows.length);
    if ((fx || performance.now() < fxUntil) && rows.length) { if (fx) { fx = false; fxUntil = performance.now() + 150; } [...rows, ...pin.querySelectorAll('.hgRow')].forEach((r, i) => { r.style.setProperty('--i', Math.min(i, 6)); r.classList.add('fx'); }); }
  }
  function paint() {
    for (const b of segScope.children) { b.classList.toggle('on', b.dataset.k === scope); b.setAttribute('aria-selected', String(b.dataset.k === scope)); }
    for (const b of segKind.children) { b.classList.toggle('on', b.dataset.k === kind); b.setAttribute('aria-selected', String(b.dataset.k === kind)); }
    body.textContent = ''; pin.hidden = true; pin.textContent = ''; tot.textContent = '';
    if (!online()) {
      tabs.hidden = true;
      if (!hasTG()) note('Open in Telegram');
      else if (G.net && G.net.pending) note('Connecting…');
      else note('Offline', true);
      return;
    }
    tabs.hidden = false;
    const c = cache[scope];
    if (!c) { if (state[scope] === 'error') note('Server error', true); else note('Loading…'); return; }
    const d = c.d, t = d.totals || {};
    count(tot, t.players, 'players');
    if (kind === 'players') {
      const ps = players(d);
      if (!ps.length) note('No rounds yet');
      for (const p of ps) body.appendChild(pRow(p, p.rank));
      const me = d.me && typeof d.me === 'object' ? d.me : null, inList = ps.some(p => p.mine);
      if (me && num(me.rank) > 0 && (!inList || num(me.rank) > 20) && hasProfile()) {
        pin.appendChild(pRow({ name: G.profile.name, country: G.profile.country, total: me.total, mine: true, crown: false }, '#' + fmt(me.rank)));
        pin.hidden = false;
      }
    } else {
      const cs = countries(d);
      if (!cs.length) { note('No rounds yet'); return; }
      const mine = hasProfile() ? G.profile.country : '';
      cs.forEach((c, i) => {
        const r = el('div', 'hgRow c' + (c.country && c.country === mine ? ' me' : '')); r.dataset.cc = c.country; r.dataset.rank = i + 1;
        r.append(cell('k', String(i + 1)), cell('fl', flag(c.country)), cell('n', cname(c.country)), count(cell('pp'), c.players, 'players'), cell('v', fmt(c.gold)));
        body.appendChild(r);
      });
    }
  }
  async function fetchScope(fresh) {
    if (!online()) return;
    const sc = scope; if (!cache[sc] || fresh) state[sc] = 'loading';
    const d = await load(sc, !!fresh);
    state[sc] = d ? 'ok' : 'error';
    if (scr.classList.contains('on') && scope === sc) render();
  }
  async function open(fresh) {
    fresh = fresh === true;
    scr.classList.add('on'); body.scrollTop = 0; fx = true; render();
    if (!online() && hasTG() && G.net) { const p = G.net.login(true); render(); await p; render(); }   // "Connecting…" while the login runs
    fetchScope(fresh);
  }
  function close() { scr.classList.remove('on'); }

  /* ---- the icon buttons ---- */
  const tBtn = ib('hgTitleBoard', '🏆', 'Boards'), endBtn = ib('hgEndBoard', '🏆', 'Boards');
  const links = G.$('titleLinks'), helpB = G.$('helpB');   // before Rules: Rules stays the last icon
  if (links) { if (helpB && helpB.parentNode === links) links.insertBefore(tBtn, helpB); else links.appendChild(tBtn); }
  const eLinks = G.$('endLinks'); if (eLinks) eLinks.appendChild(endBtn);
  tBtn.addEventListener('click', () => open()); endBtn.addEventListener('click', () => open());

  G.on('net', on => { podium(); if (scr.classList.contains('on')) { render(); if (on) fetchScope(); } });
  G.on('title', () => podium());
  G.on('profile', () => { if (scr.classList.contains('on')) render(); });
  G.board = { open, close, load, render, podium, top3: s => (s === 'end' ? [] : (shown[s || 'title'] || [])).map(r => Object.assign({}, r)) };
  if (online()) podium();
})();
