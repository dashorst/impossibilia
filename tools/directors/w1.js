// orbit the whole ring, then fall in beside the walker and climb
const V = g.walker.pos.constructor, o = g.orbit, T = g.world, ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
if (!g.__init) { g.__init = 1; o.want = o.dist = 74; o.pitch = .8; o.dir.set(1, 0, .6).normalize();
  g.script = () => { const p = T.debug?.place; if (!p || p.on === 'ground' || p.on === 'bridge') return { wish: g.walker.pos.clone().multiplyScalar(-1).setY(0).normalize() };
    const D = [[1, 0], [0, 1], [-1, 0], [0, -1]], O = [[0, -1], [1, 0], [0, 1], [-1, 0]], e = ((p.on === 'flight' ? Math.floor(p.s) : p.base) % 4 + 4) % 4, w = new V(D[e][0], 0, D[e][1]);
    if (p.on === 'landing') { const c = p.q.x * O[e][0] + p.q.z * O[e][1]; w.x -= O[e][0] * c * 1.5; w.z -= O[e][1] * c * 1.5; w.normalize(); } return { wish: w, run: true }; }; }
const far = 1 - ease(9, 14, t) + ease(27, 31, t);
o.want = 8.5 + far * 62; o.pitch += ((.34 + far * .5) - o.pitch) * dt * 1.6;
if (far > .5) o.dir.applyAxisAngle(o.up, dt * .34); else { const f = g.walker.fwd.clone().applyAxisAngle(o.up, .55); o.dir.lerp(f, dt * 1.5).normalize(); }
