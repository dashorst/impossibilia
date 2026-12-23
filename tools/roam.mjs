// node tools/roam.mjs <world> [sim minutes] [starts]   Runs and jumps about at random and reports whether the walker ever drops out of the world or gets caught somewhere.
import { open } from './harness.mjs';
const [w, mins = '4', starts = '3'] = process.argv.slice(2);
await Promise.all(Array.from({ length: +starts }, async (_, seed) => {
  const { browser, page, errors } = await open({ w, width: 320, height: 180 });
  const r = await page.evaluate(async ([mins, seed]) => {
    const g = window.game; let s = seed * 7919 + 13; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; for (let i = 0; i < 4; i++) g.update(1 / 60);
    const V = g.walker.pos.constructor, wish = new V(1, 0, 0), o = { min: 1e9, falls: 0, caught: [], walked: 0, wonders: [] }; g.on('wonder', (e) => o.wonders.push(e.id)); let left = 0, jump = false, t0 = g.walker.pos.clone(), under = false, mark = 0;
    g.script = () => { const j = jump; jump = false; return { wish, run: true, jump: j }; };
    for (let i = 0; i < mins * 3600; i++) { if (--left < 0) { const a = rnd() * 6.283; wish.set(Math.cos(a), 0, Math.sin(a)); left = 20 + rnd() * 160; } if (rnd() < .02) jump = true; g.update(1 / 60); const k = g.walker, y = k.pos.y / k.scale; if (!Number.isFinite(y)) { o.nan = i; break; } o.min = Math.min(o.min, y); const u = k.pos.y < (g.world.key === 'town' ? -.5 * k.scale : -6.4); if (u && !under) o.falls++; under = u;
      if (i % 1200 === 1199) { if (k.pos.distanceTo(t0) < 1.2 * k.scale && k.travelled - mark < 25) o.caught.push(k.pos.toArray().map((v) => +v.toFixed(1)).concat(+k.scale.toFixed(2))); t0 = k.pos.clone(); mark = k.travelled; } if (i % 900 === 0) await new Promise((q) => setTimeout(q, 0)); }
    o.walked = Math.round(g.walker.travelled); return o; }, [+mins, seed]); console.log(`w${w} start ${seed}`, JSON.stringify(r), errors.length ? errors[0] : ''); await browser.close();
}));
