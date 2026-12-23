({
  // up the carpet from the reading hall into the map room, and on into the conservatory
  async floors({ go, V }) { for (const p of [V(9, 0, 12), V(5, 0, 12), V(1.5, 1.5, 12), V(0, 5, 12), V(0, 11, 11), V(0, 12, 5), V(1.5, 12, 1.5), V(5, 12, 0), V(9, 11, 0)]) await go(p); },
  // the whole round of the carpet: reading hall, map room, conservatory, reading hall
  async corner({ g, go, V, note }) { await go(V(9.5, 0, 12)); const f = g.walker.fwd.clone(); for (const p of [V(5, 0, 12), V(1.5, 1.5, 12), V(0, 5, 12), V(0, 9.9, 9.9), V(0, 12, 5), V(1.5, 12, 1.5), V(5, 12, 0), V(9.9, 9.9, 0), V(12, 5, 0), V(12, 1.5, 1.5), V(12, 0, 5.8)]) await go(p); note(`left facing ${f.toArray().map((x) => x.toFixed(1))}, back facing ${g.walker.fwd.toArray().map((x) => x.toFixed(1))}`); },
  async tea({ go, V }) { await go(V(18.6, 0, 9.1)); for (const p of [V(12, 0, 7), V(12, 1.5, 1.5), V(12, 5, 0), V(15.4, 15.4, 0)]) await go(p); },
  async book({ go, V, step }) { for (const p of [V(9, 0, 12), V(5, 0, 12), V(1.5, 1.5, 12), V(0, 5, 12), V(0, 10.8, 18.2)]) await go(p); await step(420); },
  async ladder({ g, go, V, step }) { await go(V(12.4, 0, 12.6)); await go(V(12.4, 0, 24.6)); await go(V(9.2, .3, 25.2), { run: false, near: .5 }); await step(60 * 14); },
  async well({ go, V, step }) { for (const p of [V(12, 0, 11), V(12, 0, 6), V(12, 1.5, 1.5), V(12, 5, 0), V(14, 14, 0), V(22.4, 15.6, 0), V(24.6, 20, 0)]) await go(p); await go(V(24.6, 24.6, 0), { near: 1.4, max: 4 }); await step(150); },
})
