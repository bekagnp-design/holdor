/* 12_menufx.js — light and motion on the menu and the core pages (the owner, 2026-12-03: "polish every detail: lighting and
   animations on the menu and on every page"). Decor only: every new layer has pointer-events:none and sits behind the content;
   ids, texts, layout boxes and behaviour stay as they are.
   - A living background (#mfxBg, fixed, under the menu screens): warm light pools (a tiny canvas, 10 fps, scaled up), gold dust
     motes (one canvas, 24 fps, ≤ 28 sprites drawn from one pre-rendered gradient; the big soft ones stay in the upper half), a
     static vignette. The core menu screens (#title, #onlineScr, #meScr, #help) drop their own frosted backdrop while it shows,
     and the frozen game canvas #c is hidden under it (G.menufx.on: the draw owner may skip redrawing it).
   - A halo behind the home medallion in the hero's colour: a breathing glow (the main light) + 9 soft CSS rays (a conic
     gradient, masked to fade out, turned by the compositor; a hero change only swaps a colour variable). It is placed on
     resize / scroll / a page or layout change (a ResizeObserver), never by polling. A hero change spins the medallion in with
     a flash (≤ 320 ms). The Online page gets a gold halo.
   - FLEECE gets a slow glint; PLAY / PLAY AGAIN / PLAY ONLINE a light sweep (a pseudo-element) and a press flash.
   - The tab bar: a light that slides to the current tab; the gold Play disc breathes and sends out a pulse ring (pseudo-elements).
   - Pages rise in (220 ms), the Me rows stagger in, Rules captions fade between slides.
   - The end screen: rank and gold pop in; the gold counts up on an aria-hidden overlay (#eGold's own text is the final number at
     once); a top-3 finish throws ≤ 32 small coins in from the sides after the page has risen (~1.2 s, a soft flash, behind the
     text, faded over the rank and the gold).
   - PLAY / PLAY AGAIN: the round opens with a soft gold light that grows from the tapped button (300 ms, compositor only).
   - PLAY itself is the big dominant button (core CSS); the tab bar's disc drops its glow ring wherever it would touch PLAY.
   - It pauses when the page is hidden, a round runs or another sheet covers the menu; prefers-reduced-motion keeps the light
     and stops the motion. Test hooks: G.menufx. */
const G = window.G; if (!G) return;
const $ = id => document.getElementById(id), TAU = Math.PI * 2, D = document.documentElement;
const RMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const still = () => !!RMQ.matches;
const MENU = ['title', 'onlineScr', 'meScr', 'help'];

/* ---------- styles ---------- */
const css = `
@property --mfx-a{syntax:'<color>';inherits:true;initial-value:rgba(245,196,81,.22)}
#mfxBg{position:fixed;inset:0;z-index:9;pointer-events:none;display:none;overflow:hidden;contain:strict;
  background:radial-gradient(130% 95% at 50% 42%,rgba(0,0,0,0) 55%,rgba(0,0,0,.6) 100%),radial-gradient(120% 70% at 50% 0%,rgba(245,196,81,.09),rgba(0,0,0,0) 60%),#030407;--mfx-a:rgba(245,196,81,.22);transition:--mfx-a .45s}
#mfxBg *{pointer-events:none}
html.mfx-on #mfxBg{display:block}
html.mfx-on #title,html.mfx-on #onlineScr,html.mfx-on #meScr,html.mfx-on #help{background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none}
#mfxPools{position:absolute;inset:0;width:100%;height:100%;opacity:.95}
#mfxDust{position:absolute;inset:0;width:100%;height:100%}
#mfxHalo{position:absolute;left:0;top:0;width:0;height:0;display:none;transition:--mfx-a .45s}
#mfxHalo.on{display:block}
#mfxRays{position:absolute;left:50%;top:50%;width:var(--rs,200px);height:var(--rs,200px);margin:calc(var(--rs,200px)/-2) 0 0 calc(var(--rs,200px)/-2);border-radius:50%;
  background:repeating-conic-gradient(from 6deg,rgba(var(--mfx-rgb),0) 0deg,rgba(var(--mfx-rgb),var(--mfx-ra,.11)) 20deg,rgba(var(--mfx-rgb),0) 40deg);
  -webkit-mask-image:radial-gradient(closest-side,#000 36%,rgba(0,0,0,.45) 56%,rgba(0,0,0,0) 76%);mask-image:radial-gradient(closest-side,#000 36%,rgba(0,0,0,.45) 56%,rgba(0,0,0,0) 76%);
  animation:mfxSpin 140s linear infinite;will-change:transform}
#mfxHalo.norays #mfxRays{display:none}
#mfxGlow{position:absolute;left:50%;top:50%;width:var(--gw,100px);height:var(--gh,100px);margin:calc(var(--gh,100px)/-2) 0 0 calc(var(--gw,100px)/-2);border-radius:50%;
  background:radial-gradient(closest-side,var(--mfx-a),rgba(0,0,0,0));animation:mfxBreath 4.8s ease-in-out infinite;will-change:transform,opacity}
#mfxFlash{position:absolute;left:50%;top:50%;width:var(--gw,100px);height:var(--gw,100px);margin:calc(var(--gw,100px)/-2) 0 0 calc(var(--gw,100px)/-2);border-radius:50%;opacity:0;
  background:radial-gradient(closest-side,rgba(255,244,214,.75),rgba(255,214,120,.25) 45%,rgba(0,0,0,0))}
@keyframes mfxSpin{to{transform:rotate(360deg)}}
@keyframes mfxBreath{0%,100%{opacity:.62;transform:scale(.95)}50%{opacity:1;transform:scale(1.05)}}
html.mfx-paused #mfxBg *{animation-play-state:paused}
html.mfx-on #c{visibility:hidden}   /* the opaque light layer covers it: no need to composite the frozen game under the menu */
/* the lit background is warmer than the old flat black: the stage's round buttons and the level pill get a firmer backing */
html.mfx-on #title .arw{background-color:rgba(26,26,30,.84);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.14),0 4px 14px rgba(0,0,0,.35)}
html.mfx-on #hgStLv .cap{background-color:rgba(22,22,26,.78)}
#mfxIris{position:fixed;left:0;top:0;width:10px;height:10px;z-index:9;pointer-events:none;border-radius:50%;opacity:0;display:none;
  background:radial-gradient(closest-side,rgba(255,236,180,.62),rgba(245,196,81,.28) 42%,rgba(245,196,81,0) 72%)}

/* FLEECE: metallic gold with a slow glint */
#title>h1{background-image:linear-gradient(100deg,rgba(255,255,255,0) 42%,rgba(255,250,228,.95) 50%,rgba(255,255,255,0) 58%),linear-gradient(180deg,#fff0b8 0%,#f5c451 42%,#c98a1c 78%,#e8b04a 100%);
  background-size:260% 100%,100% 100%;background-repeat:no-repeat;background-position:100% 0,0 0;animation:mfxGlint 7s ease-in-out 1.2s infinite}
@keyframes mfxGlint{0%{background-position:100% 0,0 0}22%,100%{background-position:0% 0,0 0}}

/* the primary buttons that start a round: a light sweep every few seconds, a flash under the finger */
#play,#again,#onPlay{position:relative;overflow:hidden;isolation:isolate;box-shadow:0 10px 34px rgba(245,180,58,.34),inset 0 1px 0 rgba(255,255,255,.5),inset 0 -2px 0 rgba(150,90,0,.22)}
#play::after,#again::after,#onPlay::after{content:"";position:absolute;top:-30%;bottom:-30%;left:0;width:34%;pointer-events:none;
  background:linear-gradient(100deg,rgba(255,255,255,0),rgba(255,255,255,.55) 50%,rgba(255,255,255,0));transform:translateX(-170%) skewX(-18deg);animation:mfxShine 4.6s cubic-bezier(.45,0,.2,1) 1.4s infinite}
@keyframes mfxShine{0%{transform:translateX(-170%) skewX(-18deg)}26%,100%{transform:translateX(420%) skewX(-18deg)}}
#title .pri,#end .pri,#onlineScr .pri,#help .pri{position:relative}
#title .pri::before,#end .pri::before,#onlineScr .pri::before,#help .pri::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .4s;
  background:radial-gradient(70% 120% at 50% 50%,rgba(255,255,255,.5),rgba(255,255,255,0) 70%)}
#title .pri:active::before,#end .pri:active::before,#onlineScr .pri:active::before,#help .pri:active::before{opacity:1;transition:opacity 0s}

/* the home stage and the picker */
.arw{transition:transform .12s,background-color .2s}.arw:active{transform:scale(.9);background:rgba(245,196,81,.28)}
#gods .god{transition:transform .15s,box-shadow .25s,background-color .25s}
#gods .god::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(90% 70% at 50% 0%,rgba(255,255,255,.07),rgba(255,255,255,0) 70%);transition:opacity .2s}
#gods .god.sel::before{background:radial-gradient(95% 80% at 50% 0%,rgba(255,224,138,.32),rgba(255,224,138,0) 72%)}
#gods .god:active::before{opacity:.6}
#gods .god.sel{box-shadow:inset 0 0 0 2px var(--gold),inset 0 -10px 22px rgba(245,196,81,.10);animation:mfxSel .34s ease-out}   /* inset only: #gods scrolls, so an outer blur is clipped into a box */
#gods .god.sel canvas{animation:mfxPopIc .3s cubic-bezier(.2,.8,.3,1)}   /* no overshoot: the sign never grows past its box */
@keyframes mfxSel{from{box-shadow:inset 0 0 0 2px #fff0b8,inset 0 -10px 30px rgba(245,196,81,.45)}}
@keyframes mfxPopIc{from{transform:scale(.75)}}
.glock{transition:transform .12s}.glock:active{transform:scale(.94)}

/* the tab bar: a light that slides to the current tab, the Play disc breathes and pulses */
#titleLinks::before{content:"";position:absolute;left:0;top:0;width:76px;height:58px;margin-left:-38px;pointer-events:none;opacity:var(--mfx-io,0);
  transform:translateX(var(--mfx-ix,50vw));transition:transform .34s cubic-bezier(.3,1.25,.45,1),opacity .22s;
  background:linear-gradient(90deg,rgba(245,196,81,0),#f5c451,rgba(245,196,81,0)) 50% 0/30px 2px no-repeat,radial-gradient(48% 78% at 50% 0%,rgba(245,196,81,.26),rgba(245,196,81,0) 100%)}
#titleLinks .ib i{transition:transform .22s cubic-bezier(.3,1.4,.5,1)}
#titleLinks .ib.mfx-cur:not(#tabPlay) i{transform:translateY(-1px) scale(1.1)}
#titleLinks .ib.mfx-cur:not(#tabPlay) span{color:var(--gold)}
#titleLinks #tabPlay{animation:none;box-shadow:0 0 0 5px rgba(0,0,0,.85),0 0 24px rgba(245,196,81,.55),inset 0 2px 0 rgba(255,255,255,.6),inset 0 -4px 8px rgba(120,70,0,.45)!important}
#titleLinks #tabPlay::before{content:"";position:absolute;inset:-5px;border-radius:50%;pointer-events:none;box-shadow:0 0 0 2px rgba(245,196,81,.75);opacity:0;animation:mfxRing 2.8s ease-out .6s infinite}
#titleLinks #tabPlay::after{content:"";position:absolute;inset:-12px;border-radius:50%;pointer-events:none;z-index:-1;background:radial-gradient(closest-side,rgba(245,196,81,.5),rgba(245,196,81,0));animation:mfxBreath2 2.8s ease-in-out infinite}
html.mfx-tight #titleLinks #tabPlay::before,html.mfx-tight #titleLinks #tabPlay::after{display:none}
@keyframes mfxRing{0%{transform:scale(1);opacity:.7}55%,100%{transform:scale(1.16);opacity:0}}
@keyframes mfxBreath2{0%,100%{opacity:.45}50%{opacity:1}}

/* pages: rise in; the Me rows stagger; Rules captions fade between slides */
@keyframes mfxRise{from{opacity:.25;transform:translateY(14px)}}
@keyframes mfxFade{from{opacity:.4}}
#onlineScr.on,#meScr.on,#help.on,#end.on{animation:mfxRise .22s cubic-bezier(.2,.8,.2,1)}
#title.on{animation:mfxFade .2s ease-out}
#meList{box-shadow:inset 0 .5px 0 rgba(255,255,255,.10),0 24px 60px rgba(0,0,0,.45)}
#meScr.on #meList>*{animation:mfxRow .26s cubic-bezier(.2,.8,.2,1) backwards}
${[1, 2, 3, 4, 5, 6, 7, 8].map(i => '#meScr.on #meList>:nth-child(' + (i + 1) + '){animation-delay:' + (i * 0.03).toFixed(2) + 's}').join('')}
@keyframes mfxRow{from{opacity:.2;transform:translateX(-10px)}}
#meList>.ib{transition:background-color .25s}#meList>.ib:active{background:rgba(245,196,81,.10)}
#onCv{animation:mfxFloat 5.5s ease-in-out infinite}
@keyframes mfxFloat{0%,100%{transform:translateY(-3px)}50%{transform:translateY(4px)}}
#hCv{box-shadow:inset 0 0 0 .5px rgba(255,255,255,.12),0 0 0 1px rgba(245,196,81,.08),0 18px 60px rgba(245,196,81,.10),var(--sh)}
#hCap.mfx-in{animation:mfxCap .24s cubic-bezier(.2,.8,.2,1)}
@keyframes mfxCap{from{opacity:.15;transform:translateY(6px)}}
#hCv.mfx-in{animation:mfxFade .26s ease-out}
#hDots i.on{background-color:var(--ink);background-clip:content-box;animation:mfxDot .3s cubic-bezier(.2,.8,.3,1)}
@keyframes mfxDot{from{transform:scale(.5)}}

/* the end screen: an ambient light (stronger after a top-3 finish), the numbers pop in, the winner line shimmers */
#end::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:radial-gradient(70% 45% at 50% 30%,rgba(245,196,81,.16),rgba(245,196,81,0) 70%)}
#end.mfx-top::before{background:radial-gradient(80% 55% at 50% 30%,rgba(255,206,96,.30),rgba(245,196,81,0) 72%)}
#mfxBurst{position:fixed;left:0;top:0;width:100%!important;height:100%;z-index:-1;pointer-events:none;display:none;margin:0!important}
#end.on #eRank{animation:mfxPop .34s cubic-bezier(.2,.8,.3,1) backwards}
#end.on #eGold{animation:mfxPop .34s cubic-bezier(.2,.8,.3,1) .06s backwards}
#end.on .tile{animation:mfxRise .3s cubic-bezier(.2,.8,.2,1) backwards}
#end.on .tile:nth-child(2){animation-delay:.04s}#end.on .tile:nth-child(3){animation-delay:.08s}
@keyframes mfxPop{from{opacity:.3;transform:scale(.82)}}
#eGold.mfx-done{animation:mfxThump .32s cubic-bezier(.2,.9,.3,1.5)!important}
@keyframes mfxThump{50%{transform:scale(1.05)}}
#eGold{position:relative}
#eGold.mfx-counting{color:transparent}#eGold.mfx-counting>small{color:var(--gold)}
#eGold.mfx-counting::after{content:attr(data-mfx-v);position:absolute;left:var(--cx,0);top:var(--cy,0);width:var(--cw,auto);height:var(--ch,auto);line-height:var(--ch,1);text-align:center;color:var(--gold);pointer-events:none;white-space:nowrap}
#end .win .nb{display:inline-block;animation:mfxWin 3.2s ease-in-out .6s infinite}
@keyframes mfxWin{0%,60%,100%{filter:none}30%{filter:brightness(1.4) drop-shadow(0 0 6px rgba(245,196,81,.55))}}

/* reduced motion: the light stays, the motion stops */
@media (prefers-reduced-motion:reduce){
  #mfxRays,#mfxGlow,#title>h1,#play::after,#again::after,#onPlay::after,#titleLinks #tabPlay::before,#titleLinks #tabPlay::after,#onCv,#end .win .nb,
  #onlineScr.on,#meScr.on,#help.on,#end.on,#title.on,#meScr.on #meList>*,#hCap.mfx-in,#hCv.mfx-in,#hDots i.on,#end.on #eRank,#end.on #eGold,#end.on .tile,#eGold.mfx-done,#gods .god.sel,#gods .god.sel canvas{animation:none!important}
  #titleLinks::before,#titleLinks .ib i{transition:none}
  #play::after,#again::after,#onPlay::after,#titleLinks #tabPlay::before{display:none}
}
`;
const st = document.createElement('style'); st.id = 'mfxCss'; st.textContent = css; document.head.appendChild(st);

/* ---------- the background layer ---------- */
const bg = document.createElement('div'); bg.id = 'mfxBg'; bg.setAttribute('aria-hidden', 'true');
bg.innerHTML = '<canvas id="mfxPools"></canvas><div id="mfxHalo"><div id="mfxRays"></div><div id="mfxGlow"></div><div id="mfxFlash"></div></div><canvas id="mfxDust"></canvas>';
document.body.insertBefore(bg, document.body.firstChild);
const pc = $('mfxPools'), dc = $('mfxDust'), halo = $('mfxHalo'), flash = $('mfxFlash');
const iris = document.createElement('div'); iris.id = 'mfxIris'; iris.setAttribute('aria-hidden', 'true'); document.body.appendChild(iris);
const px = pc.getContext('2d'), dx = dc.getContext('2d');

/* the hero's colour, a little lifted toward gold so dark enamels still give light */
const rgbOf = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); if (!m) return [245, 196, 81]; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const lift = (c, k) => c.map((v, i) => Math.round(v + ([255, 224, 138][i] - v) * k));
let heroRGB = [245, 196, 81];
let heroKey = '';
const setHeroColour = () => { const g = G.GODS && G.GODS[G.god]; heroRGB = lift(rgbOf(g && g.c), 0.2); const k = heroRGB.join(','); if (k === heroKey) return; heroKey = k;
  bg.style.setProperty('--mfx-a', 'rgba(' + k + ',.30)'); haloTint(); };

/* one soft dot, drawn once */
const spr = document.createElement('canvas'); spr.width = spr.height = 32;
{ const c = spr.getContext('2d'), g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,246,214,1)'); g.addColorStop(0.25, 'rgba(255,214,120,.75)'); g.addColorStop(1, 'rgba(245,170,60,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); }

/* ---------- sizes ---------- */
let VW = 0, VH = 0, DQ = 1, motes = [];
const rnd = (a, b) => a + Math.random() * (b - a);
/* the big soft motes (bokeh) only live in the upper half, away from the picker and PLAY; they rise and fade out there */
const newMote = (y) => { const big = Math.random() < 0.14; return { x: rnd(0, VW), y: big ? rnd(VH * 0.1, VH * 0.5) : (y == null ? rnd(-10, VH + 10) : y), r: big ? rnd(4, 6.5) : rnd(1.2, 2.8), vy: rnd(5, 15), ax: rnd(4, 14), sw: rnd(0.2, 0.6), tw: rnd(0.6, 1.8), ph: rnd(0, TAU), a: rnd(0.25, 0.75) }; };
function size() {
  VW = window.innerWidth || 1; VH = window.innerHeight || 1; DQ = 1;   // soft dots: one pixel per CSS pixel is enough
  dc.width = Math.round(VW * DQ); dc.height = Math.round(VH * DQ);
  pc.width = Math.max(16, Math.round(VW / 6)); pc.height = Math.max(16, Math.round(VH / 6));
  const n = Math.max(14, Math.min(28, Math.round(VW * VH / 12000)));
  while (motes.length < n) motes.push(newMote()); motes.length = n;
  for (const m of motes) if (m.x > VW) m.x = rnd(0, VW);
}

/* ---------- drawing (cheap: a 1/6-scale pools canvas, sprite motes) ---------- */
function drawPools(t) {
  const w = pc.width, h = pc.height, s = Math.sin; px.setTransform(1, 0, 0, 1, 0, 0); px.clearRect(0, 0, w, h);
  const blob = (x, y, r, rgb, a) => { const g = px.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(0.5, 'rgba(' + rgb + ',' + (a * 0.35).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); px.fillStyle = g; px.fillRect(0, 0, w, h); };
  const m = Math.max(w, h);
  blob(w * (0.22 + 0.14 * s(t * 0.05)), h * (0.2 + 0.08 * s(t * 0.037 + 1)), m * 0.62, '245,176,64', 0.22);
  blob(w * (0.8 + 0.12 * s(t * 0.043 + 2)), h * (0.46 + 0.1 * s(t * 0.031)), m * 0.5, heroRGB.join(','), 0.17);
  blob(w * (0.42 + 0.16 * s(t * 0.029 + 4)), h * (0.95 + 0.04 * s(t * 0.05)), m * 0.6, '60,96,190', 0.12);
}
function drawDust(t, dt) {
  const c = dx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, dc.width, dc.height); c.setTransform(DQ, 0, 0, DQ, 0, 0); c.globalCompositeOperation = 'lighter';
  for (const m of motes) {
    const big = m.r > 3.5;
    if (dt) { m.y -= m.vy * dt; m.x += Math.sin(t * m.sw + m.ph) * m.ax * dt; if (m.y < -12 || (big && m.y < VH * 0.04)) Object.assign(m, newMote(VH + 10)); }
    const a = m.a * (0.55 + 0.45 * Math.sin(t * m.tw + m.ph)) * (big ? 0.22 * Math.max(0, Math.min(1, (VH * 0.5 - m.y) / (VH * 0.12), (m.y - VH * 0.04) / (VH * 0.08))) : 1); if (a <= 0.02) continue;
    const z = m.r * 6; c.globalAlpha = a; c.drawImage(spr, m.x - z / 2, m.y - z / 2, z, z);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
/* the rays are CSS (a conic gradient in --mfx-rgb): a hero change only swaps the colour, nothing is painted by script */
let haloGold = false;
function haloTint() { const k = haloGold ? '245,196,81' : heroRGB.join(','); halo.style.setProperty('--mfx-rgb', k); halo.style.setProperty('--mfx-a', haloGold ? 'rgba(245,196,81,.26)' : 'rgba(' + k + ',.34)'); }

/* ---------- state: which page shows, is the layer on, is it covered ---------- */
const isOn = id => { const e = $(id); return !!e && e.classList.contains('on'); };
const menuScreen = () => MENU.find(isOn) || null;
const covered = () => !!document.querySelector('.scr.on:not(#title):not(#onlineScr):not(#meScr):not(#help)');
const layerOn = () => !!menuScreen() && !isOn('hud');
const running = () => layerOn() && !covered() && !document.hidden;
let raf = 0, last = 0, lastPools = 0, t0 = performance.now(), frames = 0;

function placeHalo() {
  const scr = menuScreen(); let el = null, rays = true, gold = false;
  if (scr === 'title') el = $('stCv'); else if (scr === 'onlineScr') { el = $('onCv'); gold = true; } else if (scr === 'help') { el = $('hCv'); rays = false; gold = true; }
  const r = el && el.offsetParent ? el.getBoundingClientRect() : null;
  if (!r || r.width < 4) { halo.classList.toggle('on', false); return; }
  halo.classList.toggle('on', true); halo.classList.toggle('norays', !rays);
  halo.style.transform = 'translate(' + Math.round(r.left + r.width / 2) + 'px,' + Math.round(r.top + r.height / 2) + 'px)';
  const d = Math.min(r.width, r.height);
  if (rays) { halo.style.setProperty('--gw', Math.round(d * 1.7) + 'px'); halo.style.setProperty('--gh', Math.round(d * 1.7) + 'px'); halo.style.setProperty('--rs', Math.round(d * 2.3) + 'px'); }
  else { halo.style.setProperty('--gw', Math.round(r.width * 1.35) + 'px'); halo.style.setProperty('--gh', Math.round(r.height * 1.6) + 'px'); }
  if (gold !== haloGold) { haloGold = gold; haloTint(); }
  tight();
}
/* the tab bar's disc rises 30 px over the page: where its glow would touch PLAY (a very short window), the glow ring stays off */
function tight() { const p = $('play'), t = $('tabPlay'); let on = false;
  if (p && t && p.offsetParent && t.offsetParent && isOn('title')) { const a = p.getBoundingClientRect(), b = t.getBoundingClientRect(); on = a.bottom > b.top - 14 && a.right > b.left - 14 && a.left < b.right + 14; }
  D.classList.toggle('mfx-tight', on); }
/* the halo follows the medallion: placed in a frame after a resize, a scroll, a page change or a layout change — no polling */
let haloQ = 0; const queueHalo = () => { if (!haloQ) haloQ = requestAnimationFrame(() => { haloQ = 0; if (layerOn()) placeHalo(); }); };
const ro = window.ResizeObserver ? new ResizeObserver(queueHalo) : null, watched = new WeakSet();
function watchKids() { if (!ro) return; for (const id of MENU) { const e = $(id); if (!e) continue; for (const k of [e, ...e.children]) if (!watched.has(k)) { watched.add(k); ro.observe(k); } } }
function loop(now) {
  raf = 0; if (!running()) return; raf = requestAnimationFrame(loop);
  if (still()) return;   // reduced motion: the frame drawn by sync() stays
  if (now - last < 40) return;   // 24 fps is plenty for slow dust
  const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now; const t = (now - t0) / 1000;
  drawDust(t, dt); frames++;
  if (now - lastPools > 100) { lastPools = now; drawPools(t); }
}
let syncQ = 0, wasOn = false;
function sync() {
  syncQ = 0; const on = layerOn(); clsOn = on; D.classList.toggle('mfx-on', on); D.classList.toggle('mfx-paused', on && covered());
  if (on && !wasOn) { setHeroColour(); const t = (performance.now() - t0) / 1000; drawPools(t); drawDust(t, 0); }
  if (on) { watchKids(); placeHalo(); }
  wasOn = on; tabLight();
  if (running() && !raf) { last = 0; raf = requestAnimationFrame(loop); }
}
const kick = () => { if (!syncQ) syncQ = requestAnimationFrame(sync); };

/* ---------- the tab bar's light ---------- */
let lastTab = null;
function curTab() {
  if (isOn('hud')) return null;
  const tabFor = { onlineScr: 'tabOnline', hgOn: 'tabOnline', meScr: 'tabMe', hgProf: 'tabMe', lgLadder: 'tabMe', help: 'tabMe', hgBoard: 'hgTitleBoard', hgChat: 'hgChatBtn' };
  const top = [...document.querySelectorAll('.scr.on')].filter(e => e.id !== 'title').pop();
  if (!top) return isOn('title') ? 'tabPlay' : null;
  return tabFor[top.id] || (top.id === lastScr ? lastTab : null);   // a module page opened by a tab keeps that tab lit
}
function tabLight() {
  const tb = $('titleLinks'); if (!tb) return; const id = curTab(), b = id && $(id);
  for (const e of tb.querySelectorAll('.mfx-cur')) if (e !== b) e.classList.remove('mfx-cur');
  if (!b || b.parentNode !== tb || id === 'tabPlay') { tb.style.setProperty('--mfx-io', '0'); if (b && b.parentNode === tb) b.classList.toggle('mfx-cur', true); return; }
  const r = b.getBoundingClientRect(), rt = tb.getBoundingClientRect(); if (!r.width) return;
  b.classList.toggle('mfx-cur', true); tb.style.setProperty('--mfx-ix', Math.round(r.left + r.width / 2 - rt.left) + 'px'); tb.style.setProperty('--mfx-io', '1');
}
let lastScr = null;   // the page a tab tap opened (the first new .scr.on after the tap)
document.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('#titleLinks>button'); if (!b) return; lastTab = b.id; lastScr = null;
  const before = new Set([...document.querySelectorAll('.scr.on')]); setTimeout(() => { const n = [...document.querySelectorAll('.scr.on')].find(x => !before.has(x) && x.id !== 'title'); lastScr = n ? n.id : null; kick(); }, 0); }, true);

/* ---------- a hero change: the medallion spins in with a flash ---------- */
let lastGod = G.god;
function heroChanged() {
  const g = G.god; if (g === lastGod) return; const cards = [...document.querySelectorAll('#gods .god')].map(b => b.dataset.god);
  const i0 = cards.indexOf(lastGod), i1 = cards.indexOf(g); let d = i1 >= i0 ? 1 : -1; if (i0 === 0 && i1 === cards.length - 1) d = -1; if (i1 === 0 && i0 === cards.length - 1) d = 1;
  lastGod = g; setHeroColour();   // a colour variable only: no paint by script, no layout read
  if (still() || !isOn('title')) return;
  const ease = 'cubic-bezier(.2,.8,.2,1)', spin = [{ transform: 'rotate(' + (-d * 32) + 'deg) scale(.84)', opacity: 0.5 }, { transform: 'none', opacity: 1 }];
  for (const el of [$('stCv'), $('hgStFx')]) if (el && el.animate) try { el.animate(spin, { duration: 300, easing: ease }); } catch (e) {}
  for (const el of [$('stName'), $('gdesc')]) if (el && el.animate) try { el.animate([{ opacity: 0.2, transform: 'translateX(' + d * 10 + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' }); } catch (e) {}
  if (flash.animate) try { flash.animate([{ opacity: 0.95, transform: 'scale(.7)' }, { opacity: 0, transform: 'scale(1.25)' }], { duration: 420, easing: 'ease-out' }); } catch (e) {}
}
{ const nm = $('stName'); if (nm) new MutationObserver(heroChanged).observe(nm, { childList: true, characterData: true, subtree: true }); }

/* ---------- Rules: the caption and the picture fade between slides ---------- */
{ const cap = $('hCap'), hc = $('hCv'); let prev = cap ? cap.textContent : '';
  if (cap) new MutationObserver(() => { if (cap.textContent === prev) return; prev = cap.textContent; if (still()) return;
    for (const el of [cap, hc]) { if (!el) continue; el.classList.remove('mfx-in'); void el.offsetWidth; el.classList.add('mfx-in'); } }).observe(cap, { childList: true, characterData: true, subtree: true });
  for (const el of [cap, hc]) if (el) el.addEventListener('animationend', () => el.classList.remove('mfx-in')); }

/* ---------- the end screen: the gold counts up; a top-3 finish bursts coins behind the text ---------- */
const endEl = $('end'), bc = document.createElement('canvas'); bc.id = 'mfxBurst'; bc.setAttribute('aria-hidden', 'true');
if (endEl) endEl.insertBefore(bc, $('eLines') || null);
const coinSpr = document.createElement('canvas'); coinSpr.width = coinSpr.height = 40;
{ const c = coinSpr.getContext('2d'), g = c.createRadialGradient(15, 13, 2, 20, 20, 19); g.addColorStop(0, '#fff3c4'); g.addColorStop(0.45, '#f5c451'); g.addColorStop(1, '#a8700f');
  c.fillStyle = g; c.beginPath(); c.arc(20, 20, 18, 0, TAU); c.fill(); c.strokeStyle = 'rgba(120,72,0,.7)'; c.lineWidth = 2; c.beginPath(); c.arc(20, 20, 12.5, 0, TAU); c.stroke(); }
let burst = null, bRaf = 0, bursts = 0, bLast = 0, bTimer = 0;
/* coins come in from both sides, arc up and fall away; over the rank and the gold they all but vanish (the player reads those) */
function startBurst(rank) {
  bTimer = 0; if (!endEl || !bc.getContext || !endEl.classList.contains('on') || document.hidden) return;
  const q = Math.min(1.5, window.devicePixelRatio || 1), w = window.innerWidth, h = window.innerHeight;
  bc.width = Math.round(w * q); bc.height = Math.round(h * q); bc.style.display = 'block';
  const box = id => { const e = $(id), r = e && e.offsetParent ? e.getBoundingClientRect() : null; return r && r.width ? [r.left - 10, r.top - 8, r.right + 10, r.bottom + 8] : null; };
  const avoid = [box('eRank'), box('eGold')].filter(Boolean), er = avoid[0];
  const ox = er ? (er[0] + er[2]) / 2 : w / 2, oy = er ? (er[1] + er[3]) / 2 : h * 0.35, k = Math.min(1.15, Math.max(0.7, h / 800));
  const n = rank === 1 ? 32 : 24, ps = [];
  for (let i = 0; i < n; i++) { const side = i % 2 ? -1 : 1, coin = Math.random() < 0.75;
    ps.push({ x: side < 0 ? rnd(-14, 4) : w + rnd(-4, 14), y: oy + rnd(-30, 90) * k, vx: -side * rnd(150, 380) * k * Math.min(1.3, w / 400), vy: -rnd(260, 560) * k,
      s: coin ? rnd(5, 8.5) : rnd(2, 3.5), coin, f: rnd(5, 12), ph: rnd(0, TAU), life: rnd(0.85, 1.2), d: rnd(0, 0.18) }); }
  burst = { ps, avoid, ox, oy, q, w, h, t0: performance.now(), rank }; bursts++; bLast = 0;
  if (!bRaf) bRaf = requestAnimationFrame(burstFrame);
}
function stopBurst() { if (bTimer) clearTimeout(bTimer); bTimer = 0; burst = null; if (bRaf) cancelAnimationFrame(bRaf); bRaf = 0; bc.style.display = 'none'; const c = bc.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, bc.width, bc.height); }
const inBox = (x, y, bs) => { for (const r of bs) if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true; return false; };
function burstFrame(now) {
  bRaf = 0; if (!burst || !endEl.classList.contains('on') || document.hidden) { stopBurst(); return; }
  const b = burst, t = Math.max(0, (now - b.t0) / 1000), dt = Math.min(0.05, (now - (bLast || now)) / 1000); bLast = now;
  if (t > 1.4) { stopBurst(); return; }
  bRaf = requestAnimationFrame(burstFrame);
  const c = bc.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, bc.width, bc.height); c.setTransform(b.q, 0, 0, b.q, 0, 0);
  if (t < 0.45) { const u = t / 0.45, z = 90 + u * 170; c.globalCompositeOperation = 'lighter'; c.globalAlpha = (1 - u) * (1 - u) * 0.5; c.drawImage(spr, b.ox - z, b.oy - z * 0.7, z * 2, z * 1.4); c.globalCompositeOperation = 'source-over'; }
  for (const p of b.ps) {
    const tp = t - p.d; if (tp < 0) continue;
    p.vy += 980 * dt; p.vx *= 1 - 0.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    let a = Math.max(0, Math.min(1, tp / 0.08, (p.life - tp) / 0.3)); if (inBox(p.x, p.y, b.avoid)) a *= 0.12; if (a <= 0.02) continue; c.globalAlpha = a;
    if (p.coin) { const sx = Math.abs(Math.cos(tp * p.f + p.ph)) * 0.9 + 0.1; c.drawImage(coinSpr, p.x - p.s * sx, p.y - p.s, p.s * 2 * sx, p.s * 2); }
    else { c.globalCompositeOperation = 'lighter'; c.drawImage(spr, p.x - p.s * 1.5, p.y - p.s * 1.5, p.s * 3, p.s * 3); c.globalCompositeOperation = 'source-over'; }
  }
  c.globalAlpha = 1;
}
/* the gold counts up on an overlay (#eGold::after, aria-hidden by nature); #eGold's own text is the final number all along */
let countTok = 0;
function countUp() {
  const el = $('eGold'); if (!el) return; const tok = ++countTok; el.classList.remove('mfx-counting', 'mfx-done');
  const tn = [...el.childNodes].filter(n => n.nodeType === 3 && /\d/.test(n.nodeValue)).pop(); if (!tn || still()) return;
  const m = /(\d+)/.exec(tn.nodeValue), target = m ? +m[1] : 0; if (!target) return;
  el.classList.add('mfx-counting'); el.setAttribute('data-mfx-v', '0');   // the digits hide at once; the overlay is placed in the next frame
  requestAnimationFrame(() => {
    if (tok !== countTok || !tn.isConnected || !el.offsetWidth) { el.classList.remove('mfx-counting'); return; }
    const rg = document.createRange(); rg.setStart(tn, m.index); rg.setEnd(tn, m.index + m[1].length);
    const rr = rg.getBoundingClientRect(), er = el.getBoundingClientRect(), sc = er.width / el.offsetWidth || 1;   // local units (the pop-in scales #eGold)
    el.style.setProperty('--cx', ((rr.left - er.left) / sc).toFixed(1) + 'px'); el.style.setProperty('--cy', ((rr.top - er.top) / sc).toFixed(1) + 'px');
    el.style.setProperty('--cw', (rr.width / sc).toFixed(1) + 'px'); el.style.setProperty('--ch', (rr.height / sc).toFixed(1) + 'px');
    const T = Math.min(700, 380 + target), s0 = performance.now();
    const f = now => { if (tok !== countTok || !tn.isConnected) { el.classList.remove('mfx-counting'); return; }
      const u = Math.max(0, Math.min(1, (now - s0) / T)); el.setAttribute('data-mfx-v', String(Math.round(target * (1 - Math.pow(1 - u, 3)))));
      if (u < 1) requestAnimationFrame(f); else { el.classList.remove('mfx-counting'); void el.offsetWidth; el.classList.add('mfx-done'); } };
    requestAnimationFrame(f);
  });
}
if (endEl) {
  G.on('end', (S, res) => {
    const top = !!res && res.rank >= 1 && res.rank <= 3; endEl.classList.toggle('mfx-top', top);
    countUp(); stopBurst();
    if (top && !still()) bTimer = setTimeout(() => startBurst(res.rank), 240);   // after the page's rise: measured on still boxes
  });
  $('eGold') && $('eGold').addEventListener('animationend', e => { if (e.animationName === 'mfxThump') $('eGold').classList.remove('mfx-done'); });
}

/* ---------- the round opens with a soft gold light from the tapped button ---------- */
let priRect = null, priAt = 0;
document.addEventListener('pointerdown', e => { const b = e.target && e.target.closest && e.target.closest('#play,#again,#onPlay,#tabPlay'); if (!b) return; const r = b.getBoundingClientRect(); priRect = [r.left + r.width / 2, r.top + r.height / 2]; priAt = performance.now(); }, true);
function irisOpen() {
  if (still() || !iris.animate || document.hidden) return;
  const w = window.innerWidth, h = window.innerHeight, fresh = priRect && performance.now() - priAt < 2500, x = fresh ? priRect[0] : w / 2, y = fresh ? priRect[1] : h / 2;
  const R = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) * 1.15; priRect = null;
  iris.style.cssText = 'display:block;width:' + Math.round(R * 2) + 'px;height:' + Math.round(R * 2) + 'px;left:' + Math.round(x - R) + 'px;top:' + Math.round(y - R) + 'px';
  try { const an = iris.animate([{ transform: 'scale(.12)', opacity: 1 }, { transform: 'scale(.7)', opacity: 0.75, offset: 0.45 }, { transform: 'scale(1)', opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.2,.7,.3,1)' });
    an.onfinish = an.oncancel = () => { iris.style.display = 'none'; }; } catch (e) { iris.style.display = 'none'; }
}

/* ---------- wiring ---------- */
size(); setHeroColour();
window.addEventListener('resize', () => { size(); kick(); if (layerOn()) { const t = (performance.now() - t0) / 1000; drawPools(t); drawDust(t, 0); } });
document.addEventListener('visibilitychange', kick);
try { RMQ.addEventListener && RMQ.addEventListener('change', kick); } catch (e) {}
/* a page change: the layer's class flips in the same task (so #c is never hidden in a round, nor shown under the menu), the rest
   waits for the next frame; a round that starts from the menu opens with the light from the tapped button */
let clsOn = D.classList.contains('mfx-on');
try { new MutationObserver(() => { const on = layerOn(); if (on !== clsOn) { clsOn = on; D.classList.toggle('mfx-on', on); if (!on && isOn('hud')) irisOpen(); } kick(); })
  .observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true }); } catch (e) {}
for (const id of MENU) { const e = $(id); if (e) e.addEventListener('scroll', queueHalo, { passive: true }); }
window.addEventListener('load', () => { setTimeout(kick, 0); setTimeout(kick, 400); });
sync();

G.menufx = {
  get on() { return D.classList.contains('mfx-on'); }, get running() { return !!raf; }, get frames() { return frames; }, get bursting() { return !!burst; }, get bursts() { return bursts; },
  get tight() { return D.classList.contains('mfx-tight'); }, still, curTab, motes: () => motes.length, sync
};
