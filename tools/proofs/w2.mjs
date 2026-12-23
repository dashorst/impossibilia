// Walk along the towpath: follow the bend, keep to the middle of the path.
const along = (dir) => `(g) => { const d = g.world.debug, p = d.place, V = g.walker.pos.constructor; if (p.on !== 'ring') return {}; const t = d.ring.heading(p.s), T = new V(Math.cos(t), 0, Math.sin(t)).multiplyScalar(${dir}), I = new V(-Math.sin(t), 0, Math.cos(t)); return { wish: T.addScaledVector(I, (-2.75 - p.v) * .8).normalize(), run: true }; }`;
const onPath = (s) => `(g) => { const r = g.world.debug.ring; g.put(r.rest(${s}, -2.75), r.rest(${s} + 1, -2.75).sub(r.rest(${s}, -2.75))); }`;
const to = (target, near) => `const q = ${target}, e = q.clone().sub(g.walker.pos).setY(0); if (e.length() > ${near}) return { wish: e.normalize() };`;
export const proofs = {
  down: { from: onPath(6), drive: along(1), secs: 60 },
  up: { from: onPath(6), drive: along(-1), secs: 60 },
  turn: { from: '(g) => { for (let i = 0; i < 40; i++) g.input.zoom += .1; }', drive: '(g, t) => { if (t > 3) g.input.yaw = .02; }', secs: 14 },
  // stand by the water, step onto the first boat that comes past, ride until it meets its own wake
  wake: { from: onPath(18), drive: `(g) => { const d = g.world.debug, p = d.place, V = g.walker.pos.constructor; if (p.on !== 'ring') return {}; const t = d.ring.heading(p.s), I = new V(-Math.sin(t), 0, Math.cos(t)), L = d.L, near = d.boats.some((b) => Math.abs(((b.s - p.s + L / 2) % L + L) % L - L / 2) < 1); return Math.abs(p.v) > 2.1 || near ? { wish: I } : {}; }`, secs: 130 },
  season: { from: `(g) => { const d = g.world.debug, l = d.links.filter((x) => x.out)[1]; g.put(l.end.clone().addScaledVector(l.dir, .6), l.dir); }`, drive: `(g) => { const d = g.world.debug; ${to('d.POOL', 3.9)} if (g.orbit.pitch < .55) g.input.pitch = .02; }`, secs: 14 },
  well: { from: `(g) => { const d = g.world.debug, l = d.links.filter((x) => x.out)[2]; g.put(l.end.clone().addScaledVector(l.dir, .6), l.dir); }`, drive: `(g) => { const d = g.world.debug; if (d.place.on === 'ground' && g.walker.pos.distanceTo(d.WELL) < 9) { ${to('d.WELL', 0)} } }`, secs: 14 },
};
