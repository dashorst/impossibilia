// Films a few steps and then the whole structure. Put `const SKIP = seconds of the route to walk first, WALK = seconds, WIDE = distance;` in front of it.
const o = g.orbit, k = g.walker;
if (!g.__init) {
  g.__init = 1; o.intro = 0; o.want = o.dist = g.world.cam.start; for (let i = 0; i < 90; i++) g.update(1 / 60);
  let leg = 0; const R = g.world.route ?? [], flat = (q) => q.addScaledVector(k.up, -q.dot(k.up)), ahead = k.fwd.clone();
  g.script = (gm, d) => {
    if (g.__far) return { wish: k.pos.clone().multiplyScalar(0), run: false };
    for (let n = 0; n < 6 && leg < R.length; n++) { const L = R[leg]; if (typeof L === 'function') { const p = L(gm, d); if (!p) { leg++; continue; } return { wish: p.wish ?? ahead.clone(), run: false }; } const q = flat(L.clone().sub(k.pos)); if (q.length() < .6) { leg++; continue; } return { wish: q.normalize(), run: false }; }
    return { wish: flat(ahead.clone()).normalize(), run: false };
  };
  for (let i = 0; i < SKIP * 60; i++) g.update(1 / 60);
  if (SKIP) { const f = flat(k.fwd.clone()); o.dir.copy(f.addScaledVector(o.up, -f.dot(o.up)).normalize()); for (let i = 0; i < 40; i++) g.update(1 / 60); }
}
g.__far = t > WALK; if (g.__far) { o.want += (WIDE - o.want) * Math.min(1, dt * 1.5); g.input.pitch += (.42 - o.pitch) * dt * .8; } g.input.yaw += dt * (g.__far ? .16 : .05);
