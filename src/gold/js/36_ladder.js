/* Heavy Gold — the country ladder and the champion's crown (36_ladder.js; src/gold/GOLD.md, "Wave 5").
   Server: hg_ladder(token) → {week_start, week_end, iso_week, ladder:[{pos, country, real, bots, score, rounds, opp, opp_score, side, crown}],
           mine:{country, pos, opp, score, opp_score, side, ends_at} | null, last:[{week, a, b, a_score, b_score, winner}]}.
   - GOLD.md "UI rules" (the owner: "too much text"): icons and numbers, 1–3 word labels, no rule paragraphs.
   - The ladder screen (#lgLadder, GOLD.md "Design": an iOS sheet): a ⚔️ "Ladder" icon button (.ib #lgBtn) in #titleLinks, right after
     the 💬 chat icon, with a badge (#lgBadge) "#5" and a dot for the duel (green he leads, red he trails, gold a tie), and a tinted
     "⚔️ Ladder" capsule in the board screen's header (#lgFromBoard). The header is a .sheetH: "Ladder", a "⏳ 3 d 4 h" chip and the
     round ✕ (.xbtn #lgClose). Under it this week's duel as a hero card (#lgMine: your flag, score and place · VS and the margin ·
     the rival's; data-line = "🇬🇪 120 : 98 🇹🇷 +22"), or one line "🇬🇪 #1 · Rest" / "🇬🇪 · Play to join". The countries as inset
     grouped lists, one per pair (.list.lgDuel): #pos, flag, name (👑 for #1), "👤 2" (real players), the score right-aligned and
     tabular (integers; a decimal only when a pair would read equal; the leader's in gold), a hairline with a "VS" chip between the
     two ("=" on a tie: the higher place holds); "👤 9 · Rest" for a country without a duel; the player's country tinted and scrolled
     into view. Last week (#lgLastWeek, a compact list under the list; the left column in landscape): "🇬🇪 95 : 70 🇧🇷 ▲" (winner
     first, ▲ the lower one moved up). A tap on a country opens it: "🤖 bot1 · bot2 · bot3 · 7 rounds" (bots: members that never add gold).
   - The end screen: one line in #endExtra (#lgEnd, after the board module's hg_round_submit has answered: its
     G.emit('submitted', answer, r); then a fresh hg_ladder): "⚔️ 🇬🇪 135 : 98 🇹🇷 +37" (the margin; "=" on a tie). The title shows
     no line, only the badge. Nothing when offline, when the player's country is not on the ladder, or when it rests (the badge then shows "#pos").
   - The crown: G.profile.crown = the player is the champion, read from the 'last' board (his own row, mine: true, carries crown: true;
     G.board.load shares the podium's request) on every login and again when hg_ladder names a new week; hg_profile_get's crown is
     asked instead only when there is no board module. Cleared offline. In the arena a small crown is drawn above the hero's own
     circle, above his name (the core's drawP writes the name at sy - r - 18), and above his Loki decoys. Board rows and the podium
     get 👑 in 30_board.js. G.net.rpc is not wrapped.
   - Only server data is shown; no Telegram id is read. Every text goes in with textContent.
   - G.ladder = { open(), close(), load(fresh), refresh(fresh) (the badge), data (the last normalised answer), text(D) (the line, '' when none),
     drawCrown(ctx, x, y, alpha, width), crownDrawn (a counter), crownAt / decoyAt ({x, y, w, h} on the screen: the last crown drawn over the
     hero / over his decoy) }. When a fresh hg_ladder answer names a new week, the crown is asked again (the champion changes). */
(function () {
  const G = window.G; if (!G || !G.on) return;
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
  const int = v => Math.round(num(v));
  const code = v => { const s = String(v == null ? '' : v).toUpperCase(); return /^[A-Z]{2}$/.test(s) ? s : ''; };
  const flag = c => (typeof G.flag === 'function' ? G.flag(c) : '') || '';
  const cname = c => (typeof G.countryName === 'function' && G.countryName(c)) || c || '—';
  const arr = v => Array.isArray(v) ? v : [];
  const fmt = v => int(v).toLocaleString('en-US');
  /* scores as integers; a pair whose numbers differ but round equal gets 1 (then 2) decimals */
  const dp = (a, b) => { if (b == null || num(a) === num(b)) return 0; for (let d = 0; d < 2; d++) { const f = 10 ** d; if (Math.round(num(a) * f) !== Math.round(num(b) * f)) return d; } return 2; };
  const fmtS = (v, d) => { const f = 10 ** (d || 0); return (Math.round(num(v) * f) / f).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d || 0 }); };
  const pl = (n, one, many) => fmt(n) + ' ' + (int(n) === 1 ? one : many);
  const online = () => !!(G.net && G.net.on);
  const hasTG = () => { try { return !!(G.TG && typeof G.TG.initData === 'string' && G.TG.initData.length); } catch (e) { return false; } };
  const myCC = () => (G.profile && code(G.profile.country)) || '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const $ = id => document.getElementById(id);
  const TTL = 30000;

  /* ---- styles ---- */
  const css = document.createElement('style');
  css.textContent = [
    /* GOLD.md "Design": an iOS sheet. .sheetH "Ladder" + ⏳ chip + .xbtn; this week's duel as a hero card (two flags, two scores, VS);
       the ladder as inset grouped lists (one per pair: #pos, flag, name, the score right-aligned and tabular; your country tinted);
       last week as a compact list */
    '.lgScr{z-index:21}',
    '.lgBox{flex:1 1 auto;min-height:0;width:min(100%,640px);display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-areas:"head" "mine" "list" "last";gap:12px}',
    '.lgHead{grid-area:head;min-height:44px}.lgHead h2{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.lgEnds{margin-left:auto;flex:none;min-height:30px;padding:0 12px;background:var(--fill);box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none;font:600 13px var(--f);color:var(--muted);white-space:nowrap}.lgEnds:empty{display:none}',
    '.lgHead .xbtn{flex:none;margin-right:-6px}',
    /* the hero card: you on the left, the rival on the right, VS and the margin between */
    '.lgMine{grid-area:mine;display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:8px;padding:14px 16px;border-radius:var(--r2);background:radial-gradient(120% 160% at 50% 0%,rgba(245,196,81,.16),rgba(245,196,81,0) 70%),var(--card);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.08);overflow:hidden}.lgMine[hidden]{display:none}',
    '.lgMine .sd{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}.lgMine .fl{font-size:34px;line-height:1.05}',
    '.lgMine .sc{font:800 30px/1.05 var(--f);letter-spacing:-.02em;color:var(--ink);font-variant-numeric:tabular-nums}.lgMine .sc.lead{color:var(--gold)}',
    '.lgMine .p{font:500 12px/1.2 var(--f);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
    '.lgMine .mid{display:flex;flex-direction:column;align-items:center;gap:6px}.lgMine .vs{font:800 13px/1 var(--f);letter-spacing:.08em;color:var(--muted)}',
    '.lgMine .l,.lgLine .l{border-radius:999px;font-weight:700}.lgMine .l{padding:4px 10px;font-size:13px;background:var(--fill);color:var(--muted)}',
    '.lgMine .l.up,.lgLine .l.up{color:var(--green)}.lgMine .l.up{background:rgba(48,209,88,.16)}.lgMine .l.down,.lgLine .l.down{color:var(--red)}.lgMine .l.down{background:rgba(255,69,58,.16)}',
    '.lgMine .l.tie,.lgLine .l.tie{color:var(--gold)}.lgMine .l.tie{background:rgba(245,196,81,.16)}',
    '.lgMine.one{display:flex;justify-content:center;padding:12px 16px;font:600 17px/1.3 var(--f);color:var(--ink);white-space:nowrap;text-overflow:ellipsis}',
    /* the ladder: one inset list per pair */
    '.lgBody{grid-area:list;min-height:64px;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;overscroll-behavior:contain;display:flex;flex-direction:column;gap:10px}',
    '.lgDuel{flex:none}',
    '.lgDuel>.lgRow{display:grid;grid-template-columns:30px 26px minmax(0,1fr) auto;grid-template-areas:"k fl nm sc";align-content:center;align-items:center;column-gap:10px;width:100%;min-height:52px;padding:7px 16px;border:0;background:transparent;color:var(--ink);font:400 16px/1.25 var(--f);text-align:left;cursor:pointer;touch-action:pan-y;transition:background .15s}',
    '.lgDuel>.lgRow.open{grid-template-areas:"k fl nm sc" ". . ex ex"}',
    '.lgDuel>.lgRow.me{background:rgba(245,196,81,.1)}.lgDuel>.lgRow:active{background:var(--fill2)}',
    '.lgRow .k{grid-area:k;font:600 15px var(--f);color:var(--muted);font-variant-numeric:tabular-nums}.lgRow .fl{grid-area:fl;font-size:22px;line-height:1}',
    '.lgRow .nm{grid-area:nm;display:flex;flex-direction:column;min-width:0;gap:1px}.lgRow .n{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.lgRow .m{display:flex;align-items:center;gap:3px;font:400 13px/1.25 var(--f);color:var(--muted);overflow:hidden;white-space:nowrap;font-variant-numeric:tabular-nums}.lgRow .m .rs{color:var(--dim)}',
    '.lgRow .m svg{flex:none;width:12px;height:12px;fill:currentColor}',
    '.lgRow .sc{grid-area:sc;font:700 18px/1 var(--f);color:var(--muted);text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.lgRow .sc.lead,.lgDuel.rest .lgRow .sc{color:var(--gold)}',
    '.lgRow .ex{grid-area:ex;display:none;font:400 13px/1.35 var(--f);color:var(--muted);padding-top:4px;white-space:normal}.lgRow.open .ex{display:block}',
    '.lgRow.me .k{color:var(--gold)}',
    /* between a pair: a hairline with a small VS chip ("=" on a tie) */
    '.lgDuel>.lgVs{display:flex;align-items:center;gap:8px;min-height:0;height:16px;padding:0 16px 0 56px;pointer-events:none}',
    '.lgDuel>.lgVs::before,.lgDuel>.lgVs::after{content:"";position:static;flex:1 1 0;height:.5px;background:var(--sep)}.lgVs+.lgRow::before{display:none}',
    '.lgVs .x{flex:none;font:700 11px/1 var(--f);letter-spacing:.06em;color:var(--muted);background:var(--card2);padding:3px 8px;border-radius:999px;box-shadow:inset 0 0 0 .5px rgba(255,255,255,.1)}',
    /* last week: a compact list */
    '.lgLast{grid-area:last;min-height:0;max-height:30vh;overflow-y:auto;display:flex;flex-direction:column}.lgLast:empty{display:none}',
    '.lgLastH{font:600 13px/1.2 var(--f);color:var(--muted);padding:0 16px 6px}',
    /* a row: flag · score | : | score · flag · ▲, on a fixed grid so the colons line up from row to row */
    '.lgLastL{flex:none}.lgLastL>.lgLastR{display:grid;grid-template-columns:22px minmax(0,4.5em) 6px minmax(0,4.5em) 22px 12px;justify-content:center;column-gap:6px;min-height:36px;padding:6px 12px;font:500 15px/1.3 var(--f);color:var(--ink);white-space:nowrap;font-variant-numeric:tabular-nums}',
    '.lgLastR .f{font-size:18px;line-height:1;text-align:center}.lgLastR .a{text-align:right;font-weight:700}.lgLastR .c{text-align:center;color:var(--dim)}.lgLastR .b{color:var(--muted)}.lgLastR .up{color:var(--green);font-size:12px;text-align:right}',
    '.lgNote{margin:auto 0;padding:24px 12px;text-align:center;font:400 15px/1.4 var(--f);color:var(--muted);display:flex;flex-direction:column;align-items:center;gap:12px}.lgNote .sec{width:auto;min-width:140px;padding:0 20px}',
    /* the end line: one short line */
    '.lgLine{font:600 15px/1.3 var(--f);color:var(--ink);text-align:center;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}',
    '.lgLine .s{font-weight:700;color:var(--gold)}',
    /* the badge on the title's ⚔️ icon: the place and a dot for the duel (green you lead, red you trail, gold a tie) */
    '#lgBtn{position:relative}.lgBadge{position:absolute;top:-8px;right:-10px;min-width:22px;height:20px;padding:0 5px;border-radius:999px;background:var(--card2);color:var(--ink);font:700 12px/20px var(--f);letter-spacing:0;white-space:nowrap;pointer-events:none;display:flex;align-items:center;justify-content:center;gap:3px;box-shadow:0 0 0 2px var(--bg),inset 0 0 0 .5px rgba(255,255,255,.14);font-variant-numeric:tabular-nums}',
    '.lgBadge.up::after,.lgBadge.down::after,.lgBadge.tie::after{content:"";width:6px;height:6px;border-radius:50%;background:var(--gold)}',
    '.lgBadge.up::after{background:var(--green)}.lgBadge.down::after{background:var(--red)}.lgBadge[hidden]{display:none}',
    /* the board header's link: a tinted capsule, not a box */
    '#lgFromBoard{margin-left:auto;flex:none;align-self:center;display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 14px;border:0;border-radius:999px;background:var(--fill);color:var(--gold);font:600 15px var(--f);cursor:pointer;white-space:nowrap;transition:transform .12s}',
    '@media (max-width:379px),(orientation:landscape) and (max-height:540px) and (max-width:700px){#lgFromBoard{position:relative;width:44px;padding:0;justify-content:center}#lgFromBoard span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}}',
    '#lgFromBoard:active{transform:scale(.96)}#lgFromBoard i{font-style:normal;font-size:15px;line-height:1}',
    /* a short landscape window: the header across, the duel and last week on the left, the list on the right */
    '@media (orientation:landscape) and (max-height:540px){.lgBox{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);grid-template-rows:auto auto minmax(0,1fr);grid-template-areas:"head head" "mine list" "last list";gap:8px 16px;width:min(100%,860px)}',
    '.lgLast{max-height:none;align-self:stretch}.lgHead h2{font-size:24px}',
    '.lgMine{padding:10px 12px;gap:6px}.lgMine .fl{font-size:26px}.lgMine .sc{font-size:24px}.lgMine .mid{gap:4px}.lgMine.one{font-size:15px;padding:10px 12px}',
    '.lgLastL>.lgLastR{min-height:32px;padding:4px 12px;font-size:14px}.lgLastH{padding-bottom:4px}.lgDuel>.lgRow{min-height:48px;padding:4px 14px}}',
    '@media (max-aspect-ratio:1/1) and (max-height:600px){.lgLast{max-height:18vh}.lgBox{gap:8px}.lgMine{padding:8px 12px}.lgMine .fl{font-size:24px}.lgMine .sc{font-size:22px}}',
    /* ---- light and motion (the owner, 2026-12-03). Only opacity / transform move; the glows are pseudo-elements (pointer-events:none);
       entrances end within 350 ms and run once per open, not on every refresh. ---- */
    '@keyframes lgRise{from{opacity:.35;transform:translateY(10px)}to{opacity:1;transform:none}}',
    '@keyframes lgIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '@keyframes lgFill{from{transform:scaleX(0)}to{transform:scaleX(1)}}',
    '@keyframes lgPulse{0%{transform:scale(.7);opacity:0}60%{transform:scale(1.12);opacity:1}100%{transform:none;opacity:1}}',
    '@keyframes lgLead{0%{text-shadow:0 0 0 rgba(245,196,81,0)}45%{text-shadow:0 0 14px rgba(245,196,81,.7)}100%{text-shadow:0 0 0 rgba(245,196,81,0)}}',
    '@keyframes lgGlow{0%{opacity:0}40%{opacity:1}100%{opacity:.5}}',
    '@keyframes lgSheen{0%,60%{transform:translateX(-140%) skewX(-18deg)}88%,100%{transform:translateX(380%) skewX(-18deg)}}',
    '#lgLadder.on .lgBox{animation:lgRise .28s cubic-bezier(.2,.8,.2,1) both}',
    /* the hero card: a top light, a slow sweep, and the duel as two bars that fill from both ends (the player's gold, the rival's
       silver; --a = the player's share) with a bright tip */
    '.lgMine{position:relative;isolation:isolate}',
    '.lgMine[data-k] .bar{position:absolute;bottom:4px;height:3px;border-radius:3px;pointer-events:none}',
    '.lgMine .bar.a{left:16px;width:calc((100% - 36px) * var(--a,.5));transform-origin:0 50%;background:linear-gradient(90deg,rgba(245,196,81,.55),#f5c451 82%,#fff3cf)}',
    '.lgMine .bar.b{right:16px;width:calc((100% - 36px) * (1 - var(--a,.5)));transform-origin:100% 50%;background:linear-gradient(270deg,rgba(235,235,245,.22),rgba(235,235,245,.5) 82%,rgba(255,255,255,.85))}',
    '.lgMine[data-k="up"] .bar.a{box-shadow:0 0 10px rgba(245,196,81,.45)}.lgMine[data-k="down"] .bar.b{box-shadow:0 0 10px rgba(235,235,245,.3)}',
    '.lgMine::after{content:"";position:absolute;top:0;bottom:0;left:0;width:30%;z-index:-1;pointer-events:none;background:linear-gradient(90deg,rgba(255,236,190,0),rgba(255,236,190,.09),rgba(255,236,190,0));transform:translateX(-140%) skewX(-18deg);animation:lgSheen 6.5s ease-in-out 1s infinite}',
    '.lgMine.one::after{display:none}',
    '.lgMine .l.up{box-shadow:0 0 12px rgba(48,209,88,.28)}.lgMine .l.down{box-shadow:0 0 12px rgba(255,69,58,.26)}.lgMine .l.tie{box-shadow:0 0 12px rgba(245,196,81,.28)}',
    '.lgMine.fx{animation:lgIn .26s cubic-bezier(.2,.8,.2,1) backwards}',
    '.lgMine.fx .bar{animation:lgFill .34s cubic-bezier(.2,.8,.2,1) backwards}',
    '.lgMine.fx .sc.lead{animation:lgLead .5s ease-out .18s backwards}',
    '.lgMine.fx .l{animation:lgPulse .32s cubic-bezier(.2,.8,.2,1) backwards}',
    /* the pairs rise in one by one; the player's country gets a gold light that pulses once */
    '.lgDuel.fx{animation:lgIn .22s cubic-bezier(.2,.8,.2,1) backwards;animation-delay:calc(var(--i,0) * 20ms)}',
    '.lgDuel>.lgRow.me{isolation:isolate}.lgDuel>.lgRow.me::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(90deg,rgba(245,196,81,.22),rgba(245,196,81,.05) 55%,rgba(245,196,81,0));opacity:.5}',
    '.lgDuel.fx>.lgRow.me::after{animation:lgGlow 1.1s ease-out .15s backwards}',
    '.lgVs .x{box-shadow:inset 0 0 0 .5px rgba(255,255,255,.1),0 0 10px rgba(245,196,81,.12)}',
    /* the title badge: its duel dot glows in its colour */
    '.lgBadge.up::after{box-shadow:0 0 6px rgba(48,209,88,.8)}.lgBadge.down::after{box-shadow:0 0 6px rgba(255,69,58,.8)}.lgBadge.tie::after{box-shadow:0 0 6px rgba(245,196,81,.8)}',
    'body:has(.scr.on:not(#lgLadder):not(#title)) .lgMine::after{animation-play-state:paused}',
    '@media (prefers-reduced-motion:reduce){#lgLadder.on .lgBox,.lgMine::after,.lgMine.fx,.lgMine.fx .bar,.lgMine.fx .l,.lgMine.fx .sc.lead,.lgDuel.fx,.lgDuel.fx>.lgRow.me::after{animation:none!important}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---- data ---- */
  let cache = null, inflight = null, askedCC = null, weekEnds = 0;   // cache = {at, D, cc}: cc = the player's country when it was asked
  function norm(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d) || d.error) return null;
    const rows = [];
    for (const r of arr(d.ladder)) {
      if (!r || typeof r !== 'object') continue;
      const c = code(r.country), pos = int(r.pos); if (!c || pos < 1) continue;
      const side = r.side === 'up' || r.side === 'down' ? r.side : 'rest';
      rows.push({ pos, country: c, real: Math.max(0, int(r.real)), bots: Math.max(0, int(r.bots)), score: num(r.score), rounds: Math.max(0, int(r.rounds)),
        opp: side === 'rest' ? '' : code(r.opp), opp_score: r.opp_score == null ? null : num(r.opp_score), side, crown: !!r.crown });
    }
    rows.sort((a, b) => a.pos - b.pos);
    const t = Date.parse(String((d.mine && d.mine.ends_at) || d.week_end || ''));
    let mine = null;
    if (d.mine && typeof d.mine === 'object' && code(d.mine.country)) {
      const m = d.mine, c = code(m.country), row = rows.find(r => r.country === c) || null;
      const side = m.side === 'up' || m.side === 'down' || m.side === 'rest' ? m.side : (row ? row.side : 'rest');
      mine = { country: c, pos: int(m.pos) || (row ? row.pos : 0), opp: side === 'rest' ? '' : code(m.opp), score: num(m.score), opp_score: m.opp_score == null ? null : num(m.opp_score), side };
      if (mine.opp) { const o = rows.find(r => r.country === mine.opp); mine.opp_pos = o ? o.pos : (side === 'up' ? mine.pos - 1 : mine.pos + 1); }
    }
    const last = arr(d.last).map(x => x && typeof x === 'object' ? { a: code(x.a), b: code(x.b), a_score: num(x.a_score), b_score: num(x.b_score), winner: code(x.winner) } : null).filter(x => x && x.a && x.b);
    return { iso: int(d.iso_week), ends: isFinite(t) ? t : 0, rows, mine, last };
  }
  function load(fresh) {
    if (!fresh && cache && Date.now() - cache.at < TTL && !over(cache)) return Promise.resolve(cache.D);
    if (inflight) return fresh ? inflight.then(() => load(true)) : inflight;   // a fresh ask never takes an answer asked for before it
    if (!online()) return Promise.resolve(null);
    const cc = askedCC = myCC();
    const p = inflight = G.net.rpc('hg_ladder', { token: null }).then(d => { const D = norm(d);   // a failed ask forgets the old answer: the title and the screen never show a stale duel
      if (p === inflight) { cache = D ? { at: Date.now(), D, cc } : null; L.data = D; }
      if (D && D.ends) { if (weekEnds && D.ends !== weekEnds) recheck(); weekEnds = D.ends; }   // a new week: last week's champion has changed
      return D; })
      .catch(() => null).then(D => { if (inflight === p) inflight = null; return D; });
    return p;
  }
  const drop = () => { cache = null; inflight = null; askedCC = null; };
  /* the week of a cached answer is over: only when the answer was fetched before its end (a phone clock ahead of the server gets the
     same week back after it, and must not ask again and again) */
  const over = c => !!(c && c.D.ends && c.at < c.D.ends && Date.now() >= c.D.ends);

  /* ---- who leads a duel: the higher score; a tie keeps the higher place (the smaller pos) ---- */
  function lead(hi, lo) {   // hi = the upper of the pair {pos, score}, lo = the lower
    if (hi.score > lo.score) return { w: hi, tie: false };
    if (lo.score > hi.score) return { w: lo, tie: false };
    return { w: hi, tie: true };
  }

  /* ---- the line: "⚔️ 🇬🇪 120 : 98 🇹🇷 +22" (the margin: + the player's country leads, − it trails; "=" a tie, where the higher
     place holds); null when there is no duel ---- */
  function duel(D) {
    const m = D && D.mine; if (!m || !m.opp || m.side === 'rest' || m.opp_score == null) return null;
    const me = { pos: m.pos, score: m.score }, op = { pos: m.opp_pos, score: m.opp_score };
    const up = m.side === 'up' ? op : me, dn = up === me ? op : me, x = lead(up, dn), win = x.w === me;
    const n = dp(m.score, m.opp_score), dm = num(m.score) - num(m.opp_score);
    return { m, win, tie: x.tie, n, k: x.tie ? 'tie' : win ? 'up' : 'down', mark: x.tie ? '=' : (dm > 0 ? '+' : '−') + fmtS(Math.abs(dm), n) };
  }
  function parts(D, pre) {
    const d = duel(D); if (!d) return null; const m = d.m;
    return (pre ? [['⚔️ ', null]] : []).concat([[(flag(m.country) || m.country) + ' ', 'a'], [fmtS(m.score, d.n) + ' : ' + fmtS(m.opp_score, d.n), 's'],
      [' ' + (flag(m.opp) || m.opp) + ' ', 'a'], [d.mark, 'l ' + d.k]]);
  }
  const text = D => { const p = parts(D, true); return p ? p.map(q => q[0]).join('') : ''; };
  function chunks(box, ps) { for (const [t, c] of ps) { if (c) box.appendChild(el('span', 'q ' + c, t)); else box.appendChild(document.createTextNode(t)); } }
  function fill(box, ps) { box.textContent = ''; chunks(box, ps); }

  /* ---- the badge on the title's ⚔️ icon (no text line on the title) ---- */
  const badge = el('b', 'lgBadge'); badge.id = 'lgBadge'; badge.hidden = true;
  const bHide = () => { badge.hidden = true; badge.textContent = ''; badge.className = 'lgBadge'; };
  let tSeq = 0;
  async function titleLine(fresh) {
    const my = ++tSeq;
    if (!online()) { bHide(); return; }
    const D = await load(fresh);
    if (my !== tSeq) return;
    const m = D && D.mine;
    if (!online() || !m || !m.pos) { bHide(); return; }
    const d = duel(D);
    badge.textContent = '#' + m.pos; badge.className = 'lgBadge' + (d ? ' ' + d.k : ''); badge.hidden = false;
  }

  /* ---- the end line (after the round's submit has answered) ---- */
  const eLine = el('div', 'lgLine'); eLine.id = 'lgEnd';
  const eHide = () => { eLine.textContent = ''; if (eLine.parentNode) eLine.parentNode.removeChild(eLine); };
  let endSeq = 0, endWait = 0;
  async function endLine(my) {
    if (!online()) { eHide(); return; }
    const D = await load(true);
    if (my !== endSeq) return;
    if (!online() || !parts(D)) { eHide(); return; }
    fill(eLine, parts(D, true));
    const ex = $('endExtra'); if (!ex) return;
    const after = $('hgEnd');
    if (after && after.parentNode === ex) ex.insertBefore(eLine, after.nextSibling); else if (eLine.parentNode !== ex) ex.appendChild(eLine);
  }
  G.on('start', () => { endSeq++; endWait = 0; eHide(); });
  G.on('end', () => { const my = ++endSeq; eHide(); endWait = my; if (!G.board) { endWait = 0; endLine(my); } });

  /* the board module's hg_round_submit has answered (30_board.js: G.emit('submitted', answer, r)): this week's numbers changed */
  G.on('submitted', () => { drop(); if (endWait && endWait === endSeq) { const my = endWait; endWait = 0; endLine(my); } });

  /* ---- the crown ---- */
  function setCrown(v) { if (!G.profile) return; G.profile.crown = !!v; }
  /* am I the champion? His row on the 'last' board is mine and crowned (the same answer the podium uses: no extra call while it is
     cached); hg_profile_get's crown only when there is no board module. A failed ask keeps the crown as it was. */
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v) && !v.error;
  let crownSeq = 0;
  function askCrown(fresh) {
    const my = ++crownSeq; if (!online()) return Promise.resolve();
    const brd = G.board && typeof G.board.load === 'function';
    const p = brd ? G.board.load('last', !!fresh) : G.net.rpc('hg_profile_get', { token: null });
    return Promise.resolve(p).then(d => {
      if (my !== crownSeq || !online() || !isObj(d)) return;
      setCrown(brd ? arr(d.players).some(r => r && r.mine === true && r.crown === true) : d.crown === true);
    }).catch(() => {});
  }
  const recheck = () => askCrown(true);
  G.on('net', on => {
    if (!on) { crownSeq++; setCrown(false); bHide(); eHide(); drop(); if (scr.classList.contains('on')) render(); return; }
    askCrown(false);
    titleLine(); if (scr.classList.contains('on')) refreshScreen(false);
  });
  /* the crown: three points with pearls, a gold band with a garnet; (x, y) = the middle of its base, w = its width in px */
  function drawCrown(ctx, x, y, alpha, w) {
    w = w || 20; const h = w * 0.62;
    ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x - w / 2, y - h * 0.92); ctx.lineTo(x - w / 4, y - h * 0.42); ctx.lineTo(x, y - h * 1.08);
    ctx.lineTo(x + w / 4, y - h * 0.42); ctx.lineTo(x + w / 2, y - h * 0.92); ctx.lineTo(x + w / 2, y); ctx.closePath();
    const g = ctx.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, '#ffe7a0'); g.addColorStop(1, '#d49a2a');
    ctx.fillStyle = g; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(20,12,2,.85)'; ctx.stroke();
    ctx.fillStyle = '#fff6d6'; for (const [px, py] of [[x - w / 2, y - h * 0.92], [x, y - h * 1.08], [x + w / 2, y - h * 0.92]]) { ctx.beginPath(); ctx.arc(px, py, Math.max(1.4, w * 0.08), 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#c2352a'; ctx.beginPath(); ctx.arc(x, y - h * 0.24, Math.max(1.3, w * 0.075), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  G.on('draw', (ctx, k, ox, oy) => {
    const S = G.S; if (!S || !S.me || !(G.profile && G.profile.crown) || !online()) return;
    const me = S.me, W = G.W, H = G.H;
    const one = (x, y, carry, alpha) => {
      const r = G.radius({ carry }) * k, sx = x * k + ox, sy = y * k + oy, cw = 20, cy = sy - r - 31;   // the name's baseline is sy - r - 18 (12 px type)
      if (sx < -40 || sx > W + 40 || cy < -30 || cy > H + 30) return null;
      drawCrown(ctx, sx, cy, alpha, cw); return { x: sx, y: cy, w: cw, h: cw * 0.62 };
    };
    for (const dc of S.decoys || []) if (dc.owner === me) { const a = one(dc.x, dc.y, dc.carry, 0.9); if (a) L.decoyAt = a; }   // a decoy is drawn with its own carry (at least 40)
    const at = one(me.x, me.y, me.carry, me.inv > S.t ? 0.35 : 1);
    if (at) { L.crownAt = at; L.crownDrawn++; }
  });

  /* ---- the ladder screen ---- */
  const scr = el('div', 'scr lgScr'); scr.id = 'lgLadder';
  const box = el('div', 'lgBox');
  const head = el('div', 'sheetH lgHead'); const h2 = el('h2', null, 'Ladder'); const ends = el('div', 'chip lgEnds'); ends.id = 'lgEnds';
  const closeB = el('button', 'xbtn'); closeB.id = 'lgClose'; closeB.type = 'button'; closeB.setAttribute('aria-label', 'Close');
  head.append(h2, ends, closeB);
  const mineEl = el('div', 'lgMine'); mineEl.id = 'lgMine'; mineEl.hidden = true;
  const body = el('div', 'lgBody'); body.id = 'lgBody';
  const lastEl = el('div', 'lgLast'); lastEl.id = 'lgLastWeek';
  box.append(head, mineEl, body, lastEl); scr.appendChild(box); document.body.appendChild(scr);
  closeB.addEventListener('click', () => close());
  const open1 = new Set();   // the countries opened by a tap (they stay open across a refresh)
  body.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.lgRow'); if (!b) return; const c = b.dataset.cc;
    if (open1.has(c)) open1.delete(c); else open1.add(c); detail(b);
    const over = b.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom; if (over > 0) body.scrollTop += Math.ceil(over) + 4; });   // an opened row stays in view

  let state = '';   // '' | 'loading' | 'error'
  const left = ms => { if (ms <= 0) return '⏳ now'; const m = Math.floor(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    return '⏳ ' + (d ? d + ' d ' + h + ' h' : h ? h + ' h ' + mm + ' m' : Math.max(1, mm) + ' m'); };
  function note(text, retry) {
    const n = el('div', 'lgNote'); n.appendChild(el('div', null, text));
    if (retry) { const b = el('button', 'sec', '↻ Retry'); b.type = 'button'; b.id = 'lgRetry'; b.addEventListener('click', () => { state = ''; open(true); }); n.appendChild(b); }
    body.appendChild(n);
  }
  /* a row: #pos, flag, name, "👤 N" (real players; the bots only in the opened detail; "· Rest" without a duel), the score
     (n decimals, shared by the pair; lead = this row leads its duel) */
  function row(r, n, ld, rest) {
    const b = el('button', 'lgRow' + (r.country === myCC() ? ' me mine' : '')); b.type = 'button';
    b.dataset.cc = r.country; b.dataset.pos = r.pos;
    const m = el('span', 'm'); m.append(person(), fmt(r.real)); if (rest) { m.append(' · ', el('span', 'rs', 'Rest')); }
    const nm = el('span', 'nm'); nm.append(el('span', 'n', (r.crown ? '👑 ' : '') + cname(r.country)), m);
    b._r = r; b.append(el('span', 'k', '#' + r.pos), el('span', 'fl', flag(r.country)), nm, el('span', 'sc' + (ld ? ' lead' : ''), fmtS(r.score, n)), el('span', 'ex'));
    detail(b); return b;
  }
  /* an opened country: its bots by name (only while it is open) and its rounds */
  function detail(b) {
    const r = b._r, on = open1.has(r.country), ex = b.querySelector('.ex');
    b.classList.toggle('open', on); b.setAttribute('aria-expanded', String(on));
    if (!on) { ex.textContent = ''; return; }
    const nb = Math.min(r.bots, 5), bots = []; for (let i = 1; i <= nb; i++) bots.push('bot' + i);
    ex.textContent = (nb ? '🤖 ' + bots.join(' · ') + ' · ' : '') + pl(r.rounds, 'round', 'rounds');
  }
  /* the members' glyph: a monochrome person in --muted (no blue 👤 emoji in every row) */
  function person() {
    const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'); sv.setAttribute('viewBox', '0 0 16 16'); sv.setAttribute('aria-hidden', 'true');
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', '8'); c.setAttribute('cy', '5'); c.setAttribute('r', '3');
    const pa = document.createElementNS(NS, 'path'); pa.setAttribute('d', 'M2 15c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5z'); sv.append(c, pa); return sv;
  }
  /* the chip between a pair: "VS", or "=" on a tie (the upper one holds: its score is marked) */
  function vsLine(x) { const v = el('div', 'lgVs'); v.appendChild(el('span', 'x', x.tie ? '=' : 'VS')); return v; }
  function render() {
    body.textContent = ''; lastEl.textContent = ''; mineEl.hidden = true; mineEl.textContent = ''; mineEl.className = 'lgMine'; mineEl.dataset.line = ''; ends.textContent = '';
    delete mineEl.dataset.k; mineEl.style.removeProperty('--a');
    if (!online()) {
      if (!hasTG()) note('Open in Telegram');
      else if (G.net && G.net.pending) note('Connecting…');
      else note('Offline', true);
      return;
    }
    const D = cache && cache.D;
    if (!D) { if (state === 'error') note('Not loaded', true); else note('Loading…'); return; }
    if (D.ends) ends.textContent = left(D.ends - Date.now());
    // your country
    const cc = myCC(), m = D.mine, ps = parts(D);
    if (ps) hero(D, ps);
    else if (m && m.side === 'rest') one((flag(m.country) || m.country) + ' #' + m.pos + ' · Rest');
    else if (cc && !D.rows.some(r => r.country === cc)) one((flag(cc) || cc) + ' · Play to join');
    // the duels, top to bottom
    const rows = D.rows;
    if (!rows.length) { note('No countries yet'); return; }
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], n = rows[i + 1], card = el('div', 'list lgDuel');
      if (r.side === 'down' && n && n.country === r.opp && n.side === 'up') {
        const x = lead(r, n), d = dp(r.score, n.score);
        card.dataset.pair = r.pos + '-' + n.pos; card.append(row(r, d, x.w === r), vsLine(x), row(n, d, x.w === n));
        if (r.country === cc || n.country === cc) card.classList.add('mine');
        i++;
      } else if (r.side === 'rest' || !r.opp || r.opp_score == null) {
        card.classList.add('rest'); card.dataset.pair = String(r.pos); card.append(row(r, 0, false, true));
        if (r.country === cc) card.classList.add('mine');
      } else {   // a pair the list does not hold side by side: the vs line from this row's own numbers
        const o = { pos: r.side === 'up' ? r.pos - 1 : r.pos + 1, score: r.opp_score, country: r.opp }, me_ = { pos: r.pos, score: r.score, country: r.country };
        const x = r.side === 'up' ? lead(o, me_) : lead(me_, o);
        card.dataset.pair = String(r.pos); card.append(row(r, dp(r.score, r.opp_score), x.w === me_), vsLine(x));
        if (r.country === cc) card.classList.add('mine');
      }
      body.appendChild(card);
    }
    if (fx || performance.now() < fxUntil) { if (fx) { fx = false; fxUntil = performance.now() + 150; } [...body.children].forEach((c, i) => { c.style.setProperty('--i', Math.min(i, 6)); c.classList.add('fx'); }); if (!mineEl.hidden) mineEl.classList.add('fx'); }   // once per open
    /* last week: the winner first, ▲ at the end when the lower one moved up (the only arrow on the screen) */
    if (D.last.length) {
      lastEl.appendChild(el('div', 'lgLastH', 'Last week')); const ll = el('div', 'list lgLastL'); lastEl.appendChild(ll);
      for (const x of D.last) {
        const aw = x.winner !== x.b, ws = aw ? x.a_score : x.b_score, ls = aw ? x.b_score : x.a_score, f = c => flag(c) || c, n = dp(ws, ls);
        const rw = el('div', 'lgLastR'); rw.setAttribute('aria-label', f(aw ? x.a : x.b) + ' ' + fmtS(ws, n) + ' : ' + fmtS(ls, n) + ' ' + f(aw ? x.b : x.a) + (aw ? '' : ' ▲'));
        rw.append(el('span', 'f', f(aw ? x.a : x.b)), el('span', 'a', fmtS(ws, n)), el('span', 'c', ':'), el('span', 'b', fmtS(ls, n)), el('span', 'f', f(aw ? x.b : x.a)), el('span', 'up', aw ? '' : '▲'));
        ll.appendChild(rw);
      }
    }
  }
  /* this week's duel as a hero card: you (flag, score, #pos) · VS + the margin · the rival; data-line = the one-line form */
  function hero(D, ps) {
    const d = duel(D), m = d.m, myLead = d.win, side = (c, sc, pos, ld) => { const x = el('div', 'sd');
      x.append(el('span', 'fl', flag(c) || c), el('b', 'sc' + (ld ? ' lead' : ''), fmtS(sc, d.n)), el('span', 'p', '#' + pos + ' ' + cname(c))); return x; };
    const mid = el('div', 'mid'); mid.append(el('span', 'vs', 'VS'), el('span', 'l ' + d.k, d.mark));
    mineEl.append(side(m.country, m.score, m.pos, myLead), mid, side(m.opp, m.opp_score, m.opp_pos, !myLead));
    /* the duel as two bars from both ends: --a = the player's share of the two scores (a tie or two zeros: half each) */
    const sa = Math.max(0, num(m.score)), sb = Math.max(0, num(m.opp_score)), a = sa + sb > 0 ? Math.min(0.94, Math.max(0.06, sa / (sa + sb))) : 0.5;
    mineEl.style.setProperty('--a', a.toFixed(3)); mineEl.dataset.k = d.k;
    const ba = el('i', 'bar a'), bb = el('i', 'bar b'); ba.setAttribute('aria-hidden', 'true'); bb.setAttribute('aria-hidden', 'true'); mineEl.append(ba, bb);
    mineEl.dataset.line = ps.map(q => q[0]).join(''); mineEl.setAttribute('aria-label', mineEl.dataset.line); mineEl.hidden = false;
  }
  function one(t) { mineEl.textContent = t; mineEl.dataset.line = t; mineEl.classList.add('one'); mineEl.hidden = false; }
  function toMine() {
    const b = body.querySelector('.lgRow.me'); if (!b) return;
    const card = b.closest('.lgDuel') || b;
    /* the least scroll that shows the player's whole pair, landing on a card's top (no card sliced at the top edge): 0 when it is in
       view already, else the highest card top from which it still fits, at most its own top */
    try {
      const o = body.offsetTop, need = card.offsetTop - o + card.offsetHeight - body.clientHeight;
      let to = 0; if (need > 0) { to = card.offsetTop - o; for (const c of body.children) { const t = c.offsetTop - o; if (t >= need) { to = Math.min(to, t); break; } } }
      body.scrollTop = Math.max(0, to);
    } catch (e) {}
  }
  let tick = 0;
  async function refreshScreen(fresh) {
    if (!online()) { render(); return; }
    if (!cache || fresh) state = 'loading';
    render();
    const D = await load(!!fresh);
    state = D ? '' : 'error';
    if (scr.classList.contains('on')) { render(); toMine(); }
  }
  let fx = false, fxUntil = 0;   // the first render with data after an open lets the pairs and the hero card rise in; refreshScreen paints
  /* again in the same task (the cache is there): renders inside a short window after it rise in too, or the entrance is lost */
  async function open(fresh) {
    scr.classList.add('on'); body.scrollTop = 0; fx = true; render();
    clearInterval(tick);
    tick = setInterval(() => { if (!scr.classList.contains('on')) { clearInterval(tick); return; }
      const D = cache && cache.D; if (over(cache)) refreshScreen(true); else if (D && D.ends) ends.textContent = left(D.ends - Date.now()); }, 20000);
    if (!online() && hasTG() && G.net) { const p = G.net.login(true); render(); await p; }   // "Connecting…" while the login runs
    await refreshScreen(fresh === true || !cache || Date.now() - cache.at >= TTL);
  }
  function close() { scr.classList.remove('on'); clearInterval(tick); }

  /* ---- the buttons ---- */
  const ib = id => { const b = el('button', 'ib'); b.id = id; b.type = 'button'; b.setAttribute('aria-label', 'Country ladder'); b.append(el('i', null, '⚔️'), el('span', null, 'Ladder')); return b; };
  const tBtn = ib('lgBtn'); tBtn.appendChild(badge);
  /* right after the chat icon (35_chat puts it first), so it stays in the first row whatever later modules append */
  const links = $('titleLinks');
  if (links) { const ch = $('hgChatBtn'); if (ch && ch.parentNode === links) links.insertBefore(tBtn, ch.nextSibling); else links.insertBefore(tBtn, links.firstChild); }
  tBtn.addEventListener('click', () => open());
  /* the board's header (30_board: .hgBtop, or a .sheetH): a tinted "⚔️ Ladder" capsule, before its ✕ when there is one */
  const bTop = document.querySelector('#hgBoard .hgBtop') || document.querySelector('#hgBoard .sheetH');
  if (bTop) { const bb = el('button'); bb.id = 'lgFromBoard'; bb.type = 'button'; bb.setAttribute('aria-label', 'Country ladder'); bb.append(el('i', null, '⚔️'), el('span', null, 'Ladder'));
    const x = bTop.querySelector('.xbtn'); if (x && x.parentNode === bTop) bTop.insertBefore(bb, x); else bTop.appendChild(bb); bb.addEventListener('click', () => open()); }

  G.on('title', () => titleLine());
  /* a new country changes `mine` on the server: ask again (the boot-time sync that keeps the same country asks nothing) */
  G.on('profile', () => {
    if (scr.classList.contains('on')) render();
    if (!online() || askedCC === myCC()) return;
    drop(); titleLine(true); if (scr.classList.contains('on')) refreshScreen(true);
  });

  const L = G.ladder = { open, close, load, refresh: fresh => titleLine(fresh), text, drawCrown, crownDrawn: 0, crownAt: null, decoyAt: null, data: null };
  if (online()) { askCrown(false); titleLine(); }
})();
