(() => { const ring = async (g, go, V, turns, until = () => false) => { const a0 = Math.atan2(g.walker.pos.z, g.walker.pos.x), n = Math.max(1, Math.round(Math.abs(turns) * 16)); for (let i = 1; i <= n && !until(); i++) { const a = a0 + turns * i / n * Math.PI * 2; await go(V(Math.cos(a) * 12.6, 0, Math.sin(a) * 12.6), { near: 1.2 }); } }; return {
  // once round the tower is one season; `ring` walks the flagged path from where the walker stands
  async year({ g, go, V }) { await ring(g, go, V, 4.1); },
  async back({ g, go, V }) { await ring(g, go, V, -4.1); },
  // the walk starts in snow; after a full year the first prints are still there
  async prints({ g, go, V, got }) { await ring(g, go, V, 4.25, () => got('prints')); },
  // stand on the bare earth in spring, go round twice, stand under the tree
  async seed({ g, go, V, step, got }) { await ring(g, go, V, .36); await go(V(Math.cos(1.6) * 17.2, 0, Math.sin(1.6) * 17.2)); await step(80); await go(V(Math.cos(1.6) * 12.6, 0, Math.sin(1.6) * 12.6)); await ring(g, go, V, 2); await go(V(Math.cos(1.6) * 15, 0, Math.sin(1.6) * 15)); },
  // in and out of the one door, once in each season
  async rooms({ g, go, V, got }) { await ring(g, go, V, .605); for (let i = 0; i < 4 && !got('rooms'); i++) { await go(V(-9, 0, 0)); await go(V(-3.2, 0, 0)); await go(V(-9, 0, 0)); await go(V(-12.6, 0, 0)); if (i < 3) await ring(g, go, V, 1); } },
  // the walker stands still and the eye steps back, with the key that does that
  async above({ step }) { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f' })); await step(150); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', key: 'f' })); await step(300); },
}; })()
