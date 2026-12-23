// The street frame: rod axis a, up u, across c. Street 00 runs along x, up is y, across is z, its floor is y = 5, its middle z = 20.
async function wrap(g, step, l) {
  const L = 40, U = g.avatar.root.children[0].material.uniforms, M4 = g.orbit.cam.matrixWorld.constructor, res = [];
  const shot = () => { U.uFocus.value.copy(g.walker.pos).addScaledVector(g.walker.up, .9); g.world.camera(g, 0); g.draw(); const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height; const x = c.getContext('2d'); x.drawImage(g.canvas, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
  const move = (t, s) => { const M = new M4().makeTranslation(t[0] * L * s, t[1] * L * s, t[2] * L * s); g.walker.transform(M); g.orbit.transform(M); g.avatar.transform(M); g.avatar.update(g.walker, g.world.collider, g.time, 1e-9); g.world.update(g, 0); g.stepLamps(); };
  step(30); let ok = true; for (const t of [[1, 0, 0], [0, -1, 0], [2, 1, -1]]) { move(t, 0); const a = shot(); move(t, 1); const b = shot(); move(t, -1); let n = 0, mx = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > 12) n++; mx = Math.max(mx, d); } res.push(`${t}: ${(n / a.length * 100).toFixed(3)}% of samples differ by more than 12, max ${mx}`); if (n / a.length > .002) ok = false; }
  return { ok, res };
}
async function return_(g, step, l) { // walk along the pavement, never turning
  g.put(l.v(-15, 5, 18.9), l.v(1, 0, 0)); const a = g.walker.pos.clone(); l.walk(l.v(1, 0, 0)); const n = step(1500, () => l.has('return')); return { seconds: n / 60, metres: g.walker.travelled.toFixed(1), fromStart: g.walker.pos.distanceTo(a).toFixed(2), turns: g.world.debug.torus.turns.toArray() };
}
async function fall(g, step, l) { // out along the springboard, jump, keep the hands still
  const b = g.world.debug.board, x0 = b.x; g.put(l.v(x0, 5, b.z - 2.5), l.v(0, 0, 1)); step(30); const y0 = g.walker.pos.y; let jumped = false, low = 0; g.script = () => { const k = g.walker, j = !jumped && k.pos.z - b.z + 40 * Math.round((b.z - k.pos.z) / 40) > 1.2; jumped ||= j; return { wish: jumped && k.airTime > .45 ? l.v(0, 0, 0) : l.v(0, 0, 1), jump: j }; };
  let air = 0; const n = step(1200, () => { if (jumped && !g.walker.grounded) air++; return jumped && air > 3 && g.walker.grounded; }); return { board: b.toArray(), seconds: n / 60, airborne: air / 60, landed: g.walker.pos.toArray().map((q) => +q.toFixed(2)), up: g.walker.up.toArray(), turns: g.world.debug.torus.turns.toArray(), jumped };
}
async function round(g, step, l) { // straight across the street, over every edge that comes
  const out = []; for (const x of [-15, 13, -6, 16, 5]) { g.put(l.v(x, 5, 19), l.v(0, 0, 1)); const ups = []; l.walk(() => { const k = g.walker; const u = k.up.clone(); return l.v(1, 0, 0).cross(u).normalize(); }); const n = step(2600, () => { const u = g.walker.up.toArray().map(Math.round).join(''); if (ups.at(-1) !== u) ups.push(u); return l.has('round'); }); out.push([x, n, ups.slice(0, 24).join(' ')]); if (l.has('round')) break; } return out;
}
async function back(g, step, l) { // follow the one who walks ahead
  g.put(l.v(-15, 5, 18.8), l.v(1, 0, 0)); l.walk(l.v(1, 0, 0)); const n = step(900, () => l.has('back')); return { seconds: n / 60, x: g.walker.pos.x };
}
async function tram(g, step, l) { // step on at the stop, stand still, get off where it began
  const t = g.world.debug.trams[0]; g.put(l.v(t.s, 5, 23), l.v(0, 0, -1)); l.walk(l.v(0, 0, -1)); step(200, () => g.walker.body && ((g.walker.pos.z + 40) % 40) < 21.4); l.stop(); const on = !!g.walker.body, x0 = g.walker.pos.x; const n = step(1800, () => l.has('tram')); return { on, seconds: n / 60, from: x0, to: g.walker.pos.x, turns: g.world.debug.torus.turns.toArray() };
}
async function lamp(g, step, l) { // look at the lamp, climb the tower, stand in its light
  const d = g.world.debug, a = d.lampAt.clone(), up = l.v(0, 1, 0); g.put(a.clone().add(l.v(-3, -.1, 0)), l.v(1, 0, 0)); const go = (to, near, max) => { l.walk(() => { const k = g.walker, w = to.clone().sub(k.pos); w.x -= 40 * Math.round(w.x / 40); w.y -= 40 * Math.round(w.y / 40); w.z -= 40 * Math.round(w.z / 40); w.addScaledVector(k.up, -w.dot(k.up)); return w.normalize(); }); return step(max, () => { const w = to.clone().sub(g.walker.pos); w.x -= 40 * Math.round(w.x / 40); w.y -= 40 * Math.round(w.y / 40); w.z -= 40 * Math.round(w.z / 40); return w.length() < near; }); };
  const log = [go(a, 1.2, 400)]; const tw = d.towers.find((t) => t.r === 0 && t.k === 0); const foot = l.v(tw.x, 5, 23.75); // tower beside the street
  g.put(l.v(tw.x, 5, 20.2), l.v(0, 0, 1)); l.walk(l.v(0, 0, 1)); step(200, () => Math.abs(g.walker.up.y) < .5); log.push(g.walker.up.toArray()); l.walk(l.v(0, 1, 0)); step(500, () => g.walker.up.y < -.5); log.push(g.walker.up.toArray(), g.walker.pos.toArray()); log.push(go(d.poolAt, .8, 600)); return log;
}
async function tesserae(g, step, l) { // from one to the next on foot: along streets, over their edges, up the clock towers
  const D = g.world.debug, F = D.F, near = (a, b) => { const v = b.clone().sub(a); for (const k of 'xyz') v[k] -= 40 * Math.round(v[k] / 40); return v; }, col = (M, i) => l.v(M.elements[i * 4], M.elements[i * 4 + 1], M.elements[i * 4 + 2]), S = [], log = [], t0 = g.time;
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) S.push({ r, k, a: col(F[r][k], 0), u: col(F[r][k], 1), z: col(F[r][k], 2), o: col(F[r][k], 3), next: [] });
  const local = (s, p) => { const v = near(s.o, p); return { x: v.dot(s.a), y: v.dot(s.u), z: v.dot(s.z) }; }, on = (s, p, u) => { const q = local(s, p); return u.dot(s.u) > .9 && Math.abs(q.y) < .5 && Math.abs(q.z) < 5.2; };
  for (const s of S) for (const t of S) if (s.r === t.r && Math.abs(s.u.dot(t.u)) < .1) s.next.push({ t });
  const T = D.towers.map((t) => { const s = S.find((q) => q.r === t.r && q.k === t.k); return { s, foot: s.o.clone().addScaledVector(s.a, t.x).addScaledVector(s.z, 3.75), mid: s.o.clone().addScaledVector(s.a, t.x).addScaledVector(s.z, 3.75).addScaledVector(s.u, 5) }; }); for (const a of T) for (const b of T) if (a !== b && near(a.mid, b.mid).length() < .3) a.s.next.push({ t: b.s, tower: a });
  const plan = (a, b) => { const q = [[a]], seen = new Set([a]), via = new Map(); while (q.length) { const p = q.shift(), e = p[p.length - 1]; if (e === b) return p.slice(1).map((s, i) => p[i].next.find((n) => n.t === s)); for (const n of e.next) if (!seen.has(n.t)) { seen.add(n.t); q.push([...p, n.t]); } } return null; };
  const go = (to, r, max) => { let slow = 0, aside = 0, sgn = 1; l.walk(() => { const w = g.walker, v = near(w.pos, to); v.addScaledVector(w.up, -v.dot(w.up)).normalize(); slow = w.speed < 1 ? slow + 1 : 0; if (slow > 20) { aside = 40; slow = 0; sgn = -sgn; } return aside-- > 0 ? v.applyAxisAngle(w.up, sgn * 1.3) : v; }); return step(max, () => near(g.walker.pos, to).length() < r); };
  let ok = true; for (const [i, t] of g.world.tesserae.entries()) { const w = g.walker, a = S.find((s) => on(s, w.pos, w.up)), b = S.find((s) => on(s, t.p, t.up)), t1 = g.time, p = a && b && plan(a, b), trace = [a ? `${a.r}${a.k}` : '?']; if (!p) { log.push(`${i}: no way ${!!a} ${!!b}`); ok = false; g.put(t.p.clone(), w.fwd.clone(), t.up.clone()); step(10); continue; }
    for (const n of p) { const from = S.find((s) => on(s, w.pos, w.up)); if (!from) break;
      if (n.tower) { const base = n.tower.foot.clone().addScaledVector(from.z, -2.6); go(base, .5, 1500); const top = from.u.clone(); l.walk(() => { const v = top.clone().addScaledVector(w.up, -top.dot(w.up)); return w.up.dot(top) > .5 ? near(w.pos, n.tower.foot).addScaledVector(top, 0).normalize() : v.normalize(); }); step(900, () => on(n.t, w.pos, w.up)); }
      else { const s = Math.sign(from.a.clone().cross(from.u).dot(n.t.u)), ax = from.a.clone(); let slow = 0, aside = 0, sgn = 1; l.walk(() => { slow = w.speed < 1 ? slow + 1 : 0; if (slow > 20) { aside = 50; slow = 0; sgn = -sgn * 1.3; } return aside-- > 0 ? ax.clone().multiplyScalar(Math.sign(sgn)) : ax.clone().cross(w.up).multiplyScalar(s).normalize(); }); step(1500, () => on(n.t, w.pos, w.up)); l.stop(); }
      trace.push(`${n.tower ? '^' : ''}${n.t.r}${n.t.k}${on(n.t, w.pos, w.up) ? '' : '!'}`); }
    go(t.p, .9, 1500); const d = near(w.pos, t.p).length(); log.push(`${i}: ${trace.join(' ')} ${d.toFixed(1)}m ${(g.time - t1).toFixed(0)}s`); if (d > 1) { ok = false; g.put(t.p.clone(), w.fwd.clone(), t.up.clone()); step(10); } }
  return { ok, minutes: +((g.time - t0) / 60).toFixed(1), log };
}
