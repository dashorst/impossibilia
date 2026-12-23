// node tools/shot.mjs <world> <name> [js run in page with (g, step) before the picture] ; several "name=js" pairs allowed
import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from './harness.mjs';
const [w, ...pairs] = process.argv.slice(2); mkdirSync('captures', { recursive: true });
const { browser, page, errors } = await open({ w });
for (const p of pairs.length ? pairs : ['start=']) {
  const i = p.indexOf('='), name = p.slice(0, i), js = p.slice(i + 1);
  const r = await page.evaluate(async (js) => {
    const g = window.game, step = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) g.update(dt); };
    step(2); const out = await new Function('g', 'step', `return (async()=>{${js}})()`)(g, step);
    for (let i = 0; i < 40; i++) { g.update(1 / 60); g.draw(); if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0)); }
    g.draw(); const url = g.canvas.toDataURL('image/png');
    return { url, out: out ?? null, ms: g.pipe.gpuMs, size: g.pipe.internalSize, tris: g.pipe.gl.info.render.triangles, calls: g.pipe.gl.info.render.calls };
  }, js).catch((e) => ({ err: e.message }));
  if (r.err) { console.log(name, 'ERR', r.err.slice(0, 1500)); continue; }
  writeFileSync(`captures/w${w}-${name}.png`, Buffer.from(r.url.split(',')[1], 'base64'));
  console.log(name, `gpu ${r.ms.toFixed(2)}ms`, r.size.join('x'), `${(r.tris / 1e6).toFixed(2)}M tris`, `${r.calls} calls`, JSON.stringify(r.out));
}
if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 6).join('\n---\n'));
await browser.close();
