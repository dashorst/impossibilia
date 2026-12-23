// node tools/tiles.mjs <2|6>   Collects all twelve tesserae with walking input only.
import { open } from './harness.mjs';
const w = process.argv[2], { browser, page, errors } = await open({ w, width: 320, height: 180 });
const town = () => {
  const g = window.game; for (let i = 0; i < 4; i++) g.update(1 / 60); const got = []; g.on('tessera', (e) => got.push(e.index)); const D = () => g.world.debug, stuck = [];
  const near = (x, z) => { const d = D(), s = g.walker.scale; return d.at(x, z, 0).applyMatrix4(d.G(Math.round(Math.log(s / d.sigma(x)) / Math.log(4)))).sub(g.walker.pos).setY(0); };
  const leg = (x, z, f) => { let i = 0; for (; i < 60 * 80; i++) { const v = f(); if (!v) break; g.script = () => ({ wish: v.setY(0).normalize(), run: true }); g.update(1 / 60); } if (i >= 4800) stuck.push([x, z, D().sx.toFixed(1), D().sz.toFixed(1)]); };
  const to = (x, z) => leg(x, z, () => { const q = near(x, z); return q.length() < .5 * g.walker.scale ? null : q; }), go = (x, z) => { const L = D().LEN, d0 = ((x - D().sx + L * 1.5) % L) - L / 2, dir = Math.sign(d0); leg(x, z, () => { const d = ((x - D().sx + L * 1.5) % L) - L / 2; return d * dir < .6 ? null : near((D().sx + dir * 2 + L) % L, z); }); };
  to(90, 7.4); to(94, 0); go(118, 0); to(118, -12); go(100, -12); go(118, -12); to(118, 0); go(126, 0); to(126, 12.8); go(180, 12.8); go(232, 12.8); to(232, 0); go(196, 0); go(220, 0); to(220, -12); go(208, -12); go(220, -12); to(220, 0); go(152, 0); to(152, 3.4); to(152, 0); go(262, 0); to(262, 5); to(262, 0); go(330, 0); to(330, 12.8); to(330, 0); go(344, 0); go(12, 0); go(43, 0); to(43, 12.8); go(58, 12.8); go(43, 12.8); to(43, 0); go(70, 0);
  return { got: got.sort((a, b) => a - b), n: got.length, stuck, walked: Math.round(g.walker.travelled) };
};
const canal = () => {
  const g = window.game; for (let i = 0; i < 4; i++) g.update(1 / 60); const got = []; g.on('tessera', (e) => got.push(e.index)); const D = () => g.world.debug, V = g.walker.pos.constructor, miss = [], T = g.world.tesserae.map((t) => t.p);
  T.forEach((p, i) => { if (got.includes(i)) return; const ring = i < 6; if (ring) { const s0 = [8, 32, 55, 79, 103, 126][i] - 6; g.walker.pos.copy(D().ring.at(s0, i % 2 ? -2.7 : 2.7)); g.walker.pos.copy(D().ring.at(s0, [8, 32, 55, 79, 103, 126][i] % 2 ? 2.7 : -2.7)); } else { const l = D().links.map((q) => q.end.clone().addScaledVector(q.dir, .3)).sort((a, b) => a.distanceTo(p) - b.distanceTo(p))[0]; g.walker.pos.copy(l).setY(0); } g.world.placed(g);
    let k = 0; const hill = i === 10; for (; k < 60 * 25 && !got.includes(i); k++) { const q = p.clone().sub(g.walker.pos).setY(0); let wish = q; if (i > 9) { // round the hill at arm's length, then straight in: for the hilltop by a stair
        const w = g.walker.pos, r = Math.hypot(w.x, w.z), a = Math.atan2(w.z, w.x), goal = hill ? D().stairA[0] : Math.atan2(p.z, p.x), da = Math.atan2(Math.sin(goal - a), Math.cos(goal - a)); if (hill ? w.y < .05 && Math.abs(da) > .04 : Math.abs(da) > .1) { const b = a + Math.sign(da) * .15; wish = new V(Math.cos(b) * 8, 0, Math.sin(b) * 8).sub(w).setY(0); } else if (hill && w.y < 2.5) wish = new V(-Math.cos(goal), 0, -Math.sin(goal)); void r; } g.script = () => ({ wish: wish.lengthSq() > 1e-4 ? wish.normalize() : new V(), run: false }); g.update(1 / 60); } if (!got.includes(i)) miss.push([i, g.walker.pos.toArray().map((v) => +v.toFixed(1)), p.toArray().map((v) => +v.toFixed(1))]); });
  return { got: got.sort((a, b) => a - b), n: got.length, miss };
};
const r = await page.evaluate(w === '6' ? town : canal); console.log(JSON.stringify(r), errors.slice(0, 2)); await browser.close(); process.exit(r.n === 12 ? 0 : 1);
