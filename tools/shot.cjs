// Headless screenshot helper (software GL):
//   node tools/shot.cjs <url> <out.png> [waitMs] [width] [height] [jsToEval]
const { chromium } = require('playwright');
(async () => {
  const [url, out, wait = '1500', w = '1280', h = '720', evalJs = ''] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  page.on('console', (m) => console.log('[console]', m.type(), m.text().slice(0, 600)));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true', null, { timeout: 180000 }).catch(() => console.log('ready timeout'));
  if (evalJs) console.log('[eval]', JSON.stringify(await page.evaluate(evalJs)));
  await page.waitForTimeout(+wait);
  await page.screenshot({ path: out });
  await browser.close();
})();
