// node tools/perf.mjs <world> "name=js" ... ; GPU time per view as the 10th percentile and median of raw frame timings, so other programs on the card weigh less
import { open } from './harness.mjs';
const [w, ...views] = process.argv.slice(2), { browser, page } = await open({ w });
for (const v of views.length ? views : ['spawn=']) {
  const i = v.indexOf('='), r = await page.evaluate(async (js) => {
    const g = window.game, step = (n) => { for (let i = 0; i < n; i++) g.update(1 / 60); }; step(2); await new Function('g', 'step', `return (async()=>{${js}})()`)(g, step); step(60); const ms = [];
    for (let i = 0; i < 260; i++) { g.update(1 / 60); g.pipe.gpuMs = 0; g.draw(); if (g.pipe.gpuMs) ms.push(g.pipe.gpuMs); if (i % 2) await new Promise((q) => setTimeout(q, 0)); }
    ms.sort((a, b) => a - b); const r = g.pipe.gl.info.render; return { p10: ms[ms.length / 10 | 0], p50: ms[ms.length >> 1], n: ms.length, tris: r.triangles, calls: r.calls, size: g.pipe.internalSize };
  }, v.slice(i + 1)); console.log(`w${w} ${v.slice(0, i).padEnd(10)} gpu p10 ${r.p10?.toFixed(2)} ms, p50 ${r.p50?.toFixed(2)} ms (${r.n} frames), ${(r.tris / 1e6).toFixed(2)}M tris, ${r.calls} calls, ${r.size.join('x')}`);
}
await browser.close();
