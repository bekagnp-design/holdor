// node docs/marketing/fleece/src/render.js : renders the FLEECE brand PNGs into docs/marketing/fleece/
const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--allow-file-access-from-files'] });
  const out = path.join(__dirname, '..'), src = 'file://' + path.join(__dirname, 'brand.html');
  for (const [k, w, h] of [['logo', 1024, 1024], ['avatar', 640, 640], ['tg', 1280, 720], ['botpic', 640, 360], ['sq', 1080, 1080], ['story', 1080, 1920]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(src + '#' + k); await p.waitForFunction(() => document.title === 'done'); await p.waitForTimeout(150);
    await p.locator('#c').screenshot({ path: path.join(out, 'fleece_' + k + '_' + w + 'x' + h + '.png'), omitBackground: k === 'logo' }); await p.close(); }
  await b.close(); })();
