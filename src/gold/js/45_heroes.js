/* 45_heroes.js — the heroes page (the owner, 2026-12-03: "I don't like the heroes page; add videos of the spells; what is the point of
   levels? give the level system a meaning").
   - Ways in: the "Lv N ›" capsule under the home medallion (#hgStLv, a 44 px button; a gold dot when a gift waits), a tap on the medallion
     (#stCv) or the name (#stName), a long press or a double tap on a picker card (#gods .god), the lock tile (.glock).
   - The sheet #hgHero (.scr + .sheetH): the enamel medallion with the level looks, the land's flag(s), Lv + XP ("170 XP to Lv 6"), a gold
     "🎁 N gifts" pill when gifts wait (a tap scrolls to them), THE SKILL VIDEO (a looping canvas scene per hero, 2.8-4 s each, 60 fps,
     paused when the sheet closes, another screen covers it or the page hides; a ghost of the HUD's skill button fills its cooldown and is
     tapped at the cast moment), the skill word + one line + the cooldown chip, the level road (Lv 1..10: the gift each level gave as
     "Reach +5%", "Pick" when pending, the next level's two choices, the four looks drawn in their nodes; above it "170 XP → Lv 6 · Gold
     ring at Lv 7", under it the trained numbers "Reach 187 · Strike 27%"), the gifts to pick, a two-line story (muted; not on short
     screens), and one .pri "Play as <Hero>" ("Locked" when locked; a locked hero's road becomes "Play N more rounds" + a bar).
   - Levels show: Lv 3 an aura in the hero's colour, Lv 5 sparks behind the hero when he moves, Lv 7 a gold enamel ring around the disc,
     Lv 10 a crown on the disc (his labels lift above it through the core's 'lift' mod) and the epithet "the Golden". Drawn in a round for
     the human hero only (G.on('draw')), on the home medallion (an overlay canvas with a slow shine sweep on the gold ring) and in the sheet.
   - prefers-reduced-motion: the sweep, the sparks and the slide between heroes stop; the videos still play (they are the content).
   - Test hooks: G.heroes = { open(god), close(), shift(d), god, on, playing, frames, list(), locked(god), level(god), looks(god), COS, STORY,
     drawn, frameAt(t), scene(god) → {T, cast}, sparks, medal }. */
const G = window.G; if (!G || !G.on || !G.GODS) return;
const TAU = Math.PI * 2, GODS = G.GODS, GK = Object.keys(GODS), $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, c01 = u => clamp(u, 0, 1);
const lerp = (a, b, u) => a + (b - a) * c01(u), ease = u => { u = c01(u); return u * u * (3 - 2 * u); }, eOut = u => 1 - Math.pow(1 - c01(u), 3), eIn = u => Math.pow(c01(u), 2.2);
const FONT = '-apple-system, system-ui, sans-serif';
const hash = n => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const DPR = () => Math.min(3, window.devicePixelRatio || 1);
const RMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const still = () => !!RMQ.matches;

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
const lockNeed = g => { const s = split(), i = s.rest.indexOf(g); return i < 0 ? 0 : 3 * (i + 1); };
const isOwnLegend = g => !!GODS[g].legend && (GODS[g].land || []).includes(country());
const tget = g => { try { if (G.train && G.train.get) return G.train.get(g); } catch (e) {} return { lvl: 1, xp: 0, prev: 0, next: 60, perks: {}, pending: 0, offer: [] }; };
const level = g => tget(g).lvl || 1;
const looks = g => { const l = level(g); return COS.filter(c => l >= c.lv).map(c => c.id); };
const frac = s => s.next == null ? 1 : c01((s.xp - s.prev) / Math.max(1, s.next - s.prev));
const flag = cc => /^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65)) : '';
const esc = s => String(s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
const pct = st => { const v = Math.round(st * 100); return (v < 0 ? '−' + -v : '+' + v) + '%'; };
const oneLine = d => { const s = String(d || '').replace(/^[^:]{1,24}:\s*/, ''); return s.charAt(0).toUpperCase() + s.slice(1); };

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
/* the medallion's depth light, pre-rendered once per size (a frame only copies it): a soft key light on the upper left of the disc, a
   crescent of shade on the lower right, a thin bright rim at the top */
const GLOSS = {};
function gloss(R0) {
  const px = Math.max(16, Math.min(640, Math.round(R0 * 2 / 8) * 8)); if (GLOSS[px]) return GLOSS[px];
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const c = cv.getContext('2d'), r = px / 2;
  c.beginPath(); c.arc(r, r, r, 0, TAU); c.clip();
  let g = c.createRadialGradient(r * 0.62, r * 0.5, 0, r * 0.62, r * 0.5, r * 0.95); g.addColorStop(0, 'rgba(255,250,230,.30)'); g.addColorStop(.45, 'rgba(255,245,210,.10)'); g.addColorStop(1, 'rgba(255,245,210,0)');
  c.fillStyle = g; c.fillRect(0, 0, px, px);
  g = c.createRadialGradient(r * 0.8, r * 0.75, r * 0.9, r * 0.8, r * 0.75, r * 1.5); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.38)');
  c.fillStyle = g; c.fillRect(0, 0, px, px);
  c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,246,214,.35)'; c.lineWidth = Math.max(1, px * 0.012);
  c.beginPath(); c.arc(r, r, r - c.lineWidth, Math.PI * 1.08, Math.PI * 1.62); c.stroke();
  return (GLOSS[px] = cv);
}
/* the crown: three points, a band, jewels; (x, y) = the band's centre, w = width; it rises about 0.66 w above y */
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
/* the medallion's static body (disc, cells, field, sign, depth light, dim veil), pre-rendered once per hero / size / state:
   a frame draws one image instead of ~40 paths and gradients */
const BODY = {}; let bodyN = 0;
function medalBody(g, R0, dim, gl) {
  const k = g + '|' + Math.round(R0 * 2) + '|' + (dim ? 1 : 0) + (gl ? 1 : 0); if (BODY[k]) return BODY[k];
  if (++bodyN > 40) { for (const q in BODY) delete BODY[q]; bodyN = 1; }
  const GD = GODS[g], cv = document.createElement('canvas'); cv.width = cv.height = Math.ceil(R0 * 2 + 4); const c = cv.getContext('2d');
  c.translate(cv.width / 2, cv.height / 2); c.scale(cv.width / (R0 * 2 + 4), cv.width / (R0 * 2 + 4));
    c.fillStyle = goldGrad(c, -R0, -R0, R0, R0); c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.fill();
    const n = 12; for (let i = 0; i < n; i++) { const a0 = i / n * TAU, a1 = (i + 1) / n * TAU; c.fillStyle = i % 2 ? GD.c : '#0d1b4a'; c.globalAlpha = i % 2 ? .95 : 1; c.beginPath(); c.arc(0, 0, R0 * .9, a0, a1); c.arc(0, 0, R0 * .72, a1, a0, true); c.closePath(); c.fill(); } c.globalAlpha = 1;
    c.strokeStyle = goldGrad(c, -R0, -R0, R0, R0); c.lineWidth = Math.max(1.5, R0 * 0.027); for (let i = 0; i < n; i++) { const a = i / n * TAU; c.beginPath(); c.moveTo(Math.cos(a) * R0 * .72, Math.sin(a) * R0 * .72); c.lineTo(Math.cos(a) * R0 * .9, Math.sin(a) * R0 * .9); c.stroke(); }
    c.beginPath(); c.arc(0, 0, R0 * .9, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, R0 * .72, 0, TAU); c.stroke();
    const f = c.createRadialGradient(-R0 * .2, -R0 * .25, 2, 0, 0, R0 * .72); f.addColorStop(0, '#2a3f7a'); f.addColorStop(1, '#070b1c'); c.fillStyle = f; c.beginPath(); c.arc(0, 0, R0 * .72, 0, TAU); c.fill();
    c.fillStyle = GD.c; c.globalAlpha = .9; c.beginPath(); c.arc(0, 0, R0 * .5, 0, TAU); c.fill(); c.globalAlpha = 1; c.strokeStyle = goldGrad(c, -R0, -R0, R0, R0); c.lineWidth = Math.max(2, R0 * 0.04); c.stroke();
    const px = Math.max(16, Math.round(R0 * 0.62 * 2) & ~1); c.drawImage(goldSign(g, px), -R0 * 0.62, -R0 * 0.62, R0 * 1.24, R0 * 1.24);
    if (gl) c.drawImage(gloss(R0), -R0, -R0, R0 * 2, R0 * 2);   // depth: a key light from the top left, a shade at the bottom right
    if (dim) { c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(0, 0, R0 * 1.001, 0, TAU); c.fill(); }
  return (BODY[k] = cv);
}
/* the enamel medallion (the home stage's look): gold disc, 12 jewel cells in the hero's colour, a night-blue field, the sign in gold.
   The looks stay inside 1.12 R (the aura's glow fades out by 1.38 R) so the ‹ › arrows beside it stay clear. */
function medal(c, g, x, y, R0, o) {
  o = o || {}; const GD = GODS[g], t = o.t || 0, L = o.lvl || 1, dim = !!o.dim, mo = !still();
  c.save(); c.translate(x, y);
  if (L >= 3 && !dim) {   // Lv 3: the aura, breathing
    const a = 0.42 + (mo ? 0.12 * Math.sin(t * 1.6) : 0), gr = c.createRadialGradient(0, 0, R0 * 0.97, 0, 0, R0 * 1.38);
    gr.addColorStop(0, rgba(GD.c, a)); gr.addColorStop(0.45, rgba(GD.c, a * 0.35)); gr.addColorStop(1, rgba(GD.c, 0)); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R0 * 1.38, 0, TAU); c.arc(0, 0, R0 * 0.97, 0, TAU, true); c.fill();
  }
  if (o.body !== false) c.drawImage(medalBody(g, R0, dim, o.gloss !== false), -R0 - 2, -R0 - 2, R0 * 2 + 4, R0 * 2 + 4);   // the body is static: drawn once per size, a frame copies it
  if (o.shine !== false && !dim && mo) {   // a slow light sweep across the gold ring, every ~5 s
    const u = ((t % 5.2) / 1.6); if (u < 1) { c.save(); c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.arc(0, 0, R0 * .88, 0, TAU, true); c.clip();
      const sx = lerp(-R0 * 1.6, R0 * 1.6, ease(u)), sg = c.createLinearGradient(sx - R0 * .35, -R0, sx + R0 * .35, R0);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(.5, 'rgba(255,250,225,.85)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = sg; c.fillRect(-R0, -R0, R0 * 2, R0 * 2); c.restore(); }
  }
  if (L >= 5 && !dim) {   // Lv 5: sparks circling the rim
    const tt = mo ? t : 0;
    for (let i = 0; i < 14; i++) { const a = tt * (0.5 + hash(i) * 0.5) + i * TAU / 14, rr = R0 * (1.04 + 0.07 * hash(i + 40)), tw = 0.5 + 0.5 * Math.sin(tt * 5 + i * 2.1);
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
  /* the home stage: the arrows clear of the medallion's looks, 44 px targets, a bigger hit area on the name, the "Lv N ›" capsule button */
  '#stage{position:relative;column-gap:14px}#hgStFx{position:absolute;pointer-events:none;z-index:1}#stCv,#stName{cursor:pointer}',
  '#stage .arw,#hgHero .arw{width:44px;height:44px;flex:0 0 44px}',
  '#stName{position:relative}#stName::after{content:"";position:absolute;inset:-10px -18px -4px}',
  '#stage.hh-l5 #stName{margin-top:8px}#stage.hh-crowned{padding-top:12px}',
  '#hgStLv{grid-column:1/4;position:relative;z-index:2;display:flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;margin:-6px 0 -4px;padding:0 6px;border:0;background:transparent;color:var(--ink);cursor:pointer;font-family:var(--f)}',
  '#hgStLv .cap{display:inline-flex;align-items:center;gap:8px;height:30px;padding:0 10px 0 12px;border-radius:999px;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.12);transition:transform .15s,background .15s}',
  '#hgStLv:active .cap{transform:scale(.96);background:rgba(255,255,255,.14)}',
  '#hgStLv b{font:700 13px/1 var(--f);color:var(--gold);font-variant-numeric:tabular-nums;white-space:nowrap;letter-spacing:-.01em}#hgStLv .ep{font-weight:600;font-size:14px}',
  '#hgStLv .chev{font:600 17px/1 var(--f);color:var(--muted);margin-left:-2px}',
  '.hh-dot8{width:8px;height:8px;border-radius:50%;background:#f5c451;box-shadow:0 0 0 2px #000,0 0 8px rgba(245,196,81,.9);animation:hhPulse 1.6s ease-in-out infinite}',
  '@keyframes hhPulse{50%{transform:scale(1.35);box-shadow:0 0 0 2px #000,0 0 14px rgba(245,196,81,1)}}',
  '.hh-bar{display:block;width:48px;height:4px;border-radius:999px;background:var(--fill);overflow:hidden}.hh-bar>i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#e0a526,#ffe08a)}',
  '.hh-cap{display:inline-flex;align-items:center;height:24px;padding:0 9px;border-radius:999px;background:rgba(245,196,81,.16);color:var(--gold);font:700 12px/1 var(--f);font-variant-numeric:tabular-nums;white-space:nowrap}',
  '.hh-cap.max{background:linear-gradient(180deg,#ffd76a,#e0a526);color:#1a1100;letter-spacing:.06em}',
  /* the home screen on a tall phone: a bigger medallion, PLAY and "Map #N" down by the thumb */
  '@media (min-height:740px) and (max-aspect-ratio:1/1){#stCv{width:min(56vw,30vh,250px)!important;height:min(56vw,30vh,250px)!important}#title>#play{margin-top:auto}#title>#best{margin-bottom:0}}',
  /* the sheet */
  '#hgHero{z-index:12;justify-content:flex-start;gap:10px;overflow:hidden;background:radial-gradient(120% 60% at 50% 0%,rgba(245,196,81,.10),rgba(0,0,0,0) 60%),rgba(0,0,0,.94)}',
  '#hgHero>*{width:min(100%,560px);margin:0!important;flex:0 0 auto}',
  '#hgHero .sheetH h2{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.hh-body{flex:1 1 auto!important;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:12px;padding-bottom:4px;scrollbar-width:none;touch-action:pan-y;-webkit-overflow-scrolling:touch}',
  '.hh-body::-webkit-scrollbar{display:none}.hh-body>*,.hh-media>*,.hh-info>*{flex-shrink:0}.hh-media,.hh-info{display:contents}.hh-top{order:-1}',
  '.hh-top{display:grid;grid-template-columns:44px auto minmax(0,1fr) 44px;align-items:center;gap:10px}',
  '#hhMed{width:96px;height:96px}',
  '.hh-meta{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0}',
  '.hh-ep{font:600 15px/1.1 var(--f);color:var(--gold);letter-spacing:-.01em}.hh-ep:empty{display:none}',
  '#hgHero .sheetH{justify-content:flex-start;gap:10px}#hgHero .sheetH h2{min-width:0;flex:0 1 auto}#hgHero .sheetH .grow{flex:1 1 auto}',
  '.hh-flags{display:flex;align-items:center;gap:6px;flex:0 0 auto;font:400 22px/1 var(--f);white-space:nowrap}.hh-flags small{font:500 13px var(--f);color:var(--muted)}.hh-flags .own{font:600 13px var(--f);color:var(--gold)}',
  '.hh-lvrow{display:flex;align-items:center;gap:8px;max-width:100%}.hh-lvrow .hh-bar{width:64px;height:5px}',
  '.hh-xp{font:500 13px/1.2 var(--f);color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}',
  '.hh-lock{background:var(--fill)!important;color:var(--ink)!important;font-size:13px!important;min-height:30px;white-space:nowrap}',
  '.hh-pend{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:0 12px;border:0;border-radius:999px;background:linear-gradient(180deg,#ffd76a,#e0a526);color:#1a1100;font:700 13px var(--f);cursor:pointer;box-shadow:0 6px 18px rgba(245,180,58,.3);white-space:nowrap}',
  '.hh-pend[hidden]{display:none}.hh-pend:active{transform:scale(.96)}',
  /* the video card: the picture, then a caption (in landscape the caption lies on the picture) */
  '.hh-vid{position:relative;align-self:center;width:min(100%,52vh);border-radius:var(--r3);overflow:hidden;background:var(--card);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.12),var(--sh)}',
  '#hhVid{display:block;width:100%;aspect-ratio:5/3;height:auto;background:#0c1118}',
  '.hh-sk{display:flex;align-items:center;gap:8px;min-width:0;padding:10px 14px 0}.hh-sk b{font:700 17px/1.2 var(--f);letter-spacing:.02em;color:var(--ink)}.hh-sk .chip{min-height:26px;font-size:13px;padding:0 10px;background:var(--fill)}',
  '.hh-sk .grow{flex:1 1 auto}.hh-line{font:400 15px/1.3 var(--f);color:var(--muted);padding:3px 14px 12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.hh-h{font:600 13px/1 var(--f);color:var(--muted);letter-spacing:.02em;margin:0 0 -4px 16px;text-transform:uppercase}',
  /* the level road */
  '.hh-roadbox{display:flex;flex-direction:column;gap:6px;padding:12px 0 10px;border-radius:var(--r2);background:var(--card);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.06)}',
  '.hh-next{padding:0 16px;font:500 13px/1.3 var(--f);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hh-next b{color:var(--ink);font-weight:700}.hh-next em{font-style:normal;color:var(--gold);font-weight:600}',
  '.hh-stats{padding:2px 16px 0;font:600 12px/1.3 var(--f);color:var(--gold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}.hh-stats:empty{display:none}',
  '.hh-road{position:relative;display:flex;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;padding:6px 12px 2px;touch-action:pan-x;scroll-snap-type:x proximity;-webkit-mask-image:linear-gradient(90deg,transparent,#000 22px,#000 calc(100% - 22px),transparent);mask-image:linear-gradient(90deg,transparent,#000 22px,#000 calc(100% - 22px),transparent)}',
  '.hh-road::-webkit-scrollbar{display:none}',
  '.hh-track{position:absolute;left:38px;top:26px;height:4px;border-radius:999px;background:var(--fill)}.hh-track>i{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:linear-gradient(90deg,#e0a526,#ffe08a);box-shadow:0 0 10px rgba(245,196,81,.55)}',
  '.hh-node{position:relative;flex:0 0 72px;display:flex;flex-direction:column;align-items:center;gap:6px;padding:0 3px 4px;scroll-snap-align:center;color:var(--ink);font-family:var(--f)}',
  '.hh-dw{height:44px;display:grid;place-items:center}',
  '.hh-dot{position:relative;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font:800 14px var(--f);background:#2c2c2e;color:var(--dim);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.1)}',
  '.hh-node.done .hh-dot{background:radial-gradient(circle at 35% 30%,#ffe9a6,#f5c451 55%,#c98a1c);color:#2a1a00}',
  '.hh-node.cur .hh-dot,.hh-node.cur .hh-ms{box-shadow:0 0 0 3px var(--card),0 0 0 5px var(--gold),0 0 18px rgba(245,196,81,.6)}',
  '.hh-ms{position:relative;width:44px;height:44px;border-radius:50%;background:radial-gradient(circle,#101318 70%,rgba(16,19,24,0) 71%);box-shadow:inset 0 0 0 1px rgba(245,196,81,.55)}.hh-ms canvas{width:44px;height:44px;display:block;border-radius:50%}',
  '.hh-ms i{position:absolute;right:-4px;bottom:-3px;min-width:18px;height:18px;padding:0 4px;border-radius:999px;display:grid;place-items:center;font:800 11px/1 var(--f);font-style:normal;background:var(--gold);color:#2a1a00;box-shadow:0 0 0 2px var(--card)}',
  '.hh-node.lock .hh-ms{box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}.hh-node.lock .hh-ms canvas{filter:grayscale(1);opacity:.35}.hh-node.lock .hh-ms i{background:#3a3a3c;color:var(--muted)}',
  '.hh-gift{font:600 12px/1.2 var(--f);text-align:center;color:var(--muted);min-height:29px;max-width:66px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
  '.hh-node.done .hh-gift{color:var(--ink)}.hh-node.lock .hh-gift{color:var(--dim)}.hh-node.nx .hh-gift{color:var(--gold);opacity:.75}',
  '.hh-node .pk{display:inline-block;padding:3px 9px;border-radius:999px;background:var(--gold);color:#1a1100;font:700 12px/1.1 var(--f)}',
  '.hh-lockbox{display:flex;flex-direction:column;gap:10px;padding:14px 16px;border-radius:var(--r2);background:var(--card)}.hh-lockbox b{font:600 15px/1.25 var(--f)}.hh-lockbox .hh-bar{width:100%;height:6px}',
  '.hh-offer{display:flex;flex-direction:column;gap:8px}.hh-offer:empty{display:none}.hh-offer .row{display:flex;gap:8px}',
  '.hh-offer .row button{flex:1 1 0;min-width:0;min-height:56px;border:0;border-radius:var(--r2);background:var(--card);box-shadow:inset 0 0 0 1px rgba(245,196,81,.45);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:6px 8px;cursor:pointer;transition:transform .15s}',
  '.hh-offer .row button:active{transform:scale(.97)}.hh-offer b{font:600 15px/1.2 var(--f);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}.hh-offer small{font:600 12px/1.2 var(--f);color:var(--gold)}',
  '.hh-story{padding:0 16px;font:400 13px/1.45 var(--f);color:var(--muted)}.hh-story p{margin:0}',
  '#hhPlay:disabled{background:var(--fill);color:var(--muted);box-shadow:none}',
  '@media (max-height:720px) and (max-aspect-ratio:1/1){#hgHero{gap:8px}.hh-body{gap:10px}#hhMed{width:72px;height:72px}.hh-vid{width:min(100%,47vh)}.hh-line{padding-bottom:10px}.hh-story{display:none}#stage{row-gap:2px}}',
  '@media (max-height:600px) and (max-aspect-ratio:1/1){#hhMed{width:64px;height:64px}.hh-body{gap:8px}.hh-vid{width:min(100%,46vh)}.hh-line{display:none}.hh-sk{padding:8px 12px}#hgHero .sheetH h2{font-size:24px}.hh-next{display:none}.hh-roadbox{padding-top:6px}}',
  /* a short landscape window: the video on the left (its caption on the picture), the rest on the right */
  '@media (max-height:430px) and (min-aspect-ratio:4/3){#hgHero{gap:6px}#hgHero>*{width:min(100%,900px)}#hgHero .sheetH{min-height:44px}#hgHero .sheetH h2{font-size:20px}',
  '.hh-body{flex-direction:row;gap:14px;overflow:hidden;align-items:stretch}.hh-flags{font-size:18px}',
  '.hh-media{display:flex;flex-direction:column;gap:6px;flex:1.05 1 0;min-width:0;position:relative;justify-content:flex-start}',
  '.hh-vid{width:100%;flex:0 0 auto}',
  '.hh-sk{position:absolute;left:0;right:0;bottom:0;z-index:2;pointer-events:none;padding:26px 12px 9px;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.72))}.hh-sk .grow{display:none}.hh-sk b{font-size:14px;text-shadow:0 1px 4px rgba(0,0,0,.8)}.hh-line{display:none}',
  '.hh-info{display:flex;flex-direction:column;gap:8px;flex:1 1 0;min-width:0;overflow-y:auto;scrollbar-width:none}.hh-info::-webkit-scrollbar{display:none}',
  '#hhMed{width:64px;height:64px}.hh-top{gap:6px}.hh-story{display:none}.hh-roadbox{padding:8px 0 6px;gap:4px}.hh-stats{display:none}',
  '#hhPlay{min-height:46px}}',
  /* the slide between heroes */
  '.hh-in-l{animation:hhInL .22s cubic-bezier(.2,.8,.2,1)}.hh-in-r{animation:hhInR .22s cubic-bezier(.2,.8,.2,1)}',
  '@keyframes hhInL{from{transform:translateX(24px);opacity:0}}@keyframes hhInR{from{transform:translateX(-24px);opacity:0}}',
  '@media (prefers-reduced-motion:reduce){.hh-in-l,.hh-in-r,.hh-dot8{animation:none}}',
  /* light and motion (the owner, 2026-12-03: "polish every detail"): transform / opacity only, decor on pseudo-elements, nothing over text.
     The sheet: the video rises in, the top row and the road fade up (≤ 300 ms); the medallion stands in a soft pool of its own light;
     the level road lights up node by node up to the current level (18 ms apart, ≤ 350 ms in all), the gold track grows to it, the
     current node breathes a gold ring; a picked gift bursts in light and its node flashes; PLAY carries a slow light sweep (::after).
     Home: the "Lv N ›" capsule glints when a gift waits. */
  '#hgHero.hh-enter .hh-vid:not(.hh-in-l):not(.hh-in-r){animation:hhRise .28s cubic-bezier(.2,.8,.2,1) backwards}',
  '#hgHero.hh-enter .hh-top{animation:hhFade .26s ease-out .04s backwards}#hgHero.hh-enter #hhRoadBox:not(.hh-in-l):not(.hh-in-r){animation:hhRise .28s cubic-bezier(.2,.8,.2,1) .06s backwards}',
  '@keyframes hhRise{from{opacity:.25;transform:translateY(14px)}}@keyframes hhFade{from{opacity:.3}}',
  '#hhMed{border-radius:50%;background:radial-gradient(circle at 50% 46%,rgba(245,196,81,.30),rgba(245,196,81,.08) 46%,rgba(245,196,81,0) 70%)}',
  '.hh-vid::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}',
  '.hh-roadbox{position:relative;background:radial-gradient(90% 120% at 50% 0%,rgba(245,196,81,.07),rgba(245,196,81,0) 60%),var(--card)}',
  '.hh-seq .hh-node.done .hh-dot,.hh-seq .hh-node.done .hh-ms{animation:hhLit .2s cubic-bezier(.2,1.3,.4,1) backwards;animation-delay:calc(var(--i,0) * 18ms)}',
  '@keyframes hhLit{from{opacity:.25;transform:scale(.6)}}',
  '.hh-seq .hh-track>i{transform-origin:0 50%;animation:hhGrow .34s cubic-bezier(.3,.7,.2,1) backwards}@keyframes hhGrow{from{transform:scaleX(0)}}',
  /* the current node breathes: a ring sized from the node itself (dot or milestone), just outside its gold rim; the road gets 4 px more
     head room (taken from the gap above it, so no box grows) and the ring stays inside it at its largest */
  '.hh-road{padding-top:10px;margin-top:-4px}',
  '.hh-node.cur .hh-dot::after,.hh-node.cur .hh-ms::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:2px solid rgba(245,196,81,.8);pointer-events:none;opacity:0;animation:hhCur 2.2s ease-out .4s infinite}',
  '@keyframes hhCur{0%{opacity:.8;transform:scale(1)}70%,100%{opacity:0;transform:scale(1.14)}}',
  '.hh-node.done .hh-dot{box-shadow:inset 0 1px 0 rgba(255,255,255,.6),0 0 10px rgba(245,196,81,.35)}',
  '.hh-node.cur .hh-dot{box-shadow:0 0 0 3px var(--card),0 0 0 5px var(--gold),0 0 18px rgba(245,196,81,.6)}',
  '.hh-node.hh-got .hh-dot,.hh-node.hh-got .hh-ms{animation:hhGot .5s cubic-bezier(.2,1.4,.4,1) both}@keyframes hhGot{0%{transform:scale(1.5);filter:brightness(1.8)}100%{transform:scale(1);filter:none}}',
  '.hh-offer .row button{position:relative;overflow:hidden}.hh-offer .row button::before{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(90% 80% at 50% 0%,rgba(245,196,81,.16),rgba(245,196,81,0) 70%)}',
  '#hgHero.hh-enter .hh-offer .row button{animation:hhFade .24s ease-out .08s backwards}',
  '.hh-burst{position:fixed;z-index:30;width:180px;height:180px;margin:-90px 0 0 -90px;pointer-events:none;border-radius:50%;background:radial-gradient(circle,rgba(255,244,200,.9),rgba(245,196,81,.45) 22%,rgba(245,196,81,0) 62%);animation:hhBurst .55s ease-out both}',
  '.hh-burst i{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:50%;background:#fff0b0;box-shadow:0 0 6px rgba(245,196,81,.9);animation:hhRay .55s cubic-bezier(.1,.7,.3,1) both}',
  '@keyframes hhBurst{0%{opacity:0;transform:scale(.3)}25%{opacity:1}100%{opacity:0;transform:scale(1.15)}}@keyframes hhRay{from{transform:rotate(var(--a)) translateX(8px)}to{transform:rotate(var(--a)) translateX(78px) scale(.3);opacity:0}}',
  '#hhPlay:not(:disabled){position:relative;overflow:hidden}#hhPlay:not(:disabled)::after{content:"";position:absolute;top:0;bottom:0;left:0;width:36%;pointer-events:none;transform:translateX(-140%) skewX(-20deg);background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.42),rgba(255,255,255,0));animation:hhSweep 4.2s ease-in-out 1s infinite}',
  '@keyframes hhSweep{0%{transform:translateX(-140%) skewX(-20deg)}32%,100%{transform:translateX(360%) skewX(-20deg)}}',
  '#hgStLv .cap{position:relative;overflow:hidden}#hgStLv[data-pend]:not([data-pend="0"]) .cap{box-shadow:inset 0 0 0 .5px rgba(245,196,81,.5),0 0 14px rgba(245,196,81,.22)}',
  '#hgStLv[data-pend]:not([data-pend="0"]) .cap::after{content:"";position:absolute;top:0;bottom:0;left:0;width:40%;pointer-events:none;transform:translateX(-140%) skewX(-20deg);background:linear-gradient(90deg,rgba(255,240,190,0),rgba(255,240,190,.32),rgba(255,240,190,0));animation:hhSweep 3.6s ease-in-out .6s infinite}',
  /* the sheet's own "Play as …" is its one primary: while it is open the tab bar's PLAY disc settles small into the bar (no overlap, no pulse) */
  '#titleLinks #tabPlay{transition:transform .2s cubic-bezier(.2,.8,.2,1)}body:has(#hgHero.on) #titleLinks #tabPlay{transform:translateY(18px) scale(.62);animation:none}',   /* transform only: the bar's boxes never move */
  '@media (max-height:430px) and (min-aspect-ratio:4/3){body:has(#hgHero.on) #titleLinks #tabPlay{transform:translateY(12px) scale(.62)}}',
  '@media (prefers-reduced-motion:reduce){#hgHero.hh-enter .hh-vid,#hgHero.hh-enter .hh-top,#hgHero.hh-enter #hhRoadBox,.hh-seq .hh-node.done .hh-dot,.hh-seq .hh-node.done .hh-ms,.hh-seq .hh-track>i,.hh-node.cur .hh-dot::after,.hh-node.cur .hh-ms::after,.hh-node.hh-got .hh-dot,.hh-node.hh-got .hh-ms,#hgHero.hh-enter .hh-offer .row button,#hhPlay::after,#hgStLv .cap::after,.hh-burst i{animation:none!important}#titleLinks #tabPlay{transition:none}#hhPlay::after,#hgStLv .cap::after,.hh-burst i{display:none}.hh-burst{animation:hhFadeOut .5s ease-out both}@keyframes hhFadeOut{from{opacity:1}to{opacity:0}}}',
].join('\n');
document.head.appendChild(st);

/* ---------- the sheet ---------- */
const sh = document.createElement('div'); sh.className = 'scr'; sh.id = 'hgHero'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-label', 'Hero');
sh.innerHTML = '<div class="sheetH"><h2 id="hhName"></h2><span class="hh-flags" id="hhFlags"></span><span class="grow"></span><button class="xbtn" id="hhX" aria-label="Close"></button></div>' +
  '<div class="hh-body" id="hhBody"><div class="hh-media">' +
    '<div class="hh-vid"><canvas id="hhVid" width="600" height="360" aria-label="Skill video"></canvas>' +
      '<div class="hh-sk"><b id="hhSk"></b><span class="grow"></span><span class="chip" id="hhCd"></span></div>' +
      '<div class="hh-line" id="hhLine"></div></div>' +
  '</div><div class="hh-info">' +
    '<div class="hh-top"><button class="arw" id="hhPrev" aria-label="Previous hero">‹</button><canvas id="hhMed" width="288" height="288"></canvas>' +
      '<div class="hh-meta"><div class="hh-ep" id="hhEp"></div><div id="hhLv"></div><button class="hh-pend" id="hhPend" hidden></button></div>' +
      '<button class="arw" id="hhNext" aria-label="Next hero">›</button></div>' +
    '<div id="hhRoadBox"></div>' +
    '<div class="hh-offer" id="hhOffer"></div>' +
    '<div class="hh-story" id="hhStory"></div>' +
  '</div></div>' +
  '<button class="pri" id="hhPlay">Play</button>';
document.body.appendChild(sh);
const vcv = $('hhVid'), vc = vcv.getContext('2d'), mcv = $('hhMed'), mc = mcv.getContext('2d');
let cur = G.god || 'hermes', t0 = performance.now(), raf = 0;
const frames = { vid: 0, home: 0 };

/* the numbers the gifts moved: "Reach 187 · Strike 27%" */
function statLine(g) {
  const T = G.train; if (!T || !T.PERKS || !T.factor) return ''; const P = T.PERKS, s = tget(g), seen = {}, out = [];
  for (const id of (T.order ? T.order(g) : Object.keys(s.perks))) { const Q = P[id]; if (!Q || !s.perks[id] || seen[Q.mod]) continue; seen[Q.mod] = 1;
    try { out.push(Q.what + ' ' + Q.f(Q.base() * T.factor(g, Q.mod))); } catch (e) {} }
  return out.join(' · ');
}
function flagsHtml(g) {
  const land = GODS[g].land || [], cc = country();
  if (cc && land.includes(cc)) return flag(cc) + (GODS[g].legend ? '<span class="own">Your legend</span>' : '');
  return land.slice(0, 2).map(flag).join(' ') + (land.length > 2 ? '<small>+' + (land.length - 2) + '</small>' : '');
}
function renderSheet() {
  const g = cur, GD = GODS[g], s = tget(g), lk = locked(g), L = s.lvl, P = (G.train && G.train.PERKS) || {};
  $('hhName').textContent = GD.n;
  $('hhEp').textContent = L >= 10 && lk == null ? EPITHET : '';
  $('hhFlags').innerHTML = flagsHtml(g);
  $('hhLv').innerHTML = lk != null
    ? '<span class="chip hh-lock" id="hhLock">🔒 ' + lk + ' round' + (lk === 1 ? '' : 's') + '</span>'
    : '<div class="hh-lvrow"><span class="hh-cap">Lv ' + L + '</span>' + (s.next == null ? '<span class="hh-cap max">MAX</span>' : '<span class="hh-bar"><i style="width:' + Math.round(frac(s) * 100) + '%"></i></span>') + '</div>';
  const pend = $('hhPend'); pend.hidden = !(lk == null && s.pending > 0 && s.offer.length); pend.textContent = '🎁 ' + s.pending + ' gift' + (s.pending === 1 ? '' : 's');
  $('hhSk').textContent = GD.sk; $('hhCd').textContent = '⏱ ' + GD.cd + ' s';
  $('hhLine').textContent = oneLine(GD.d);
  $('hhStory').innerHTML = (STORY[g] || []).map(l => '<p>' + esc(l) + '</p>').join('');
  const box = $('hhRoadBox');
  if (lk != null) {   // a locked hero: no road, the rounds still to play
    const need = lockNeed(g) || lk, done = Math.max(0, need - lk);
    box.className = 'hh-lockbox'; box.innerHTML = '<b>Play ' + lk + ' more round' + (lk === 1 ? '' : 's') + ' to unlock</b><span class="hh-bar"><i style="width:' + Math.round(done / need * 100) + '%"></i></span>';
  } else {
    box.className = 'hh-roadbox';
    const nm = COS.find(c => c.lv > L);
    const nextL = L >= 10 ? '<em>Max level</em> · ' + EPITHET : '<b>' + Math.max(0, s.next - s.xp) + ' XP</b> → Lv ' + (L + 1) + (nm ? ' · <em>' + nm.n + '</em> at Lv ' + nm.lv : '');
    const hist = G.train && G.train.history ? G.train.history(g) : [], up = s.pending ? [] : (G.train && G.train.upcoming ? G.train.upcoming(g) : []);
    let h = '<div class="hh-track" id="hhTrack"><i></i></div>';
    for (let l = 1; l <= 10; l++) {
      const cs = COS.find(c => c.lv === l), done = l <= L, gid = l >= 2 ? hist[l - 2] : null, nx = !done && l === L + 1 && up.length;
      const gift = l === 1 ? 'Start' : gid && P[gid] ? esc(P[gid].what + ' ' + pct(P[gid].step)) : done ? '<span class="pk">Pick</span>' : nx ? up.map(id => esc((P[id] || { what: id }).what)).join(' / ') : 'Gift';
      const dot = cs ? '<div class="hh-ms" title="' + cs.n + '"><canvas data-look="' + cs.id + '"></canvas><i>' + l + '</i></div>' : '<div class="hh-dot">' + l + '</div>';
      h += '<div class="hh-node ' + (done ? 'done' : 'lock') + (l === L ? ' cur' : '') + (nx ? ' nx' : '') + '" data-lv="' + l + '" style="--i:' + (l - 1) + '"' + (gid && P[gid] ? ' title="' + esc(P[gid].n) + '"' : '') + '><div class="hh-dw">' + dot + '</div><div class="hh-gift">' + gift + '</div></div>';
    }
    box.innerHTML = '<div class="hh-next" id="hhNextR">' + nextL + '</div><div class="hh-road" id="hhRoad">' + h + '</div><div class="hh-stats" id="hhStats">' + esc(statLine(g)) + '</div>';
    const road = $('hhRoad');
    for (const cv of road.querySelectorAll('canvas[data-look]')) lookIcon(cv, g, cv.dataset.look);
    const place = () => { const ns = road.querySelectorAll('.hh-node'); if (ns.length < 10 || !ns[0].offsetWidth) return;
      const d0 = ns[0].querySelector('.hh-dw'), a = ns[0].offsetLeft + ns[0].offsetWidth / 2, b = ns[9].offsetLeft + ns[9].offsetWidth / 2, tr = $('hhTrack');
      tr.style.top = Math.round(ns[0].offsetTop + d0.offsetTop + d0.offsetHeight / 2 - 2) + 'px';
      tr.style.left = a + 'px'; tr.style.width = (b - a) + 'px'; tr.firstChild.style.width = Math.round(((L - 1 + (L < 10 ? frac(s) : 0)) / 9) * (b - a)) + 'px';
      const cn = ns[L - 1]; road.scrollLeft = Math.max(0, cn.offsetLeft + cn.offsetWidth / 2 - road.clientWidth / 2); };
    place(); requestAnimationFrame(place);
  }
  /* a pending gift: pick it here */
  const off = lk == null && s.pending > 0 ? s.offer : [];
  $('hhOffer').innerHTML = off.length ? '<div class="hh-h">Pick a gift</div><div class="row">' + off.map(id => { const Q = P[id] || { n: id, step: 0, what: '' };
    return '<button data-perk="' + id + '"><b>' + esc(Q.n) + '</b><small>' + esc(Q.what) + ' ' + pct(Q.step) + '</small></button>'; }).join('') + '</div>' : '';
  for (const b of $('hhOffer').querySelectorAll('button[data-perk]')) b.addEventListener('click', () => {
    const r = b.getBoundingClientRect(), n0 = G.train && G.train.history ? G.train.history(g).length : 0;
    if (G.train && G.train.pick && G.train.pick(g, b.dataset.perk)) { G.haptic('light'); burstAt(r.left + r.width / 2, r.top + r.height / 2); renderSheet(); paintHome(); flashNode(n0 + 2); } });
  const pb = $('hhPlay'); pb.disabled = lk != null; pb.textContent = lk != null ? 'Locked' : 'Play as ' + GD.n;
}
/* a gift picked: a burst of light at the card (a fixed decor layer, removed when it ends; 10 rays) and its level's node flashes */
function burstAt(x, y) {
  const d = document.createElement('div'); d.className = 'hh-burst'; d.setAttribute('aria-hidden', 'true'); d.style.left = Math.round(x) + 'px'; d.style.top = Math.round(y) + 'px';
  if (!still()) for (let i = 0; i < 10; i++) { const r = document.createElement('i'); r.style.setProperty('--a', Math.round(i * 36 + hash(i + 7) * 20) + 'deg'); d.appendChild(r); }
  document.body.appendChild(d); setTimeout(() => d.remove(), 650);
}
function flashNode(lv) { const n = document.querySelector('#hhRoad .hh-node[data-lv="' + lv + '"]'); if (n) n.classList.add('hh-got'); }
/* a small picture of one look: the hero's disc with the look on it (drawn in a 104-unit box, sized to the canvas's CSS box × DPR) */
function lookIcon(cv, g, id) {
  const css = cv.clientWidth || 44, px = Math.round(css * DPR()); if (cv.width !== px) { cv.width = cv.height = px; }
  const c = cv.getContext('2d'), GD = GODS[g], k = px / 104; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, px, px); c.setTransform(k, 0, 0, k, 0, 0);
  const x = id === 'sparks' ? 58 : 52, y = id === 'crown' ? 64 : 52, r = id === 'aura' ? 22 : id === 'crown' ? 24 : id === 'ring' ? 27 : 24;
  if (id === 'aura') { const gr = c.createRadialGradient(x, y, r * 0.9, x, y, 52); gr.addColorStop(0, rgba(GD.c, .95)); gr.addColorStop(.5, rgba(GD.c, .35)); gr.addColorStop(1, rgba(GD.c, 0)); c.fillStyle = gr; c.beginPath(); c.arc(x, y, 52, 0, TAU); c.fill(); }
  if (id === 'sparks') for (let i = 0; i < 10; i++) { const d = 2 + i * 3.2, a = Math.PI * 0.86 + (hash(i) - 0.5) * 0.9; c.fillStyle = i % 3 ? 'rgba(255,226,140,' + (1 - i / 11) + ')' : 'rgba(255,248,220,' + (1 - i / 11) + ')'; c.beginPath(); c.arc(x + Math.cos(a) * (r + d), y + Math.sin(a) * (r + d) * 0.55 + 4, 5 - i * 0.35, 0, TAU); c.fill(); }
  c.fillStyle = GD.c; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); G.sym(c, g, x, y, r * 0.78);
  if (id === 'ring') { c.strokeStyle = goldGrad(c, x - r, y - r, x + r, y + r); c.lineWidth = 6; c.beginPath(); c.arc(x, y, r + 1, 0, TAU); c.stroke(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; c.fillStyle = i % 2 ? '#fff0b0' : GD.c; c.beginPath(); c.arc(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1), 2.6, 0, TAU); c.fill(); } }
  else { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  if (id === 'crown') crown(c, x, y - r + 3, 40, GD.c);
}

/* ---------- the skill videos: one looping scene per hero, in the game's own picture language ---------- */
const W = 300, H = 180; let K = 2;
let bg = null, bgK = 0;
function arena() {
  if (bg && bgK === K) return bg; bg = document.createElement('canvas'); bgK = K; bg.width = Math.round(W * K); bg.height = Math.round(H * K); const c = bg.getContext('2d'); c.scale(K, K);
  const g = c.createRadialGradient(W / 2, H * 0.45, 20, W / 2, H / 2, W * 0.75); g.addColorStop(0, '#1b2330'); g.addColorStop(1, '#0a0e14'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) { const x = hash(i * 3) * W, y = hash(i * 3 + 1) * H, r = 1.5 + hash(i * 3 + 2) * 5; c.fillStyle = hash(i + 99) < 0.5 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, y, r * 1.4, r, hash(i + 7) * 3, 0, TAU); c.fill(); }
  c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; for (let i = 0; i < 6; i++) { let x = hash(i + 300) * W, y = hash(i + 400) * H; c.beginPath(); c.moveTo(x, y); for (let m = 0; m < 4; m++) { x += (hash(i * 9 + m) - 0.5) * 40; y += (hash(i * 9 + m + 50) - 0.5) * 40; c.lineTo(x, y); } c.stroke(); }
  return bg;
}
const path = (pts, t, fe) => { fe = fe || ease; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; if (t <= b[2]) { const u = fe((t - a[2]) / Math.max(1e-6, b[2] - a[2])); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]; } } const e = pts[pts.length - 1]; return [e[0], e[1]]; };
/* a hero disc as in a round: a soft shadow, a glow, a lit body, the sign, the rob ring (green: you can rob him, red: he can rob you),
   his gold above him and, for the hero being shown, the round's own "You" label */
function disc(c, g, x, y, r, o) {
  o = o || {}; const GD = GODS[g], a = o.a == null ? 1 : o.a; if (a <= 0.01) return;
  c.save(); c.globalAlpha = a;
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, y + r * 0.95, r * 0.9, r * 0.28, 0, 0, TAU); c.fill();
  if (o.glow) { const gr = c.createRadialGradient(x, y, r * 0.8, x, y, r * 2.2); gr.addColorStop(0, rgba(o.glowC || GD.c, o.glow)); gr.addColorStop(1, rgba(o.glowC || GD.c, 0)); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r * 2.2, 0, TAU); c.fill(); }
  if (o.carry > 0) { const gr = c.createRadialGradient(x, y, r * 0.6, x, y, r + 6 + Math.sqrt(o.carry) * 1.2); gr.addColorStop(0, 'rgba(255,205,90,.45)'); gr.addColorStop(1, 'rgba(255,205,90,0)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r + 6 + Math.sqrt(o.carry) * 1.2, 0, TAU); c.fill(); }
  const b = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); b.addColorStop(0, '#ffffff'); b.addColorStop(0.18, GD.c); b.addColorStop(1, GD.c);
  c.fillStyle = b; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.arc(x, y, r, 0.2, Math.PI - 0.2); c.fill();
  c.lineWidth = o.me ? 2.5 : 2; c.strokeStyle = o.me ? '#fff' : 'rgba(0,0,0,.45)'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  if (o.ring) { c.shadowColor = o.ring; c.shadowBlur = 8; c.strokeStyle = o.ring; c.lineWidth = 2.6; c.beginPath(); c.arc(x, y, r + 4, 0, TAU); c.stroke(); c.shadowBlur = 0; }
  G.sym(c, g, x, y, r * 0.78);
  c.font = '700 12px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.8)';
  if (o.me && o.label !== false) { c.strokeText('You', x, y - r - 18); c.fillStyle = '#e9eef5'; c.fillText('You', x, y - r - 18); }
  if (o.carry != null && o.carry !== '' && o.num !== false) { c.strokeText(o.carry, x, y - r - 5); c.fillStyle = '#ffd36a'; c.fillText(o.carry, x, y - r - 5); }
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
  c.fillStyle = 'rgba(243,231,196,.85)'; c.font = '800 11px ' + FONT; c.textAlign = 'center'; c.fillText('VAULT', x, y + r - 8);
  if (fill > 0) { c.strokeStyle = '#ffd36a'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, 25, -Math.PI / 2, -Math.PI / 2 + TAU * c01(fill)); c.stroke(); c.lineCap = 'butt'; }
}
/* a number that pops up and floats (up by default); it never leaves the picture's top edge */
function pop(c, txt, x, y, col, age, size, dy) {
  if (age < 0 || age > 1) return; const s = (size || 17) * (0.7 + 0.3 * eOut(age * 4)), d = dy == null ? 20 : dy;
  c.save(); c.globalAlpha = 1 - eIn(age); c.font = '800 ' + Math.round(s) + 'px ' + FONT; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineJoin = 'round';
  const yy = Math.max(s + 4, y - eOut(age) * d), xx = clamp(x, 26, W - 26); c.strokeText(txt, xx, yy); c.fillStyle = col; c.fillText(txt, xx, yy); c.restore();
}
const popping = (t, t0, len) => t >= t0 && t <= t0 + (len || 1.2);
/* a burst of sparks, worked out from the time alone (the loop has no state) */
function burst(c, x, y, t, t0, n, col, spd, life, seed) {
  const u = (t - t0) / (life || 0.7); if (u < 0 || u > 1) return; c.save();
  for (let i = 0; i < n; i++) { const a = hash(i + (seed || 0)) * TAU, v = (spd || 40) * (0.5 + hash(i + 77 + (seed || 0))), d = v * eOut(u);
    c.globalAlpha = (1 - u) * 0.95; c.fillStyle = col; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d + u * u * 8, 1.2 + 1.6 * (1 - u), 0, TAU); c.fill(); }
  c.restore();
}
function ringFx(c, x, y, r, col, u, w) { if (u < 0 || u > 1) return; c.save(); c.globalAlpha = 1 - u; c.shadowColor = col; c.shadowBlur = 12; c.strokeStyle = col; c.lineWidth = (w || 3) * (1 - u * 0.5); c.beginPath(); c.arc(x, y, r * (0.25 + 0.75 * eOut(u)), 0, TAU); c.stroke(); c.restore(); }
/* where n spilled coins land around (x, y) */
const spillPts = (x, y, n, seed, rr) => { const o = []; for (let i = 0; i < n; i++) { const a = hash(i + seed) * TAU, d = (rr || 30) * (0.6 + 0.7 * hash(i + seed + 33)); o.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7]); } return o; };
/* coins flying out of a hero (a robbery or a strike): n coins in arcs to their spots; skip(x, y) hides the ones already picked up */
function spill(c, x, y, t, t0, n, v, seed, rr, skip) {
  const u = (t - t0) / 0.6; if (u < 0) return []; const k = eOut(u), out = spillPts(x, y, n, seed, rr);
  for (const [tx, ty] of out) if (!skip || !skip(tx, ty)) coin(c, lerp(x, tx, k), lerp(y, ty, k) - Math.sin(Math.min(1, u) * Math.PI) * 16, v, 1, 0.85);
  return out;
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
function streaks(c, x, y, dx, dy, col, a, off) { off = off || 18; c.save(); c.globalAlpha = a; c.strokeStyle = col; c.lineCap = 'round'; for (let i = 0; i < 5; i++) { const o = (i - 2) * 6, l = 16 + hash(i) * 22; c.lineWidth = 2 - Math.abs(i - 2) * 0.4; c.beginPath(); c.moveTo(x - dx * off - dy * o, y - dy * off + dx * o); c.lineTo(x - dx * (off + l) - dy * o, y - dy * (off + l) + dx * o); c.stroke(); } c.restore(); }
function puff(c, x, y, t, t0, col, n, size) { const u = (t - t0) / 0.8; if (u < 0 || u > 1) return; c.save();
  for (let i = 0; i < (n || 6); i++) { const a = i / (n || 6) * TAU + hash(i) * 0.6, d = (size || 18) * eOut(u) * (0.7 + hash(i + 5) * 0.6); c.globalAlpha = (1 - u) * 0.85; c.fillStyle = col; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, (size || 18) * 0.42 * (0.6 + 0.6 * u), 0, TAU); c.fill(); }
  c.restore(); }
/* has a mover (fn: time → [x, y]) passed within d of (x, y) between t0 and t? (the coins he picked up) */
const passed = (fn, x, y, t0, t, d) => { for (let s = t0; s <= t; s += 0.04) { const p = fn(s); if (Math.hypot(x - p[0], y - p[1]) < d) return true; } return false; };
const RED = '#ff5a5a', GREEN = '#5be38a';

/* the scenes: T = the loop's length (each as long as its story, no dead air), cast = when the skill button is tapped */
const SCENES = {
  /* Hermes: a thief closes in; the dash carries him past it, into a vault */
  hermes: { T: 3.4, cast: 1.0, f: (c, t) => {
    const VX = 250, VY = 84;
    const hp = q => q < 1 ? path([[34, 102, 0], [100, 102, 1]], q) : q < 1.4 ? [lerp(100, 216, eOut((q - 1) / 0.4)), 102 - Math.sin(c01((q - 1) / 0.4) * Math.PI) * 6] : path([[216, 102, 1.4], [VX, VY, 1.8], [VX, VY, 9]], q);
    const banked = t >= 2.3; vault(c, VX, VY, 36, t, t >= 1.8 && !banked ? (t - 1.8) / 0.5 : 0);
    const th = path([[196, 22, 0], [154, 58, 1.0], [120, 96, 1.45], [108, 104, 9]], t, eOut); disc(c, 'koroglu', th[0], th[1], 14, { ring: RED, carry: 6 });
    if (t > 1 && t < 1.6) { ghosts(c, 'hermes', hp, t, 5, 0.05, 20); const h = hp(t); streaks(c, h[0], h[1], 1, 0, '#bff4ff', 1 - c01((t - 1.35) / 0.25)); }
    const h = hp(t); disc(c, 'hermes', h[0], h[1], 20, { me: 1, carry: banked ? null : 30, glow: t > 1 && t < 1.5 ? 0.5 : 0 });
    ringFx(c, 100, 102, 40, GODS.hermes.c, (t - 1) / 0.5);
    pop(c, 'missed', 112, 74, '#ff8a8a', (t - 1.45) / 1.1, 15); pop(c, '🏦 +30', VX, VY - 40, '#ffd36a', (t - 2.3) / 1.0, 18);
  } },
  /* Thor: thunder in a ring; the richer rival in reach spills coins, Thor picks them up */
  thor: { T: 3.8, cast: 1.0, f: (c, t) => {
    const R = 96, X = 104, Y = 100, A = [178, 76], B = [246, 40];
    const TP = [[X, Y, 0], [X, Y, 1.9], [146, 120, 2.5], [212, 124, 3.2], [212, 124, 9]], tpf = q => path(TP, q), tp = tpf(t);
    const taken = (x, y) => passed(tpf, x, y, 1.9, t, 26);
    let got = 0; if (t >= 1.15) for (const q of spill(c, A[0], A[1], t, 1.15, 5, 2, 11, 34, taken)) if (taken(q[0], q[1])) got++;
    disc(c, 'loki', B[0], B[1], 17, { ring: GREEN, carry: 30 });
    disc(c, 'amirani', A[0] + Math.sin(t * 2) * 2, A[1], 22, { ring: GREEN, carry: t >= 1.15 ? 32 : 42, num: !popping(t, 1.15, 1.1) });
    if (t >= 1 && t < 1.8) { c.save(); c.globalAlpha = 0.25 * (1 - (t - 1) / 0.8); c.fillStyle = '#c9d6ff'; c.fillRect(0, 0, W, H); c.restore(); }
    ringFx(c, X, Y, R, GODS.thor.c, (t - 1) / 0.7, 4);
    if (t >= 1 && t < 1.4) { bolt(c, X, Y, A[0], A[1], t, '#9fb2ff', 3); bolt(c, X, Y - 4, X + 40, Y - 60, t, '#9fb2ff', 9, 2); }
    disc(c, 'thor', tp[0], tp[1], 18, { me: 1, carry: 10 + got * 2, glow: t >= 1 && t < 1.6 ? 0.6 : 0 });
    pop(c, '−10', A[0], A[1] - 30, '#ff7a7a', (t - 1.15) / 1.1, 18);
    burst(c, A[0], A[1], t, 1.05, 14, '#dfe6ff', 46, 0.6, 3);
  } },
  /* Loki: he vanishes, a decoy runs off with his gold, the chaser follows the decoy */
  loki: { T: 4, cast: 1.1, f: (c, t) => {
    const lp = path([[96, 98, 0], [118, 100, 1.1], [176, 126, 2.6], [206, 126, 3.4], [206, 126, 9]], t);
    const dp = path([[118, 100, 1.1], [186, 80, 1.8], [232, 70, 2.8], [232, 70, 9]], t, eOut);
    const cp = t < 1.1 ? path([[8, 100, 0], [64, 100, 1.1]], t) : path([[64, 100, 1.1], [130, 92, 2.2], [214, 74, 3.0], [212, 76, 9]], t, x => x);
    const inv = t >= 1.1 && t < 3.3, lA = inv ? 0.14 : t >= 3.3 ? c01((t - 3.3) / 0.4) : 1;
    if (t >= 1.1 && t < 3.0) disc(c, 'loki', dp[0], dp[1], 20, { a: 0.9, carry: 30 });
    disc(c, 'thor', cp[0], cp[1], 14, { ring: RED, carry: 5 });
    disc(c, 'loki', lp[0], lp[1], 20, { me: 1, a: Math.max(0.14, lA), carry: inv ? null : 30 });
    ringFx(c, 118, 100, 52, GODS.loki.c, (t - 1.1) / 0.6); puff(c, 118, 100, t, 1.1, rgba(GODS.loki.c, 0.55), 8, 20);
    burst(c, 232, 70, t, 3.0, 18, GODS.loki.c, 40, 0.8, 21); pop(c, 'fooled!', 232, 50, '#7fd36a', (t - 3.0) / 0.95, 16);
  } },
  /* Amirani: chains wrap him; the thief's touch bounces off */
  amirani: { T: 4, cast: 0.9, f: (c, t) => {
    const ap = [168 + Math.sin(t * 1.5) * 4, 98], hit = 1.9;
    const tp = t < hit ? path([[26, 72, 0], [ap[0] - 34, 94, hit]], t, eIn) : path([[ap[0] - 34, 94, hit], [92, 72, hit + 0.6], [88, 72, 9]], t, eOut);
    disc(c, 'hermes', tp[0], tp[1], 14, { ring: RED, carry: 6 });
    if (t >= 0.9 && t < 3.7) {   // the chain: links around him, turning
      const u = eOut((t - 0.9) / 0.4), fade = t > 3.4 ? 1 - (t - 3.4) / 0.3 : 1; c.save(); c.globalAlpha = fade; c.translate(ap[0], ap[1]); c.rotate(t * 0.8);
      c.shadowColor = '#ee6a4c'; c.shadowBlur = 10; const n = 14, rr = 34 * u;
      for (let i = 0; i < n; i++) { const a = i / n * TAU; c.save(); c.translate(Math.cos(a) * rr, Math.sin(a) * rr); c.rotate(a + Math.PI / 2 + (i % 2 ? Math.PI / 2 : 0)); c.strokeStyle = i % 2 ? '#ffd0c0' : '#ee6a4c'; c.lineWidth = 2.4; c.beginPath(); c.ellipse(0, 0, 6.5, 3.6, 0, 0, TAU); c.stroke(); c.restore(); }
      c.restore();
    }
    disc(c, 'amirani', ap[0], ap[1], 24, { me: 1, carry: 40 });
    ringFx(c, ap[0], ap[1], 60, GODS.amirani.c, (t - 0.9) / 0.6);
    burst(c, ap[0] - 30, 94, t, hit, 16, '#ffd0a0', 36, 0.6, 5);
    pop(c, 'safe', ap[0] + 52, 76, '#ffd0c0', (t - hit) / 1.3, 19);
  } },
  /* Dali: the hunt; she runs 40 % faster, catches the richer rival and robs him */
  dali: { T: 3.6, cast: 0.8, f: (c, t) => {
    const hit = 2.25, rp = t < hit ? path([[120, 106, 0], [214, 98, hit]], t, x => x) : path([[214, 98, hit], [234, 92, hit + 0.5], [238, 90, 9]], t, eOut);
    const dp = q => q < 0.8 ? path([[28, 110, 0], [70, 106, 0.8]], q, x => x) : q < hit ? path([[70, 106, 0.8], [190, 100, hit]], q, x => x) : path([[190, 100, hit], [178, 108, hit + 0.4], [178, 108, 9]], q, eOut);
    if (t >= hit) spill(c, 214, 98, Math.min(t, hit + 0.7), hit, 4, 2, 31, 26);
    disc(c, 'perun', rp[0], rp[1], 20, { ring: GREEN, carry: t >= hit ? 23 : 36, num: !popping(t, hit, 1.1) });
    if (t >= 0.8 && t < hit + 0.1) { ghosts(c, 'dali', dp, t, 6, 0.045, 16); const d = dp(t); streaks(c, d[0], d[1], 0.99, -0.05, '#ffe58a', 0.85); }
    const d = dp(t); disc(c, 'dali', d[0], d[1], 16, { me: 1, carry: t >= hit ? 11 : 4, glow: t >= 0.8 && t < hit ? 0.55 : 0, num: !popping(t, hit + 0.3, 1.0) });
    ringFx(c, 70, 106, 44, GODS.dali.c, (t - 0.8) / 0.5);
    pop(c, '−13', rp[0] + 10, rp[1] - 30, '#ff7a7a', (t - hit) / 1.1, 17); pop(c, '+7', d[0] - 14, d[1] - 40, '#ffd36a', (t - hit - 0.3) / 1.0, 17);
  } },
  /* Robin Hood: the outlaw mark; his next robbery takes half */
  robin: { T: 3.6, cast: 0.6, f: (c, t) => {
    const hit = 2.0, V = [200 + Math.sin(t * 1.2) * 6, 98];
    const rp = t < hit ? path([[34, 108, 0], [58, 106, 0.6], [V[0] - 36, 102, hit]], t) : path([[V[0] - 36, 102, hit], [140, 114, hit + 0.5], [134, 116, 9]], t, eOut);
    if (t >= 0.6 && t < 1.25) {   // the arrow: a glowing trail, the shaft, the head
      const ap = q => { const u = c01((q - 0.6) / 0.6); return [lerp(76, V[0] - 22, eOut(u)), lerp(102, V[1], eOut(u)) - Math.sin(u * Math.PI) * 22]; };
      const p = ap(t), q = ap(t - 0.04), an = Math.atan2(p[1] - q[1], p[0] - q[0]) || 0;
      c.save(); c.lineCap = 'round'; for (let i = 1; i <= 6; i++) { const a = ap(t - i * 0.035), b = ap(t - (i - 1) * 0.035); c.globalAlpha = 0.5 * (1 - i / 7); c.strokeStyle = '#bff0a0'; c.lineWidth = 5 - i * 0.6; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
      c.globalAlpha = 1; c.translate(p[0], p[1]); c.rotate(an); c.shadowColor = '#7fe08a'; c.shadowBlur = 10; c.strokeStyle = '#eaf8d8'; c.lineWidth = 3; c.beginPath(); c.moveTo(-26, 0); c.lineTo(4, 0); c.stroke();
      c.fillStyle = '#eaf8d8'; c.beginPath(); c.moveTo(11, 0); c.lineTo(1, -5.5); c.lineTo(1, 5.5); c.fill(); c.fillStyle = '#3fa34d'; c.beginPath(); c.moveTo(-26, 0); c.lineTo(-31, -5); c.lineTo(-22, 0); c.lineTo(-31, 5); c.fill(); c.restore(); }
    const marked = t >= 1.2 && t < hit;
    if (marked) { c.save(); c.translate(V[0], V[1]); c.strokeStyle = 'rgba(63,163,77,.95)'; c.shadowColor = '#3fa34d'; c.shadowBlur = 8; c.lineWidth = 1.8; c.setLineDash([3, 4]); c.lineDashOffset = -t * 20; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.stroke(); c.setLineDash([]);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + t; c.beginPath(); c.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); c.lineTo(Math.cos(a) * 40, Math.sin(a) * 40); c.stroke(); } c.restore(); }
    burst(c, V[0] - 20, V[1], t, 1.2, 12, '#bff0a0', 26, 0.5, 44);
    if (t >= hit) spill(c, V[0], V[1], Math.min(t, hit + 0.7), hit, 5, 2, 41, 30);
    disc(c, 'thor', V[0], V[1], 24, { ring: GREEN, carry: t >= hit ? 20 : 40, num: !popping(t, hit, 1.1) });
    disc(c, 'robin', rp[0], rp[1], 15, { me: 1, carry: t >= hit ? 14 : 4, glow: t >= 0.6 && t < hit ? 0.5 : 0, num: !popping(t, hit + 0.45, 1.0) });
    ringFx(c, 58, 106, 42, GODS.robin.c, (t - 0.6) / 0.5);
    if (t >= hit + 0.2 && t < hit + 1.4) { const u = (t - hit - 0.2) / 1.2; c.save(); c.globalAlpha = 1 - eIn(u); c.font = '800 ' + Math.round(26 + 8 * eOut(u * 3)) + 'px ' + FONT; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineJoin = 'round'; c.strokeText('½', V[0] + 40, V[1] - 6); c.fillStyle = '#7fe08a'; c.fillText('½', V[0] + 40, V[1] - 6); c.restore(); }
    pop(c, '−20', V[0], V[1] - 36, '#ff7a7a', (t - hit) / 1.1, 17); pop(c, '+10', rp[0] - 16, rp[1] - 40, '#ffd36a', (t - hit - 0.45) / 1.0, 17);
  } },
  /* Koroğlu: a long gallop charge, sweeping up a line of coins */
  koroglu: { T: 2.9, cast: 0.7, f: (c, t) => {
    const s0 = 0.7, s1 = 1.6, X0 = 40, X1 = 256, kx = t < s0 ? lerp(24, X0, t / s0) : t < s1 ? lerp(X0, X1, ease((t - s0) / (s1 - s0))) : X1 - Math.sin(c01((t - s1) / 0.5) * Math.PI) * 4, ky = 100 + (t >= s0 && t < s1 ? Math.abs(Math.sin(t * 22)) * -3 : 0);
    const xs = [84, 114, 144, 174, 204, 234]; let got = 0;
    for (const x of xs) { if (kx >= x) got++; else coin(c, x, 100 + Math.sin(t * 3 + x) * 1.5, 8); }
    if (t >= s0 && t < s1 + 0.6) for (let i = 0; i < 9; i++) { const tt = s0 + i * 0.1; if (tt > t || tt > s1) continue; const x = lerp(X0, X1, ease((tt - s0) / (s1 - s0))); puff(c, x - 14, 116, t, tt, 'rgba(160,120,80,.5)', 4, 9); }
    if (t >= s0 && t < s1) { streaks(c, kx, ky, 1, 0, '#ffd2a0', 0.9); ghosts(c, 'koroglu', q => [q < s0 ? X0 : lerp(X0, X1, ease((q - s0) / (s1 - s0))), 100], t, 4, 0.06, 19); }
    for (const x of xs) if (kx >= x && t < s1 + 0.5) burst(c, x, 100, t, s0 + (s1 - s0) * (x - X0) / (X1 - X0) * 0.85, 6, '#ffe08a', 22, 0.5, x);
    disc(c, 'koroglu', kx, ky, 19, { me: 1, carry: got * 8 || null, glow: t >= s0 && t < s1 ? 0.5 : 0 });
    ringFx(c, X0, 100, 44, GODS.koroglu.c, (t - s0) / 0.5); if (got === xs.length) burst(c, kx, ky - 26, t, s1, 14, '#ffe08a', 30, 0.7, 9);
  } },
  /* Sun Wukong: thieves close in; a cloud leap lands him far ahead */
  wukong: { T: 3.0, cast: 0.9, f: (c, t) => {
    const s0 = 0.9, s1 = 1.45, A = [86, 102], B = [224, 94];
    let wx, wy, sc = 1;
    if (t < s0) { wx = A[0] + Math.sin(t * 3) * 2; wy = A[1]; } else if (t < s1) { const u = ease((t - s0) / (s1 - s0)); wx = lerp(A[0], B[0], u); wy = lerp(A[1], B[1], u) - Math.sin(u * Math.PI) * 56; sc = 1 + Math.sin(u * Math.PI) * 0.35; } else { wx = B[0]; wy = B[1]; }
    if (t >= s0 && t < s1 + 0.5) { c.save(); c.globalAlpha = 1 - c01((t - s1) / 0.5); c.strokeStyle = 'rgba(255,240,200,.6)'; c.setLineDash([2, 6]); c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 20; i++) { const u = i / 20, x = lerp(A[0], B[0], u), y = lerp(A[1], B[1], u) - Math.sin(u * Math.PI) * 56; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); c.setLineDash([]); c.restore(); }
    const t1 = path([[6, 54, 0], [40, 70, s0], [70, 88, 1.5], [70, 88, 9]], t, eOut), t2 = path([[10, 156, 0], [44, 138, s0], [88, 120, 1.5], [88, 120, 9]], t, eOut);
    disc(c, 'loki', t1[0], t1[1], 13, { ring: RED, carry: 4 }); disc(c, 'anansi', t2[0], t2[1], 13, { ring: RED, carry: 3 });
    if (t >= s0 && t < s1) { c.save(); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(wx, lerp(A[1], B[1], ease((t - s0) / (s1 - s0))) + 18, 16 / sc, 5 / sc, 0, 0, TAU); c.fill(); c.restore(); }
    puff(c, A[0], A[1] + 10, t, s0, 'rgba(240,240,255,.75)', 7, 22); puff(c, B[0], B[1] + 10, t, s1 - 0.05, 'rgba(240,240,255,.75)', 7, 22);
    if (t >= s0 - 0.05 && t < s1) { c.save(); c.fillStyle = 'rgba(245,245,255,.9)'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(wx - 12 + i * 8, wy + 18 * sc, 7 * sc, 0, TAU); c.fill(); } c.restore(); }
    disc(c, 'wukong', wx, wy, 19 * sc, { me: 1, carry: 30 });
    pop(c, '?', 82, 74, '#ffffff', (t - 1.5) / 1.2, 22);
  } },
  /* Anansi: a web ring; the rivals rushing in crawl, and Anansi robs the richest */
  anansi: { T: 4, cast: 1.0, f: (c, t) => {
    const X = 150, Y = 96, s0 = 1.0, R = 82, u = eOut((t - s0) / 0.5), hit = 2.6;
    if (t >= s0 && t < 3.8) { const fade = t > 3.4 ? 1 - (t - 3.4) / 0.4 : 1; c.save(); c.globalAlpha = 0.9 * fade; c.strokeStyle = 'rgba(210,190,255,.75)'; c.shadowColor = GODS.anansi.c; c.shadowBlur = 8; c.lineWidth = 1.2;
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.2; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * R * u, Y + Math.sin(a) * R * u); c.stroke(); }
      for (let k = 1; k <= 4; k++) { const rr = R * u * k / 4; c.beginPath(); for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU + 0.2; const x = X + Math.cos(a) * rr, y = Y + Math.sin(a) * rr; if (!i) c.moveTo(x, y); else { const am = (i - 0.5) / 10 * TAU + 0.2; c.quadraticCurveTo(X + Math.cos(am) * rr * 0.92, Y + Math.sin(am) * rr * 0.92, x, y); } } c.stroke(); }
      c.restore(); }
    /* the rivals rush in (fast, with streaks); in the web they crawl at about a fifth of the speed */
    const pr = q => q < s0 ? 0.62 * q / s0 : 0.62 + (q - s0) * 0.62 / s0 * 0.2;
    const riv = [['thor', [14, 26], [118, 76], 22], ['hermes', [292, 36], [196, 80], 30], ['robin', [190, 182], [168, 130], 18]];
    const pos = (i, q) => { const [, a, b] = riv[i], k = pr(q); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    const victim = q => pos(1, q), ap = q => q < 1.9 ? [X, Y] : path([[X, Y, 1.9], [victim(hit)[0] - 24, victim(hit)[1] + 8, hit], [victim(hit)[0] - 38, victim(hit)[1] + 18, hit + 0.5], [victim(hit)[0] - 38, victim(hit)[1] + 18, 9]], q, q < hit ? ease : eOut);
    if (t >= hit) spill(c, victim(t)[0], victim(t)[1], Math.min(t, hit + 0.7), hit, 4, 2, 81, 26);
    riv.forEach(([g, a, b, cr], i) => { const p = pos(i, t), dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1;
      if (t < s0) streaks(c, p[0], p[1], dx / m, dy / m, '#e9eef5', 0.55 * (1 - c01((t - s0 + 0.2) / 0.2)), 16);
      if (t > s0 + 0.2) { c.save(); c.strokeStyle = 'rgba(210,190,255,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(lerp(p[0], X, 0.3), lerp(p[1], Y, 0.3)); c.stroke(); c.restore(); }
      const carry = i === 1 && t >= hit ? 15 : cr; disc(c, g, p[0], p[1], 15, { ring: GREEN, carry, num: !(i === 1 && popping(t, hit, 1.1)) });
      pop(c, 'slow', p[0], p[1] + 36, '#cdb6ff', (t - s0 - 0.2 - i * 0.12) / 1.2, 13, -6); });
    const q = ap(t); disc(c, 'anansi', q[0], q[1], 17, { me: 1, carry: t >= hit ? 23 : 8, glow: t >= s0 && t < 1.6 ? 0.5 : 0, num: !popping(t, hit + 0.3, 1.0) });
    ringFx(c, X, Y, R, GODS.anansi.c, (t - s0) / 0.6, 4);
    const v = victim(t); pop(c, '−15', v[0], v[1] - 34, '#ff7a7a', (t - hit) / 1.1, 17); pop(c, '+15', q[0] - 12, q[1] - 40, '#ffd36a', (t - hit - 0.3) / 1.0, 17);
  } },
  /* Kitsune: two foxfire decoys run off; the chaser follows the wrong one */
  kitsune: { T: 4, cast: 1.0, f: (c, t) => {
    const s0 = 1.0, kp = path([[96, 98, 0], [118, 98, s0], [160, 124, 2.2], [208, 120, 3.4], [208, 120, 9]], t);
    const d1 = path([[118, 98, s0], [188, 76, 1.8], [234, 64, 2.8], [234, 64, 9]], t, eOut), d2 = path([[118, 98, s0], [140, 142, 1.8], [104, 154, 3.2], [104, 154, 9]], t, eOut);
    const cp = t < s0 ? path([[8, 98, 0], [62, 98, s0]], t) : path([[62, 98, s0], [128, 88, 2.1], [218, 68, 2.9], [214, 70, 9]], t, x => x);
    const wisps = (p, seed) => { c.save(); for (let i = 0; i < 7; i++) { const age = ((t * 2.2 + hash(i + seed)) % 1), x = p[0] - (age * 26) + Math.sin(t * 9 + i) * 3, y = p[1] - age * 12 + Math.cos(t * 7 + i) * 3; c.globalAlpha = (1 - age) * 0.8; c.fillStyle = i % 2 ? '#ffb3d1' : '#9fd8ff'; c.beginPath(); c.arc(x, y, 3.6 * (1 - age) + 1, 0, TAU); c.fill(); } c.restore(); };
    if (t >= s0 && t < 2.9) { wisps(d1, 3); disc(c, 'kitsune', d1[0], d1[1], 17, { a: 0.85, carry: 30, glow: 0.45, glowC: '#ffb3d1' }); }
    if (t >= s0 && t < 3.4) { const a = t > 3.1 ? 1 - (t - 3.1) / 0.3 : 0.85; wisps(d2, 9); disc(c, 'kitsune', d2[0], d2[1], 17, { a, carry: 30, glow: 0.45, glowC: '#9fd8ff' }); }
    disc(c, 'thor', cp[0], cp[1], 14, { ring: RED, carry: 5 });
    const inv = t >= s0 && t < 3.3; disc(c, 'kitsune', kp[0], kp[1], 17, { me: 1, a: inv ? 0.14 : t >= 3.3 ? c01((t - 3.3) / 0.4) : 1, carry: inv ? null : 30 });
    ringFx(c, 118, 98, 50, GODS.kitsune.c, (t - s0) / 0.6);
    burst(c, 234, 64, t, 2.9, 18, '#ffb3d1', 38, 0.8, 17); pop(c, 'fooled!', 234, 50, '#ffb3d1', (t - 2.9) / 0.95, 16);
  } },
  /* Anubis: judgement; the richest near him slows, and Anubis takes from him */
  anubis: { T: 4, cast: 1.0, f: (c, t) => {
    const s0 = 1.0, hit = 2.7, X = 64, Y = 98;
    const rv = [['robin', 12, [126, 34], [180, 30]], ['thor', 45, [146, 114], [226, 102]], ['dali', 20, [118, 162], [176, 164]]];
    let rich = null;
    rv.forEach(([g, cr, a, b], i) => { const judged = i === 1 && t >= s0; const u = judged ? (s0 + (t - s0) * 0.15) / 4 : t / 4; const x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u);
      if (judged) { c.save(); c.translate(x, y); c.rotate(-t * 1.5); c.strokeStyle = 'rgba(43,179,163,.95)'; c.shadowColor = '#2bb3a3'; c.shadowBlur = 10; c.lineWidth = 2; c.setLineDash([5, 5]); c.beginPath(); c.arc(0, 0, 31, 0, TAU); c.stroke(); c.setLineDash([]); c.restore(); }
      disc(c, g, x, y, i === 1 ? 23 : 15, { ring: GREEN, carry: i === 1 && t >= hit ? 29 : cr, num: !(i === 1 && popping(t, hit, 1.1)) }); if (i === 1) rich = [x, y]; });
    if (rich && t >= s0 && t < hit) {   // the scales over the judged one
      const u = c01((t - s0) / 0.4); c.save(); c.globalAlpha = u; c.translate(rich[0], rich[1] - 50); c.scale(1.8, 1.8); c.shadowColor = '#2bb3a3'; c.shadowBlur = 6; c.strokeStyle = '#7fe3d6'; c.fillStyle = '#7fe3d6'; c.lineWidth = 1.4; const tilt = Math.sin(t * 2) * 0.18;
      c.beginPath(); c.moveTo(0, -7); c.lineTo(0, 7); c.stroke(); c.beginPath(); c.moveTo(-4, 7); c.lineTo(4, 7); c.stroke(); c.save(); c.rotate(tilt); c.beginPath(); c.moveTo(-12, 0); c.lineTo(12, 0); c.stroke(); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 12, 0); c.lineTo(s * 12, 3); c.stroke(); c.beginPath(); c.arc(s * 12, 4, 4, 0, Math.PI); c.fill(); } c.restore(); c.restore(); }
    const ap = t < 1.4 ? [X, Y] : path([[X, Y, 1.4], [rich[0] - 40, rich[1] - 4, hit], [rich[0] - 54, rich[1] - 8, hit + 0.5], [rich[0] - 54, rich[1] - 8, 9]], t, t < hit ? ease : eOut);
    if (t >= hit && rich) spill(c, rich[0], rich[1], Math.min(t, hit + 0.7), hit, 4, 2, 51, 28);
    disc(c, 'anubis', ap[0], ap[1], 17, { me: 1, carry: t >= hit ? 14 : 6, glow: t >= s0 && t < 1.6 ? 0.5 : 0, num: !popping(t, hit + 0.3, 1.0) });
    ringFx(c, X, Y, 110, GODS.anubis.c, (t - s0) / 0.8, 4);
    if (rich) { pop(c, 'judged', rich[0] + 58, rich[1] + 6, '#7fe3d6', (t - s0 - 0.2) / 1.4, 15, 8); pop(c, '−16', rich[0], rich[1] - 32, '#ff7a7a', (t - hit) / 1.1, 17); pop(c, '+8', ap[0] - 8, ap[1] - 40, '#ffd36a', (t - hit - 0.3) / 1.0, 17); }
  } },
  /* Perun: the sky darkens, a bolt strikes the richest; he spills a third, and Perun gathers it */
  perun: { T: 4, cast: 0.6, f: (c, t) => {
    const s0 = 1.1, A0 = 190, A = [A0 + Math.sin(t) * 4, 86], B = [112, 40], P = [64, 116];
    const pts = [[130, 108], [146, 134], [174, 148], [206, 146], [236, 130], [252, 104]];
    const route = [[P[0], P[1], 0], [P[0], P[1], 1.7]].concat(pts.map((q, i) => [q[0], q[1], 2.0 + i * 0.26])), rt = q => path(route, q), pp = rt(t);
    const taken = (x, y) => passed(rt, x, y, 1.7, t, 14);
    if (t >= s0 - 0.5 && t < s0 + 1.2) { c.save(); c.globalAlpha = 0.35 * Math.sin(c01((t - s0 + 0.5) / 1.7) * Math.PI); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.restore(); }
    let got = 0; if (t >= s0 + 0.05) { const u = c01((t - s0 - 0.05) / 0.6), k = eOut(u); for (const [tx, ty] of pts) { if (taken(tx, ty)) { got++; continue; } coin(c, lerp(A0, tx, k), lerp(86, ty, k) - Math.sin(u * Math.PI) * 18, 3, 1, 0.85); } }
    disc(c, 'loki', B[0], B[1], 16, { ring: GREEN, carry: 15 });
    disc(c, 'hermes', A[0], A[1], 23, { ring: GREEN, carry: t >= s0 ? 32 : 48, num: !popping(t, s0, 1.2) });
    if (t >= s0 && t < s0 + 0.35) { bolt(c, A[0] + 30, -6, A[0], A[1] - 10, t, '#e6ecff', 7, 5); bolt(c, A[0] + 50, -6, A[0] + 14, 30, t, '#e6ecff', 15, 2); }
    if (t >= s0 && t < s0 + 0.6) { c.save(); c.globalAlpha = 0.45 * (1 - (t - s0) / 0.6); c.fillStyle = '#eef3ff'; c.fillRect(0, 0, W, H); c.restore(); }
    burst(c, A[0], A[1], t, s0, 18, '#e6ecff', 50, 0.6, 7);
    disc(c, 'perun', pp[0], pp[1], 16, { me: 1, carry: 5 + got * 3, glow: t >= s0 - 0.2 && t < s0 + 0.4 ? 0.6 : 0 });
    ringFx(c, P[0], P[1], 120, GODS.perun.c, (t - s0 + 0.1) / 0.7);
    pop(c, '−16', A[0], A[1] - 34, '#ff7a7a', (t - s0) / 1.2, 18);
  } },
};
/* the HUD's skill button as a ghost, bottom right: ready (pulsing), tapped at the cast moment (a ripple), then its cooldown refills */
function skillGhost(c, g, t, sc) {
  const x = W - 24, y = H - 24, r = 15, cast = sc.cast, pre = t < cast, mo = !still();
  const press = t >= cast && t < cast + 0.18 ? 1 - Math.sin((t - cast) / 0.18 * Math.PI) * 0.14 : 1;
  c.save(); c.translate(x, y);
  if (t >= cast && t < cast + 0.6) { const u = (t - cast) / 0.6; c.strokeStyle = 'rgba(245,196,81,' + (1 - u) * 0.9 + ')'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r + 3 + eOut(u) * 18, 0, TAU); c.stroke(); }
  c.scale(press, press);
  c.fillStyle = 'rgba(18,20,26,.82)'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.lineWidth = 2.6; c.strokeStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.arc(0, 0, r - 1.3, 0, TAU); c.stroke();
  const prog = pre ? 1 : c01((t - cast) / Math.max(0.6, sc.T - cast - 0.35));
  c.save(); c.strokeStyle = '#f5c451'; c.lineCap = 'round'; if (pre) { c.shadowColor = '#f5c451'; c.shadowBlur = mo ? 6 + 4 * Math.sin(t * 6) : 6; }
  c.beginPath(); c.arc(0, 0, r - 1.3, -Math.PI / 2, -Math.PI / 2 + TAU * prog); c.stroke(); c.restore();
  c.globalAlpha = pre || prog >= 1 ? 1 : 0.4; c.drawImage(goldSign(g, 64), -r * 0.66, -r * 0.66, r * 1.32, r * 1.32); c.globalAlpha = 1;
  if (t > cast - 0.32 && t < cast + 0.16) { const u = c01((t - cast + 0.32) / 0.32); c.globalAlpha = (t < cast ? u : 1 - (t - cast) / 0.16) * 0.75; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(lerp(16, 3, eOut(u)), lerp(16, 3, eOut(u)), 6, 0, TAU); c.fill(); }
  c.restore();
}
function sizeVideo() {
  const cw = vcv.clientWidth; if (!cw) return; const k = clamp(Math.round(cw * DPR() / W * 4) / 4, 1, 4);
  if (k !== K || vcv.width !== Math.round(W * k)) { K = k; vcv.width = Math.round(W * K); vcv.height = Math.round(H * K); }
}
function video(now) {
  const sc = SCENES[cur] || SCENES.hermes, T = sc.T, t = ((now - t0) / 1000) % T, c = vc; c.setTransform(K, 0, 0, K, 0, 0); c.drawImage(arena(), 0, 0, W, H); c.textBaseline = 'alphabetic';
  try { sc.f(c, t); skillGhost(c, cur, t, sc); } catch (e) { G.showErr('heroes video: ' + (e && e.message || e)); }
  const f = t < 0.22 ? 1 - t / 0.22 : t > T - 0.28 ? (t - (T - 0.28)) / 0.28 : 0;   // a soft fade at the loop's seam
  if (f > 0) { c.fillStyle = 'rgba(10,14,20,' + (f * 0.85) + ')'; c.fillRect(0, 0, W, H); }
  const vg = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.72); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  frames.vid++;
}
function sizeMed() { const cw = mcv.clientWidth; if (!cw) return; const px = Math.round(cw * DPR()); if (mcv.width !== px) mcv.width = mcv.height = px; }
function medalFrame(now) {
  const t = still() ? 0 : (now - t0) / 1000, c = mc, s = mcv.width; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, s, s);
  const lk = locked(cur) != null; medal(c, cur, s / 2, s / 2 + s * 0.04, s * 0.354, { t, lvl: lk ? 1 : level(cur), dim: lk });
  if (lk) { c.font = '600 ' + Math.round(s * 0.17) + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🔒', s / 2, s / 2 + s * 0.05); c.textBaseline = 'alphabetic'; }
}

/* ---------- the home stage: an overlay over the medallion (looks + the shine), the "Lv N ›" capsule button under the name ---------- */
const stage = $('stage'), stCv = $('stCv');
const fxc = document.createElement('canvas'); fxc.id = 'hgStFx'; fxc.setAttribute('aria-hidden', 'true');
const lvEl = document.createElement('button'); lvEl.id = 'hgStLv'; lvEl.type = 'button';
if (stage && stCv) { stage.appendChild(fxc); stage.appendChild(lvEl); }
let fxSize = 0, lastPaint = 0, homeL = 1, homeDirty = true;
function layoutHome() {
  if (!stCv || !stCv.offsetParent) return; const w = stCv.offsetWidth, F = 1.5, size = Math.round(w * F), dpr = Math.min(2, window.devicePixelRatio || 1);
  fxc.style.width = fxc.style.height = size + 'px'; fxc.style.left = Math.round(stCv.offsetLeft + w / 2 - size / 2) + 'px'; fxc.style.top = Math.round(stCv.offsetTop + stCv.offsetHeight / 2 - size / 2) + 'px';
  const px = Math.round(size * dpr); if (fxc.width !== px) { fxc.width = fxc.height = px; } fxSize = size; homeDirty = true;
}
function paintHome() {
  const g = G.god; if (!GODS[g]) return; const s = tget(g); homeL = s.lvl;
  const dot = s.pending > 0 ? '<i class="hh-dot8" aria-hidden="true"></i>' : '';
  lvEl.innerHTML = '<span class="cap">' + (s.lvl >= 10 ? '<b class="ep">' + EPITHET + '</b>' : '<b class="hh-lvn">Lv ' + s.lvl + '</b><span class="hh-bar"><i style="width:' + Math.round(frac(s) * 100) + '%"></i></span>') + dot + '<span class="chev">›</span></span>';
  lvEl.setAttribute('aria-label', GODS[g].n + ', level ' + s.lvl + (s.pending > 0 ? ', a gift to pick' : '') + ': open the hero');
  lvEl.dataset.lvl = s.lvl; lvEl.dataset.god = g; lvEl.dataset.pend = s.pending;
  if (stage) { stage.classList.toggle('hh-crowned', s.lvl >= 10); stage.classList.toggle('hh-l5', s.lvl >= 5); } layoutHome();
}
function homeFrame(now) {
  if (!fxSize) layoutHome(); if (!fxSize) return;
  const c = fxc.getContext('2d'), px = fxc.width, k = px / fxSize, t = still() ? 0 : (now - t0) / 1000, R0 = stCv.offsetWidth * 150 / 320;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, px, px); c.setTransform(k, 0, 0, k, 0, 0);
  medal(c, G.god, fxSize / 2, fxSize / 2, R0, { t, lvl: homeL, body: false, crownW: 0.46 });
  homeDirty = false; frames.home++;
}

/* ---------- one loop: the video and the sheet's medallion while the sheet shows, the home overlay while the bare home screen shows ---------- */
const isOn = el => !!el && el.classList.contains('on');
let wasHome = false;
const covered = () => !!document.querySelector('.scr.on:not(#title)');   // any other screen over the home screen (Boards, Ladder, Profile, Chat, …)
const homeOn = () => isOn($('title')) && !isOn($('hud')) && !covered() && !document.hidden;
const sheetOn = () => isOn(sh) && !document.hidden;
function loop(now) {
  raf = 0; const so = sheetOn(), ho = homeOn(); if (ho && !wasHome) homeDirty = true; wasHome = ho; if (!so && !ho) return;
  raf = requestAnimationFrame(loop);
  if (so) { video(now); medalFrame(now); }
  if (ho) {
    if (now - lastPaint > 500) { lastPaint = now; const s = tget(G.god); if (String(s.lvl) !== lvEl.dataset.lvl || G.god !== lvEl.dataset.god || String(s.pending) !== lvEl.dataset.pend) paintHome(); }
    const sweep = !still() && (((now - t0) / 1000) % 5.2) < 1.7;   // the shine sweep and the looks move every frame; a bare Lv 1-2 medallion idles between sweeps
    if (homeDirty || sweep || (homeL >= 3 && !still())) homeFrame(now);
  }
}
const kick = () => { if (!raf && (sheetOn() || homeOn())) raf = requestAnimationFrame(loop); };
document.addEventListener('visibilitychange', kick);
window.addEventListener('resize', () => { layoutHome(); if (isOn(sh)) { sizeVideo(); sizeMed(); } kick(); });
try { RMQ.addEventListener && RMQ.addEventListener('change', () => { homeDirty = true; kick(); }); } catch (e) {}
/* any screen opening or closing (a class change on a .scr, the HUD) restarts or stops the loop */
try { new MutationObserver(kick).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true }); } catch (e) {}

/* a short landscape window: the video column is as wide as the video at the body's height */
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
  const fresh = !sh.classList.contains('on'); sh.classList.add('on'); if (fresh) { clearTimeout(enterT); sh.classList.add('hh-enter'); enterT = setTimeout(() => sh.classList.remove('hh-enter'), 450); } layoutSheet(); sizeVideo(); sizeMed(); renderSheet(); seq(); $('hhBody').scrollTop = 0; kick(); G.haptic('light');
}
function close() { sh.classList.remove('on', 'hh-enter'); paintHome(); kick(); }
function slide(d) {
  if (still()) return; const cls = d > 0 ? 'hh-in-l' : 'hh-in-r';
  for (const el of [sh.querySelector('.hh-vid'), mcv, $('hhRoadBox')]) { if (!el) continue; el.classList.remove('hh-in-l', 'hh-in-r'); void el.offsetWidth; el.classList.add(cls); }
}
function shift(d) { const L = list(); cur = L[(L.indexOf(cur) + d + L.length) % L.length]; t0 = performance.now(); renderSheet(); seq(); slide(d); G.haptic('light'); }
/* the road lights up node by node (CSS, under .hh-seq) once per open or switch, not on every re-render */
let seqT = 0, enterT = 0;
function seq() { const b = $('hhRoadBox'); if (!b) return; clearTimeout(seqT); b.classList.remove('hh-seq'); void b.offsetWidth; b.classList.add('hh-seq'); seqT = setTimeout(() => b.classList.remove('hh-seq'), 600); }
for (const el of [sh.querySelector('.hh-vid'), mcv]) el.addEventListener('animationend', () => el.classList.remove('hh-in-l', 'hh-in-r'));
$('hhX').addEventListener('click', close);
$('hhPrev').addEventListener('click', () => shift(-1)); $('hhNext').addEventListener('click', () => shift(1));
$('hhPend').addEventListener('click', () => { const o = $('hhOffer'); if (o && o.firstChild) { try { o.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' }); } catch (e) { o.scrollIntoView(); } const b = o.querySelector('button'); if (b && b.animate && !still()) b.parentNode.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: 420, delay: 250 }); } });
$('hhPlay').addEventListener('click', () => {
  if (locked(cur) != null) return;
  const b = document.querySelector('#gods .god[data-god="' + cur + '"]'); if (b) b.click();
  close();
});
/* swipe left / right on the sheet (not on the level road or the gifts) switches heroes */
{ let sx = null, sy = 0;
  sh.addEventListener('pointerdown', e => { if (e.target.closest('button,.hh-road,.hh-offer')) { sx = null; return; } sx = e.clientX; sy = e.clientY; });
  sh.addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) shift(dx < 0 ? 1 : -1); }); }
/* the home medallion, the name and the "Lv N ›" capsule open the sheet (a tap; a swipe on the medallion stays the core's hero switch) */
if (stCv) { let px = null, py = 0;
  stCv.addEventListener('pointerdown', e => { px = e.clientX; py = e.clientY; });
  stCv.addEventListener('click', e => { const moved = px != null && Math.hypot(e.clientX - px, e.clientY - py) > 12; px = null; if (!moved) open(G.god); }); }
{ const nm = $('stName'); if (nm) nm.addEventListener('click', () => open(G.god)); }
lvEl.addEventListener('click', () => open(G.god));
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
G.on('start', () => { sh.classList.remove('on'); sparks.length = 0; rl.S = null; });

/* ---------- the looks in a round: the human hero only (his level read once per round, not every frame) ---------- */
const sparks = [], rl = { S: null, L: 1 };
const roundL = S => { if (rl.S !== S) { rl.S = S; rl.L = S && S.me ? level(S.me.god) : 1; } return rl.L; };
G.on('step', dt => {
  const S = G.S; if (!S || !S.me) return; const me = S.me, L = roundL(S);
  for (let i = sparks.length - 1; i >= 0; i--) { const q = sparks[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94; if (q.life <= 0) sparks.splice(i, 1); }
  if (L < 5 || me.inv > S.t) return;
  const v = Math.hypot(me.vx || 0, me.vy || 0); if (v < 60) return;
  const r = G.radius(me), n = v > 400 ? 2 : 1;
  for (let i = 0; i < n && sparks.length < 70; i++) { const a = Math.atan2(-(me.vy || 0), -(me.vx || 0)) + (Math.random() - 0.5) * 1.2;
    sparks.push({ x: me.x + Math.cos(a) * r * 0.9, y: me.y + Math.sin(a) * r * 0.9, vx: Math.cos(a) * (40 + Math.random() * 60), vy: Math.sin(a) * (40 + Math.random() * 60), life: 0.45 + Math.random() * 0.3, max: 0.75 }); }
});
const drawn = { aura: false, sparks: 0, ring: false, crown: false, sx: 0, sy: 0, r: 0, lvl: 1, n: 0, crownY: 0, lift: 0 };
/* the Lv 10 crown sits on the disc's top edge; the core lifts the hero's "You" and gold labels above it */
G.addMod('lift', (p, v) => { const S = G.S; return S && p === S.me && !p.bot && roundL(S) >= 10 ? v + drawn.lift : v; });
G.on('draw', (ctx, k, ox, oy) => {
  const S = G.S; if (!S || !S.me || S.me.bot) return; const me = S.me, L = roundL(S), GD = GODS[me.god];
  const sx = me.x * k + ox, sy = me.y * k + oy, r = G.radius(me) * k, a = me.inv > S.t ? 0.35 : 1, t = S.t;
  drawn.aura = drawn.ring = drawn.crown = false; drawn.sparks = 0; drawn.sx = sx; drawn.sy = sy; drawn.r = r; drawn.lvl = L; drawn.n++;
  if (L < 3) return;
  ctx.save(); ctx.globalAlpha = a;
  { const gr = ctx.createRadialGradient(sx, sy, r + 2, sx, sy, r + (16 + 4 * Math.sin(t * 2.4)) * Math.max(0.7, k)); gr.addColorStop(0, rgba(GD.c, 0.6)); gr.addColorStop(1, rgba(GD.c, 0)); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sx, sy, r + 24 * Math.max(0.7, k), 0, TAU); ctx.arc(sx, sy, r + 1, 0, TAU, true); ctx.fill(); drawn.aura = true; }
  if (L >= 5) for (const q of sparks) { const u = q.life / q.max, x = q.x * k + ox, y = q.y * k + oy; ctx.globalAlpha = a * c01(u * 1.4); ctx.fillStyle = u > 0.5 ? '#fff2c0' : '#f5c451'; ctx.beginPath(); ctx.arc(x, y, Math.max(1, 2.6 * k * u + 0.6), 0, TAU); ctx.fill(); drawn.sparks++; }
  ctx.globalAlpha = a;
  if (L >= 7) { ctx.strokeStyle = goldGrad(ctx, sx - r, sy - r, sx + r, sy + r); ctx.lineWidth = Math.max(3, 4 * k); ctx.beginPath(); ctx.arc(sx, sy, r, 0, TAU); ctx.stroke();
    for (let i = 0; i < 10; i++) { const an = i / 10 * TAU + t * 0.3; ctx.fillStyle = i % 2 ? GD.c : '#fff0b0'; ctx.beginPath(); ctx.arc(sx + Math.cos(an) * r, sy + Math.sin(an) * r, Math.max(1.4, 1.8 * k), 0, TAU); ctx.fill(); } drawn.ring = true; }
  if (L >= 10) { const w = Math.max(20, r * 1.1), by = sy - r + w * 0.08; crown(ctx, sx, by, w, GD.c); drawn.crown = true; drawn.crownY = by - w * 0.3; drawn.lift = Math.round(w * 0.6); }
  ctx.restore();
});

paintHome(); kick(); window.addEventListener('load', () => { paintHome(); kick(); });
G.heroes = {
  open, close, shift, list, locked, level, looks, COS, STORY, EPITHET, frames, drawn, medal,
  scene: g => { const s = SCENES[g] || SCENES.hermes; return { T: s.T, cast: s.cast }; },
  frameAt(t) { const n = performance.now(); t0 = n - t * 1000; video(n); },   // draws the video at second t of its loop (tests, stills)
  get god() { return cur; }, get on() { return isOn(sh); }, get playing() { return !!raf && sheetOn(); }, get sparks() { return sparks.length; },
};
