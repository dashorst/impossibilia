// node tools/home.mjs [worlds] [seconds to stroll, e.g. 5,20,45] : a place is finished somewhere far from its gate. Somebody strolls on and presses H. Do they stand before the gate then, with what lies behind it in sight and nothing in the way?
// And is it still shut for whoever has found nothing? Exits 1 when they are elsewhere after eight seconds, or it is open when it should not be.
import { open } from './harness.mjs';
const [worlds = '1,2,3,4,5,6,7,8,9,10', strolls = '5,20,45'] = process.argv.slice(2), todo = worlds.split(',').map(Number); let bad = 0;
const one = async () => { for (let w; (w = todo.shift());) { const { browser, page, errors } = await open({ w, width: 160, height: 90 });
  const r = await page.evaluate(async (strolls) => { const g = window.game, k = g.walker, W = g.world, V = k.pos.constructor, wait = () => new Promise((f) => setTimeout(f, 3)), out = []; g.wonder = () => {}; g.go = () => {}; W.gate.takes = () => false; g.orbit.intro = 0; const run = async (n, until) => { for (let i = 0; i < n; i++) { g.update(1 / 60); if (i % 120 === 0) await wait(); if (until?.()) return i / 60; } return until ? null : n / 60; };
    const still = () => ({ wish: new V() }), home = async () => { g.script = still; await run(30); g.home(); await run(600, () => !g.leaving && k.grounded && !g.returning); };
    g.script = still; await run(60); await home(); await run(300); const early = g.ahead;
    let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, stroll = async (n) => { let i = 0, d = new V(); g.script = () => { if (i++ % 100 === 0) d = new V(R() - .5, R() - .5, R() - .5); const f = d.clone().addScaledVector(k.up, -d.dot(k.up)); return { wish: f.lengthSq() > 1e-4 ? f.normalize() : k.fwd.clone(), run: true }; }; await run(n * 60); }; await stroll(15);
    g.script = still; g.save.found[W.key] = W.wonders.map((q) => q.id); if (!g.finished(W.key)) g.save.plates.push([W.key, '#fff']); const hung = await run(600, () => g.ahead) !== null;
    const seen = () => { const t = W.gate.stance(g), m = t.p.clone().addScaledVector(t.up, W.gate.spec.mid * t.s); return W.gate.front.open && k.pos.distanceTo(t.p) < 5 * t.s && g.sees(m, .98, .1); };
    for (const n of strolls) { await stroll(n); await home(); out.push([n, await run(480, seen)]); }
    return { early, hung, out }; }, strolls.split(',').map(Number)).catch((e) => ({ err: e.message.slice(0, 300) })); await browser.close();
  const ok = !r.err && !r.early && r.out.every(([, t]) => t !== null) && !errors.length; if (!ok) bad++;
  console.log(ok ? 'ok ' : 'BAD', `${w}`.padStart(2), r.err ?? (`${r.hung ? '' : 'shut where they finished; '}${r.out.map(([s, t]) => `after ${s} s: ${t === null ? 'NOT THERE' : `there in ${t.toFixed(1)} s`}`).join(', ')}${r.early ? ', AND THERE BEFORE ANYTHING WAS FOUND' : ''}`), errors[0] ?? ''); } };
await Promise.all(Array.from({ length: 5 }, one)); process.exit(bad ? 1 : 0);
