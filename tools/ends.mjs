// node tools/ends.mjs [worlds, e.g. 1,2,6]
// Runs at every edge and every wall in the worlds with a fixed down, from all sides, and asks whether the walker ends up inside a wall: with one closer than a body on two opposite sides, and fewer than three of sixteen directions that lead two metres away.
// The places are found by flooding the floor from the spawn and from every tessera, in steps of .4 m. Exits 1 when somebody got into a wall.
import { open } from './harness.mjs';
const [list = '1,2,6,7,8,10'] = process.argv.slice(2); let bad = 0;
for (const w of list.split(',').map(Number)) { const { browser, page } = await open({ w, width: 320, height: 180 });
  const r = await page.evaluate(async () => {
    const g = game, k = g.walker, V = k.pos.constructor, C = g.world.collider, up = new V(0, 1, 0), S = .4, seen = new Map(), line = [], inside = []; let runs = 0, places = 0;
    if (g.world.footing.mode !== 'fixed') return null; g.script = () => ({ wish: new V(), run: false, jump: false }); for (let i = 0; i < 120; i++) g.update(1 / 60);
    const at = (x, y, z) => { const h = C.cast(new V(x, y + .62, z), up.clone().negate(), 1.2); return h && h.n.y > .5 ? h.p.y : null; }, name = (i, j, y) => `${i},${j},${Math.round(y / .8)}`;
    const o = g.world.spawn.p, y0 = at(o.x, o.y, o.z) ?? o.y, add = (i, j, y) => { const n = name(i, j, y); if (!seen.has(n)) { seen.set(n, [i, j, y]); line.push([i, j, y]); } }; add(0, 0, y0); for (const { p } of g.world.tesserae) { const i = Math.round((p.x - o.x) / S), j = Math.round((p.z - o.z) / S); for (const dy of [0, -.8, -1.6]) { const y = at(o.x + i * S, p.y + dy, o.z + j * S); if (y !== null) { add(i, j, y); break; } } }
    while (line.length && seen.size < 60000) { const [i, j, y] = line.shift(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const d = new V(a, 0, b); if (C.cast(new V(o.x + i * S, y + .42, o.z + j * S), d, S)) continue; const q = at(o.x + (i + a) * S, y, o.z + (j + b) * S); if (q !== null) add(i + a, j + b, q); } }
    const dirs = Array.from({ length: 16 }, (_, q) => new V(Math.sin(q * Math.PI / 8), 0, Math.cos(q * Math.PI / 8)));
    const shut = () => { const P = k.pos.clone(); let n = 0; for (const f of dirs) { k.place(P, f); let far = 0; for (let i = 0; i < 100 && far < 2; i++) { k.step(C, f, false, false, 1 / 60); far = k.pos.distanceTo(P); } if (far >= 2) n++; } k.pos.copy(P); return n < 3; };
    for (const [i, j, y] of seen.values()) { const p = new V(o.x + i * S, y, o.z + j * S);
      // only where a floor ends beside a wall: elsewhere there is nothing to slide into
      let wall = 0, edge = 0; for (let q = 0; q < 16; q += 2) { if (C.cast(p.clone().addScaledVector(up, .66), dirs[q], .9)) wall++; if (at(p.x + dirs[q].x * .7, y, p.z + dirs[q].z * .7) === null) edge++; } if (!wall || !edge || dirs.some((d) => C.cast(p.clone().addScaledVector(up, .66), d, .2))) continue; places++;
      for (const d of dirs) { k.place(p, d); runs++; for (let n = 0; n < 50; n++) { k.step(C, d.clone().applyAxisAngle(up, n * .006), true, false, 1 / 60); if (!k.grounded) break; } if (k.grounded && k.squeezed(C) && shut()) inside.push([p.toArray().map((x) => +x.toFixed(2)), Math.round(Math.atan2(d.x, d.z) * 57.3), k.pos.toArray().map((x) => +x.toFixed(2))]); }
      if (places % 50 === 0) await new Promise((r) => setTimeout(r, 0)); }
    return { floor: seen.size, places, runs, inside }; });
  await browser.close(); if (!r) { console.log(`${String(w).padStart(2)} walls are floors here`); continue; }
  const spots = []; for (const q of r.inside) { const s = spots.find((s) => Math.hypot(...s.p.map((x, i) => x - q[2][i])) < 1); if (s) s.n++; else spots.push({ p: q[2], n: 1, from: q[0], heading: q[1] }); }
  bad += r.inside.length; console.log(`${String(w).padStart(2)} ${r.floor} places on the floor, ${r.places} between a wall and an edge, ${r.runs} runs, ${r.inside.length} into a wall`); for (const s of spots.slice(0, 12)) console.log('    ', JSON.stringify(s)); }
process.exit(bad ? 1 : 0);
