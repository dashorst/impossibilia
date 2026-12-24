// node tools/switch.mjs : plays the real-time build, goes through all ten worlds with the number keys and prints how long each switch took, how long the page stood still in one go meanwhile, and the longest frames once the place was there.
import { open, BASE } from './harness.mjs';
const { browser, page, errors } = await open({ w: 1 }); await page.goto(`${BASE}?fresh&w=0`); await page.waitForFunction(() => window.game?.ready); await page.waitForTimeout(3000);
await page.evaluate(() => { window.F = []; let l = performance.now(); const f = (t) => { F.push([t, t - l, !!window.game?.ready && !window.game.leaving]); l = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
for (const k of '1234567890') {
  await page.evaluate(() => { F.length = 0; }); await page.keyboard.press(`Digit${k}`); await page.waitForTimeout(1500); await page.keyboard.down('KeyW'); await page.waitForTimeout(8500); await page.keyboard.up('KeyW');
  const r = await page.evaluate(() => { const off = F.findIndex((f) => !f[2]), i = off < 0 ? 0 : off + F.slice(off).findIndex((f) => f[2]), after = F.slice(i + 2).map((f) => f[1]), took = off < 0 ? 0 : F[i][0] - F[off][0]; return { freeze: Math.max(0, ...F.slice(Math.max(0, off), i + 1).map((f) => f[1])), took, after: after.slice().sort((a, b) => b - a).slice(0, 6), slow: after.filter((x) => x > 25).length, n: after.length }; });
  console.log(k, `took ${(r.took / 1000).toFixed(1)} s, at most ${r.freeze.toFixed(0)} ms in one go, then ${r.slow} of ${r.n} frames over 25 ms, longest ${r.after.map((x) => x.toFixed(0)).join(' ')}`);
}
if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 4).join('\n')); await browser.close();
