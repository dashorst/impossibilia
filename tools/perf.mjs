// GPU cost at a MacBook Pro 14" panel (1512x982 at 2x), per world and view. Warm-up frames are thrown away.
import { chromium } from 'playwright';
import { BASE } from './harness.mjs';
const list = process.argv.slice(2).length ? process.argv.slice(2) : ['1'];
const b = await chromium.launch({ env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'disabled:' }, channel: 'chromium', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const w of list) {
  const p = await b.newPage({ viewport: { width: 1512, height: 982 }, deviceScaleFactor: 2 }); await p.goto(`${BASE}?manual&fresh&w=${w}`); await p.waitForFunction(() => window.game?.ready);
  console.log('world', w, JSON.stringify(await p.evaluate(async () => {
    const g = window.game, out = {}; g.pipe.adaptive = false;
    const run = async (n) => { const cpu = []; for (let i = 0; i < n; i++) { const t = performance.now(); g.update(1 / 60); g.draw(); cpu.push(performance.now() - t); await new Promise((r) => requestAnimationFrame(r)); } cpu.sort((a, b) => a - b); return cpu[n >> 1]; };
    for (const [name, d, pitch] of [['walk', 8, .4], ['mid', 28, .5], ['whole', 70, .75]]) { g.orbit.reset(g.walker, g.world.cam); g.orbit.want = g.orbit.dist = Math.min(d, g.world.cam.max); g.orbit.pitch = pitch; await run(60); g.pipe.gpuMs = 0; const cpu = await run(90); out[name] = { gpu: +g.pipe.gpuMs.toFixed(2), cpu: +cpu.toFixed(2), mtris: +(g.pipe.gl.info.render.triangles / 1e6).toFixed(2), calls: g.pipe.gl.info.render.calls }; }
    out.internal = g.pipe.internalSize.join('x'); return out; }))); await p.close();
}
await b.close();
