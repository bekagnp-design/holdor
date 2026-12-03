/* 45_heroes.js — the heroes page (the owner, 2026-12-03: "I don't like the heroes page; add videos of the spells; what is the point of
   levels? give the level system a meaning").
   - A tap on the home medallion (#stCv) or the name (#stName), a long press or a double tap on a picker card (#gods .god), or a tap on
     the lock tile (.glock) opens the sheet #hgHero: an enamel medallion, the land's flags, the lock state, THE SKILL VIDEO (a looping
     ~4 s canvas scene that shows the skill working in a mini arena, 60 fps, paused when the sheet is closed or the page hidden), the
     skill word + one line + the cooldown chip, a two-line story, the level road (Lv 1..10: the gift each level gave, "Pick" when one is
     pending, the looks each milestone unlocks) and one primary button "Play as <Hero>" (or "Locked").
   - Levels now show: Lv 3 an aura in the hero's colour, Lv 5 sparks behind the hero when he moves, Lv 7 a gold enamel ring around the
     disc, Lv 10 a crown above him and the epithet "the Golden". Drawn in a round for the human hero only (G.on('draw')), on the home
     medallion (an overlay canvas over #stCv with a slow shine sweep on the gold ring) and in the sheet.
   - The home stage gets "Lv N" + a thin XP bar under the name (#hgStLv).
   - Test hooks: G.heroes = { open(god), close(), shift(d), god, on, playing, frames, list(), locked(god), level(god), looks(god), COS, STORY, drawn }. */
const G = window.G; if (!G || !G.on || !G.GODS) return;
const TAU = Math.PI * 2, GODS = G.GODS, GK = Object.keys(GODS), $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, c01 = u => clamp(u, 0, 1);
const lerp = (a, b, u) => a + (b - a) * c01(u), ease = u => { u = c01(u); return u * u * (3 - 2 * u); }, eOut = u => 1 - Math.pow(1 - c01(u), 3), eIn = u => Math.pow(c01(u), 2.2);
const FONT = '-apple-system, system-ui, sans-serif';
const hash = n => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

/* ---------- the data: the looks per level, the stories (original lines; myths and folk heroes nobody worships today) ---------- */
const COS = [{ lv: 3, id: 'aura', n: 'Aura' }, { lv: 5, id: 'sparks', n: 'Sparks' }, { lv: 7, id: 'ring', n: 'Gold ring' }, { lv: 10, id: 'crown', n: 'Crown' }];
const EPITHET = 'the Golden';
const STORY = {
  hermes:  ['The messenger of the old Greek tales, faster than rumour.', 'His winged sandals never walked the same road twice.'],
  thor:    ['In the Norse sagas his hammer rolled thunder over the hills.', 'Giants hid their gold whenever the sky went dark.'],
  loki:    ['The shape-shifter of the Norse tales, never where you look.', 'Every trick he played left someone else holding the bag.'],
  amirani: ['The Georgian giant who brought fire down to the people.', 'They chained him to a mountain; no one ever robbed him.'],
  dali:    ['The golden huntress of the Georgian high peaks.', 'Hunters who took too much from her mountains came home empty.'],
  robin:   ['The outlaw of the English ballads, the bow of Sherwood.', 'He lightened heavy purses and kept the light ones moving.'],
  koroglu: ['The singing rider of the Turkic epics and his swift grey horse.', 'His gallop crossed the valley before the echo did.'],
  wukong:  ['The Monkey King of the old Chinese tale, born from a stone.', 'One somersault on a cloud carried him past the horizon.'],
  anansi:  ['The spider of the West African tales who won stories by wit.', 'Bigger creatures walked into his web and stayed a while.'],
  kitsune: ['The fox spirit of Japanese folklore, wiser with every tail.', 'Its foxfire lights lead travellers down the wrong path.'],
  anubis:  ['The jackal guardian of the ancient Egyptian tombs.', 'On his scales a heavy heart could never run.'],
  perun:   ['The thunderer of the old Slavic tales, striking from the oaks.', 'Whoever hoarded under his sky felt the bolt first.'],
};

/* ---------- the player's heroes (the core's rule: the 4 first gods, his country's legends, one more legend every 3 rounds) ---------- */
const roundsN = () => { try { return Math.max(0, +(localStorage.getItem('hg_rounds_n') || 0) || 0); } catch (e) { return 0; } };
const country = () => { let cc = (G.profile && G.profile.country) || ''; if (!cc) try { cc = (JSON.parse(localStorage.getItem('hg_profile') || '{}') || {}).country || ''; } catch (e) {} return cc; };
function split() {
  const cc = country(), own = GK.filter(k => !GODS[k].legend || (GODS[k].land || []).includes(cc)), rest = GK.filter(k => !own.includes(k)), n = Math.floor(roundsN() / 3);
  return { have: own.concat(rest.slice(0, n)), rest, n, cc };
}
const list = () => { const s = split(); return s.have.concat(s.rest.slice(s.n)); };
/* null = playable; else the rounds still to play */
function locked(g) { const s = split(); if (s.have.includes(g)) return null; const i = s.rest.indexOf(g); return i < 0 ? null : Math.max(1, 3 * (i + 1) - roundsN()); }
const isOwnLegend = g => !!GODS[g].legend && (GODS[g].land || []).includes(country());
const tget = g => { try { if (G.train && G.train.get) return G.train.get(g); } catch (e) {} return { lvl: 1, xp: 0, prev: 0, next: 60, perks: {}, pending: 0, offer: [] }; };
const level = g => tget(g).lvl || 1;
const looks = g => { const l = level(g); return COS.filter(c => l >= c.lv).map(c => c.id); };
const frac = s => s.next == null ? 1 : c01((s.xp - s.prev) / Math.max(1, s.next - s.prev));
const flag = cc => /^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65)) : '';
const esc = s => String(s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');

/* ---------- drawing kit: gold, the enamel medallion, the looks ---------- */
const goldGrad = (c, x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, '#fff0b0'); g.addColorStop(.35, '#f5c451'); g.addColorStop(.7, '#b97f17'); g.addColorStop(1, '#ffe08a'); return g; };
const rgba = (hex, a) => { const h = hex.replace('#', ''), n = parseInt(h.length === 3 ? h.replace(/./g, x => x + x) : h, 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };
/* the gold sign: the core's sign (drawn dark) recoloured gold through a scratch canvas */
const SIGN = {};
function goldSign(g, px) {
  const key = g + ':' + px; if (SIGN[key]) return SIGN[key];
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const c = cv.getContext('2d');
  G.sym(c, g, px / 2, px / 2, px * 0.8); c.globalCompositeOperation = 'source-in'; c.fillStyle = goldGrad(c, 0, 0, px, px); c.fillRect(0, 0, px, px);
  return (SIGN[key] = cv);
}
/* the crown: three points, a band, jewels; (x, y) = the band's centre, w = width */
function crown(c, x, y, w, col) {
  const h = w * 0.62; c.save(); c.translate(x, y);
  c.shadowColor = 'rgba(245,196,81,.75)'; c.shadowBlur = w * 0.35;
  c.fillStyle = goldGrad(c, -w / 2, -h, w / 2, h * 0.3); c.beginPath();
  c.moveTo(-w / 2, 0); c.lineTo(-w / 2, -h * 0.55); c.lineTo(-w * 0.27, -h * 0.25); c.lineTo(0, -h); c.lineTo(w * 0.27, -h * 0.25); c.lineTo(w / 2, -h * 0.55); c.lineTo(w / 2, 0);
  c.quadraticCurveTo(0, h * 0.18, -w / 2, 0); c.closePath(); c.fill(); c.shadowBlur = 0;
  c.strokeStyle = 'rgba(80,50,0,.55)'; c.lineWidth = Math.max(1, w * 0.04); c.stroke();
  for (const [jx, jy, jr] of [[-w / 2, -h * 0.58, .09], [0, -h * 1.02, .1], [w / 2, -h * 0.58, .09]]) { c.fillStyle = '#fff6d0'; c.beginPath(); c.arc(jx, jy, w * jr, 0, TAU); c.fill(); }
  c.fillStyle = col || '#ee6a4c'; c.beginPath(); c.arc(0, -h * 0.2, w * 0.1, 0, TAU); c.fill();
  c.fillStyle = '#5ad1e8'; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * w * 0.27, -h * 0.12, w * 0.065, 0, TAU); c.fill(); }
  c.restore();
}
/* the enamel medallion (the home stage's look): gold disc, 12 jewel cells in the hero's colour, a night-blue field, the sign in gold */
function medal(c, g, x, y, R0, o) {
  o = o || {}; const GD = GODS[g], t = o.t || 0, L = o.lvl || 1, dim = !!o.dim;
  c.save(); c.translate(x, y);
  if (L >= 3 && !dim) {   // Lv 3: the aura, breathing
    const a = 0.42 + 0.12 * Math.sin(t * 1.6), gr = c.createRadialGradient(0, 0, R0 * 0.97, 0, 0, R0 * 1.38);
    gr.addColorStop(0, rgba(GD.c, a)); gr.addColorStop(0.45, rgba(GD.c, a * 0.35)); gr.addColorStop(1, rgba(GD.c, 0)); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R0 * 1.38, 0, TAU); c.arc(0, 0, R0 * 0.97, 0, TAU, true); c.fill();
  }
  if (o.body !== false) {
    c.fillStyle = goldGrad(c, -R0, -R0, R0, R0); c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.fill();
    const n = 12; for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; c.fillStyle = i % 2 ? GD.c : '#0d1b4a'; c.globalAlpha = i % 2 ? .95 : 1; c.beginPath(); c.arc(0, 0, R0 * .9, a0, a1); c.arc(0, 0, R0 * .72, a1, a0, true); c.closePath(); c.fill(); } c.globalAlpha = 1;
    c.strokeStyle = goldGrad(c, -R0, -R0, R0, R0); c.lineWidth = Math.max(1.5, R0 * 0.027); for (let i = 0; i < n; i++) { const a = i / n * TAU; c.beginPath(); c.moveTo(Math.cos(a) * R0 * .72, Math.sin(a) * R0 * .72); c.lineTo(Math.cos(a) * R0 * .9, Math.sin(a) * R0 * .9); c.stroke(); }
    c.beginPath(); c.arc(0, 0, R0 * .9, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, R0 * .72, 0, TAU); c.stroke();
    const f = c.createRadialGradient(-R0 * .2, -R0 * .25, 2, 0, 0, R0 * .72); f.addColorStop(0, '#2a3f7a'); f.addColorStop(1, '#070b1c'); c.fillStyle = f; c.beginPath(); c.arc(0, 0, R0 * .72, 0, TAU); c.fill();
    c.fillStyle = GD.c; c.globalAlpha = .9; c.beginPath(); c.arc(0, 0, R0 * .5, 0, TAU); c.fill(); c.globalAlpha = 1; c.strokeStyle = goldGrad(c, -R0, -R0, R0, R0); c.lineWidth = Math.max(2, R0 * 0.04); c.stroke();
    const px = Math.max(16, Math.round(R0 * 0.62 * 2) & ~1); c.drawImage(goldSign(g, px), -R0 * 0.62, -R0 * 0.62, R0 * 1.24, R0 * 1.24);
    if (dim) { c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(0, 0, R0 * 1.001, 0, TAU); c.fill(); }
  }
  if (o.shine !== false && !dim) {   // a slow light sweep across the gold ring, every ~5 s
    const u = ((t % 5.2) / 1.6); if (u < 1) { c.save(); c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.arc(0, 0, R0 * .88, 0, TAU, true); c.clip();
      const sx = lerp(-R0 * 1.6, R0 * 1.6, ease(u)), sg = c.createLinearGradient(sx - R0 * .35, -R0, sx + R0 * .35, R0);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, 'rgba(255,250,225,.85)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = sg; c.fillRect(-R0, -R0, R0 * 2, R0 * 2); c.restore(); }
  }
  if (L >= 5 && !dim) {   // Lv 5: sparks circling the rim
    for (let i = 0; i < 14; i++) { const a = t * (0.5 + hash(i) * 0.5) + i * TAU / 14, rr = R0 * (1.06 + 0.1 * hash(i + 40)), tw = 0.5 + 0.5 * Math.sin(t * 5 + i * 2.1);
      c.fillStyle = 'rgba(255,226,140,' + (0.35 + 0.6 * tw) + ')'; c.beginPath(); c.arc(Math.cos(a) * rr, Math.sin(a) * rr, Math.max(1, R0 * 0.018 * (0.7 + tw)), 0, TAU); c.fill(); }
  }
  if (L >= 7 && !dim) {   // Lv 7: a beaded gold enamel ring outside the rim
    c.strokeStyle = goldGrad(c, -R0, -R0, R0, R0); c.lineWidth = R0 * 0.05; c.beginPath(); c.arc(0, 0, R0 * 1.06, 0, TAU); c.stroke();
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; c.fillStyle = i % 2 ? GD.c : '#fff0b0'; c.beginPath(); c.arc(Math.cos(a) * R0 * 1.06, Math.sin(a) * R0 * 1.06, R0 * (i % 2 ? 0.028 : 0.02), 0, TAU); c.fill(); }
  }
  if (L >= 10 && !dim) crown(c, 0, -R0 * 0.93, R0 * (o.crownW || 0.56), GD.c);
  c.restore();
}

/* ---------- styles (GOLD.md "Design": iOS dark, system font, cards #1c1c1e, gold the one accent) ---------- */
const st = document.createElement('style');
st.textContent = [
  '#stage{position:relative}#hgStFx{position:absolute;pointer-events:none;z-index:1}#stCv,#stName{cursor:pointer}',
  '#hgStLv{grid-column:1/4;display:flex;align-items:center;justify-content:center;gap:8px;min-height:18px;margin-top:-2px;pointer-events:none}',
  '#hgStLv .ep{font:600 13px/1 var(--f);color:var(--gold);letter-spacing:-.01em}',
  '.hh-cap{display:inline-flex;align-items:center;padding:3px 8px;border-radius:999px;background:rgba(245,196,81,.16);color:var(--gold);font:700 11px/1 var(--f);font-variant-numeric:tabular-nums;white-space:nowrap}',
  '.hh-bar{display:block;width:56px;height:4px;border-radius:999px;background:var(--fill);overflow:hidden}.hh-bar>i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#e0a526,#ffe08a)}',
  '#hgHero{z-index:12;justify-content:flex-start;gap:10px;overflow:hidden;background:radial-gradient(120% 60% at 50% 0%,rgba(245,196,81,.10),rgba(0,0,0,0) 60%),rgba(0,0,0,.94)}',
  '#hgHero>*{width:min(100%,560px);margin:0!important;flex:0 0 auto}',
  '#hgHero .sheetH h2{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.hh-body{flex:1 1 auto!important;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:12px;padding-bottom:4px;scrollbar-width:none;touch-action:pan-y;-webkit-overflow-scrolling:touch}',
  '.hh-body::-webkit-scrollbar{display:none}.hh-body>*,.hh-media>*,.hh-info>*{flex-shrink:0}.hh-media,.hh-info{display:contents}.hh-top{order:-1}',
  '.hh-top{display:grid;grid-template-columns:44px auto minmax(0,1fr) 44px;align-items:center;gap:10px}',
  '#hhMed{width:104px;height:104px}',
  '.hh-meta{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0}',
  '.hh-ep{font:600 15px/1.1 var(--f);color:var(--gold);letter-spacing:-.01em}.hh-ep:empty{display:none}',
  '.hh-flags{font:400 20px/1 var(--f);letter-spacing:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
  '.hh-lvrow{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;max-width:100%}.hh-lvrow .hh-bar{width:72px;height:5px}.hh-lvrow small{font:500 12px var(--f);color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}',
  '.hh-lock{background:var(--fill)!important;color:var(--ink)!important;font-size:13px!important;min-height:30px}.hh-own{color:var(--gold)!important}',
  '.hh-vid{position:relative;border-radius:var(--r3);overflow:hidden;background:#0c1118;box-shadow:inset 0 0 0 .5px rgba(255,255,255,.12),var(--sh)}',
  '#hhVid{display:block;width:100%;aspect-ratio:5/3;height:auto}',
  '.hh-sk{display:flex;align-items:center;gap:8px;min-width:0}.hh-sk b{font:700 17px/1.2 var(--f);letter-spacing:.02em;color:var(--ink)}.hh-sk .chip{min-height:28px;font-size:13px;padding:0 10px}',
  '.hh-sk .grow{flex:1 1 auto}.hh-line{font:400 15px/1.3 var(--f);color:var(--muted);margin-top:-6px}',
  '.hh-story{border-radius:var(--r2);background:var(--card);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.06);padding:12px 14px;font:400 14px/1.45 var(--f);color:rgba(235,235,245,.78)}',
  '.hh-story p{margin:0}.hh-story p+p{margin-top:4px}',
  '.hh-h{font:600 13px/1 var(--f);color:var(--muted);letter-spacing:.02em;margin:2px 0 -4px 4px}',
  '.hh-road{position:relative;display:flex;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;padding:6px 2px 4px;touch-action:pan-x;scroll-snap-type:x proximity;border-radius:var(--r2);background:var(--card);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.06)}',
  '.hh-road::-webkit-scrollbar{display:none}',
  '.hh-track{position:absolute;left:38px;top:27px;height:4px;border-radius:999px;background:var(--fill)}.hh-track>i{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:linear-gradient(90deg,#e0a526,#ffe08a);box-shadow:0 0 10px rgba(245,196,81,.55)}',
  '.hh-node{position:relative;flex:0 0 76px;display:flex;flex-direction:column;align-items:center;gap:5px;padding:0 3px 6px;scroll-snap-align:center;border:0;background:transparent;color:var(--ink);font-family:var(--f)}',
  '.hh-dot{position:relative;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font:800 14px var(--f);background:#2c2c2e;color:var(--dim);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.1)}',
  '.hh-node.done .hh-dot{background:radial-gradient(circle at 35% 30%,#ffe9a6,#f5c451 55%,#c98a1c);color:#2a1a00}',
  '.hh-node.cur .hh-dot{box-shadow:0 0 0 3px #000,0 0 0 5px var(--gold),0 0 18px rgba(245,196,81,.6)}',
  '.hh-node .cos{position:absolute;top:-5px;right:-7px;width:18px;height:18px;border-radius:50%;background:#000;display:grid;place-items:center;font:700 11px/1 var(--f);color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}',
  '.hh-node.lock .cos{color:var(--dim);box-shadow:inset 0 0 0 1px var(--dim)}',
  '.hh-gift{font:600 11px/1.2 var(--f);text-align:center;color:var(--muted);min-height:26px;display:flex;align-items:flex-start;justify-content:center}',
  '.hh-node.done .hh-gift{color:var(--ink)}.hh-node.lock .hh-gift{color:var(--dim)}',
  '.hh-node .pk{padding:3px 8px;border-radius:999px;background:var(--gold);color:#1a1100;font:700 11px/1.1 var(--f)}',
  '.hh-offer{display:flex;flex-direction:column;gap:8px}.hh-offer:empty{display:none}.hh-offer .row{display:flex;gap:8px}',
  '.hh-offer .row button{flex:1 1 0;min-width:0;min-height:56px;border:0;border-radius:var(--r2);background:var(--card);box-shadow:inset 0 0 0 1px rgba(245,196,81,.45);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:6px 8px;cursor:pointer;transition:transform .15s}',
  '.hh-offer .row button:active{transform:scale(.97)}.hh-offer b{font:600 15px/1.2 var(--f);white-space:nowrap}.hh-offer small{font:600 12px/1.2 var(--f);color:var(--gold)}',
  '.hh-looks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}',
  '.hh-look{border-radius:var(--r2);background:var(--card);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.06);padding:8px 4px 7px;display:flex;flex-direction:column;align-items:center;gap:3px}',
  '.hh-look canvas{width:52px;height:52px}.hh-look b{font:600 12px/1.1 var(--f);white-space:nowrap}.hh-look span{font:600 11px/1 var(--f);color:var(--gold)}',
  '.hh-look.lock canvas{filter:grayscale(1);opacity:.35}.hh-look.lock b{color:var(--dim)}.hh-look.lock span{color:var(--dim)}',
  '#hhPlay:disabled{background:var(--fill);color:var(--muted);box-shadow:none}',
  '@media (max-height:600px) and (max-aspect-ratio:1/1){#hhMed{width:84px;height:84px}.hh-story{font-size:13px;padding:10px 12px}}',
  '@media (max-height:720px) and (max-aspect-ratio:1/1){#stage{row-gap:2px}#hgStLv{min-height:16px}}#stage.hh-crowned{padding-top:12px}',
  /* a short landscape window: the video on the left, the rest on the right */
  '@media (max-height:430px) and (min-aspect-ratio:4/3){#hgHero{gap:6px}#hgHero>*{width:min(100%,900px)}#hgHero .sheetH h2{font-size:22px}',
  '.hh-body{flex-direction:row;gap:14px;overflow:hidden;align-items:stretch}',
  '.hh-media{display:flex;flex-direction:column;gap:6px;flex:1.05 1 0;min-width:0;position:relative;justify-content:flex-start}',
  '.hh-vid{width:100%;flex:0 0 auto}',
  '.hh-sk{position:absolute;left:10px;right:10px;top:8px;z-index:2;pointer-events:none}.hh-sk b{font-size:14px;text-shadow:0 1px 4px rgba(0,0,0,.8)}.hh-line{display:none}',
  '.hh-info{display:flex;flex-direction:column;gap:8px;flex:1 1 0;min-width:0;overflow-y:auto;scrollbar-width:none}.hh-info::-webkit-scrollbar{display:none}',
  '#hhMed{width:72px;height:72px}.hh-top{gap:6px}.hh-story{font-size:13px;padding:8px 12px}',
  '#hhPlay{min-height:46px}}',
].join('\n');
document.head.appendChild(st);

/* ---------- the sheet ---------- */
const sh = document.createElement('div'); sh.className = 'scr'; sh.id = 'hgHero'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', 'Hero');
sh.innerHTML = '<div class="sheetH"><h2 id="hhName"></h2><button class="xbtn" id="hhX" aria-label="Close"></button></div>' +
  '<div class="hh-body" id="hhBody"><div class="hh-media">' +
    '<div class="hh-vid"><canvas id="hhVid" width="600" height="360"></canvas></div>' +
    '<div class="hh-sk"><b id="hhSk"></b><span class="grow"></span><span class="chip" id="hhCd"></span></div>' +
    '<div class="hh-line" id="hhLine"></div></div><div class="hh-info">' +
    '<div class="hh-top"><button class="arw" id="hhPrev" aria-label="Previous hero">‹</button><canvas id="hhMed" width="260" height="260"></canvas>' +
      '<div class="hh-meta"><div class="hh-ep" id="hhEp"></div><div class="hh-flags" id="hhFlags"></div><div id="hhLv"></div></div>' +
      '<button class="arw" id="hhNext" aria-label="Next hero">›</button></div>' +
    '<div class="hh-story" id="hhStory"></div>' +
    '<div class="hh-h">Levels</div>' +
    '<div class="hh-road" id="hhRoad"></div>' +
    '<div class="hh-offer" id="hhOffer"></div>' +
    '<div class="hh-looks" id="hhLooks"></div>' +
  '</div></div>' +
  '<button class="pri" id="hhPlay">Play</button>';
document.body.appendChild(sh);
const vcv = $('hhVid'), vc = vcv.getContext('2d'), mcv = $('hhMed'), mc = mcv.getContext('2d');
let cur = G.god || 'hermes', t0 = performance.now(), raf = 0;
const frames = { vid: 0, home: 0 };

function renderSheet() {
  const g = cur, GD = GODS[g], s = tget(g), lk = locked(g), L = s.lvl;
  $('hhName').textContent = GD.n;
  $('hhEp').textContent = L >= 10 ? EPITHET : '';
  $('hhFlags').textContent = (GD.land || []).map(flag).join(' ');
  $('hhLv').innerHTML = lk != null
    ? '<span class="chip hh-lock" id="hhLock">🔒 Unlocks in ' + lk + ' round' + (lk === 1 ? '' : 's') + '</span>'
    : '<div class="hh-lvrow"><span class="hh-cap">Lv ' + L + '</span><span class="hh-bar"><i style="width:' + Math.round(frac(s) * 100) + '%"></i></span><small>' + (s.next == null ? 'Max' : s.xp + ' / ' + s.next) + '</small></div>' +
      (isOwnLegend(g) ? '<span class="hh-cap hh-own">Your legend</span>' : '');
  $('hhSk').textContent = GD.sk; $('hhCd').textContent = '⏱ ' + GD.cd + ' s';
  $('hhLine').textContent = GD.d;
  $('hhStory').innerHTML = (STORY[g] || []).map(l => '<p>' + esc(l) + '</p>').join('');
  /* the road: Lv 1..10, the gift each level gave (or "Pick"), a mark on the levels that unlock a look */
  const P = (G.train && G.train.PERKS) || {}, hist = G.train && G.train.history ? G.train.history(g) : [];
  let h = '<div class="hh-track" id="hhTrack"><i></i></div>';
  for (let l = 1; l <= 10; l++) {
    const cs = COS.find(c => c.lv === l), done = l <= L, gid = l >= 2 ? hist[l - 2] : null;
    const gift = l === 1 ? 'Start' : gid && P[gid] ? esc(P[gid].n) : done ? '<span class="pk">Pick</span>' : 'Gift';
    h += '<div class="hh-node ' + (done ? 'done' : 'lock') + (l === L ? ' cur' : '') + '" data-lv="' + l + '"><div class="hh-dot">' + l + (cs ? '<span class="cos" title="' + cs.n + '">' + ({ aura: '✦', sparks: '✧', ring: '◎', crown: '♛' })[cs.id] + '</span>' : '') + '</div><div class="hh-gift">' + gift + '</div></div>';
  }
  const road = $('hhRoad'); road.innerHTML = h;
  requestAnimationFrame(() => { const ns = road.querySelectorAll('.hh-node'); if (ns.length < 10) return;
    const a = ns[0].offsetLeft + ns[0].offsetWidth / 2, b = ns[9].offsetLeft + ns[9].offsetWidth / 2, tr = $('hhTrack');
    tr.style.left = a + 'px'; tr.style.width = (b - a) + 'px'; tr.firstChild.style.width = Math.round(((L - 1 + (L < 10 ? frac(s) : 0)) / 9) * (b - a)) + 'px';
    const cn = ns[L - 1]; road.scrollLeft = Math.max(0, cn.offsetLeft + cn.offsetWidth / 2 - road.clientWidth / 2); });
  /* a pending gift: pick it here */
  const off = lk == null && s.pending > 0 ? s.offer : [];
  $('hhOffer').innerHTML = off.length ? '<div class="hh-h">Pick one</div><div class="row">' + off.map(id => { const Q = P[id] || { n: id, step: 0, what: '' }, v = Math.round(Q.step * 100);
    return '<button data-perk="' + id + '"><b>' + esc(Q.n) + '</b><small>' + esc(Q.what) + ' ' + (v < 0 ? '−' + -v : '+' + v) + '%</small></button>'; }).join('') + '</div>' : '';
  for (const b of $('hhOffer').querySelectorAll('button[data-perk]')) b.addEventListener('click', () => { if (G.train && G.train.pick && G.train.pick(g, b.dataset.perk)) { G.haptic('light'); renderSheet(); paintHome(); } });
  /* the looks */
  $('hhLooks').innerHTML = COS.map(c => '<div class="hh-look' + (L >= c.lv ? '' : ' lock') + '" data-look="' + c.id + '"><canvas width="104" height="104"></canvas><b>' + c.n + '</b><span>' + (L >= c.lv ? '✓' : 'Lv ' + c.lv) + '</span></div>').join('');
  for (const el of $('hhLooks').children) lookIcon(el.querySelector('canvas').getContext('2d'), g, el.dataset.look);
  const pb = $('hhPlay'); pb.disabled = lk != null; pb.textContent = lk != null ? 'Locked' : 'Play as ' + GD.n;
}
/* a small preview of one look: the hero's disc with the look on it */
function lookIcon(c, g, id) {
  const GD = GODS[g]; c.clearRect(0, 0, 104, 104); c.save(); const x = 52, y = id === 'crown' ? 60 : 52, r = 24;
  if (id === 'aura') { const gr = c.createRadialGradient(x, y, r * 0.8, x, y, r * 2.1); gr.addColorStop(0, rgba(GD.c, .7)); gr.addColorStop(1, rgba(GD.c, 0)); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r * 2.1, 0, TAU); c.fill(); }
  if (id === 'sparks') for (let i = 0; i < 9; i++) { const d = 10 + i * 4.5, a = Math.PI * 0.85 + (hash(i) - 0.5) * 0.7; c.fillStyle = 'rgba(255,226,140,' + (1 - i / 10) + ')'; c.beginPath(); c.arc(x + Math.cos(a) * (r + d), y + Math.sin(a) * (r + d) * 0.6 + 6, 3.2 - i * 0.25, 0, TAU); c.fill(); }
  c.fillStyle = GD.c; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); G.sym(c, g, x, y, r * 0.78);
  if (id === 'ring') { c.strokeStyle = goldGrad(c, x - r, y - r, x + r, y + r); c.lineWidth = 5; c.beginPath(); c.arc(x, y, r + 1, 0, TAU); c.stroke(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.fillStyle = i % 2 ? '#fff0b0' : GD.c; c.beginPath(); c.arc(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1), 2.2, 0, TAU); c.fill(); } }
  else { c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  if (id === 'crown') crown(c, x, y - r - 4, 30, GD.c);
  c.restore();
}

/* ---------- the skill videos: one looping 4 s scene per hero, in the game's own picture language ---------- */
const W = 300, H = 180, K = 2, T = 4;
let bg = null;
function arena() {
  if (bg) return bg; bg = document.createElement('canvas'); bg.width = W * K; bg.height = H * K; const c = bg.getContext('2d'); c.scale(K, K);
  const g = c.createRadialGradient(W / 2, H * 0.45, 20, W / 2, H / 2, W * 0.75); g.addColorStop(0, '#1b2330'); g.addColorStop(1, '#0a0e14'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) { const x = hash(i * 3) * W, y = hash(i * 3 + 1) * H, r = 1.5 + hash(i * 3 + 2) * 5; c.fillStyle = hash(i + 99) < 0.5 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, y, r * 1.4, r, hash(i + 7) * 3, 0, TAU); c.fill(); }
  c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; for (let i = 0; i < 6; i++) { let x = hash(i + 300) * W, y = hash(i + 400) * H; c.beginPath(); c.moveTo(x, y); for (let m = 0; m < 4; m++) { x += (hash(i * 9 + m) - 0.5) * 40; y += (hash(i * 9 + m + 50) - 0.5) * 40; c.lineTo(x, y); } c.stroke(); }
  return bg;
}
const path = (pts, t, fe) => { fe = fe || ease; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (t <= b[2]) { const u = fe((t - a[2]) / Math.max(1e-6, b[2] - a[2])); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]; } } const e = pts[pts.length - 1]; return [e[0], e[1]]; };
/* a hero disc: a soft shadow, a glow in his colour, a lit body, the sign, the rob ring (green: you can rob him, red: he can rob you) */
function disc(c, g, x, y, r, o) {
  o = o || {}; const GD = GODS[g], a = o.a == null ? 1 : o.a; if (a <= 0.01) return;
  c.save(); c.globalAlpha = a;
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, y + r * 0.95, r * 0.9, r * 0.28, 0, 0, TAU); c.fill();
  if (o.glow) { const gr = c.createRadialGradient(x, y, r * 0.8, x, y, r * 2.2); gr.addColorStop(0, rgba(o.glowC || GD.c, o.glow)); gr.addColorStop(1, rgba(o.glowC || GD.c, 0)); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r * 2.2, 0, TAU); c.fill(); }
  if (o.carry > 0) { const gr = c.createRadialGradient(x, y, r * 0.6, x, y, r + 6 + Math.sqrt(o.carry) * 1.2); gr.addColorStop(0, 'rgba(255,205,90,.45)'); gr.addColorStop(1, 'rgba(255,205,90,0)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r + 6 + Math.sqrt(o.carry) * 1.2, 0, TAU); c.fill(); }
  const b = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); b.addColorStop(0, '#ffffff'); b.addColorStop(0.18, GD.c); b.addColorStop(1, GD.c);
  c.fillStyle = b; c.globalAlpha = a * 0.999; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.arc(x, y, r, 0.2, Math.PI - 0.2); c.fill();
  c.lineWidth = 2; c.strokeStyle = o.me ? '#fff' : 'rgba(0,0,0,.45)'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  if (o.ring) { c.shadowColor = o.ring; c.shadowBlur = 8; c.strokeStyle = o.ring; c.lineWidth = 2.6; c.beginPath(); c.arc(x, y, r + 4, 0, TAU); c.stroke(); c.shadowBlur = 0; }
  G.sym(c, g, x, y, r * 0.78);
  if (o.carry != null && o.carry !== '' && o.num !== false) { c.font = '800 13px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(o.carry, x, y - r - 8); c.fillStyle = '#ffd36a'; c.fillText(o.carry, x, y - r - 8); }
  c.restore();
}
function coin(c, x, y, v, a, s) {
  a = a == null ? 1 : a; s = s || 1; if (a <= 0.01) return; c.save(); c.globalAlpha = a;
  const g = c.createRadialGradient(x, y, 2, x, y, 15 * s); g.addColorStop(0, 'rgba(255,214,110,.4)'); g.addColorStop(1, 'rgba(255,214,110,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, 15 * s, 0, TAU); c.fill();
  const b = c.createRadialGradient(x - 3 * s, y - 3 * s, 1, x, y, 8 * s); b.addColorStop(0, '#ffe9a6'); b.addColorStop(0.55, '#f5c451'); b.addColorStop(1, '#c98a1c'); c.fillStyle = b; c.beginPath(); c.arc(x, y, 8 * s, 0, TAU); c.fill();
  c.strokeStyle = '#8a6420'; c.lineWidth = 1.2; c.stroke();
  if (v) { c.fillStyle = '#3a2808'; c.font = '800 ' + Math.round(9 * s) + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(v, x, y + 0.5); c.textBaseline = 'alphabetic'; }
  c.restore();
}
function vault(c, x, y, r, t, fill) {
  const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(232,184,74,.30)'); g.addColorStop(1, 'rgba(232,184,74,.05)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(232,184,74,.9)'; c.lineWidth = 2.2; c.setLineDash([8, 6]); c.lineDashOffset = -t * 14; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.setLineDash([]);
  c.fillStyle = 'rgba(243,231,196,.8)'; c.font = '800 10px ' + FONT; c.textAlign = 'center'; c.fillText('VAULT', x, y + r - 8);
  if (fill > 0) { c.strokeStyle = '#ffd36a'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); c.arc(x, y - 4, 24, -Math.PI / 2, -Math.PI / 2 + TAU * c01(fill)); c.stroke(); c.lineCap = 'butt'; }
}
/* a number that pops up and floats away */
function pop(c, txt, x, y, col, age, size) {
  if (age < 0 || age > 1) return; const s = (size || 17) * (0.7 + 0.3 * eOut(age * 4));
  c.save(); c.globalAlpha = 1 - eIn(age); c.font = '800 ' + Math.round(s) + 'px ' + FONT; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.85)';
  const yy = y - eOut(age) * 20; c.strokeText(txt, x, yy); c.fillStyle = col; c.fillText(txt, x, yy); c.restore();
}
/* a burst of sparks, worked out from the time alone (the loop has no state) */
function burst(c, x, y, t, t0, n, col, spd, life, seed) {
  const u = (t - t0) / (life || 0.7); if (u < 0 || u > 1) return; c.save();
  for (let i = 0; i < n; i++) { const a = hash(i + (seed || 0)) * TAU, v = (spd || 40) * (0.5 + hash(i + 77 + (seed || 0))), d = v * eOut(u);
    c.globalAlpha = (1 - u) * 0.95; c.fillStyle = col; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d + u * u * 8, 1.2 + 1.6 * (1 - u), 0, TAU); c.fill(); }
  c.restore();
}
function ringFx(c, x, y, r, col, u, w) { if (u < 0 || u > 1) return; c.save(); c.globalAlpha = 1 - u; c.shadowColor = col; c.shadowBlur = 12; c.strokeStyle = col; c.lineWidth = (w || 3) * (1 - u * 0.5); c.beginPath(); c.arc(x, y, r * (0.25 + 0.75 * eOut(u)), 0, TAU); c.stroke(); c.restore(); }
/* coins flying out of a hero (a robbery or a strike): n coins in arcs to their spots */
function spill(c, x, y, t, t0, n, v, seed, rr, skip) {
  const out = []; for (let i = 0; i < n; i++) { const a = hash(i + seed) * TAU, d = (rr || 30) * (0.6 + 0.7 * hash(i + seed + 33)), tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d * 0.7, u = (t - t0) / 0.6;
    if (u < 0) continue; const k = eOut(u); out.push([tx, ty]); if (!skip || !skip(tx, ty)) coin(c, lerp(x, tx, k), lerp(y, ty, k) - Math.sin(Math.min(1, u) * Math.PI) * 16, v, 1, 0.85); } return out;
}
/* a jagged bolt with a glow; it flickers with the time */
function bolt(c, x1, y1, x2, y2, t, col, seed, wd) {
  c.save(); const n = 7, f = Math.floor(t * 30); c.shadowColor = col; c.shadowBlur = 14; c.lineJoin = 'round';
  for (const [lw, cl] of [[wd || 4, col], [(wd || 4) * 0.4, '#ffffff']]) { c.strokeStyle = cl; c.lineWidth = lw; c.beginPath(); c.moveTo(x1, y1);
    for (let i = 1; i < n; i++) { const u = i / n, j = (hash(i + f * 13 + (seed || 0)) - 0.5) * 22; const nx = -(y2 - y1), ny = x2 - x1, m = Math.hypot(nx, ny) || 1; c.lineTo(lerp(x1, x2, u) + nx / m * j, lerp(y1, y2, u) + ny / m * j); }
    c.lineTo(x2, y2); c.stroke(); }
  c.restore();
}
/* afterimages behind a moving hero: earlier positions, fading */
function ghosts(c, g, fn, t, n, dt, r) { for (let i = n; i >= 1; i--) { const q = fn(t - i * dt); disc(c, g, q[0], q[1], r, { a: 0.32 * (1 - i / (n + 1)), num: false }); } }
function streaks(c, x, y, dx, dy, col, a) { c.save(); c.globalAlpha = a; c.strokeStyle = col; c.lineCap = 'round'; for (let i = 0; i < 5; i++) { const o = (i - 2) * 6, l = 16 + hash(i) * 22; c.lineWidth = 2 - Math.abs(i - 2) * 0.4; c.beginPath(); c.moveTo(x - dx * 18 - dy * o, y - dy * 18 + dx * o); c.lineTo(x - dx * (18 + l) - dy * o, y - dy * (18 + l) + dx * o); c.stroke(); } c.restore(); }
function puff(c, x, y, t, t0, col, n, size) { const u = (t - t0) / 0.8; if (u < 0 || u > 1) return; c.save();
  for (let i = 0; i < (n || 6); i++) { const a = i / (n || 6) * TAU + hash(i) * 0.6, d = (size || 18) * eOut(u) * (0.7 + hash(i + 5) * 0.6); c.globalAlpha = (1 - u) * 0.85; c.fillStyle = col; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, (size || 18) * 0.42 * (0.6 + 0.6 * u), 0, TAU); c.fill(); }
  c.restore(); }
const RED = '#ff5a5a', GREEN = '#5be38a';

const SCENES = {
  /* Hermes: a thief closes in; the dash carries him past it, into a vault */
  hermes: (c, t) => {
    const VX = 258, VY = 92; const hp = q => q < 1 ? path([[34, 96, 0], [108, 96, 1]], q) : q < 1.45 ? [lerp(108, 228, eOut((q - 1) / 0.45)), 96 - Math.sin(c01((q - 1) / 0.45) * Math.PI) * 6] : path([[228, 96, 1.45], [VX, VY, 1.9], [VX, VY, 4]], q);
    const banked = t >= 2.9; vault(c, VX, VY, 36, t, t >= 1.9 && !banked ? (t - 1.9) : 0);
    const th = path([[200, 30, 0], [150, 78, 1.05], [128, 102, 1.45], [118, 104, 4]], t, eOut); disc(c, 'koroglu', th[0], th[1], 14, { ring: RED, carry: 6 });
    if (t > 1 && t < 1.7) { ghosts(c, 'hermes', hp, t, 5, 0.05, 20); const h = hp(t); streaks(c, h[0], h[1], 1, 0, '#bff4ff', 1 - c01((t - 1.4) / 0.3)); }
    const h = hp(t); disc(c, 'hermes', h[0], h[1], 20, { me: 1, carry: banked ? null : 30, glow: t > 1 && t < 1.5 ? 0.5 : 0 });
    ringFx(c, 108, 96, 40, GODS.hermes.c, (t - 1) / 0.5);
    pop(c, 'missed', 128, 84, RED, (t - 1.4) / 1.2, 15); pop(c, '🏦 +30', VX, VY - 34, '#ffd36a', (t - 2.9) / 1.1, 18);
  },
  /* Thor: thunder in a ring; the richer rival in reach spills coins, Thor picks them up */
  thor: (c, t) => {
    const R = 96, X = 108, Y = 100, A = [178, 74], B = [272, 40];
    const TP = [[X, Y, 0], [X, Y, 2], [146, 120, 2.6], [212, 126, 3.3], [212, 126, 4]], tp = path(TP, t);
    const taken = (x, y) => { for (let s = 2; s <= t; s += 0.04) { const p = path(TP, s); if (Math.hypot(x - p[0], y - p[1]) < 26) return true; } return false; };
    let pickedN = 0; if (t >= 1.15) for (const q of spill(c, A[0], A[1], t, 1.15, 5, 2, 11, 34, taken)) if (taken(q[0], q[1])) pickedN++;
    disc(c, 'loki', B[0], B[1], 17, { ring: GREEN, carry: 30 });
    disc(c, 'amirani', A[0] + Math.sin(t * 2) * 2, A[1], 22, { ring: GREEN, carry: t >= 1.15 ? 32 : 42 });
    if (t >= 1 && t < 1.8) { c.save(); c.globalAlpha = 0.25 * (1 - (t - 1) / 0.8); c.fillStyle = '#c9d6ff'; c.fillRect(0, 0, W, H); c.restore(); }
    ringFx(c, X, Y, R, GODS.thor.c, (t - 1) / 0.7, 4);
    if (t >= 1 && t < 1.4) { bolt(c, X, Y, A[0], A[1], t, '#9fb2ff', 3); bolt(c, X, Y - 4, X + 40, Y - 60, t, '#9fb2ff', 9, 2); }
    disc(c, 'thor', tp[0], tp[1], 18, { me: 1, carry: 10 + pickedN * 2, glow: t >= 1 && t < 1.6 ? 0.6 : 0 });
    pop(c, '−10', A[0], A[1] - 34, '#9fb2ff', (t - 1.15) / 1.2, 18);
    burst(c, A[0], A[1], t, 1.05, 14, '#dfe6ff', 46, 0.6, 3);
  },
  /* Loki: he vanishes, a decoy runs off with his gold, the chaser follows the decoy */
  loki: (c, t) => {
    const lp = path([[84, 96, 0], [118, 100, 1.1], [205, 150, 3.2], [240, 150, 4]], t);
    const dp = path([[118, 100, 1.1], [180, 62, 2.2], [236, 42, 3.0], [236, 42, 4]], t, x => x);
    const cp = t < 1.1 ? path([[18, 100, 0], [84, 100, 1.1]], t) : path([[84, 100, 1.1], [150, 78, 2.3], [226, 48, 3.0], [220, 50, 4]], t, eOut);
    const inv = t >= 1.1 && t < 3.3, lA = inv ? 0.14 : t >= 3.3 ? c01((t - 3.3) / 0.4) : 1;
    if (t >= 1.1 && t < 3.0) disc(c, 'loki', dp[0], dp[1], 20, { a: 0.9, carry: 30 });
    disc(c, 'thor', cp[0], cp[1], 14, { ring: RED, carry: 5 });
    disc(c, 'loki', lp[0], lp[1], 20, { me: 1, a: Math.max(0.14, lA), carry: inv ? null : 30 });
    ringFx(c, 118, 100, 52, GODS.loki.c, (t - 1.1) / 0.6); puff(c, 118, 100, t, 1.1, rgba(GODS.loki.c, 0.55), 8, 20);
    burst(c, 236, 42, t, 3.0, 18, GODS.loki.c, 40, 0.8, 21); pop(c, 'fooled!', 236, 28, '#7fd36a', (t - 3.0) / 1.0, 16);
  },
  /* Amirani: chains wrap him; the thief's touch bounces off */
  amirani: (c, t) => {
    const ap = [168 + Math.sin(t * 1.5) * 4, 96], hit = 1.9;
    const tp = t < hit ? path([[26, 70, 0], [ap[0] - 34, 92, hit]], t, eIn) : path([[ap[0] - 34, 92, hit], [92, 70, hit + 0.6], [88, 70, 4]], t, eOut);
    disc(c, 'hermes', tp[0], tp[1], 14, { ring: RED, carry: 6 });
    if (t >= 0.9 && t < 3.7) {   // the chain: links around him, turning
      const u = eOut((t - 0.9) / 0.4), fade = t > 3.4 ? 1 - (t - 3.4) / 0.3 : 1; c.save(); c.globalAlpha = fade; c.translate(ap[0], ap[1]); c.rotate(t * 0.8);
      c.shadowColor = '#ee6a4c'; c.shadowBlur = 10; const n = 14, rr = 34 * u;
      for (let i = 0; i < n; i++) { const a = i / n * TAU; c.save(); c.translate(Math.cos(a) * rr, Math.sin(a) * rr); c.rotate(a + Math.PI / 2 + (i % 2 ? Math.PI / 2 : 0)); c.strokeStyle = i % 2 ? '#ffd0c0' : '#ee6a4c'; c.lineWidth = 2.4; c.beginPath(); c.ellipse(0, 0, 6.5, 3.6, 0, 0, TAU); c.stroke(); c.restore(); }
      c.restore();
    }
    disc(c, 'amirani', ap[0], ap[1], 24, { me: 1, carry: 40 });
    ringFx(c, ap[0], ap[1], 60, GODS.amirani.c, (t - 0.9) / 0.6);
    burst(c, ap[0] - 30, 92, t, hit, 16, '#ffd0a0', 36, 0.6, 5);
    pop(c, 'safe', ap[0], 50, '#f5c451', (t - hit) / 1.3, 19);
  },
  /* Dali: the hunt; she runs 40 % faster, catches the richer rival and robs him */
  dali: (c, t) => {
    const hit = 2.25, rp = t < hit ? path([[120, 92, 0], [214, 82, hit]], t, x => x) : path([[214, 82, hit], [236, 70, hit + 0.5], [240, 68, 4]], t, eOut);
    const dp = q => q < 0.8 ? path([[28, 104, 0], [70, 100, 0.8]], q, x => x) : q < hit ? path([[70, 100, 0.8], [188, 86, hit]], q, x => x) : path([[188, 86, hit], [196, 92, hit + 0.4], [196, 92, 4]], q, eOut);
    if (t >= hit) spill(c, 214, 82, Math.min(t, hit + 0.7), hit, 4, 2, 31, 26);
    disc(c, 'perun', rp[0], rp[1], 20, { ring: GREEN, carry: t >= hit ? 23 : 36 });
    if (t >= 0.8 && t < hit + 0.1) { ghosts(c, 'dali', dp, t, 6, 0.045, 16); const d = dp(t); streaks(c, d[0], d[1], 0.99, -0.12, '#ffe58a', 0.85); }
    const d = dp(t); disc(c, 'dali', d[0], d[1], 16, { me: 1, carry: t >= hit ? 11 : 4, glow: t >= 0.8 && t < hit ? 0.55 : 0 });
    ringFx(c, 70, 100, 44, GODS.dali.c, (t - 0.8) / 0.5);
    pop(c, '+7', d[0], d[1] - 30, '#ffd36a', (t - hit) / 1.2, 17); pop(c, '−13', rp[0] + 18, rp[1] - 40, '#ff7a7a', (t - hit) / 1.2, 17);
  },
  /* Robin Hood: the outlaw mark; his next robbery takes half */
  robin: (c, t) => {
    const hit = 2.0, V = [206 + Math.sin(t * 1.2) * 6, 92];
    const rp = t < hit ? path([[34, 104, 0], [60, 102, 0.6], [V[0] - 36, 96, hit]], t) : path([[V[0] - 36, 96, hit], [140, 110, hit + 0.5], [136, 112, 4]], t, eOut);
    if (t >= 0.6 && t < 1.05) { const u = (t - 0.6) / 0.45, ax = lerp(74, V[0] - 20, eOut(u)), ay = lerp(100, V[1], eOut(u)) - Math.sin(u * Math.PI) * 18;
      c.save(); c.translate(ax, ay); c.rotate(Math.atan2(V[1] - 100, V[0] - 94) - Math.cos(u * Math.PI) * 0.5); c.strokeStyle = '#d8f0c0'; c.lineWidth = 2; c.beginPath(); c.moveTo(-14, 0); c.lineTo(6, 0); c.stroke(); c.fillStyle = '#d8f0c0'; c.beginPath(); c.moveTo(10, 0); c.lineTo(3, -4); c.lineTo(3, 4); c.fill(); c.restore(); }
    const marked = t >= 1.05 && t < hit;
    if (marked) { c.save(); c.translate(V[0], V[1]); c.strokeStyle = 'rgba(63,163,77,.9)'; c.lineWidth = 1.6; c.setLineDash([3, 4]); c.lineDashOffset = -t * 20; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.stroke(); c.setLineDash([]);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + t; c.beginPath(); c.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); c.lineTo(Math.cos(a) * 40, Math.sin(a) * 40); c.stroke(); } c.restore(); }
    if (t >= hit) spill(c, V[0], V[1], Math.min(t, hit + 0.7), hit, 5, 2, 41, 30);
    disc(c, 'thor', V[0], V[1], 24, { ring: GREEN, carry: t >= hit ? 20 : 40 });
    disc(c, 'robin', rp[0], rp[1], 15, { me: 1, carry: t >= hit ? 14 : 4, glow: t >= 0.6 && t < hit ? 0.5 : 0 });
    ringFx(c, 60, 102, 42, GODS.robin.c, (t - 0.6) / 0.5);
    if (t >= hit && t < hit + 1.4) { const u = (t - hit) / 1.4; c.save(); c.globalAlpha = 1 - eIn(u); c.font = '800 ' + Math.round(26 + 8 * eOut(u * 3)) + 'px ' + FONT; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText('½', V[0] + 30, V[1] - 26); c.fillStyle = '#7fe08a'; c.fillText('½', V[0] + 30, V[1] - 26); c.restore(); }
    pop(c, '+10', rp[0], rp[1] - 28, '#ffd36a', (t - hit) / 1.2, 17); pop(c, '−20', V[0], V[1] - 36, '#ff7a7a', (t - hit) / 1.2, 17);
  },
  /* Koroğlu: a long gallop charge, sweeping up a line of coins */
  koroglu: (c, t) => {
    const s0 = 0.7, s1 = 1.6, kx = t < s0 ? lerp(26, 40, t / s0) : t < s1 ? lerp(40, 268, ease((t - s0) / (s1 - s0))) : 268 - Math.sin(c01((t - s1) / 0.5) * Math.PI) * 4, ky = 96 + (t >= s0 && t < s1 ? Math.abs(Math.sin(t * 22)) * -3 : 0);
    const xs = [86, 116, 146, 176, 206, 236]; let got = 0;
    for (const x of xs) { if (kx >= x) got++; else coin(c, x, 96 + Math.sin(t * 3 + x) * 1.5, 8); }
    if (t >= s0 && t < s1 + 0.6) for (let i = 0; i < 9; i++) { const tt = s0 + i * 0.1; if (tt > t || tt > s1) continue; const x = lerp(40, 268, ease((tt - s0) / (s1 - s0))); puff(c, x - 14, 112, t, tt, 'rgba(160,120,80,.5)', 4, 9); }
    if (t >= s0 && t < s1) { streaks(c, kx, ky, 1, 0, '#ffd2a0', 0.9); ghosts(c, 'koroglu', q => [q < s0 ? 40 : lerp(40, 268, ease((q - s0) / (s1 - s0))), 96], t, 4, 0.06, 19); }
    for (const x of xs) if (kx >= x && t < s1 + 0.5) burst(c, x, 96, t, s0 + (s1 - s0) * (x - 40) / 228 * 0.85, 6, '#ffe08a', 22, 0.5, x);
    disc(c, 'koroglu', kx, ky, 19, { me: 1, carry: got * 8 || null, glow: t >= s0 && t < s1 ? 0.5 : 0 });
    ringFx(c, 40, 96, 44, GODS.koroglu.c, (t - s0) / 0.5);
    pop(c, '+48', 268, 60, '#ffd36a', (t - s1) / 1.4, 18);
  },
  /* Sun Wukong: thieves close in; a cloud leap lands him far ahead */
  wukong: (c, t) => {
    const s0 = 1.2, s1 = 1.75, A = [86, 100], B = [232, 96];
    let wx, wy, sc = 1;
    if (t < s0) { wx = A[0] + Math.sin(t * 3) * 2; wy = A[1]; } else if (t < s1) { const u = ease((t - s0) / (s1 - s0)); wx = lerp(A[0], B[0], u); wy = lerp(A[1], B[1], u) - Math.sin(u * Math.PI) * 56; sc = 1 + Math.sin(u * Math.PI) * 0.35; } else { wx = B[0]; wy = B[1]; }
    if (t >= s0 && t < s1 + 0.5) { c.save(); c.globalAlpha = 1 - c01((t - s1) / 0.5); c.strokeStyle = 'rgba(255,240,200,.6)'; c.setLineDash([2, 6]); c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 20; i++) { const u = i / 20, x = lerp(A[0], B[0], u), y = lerp(A[1], B[1], u) - Math.sin(u * Math.PI) * 56; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); c.setLineDash([]); c.restore(); }
    const t1 = path([[18, 60, 0], [66, 88, s0 + 0.3], [72, 92, 4]], t, eOut), t2 = path([[24, 150, 0], [70, 116, s0 + 0.3], [74, 112, 4]], t, eOut);
    disc(c, 'loki', t1[0], t1[1], 13, { ring: RED, carry: 4 }); disc(c, 'anansi', t2[0], t2[1], 13, { ring: RED, carry: 3 });
    if (t >= s0 && t < s1) { c.save(); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(wx, lerp(A[1], B[1], ease((t - s0) / (s1 - s0))) + 18, 16 / sc, 5 / sc, 0, 0, TAU); c.fill(); c.restore(); }
    puff(c, A[0], A[1] + 10, t, s0, 'rgba(240,240,255,.75)', 7, 22); puff(c, B[0], B[1] + 10, t, s1 - 0.05, 'rgba(240,240,255,.75)', 7, 22);
    if (t >= s0 - 0.05 && t < s1) { c.save(); c.fillStyle = 'rgba(245,245,255,.9)'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(wx - 12 + i * 8, wy + 18 * sc, 7 * sc, 0, TAU); c.fill(); } c.restore(); }
    disc(c, 'wukong', wx, wy, 19 * sc, { me: 1, carry: 30 });
    pop(c, '?', 74, 84, '#ffffff', (t - s0 - 0.3) / 1.2, 20);
  },
  /* Anansi: a web ring; every rival inside slows down */
  anansi: (c, t) => {
    const X = 150, Y = 94, s0 = 1.0, R = 82, u = eOut((t - s0) / 0.5);
    if (t >= s0 && t < 3.8) { const fade = t > 3.4 ? 1 - (t - 3.4) / 0.4 : 1; c.save(); c.globalAlpha = 0.9 * fade; c.strokeStyle = 'rgba(210,190,255,.75)'; c.shadowColor = GODS.anansi.c; c.shadowBlur = 8; c.lineWidth = 1.2;
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.2; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * R * u, Y + Math.sin(a) * R * u); c.stroke(); }
      for (let k = 1; k <= 4; k++) { const rr = R * u * k / 4; c.beginPath(); for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU + 0.2, sag = i % 1 ? 0 : 0.92; const x = X + Math.cos(a) * rr, y = Y + Math.sin(a) * rr; if (!i) c.moveTo(x, y); else { const am = (i - 0.5) / 10 * TAU + 0.2; c.quadraticCurveTo(X + Math.cos(am) * rr * sag, Y + Math.sin(am) * rr * sag, x, y); } } c.stroke(); }
      c.restore(); }
    const riv = [['thor', [24, 30], [114, 70]], ['hermes', [282, 46], [192, 76]], ['perun', [262, 168], [190, 124]]];
    riv.forEach(([g, a, b], i) => { const fast = c01(t / s0), pre = [lerp(a[0], b[0], fast * 0.62), lerp(a[1], b[1], fast * 0.62)], slow = t > s0 ? c01((t - s0) / 3) * 0.38 : 0, x = lerp(a[0], b[0], fast * 0.62 + slow), y = lerp(a[1], b[1], fast * 0.62 + slow);
      if (t > s0 + 0.2) { c.save(); c.strokeStyle = 'rgba(210,190,255,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(lerp(x, X, 0.3), lerp(y, Y, 0.3)); c.stroke(); c.restore(); }
      disc(c, g, x, y, 15, { ring: GREEN, carry: [22, 30, 18][i] }); pop(c, 'slow', x, y - 30, '#cdb6ff', (t - s0 - 0.2 - i * 0.12) / 1.3, 14); void pre; });
    const ap = path([[X, Y, 0], [X, Y, 2.2], [X, 150, 3.4], [X, 150, 4]], t);
    disc(c, 'anansi', ap[0], ap[1], 17, { me: 1, carry: 8, glow: t >= s0 && t < 1.6 ? 0.5 : 0 });
    ringFx(c, X, Y, R, GODS.anansi.c, (t - s0) / 0.6, 4);
  },
  /* Kitsune: two foxfire decoys run off; the chaser follows the wrong one */
  kitsune: (c, t) => {
    const s0 = 1.0, kp = path([[100, 96, 0], [118, 96, s0], [230, 100, 3.4], [250, 100, 4]], t);
    const d1 = path([[118, 96, s0], [190, 50, 2.1], [244, 30, 2.9], [244, 30, 4]], t, x => x), d2 = path([[118, 96, s0], [186, 148, 2.2], [240, 162, 3.2], [240, 162, 4]], t, x => x);
    const cp = t < s0 ? path([[16, 96, 0], [72, 96, s0]], t) : path([[72, 96, s0], [148, 74, 2.3], [234, 36, 2.9], [228, 38, 4]], t, eOut);
    const wisps = (p, seed) => { c.save(); for (let i = 0; i < 7; i++) { const age = ((t * 2.2 + hash(i + seed)) % 1), x = p[0] - (age * 26) + Math.sin(t * 9 + i) * 3, y = p[1] - age * 12 + Math.cos(t * 7 + i) * 3; c.globalAlpha = (1 - age) * 0.8; c.fillStyle = i % 2 ? '#ffb3d1' : '#9fd8ff'; c.beginPath(); c.arc(x, y, 3.6 * (1 - age) + 1, 0, TAU); c.fill(); } c.restore(); };
    if (t >= s0 && t < 2.9) { wisps(d1, 3); disc(c, 'kitsune', d1[0], d1[1], 17, { a: 0.85, carry: 30, glow: 0.45, glowC: '#ffb3d1' }); }
    if (t >= s0 && t < 3.4) { const a = t > 3.1 ? 1 - (t - 3.1) / 0.3 : 0.85; wisps(d2, 9); disc(c, 'kitsune', d2[0], d2[1], 17, { a, carry: 30, glow: 0.45, glowC: '#9fd8ff' }); }
    disc(c, 'thor', cp[0], cp[1], 14, { ring: RED, carry: 5 });
    const inv = t >= s0 && t < 3.3; disc(c, 'kitsune', kp[0], kp[1], 17, { me: 1, a: inv ? 0.14 : t >= 3.3 ? c01((t - 3.3) / 0.4) : 1, carry: inv ? null : 30 });
    ringFx(c, 118, 96, 50, GODS.kitsune.c, (t - s0) / 0.6);
    burst(c, 244, 30, t, 2.9, 18, '#ffb3d1', 38, 0.8, 17); pop(c, 'fooled!', 244, 20, '#ffb3d1', (t - 2.9) / 1.0, 15);
  },
  /* Anubis: judgement; the richest near him slows, and Anubis takes from him */
  anubis: (c, t) => {
    const s0 = 1.0, hit = 2.7, X = 64, Y = 96;
    const rv = [['hermes', 12, [128, 46], [186, 40]], ['thor', 45, [190, 110], [262, 96]], ['loki', 20, [150, 156], [214, 162]]];
    let rich = null;
    rv.forEach(([g, cr, a, b], i) => { const judged = i === 1 && t >= s0; const u = judged ? (s0 + (t - s0) * 0.15) / 4 : t / 4; const x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u);
      if (judged) { rich = [x, y]; c.save(); c.translate(x, y); c.rotate(-t * 1.5); c.strokeStyle = 'rgba(43,179,163,.95)'; c.shadowColor = '#2bb3a3'; c.shadowBlur = 10; c.lineWidth = 2; c.setLineDash([5, 5]); c.beginPath(); c.arc(0, 0, 30, 0, TAU); c.stroke(); c.setLineDash([]); c.restore(); }
      disc(c, g, x, y, i === 1 ? 23 : 15, { ring: GREEN, carry: i === 1 && t >= hit ? 29 : cr }); if (i === 1) rich = [x, y]; });
    if (rich && t >= s0 && t < hit) { const u = c01((t - s0) / 0.4); c.save(); c.globalAlpha = u; c.translate(rich[0], rich[1] - 44); c.strokeStyle = '#7fe3d6'; c.fillStyle = '#7fe3d6'; c.lineWidth = 1.8; const tilt = Math.sin(t * 2) * 0.18;
      c.beginPath(); c.moveTo(0, -8); c.lineTo(0, 8); c.stroke(); c.save(); c.rotate(tilt); c.beginPath(); c.moveTo(-14, 0); c.lineTo(14, 0); c.stroke(); for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 14, 5, 5, 0, Math.PI); c.fill(); } c.restore(); c.restore(); }
    const ap = t < 1.4 ? [X, Y] : path([[X, Y, 1.4], [rich[0] - 40, rich[1] - 4, hit], [rich[0] - 52, rich[1] - 10, hit + 0.5], [rich[0] - 52, rich[1] - 10, 4]], t, t < hit ? ease : eOut);
    if (t >= hit && rich) spill(c, rich[0], rich[1], Math.min(t, hit + 0.7), hit, 4, 2, 51, 28);
    disc(c, 'anubis', ap[0], ap[1], 16, { me: 1, carry: t >= hit ? 14 : 6, glow: t >= s0 && t < 1.6 ? 0.5 : 0 });
    ringFx(c, X, Y, 150, GODS.anubis.c, (t - s0) / 0.8, 4);
    if (rich) { pop(c, 'judged', rich[0] + 52, rich[1] - 8, '#7fe3d6', (t - s0 - 0.2) / 1.4, 15); pop(c, '−16', rich[0], rich[1] - 34, '#ff7a7a', (t - hit) / 1.2, 17); }
  },
  /* Perun: the sky darkens, a bolt strikes the richest; he spills a third */
  perun: (c, t) => {
    const s0 = 1.1, A = [192 + Math.sin(t) * 4, 84], B = [250, 146], P = [70, 112];
    if (t >= s0 - 0.5 && t < s0 + 1.2) { c.save(); c.globalAlpha = 0.35 * Math.sin(c01((t - s0 + 0.5) / 1.7) * Math.PI); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.restore(); }
    if (t >= s0 + 0.05) spill(c, A[0], A[1], Math.min(t, s0 + 0.65), s0 + 0.05, 6, 3, 61, 34);
    disc(c, 'loki', B[0], B[1], 16, { ring: GREEN, carry: 15 });
    disc(c, 'hermes', A[0], A[1], 23, { ring: GREEN, carry: t >= s0 ? 32 : 48 });
    if (t >= s0 && t < s0 + 0.35) { bolt(c, A[0] + 30, -6, A[0], A[1] - 10, t, '#e6ecff', 7, 5); bolt(c, A[0] + 50, -6, A[0] + 14, 30, t, '#e6ecff', 15, 2); }
    if (t >= s0 && t < s0 + 0.6) { c.save(); c.globalAlpha = 0.45 * (1 - (t - s0) / 0.6); c.fillStyle = '#eef3ff'; c.fillRect(0, 0, W, H); c.restore(); }
    burst(c, A[0], A[1], t, s0, 18, '#e6ecff', 50, 0.6, 7);
    const pp = path([[P[0], P[1], 0], [P[0], P[1], 1.8], [134, 104, 3.2], [138, 104, 4]], t);
    disc(c, 'perun', pp[0], pp[1], 16, { me: 1, carry: 5, glow: t >= s0 - 0.2 && t < s0 + 0.4 ? 0.6 : 0 });
    ringFx(c, P[0], P[1], 120, GODS.perun.c, (t - s0 + 0.1) / 0.7);
    pop(c, '−16', A[0], A[1] - 36, '#dfe6ff', (t - s0) / 1.3, 18);
  },
};
function video(now) {
  const t = ((now - t0) / 1000) % T, c = vc; c.setTransform(K, 0, 0, K, 0, 0); c.drawImage(arena(), 0, 0, W, H); c.textBaseline = 'alphabetic';
  try { (SCENES[cur] || SCENES.hermes)(c, t); } catch (e) { G.showErr('heroes video: ' + (e && e.message || e)); }
  const f = t < 0.25 ? 1 - t / 0.25 : t > T - 0.3 ? (t - (T - 0.3)) / 0.3 : 0;   // a soft fade at the loop's seam
  if (f > 0) { c.fillStyle = 'rgba(10,14,20,' + (f * 0.85) + ')'; c.fillRect(0, 0, W, H); }
  const vg = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.72); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  frames.vid++;
}
function medalFrame(now) {
  const t = (now - t0) / 1000, c = mc, s = 260; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, s, s);
  const lk = locked(cur) != null; medal(c, cur, s / 2, s / 2 + 10, 92, { t, lvl: lk ? 1 : level(cur), dim: lk });
  if (lk) { c.font = '600 44px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🔒', s / 2, s / 2 + 12); c.textBaseline = 'alphabetic'; }
}

/* ---------- the home stage: an overlay over the medallion (looks + the shine), "Lv N" + XP bar under the name ---------- */
const stage = $('stage'), stCv = $('stCv');
const fxc = document.createElement('canvas'); fxc.id = 'hgStFx'; fxc.setAttribute('aria-hidden', 'true');
const lvEl = document.createElement('div'); lvEl.id = 'hgStLv';
if (stage && stCv) { stage.appendChild(fxc); stage.appendChild(lvEl); }
let fxSize = 0, lastPaint = 0;
function layoutHome() {
  if (!stCv || !stCv.offsetParent) return; const w = stCv.offsetWidth, F = 1.5, size = Math.round(w * F), dpr = Math.min(2, window.devicePixelRatio || 1);
  fxc.style.width = fxc.style.height = size + 'px'; fxc.style.left = Math.round(stCv.offsetLeft + w / 2 - size / 2) + 'px'; fxc.style.top = Math.round(stCv.offsetTop + stCv.offsetHeight / 2 - size / 2) + 'px';
  const px = Math.round(size * dpr); if (fxc.width !== px) { fxc.width = fxc.height = px; } fxSize = size;
}
function paintHome() {
  const g = G.god; if (!GODS[g]) return; const s = tget(g);
  lvEl.innerHTML = (s.lvl >= 10 ? '<span class="ep">' + EPITHET + '</span>' : '') + '<span class="hh-cap">Lv ' + s.lvl + '</span><span class="hh-bar"><i style="width:' + Math.round(frac(s) * 100) + '%"></i></span>';
  lvEl.dataset.lvl = s.lvl; lvEl.dataset.god = g; if (stage) stage.classList.toggle('hh-crowned', s.lvl >= 10); layoutHome();
}
function homeFrame(now) {
  if (!fxSize) layoutHome(); if (!fxSize) return;
  const c = fxc.getContext('2d'), px = fxc.width, k = px / fxSize, t = (now - t0) / 1000, R0 = stCv.offsetWidth * 150 / 320;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, px, px); c.setTransform(k, 0, 0, k, 0, 0);
  medal(c, G.god, fxSize / 2, fxSize / 2, R0, { t, lvl: level(G.god), body: false, crownW: 0.46 });
  if (now - lastPaint > 500) { lastPaint = now; const L = level(G.god); if (String(L) !== lvEl.dataset.lvl || G.god !== lvEl.dataset.god) paintHome(); }
  frames.home++;
}

/* ---------- one loop: the video and the sheet's medallion while the sheet shows, the home overlay while the home screen shows ---------- */
const isOn = el => !!el && el.classList.contains('on');
const homeOn = () => isOn($('title')) && !isOn($('hud')) && !isOn(sh) && !document.hidden;
const sheetOn = () => isOn(sh) && !document.hidden;
let lastHome = 0;
function loop(now) {
  raf = 0; const so = sheetOn(), ho = homeOn(); if (!so && !ho) return;
  raf = requestAnimationFrame(loop);
  if (so) { video(now); medalFrame(now); }
  if (ho && now - lastHome > 30) { lastHome = now; homeFrame(now); }   // the idle shine needs ~30 fps
}
const kick = () => { if (!raf && (sheetOn() || homeOn())) raf = requestAnimationFrame(loop); };
document.addEventListener('visibilitychange', kick);
window.addEventListener('resize', () => { layoutHome(); kick(); });
try { const mo = new MutationObserver(kick); for (const id of ['title', 'hud']) { const el = $(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ['class'] }); } mo.observe(sh, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}

/* a short landscape window: the video column is as wide as the video at the body's height (so the skill chips sit on the picture) */
const LAND = window.matchMedia ? window.matchMedia('(max-height:430px) and (min-aspect-ratio:4/3)') : { matches: false };
function layoutSheet() {
  const body = $('hhBody'), media = sh.querySelector('.hh-media'); if (!body || !media) return;
  if (LAND.matches && isOn(sh)) { const w = Math.round(Math.min(body.clientHeight * 5 / 3, body.clientWidth * 0.58)); media.style.flex = '0 0 ' + w + 'px'; media.style.width = w + 'px'; }
  else { media.style.flex = ''; media.style.width = ''; }
}
window.addEventListener('resize', layoutSheet);
/* ---------- open, close, switch ---------- */
function open(g) {
  cur = GODS[g] ? g : (GODS[G.god] ? G.god : 'hermes'); t0 = performance.now();
  for (const sc of document.querySelectorAll('.scr.on')) if (sc !== sh && sc.id !== 'title') sc.classList.remove('on');
  sh.classList.add('on'); renderSheet(); layoutSheet(); $('hhBody').scrollTop = 0; kick(); G.haptic('light');
}
function close() { sh.classList.remove('on'); paintHome(); kick(); }
function shift(d) { const L = list(); cur = L[(L.indexOf(cur) + d + L.length) % L.length]; t0 = performance.now(); renderSheet(); G.haptic('light'); }
$('hhX').addEventListener('click', close);
$('hhPrev').addEventListener('click', () => shift(-1)); $('hhNext').addEventListener('click', () => shift(1));
$('hhPlay').addEventListener('click', () => {
  if (locked(cur) != null) return;
  const b = document.querySelector('#gods .god[data-god="' + cur + '"]'); if (b) b.click();
  close();
});
/* swipe left / right on the sheet (not on the level road) switches heroes */
{ let sx = null, sy = 0;
  sh.addEventListener('pointerdown', e => { if (e.target.closest('button,.hh-road,.hh-offer')) { sx = null; return; } sx = e.clientX; sy = e.clientY; });
  sh.addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) shift(dx < 0 ? 1 : -1); }); }
/* the home medallion and the name open the sheet (a tap; a swipe stays the core's hero switch) */
if (stCv) { let px = null, py = 0;
  stCv.addEventListener('pointerdown', e => { px = e.clientX; py = e.clientY; });
  stCv.addEventListener('click', e => { const moved = px != null && Math.hypot(e.clientX - px, e.clientY - py) > 12; px = null; if (!moved) open(G.god); }); }
{ const nm = $('stName'); if (nm) nm.addEventListener('click', () => open(G.god)); }
/* the picker: a long press or a double tap on a card opens that hero; the lock tile opens the next locked legend */
{ const box = $('gods'); let lp = 0, lpFired = false, lastTap = { g: null, at: 0 }, down = null;
  if (box) {
    box.addEventListener('pointerdown', e => { const b = e.target.closest('.god'); lpFired = false; clearTimeout(lp); if (!b) return; down = { x: e.clientX, y: e.clientY };
      lp = setTimeout(() => { lpFired = true; open(b.dataset.god); }, 480); });
    box.addEventListener('pointermove', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) clearTimeout(lp); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) box.addEventListener(ev, () => { clearTimeout(lp); down = null; });
    box.addEventListener('contextmenu', e => { if (e.target.closest('.god')) e.preventDefault(); });
    box.addEventListener('click', e => {
      const b = e.target.closest('.god'), lkB = e.target.closest('.glock');
      if (lkB) { e.stopPropagation(); e.preventDefault(); const s = split(), g = s.rest[s.n]; if (g) open(g); return; }
      if (!b) return;
      if (lpFired) { lpFired = false; e.stopPropagation(); e.preventDefault(); return; }
      const g = b.dataset.god, now = performance.now();
      if (lastTap.g === g && now - lastTap.at < 450) { lastTap = { g: null, at: 0 }; setTimeout(() => open(g), 0); } else lastTap = { g, at: now };
    }, true);
    try { new MutationObserver(paintHome).observe(box, { childList: true }); } catch (e) {}
  } }
G.on('title', () => { paintHome(); kick(); });
G.on('end', () => setTimeout(paintHome, 0));
G.on('start', () => { sh.classList.remove('on'); sparks.length = 0; });

/* ---------- the looks in a round: the human hero only ---------- */
const sparks = [];
G.on('step', dt => {
  const S = G.S; if (!S || !S.me) return; const me = S.me, L = level(me.god);
  for (let i = sparks.length - 1; i >= 0; i--) { const q = sparks[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94; if (q.life <= 0) sparks.splice(i, 1); }
  if (L < 5 || me.inv > S.t) return;
  const v = Math.hypot(me.vx || 0, me.vy || 0); if (v < 60) return;
  const r = G.radius(me), n = v > 400 ? 2 : 1;
  for (let i = 0; i < n && sparks.length < 70; i++) { const a = Math.atan2(-(me.vy || 0), -(me.vx || 0)) + (Math.random() - 0.5) * 1.2;
    sparks.push({ x: me.x + Math.cos(a) * r * 0.9, y: me.y + Math.sin(a) * r * 0.9, vx: Math.cos(a) * (40 + Math.random() * 60), vy: Math.sin(a) * (40 + Math.random() * 60), life: 0.45 + Math.random() * 0.3, max: 0.75 }); }
});
const drawn = { aura: false, sparks: 0, ring: false, crown: false, sx: 0, sy: 0, r: 0, lvl: 1, n: 0 };
G.on('draw', (ctx, k, ox, oy) => {
  const S = G.S; if (!S || !S.me || S.me.bot) return; const me = S.me, L = level(me.god), GD = GODS[me.god];
  const sx = me.x * k + ox, sy = me.y * k + oy, r = G.radius(me) * k, a = me.inv > S.t ? 0.35 : 1, t = S.t;
  drawn.aura = drawn.ring = drawn.crown = false; drawn.sparks = 0; drawn.sx = sx; drawn.sy = sy; drawn.r = r; drawn.lvl = L; drawn.n++;
  if (L < 3) return;
  ctx.save(); ctx.globalAlpha = a;
  { const gr = ctx.createRadialGradient(sx, sy, r + 2, sx, sy, r + (16 + 4 * Math.sin(t * 2.4)) * Math.max(0.7, k)); gr.addColorStop(0, rgba(GD.c, 0.6)); gr.addColorStop(1, rgba(GD.c, 0)); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sx, sy, r + 24 * Math.max(0.7, k), 0, TAU); ctx.arc(sx, sy, r + 1, 0, TAU, true); ctx.fill(); drawn.aura = true; }
  if (L >= 5) for (const q of sparks) { const u = q.life / q.max, x = q.x * k + ox, y = q.y * k + oy; ctx.globalAlpha = a * c01(u * 1.4); ctx.fillStyle = q.max > 0 && u > 0.5 ? '#fff2c0' : '#f5c451'; ctx.beginPath(); ctx.arc(x, y, Math.max(1, 2.6 * k * u + 0.6), 0, TAU); ctx.fill(); drawn.sparks++; }
  ctx.globalAlpha = a;
  if (L >= 7) { ctx.strokeStyle = goldGrad(ctx, sx - r, sy - r, sx + r, sy + r); ctx.lineWidth = Math.max(3, 4 * k); ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.stroke();
    for (let i = 0; i < 10; i++) { const an = i / 10 * TAU + t * 0.3; ctx.fillStyle = i % 2 ? GD.c : '#fff0b0'; ctx.beginPath(); ctx.arc(sx + Math.cos(an) * r, sy + Math.sin(an) * r, Math.max(1.4, 1.8 * k), 0, TAU); ctx.fill(); } drawn.ring = true; }
  if (L >= 10) { crown(ctx, sx, sy - r - 34, 24, GD.c); drawn.crown = true; }
  ctx.restore();
});

paintHome(); kick(); window.addEventListener('load', () => { paintHome(); kick(); });
G.heroes = {
  open, close, shift, list, locked, level, looks, COS, STORY, EPITHET, frames, drawn, medal,
  frameAt(t) { const n = performance.now(); t0 = n - t * 1000; video(n); },   // draws the video at second t of its loop (tests, stills)
  get god() { return cur; }, get on() { return isOn(sh); }, get playing() { return !!raf && sheetOn(); }, get sparks() { return sparks.length; },
};
