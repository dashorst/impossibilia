// node tools/profile.mjs <world> : self time per function while the world is built.
import { open } from './harness.mjs';
const { browser, page } = await open({ w: process.argv[2] }), c = await page.context().newCDPSession(page); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 }); await c.send('Profiler.start');
await page.evaluate(() => { const g = window.game; g.factories[g.index](g); }); const { profile: p } = await c.send('Profiler.stop'), self = {}; p.samples.forEach((id, i) => { self[id] = (self[id] ?? 0) + p.timeDeltas[i]; }); const by = {}; for (const n of p.nodes) { const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber}`; by[k] = (by[k] ?? 0) + (self[n.id] ?? 0); }
console.log(Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${(v / 1000).toFixed(0)} ms  ${k}`).join('\n')); await browser.close();
