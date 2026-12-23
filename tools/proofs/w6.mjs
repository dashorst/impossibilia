// Walking input for the six wonders of the town. `steer` walks towards the street a little further on; nothing here moves the walker by hand once it starts.
const put = (x, z, y) => `(g) => { const D = g.world.debug; g.walker.pos.copy(D.at(${x}, ${z}, ${y ?? `D.street(${x})`})); g.world.placed(g); }`;
const along = (dir) => `(g) => { const D = g.world.debug, p = g.walker.pos, x = D.sx + ${dir} * 2.5; return { wish: D.at(x, 0, p.y).sub(p).setY(0).normalize(), run: true }; }`;
export const proofs = {
  in: { from: put(94, 0), drive: along(-1), secs: 110 },
  out: { from: put(94, 0), drive: along(1), secs: 110 },
  zoom: { from: put(94, 0), drive: '(g) => { g.input.zoom += .012; return {}; }', secs: 12 },
  // up the steps to the telescope, then stand still
  giant: { from: put(262, .2), drive: '(g) => { const D = g.world.debug, p = g.walker.pos, t = D.at(262, 5.2, p.y).sub(p).setY(0); return t.length() > .35 * g.walker.scale ? { wish: t.normalize() } : {}; }', secs: 14 },
  // walk up to the basin, then turn the camera to the jet that comes in
  fountain: { from: put(99, 0), drive: '(g, t) => { const D = g.world.debug, p = g.walker.pos, q = D.at(101.2, 4, p.y).sub(p).setY(0); if (q.length() > .4 * g.walker.scale) return { wish: q.normalize() }; const o = g.orbit, f = D.jetIn(p), d = f.sub(o.cam.position).normalize(), yaw = Math.atan2(o.dir.x * d.z - o.dir.z * d.x, o.dir.x * d.x + o.dir.z * d.z); g.input.yaw += -yaw * .08; g.input.pitch += (-Math.asin(d.y) * .6 - o.pitch) * .05; return {}; }', secs: 16 },
  // too large at the end of the pier; back, once round by the street, and through it from the other side
  gate: { from: put(200, -12, 'D.QUAY'), drive: 'GATE', secs: 150 },
};
const gate = `(g) => { const D = g.world.debug, m = g.gate ??= { leg: 0 }, p = g.walker.pos, s = g.walker.scale, near = (x, z) => D.at(x, z, 0).applyMatrix4(D.G(Math.round(Math.log(s / D.sigma(x)) / Math.log(4)))).sub(p).setY(0);
  const to = (x, z, r = .6) => { const q = near(x, z); if (q.length() < r * s) m.leg++; return { wish: q.normalize(), run: true }; }, along = (x, z, dir) => { const d = (((D.sx - x) * -dir) % D.LEN + D.LEN) % D.LEN; if (d < 1 || d > D.LEN - 1) m.leg++; return { wish: near(((D.sx + dir * 2) % D.LEN + D.LEN) % D.LEN, z).normalize(), run: true }; };
  switch (m.leg) {
    case 0: if (D.knocked) m.leg++; return { wish: D.at(D.PIER, D.gateZ, 0).sub(p).setY(0).normalize(), run: true };
    case 1: return to(200, -11.6); case 2: return along(220, -11.8, 1); case 3: return to(220, 0);
    case 4: return along(330, 0, -1); case 5: return to(330, 12.6); case 6: return along(D.gateX + D.LEN, 12.6, -1); case 7: return to(D.gateX + D.LEN, 13.6, .25);
    default: { const q = near(D.gateX + D.LEN, 22); return { wish: q.normalize() }; }
  } }`;
proofs.gate.drive = gate;
