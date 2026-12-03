// FLEECE reel v2: records the real game (the current build) and cuts a vertical 1080x1920 reel, a 1080x1080 cut and 3 stills.
//   python3 src/build_gold.py /tmp/v10.html
//   GOLD_HTML=/tmp/v10.html node docs/marketing/fleece/src/reel.js
// Deterministic: Playwright's fake clock drives requestAnimationFrame and the timers (30 frames a second, 2 game steps a frame),
// every CSS animation is paused and seeked to the same virtual clock, Math.random and the game's G.rnd are seeded, the map is fixed.
// The game runs its own rules. Before the first shot the bots play WARM seconds on their own (not recorded; the hero waits in a
// corner and they leave him alone), so the board shows a real race and "#1 of 8" is earned against their real banks.
// The script then only steers the hero (the core's joystick), places the actors at the start of each shot (a cut), keeps the
// other bots off the camera, frames the action low in the picture (a 'view' mod: zoom + a camera offset), slows two moments
// (the robbery, the bolt) and fast-forwards the greed shot (marked "N× speed" on screen).
// For the recording only: toasts are hidden, the floating numbers are cut to the one that tells the beat, and the end screen
// shows the rank block alone (the offline chip, the perk pick, the stat tiles and the tab bar are hidden: offline they say
// "not counted", which is true of a recording and not of a real round in Telegram).
// Captions are burned in by the page (original lines, 3-5 words); safe zones: no text in the bottom 20% or the right 12%.
// No music: the reel has a silent audio track (add trending audio in the app when posting).
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const os = require('os'); const { execFileSync } = require('child_process');
const EXE = process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const FFMPEG = process.env.FFMPEG || '/usr/bin/ffmpeg';
const HTML = path.resolve(process.env.GOLD_HTML || process.argv[2] || '/tmp/v10.html');
const OUT = path.join(__dirname, '..');
const TMP = process.env.REEL_TMP || path.join(os.tmpdir(), 'fleece_reel_v2');
const LOGO = path.join(OUT, 'fleece_logo_1024x1024.png');
const SKIP = 3;                                          // warm-up frames (the HUD fills in) that are not recorded
const FPS = 30, CW = 360, CH = 576, DPR = 2.5;          // the game frame: 900x1440 px
const GX = 36, GY = 96;                                  // where the game frame sits in 1080x1920 (right margin 144 px = 13 %, bottom edge 1536 = 80 %)
const END_S = 3.6;                                       // the end card
const XF = 0.4;                                          // the cross-fade into the end card
const WARM = 38;                                         // seconds the bots play before the first shot

const ff = args => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

/* ---------------- the page side: the shots ---------------- */
function pageInit() {
  // a seeded Math.random (the effects' looks) so every run draws the same frame
  let s = 0x2f6e2b1; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { localStorage.setItem('hg_tips', '9'); localStorage.setItem('hg_rounds_n', '24'); localStorage.setItem('hg_best', '0');
    localStorage.setItem('hg_profile', JSON.stringify({ name: 'You', country: 'GE' })); localStorage.setItem('hg_sound', '0'); } catch (e) {}
}

function pageScenario(WARM) {
  const R = window.REEL = { f: 0, phase: 'hook', ph0: 0, cap: '', capF: 0, big: '', tag: '', speed: 1, cam: false, zoom: 1, off: 0, offX: 0, keep: null,
    bankF: -1, bankGain: 0, bankMult: 0, robF: -1, rob: null, skillF: -1, strike: '', endF: -1, log: [], warm: null };
  const S = () => G.S, me = () => G.S.me, CH_ = innerHeight;
  // the caption layer (over the game canvas; text shadows are allowed there)
  const st = document.createElement('style');
  st.textContent = '#reelCap{position:fixed;left:0;right:0;top:150px;z-index:60;pointer-events:none;text-align:center;font:900 31px/1.08 "Inter Display",Inter,system-ui,sans-serif;letter-spacing:-.01em;color:#fff;'
    + 'text-shadow:0 2px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.85),0 0 4px rgba(0,0,0,.9);padding:0 18px;transform-origin:50% 50%}'
    + '#reelCap b{color:#f5c451;font-weight:900}'
    + '#reelBig{position:fixed;left:0;right:0;top:186px;z-index:60;pointer-events:none;text-align:center;font:900 76px/1 "Inter Display",Inter,system-ui,sans-serif;letter-spacing:-.02em;'
    + 'color:#ffd36a;text-shadow:0 3px 0 rgba(0,0,0,.6),0 0 26px rgba(255,150,40,.75),0 0 6px rgba(0,0,0,.9);transform-origin:50% 60%}'
    + '#reelTag{position:fixed;left:50%;top:116px;transform:translateX(-50%);z-index:60;pointer-events:none;font:700 13px Inter,system-ui,sans-serif;letter-spacing:.08em;color:#000;background:#f5c451;border-radius:999px;padding:4px 10px;display:none}'
    // the recording only: no toasts (the captions tell the beat); the end screen keeps the rank block and the "Won by" line
    + '#toast{visibility:hidden!important}'
    + 'body.reelEnd #endExtra>:not(#hkEnd),body.reelEnd #hkEnd>:not(.hkL.g),body.reelEnd #end .tiles,body.reelEnd #endLinks,body.reelEnd #titleLinks,body.reelEnd #end>.small{display:none!important}'
    + 'body.reelEnd #end .win{font-size:20px}body.reelEnd #hkEnd .hkL.g{font-size:20px}';
  document.head.appendChild(st);
  const mk = id => { const e = document.createElement('div'); e.id = id; document.body.appendChild(e); return e; };
  const cap = mk('reelCap'), big = mk('reelBig'), tag = mk('reelTag');
  const say = (html, top) => { if (R.cap === html) return; R.cap = html; R.capF = R.f; cap.innerHTML = html; cap.style.top = (top || 150) + 'px'; };
  let bigV = '', bigF = 0;
  const paintCap = () => { const k = Math.min(1, (R.f - R.capF) / 6), e = 1 - Math.pow(1 - k, 3); cap.style.opacity = R.cap ? e : 0; cap.style.transform = 'scale(' + (0.86 + 0.14 * e) + ')';
    if (R.big !== bigV) { if (R.big.slice(0, 2) !== bigV.slice(0, 2)) bigF = R.f; bigV = R.big; big.textContent = bigV; }
    const pk = Math.max(0, 1 - (R.f - bigF) / 8); big.style.opacity = bigV ? 1 : 0; big.style.transform = 'scale(' + (1 + 0.22 * pk * pk) + ')';
    tag.style.display = R.tag ? 'block' : 'none'; tag.textContent = R.tag; };
  const joy = (dx, dy) => { const j = G.joy, m = Math.hypot(dx, dy); j.on = m > 0.01; j.id = -1; j.x0 = 74; j.y0 = CH_ - 150; j.dx = dx; j.dy = dy; j.x = j.x0 + dx * 50; j.y = j.y0 + dy * 50; };
  // the camera: a zoom, and the hero held R.off css px below the middle (the core eases the camera 18 % a frame toward the hero:
  // this sets the camera so that after that ease it sits exactly R.off above him (and R.offX to his right), a steady frame with room for the captions)
  G.addMod('view', (p, v) => { const s = S(); if (!R.cam || !s || p !== s.me) return v; const k = v * R.zoom; s.camX = p.x + R.offX / k / 0.82; s.camY = p.y - R.off / k / 0.82; return k; });
  // the floating numbers: one per beat (R.keep), the rest are cleared as they appear
  const trim = () => { const s = S(); if (s && R.keep) s.fx = s.fx.filter(f => f.kind !== 'text' || R.keep(f)); };
  G.on('step', trim);
  // right after the hook's robbery the spill lands under the thief: those coins are nudged clear of him for a moment, so the one number
  // on screen is the robbery's "+N" and not a pickup counter on top of it (the coins stay on the map, none are made or lost)
  G.on('step', () => { const s = S(); if (!s || R.phase !== 'hook' || R.robF < 0 || R.f - R.robF > 24) return; const m = s.me, rr = G.radius(m) + 16;
    for (const c of s.coins) { const d = G.dist(c, m); if (d < rr) { const a = d > 0.01 ? Math.atan2(c.y - m.y, c.x - m.x) : -Math.PI / 2; c.x = m.x + Math.cos(a) * rr; c.y = m.y + Math.sin(a) * rr; } } });
  const actors = new Set();
  // the bots that are not in the shot play on their own but keep off the camera (so no stray robbery breaks the take)
  const guard = (rr) => { const m = me(); for (const p of S().ps) { if (!p.bot || actors.has(p)) continue; const d = G.dist(p, m); if (d < rr) { p.ai.t = S().t + 0.6; p.ai.dx = (p.x - m.x) / (d || 1); p.ai.dy = (p.y - m.y) / (d || 1); } } };
  const at = (p, x, y) => { p.x = Math.max(60, Math.min(3940, x)); p.y = Math.max(60, Math.min(3940, y)); p.vx = p.vy = 0; };
  // at a cut: the bots near the new spot walk in from off the camera, not out of thin air (they are set 900+ away)
  const clear = (c, rr) => { for (const p of S().ps) { if (!p.bot || actors.has(p) || G.dist(p, c) >= rr) continue; let a = Math.atan2(p.y - c.y, p.x - c.x);
      for (let i = 0; i < 16; i++, a += Math.PI / 8) { const x = c.x + Math.cos(a) * rr, y = c.y + Math.sin(a) * rr; if (x > 80 && x < 3920 && y > 80 && y < 3920) { at(p, x, y); break; } } } };
  // coins in the way are moved to the far side of the map (no gold is made or lost; G.total() still equals minted)
  const sweep = (c, rr) => { for (const q of S().coins) if (G.dist(q, c) < rr) { q.x = 4000 - q.x; q.y = 4000 - q.y; if (G.dist(q, c) < rr) { q.x = q.x < 2000 ? q.x + rr * 1.5 : q.x - rr * 1.5; } } };
  const go = ph => { R.phase = ph; R.ph0 = R.f; };
  G.on('bank', (p, amt, gain) => { if (p === me() && R.bankF < 0) { R.bankF = R.f; R.bankGain = gain; R.bankMult = +(p.mult || 1).toFixed(2); } if (p.bot) R.log.push(['bank', R.f, p.name, gain]); });
  G.on('rob', (L, H, take, loss) => { if (L === me() && R.robF < 0) { R.robF = R.f; R.rob = { take, loss, from: H.name }; } R.log.push(['rob', R.f, L.name, H.name, take]); });
  G.on('skill', p => { if (p !== me() || R.skillF >= 0) return; const f = S().fx.slice().reverse().find(f => f.kind === 'text' && f.c === '#cfd8e3'); R.skillF = R.f; R.strike = f ? f.s.replace('-', '−') : ''; });
  G.on('end', (s, res) => { R.endF = R.f; R.res = res; });
  let B1, B2, V;
  // one call a video frame, before the clock runs; returns the extra game steps (the fast-forward) and the clock's speed (slow motion, 0 = a held frame)
  window.reelTick = () => {
    const f = R.f; let k = 0, extra = 0; R.speed = 1;
    if (R.phase === 'hook') { k = f - R.ph0;
      if (k === 0) {
        G.setMap(10); G.rnd.seed(20261203); if (G.setDayGod) G.setDayGod('none'); G.beforePlay = () => true; G.start('perun');
        const s = S(), m = me();
        // the warm-up: the bots play WARM seconds by the real rules; the hero waits in a corner, unseen by them
        at(m, 90, 90); m.inv = 1e9;
        for (let i = 0; i < WARM * 4; i++) { guard(520); G.step(15); }
        m.inv = 0; m.cd = 0; s.fx = [];
        R.warm = { t: +s.t.toFixed(1), scores: s.ps.filter(p => p.bot).map(p => p.name + ' ' + (p.score || 0)) };
        // the hook: a light Perun runs into a heavy carrier, far from both vaults
        const far = [[700, 1300], [3300, 1300], [700, 2700], [3300, 2700], [2000, 2000], [1300, 700], [2700, 3300]].map(([x, y]) => ({ x, y }))
          .sort((a, b) => Math.min(...s.vaults.map(v => G.dist(v, b))) - Math.min(...s.vaults.map(v => G.dist(v, a))))[0];
        at(m, far.x - 120, far.y); const add0 = 14 - m.carry; m.carry = 14; s.minted += add0; m.mult = 1;
        B1 = s.ps[1]; actors.add(B1); at(B1, m.x + 235, m.y - 8); const add1 = 330 - B1.carry; B1.carry = 330; s.minted += add1; B1.mult = 1.9; B1.ai.t = 1e9; B1.ai.dx = -0.25; B1.ai.dy = 0.02; B1.bankT = 0;
        clear(m, 950); sweep(m, 420);
        R.cam = true; R.zoom = 1.45; R.off = 70;
        R.keep = t => t.c === '#ffd36a' && t.s[0] === '+';      // the hook: only the thief's "+N"
        say('<b>14</b> gold vs <b>330</b>'); R.capF = -6;
      }
      if (R.robF >= 0 && R.cap.indexOf('rob') < 0) say('The <b>light</b> rob<br>the <b>heavy</b>');
      if (R.robF >= 0 && f - R.robF < 14) R.speed = 0.5;         // the flash and the coins' flight, at half speed
      joy(R.robF < 0 ? 1 : -0.35, R.robF < 0 ? 0 : -0.75);          // in, then away from the spill (one number on screen)
      if (k === 44) { B1.ai.t = 0; actors.delete(B1); }
      if (k >= 74) go('greed');
    }
    if (R.phase === 'greed') { k = f - R.ph0;
      const s = S(), m = me();
      if (k === 0) {   // a vault ahead; the vaults hold still for this shot (the other one is kept or set across the map, where the bots bank)
        V = s.vaults[0]; const ang = -0.35; V.x = Math.max(400, Math.min(3600, m.x + Math.cos(ang) * 620)); V.y = Math.max(400, Math.min(3600, m.y + Math.sin(ang) * 620)); V.nx = V.ny = null;
        const V2 = s.vaults[1]; V2.nx = V2.ny = null; if (G.dist(V2, V) < 1300) { V2.x = 4000 - V.x; V2.y = 4000 - V.y; } s.vNext = 1e9;
        R.zoom = 1; R.off = 105; R.keep = () => false;
        say('Hold it. <b>Greed</b> grows');
      }
      const d = G.dist(m, V), tx = (V.x - m.x) / (d || 1), ty = (V.y - m.y) / (d || 1);
      if (m.mult < 2.75) { const rr = (d - 300) / 140; let dx = -ty + tx * rr, dy = tx + ty * rr; const n = Math.hypot(dx, dy) || 1; joy(dx / n, dy / n); }
      else { joy(tx, ty); if (R.cap.indexOf('bank') < 0) say('Max greed. <b>Bank it</b>'); }
      R.big = '×' + (m.mult || 1).toFixed(1);
      extra = m.mult < 2.75 ? 16 : (m.bankT < 0.9 && R.bankF < 0 ? 8 : 0);
      R.tag = extra ? ((extra + 2) / 2) + '× SPEED' : '';
      if (R.bankF >= 0) { R.tag = ''; go('bank'); }
    }
    if (R.phase === 'bank') { k = f - R.ph0;
      joy(0, 0); if (k === 0) { R.keep = t => t.c !== '#ff7a7a' && t.s[0] !== '⚔'; R.big = ''; say('<b>+' + R.bankGain + '</b> banked.<br>Tripled.'); }
      if (k >= 56) go('legend');
    }
    if (R.phase === 'legend') { k = f - R.ph0;
      const s = S(), m = me();
      if (k === 0) {   // a heavy rival walks up; Perun strikes him
        const away = { x: m.x - V.x, y: m.y - V.y }, an = Math.hypot(away.x, away.y) || 1; at(m, m.x + away.x / an * 650, m.y + away.y / an * 650);
        if (s.vaults.some(v => G.dist(v, m) < 520)) at(m, 4000 - V.x, V.y);   // off the vaults (a cut)
        B2 = s.ps[2]; actors.add(B2); at(B2, m.x + 400, m.y + 20); const add = 270 - B2.carry; if (add > 0) { B2.carry += add; s.minted += add; } B2.mult = 2.1; B2.ai.t = 1e9; B2.ai.dx = -0.9; B2.ai.dy = -0.05; B2.imm = B2.inv = 0; B2.bankT = 0;
        clear(m, 950); sweep(m, 380);
        m.cd = 0; R.zoom = 1.25; R.off = 70; R.offX = 75; R.keep = t => t.c === '#cfd8e3';   // only the bolt's "−N"
        say('<b>Legends</b> strike<br>the rich');
      }
      const sk = R.skillF;
      if (sk < 0) { joy(0.55, 0); if (G.dist(m, B2) < 205) G.useSkill(m); if (G.dist(m, B2) < 300) R.speed = 0.5; }
      else {
        if (!R.said) { R.said = true; B2.ai.t = 0; actors.delete(B2); say('<b>Perun\'s bolt</b><br>' + (R.strike ? R.strike + ' gold' : '')); }
        joy(-0.6, 0.1);                                              // he steps back: the bolt is the beat, not a robbery
        if (f - sk >= 3 && f - sk < 13) R.speed = 0;                 // a held frame on the bolt
        else if (f - sk < 26) R.speed = 0.5;
        if (f - sk >= 46) go('end');
      }
    }
    if (R.phase === 'end') { k = f - R.ph0;
      const s = S();
      if (k === 0) { joy(0, 0); s.warn = true; s.t = Math.max(s.t, G.ROUND - 0.2); say(''); R.big = ''; }
      if (R.endF >= 0 && f === R.endF) { R.cam = false; R.offX = 0; document.body.classList.add('reelEnd'); }
      if (R.endF >= 0 && f - R.endF === 5) say('One round.<br><b>2½ minutes.</b>', 262);
      if (R.endF >= 0 && f - R.endF >= 74) R.done = true;
    }
    if (S() && !S().over) guard(R.phase === 'greed' ? 820 : 700);
    R.f++; return { extra, speed: R.speed, done: !!R.done };
  };
  // after the clock ran: every CSS animation and transition follows the virtual clock (paused, then seeked)
  const seen = new WeakMap();
  window.reelSync = vt => {
    trim();
    for (const a of document.getAnimations()) {
      if (!seen.has(a)) seen.set(a, vt - 1000 / 60);
      const want = vt - seen.get(a); let end = Infinity; try { end = a.effect.getComputedTiming().endTime; } catch (e) {}
      try { if (want >= end && isFinite(end)) a.finish(); else { a.pause(); a.currentTime = want; } } catch (e) {}
    }
    paintCap();
    const e = document.getElementById('err'); return { err: e && e.offsetParent ? e.textContent : '' };
  };
}

/* ---------------- the backdrop and the end card (1080x1920 or 1080x1080) ---------------- */
// the backdrop behind the game frame: a warm vignette, no text (the safe zones stay clean)
function backdropHTML(W, H) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#0b0804}
#a{position:absolute;inset:0;background:radial-gradient(ellipse 70% 32% at 50% 4%,rgba(245,196,81,.30),rgba(245,196,81,0) 70%),
radial-gradient(ellipse 80% 30% at 50% 100%,rgba(214,140,40,.34),rgba(214,140,40,0) 72%),radial-gradient(ellipse at 50% 50%,#1d150a 0%,#0b0804 75%)}</style></head>
<body><div id="a"></div><script>document.title='ready'</script></body></html>`;
}
function endCardHTML(W, H, logo) {
  const sq = W === H, L = sq ? 340 : 470, top = sq ? 120 : 330;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:I;src:url(file:///usr/share/fonts/opentype/inter/InterDisplay-Black.otf)}
@font-face{font-family:IM;src:url(file:///usr/share/fonts/opentype/inter/InterDisplay-SemiBold.otf)}
html,body{margin:0;width:${W}px;height:${H}px;background:#000;overflow:hidden}
#bg{position:absolute;inset:0;background:radial-gradient(ellipse at 50% ${sq ? 38 : 34}%,rgba(245,196,81,.22),rgba(0,0,0,0) 62%),#000}
#safe{position:absolute;left:0;top:0;width:${W}px;height:${sq ? H : Math.round(H * 0.8)}px}
#logo{mix-blend-mode:screen;position:absolute;left:${(W - L) / 2}px;top:${top}px;width:${L}px;height:${L}px;
  -webkit-mask-image:radial-gradient(circle closest-side,#000 74%,transparent 100%);mask-image:radial-gradient(circle closest-side,#000 74%,transparent 100%)}
#word{position:absolute;left:0;right:0;top:${top + L + (sq ? 10 : 40)}px;text-align:center;font:900 ${sq ? 132 : 168}px/1 I;letter-spacing:.06em;
  background:linear-gradient(#fff0b0,#f5c451 45%,#c98a1c);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 30px rgba(245,196,81,.35))}
#line{position:absolute;left:0;right:0;top:${top + L + (sq ? 170 : 250)}px;text-align:center;font:600 ${sq ? 44 : 52}px/1.2 IM;color:#fff}
#bot{position:absolute;left:50%;transform:translateX(-50%);top:${top + L + (sq ? 250 : 350)}px;font:600 ${sq ? 40 : 46}px/1 IM;color:#000;background:#f5c451;border-radius:999px;padding:${sq ? 20 : 24}px ${sq ? 40 : 48}px;white-space:nowrap}
</style></head><body><div id="bg"></div><div id="safe"><img id="logo" src="${logo}"><div id="word">FLEECE</div><div id="line">Play free in Telegram</div><div id="bot">@HoldorTDBot</div></div>
<script>window.paint=t=>{const e=k=>1-Math.pow(1-Math.max(0,Math.min(1,k)),3);const a=e(t/0.45),b=e((t-0.2)/0.4),c=e((t-0.45)/0.4),d=e((t-0.7)/0.4);
const lg=document.getElementById('logo');lg.style.opacity=a;lg.style.transform='scale('+(0.8+0.2*a)+') rotate('+((1-a)*-20)+'deg)';
const w=document.getElementById('word');w.style.opacity=b;w.style.transform='translateY('+((1-b)*30)+'px)';
document.getElementById('line').style.opacity=c;const bt=document.getElementById('bot');bt.style.opacity=d;bt.style.transform='translateX(-50%) scale('+(0.9+0.1*d+0.02*Math.sin(Math.max(0,t-1.1)*4))+')';};
Promise.all([document.fonts.load('900 10px I'),document.fonts.load('600 10px IM'),document.getElementById('logo').decode()]).then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{document.title='ready'})));</script></body></html>`;
}

async function shoot(b, W, H, html, out) {
  const pg = await b.newPage({ viewport: { width: W, height: H } });
  const file = path.join(TMP, path.basename(out, '.png') + '.html'); fs.writeFileSync(file, html);
  await pg.goto('file://' + file); await pg.waitForFunction(() => document.title === 'ready'); await pg.screenshot({ path: out }); await pg.close();
}
async function renderEndCard(b, W, H, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const pg = await b.newPage({ viewport: { width: W, height: H } });
  const file = path.join(TMP, 'endcard_' + W + 'x' + H + '.html');
  fs.writeFileSync(file, endCardHTML(W, H, 'file://' + LOGO));
  await pg.goto('file://' + file); await pg.waitForFunction(() => document.title === 'ready');
  const n = Math.round(END_S * FPS);
  for (let i = 0; i < n; i++) { await pg.evaluate(t => window.paint(t), i / FPS); await pg.screenshot({ path: path.join(dir, String(i).padStart(5, '0') + '.png') }); }
  await pg.close(); return n;
}

(async () => {
  if (!fs.existsSync(HTML)) throw new Error('build first: python3 src/build_gold.py ' + HTML);
  fs.rmSync(TMP, { recursive: true, force: true }); const GF = path.join(TMP, 'game'); fs.mkdirSync(GF, { recursive: true });
  const b = await chromium.launch({ executablePath: EXE, args: ['--allow-file-access-from-files'] });
  const ctx = await b.newContext({ viewport: { width: CW, height: CH }, deviceScaleFactor: DPR, hasTouch: true, reducedMotion: 'no-preference' });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/telegram|supabase|ERR_FAILED|net::/i.test(m.text())) errs.push(m.text()); });
  await pg.route(/telegram\.org|supabase\.co/, r => r.abort());
  await pg.clock.install({ time: new Date('2026-12-03T12:00:00Z') });
  await pg.addInitScript(pageInit);
  await pg.goto('file://' + HTML); await pg.waitForFunction(() => window.G && G.gamefx && G.menufx);
  await pg.clock.pauseAt(new Date('2026-12-03T12:00:10Z'));
  await pg.evaluate(pageScenario, WARM);
  let vt = 0, n = 0, t30 = 0;
  for (; n < 40 * FPS; n++) {
    const r = await pg.evaluate(() => window.reelTick());
    if (r.extra) await pg.evaluate(x => G.step(x), r.extra);
    // the clock runs one video frame of time (33/34 ms), half of it in slow motion, none on a held frame
    const full = Math.round((n + 1) * 1000 / FPS) - Math.round(n * 1000 / FPS);
    const ms = r.speed === 1 ? full : r.speed === 0 ? 0 : (t30++ % 2 ? 17 : 16);
    vt += ms; if (ms) await pg.clock.runFor(ms);
    const s = await pg.evaluate(v => window.reelSync(v), vt);
    if (s.err) throw new Error('#err: ' + s.err);
    if (n >= SKIP) await pg.screenshot({ path: path.join(GF, String(n - SKIP).padStart(5, '0') + '.png') });
    if (r.done) { n++; break; }
  }
  n -= SKIP;
  const R = await pg.evaluate(() => { const R = window.REEL; const S = G.S; return { warm: R.warm, bankF: R.bankF, bankGain: R.bankGain, bankMult: R.bankMult, robF: R.robF, rob: R.rob, skillF: R.skillF, strike: R.strike, endF: R.endF, res: R.res,
    board: S.ps.slice().sort((a, b) => (b.score || 0) - (a.score || 0)).map(p => (p === S.me ? 'You' : p.name) + ' ' + (p.score || 0)), botBanks: R.log.filter(l => l[0] === 'bank').length,
    total: G.total ? G.total() : 0, minted: S.minted, rank: G.$('eRank').textContent }; });
  console.log('shots', JSON.stringify(R));
  if (errs.length) console.log('page errors', errs);
  if (!R.res || R.res.rank !== 1) console.log('WARN the end screen is not #1:', R.rank);
  await shoot(b, 1080, 1920, backdropHTML(1080, 1920), path.join(TMP, 'bg_v.png'));
  await shoot(b, 1080, 1080, backdropHTML(1080, 1080), path.join(TMP, 'bg_s.png'));
  await renderEndCard(b, 1080, 1920, path.join(TMP, 'end_v'));
  await renderEndCard(b, 1080, 1080, path.join(TMP, 'end_s'));
  await b.close();

  const gameS = n / FPS, total = gameS + END_S - XF;
  const silent = ['-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100'];
  // BT.709 tagged and converted (sRGB screenshots → BT.709 YUV, limited range); one encoder thread, so the same frames give the same
  // bytes (Chromium's own raster can still differ by one level in a few end-card pixels between runs: PSNR > 60 dB, not visible)
  const enc = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-threads', '1', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart'];
  const yuv = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1';
  // vertical: the warm backdrop; the sharp game sits in the safe area; then the end card
  ff(['-framerate', String(FPS), '-i', path.join(GF, '%05d.png'), '-framerate', String(FPS), '-i', path.join(TMP, 'end_v', '%05d.png'), ...silent, '-loop', '1', '-framerate', String(FPS), '-i', path.join(TMP, 'bg_v.png'),
    '-filter_complex',
    `[3:v][0:v]overlay=${GX}:${GY}:shortest=1,${yuv}[g];[1:v]${yuv}[e];[g][e]xfade=transition=fade:duration=${XF}:offset=${(gameS - XF).toFixed(3)}[v]`,
    '-map', '[v]', '-map', '2:a', ...enc, path.join(OUT, 'fleece_reel_v2_1080x1920.mp4')]);
  // square: the whole game frame at full height in the middle, the same backdrop at the sides
  ff(['-framerate', String(FPS), '-i', path.join(GF, '%05d.png'), '-framerate', String(FPS), '-i', path.join(TMP, 'end_s', '%05d.png'), ...silent, '-loop', '1', '-framerate', String(FPS), '-i', path.join(TMP, 'bg_s.png'),
    '-filter_complex',
    `[0:v]scale=-2:1080[fg];[3:v][fg]overlay=(W-w)/2:0:shortest=1,${yuv}[g];[1:v]${yuv}[e];[g][e]xfade=transition=fade:duration=${XF}:offset=${(gameS - XF).toFixed(3)}[v]`,
    '-map', '[v]', '-map', '2:a', ...enc, path.join(OUT, 'fleece_reel_v2_1080x1080.mp4')]);
  // three stills from the vertical cut: the robbery, the bank at ×3, the end screen (taken from the source frames, sRGB, no video round trip)
  const stills = [['rob', R.robF - SKIP + 6], ['bank', R.bankF - SKIP + 8], ['win', R.endF - SKIP + 16]];
  for (const [k, f] of stills) ff(['-i', path.join(TMP, 'bg_v.png'), '-i', path.join(GF, String(f).padStart(5, '0') + '.png'), '-filter_complex', `[0:v][1:v]overlay=${GX}:${GY}`, '-frames:v', '1', path.join(OUT, 'fleece_reel_v2_still_' + k + '_1080x1920.png')]);
  console.log('wrote', ['fleece_reel_v2_1080x1920.mp4', 'fleece_reel_v2_1080x1080.mp4', ...stills.map(s => 'fleece_reel_v2_still_' + s[0] + '_1080x1920.png')].join(', '), '· game', gameS.toFixed(2), 's · total', total.toFixed(2), 's');
})().catch(e => { console.error(e); process.exit(1); });
