// Nobody is shut in or left up somewhere. Round the scripted walk of each place somebody is put inside whatever is solid there, and on top of whatever stands there, and pushes.
// Those inside have to be out within twelve seconds, those on top of something down from it.   node tools/letout.mjs [worlds] [seconds each]
import { open } from './harness.mjs';
const worlds = (process.argv[2] ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number), secs = +(process.argv[3] ?? 45); let bad = 0;
for (const w of worlds) {
  const { browser, page } = await open({ w, width: 160, height: 90 });
  const r = await page.evaluate(async (secs) => {
    const g = game, k = g.walker, V = k.pos.constructor, dt = 1 / 60, f = (v) => v.toArray().map((q) => q.toFixed(1)).join(','); g.draw = () => {}; g.wonder = () => {}; g.orbit.intro = 0;
    let s = 219; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    // where the walk goes, and which way is up there
    const way = []; g.watch.begin(); let t = 0; while ((g.leaving || !g.ready || t < 1) && t < 20) { g.update(dt); t += dt; } const W = g.world, T0 = performance.now(); t = 0; g.go = () => {}; let last = 0;
    while (g.world === W && g.watch.on && t < 400 && performance.now() - T0 < secs * 400) { g.update(dt); t += dt; const i = Math.round(t * 60); if (i % 30 === 0 && k.grounded) { if (!way.length || k.pos.distanceTo(way[way.length - 1][0]) > .3 * k.scale) last = t; way.push([k.pos.clone(), k.up.clone(), k.scale]); if (t - last > 8) break; } if (i % 900 === 0) await new Promise((q) => setTimeout(q)); }
    g.script = null; if (g.world !== W || !way.length) return { key: W.key, lost: true };
    if (W.gate) W.gate.takes = () => null; const res = { key: W.key, inside: 0, still: [], top: 0, up: [], slow: 0 }, end = performance.now() + secs * 600; let n = 0;
    while (performance.now() < end) {
      const [p, u, scale] = way[Math.floor(R() * way.length)]; if (++n % 60 === 0) await new Promise((q) => setTimeout(q));
      const side = new V(R() - .5, R() - .5, R() - .5).projectOnPlane(u).normalize(), at = p.clone().addScaledVector(side, (1 + R() * 9) * scale), col = W.collider; k.up.copy(u); k.scale = scale;
      const floor = at.clone().addScaledVector(u, .05 * scale), inside = k.within(col, floor), h = !inside && col.cast(at.clone().addScaledVector(u, 9 * scale), u.clone().negate(), 9 * scale - 1, true), high = h && !h.out && h.n.dot(u) > .9 && h.p.clone().sub(p).dot(u) > 2.4 * scale;
      if (!inside && !high) continue; const from = inside ? floor : h.p.clone().addScaledVector(u, .02); g.put(from, side.clone(), u.clone()); g.orbit.intro = 0; for (let i = 0; i < 12; i++) g.update(dt); if (g.world !== W || k.body || k.pos.distanceTo(from) > 1.5 * scale) continue;   // a tram lets its passengers off itself
      const d0 = k.pos.clone(); let i = 0, ok = false;
      const wish = side.clone(), turnAt = 60 * 3.9; g.script = () => ({ wish: wish.clone().projectOnPlane(k.up).normalize() });
      for (; i < 60 * 12 && !ok; i++) { if (i && i % Math.round(turnAt) === 0) wish.applyAxisAngle(k.up, Math.PI * .6); g.update(dt); if (g.world !== W) break; ok = inside ? !k.within(col, k.pos) && k.grounded : k.pos.distanceTo(d0) > 2.3 * scale || k.pos.clone().sub(d0).dot(u) < -.5 * scale; }
      g.script = null; if (g.world !== W) break; if (inside) { res.inside++; if (!ok) res.still.push(`${f(from)} going ${f(side)} ends ${f(k.pos)}`); } else { res.top++; if (!ok) res.up.push(`${f(from)} going ${f(side)} ends ${f(k.pos)}`); }
    }
    return res;
  }, secs); await browser.close(); if (r.lost) { console.log(`${w} the walk went elsewhere`); continue; }
  const no = r.still.length + r.up.length; bad += no; console.log(`${w} ${r.key}: inside something ${r.inside} times, still in it ${r.still.length}; on top of something ${r.top} times, still up there ${r.up.length}${no ? '   ' + [...r.still.slice(0, 4).map((x) => 'IN ' + x), ...r.up.slice(0, 4).map((x) => 'UP ' + x)].join('  ') : ''}`);
}
console.log(bad ? `BAD: ${bad}` : 'nobody is shut in or left up there'); process.exit(bad ? 1 : 0);
