({
  // up the carpet from the reading hall into the map room, and on into the conservatory
  async floors({ go, V }) { for (const p of [V(9, 0, 12), V(5, 0, 12), V(1.5, 1.5, 12), V(0, 5, 12), V(0, 11, 11), V(0, 12, 5), V(1.5, 12, 1.5), V(5, 12, 0), V(9, 11, 0)]) await go(p); },
  // the whole round of the carpet: reading hall, map room, conservatory, reading hall
  async corner({ g, go, V, note }) { await go(V(9.5, 0, 12)); const f = g.walker.fwd.clone(); for (const p of [V(5, 0, 12), V(1.5, 1.5, 12), V(0, 5, 12), V(0, 9.9, 9.9), V(0, 12, 5), V(1.5, 12, 1.5), V(5, 12, 0), V(9.9, 9.9, 0), V(12, 5, 0), V(12, 1.5, 1.5), V(12, 0, 5.8)]) await go(p); note(`left facing ${f.toArray().map((x) => x.toFixed(1))}, back facing ${g.walker.fwd.toArray().map((x) => x.toFixed(1))}`); },
  async tea({ go, V }) { await go(V(18.6, 0, 9.1)); for (const p of [V(12, 0, 7), V(12, 1.5, 1.5), V(12, 5, 0), V(15.4, 15.4, 0)]) await go(p); },
  async book({ go, V, step }) { for (const p of [V(9, 0, 12), V(5, 0, 12), V(1.5, 1.5, 12), V(0, 5, 12), V(0, 10.8, 18.2)]) await go(p); await step(420); },
  async ladder({ g, go, V, step }) { await go(V(12.4, 0, 12.6)); await go(V(12.4, 0, 24.6)); await go(V(9.2, .3, 25.2), { run: false, near: .5 }); await step(60 * 14); },
  async well({ go, V, step }) { for (const p of [V(12, 0, 11), V(12, 0, 6), V(12, 1.5, 1.5), V(12, 5, 0), V(14, 14, 0), V(22.4, 15.6, 0), V(24.6, 20, 0)]) await go(p); await go(V(24.6, 24.6, 0), { near: 1.4, max: 4 }); await step(150); },
  // every tessera, on foot. Returns true when all twelve were picked up
  async tiles({ g, go, V, fetch }) { let n = 0; const f = async (...is) => { for (const i of is) if (await fetch(i, 20)) n++; };
    await f(1); await go(V(26, 0, 15), { max: 8 }); await f(2); await go(V(26, 0, 15), { max: 8 }); await go(V(20, 0, 12.6), { max: 8 }); await go(V(12, 0, 12.6), { max: 8 }); await f(0, 3, 4, 5, 6); await go(V(0, 13, 13), { max: 12 }); await f(7, 8, 9); await go(V(14, 14, 0), { max: 12 }); await f(10, 11); return n === g.world.tesserae.length || n; },
  // the tables and chairs of the reading hall let go of whoever walks in among them
  async free({ g, go, V }) { let ok = 0; for (const [x, z] of [[14, 4], [4, 14], [26, 14], [14, 26]]) { g.put(V(16.4, .2, 18.9), V(1, 0, 0)); let side = 0; for (let k = 0; k < 12; k++) { const a = V(x, 0, z), d = a.clone().sub(g.walker.pos); if (d.length() < 2.5) break; d.normalize().applyAxisAngle(g.walker.up, [0, 1.2, -1.2, .6, -.6, 2][side % 6]); const p = g.walker.pos.clone(); await go(g.walker.pos.clone().addScaledVector(d, 3), { max: 1.2 }); if (g.walker.pos.distanceTo(p) < 1) side++; else side = 0; } if (g.walker.pos.distanceTo(V(16.4, 0, 18.9)) > 4) ok++; } return ok === 4 || ok; },
})
