// soundlevel.cjs: nobody can listen in the cloud container, so measure. With the dev server
// running, prints what reaches the speaker at 0, 1, 3, 7 and 11 m/s on the trail:
//   all_dBFS       loudness (RMS)
//   over2kHz_dBFS  the part a phone speaker carries well, where the tyre's grit lives
//   peak           must stay under 1 (clipping)
//   crest_dB       peak over RMS: about 12 is a steady hiss, 17 and up crackles
// Usage: node tools/soundlevel.cjs [url]
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto((process.argv[2] || 'http://localhost:5173/') + '?play&frames=3&q=low&friends=', { waitUntil: 'commit' });
  await page.waitForFunction('window.__ready === true', null, { timeout: 180000 });
  const out = await page.evaluate(async () => {
    const s = window.__tf.sound; const ctx = s.ctx; await ctx.resume();
    const an = ctx.createAnalyser(); an.fftSize = 16384; s.out.connect(an);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2000; hp.Q.value = 0.7;
    const an2 = ctx.createAnalyser(); an2.fftSize = 16384; s.out.connect(hp).connect(an2);
    const buf = new Float32Array(16384);
    let peakAll = 0; const rms = (a) => { a.getFloatTimeDomainData(buf); let e = 0; for (const v of buf) { e += v * v; if (a === an) peakAll = Math.max(peakAll, Math.abs(v)); } return 20 * Math.log10(Math.sqrt(e / buf.length) + 1e-9); };
    const res = { state: ctx.state };
    for (const v of [0, 1, 3, 7, 11]) {
      const sim = { v, grounded: true, crashed: false, onTrail: 1, steer: 0, accel: v ? 0.6 : 0, thr: v ? 0.4 : 0 };
      peakAll = 0; const t0 = performance.now(); const all = []; const hi = [];
      while (performance.now() - t0 < 2500) { s.update(sim, 0.016); s.birdTimer = 9; await new Promise((r) => setTimeout(r, 50)); if (performance.now() - t0 > 1000) { all.push(rms(an)); hi.push(rms(an2)); } }
      const avg = (a) => +(10 * Math.log10(a.reduce((x, y) => x + 10 ** (y / 10), 0) / a.length)).toFixed(1);
      res[v + ' m/s'] = { all_dBFS: avg(all), over2kHz_dBFS: avg(hi), peak: +peakAll.toFixed(2), crest_dB: +(20 * Math.log10(peakAll) - avg(all)).toFixed(1) };
    }
    return res;
  });
  console.log(JSON.stringify(out));
  await browser.close();
})();
