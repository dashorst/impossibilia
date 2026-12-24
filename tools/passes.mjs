import { chromium } from 'playwright';
const b = await chromium.launch({ env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'disabled:' }, channel: 'chromium', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1512, height: 982 }, deviceScaleFactor: 2 }); await p.goto('http://127.0.0.1:5260/?manual&fresh&w=1'); await p.waitForFunction(() => window.game?.world);
console.log(JSON.stringify(await p.evaluate(async () => {
  const g = window.game, P = g.pipe; P.adaptive = false; const run = async (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.draw(); await new Promise((r) => requestAnimationFrame(r)); } };
  g.orbit.reset(g.walker, g.world.cam); const measure = async () => { P.gpuMs = 0; await run(80); return +P.gpuMs.toFixed(2); }; await run(60); const out = { all: await measure() };
  const orig = P.run.bind(P); for (const skip of ['ao', 'vol', 'volBlur', 'light', 'final', 'down', 'up']) { P.run = (n, t) => { if (n === skip || (skip === 'ao' && n === 'aoBlur')) return; orig(n, t); }; out['without ' + skip] = await measure(); } P.run = orig;
  const sh = P.shadow.bind(P); P.shadow = () => {}; out['without shadows'] = await measure(); P.shadow = sh; const q = P.scale; P.scale = .7; P.resize(1512, 982, 2); await run(20); out['at 70% resolution'] = await measure(); P.scale = q; return out; })));
await b.close();
