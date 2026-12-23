// node tools/twins.mjs [part of a name…] : the wonders of the Twin Labyrinths, each reached in more than one way by a walker who has only keys, a mouse and its wheel.
// Every way starts in a fresh game. The pilot knows the maze, but all it can do is press, let go, move and scroll. Exits 1 when a way does not lead there.
import { open } from './harness.mjs';
const WAYS = {
  'twin: stand on the first window': `P.go(D.HUB, { near: .5 }); P.rest(1.6)`,
  'twin: in short visits to three windows, jumping': `for (const c of [0, 1, 0, 2, 0, 1]) { P.go(D.LENSES[c], { near: 1.2, run: true, hop: 1.1 }); P.rest(.45); }`,
  'cross: straight in, forwards': `P.go(D.GATE, { near: 3 }); P.gate()`,
  'cross: running, with a jump, backwards': `P.go(D.GATE, { near: 3, run: true }); P.gate({ back: true, run: true, hop: .8 })`,
  'home: along the milestones': `P.along(road)`,
  'home: against the milestones, running, camera far': `P.zoom(6); P.along([...road].reverse(), { run: true })`,
  'home: a way of their own, with pauses and jumps': `const s = D.plan.stones[0].p; P.go(s, { near: 1 }); P.along(P.straight(0), { hop: 2.3, rest: 9 })`,
  'chime: the plates of the pearl maze': `P.each(D.bells.map((b) => b.there.p), {}); P.rest(16)`,
  'chime: from the bells of the teal maze, running, the other way round': `P.go(D.GATE, { near: 3, run: true }); P.gate(); P.each([...D.bells].reverse().map((b) => b.here.p), { run: true, inOrder: true }); P.rest(16)`,
  'pool: the four on the pearl side': `P.each(pools(1), {}); P.rest(8)`,
  'pool: the four on the teal side, running, against the stream, only just in the water': `P.go(D.GATE, { near: 3 }); P.gate(); P.each(pools(-1).reverse(), { run: true, near: 1.2, inOrder: true, hop: 1.7 }); P.rest(8)`,
  'bloom: walk on pearl, find it on teal': `P.along(road); P.go(D.GATE, { near: 3 }); P.gate(); P.flowers()`,
  'bloom: walk on teal, find it on pearl, running, with pauses': `P.go(D.GATE, { near: 3 }); P.gate(); P.along(rail, { run: true }); P.along(rail, { run: true }); P.go(D.GATE, { near: 3 }); P.gate(); P.flowers({ run: true, rest: 7 })`,
};
const PILOT = `
  const g = game, D = g.world.debug, w = g.walker, L = 36, V = w.pos.constructor, paths = D.plan.z.paths, bar = [{ p: D.GATE, r: 3.4 }], id = ID, side = () => g.world.debug.side; g.pipe.adaptive = false; g.orbit.intro = 0;
  const fold = (p, c) => p.clone().set(p.x - L * Math.round((p.x - c.x) / L), p.y - L * Math.round((p.y - c.y) / L), p.z - L * Math.round((p.z - c.z) / L));
  const held = new Set(), press = (...k) => { for (const c of [...held]) if (!k.includes(c)) { held.delete(c); dispatchEvent(new KeyboardEvent('keyup', { code: c })); } for (const c of k) if (!held.has(c)) { held.add(c); dispatchEvent(new KeyboardEvent('keydown', { code: c })); } };
  const mouse = (x, y = 0) => dispatchEvent(new PointerEvent('pointermove', { movementX: x, movementY: y })), tap = (c) => { dispatchEvent(new KeyboardEvent('keydown', { code: c })); dispatchEvent(new KeyboardEvent('keyup', { code: c })); };
  g.canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' })); let ticks = 0, sinceHop = 0, sinceRest = 0; const tick = () => { ticks++; g.update(1 / 60); return ticks > 60 * 420 || g.got(id); };
  // turns the camera towards d (or away from it) and holds the key that goes there
  const head = (d, o = {}) => { const c = g.orbit, f = d.clone().addScaledVector(c.up, -d.dot(c.up)); if (f.lengthSq() < 1e-6) return; f.normalize(); if (o.back) f.negate(); const a = Math.atan2(c.dir.clone().cross(f).dot(c.up), f.dot(c.dir)); mouse(Math.max(-40, Math.min(40, -a / .0028 * .12)));
    const k = Math.abs(a) < 1 ? [o.back ? 'KeyS' : 'KeyW'] : [(a > 0) !== !!o.back ? 'KeyA' : 'KeyD']; if (o.run) k.push('ShiftLeft'); press(...k); if (o.hop && (sinceHop += 1 / 60) > o.hop) { sinceHop = 0; tap('Space'); } if (o.rest && (sinceRest += 1 / 60) > o.rest) { sinceRest = 0; P.rest(1.5); } };
  const P = {
    rest(s) { press(); for (let i = 0; i < s * 60; i++) if (tick()) return; },
    zoom(n) { for (let i = 0; i < Math.abs(n); i++) g.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 * Math.sign(n), cancelable: true })); },
    go(goal, o = {}) { const F = paths.field(goal, bar); for (let n = 0; n < 60 * 90; n++) { const q = fold(goal, w.pos), d = q.clone().sub(w.pos); if (d.length() < (o.near ?? .6) || o.until?.()) break; head((d.length() < 2.4 ? d : paths.ahead(F, w.pos, 2).clone().sub(w.pos)), o); if (tick()) break; } press(); },
    each(list, o = {}) { let left = [...list]; while (left.length && !g.got(id) && ticks < 60 * 420) { const F = paths.field(w.pos), q = o.inOrder ? left[0] : left.reduce((a, b) => F[paths.nearest(a)] < F[paths.nearest(b)] ? a : b); P.go(q, o); left = left.filter((x) => x !== q); } },
    along(list, o = {}) { P.go(list[0], { near: 1.2, run: o.run }); for (let i = 1, n = 0; i < list.length && n < 60 * 200; n++) { let d = fold(list[i], w.pos).sub(w.pos); if (d.length() < 1.4) { i++; continue; } head(d, o); if (tick()) break; } press(); },
    gate(o = {}) { const from = side(), up = w.up.clone(); for (let n = 0; n < 60 * 25; n++) { const d = fold(D.GATE, w.pos).sub(w.pos); if (side() !== from && d.length() > 4 && w.grounded) break; head((side() === from ? d.normalize().addScaledVector(up, -1.2) : d.negate().addScaledVector(up, -.4)).projectOnPlane(w.up), side() === from ? o : { ...o, hop: 0 }); if (tick()) break; } press(); },
    flowers(o = {}) { for (let n = 0; n < 200 && !g.got(id) && ticks < 60 * 420; n++) { const W = D.garden.waiting(side()); if (!W.length) break; const F = paths.field(w.pos), q = W.reduce((a, b) => F[paths.nearest(a.p)] < F[paths.nearest(b.p)] ? a : b); P.go(q.p, { near: 1.1, ...o }); } },
    /** Out along one axis of the lattice and never back. */
    straight(axis) { const e = new V(); e.setComponent(axis, 1); return paths.loop(w.pos, (p) => fold(p, D.GATE).distanceTo(D.GATE) > 3.4, e); },
  };
  const road = D.plan.road.filter((_, i) => i % 4 === 0).map((r) => r.p), rail = D.plan.rail.filter((_, i) => i % 4 === 0).map((r) => r.p), pools = (s) => D.falls.basins.filter((b) => b.side === s).map((b) => b.at); road.push(...road.slice(0, 5)); rail.push(rail[0]);
`;
const ask = process.argv.slice(2), todo = Object.entries(WAYS).filter(([n]) => !ask.length || ask.some((a) => n.includes(a))); let bad = 0;
const one = async () => { for (let e; (e = todo.shift());) { const [name, js] = e, id = name.split(':')[0], { browser, page } = await open({ w: 9, width: 480, height: 270 });
  const r = await page.evaluate(new Function(`${PILOT.replace('= ID,', `= '${id}',`)} g.update(1 / 60); ${js}; return { got: g.got(id), t: ticks / 60, walked: w.travelled, dist: +g.orbit.dist.toFixed(1), garden: D.garden.woken, rung: D.bells.filter((b) => b.rung).length, lit: D.falls.basins.filter((b) => b.lit).length, tape: +D.line.out.toFixed(0) };`)).catch((x) => ({ err: x.message.slice(0, 600) }));
  if (!r.got) bad++; console.log(r.got ? 'ok  ' : 'NOT ', name.padEnd(84), r.err ?? `${r.t.toFixed(0)} s, ${r.walked.toFixed(0)} m${r.got ? '' : ' ' + JSON.stringify(r)}`); await browser.close(); } };
await Promise.all([one(), one(), one()]); process.exit(bad ? 1 : 0);
