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
