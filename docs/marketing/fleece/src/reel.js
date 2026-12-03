// FLEECE reel v2: records the real game (the current build) and cuts a vertical 1080x1920 reel, a 1080x1080 cut and 3 stills.
//   python3 src/build_gold.py /tmp/v10.html
//   GOLD_HTML=/tmp/v10.html node docs/marketing/fleece/src/reel.js
// Deterministic: Playwright's fake clock drives requestAnimationFrame and the timers (30 frames a second, 2 game steps a frame),
// every CSS animation is paused and seeked to the same virtual clock, Math.random and the game's G.rnd are seeded, the map is fixed.
// The game runs its own rules; the script only steers the hero (the core's joystick), places the actors at the start of each
// shot (a cut), keeps the other bots away from the camera, and fast-forwards the greed shot (marked "4× speed" on screen).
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
const END_S = 3.2;                                       // the end card
const XF = 0.4;                                          // the cross-fade into the end card

const ff = args => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

/* ---------------- the page side: the shots ---------------- */
function pageInit() {
  // a seeded Math.random (the effects' looks) so every run draws the same frame
  let s = 0x2f6e2b1; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { localStorage.setItem('hg_tips', '9'); localStorage.setItem('hg_rounds_n', '24'); localStorage.setItem('hg_best', '0');
    localStorage.setItem('hg_profile', JSON.stringify({ name: 'You', country: 'GE' })); localStorage.setItem('hg_sound', '0'); } catch (e) {}
}

function pageScenario() {
  const R = window.REEL = { f: 0, phase: 'hook', ph0: 0, cap: '', capF: 0, tag: '', bankF: -1, bankGain: 0, bankMult: 0, robF: -1, skillF: -1, endF: -1, log: [] };
  const TAU = Math.PI * 2, S = () => G.S, me = () => G.S.me;
  // the caption layer (over the game canvas; text shadows are allowed there)
  const st = document.createElement('style');
  st.textContent = '#reelCap{position:fixed;left:0;right:0;top:160px;z-index:60;pointer-events:none;text-align:center;font:900 31px/1.08 "Inter Display",Inter,system-ui,sans-serif;letter-spacing:-.01em;color:#fff;'
    + 'text-shadow:0 2px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.85),0 0 4px rgba(0,0,0,.9);padding:0 18px;transform-origin:50% 50%}'
    + '#reelCap b{color:#f5c451;font-weight:900}'
    + '#reelTag{position:fixed;left:50%;top:126px;transform:translateX(-50%);z-index:60;pointer-events:none;font:700 13px Inter,system-ui,sans-serif;letter-spacing:.08em;color:#000;background:#f5c451;border-radius:999px;padding:4px 10px;display:none}';
  document.head.appendChild(st);
  const cap = document.createElement('div'); cap.id = 'reelCap'; document.body.appendChild(cap);
  const tag = document.createElement('div'); tag.id = 'reelTag'; document.body.appendChild(tag);
  const say = (html, top) => { if (R.cap === html) return; R.cap = html; R.capF = R.f; cap.innerHTML = html; cap.style.top = (top || 160) + 'px'; };
  const paintCap = () => { const k = Math.min(1, (R.f - R.capF) / 6), e = 1 - Math.pow(1 - k, 3); cap.style.opacity = R.cap ? e : 0; cap.style.transform = 'scale(' + (0.86 + 0.14 * e) + ')';
    tag.style.display = R.tag ? 'block' : 'none'; tag.textContent = R.tag; };
  const joy = (dx, dy) => { const j = G.joy, m = Math.hypot(dx, dy); j.on = m > 0.01; j.id = -1; j.x0 = 74; j.y0 = CH_ - 150; j.dx = dx; j.dy = dy; j.x = j.x0 + dx * 50; j.y = j.y0 + dy * 50; };
  const CH_ = innerHeight;
  const actors = new Set();
  // the bots that are not in the shot roam on their own but keep off the camera (so no stray robbery breaks the take)
  const guard = () => { const m = me(); for (const p of S().ps) { if (!p.bot || actors.has(p)) continue; const d = G.dist(p, m); if (d < 700) { p.ai.t = S().t + 0.6; p.ai.dx = (p.x - m.x) / (d || 1); p.ai.dy = (p.y - m.y) / (d || 1); } } };
  const at = (p, x, y) => { p.x = Math.max(60, Math.min(3940, x)); p.y = Math.max(60, Math.min(3940, y)); p.vx = p.vy = 0; };
  const go = ph => { R.phase = ph; R.ph0 = R.f; };
  G.on('bank', (p, amt, gain) => { if (p === me() && R.bankF < 0) { R.bankF = R.f; R.bankGain = gain; R.bankMult = +(p.mult || 1).toFixed(2); } });
  G.on('rob', (L, H, take) => { if (L === me() && R.robF < 0) R.robF = R.f; R.log.push(['rob', R.f, L.name, H.name, take]); });
  G.on('skill', p => { if (p === me() && R.skillF < 0) R.skillF = R.f; });
  G.on('end', (s, res) => { R.endF = R.f; R.res = res; });
  let B1, B2, V;
  // one call a video frame, before the clock runs 1/30 s; returns the extra game steps (the fast-forward)
  window.reelTick = () => {
    const f = R.f; let k = 0, extra = 0;
    if (R.phase === 'hook') { k = f - R.ph0;
      if (k === 0) {   // a light Perun runs into a heavy carrier
        G.setMap(10); G.rnd.seed(20261203); if (G.setDayGod) G.setDayGod('none'); G.beforePlay = () => true; G.start('perun');
        const s = S(), m = me(); const far = [[700, 1300], [3300, 1300], [700, 2700], [3300, 2700], [2000, 2000]].map(([x, y]) => ({ x, y }))
          .sort((a, b) => Math.min(...s.vaults.map(v => G.dist(v, b))) - Math.min(...s.vaults.map(v => G.dist(v, a))))[0];
        at(m, far.x - 120, far.y); m.carry = 14; s.minted += 14;
        B1 = s.ps[1]; actors.add(B1); at(B1, m.x + 235, m.y - 8); B1.carry = 330; s.minted += 330; B1.mult = 1.9; B1.ai.t = 1e9; B1.ai.dx = -0.25; B1.ai.dy = 0.02;
        for (const p of s.ps) if (p !== m && p !== B1) at(p, p.x < 2000 ? 3700 : 300, p.y);
        s.camX = m.x; s.camY = m.y; s.pairT = {};
        say('The <b>light</b> rob<br>the <b>heavy</b>'); R.capF = -6;
      }
      joy(k < 26 ? 1 : 0.55, k < 26 ? 0 : -0.25);
      if (k === 44) { B1.ai.t = 0; actors.delete(B1); }
      if (k >= 66) go('greed');
    }
    if (R.phase === 'greed') { k = f - R.ph0;
      const s = S(), m = me();
      if (k === 0) {   // a vault off-camera ahead; the vaults hold still for this shot
        V = s.vaults[0]; const ang = -0.35; V.x = Math.max(400, Math.min(3600, m.x + Math.cos(ang) * 720)); V.y = Math.max(400, Math.min(3600, m.y + Math.sin(ang) * 720)); V.nx = V.ny = null;
        const V2 = s.vaults[1]; V2.x = V.x < 2000 ? 3500 : 500; V2.y = V.y < 2000 ? 3500 : 500; V2.nx = V2.ny = null; s.vNext = 1e9;
        say('Hold it.<br><b>Greed</b> grows');
      }
      const d = G.dist(m, V), tx = (V.x - m.x) / (d || 1), ty = (V.y - m.y) / (d || 1);
      if (m.mult < 2.72) { const rr = (d - 330) / 140; let dx = -ty + tx * rr, dy = tx + ty * rr; const n = Math.hypot(dx, dy) || 1; joy(dx / n, dy / n); }
      else { joy(tx, ty); if (R.cap.indexOf('×3') < 0 && m.mult > 2.85) say('<b>×3</b> greed.<br>Now bank it'); }
      extra = d > 250 && R.bankF < 0 ? 6 : 0; R.tag = extra ? '4× SPEED' : '';
      if (R.bankF >= 0) { R.tag = ''; go('bank'); }
    }
    if (R.phase === 'bank') { k = f - R.ph0;
      const m = me(); joy(0, 0); if (k === 1) say('<b>+' + R.bankGain + '</b> banked.<br>Tripled.');
      if (k >= 44) go('legend');
    }
    if (R.phase === 'legend') { k = f - R.ph0;
      const s = S(), m = me();
      if (k === 0) {   // a heavy rival walks to the vault; Perun strikes him
        B2 = s.ps[2]; actors.add(B2); at(B2, m.x + 430, m.y + 30); const add = 270 - B2.carry; if (add > 0) { B2.carry += add; s.minted += add; } B2.mult = 2.1; B2.ai.t = 1e9; B2.ai.dx = -0.9; B2.ai.dy = -0.07; B2.imm = B2.inv = 0;
        m.cd = 0; say('<b>Legends</b> strike<br>the rich');
      }
      joy(k < 60 ? 0.7 : 0.2, 0);
      if (R.skillF < 0 && G.dist(m, B2) < 205) G.useSkill(m);
      if (k === 75) { B2.ai.t = 0; actors.delete(B2); }
      if (k >= 96) go('end');
    }
    if (R.phase === 'end') { k = f - R.ph0;
      const s = S();
      if (k === 0) { joy(0, 0); s.warn = true; s.t = Math.max(s.t, G.ROUND - 0.5); say(''); }
      if (R.endF >= 0 && R.f - R.endF >= 80) R.done = true;
    }
    if (S() && !S().over) guard();
    R.f++; return { extra, done: !!R.done };
  };
  // after the clock ran: every CSS animation and transition follows the virtual clock (paused, then seeked)
  const seen = new WeakMap();
  window.reelSync = vt => {
    for (const a of document.getAnimations()) {
      if (!seen.has(a)) seen.set(a, vt - 1000 / 60);
      const want = vt - seen.get(a); let end = Infinity; try { end = a.effect.getComputedTiming().endTime; } catch (e) {}
      try { if (want >= end && isFinite(end)) a.finish(); else { a.pause(); a.currentTime = want; } } catch (e) {}
    }
    paintCap();
    const e = document.getElementById('err'); return { err: e && e.offsetParent ? e.textContent : '' };
  };
  window.reelSay = say;
}

/* ---------------- the end card (1080x1920 or 1080x1080) ---------------- */
function endCardHTML(W, H, logo) {
  const sq = W === H, L = sq ? 340 : 470, top = sq ? 120 : 330;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:I;src:url(file:///usr/share/fonts/opentype/inter/InterDisplay-Black.otf)}
@font-face{font-family:IM;src:url(file:///usr/share/fonts/opentype/inter/InterDisplay-SemiBold.otf)}
html,body{margin:0;width:${W}px;height:${H}px;background:#000;overflow:hidden}
#bg{position:absolute;inset:0;background:radial-gradient(ellipse at 50% ${sq ? 38 : 34}%,rgba(245,196,81,.22),rgba(0,0,0,0) 62%),#000}
#safe{position:absolute;left:0;top:0;width:${W}px;height:${sq ? H : Math.round(H * 0.8)}px}
#logo{mix-blend-mode:screen;position:absolute;left:${(W - L) / 2}px;top:${top}px;width:${L}px;height:${L}px}
#word{position:absolute;left:0;right:0;top:${top + L + (sq ? 10 : 40)}px;text-align:center;font:900 ${sq ? 132 : 168}px/1 I;letter-spacing:.06em;
  background:linear-gradient(#fff0b0,#f5c451 45%,#c98a1c);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 30px rgba(245,196,81,.35))}
#line{position:absolute;left:0;right:0;top:${top + L + (sq ? 170 : 250)}px;text-align:center;font:600 ${sq ? 44 : 52}px/1.2 IM;color:#fff}
#bot{position:absolute;left:50%;transform:translateX(-50%);top:${top + L + (sq ? 250 : 350)}px;font:600 ${sq ? 40 : 46}px/1 IM;color:#000;background:#f5c451;border-radius:999px;padding:${sq ? 20 : 24}px ${sq ? 40 : 48}px;white-space:nowrap}
</style></head><body><div id="bg"></div><div id="safe"><img id="logo" src="${logo}"><div id="word">FLEECE</div><div id="line">Play free in Telegram</div><div id="bot">@HoldorTDBot</div></div>
<script>window.paint=t=>{const e=k=>1-Math.pow(1-Math.max(0,Math.min(1,k)),3);const a=e(t/0.45),b=e((t-0.2)/0.4),c=e((t-0.45)/0.4),d=e((t-0.7)/0.4);
const lg=document.getElementById('logo');lg.style.opacity=a;lg.style.transform='scale('+(0.8+0.2*a)+') rotate('+((1-a)*-20)+'deg)';
const w=document.getElementById('word');w.style.opacity=b;w.style.transform='translateY('+((1-b)*30)+'px)';
document.getElementById('line').style.opacity=c;const bt=document.getElementById('bot');bt.style.opacity=d;bt.style.transform='translateX(-50%) scale('+(0.9+0.1*d+0.02*Math.sin(Math.max(0,t-1.1)*4))+')';};
document.fonts.load('900 10px I').then(()=>document.fonts.load('600 10px IM')).then(()=>{document.title='ready'});</script></body></html>`;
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
  await pg.evaluate(pageScenario);
  let vt = 0, n = 0;
  for (; n < 40 * FPS; n++) {
    const r = await pg.evaluate(() => window.reelTick());
    if (r.extra) await pg.evaluate(x => G.step(x), r.extra);
    const ms = Math.round((n + 1) * 1000 / FPS) - Math.round(n * 1000 / FPS); vt += ms;
    await pg.clock.runFor(ms);
    const s = await pg.evaluate(v => window.reelSync(v), vt);
    if (s.err) throw new Error('#err: ' + s.err);
    if (n >= SKIP) await pg.screenshot({ path: path.join(GF, String(n - SKIP).padStart(5, '0') + '.png') });
    if (r.done) { n++; break; }
  }
  n -= SKIP;
  const R = await pg.evaluate(() => { const R = window.REEL; return { bankF: R.bankF, bankGain: R.bankGain, bankMult: R.bankMult, robF: R.robF, skillF: R.skillF, endF: R.endF, res: R.res, log: R.log.slice(0, 12),
    total: G.S ? G.total() : 0, minted: G.S ? G.S.minted : 0, rank: G.$('eRank').textContent }; });
  console.log('shots', JSON.stringify(R));
  if (errs.length) console.log('page errors', errs);
  if (!R.res || R.res.rank !== 1) console.log('WARN the end screen is not #1:', R.rank);
  const nEnd = await renderEndCard(b, 1080, 1920, path.join(TMP, 'end_v'));
  await renderEndCard(b, 1080, 1080, path.join(TMP, 'end_s'));
  await b.close();

  const gameS = n / FPS, total = gameS + END_S - XF;
  const silent = ['-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100'];
  const enc = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart'];
  // vertical: a blurred, darkened copy of the game fills the frame; the sharp game sits in the safe area; then the end card
  ff(['-framerate', String(FPS), '-i', path.join(GF, '%05d.png'), '-framerate', String(FPS), '-i', path.join(TMP, 'end_v', '%05d.png'), ...silent,
    '-filter_complex',
    `[0:v]split=2[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:2,eq=brightness=-0.22:saturation=0.8[bg];` +
    `[bg][b]overlay=${GX}:${GY},format=yuv420p,setsar=1[g];[1:v]format=yuv420p,setsar=1[e];[g][e]xfade=transition=fade:duration=${XF}:offset=${(gameS - XF).toFixed(3)}[v]`,
    '-map', '[v]', '-map', '2:a', ...enc, path.join(OUT, 'fleece_reel_v2_1080x1920.mp4')]);
  // square: the whole game frame at full height in the middle, the same blurred fill
  ff(['-framerate', String(FPS), '-i', path.join(GF, '%05d.png'), '-framerate', String(FPS), '-i', path.join(TMP, 'end_s', '%05d.png'), ...silent,
    '-filter_complex',
    `[0:v]split=2[a][b];[a]scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,boxblur=28:2,eq=brightness=-0.22:saturation=0.8[bg];` +
    `[b]scale=-2:1080[fg];[bg][fg]overlay=(W-w)/2:0,format=yuv420p,setsar=1[g];[1:v]format=yuv420p,setsar=1[e];[g][e]xfade=transition=fade:duration=${XF}:offset=${(gameS - XF).toFixed(3)}[v]`,
    '-map', '[v]', '-map', '2:a', ...enc, path.join(OUT, 'fleece_reel_v2_1080x1080.mp4')]);
  // three stills from the vertical cut: the robbery, the bank at ×3, the end screen
  const stills = [['rob', R.robF - SKIP + 4], ['bank', R.bankF - SKIP + 8], ['win', R.endF - SKIP + 40]];
  for (const [k, f] of stills) ff(['-ss', ((f + 0.5) / FPS).toFixed(3), '-i', path.join(OUT, 'fleece_reel_v2_1080x1920.mp4'), '-frames:v', '1', path.join(OUT, 'fleece_reel_v2_still_' + k + '_1080x1920.png')]);
  console.log('wrote', ['fleece_reel_v2_1080x1920.mp4', 'fleece_reel_v2_1080x1080.mp4', ...stills.map(s => 'fleece_reel_v2_still_' + s[0] + '_1080x1920.png')].join(', '), '· game', gameS.toFixed(2), 's · total', total.toFixed(2), 's');
})().catch(e => { console.error(e); process.exit(1); });
