// node tools/hitch.mjs [seconds] [worlds...] : walks each world's route in the real-time build and reports the frames that came late, garbage collection and heap growth.
import { chromium } from 'playwright';
const [secs = '45', ...ws] = process.argv.slice(2), BASE = process.env.BASE ?? 'http://127.0.0.1:5261/';
const browser = await chromium.launch({ env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'disabled:' }, channel: 'chromium', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
for (const w of ws.length ? ws : '1234567890') {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }); await page.goto(`${BASE}?fresh&w=${w}`); await page.waitForFunction(() => window.game?.world); await page.waitForTimeout(6000); await page.keyboard.press('KeyC');
  const r = await page.evaluate((secs) => new Promise((done) => {
    const g = window.game, V = g.walker.pos.constructor, legs = g.world.route ?? []; let leg = 0; gc(); const h0 = performance.memory.usedJSHeapSize; let alloc = 0, h = h0; const t0 = performance.now(), late = [], long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push([Math.round((e.startTime - t0) / 1000), Math.round(e.duration)]))).observe({ type: 'longtask' });
    g.script = (gm, dt) => { for (let n = 0; n < 8 && leg < legs.length; n++) { const L = legs[leg]; let p; if (typeof L === 'function') p = L(gm, dt); else { const d = L.clone().sub(gm.walker.pos); d.addScaledVector(gm.walker.up, -d.dot(gm.walker.up)); p = d.length() < .45 ? null : { wish: d.normalize() }; } if (!p) { leg++; continue; } const wish = p.wish ? p.wish.clone() : new V(); wish.addScaledVector(gm.walker.up, -wish.dot(gm.walker.up)); if (wish.length() > 1) wish.normalize(); return { ...p, wish }; } return { wish: new V() }; };
    let last = 0, n = 0; const f = (t) => { if (last) { n++; if (t - last > 25) late.push([Math.round((t - t0) / 1000), Math.round(t - last)]); } last = t; const q = performance.memory.usedJSHeapSize; if (q > h) alloc += q - h; h = q; if (t - t0 < secs * 1000) requestAnimationFrame(f); else { gc(); done({ frames: n, late, long, leg, kbPerFrame: Math.round(alloc / n / 1024), grownMB: +((performance.memory.usedJSHeapSize - h0) / 1e6).toFixed(1), errors: 0 }); } }; requestAnimationFrame(f);
  }), +secs);
  console.log(w, `${r.frames} frames, ${r.late.length} late`, JSON.stringify(r.late.slice(0, 12)), `long tasks ${JSON.stringify(r.long.slice(0, 12))}`, `${r.kbPerFrame} kB/frame, heap ${r.grownMB >= 0 ? '+' : ''}${r.grownMB} MB, leg ${r.leg}`); await page.close();
}
await browser.close();
