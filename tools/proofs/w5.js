// The One-Sided Meadow. Steering is a wish direction, as the keys would give; the walker collides as in play.
const a = g.world.at, V = g.walker.pos.constructor, pi = a.pi;
const toward = (p) => { const k = g.walker, d = p.clone().sub(k.pos); d.addScaledVector(k.up, -d.dot(k.up)); return d.length() < .25 ? new V() : d.normalize(); };
const along = (v, run = true, dir = 1) => () => { const h = a.locate(g.walker.pos, g.walker.up), u = h.u + dir * .07; return { wish: toward(a.point(u, typeof v === 'function' ? v(u, h) : v)), run }; };
const put = (u, v, dir = 1) => () => g.put(a.point(u, v), a.frame(u).t.multiplyScalar(dir), a.normalAt(u, v));
const goTo = (u, v, run) => () => ({ wish: toward(a.point(u, v)), run });
return {
  under: { script: along(a.lane), seconds: 90 },
  home: { script: along(a.lane), seconds: 160 },
  well: { at: put(-.06 * pi, 1.5), script: goTo(-.012 * pi, 1.4), camera: () => { const o = g.orbit, c = o.target.clone(), want = a.wellSun.clone().negate(); o.want = 8; o.pitch = 1.12; want.addScaledVector(o.up, -want.dot(o.up)).normalize(); o.dir.copy(want); }, seconds: 20 },
  fence: { at: put(.6 * pi, -7), script: (() => { let n = 0; return (g) => { n++; return n < 150 ? { wish: toward(a.point(.6 * pi, -13)) } : { wish: new V() }; }; })(), seconds: 25 },
  twin: { at: put(.02 * pi, -3), script: (() => { let half = 0; const T = a.twin; return () => { const h = a.locate(g.walker.pos, g.walker.up); if (Math.abs(h.u - T.u) < .04) half = 1; if (!half) return { wish: toward(a.point(T.u, T.v + 2.4)) }; if (h.u < T.u + 2 * pi - .12) return along(a.lane)(); return { wish: toward(a.point(T.u + 2 * pi, -T.v - 2.4)) }; }; })(), seconds: 100 },
  edge: { at: put(.5 * pi, a.W - 1.6), script: along(a.W - 1.6), seconds: 170 },
};
