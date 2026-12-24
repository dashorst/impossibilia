// node tools/switch.mjs : plays the real-time build, goes through all ten worlds with the number keys and prints how long each switch froze the picture and the longest frames after it.
import { open, BASE } from './harness.mjs';
const { browser, page, errors } = await open({ w: 1 }); await page.goto(`${BASE}?fresh&w=0`); await page.waitForFunction(() => window.game?.ready); await page.waitForTimeout(3000);
await page.evaluate(() => { window.F = []; let l = performance.now(); const f = (t) => { F.push([t, t - l]); l = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
for (const k of '1234567890') {
  await page.evaluate(() => { F.length = 0; }); await page.keyboard.press(`Digit${k}`); await page.waitForTimeout(1500); await page.keyboard.down('KeyW'); await page.waitForTimeout(8500); await page.keyboard.up('KeyW');
  const r = await page.evaluate(() => { const i = F.reduce((b, f, j) => (f[1] > F[b][1] ? j : b), 0), after = F.slice(i + 1).map((f) => f[1]); return { freeze: F[i][1], after: after.slice().sort((a, b) => b - a).slice(0, 6), slow: after.filter((x) => x > 25).length, n: after.length }; });
  console.log(k, `freeze ${r.freeze.toFixed(0)} ms, then ${r.slow} of ${r.n} frames over 25 ms, longest ${r.after.map((x) => x.toFixed(0)).join(' ')}`);
}
if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 4).join('\n')); await browser.close();
