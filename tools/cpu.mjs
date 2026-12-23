// node tools/cpu.mjs <worlds...> : main-thread time per frame, simulation and draw submission apart, walking the route.
import { open } from './harness.mjs';
for (const w of process.argv.slice(2)) { const { browser, page } = await open({ w });
  console.log(w, await page.evaluate(async () => { const g = game, u = [], d = [], V = g.walker.pos.constructor; g.script = () => ({ wish: g.walker.fwd.clone(), run: true });
    for (let i = 0; i < 400; i++) { let t = performance.now(); g.update(1 / 60); let m = performance.now(); g.draw(); let e = performance.now(); if (i > 100) { u.push(m - t); d.push(e - m); } if (i % 5 === 0) await new Promise((r) => setTimeout(r, 4)); }
    const q = (a, p) => a.sort((x, y) => x - y)[a.length * p | 0].toFixed(2); return `update median ${q(u, .5)} p95 ${q(u, .95)} max ${q(u, .999)} ms   draw median ${q(d, .5)} p95 ${q(d, .95)} max ${q(d, .999)} ms`; })); await browser.close(); }
