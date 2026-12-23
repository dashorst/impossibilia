// Films the route with the camera a player would have, then steps back. Put `const SKIP = seconds of the route to pass first, WALK = seconds, WIDE = distance;` in front of it.
const o = g.orbit, k = g.walker, V = k.pos.constructor, flat = (q) => q.addScaledVector(k.up, -q.dot(k.up));
if (!g.__init) {
  g.__init = 1; o.intro = 0; o.want = o.dist = g.world.cam.start; let leg = 0; const R = g.world.route;
  g.script = (gm, d) => {
    if (g.__far) return { wish: new V() };
    for (let n = 0; n < 8 && leg < R.length; n++) {
      const L = R[leg]; let p; if (typeof L === 'function') p = L(gm, d); else { const q = flat(L.clone().sub(k.pos)); p = q.length() < .45 ? null : { wish: q }; }
      if (!p) { leg++; continue; }
      gm.input.yaw += p.yaw ?? 0; gm.input.pitch += p.pitch ?? 0; gm.input.zoom += p.zoom ?? 0;
      const wish = flat(p.wish?.clone() ?? new V()); if (wish.length() > 1) wish.normalize();
      if (!p.yaw && wish.length() > .3) gm.input.yaw += Math.atan2(o.dir.clone().cross(wish).dot(o.up), wish.dot(o.dir)) * .03;
      return { ...p, wish, jump: !!p.jump };
    }
    return { wish: new V() };
  };
  for (let i = 0; i < SKIP * 60; i++) g.update(1 / 60);
}
g.__far = t > WALK; if (g.__far) { o.want += (WIDE - o.want) * Math.min(1, dt * 1.5); g.input.pitch += (.42 - o.pitch) * dt * .8; g.input.yaw += dt * .16; }
