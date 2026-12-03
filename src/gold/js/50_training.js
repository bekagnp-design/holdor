/* 50_training.js — god training (the owner's idea, 2026-11-23): the player grows with his god across rounds, with a small edge only,
   so a newcomer and a friend can still beat a veteran.
   - Each god has his own XP in localStorage 'hg_train' (the player's own save: no server).
     A round gives XP = banked gold + 5 per robbery + 10 for finishing.
   - Levels 1..10 (XP 0, 60, 150, 280, 450, 670, 950, 1300, 1700, 2200). Each new level offers one of two perks for that god on the end
     screen (#endExtra). Every perk can be taken at most 3 times and moves one number by at most 15 % (speed 9 %, robbed share 9 %).
     9 picks (Lv 2..10) from 12 slots, so two choices are always open.
   - Perks reach the game only through G.addMod, and only for the human hero (p === G.S.me), never for bots.
   - The title cards (#gods .god) get "Lv N" and a thin XP bar once the god has XP (a god never played shows none); the core rebuilds the cards on each tap, a MutationObserver re-decorates them.
   - The end screen (the owner: "too much text"): one line "Thor Lv 2 [bar] +141 XP"; on a pick, "Pick one" and two cards
     (the gift's name, "Reach +5%"); after it "✓ <gift>". No breakdowns.
   - Every god has two gifts of his own (the legends too, on their own numbers: hasteT, outlawT, dash, leapD, webR/webT, foxT, judgeT, strikeShare, cd)
     plus the shared 'bank' / 'purse'. The save keeps the order the gifts were taken (r.h), so the heroes page (45_heroes.js) shows each level's gift.
   - Test hooks: G.train = { get(god) → {lvl, xp, prev, next, perks, pending, offer}, reset(), offer(god), factor(god, mod), history(god), pick(god, id), order(god), PERKS, LEVELS }. */
const G = window.G; if (!G || !G.on || !G.addMod) return;
const KEY = 'hg_train', LV = [0, 60, 150, 280, 450, 670, 950, 1300, 1700, 2200], MAXL = LV.length, XP_ROB = 5, XP_FINISH = 10, MAXT = 3, CAP = 0.15;
const num = (v, d) => String(+v.toFixed(d));
/* step = the relative change of one take; |step| × MAXT ≤ CAP. `what` names the number on the card ("Reach +5%"); base → the number itself */
const PERKS = {
  h_dash:   { god: 'hermes',  mod: 'dash',      n: 'Longer dash',    step: 0.05,  what: 'Dash',     base: () => 0.3,  f: v => num(v, 3) + ' s' },
  h_speed:  { god: 'hermes',  mod: 'speed',     n: 'Swift feet',     step: 0.03,  what: 'Speed',    base: () => 1,    f: v => '+' + num((v - 1) * 100, 1) + '%' },
  t_reach:  { god: 'thor',    mod: 'thorR',     n: 'Wider thunder',  step: 0.05,  what: 'Reach',    base: () => 170,  f: v => num(v, 0) },
  t_share:  { god: 'thor',    mod: 'thorShare', n: 'Heavier strike', step: 0.04,  what: 'Strike',   base: () => 0.25, f: v => num(v * 100, 1) + '%' },
  l_vanish: { god: 'loki',    mod: 'lokiT',     n: 'Longer vanish',  step: 0.05,  what: 'Vanish',   base: () => 3,    f: v => num(v, 2) + ' s' },
  l_cd:     { god: 'loki',    mod: 'cd',        n: 'Quick tricks',   step: -0.05, what: 'Cooldown', base: () => (G.GODS.loki || {}).cd || 10, f: v => num(v, 2) + ' s' },
  a_chain:  { god: 'amirani', mod: 'chainT',    n: 'Longer chains',  step: 0.05,  what: 'Chains',   base: () => 3,    f: v => num(v, 2) + ' s' },
  a_cd:     { god: 'amirani', mod: 'cd',        n: 'Quick chains',   step: -0.05, what: 'Cooldown', base: () => (G.GODS.amirani || {}).cd || 10, f: v => num(v, 2) + ' s' },
  bank:     { god: '*',       mod: 'bankT',     n: 'Quick banker',   step: -0.05, what: 'Bank',     base: () => G.BANK_T || 1.5, f: v => num(v, 2) + ' s' },
  purse:    { god: '*',       mod: 'rob',       n: 'Tight purse',    step: -0.03, what: 'Robbed', base: () => G.ROB || 0.35, f: v => num(v * 100, 1) + '%' },
  /* the legends' own gifts (2026-12-03, "give the levels a meaning"): two per legend, on the legend's own numbers (the core's legend mods) */
  d_hunt:   { god: 'dali',    mod: 'hasteT',    n: 'Longer hunt',    step: 0.05,  what: 'Hunt',     base: () => 3,    f: v => num(v, 2) + ' s' },
  d_speed:  { god: 'dali',    mod: 'speed',     n: 'Mountain legs',  step: 0.03,  what: 'Speed',    base: () => 1,    f: v => '+' + num((v - 1) * 100, 1) + '%' },
  r_outlaw: { god: 'robin',   mod: 'outlawT',   n: 'Long ambush',    step: 0.05,  what: 'Outlaw',   base: () => 4,    f: v => num(v, 2) + ' s' },
  r_cd:     { god: 'robin',   mod: 'cd',        n: 'Quick bow',      step: -0.05, what: 'Cooldown', base: () => (G.GODS.robin || {}).cd || 9, f: v => num(v, 2) + ' s' },
  k_dash:   { god: 'koroglu', mod: 'dash',      n: 'Longer gallop',  step: 0.05,  what: 'Gallop',   base: () => 0.5,  f: v => num(v, 3) + ' s' },
  k_cd:     { god: 'koroglu', mod: 'cd',        n: 'Fresh horse',    step: -0.05, what: 'Cooldown', base: () => (G.GODS.koroglu || {}).cd || 6, f: v => num(v, 2) + ' s' },
  w_leap:   { god: 'wukong',  mod: 'leapD',     n: 'Farther leap',   step: 0.05,  what: 'Leap',     base: () => 320,  f: v => num(v, 0) },
  w_cd:     { god: 'wukong',  mod: 'cd',        n: 'Quick cloud',    step: -0.05, what: 'Cooldown', base: () => (G.GODS.wukong || {}).cd || 9, f: v => num(v, 2) + ' s' },
  n_web:    { god: 'anansi',  mod: 'webR',      n: 'Wider web',      step: 0.05,  what: 'Web',      base: () => 200,  f: v => num(v, 0) },
  n_webT:   { god: 'anansi',  mod: 'webT',      n: 'Sticky web',     step: 0.05,  what: 'Slow',     base: () => 2.5,  f: v => num(v, 2) + ' s' },
  f_fox:    { god: 'kitsune', mod: 'foxT',      n: 'Long foxfire',   step: 0.05,  what: 'Foxfire',  base: () => 3,    f: v => num(v, 2) + ' s' },
  f_cd:     { god: 'kitsune', mod: 'cd',        n: 'Quick tails',    step: -0.05, what: 'Cooldown', base: () => (G.GODS.kitsune || {}).cd || 10, f: v => num(v, 2) + ' s' },
  b_judge:  { god: 'anubis',  mod: 'judgeT',    n: 'Long judgement', step: 0.05,  what: 'Judge',    base: () => 2.5,  f: v => num(v, 2) + ' s' },
  b_cd:     { god: 'anubis',  mod: 'cd',        n: 'Quick scales',   step: -0.05, what: 'Cooldown', base: () => (G.GODS.anubis || {}).cd || 9, f: v => num(v, 2) + ' s' },
  p_strike: { god: 'perun',   mod: 'strikeShare', n: 'Heavier bolt', step: 0.04,  what: 'Strike',   base: () => 0.3,  f: v => num(v * 100, 1) + '%' },
  p_cd:     { god: 'perun',   mod: 'cd',        n: 'Quick storm',    step: -0.05, what: 'Cooldown', base: () => (G.GODS.perun || {}).cd || 10, f: v => num(v, 2) + ' s' },
};
const ORDER = { hermes: ['h_dash', 'h_speed'], thor: ['t_reach', 't_share'], loki: ['l_vanish', 'l_cd'], amirani: ['a_chain', 'a_cd'],
  dali: ['d_hunt', 'd_speed'], robin: ['r_outlaw', 'r_cd'], koroglu: ['k_dash', 'k_cd'], wukong: ['w_leap', 'w_cd'],
  anansi: ['n_web', 'n_webT'], kitsune: ['f_fox', 'f_cd'], anubis: ['b_judge', 'b_cd'], perun: ['p_strike', 'p_cd'] };
const order = g => (ORDER[g] || []).concat(['bank', 'purse']);

/* ---------- the save ---------- */
let T = { v: 1, g: {} };
const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && typeof o === 'object' && o.g && typeof o.g === 'object') T = { v: 1, g: o.g }; } catch (e) {} };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(T)); } catch (e) {} };
load();
const rec = g => { let r = T.g[g]; if (!r || typeof r !== 'object') r = T.g[g] = { xp: 0, p: {} }; if (!r.p || typeof r.p !== 'object') r.p = {}; return r; };
const xpOf = g => { const r = T.g[g]; const x = r && +r.xp; return isFinite(x) && x > 0 ? Math.floor(x) : 0; };
const takes = (g, id) => { const r = T.g[g]; const n = r && r.p ? Math.floor(+r.p[id]) : 0; return isFinite(n) ? Math.max(0, Math.min(MAXT, n)) : 0; };
const lvlOf = xp => { let l = 1; while (l < MAXL && xp >= LV[l]) l++; return l; };
const used = g => order(g).reduce((s, id) => s + takes(g, id), 0);
function offer(g) {
  const pend = lvlOf(xpOf(g)) - 1 - used(g); if (pend <= 0) return [];
  const open = order(g).filter(id => takes(g, id) < MAXT); if (!open.length) return [];
  if (open.length === 1) return open;
  const i = used(g) % open.length; return [open[i], open[(i + 1) % open.length]];
}
/* the two gifts the next level would offer (the same rotation as offer(), as if a level were waiting): the heroes page shows them ahead */
function upcoming(g) {
  const open = order(g).filter(id => takes(g, id) < MAXT); if (!open.length) return []; if (open.length === 1) return open;
  const i = used(g) % open.length; return [open[i], open[(i + 1) % open.length]];
}
function get(g) {
  const xp = xpOf(g), lvl = lvlOf(xp), perks = {};
  for (const id of order(g)) { const n = takes(g, id); if (n) perks[id] = n; }
  return { lvl, xp, prev: LV[lvl - 1], next: lvl < MAXL ? LV[lvl] : null, perks, pending: Math.max(0, lvl - 1 - used(g)), offer: offer(g) };
}
const frac = s => s.next == null ? 1 : Math.max(0, Math.min(1, (s.xp - s.prev) / (s.next - s.prev)));
/* the training factor on one number for one god: each perk ≤ MAXT takes, and the product held inside ±CAP */
function factor(g, m) {
  let f = 1; for (const id of order(g)) { const P = PERKS[id]; if (P.mod === m) f *= 1 + P.step * takes(g, id); }
  return Math.max(1 - CAP, Math.min(1 + CAP, f));
}
function pick(g, id) {
  if (!offer(g).includes(id)) return false;
  const r = rec(g); const h = history(g); r.p[id] = takes(g, id) + 1; r.h = h.concat([id]); save(); return true;
}
/* which gift each level gave (Lv 2, 3, …): the saved order when it matches the takes, else the takes in the god's order (an older save) */
function history(g) {
  const r = T.g[g], h = r && Array.isArray(r.h) ? r.h.filter(id => order(g).includes(id)) : null;
  const cnt = {}; if (h) for (const id of h) cnt[id] = (cnt[id] || 0) + 1;
  if (h && h.length === used(g) && order(g).every(id => (cnt[id] || 0) === takes(g, id))) return h.slice();
  const out = []; for (const id of order(g)) for (let i = 0; i < takes(g, id); i++) out.push(id); return out;
}

/* ---------- the modifiers: the human hero only ---------- */
for (const m of ['speed', 'cd', 'dash', 'thorR', 'thorShare', 'lokiT', 'chainT', 'bankT', 'rob', 'hasteT', 'outlawT', 'leapD', 'webR', 'webT', 'foxT', 'judgeT', 'strikeShare'])
  G.addMod(m, (p, v) => { const S = G.S; if (!p || !S || p !== S.me || p.bot) return v; const f = factor(p.god, m); return f === 1 ? v : v * f; });

/* ---------- styles ---------- */
const st = document.createElement('style');
/* iOS dark (GOLD.md "Design"): a small gold capsule "Lv N" and a hairline progress bar on the cards; on the end screen an iOS progress
   bar (gold on --fill), a caption, and two option cards (the gift's name, then its number in gold); system font, no boxed borders */
st.textContent = '.god{position:relative}' +
  '.trn-lv{position:absolute;left:8px;top:7px;padding:3px 7px;border-radius:999px;background:rgba(245,196,81,.16);color:var(--gold);font:700 10px/1 var(--f);letter-spacing:.01em;pointer-events:none;font-variant-numeric:tabular-nums}' +
  '.trn-cb{position:absolute;left:8px;top:26px;width:32px;height:3px;border-radius:999px;background:var(--fill);overflow:hidden;pointer-events:none}' +
  '.trn-cb>span{display:block;height:100%;border-radius:999px;background:var(--gold)}.trn-lv[hidden],.trn-cb[hidden]{display:none}' +
  /* the picker card (the review, 2026-12-03): the capsule top left at 11 px, the bar a hairline along the card's foot (it no longer strikes the
     capsule), a gold dot top right when a gift waits (the core's card rules carry !important, so these do too and come later) */
  '#gods .god .trn-lv{top:6px!important;left:6px!important;right:auto!important;font-size:11px;padding:2px 6px}' +
  '#gods .god .trn-cb{top:auto!important;bottom:5px;left:10px!important;right:10px!important;width:auto!important;height:2px}' +
  '#gods .god.trn-pend::after{content:"";position:absolute;top:6px;right:6px;width:10px;height:10px;border-radius:50%;background:#f5c451;box-shadow:0 0 0 2px #000,0 0 8px rgba(245,196,81,.8);pointer-events:none}' +
  '.trn-end{width:min(100%,max(260px,var(--tw,300px)));display:flex;flex-direction:column;align-items:stretch;gap:8px}' +
  '.trn-head{display:flex;align-items:center;gap:10px;font:600 15px/1.2 var(--f);letter-spacing:-.01em;color:var(--ink);white-space:nowrap;font-variant-numeric:tabular-nums}' +
  '.trn-head .x{color:var(--gold);font-weight:700}' +
  '.trn-bar{flex:1 1 auto;min-width:60px;height:6px;border-radius:999px;background:var(--fill);overflow:hidden}' +
  '.trn-bar>span{display:block;height:100%;border-radius:999px;background:var(--gold);transition:width .8s cubic-bezier(.2,.8,.2,1)}' +
  '.trn-up{font:600 13px/1.3 var(--f);color:var(--muted);text-align:center;white-space:nowrap}.trn-up.done{color:var(--green)}' +
  '.trn-pick{display:flex;flex-direction:column;gap:8px}' +
  '.trn-row{display:flex;gap:8px;flex:1 1 auto}' +
  '.trn-row .sec{width:auto;flex:1 1 0;min-width:0;min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:6px 10px;line-height:1.2;' +
  'background:var(--card);border-radius:var(--r2);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.08);transition:transform .15s,background .15s}' +
  '.trn-row .sec:active{transform:scale(.97);background:var(--card2)}.trn-row .sec:disabled{opacity:.5}' +
  '.trn-row .sec b{font:600 16px/1.2 var(--f);letter-spacing:-.01em;color:var(--ink);white-space:nowrap}.trn-row .sec small{font:600 13px/1.2 var(--f);color:var(--gold);white-space:nowrap;font-variant-numeric:tabular-nums}' +
  '@media (max-height:430px){.trn-end{width:min(100%,600px);gap:6px}.trn-head{font-size:14px}' +
  '.trn-pick{flex-direction:row;align-items:center;gap:8px}.trn-pick .trn-up{flex:0 0 auto;text-align:left;font-size:12px}.trn-row .sec{min-height:48px;padding:4px 8px}.trn-row .sec b{font-size:14px}}' +
  /* a short landscape window: the cards are one row high (sign | name): the capsule shrinks to the number alone (a badge, top right, clear of
     the longest name at Lv 10) and the bar runs along the card's foot */
  '@media (max-height:430px) and (min-aspect-ratio:4/3){#gods .god .trn-lv{top:5px;right:6px;min-width:18px;padding:3px 5px;text-align:center}#gods .god .trn-lv .w{display:none}#gods .god .trn-cb{top:auto;bottom:4px;left:12px!important;right:12px!important;width:auto;height:2px}' +
  '#gods .god .trn-lv{left:auto!important;right:6px!important;top:5px!important}#gods .god.trn-pend::after{right:auto;left:6px;top:7px}}' +
  /* light and motion (the owner, 2026-12-03: "polish every detail"). Everything here is decor behind the text (z-index -1 inside the end
     screen's stacking context, pointer-events none, clipped to the block so it adds no scroll) and moves by transform / opacity only:
     a level-up: a gold light swells behind the block and stays as a soft glow, 18 sparks rise (one-shot, CSS, pre-built gradients),
     "Lv N" pops; the XP fill carries a light along it as it grows; the two gift cards arrive one after the other with a gold top light;
     a pick bursts in light where the card was and "✓ <gift>" pops in. Reduced motion: no sparks, no pops; the light stays. */
  '.trn-end{position:relative}' +
  '.trn-fx{position:absolute;left:0;right:0;top:-16px;bottom:0;z-index:-1;pointer-events:none;overflow:hidden}' +
  '.trn-fx>b{position:absolute;left:50%;top:16px;width:100%;height:150px;margin:-75px 0 0 -50%;border-radius:50%;background:radial-gradient(closest-side,rgba(255,214,110,.42),rgba(245,196,81,.14) 55%,rgba(245,196,81,0));opacity:.65}' +
  '.trn-fx.go>b{animation:trnGlow 1.3s ease-out both}@keyframes trnGlow{0%{opacity:0;transform:scale(.5)}28%{opacity:1;transform:scale(1.05)}100%{opacity:.65;transform:scale(1)}}' +
  '.trn-fx>i{position:absolute;bottom:6px;left:var(--x);width:var(--s);height:var(--s);border-radius:50%;background:radial-gradient(circle,#fffbe6,rgba(255,214,110,.85) 40%,rgba(245,196,81,0) 72%);opacity:0;animation:trnSpark var(--d) cubic-bezier(.2,.6,.4,1) var(--w) both}' +
  '@keyframes trnSpark{0%{opacity:0;transform:translate(0,0) scale(.6)}15%{opacity:1}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(1)}}' +
  '.trn-lvt.pop{display:inline-block;animation:trnPop .42s cubic-bezier(.2,1.5,.4,1) .12s both}@keyframes trnPop{0%{transform:scale(1);color:var(--gold)}40%{transform:scale(1.22);color:var(--gold)}100%{transform:scale(1)}}' +
  '.trn-bar>span{position:relative;overflow:hidden}.trn-bar.go>span::after{content:"";position:absolute;top:0;bottom:0;left:0;width:40%;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.75),rgba(255,255,255,0));transform:translateX(-100%);animation:trnRun 1s ease-out .15s both}@keyframes trnRun{to{transform:translateX(260%)}}' +
  '.trn-row .sec{position:relative;overflow:hidden}.trn-row .sec::before{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:radial-gradient(90% 80% at 50% 0%,rgba(245,196,81,.18),rgba(245,196,81,0) 70%);box-shadow:inset 0 0 0 1px rgba(245,196,81,.32)}' +
  '.trn-pick.go .trn-row .sec{animation:trnIn .24s cubic-bezier(.2,.8,.2,1) backwards}.trn-pick.go .trn-row .sec+.sec{animation-delay:.07s}@keyframes trnIn{from{opacity:.2;transform:translateY(10px)}}' +
  '.trn-burst{position:absolute;z-index:-1;width:200px;height:120px;margin:-60px 0 0 -100px;pointer-events:none;border-radius:50%;background:radial-gradient(closest-side,rgba(255,244,200,.85),rgba(245,196,81,.35) 45%,rgba(245,196,81,0));animation:trnBurst .6s ease-out both}@keyframes trnBurst{0%{opacity:0;transform:scale(.3)}25%{opacity:1}100%{opacity:0;transform:scale(1.2)}}' +
  '.trn-up.done{animation:trnIn .26s cubic-bezier(.2,1.3,.4,1) backwards}' +
  '@media (prefers-reduced-motion:reduce){.trn-fx>i{display:none}.trn-fx.go>b{animation:trnFade .6s ease-out both}@keyframes trnFade{from{opacity:0}to{opacity:.65}}.trn-lvt.pop,.trn-bar.go>span::after,.trn-pick.go .trn-row .sec,.trn-up.done{animation:none}.trn-burst{animation:trnFadeOut .6s ease-out both}@keyframes trnFadeOut{from{opacity:1}to{opacity:0}}}';
document.head.appendChild(st);

/* ---------- the title cards ---------- */
function decorate() {
  const box = G.$('gods'); if (!box) return;
  for (const b of box.querySelectorAll('.god')) {
    const g = b.dataset.god; if (!g) continue;
    let lv = b.querySelector('.trn-lv'), cb = b.querySelector('.trn-cb');
    if (!lv) { lv = document.createElement('span'); lv.className = 'trn-lv'; b.appendChild(lv); }
    if (!cb) { cb = document.createElement('span'); cb.className = 'trn-cb'; cb.appendChild(document.createElement('span')); b.appendChild(cb); }
    const s = get(g), fresh = !s.xp && s.lvl < 2; lv.innerHTML = '<span class="w">Lv </span>' + s.lvl; lv.setAttribute('aria-label', 'Level ' + s.lvl); cb.firstChild.style.width = Math.round(frac(s) * 100) + '%';
    lv.hidden = cb.hidden = fresh;   // a god never played: no badge, no empty bar (four "Lv 1" say nothing)
    b.classList.toggle('trn-pend', s.pending > 0); b.setAttribute('aria-description', s.pending > 0 ? 'A gift to pick' : '');   // a gift waits: a gold dot
  }
}
decorate();
try { const box = G.$('gods'); if (box && window.MutationObserver) new MutationObserver(decorate).observe(box, { childList: true }); } catch (e) {}
G.on('title', decorate);

/* ---------- the end screen ---------- */
let last = null;   // the last round: {god, gain, bank, robs, fromXp, fromLvl, took, fresh}
/* the card's second line: the number it moves and by how much, unit-free ("Reach +5%", "Cooldown −5%") */
const line = id => { const P = PERKS[id], v = Math.round(P.step * 100); return P.what + ' ' + (v < 0 ? '−' + -v : '+' + v) + '%'; };
function box() {
  let el = document.getElementById('trainEnd');
  const host = G.$('endExtra');
  if (!el) { el = document.createElement('div'); el.id = 'trainEnd'; el.className = 'trn-end'; }
  if (host && el.parentNode !== host) host.appendChild(el);
  else if (!host && !el.parentNode) { const a = G.$('again'); if (a && a.parentNode) a.parentNode.insertBefore(el, a); }
  return el;
}
function renderEnd() {
  if (!last) return;
  const el = box(), g = last.god, GD = G.GODS[g] || { n: g }, s = get(g);
  const w = Math.round(frac(s) * 100), w0 = last.fresh ? (s.lvl === last.fromLvl ? Math.round(frac({ xp: last.fromXp, prev: s.prev, next: s.next }) * 100) : 0) : w;
  const fresh = last.fresh, up = fresh && s.lvl > last.fromLvl; if (up) last.up = true;
  let h = '<div class="trn-head"><span class="trn-lvt' + (up ? ' pop' : '') + '">' + GD.n + ' Lv ' + s.lvl + '</span><span class="trn-bar' + (fresh ? ' go' : '') + '"><span style="width:' + w0 + '%"></span></span><span class="x">+' + last.gain + ' XP</span></div>';
  const off = s.offer;
  if (off.length) {
    h += '<div class="trn-pick' + (fresh ? ' go' : '') + '"><div class="trn-up">Pick one</div><div class="trn-row">' +
      off.map(id => '<button class="sec" data-perk="' + id + '"><b>' + PERKS[id].n + '</b><small>' + line(id) + '</small></button>').join('') + '</div></div>';
  } else if (last.took) h += '<div class="trn-up done">✓ ' + PERKS[last.took].n + '</div>';
  el.innerHTML = h;
  if (last.up) el.appendChild(fx(up));
  /* portrait: the block takes the width of the core's stat tiles above it, so the column edges line up (landscape: its own column) */
  const tl = document.querySelector('#eLines .tiles'), rs = tl ? [...tl.children].map(x => x.getBoundingClientRect()).filter(q => q.width) : [];
  if (rs.length) el.style.setProperty('--tw', Math.round(Math.max(...rs.map(q => q.right)) - Math.min(...rs.map(q => q.left))) + 'px'); else el.style.removeProperty('--tw');
  for (const b of el.querySelectorAll('button[data-perk]')) b.addEventListener('click', () => {
    if (b.disabled) return; for (const o of el.querySelectorAll('button[data-perk]')) o.disabled = true;
    const id = b.dataset.perk, br = b.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (pick(g, id)) { last.took = id; G.haptic('light'); }
    last.fresh = false; renderEnd(); decorate();
    if (last.took === id) burst(el, br.left - er.left + br.width / 2, br.top - er.top + br.height / 2);
  });
  if (last.fresh && w0 !== w) { const f = el.querySelector('.trn-bar>span'); requestAnimationFrame(() => requestAnimationFrame(() => { f.style.width = w + '%'; })); }
  last.fresh = false;
}
/* the level-up light: a glow behind the block (it stays, softly) and, the first time only, 18 short sparks rising in the left and right thirds (clear of the text) (CSS, one shot) */
const RM = () => { try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
function fx(go) {
  const d = document.createElement('div'); d.className = 'trn-fx' + (go ? ' go' : ''); d.setAttribute('aria-hidden', 'true'); d.appendChild(document.createElement('b'));
  /* a short landscape screen sets the label beside the cards: there the sparks rise only from the right third and not as high */
  let flat = false; try { flat = matchMedia('(orientation: landscape) and (max-height: 430px)').matches; } catch (e) {}
  if (go && !RM()) for (let i = 0; i < 18; i++) {
    const r = (k => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }), sp = document.createElement('i');
    sp.style.cssText = '--x:' + (i % 2 || flat ? 70 + r(1) * 26 : 4 + r(1) * 26).toFixed(1) + '%;--s:' + (4 + r(2) * 5).toFixed(1) + 'px;--d:' + (900 + r(3) * 700 | 0) + 'ms;--w:' + (r(4) * 320 | 0) + 'ms;--dx:' + ((r(5) - 0.5) * 24).toFixed(0) + 'px;--dy:-' + (flat ? 30 + r(6) * 20 | 0 : 40 + r(6) * 30 | 0) + 'px';
    d.appendChild(sp);
  }
  return d;
}
function burst(el, x, y) { const b = document.createElement('div'); b.className = 'trn-burst'; b.setAttribute('aria-hidden', 'true'); b.style.left = Math.round(x) + 'px'; b.style.top = Math.round(y) + 'px'; el.appendChild(b); setTimeout(() => b.remove(), 700); }
const seen = new WeakSet();
G.on('end', (S, res) => {
  if (!res || !G.GODS[res.god] || (S && seen.has(S))) return; if (S) seen.add(S);
  const g = res.god, bank = Math.max(0, Math.floor(+res.bank || 0)), robs = Math.max(0, Math.floor(+res.robs || 0));
  const gain = bank + XP_ROB * robs + XP_FINISH, fromXp = xpOf(g);
  rec(g).xp = fromXp + gain; save();
  last = { god: g, gain, bank, robs, fromXp, fromLvl: lvlOf(fromXp), took: null, fresh: true };
  renderEnd(); decorate();
});

const doPick = pick;
G.train = {
  get, offer, upcoming, factor, history, PERKS, LEVELS: LV.slice(), order,
  pick(g, id) { const ok = doPick(g, id); if (ok) { decorate(); if (last && last.god === g && document.getElementById('trainEnd')) { last.took = id; last.fresh = false; renderEnd(); } } return ok; }, XP: { rob: XP_ROB, finish: XP_FINISH }, MAX_TAKES: MAXT, CAP,
  reset() { T = { v: 1, g: {} }; try { localStorage.removeItem(KEY); } catch (e) {} last = null; const el = document.getElementById('trainEnd'); if (el) el.remove(); decorate(); },
};
