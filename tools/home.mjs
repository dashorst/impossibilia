// node tools/home.mjs [worlds] [seconds to stroll, e.g. 5,20,45] : a place is finished somewhere far from its door, and the sheet to the next one hangs there. Somebody strolls on and presses H. Is the sheet there at the door, in the picture and near enough to walk into?
// And whoever has found too little for a sheet gets none by pressing H. Exits 1 when it is not there within eight seconds, or there when it should not be.
import { open } from './harness.mjs';
const [worlds = '1,2,3,4,5,6,7,8,9,10', strolls = '5,20,45'] = process.argv.slice(2), todo = worlds.split(',').map(Number); let bad = 0;
const one = async () => { for (let w; (w = todo.shift());) { const { browser, page, errors } = await open({ w, width: 160, height: 90 });
  const r = await page.evaluate(async (strolls) => { const g = window.game, k = g.walker, W = g.world, V = k.pos.constructor, wait = () => new Promise((f) => setTimeout(f, 3)), out = []; g.wonder = () => {}; g.go = () => {}; g.orbit.intro = 0; const run = async (n, until) => { for (let i = 0; i < n; i++) { g.update(1 / 60); if (i % 120 === 0) await wait(); if (until?.()) return i / 60; } return until ? null : n / 60; };
    const still = () => ({ wish: new V() }), home = async () => { g.script = still; await run(30); g.home(); await run(600, () => !g.leaving && k.grounded && !g.returning); };
    g.script = still; await run(60); await home(); await run(300); const early = g.sheet.shown;
    let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, stroll = async (n) => { let i = 0, d = new V(); g.script = () => { if (i++ % 100 === 0) d = new V(R() - .5, R() - .5, R() - .5); const f = d.clone().addScaledVector(k.up, -d.dot(k.up)); return { wish: f.lengthSq() > 1e-4 ? f.normalize() : k.fwd.clone(), run: true }; }; await run(n * 60); }; await stroll(15);
    g.script = still; g.save.found[W.key] = W.wonders.map((q) => q.id); if (!g.finished(W.key)) g.save.plates.push([W.key, '#fff']); g.sheet.call(1); const hung = await run(600, () => g.sheet.shown) !== null;   // where there is no room it does not hang yet, and H helps there too
    // a sheet that is in the picture: its middle, in whichever copy is the nearest, with nothing before it
    const seen = () => { if (!g.sheet.shown || g.sheet.u.uOpen.value < .8) return false; const m = g.sheet.mesh, M = m.matrix.clone(); for (let j = 0; j < m.count; j++) { m.getMatrixAt(j, M); const e = M.elements, p = new V(e[12], e[13], e[14]); if (Math.hypot(e[0], e[1], e[2]) > .1 * k.scale && p.distanceTo(k.pos) < 8 * k.scale && g.sees(p, .98, .4 * k.scale)) return true; } return false; };
    for (const n of strolls) { await stroll(n); await home(); out.push([n, await run(480, seen)]); }
    return { early, hung, out }; }, strolls.split(',').map(Number)).catch((e) => ({ err: e.message.slice(0, 300) })); await browser.close();
  const ok = !r.err && !r.early && r.out.every(([, t]) => t !== null) && !errors.length; if (!ok) bad++;
  console.log(ok ? 'ok ' : 'BAD', `${w}`.padStart(2), r.err ?? (`${r.hung ? '' : 'no room for it where they finished; '}${r.out.map(([s, t]) => `after ${s} s: ${t === null ? 'NOT THERE' : `there in ${t.toFixed(1)} s`}`).join(', ')}${r.early ? ', AND THERE BEFORE ANYTHING WAS FOUND' : ''}`), errors[0] ?? ''); } };
await Promise.all(Array.from({ length: 5 }, one)); process.exit(bad ? 1 : 0);
