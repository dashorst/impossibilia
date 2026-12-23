// The Disc Without Edge. A goal is an address: a tile (word) and a place in that tile. Steering is a wish direction, as the keys would give.
const a = g.world.at, V = g.walker.pos.constructor, TAU = Math.PI * 2;
const mid = (k) => a.flat(a.about(k), 0, 0), go = (q, near = 1) => { const x = q[0] * a.DISC, z = q[1] * a.DISC, d = Math.hypot(x, z); return d < near ? null : { wish: new V(x / d, 0, z / d), run: true }; };
/** Visit a list of goals one after another, then stand still. */
const tour = (goals) => { let i = 0; return () => { while (i < goals.length) { const w = go(a.see(...goals[i])); if (w) return w; i++; } return { wish: new V() }; }; };
const round = (n) => tour(Array.from({ length: n }, (_, i) => [[], mid(i % 5)]));
/** Crossing after crossing along the endless nave on side 0. */
const line = (n) => { let w = []; return tour(Array.from({ length: n }, (_, i) => { const goal = [w, mid(i % 2 ? 4 : 0)]; w = a.by(w, i % 2 ? 4 : 1); return goal; })); };
const start = (w, p, q) => () => a.jump(w, p, q), spire = a.tiles.filter((t) => t.k === a.BEACON[0])[0].w;
return {
  four: { at: start([], a.flat(a.about(0), 0, 0), mid(1)), script: round(5), seconds: 60 },
  five: { at: start([], a.flat(a.about(0), 0, 0), mid(1)), script: round(6), seconds: 60 },
  far: { script: line(12), seconds: 90, note: () => `distance from the start ${g.world.debug.dist.toFixed(0)} m` },
  part: { at: start([], a.flat(a.about(0), 0, 0), mid(4)), seconds: 60, note: () => `the other thread is ${g.world.debug.gate.gap.toFixed(1)} m away`,
    script: () => { const f = a.gateIso, h = a.inverse(f), here = a.apply(h, a.origin()), s = here[0] ** 2 + here[1] ** 2, x = 2 * here[0] / (1 - s), t = Math.asinh(x / Math.cosh(a.START)) + .12; const X = Math.sinh(t), Y = Math.cosh(t) * Math.sinh(a.START), T = Math.cosh(t) * Math.cosh(a.START); return go(a.see([], a.apply(f, [X / (1 + T), Y / (1 + T)])), .1) ?? { wish: new V() }; } },
  ring: { at: start(spire, a.flat(a.round, a.CIRC, 0), a.flat(a.round, a.CIRC, 5)), seconds: 90, note: () => `radius ${g.world.debug.ring.r.toFixed(1)} m`,
    script: () => { const p = a.origin(spire), an = Math.atan2(p[1], p[0]) + .1, r = Math.tanh(a.CIRC / a.DISC); return go(a.see(spire, [Math.cos(an) * r, Math.sin(an) * r]), .1); } },
  whole: { camera: (g) => { g.orbit.want = 100; g.orbit.pitch = 1.1; }, script: () => ({ wish: new V() }), seconds: 15 },
};
