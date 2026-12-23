// Points on the sheet come from world.debug: HUB, GATE, pools, bells, and graph(a, b), the shortest way over the net.
async function wrap(g, step, l) {
  const L = 36, U = g.avatar.root.children[0].material.uniforms, M4 = g.orbit.cam.matrixWorld.constructor, res = [];
  const shot = () => { U.uFocus.value.copy(g.walker.pos).addScaledVector(g.walker.up, .9); g.world.camera(g, 0); g.draw(); const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height; const x = c.getContext('2d'); x.drawImage(g.canvas, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
  const move = (t, s) => { const M = new M4().makeTranslation(t[0] * L * s, t[1] * L * s, t[2] * L * s); g.walker.transform(M); g.orbit.transform(M); g.avatar.transform(M); g.avatar.update(g.walker, g.world.collider, g.time, 1e-9); g.world.update(g, 0); g.stepLamps(); };
  step(30); let ok = true; for (const t of [[1, 0, 0], [0, -1, 0], [2, 1, -1]]) { move(t, 0); const a = shot(); move(t, 1); const b = shot(); move(t, -1); let n = 0, mx = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > 12) n++; mx = Math.max(mx, d); } res.push(`${t}: ${(n / a.length * 100).toFixed(3)}% of samples differ by more than 12, max ${mx}`); if (n / a.length > .002) ok = false; }
  return { ok, res };
}
async function twin(g, step, l) { // onto the glass, and stand still
  const d = g.world.debug, near = (a, b) => { const v = b.clone().sub(a); for (const k of 'xyz') v[k] -= 36 * Math.round(v[k] / 36); return v; }; l.walk(() => { const v = near(g.walker.pos, d.HUB); return v.length() < .6 ? l.v(0, 0, 0) : v.normalize(); }); const n = step(900, () => l.has('twin')); return { seconds: n / 60, from: 'spawn', away: near(g.walker.pos, d.HUB).length() };
}
async function cross(g, step, l) { // follow the thread to its end and walk on over the rim
  const d = g.world.debug, near = (a, b) => { const v = b.clone().sub(a); for (const k of 'xyz') v[k] -= 36 * Math.round(v[k] / 36); return v; }, path = d.graph(g.walker.pos, d.GATE), s0 = d.side; let i = 0; l.walk(() => { const p = g.walker.pos; while (i < path.length - 1 && near(p, path[i]).length() < 1.8) i++; return near(p, i < path.length - 1 ? path[i] : d.GATE).normalize(); }); const n = step(6000, () => near(g.walker.pos, d.GATE).length() < 2.6 && g.walker.grounded); const t = n / 60, dir = g.walker.vel.clone().normalize(), up0 = g.walker.up.clone();
  l.walk(() => { const k = g.walker, axis = near(k.pos, d.GATE), side = g.world.debug.side; return side === s0 ? axis.normalize().addScaledVector(up0, -1.2) : axis.negate().addScaledVector(up0, -.4); }); const m = step(1200, () => l.has('cross')); return { toGate: t, over: m / 60, sides: [s0, g.world.debug.side], up: up0.dot(g.walker.up) };
}
async function home(g, step, l) { // one direction, as straight as the maze lets you
  const d = g.world.debug, L = 36, out = []; for (const a of [l.v(1, 0, 0), l.v(0, 1, 0), l.v(0, 0, 1), l.v(-1, 0, 0), l.v(1, 1, 1), l.v(-1, -1, -1)]) { const p0 = d.foot(d.thread[60], 1); g.put(p0.p, a, p0.n); let v = a.clone(); l.walk(() => { const k = g.walker; v.lerp(a, .02).addScaledVector(k.up, -v.dot(k.up)); if (v.length() < .15) v.copy(k.fwd); return v.normalize(); }); const n = step(3000, () => l.has('home')); out.push({ dir: a.toArray().join(), seconds: +(n / 60).toFixed(1), turns: g.world.debug.torus.turns.toArray() }); if (l.has('home')) break; } return out;
}
async function chime(g, step, l) { // once round the window
  const d = g.world.debug, near = (a, b) => { const v = b.clone().sub(a); for (const k of 'xyz') v[k] -= 36 * Math.round(v[k] / 36); return v; }; let i = 0, rings = 0; g.on('chime', (e) => { if (e.far) rings++; }); l.walk(() => { const t = d.bells[i % 7].here.p.clone().negate(), v = near(g.walker.pos, t); if (v.length() < 1) i++; return v.normalize(); }); const n = step(2400, () => l.has('chime')); return { seconds: n / 60, rings };
}
async function pool(g, step, l) { // from the spot under it to the pool itself
  const d = g.world.debug, near = (a, b) => { const v = b.clone().sub(a); for (const k of 'xyz') v[k] -= 36 * Math.round(v[k] / 36); return v; }, out = [];
  let i = 0, path = [], goal = null; const go = () => l.walk(() => { const p = g.walker.pos; while (i < path.length - 1 && near(p, path[i]).length() < 1.8) i++; return near(p, i < path.length - 1 ? path[i] : goal).normalize(); });
  for (const s of d.pools.map((p, k) => [p, k]).filter(([p]) => p.side === 1)) { goal = s[0].c; path = d.graph(g.walker.pos, goal); i = 0; go(); const n = step(4000, () => l.has('pool') || near(g.walker.pos, goal).length() < 1); out.push({ pool: s[1], seconds: n / 60, under: d.under.size }); if (d.under.size && !l.has('pool')) { goal = [...d.under][0].c; path = d.graph(g.walker.pos, goal); i = 0; go(); const m = step(4000, () => l.has('pool') || near(g.walker.pos, goal).length() < .5); out.push({ backTo: d.pools.findIndex((p) => p.c === goal), seconds: m / 60 }); } if (l.has('pool')) break; } return out;
}
async function both(g, step, l) { // roll back until both mazes show, then turn
  g.orbit.want = 84; step(200); const n = step(1200, () => { g.input.yaw += .012; return l.has('both'); }); return { seconds: n / 60, overview: g.orbit.overview };
}
async function tesserae(g, step, l) { // every one of them, on foot, through the door when the side changes
  const d = g.world.debug, near = (a, b) => { const v = b.clone().sub(a); for (const k of 'xyz') v[k] -= 36 * Math.round(v[k] / 36); return v; }, log = []; let i = 0, path = [], goal = null; const t0 = g.time;
  const go = (to, r, max) => { goal = to; path = d.graph(g.walker.pos, to); i = 0; let slow = 0, aside = 0, sgn = 1; l.walk(() => { const p = g.walker.pos; while (i < path.length - 1 && near(p, path[i]).length() < 1.8) i++; const v = near(p, i < path.length - 1 ? path[i] : goal).normalize(); slow = g.walker.speed < 1 ? slow + 1 : 0; if (slow > 30) { aside = 40; slow = 0; sgn = -sgn; } return aside-- > 0 ? v.applyAxisAngle(g.walker.up, sgn * 1.4) : v; }); return step(max, () => near(g.walker.pos, to).length() < r); };
  let side = 1; for (const [k, t] of g.world.tesserae.entries()) { const s = Math.sign(l.v(Math.cos(0), 0, 0).x * (d.foot(t.p, 1).p.distanceTo(t.p) < d.foot(t.p, -1).p.distanceTo(t.p) ? 1 : -1)); if (s !== side) { go(d.GATE, 2.6, 6000); const u = g.walker.up.clone(); l.walk(() => { const a = near(g.walker.pos, d.GATE); return g.world.debug.side === side ? a.normalize().addScaledVector(u, -1.2) : a.negate().addScaledVector(u, -.4); }); step(900, () => g.world.debug.side === s && near(g.walker.pos, d.GATE).length() > 3); side = s; } const n = go(t.p, .7, 6000); log.push(`${k}:${near(g.walker.pos, t.p).length().toFixed(1)}m ${(n / 60).toFixed(0)}s`); }
  const left = log.filter((x) => +x.split(':')[1].split('m')[0] > 1); return { ok: !left.length, minutes: +((g.time - t0) / 60).toFixed(1), log };
}
