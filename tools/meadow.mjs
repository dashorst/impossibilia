// node tools/meadow.mjs [name…] : a player with nothing but keys and mouse reaches the wonders of the one-sided meadow in different ways, leaves the well on the other side with the picture upright, and walks into everything that stands there from all sides.
// Prints per way how long it took and what the tape showed; exits 1 when one fails.
import { open } from './harness.mjs';
const WAYS = {
  // through the well
  'through: up the steps at noon': 'at(1, 6); drag(0, 40); await go(1, 8)',
  'through: at a run by night, key held all the way': 'at(-1, 9); key("ShiftLeft"); await go(-1, 9)',
  'through: a jump over the rim from the side, eye far': 'at(1, 6, 2.4); wheel(700); for (let i = 0; i < 40 && !W.falling; i++) { key("KeyW"); aim(top(1)); await run(.25); if (near(1) < 3) tap("Space"); } off(); await run(7)',
  'through: a hop from the rim, eye close': 'at(-1, 6); wheel(-500); for (let i = 0; i < 14; i++) { aim(top(-1)); key("KeyW"); await run(.15); if (near(-1) < 2.2) { off("KeyW"); await run(.5); tap("Space"); key("KeyW"); await run(.4); } if (W.falling) break; } off(); await run(7)',
  'through: from far out': 'at(1, 7); wheel(1700); await run(1); await go(1, 9)',
  'through: and straight back': 'at(1, 6); await go(1, 7); off(); g.save.found.meadow = []; await go(-1, 9)',
  // looking into it
  'well: standing still beside it at noon': 'at(1, 2.6, 2.2); await run(7)', 'well: standing still by night, on the side of the roof': 'at(-1, 2.8, 5.6); await run(7)',
  'well: from beside it at noon': 'at(1, 2.6, 2.2); await look(1)', 'well: by night, eye far': 'at(-1, 2.6, 2.6); wheel(250); await look(-1)', 'well: from the rim, eye close': 'at(1, 2.5); wheel(-400); await look(1)',
  // the light on the fence
  'fence: leaning until it is back': 'g.put(P(1.1, -7), F(1.1), N(1.1)); for (let i = 0; i < 48; i++) { aim(P(U(), -14)); key("KeyW"); await run(.25); }',
  'fence: a touch at a run, then a stroll': 'g.put(P(5.9, 6), F(5.9), N(5.9)); key("ShiftLeft"); for (let i = 0; i < 6; i++) { aim(P(U(), 14)); key("KeyW"); await run(.25); } off("ShiftLeft"); for (let i = 0; i < 10; i++) { aim(P(U() + .1, 3)); await run(.5); } off(); await run(6)',
  'fence: standing against it': 'g.put(P(3.6, 7.6), F(3.6), N(3.6)); aim(P(3.6, 14)); key("KeyW"); await run(.6); off(); await run(12)',
  // both trees
  'twin: a jump past each': 'for (const [u, v] of [[TW.u, TW.v], [TW.u + 2 * Math.PI, -TW.v]]) { g.put(P(u - .3, v * .4), F(u), N(u)); key("ShiftLeft"); for (let i = 0; i < 12; i++) { aim(P(U() + .2, v * .3)); key("KeyW"); if (i === 4) tap("Space"); await run(.25); } }',
  // laps
  'under: with a stretch back in the middle': 'await lane(1, 150); await lane(-1, 20); await lane(1, 110)', 'under: the wrong way first, at a run': 'key("ShiftLeft"); await lane(1, 60); await lane(-1, 235)',
  // the edge
  'edge: at a run, leaving it for tiles eight metres off': 'await rim(1, 1, 470, 60)', 'edge: the other way, in two pieces': 'await rim(-1, -1, 150, 0); await lane(1, 20); await rim(-1, 1, 510, 90)',
  'traps': 'return traps()',
};
const run1 = async ([name, js]) => {
  const { browser, page, errors } = await open({ w: 5, width: 480, height: 270 });
  const r = await page.evaluate(async ({ name, js }) => {
    const g = game, k = g.walker, o = g.orbit, A = g.world.at, W = A.well, V = k.pos.constructor, HZ = 1 / 60, el = g.canvas, id = name.split(':')[0];
    let t = 0, found = 0, tape = 0, low = 1, dropped = 0, off0 = 0, gone = 0, seen = 0, worst = 1; const down = new Set();
    g.on('wonder', (e) => { if (e.id === id && !found) found = t; }); g.sheet.call = () => {}; o.intro = 0;
    const key = (c) => { if (!down.has(c)) { down.add(c); dispatchEvent(new KeyboardEvent('keydown', { code: c })); } }, off = (...c) => { for (const x of c.length ? c : [...down]) { down.delete(x); dispatchEvent(new KeyboardEvent('keyup', { code: x })); } }, tap = (c) => { dispatchEvent(new KeyboardEvent('keydown', { code: c })); dispatchEvent(new KeyboardEvent('keyup', { code: c })); };
    const drag = (x, y) => { el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'pen' })); dispatchEvent(new PointerEvent('pointermove', { movementX: x, movementY: y })); dispatchEvent(new PointerEvent('pointerup')); }, wheel = (d) => { for (let i = 0; i < Math.abs(d) / 100; i++) dispatchEvent(new WheelEvent('wheel', { deltaY: 100 * Math.sign(d), cancelable: true })); };
    const run = async (s) => { for (let i = 0; i < s * 60; i++) { g.update(HZ); t += HZ; tape = Math.max(tape, g.paid); const up = o.up.dot(k.up); off0 = up < .6 ? off0 + HZ : 0; dropped = Math.max(dropped, off0); const p = k.pos.clone().addScaledVector(k.up, .9).project(o.cam); seen++; if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z > 1) gone++; } if ((t | 0) % 20 === 0) await new Promise((r) => setTimeout(r, 0)); };
    // the mouse turns the view until what they want is straight ahead
    const aim = (p) => { const u = k.up, to = p.clone().sub(k.pos); to.addScaledVector(u, -to.dot(u)); const f = o.dir.clone().addScaledVector(u, -o.dir.dot(u)); drag(-Math.atan2(u.dot(new V().crossVectors(f, to)), f.dot(to)) / .0028, 0); };
    const P = (u, v) => A.point(u, v), N = (u) => A.normalAt(u, 0), F = (u) => A.frame(u).t, U = () => g.world.debug.here.u, TW = A.twin, base = (s) => W.mouths[s > 0 ? 0 : 1].base, top = (s) => new V().setFromMatrixPosition(base(s)), near = (s) => k.pos.distanceTo(top(s));
    const at = (s, d, side = 0) => { const m = W.mouths[s > 0 ? 0 : 1], a = m.steps + side / 2, p = new V(Math.sin(a) * d, 0, Math.cos(a) * d).applyMatrix4(m.base), e = m.base.elements; g.put(p, top(s).sub(p).normalize(), new V(e[4], e[5], e[6])); o.intro = 0; g.update(HZ); };
    const go = async (s, sec) => { let i = 0; for (; i < 60 && !W.falling; i++) { aim(top(s)); key('KeyW'); await run(.1); } await run(sec); };
    const look = async (s) => { const ax = A.wellSun.clone().multiplyScalar(-s); for (let i = 0; i < 90; i++) { const l = ax.clone().addScaledVector(k.up, -ax.dot(k.up)); aim(k.pos.clone().add(l)); drag(0, Math.max(-9, Math.min(9, (Math.asin(-ax.dot(o.up)) - o.pitch) / .0024))); await run(.05); } };
    const lane = async (d, m) => { const from = g.world.debug.cover; key('KeyW'); for (let i = 0; i < 1500 && Math.abs(g.world.debug.cover - from) * A.R < m; i++) { const u = U() + d * .07, w = Math.abs(Math.atan2(Math.sin(u / 2), Math.cos(u / 2))) > 2.95; aim(P(u, w ? .6 : A.lane(u))); await run(.1); } off('KeyW'); };
    // along the fence on one side; every `every` metres eight metres inwards and back
    const rim = async (side, d, m, every) => { let from = g.world.debug.cover, next = every, out = 0; key('ShiftLeft'); key('KeyW'); for (let i = 0; i < 4000; i++) { const done = Math.abs(g.world.debug.cover - from) * A.R; if (done > m || found) break; if (every && done > next) { next += every; out = 14; } const v = out-- > 0 ? (out > 7 ? 1.2 : 8.2) : 8.2; aim(P(U() + d * (out > 0 ? .03 : .08), side * v)); await run(.1); if (out === 6) low = Math.min(low, g.paid / Math.max(.001, g.world.debug.trodden / 240)); } off(); };
    const traps = async () => { const H = [.27, 1.3, 1.5, 1.71, 3.27], spots = [...H.map((u) => [u, -5.65, 'house']), [.72, -5.4, 'mill'], [0, 3.1, 'well'], [2, -3.1, 'well'], [.06, -3.6, 'bench'], [.98, 0, 'bench'], [2.04, -5.6, 'bench'], [2.96, 1, 'bench'], [.13, -5.4, 'tree'], [2.13, 5.4, 'tree']], bad = [], inside = []; let tries = 0;
      for (const [u, v, what] of spots) { const uu = u * Math.PI, c = P(uu, v); for (let i = 0; i < 20; i++) for (const miss of [0, 1.6, -1.6, 2.9, -2.9]) { const a = i / 20 * 6.2832, r = 6.5, su = uu + Math.cos(a) * r / A.R, sv = v + Math.sin(a) * r; if (Math.abs(sv) > 8.9) continue; { const q = P(su, sv), n = N(su), h = g.world.collider.cast(q.clone().addScaledVector(n, 3), n.clone().negate(), 6); if (h && h.dist < 2.75) { inside.push(`${what} ${u}`); continue; } } tries++; g.put(P(su, sv), F(su), N(su)); const aimAt = P(uu - Math.sin(a) * miss / A.R, v + Math.cos(a) * miss), go = (p, n, jump) => { for (let j = 0; j < n; j++) { const w = p.clone().sub(k.pos); w.addScaledVector(k.up, -w.dot(k.up)); g.script = () => ({ wish: w.lengthSq() > .04 ? w.normalize() : w.set(0, 0, 0), run: false, jump: jump && j === 60 }); g.world.move(g, w.lengthSq() > .04 ? w.normalize() : w, false, jump && j === 60, HZ); } };
        go(aimAt, 260, i % 3 === 0); if (W.falling) for (let j = 0; j < 600 && W.falling; j++) g.world.move(g, new V(), false, false, HZ);
        const p0 = k.pos.clone(), u0 = k.up.clone(), f0 = k.fwd.clone(), L = A.locate(p0, u0); let free = 0; for (let q = 0; q < 8 && free < 2; q++) { k.place(p0, f0, u0); g.world.placed(g); const b = q / 8 * 6.2832; go(P(L.u + Math.cos(b) * 9 / A.R, L.v + Math.sin(b) * 9), 110, false); if (k.pos.distanceTo(p0) > 2) free++; } g.script = null; if (free < 2) bad.push(`${what} ${u} from ${i * 18} deg, ${miss}: [${p0.toArray().map((x) => x.toFixed(1))}]`); } if (spots.indexOf(spots.find((s) => s[0] === u)) % 2) await new Promise((r) => setTimeout(r, 0)); }
      return { ok: !bad.length, tries, startedInSomething: inside.length, bad: bad.slice(0, 8), n: bad.length }; };
    const res = await new Function('g', 'k', 'W', 'P', 'N', 'F', 'U', 'TW', 'key', 'off', 'tap', 'drag', 'wheel', 'run', 'aim', 'top', 'near', 'at', 'go', 'look', 'lane', 'rim', 'traps', `return (async () => { ${js} })()`)(g, k, W, P, N, F, U, TW, key, off, tap, drag, wheel, run, aim, top, near, at, go, look, lane, rim, traps); if (res) return res;
    off(); await run(1); const upright = o.up.dot(k.up) > .99, L = A.locate(k.pos, k.up);
    return { ok: !!found && upright && k.grounded, found: +found.toFixed(1), tape: +tape.toFixed(2), tapeAway: low < 1 ? +low.toFixed(2) : undefined, upsideDown: +dropped.toFixed(2), outOfPicture: `${(100 * gone / seen).toFixed(1)}%`, at: [+(L.u / Math.PI).toFixed(2), +L.v.toFixed(1)], also: g.save.found.meadow, trodden: +(g.world.debug.trodden / 240).toFixed(2) };
  }, { name, js }).catch((e) => ({ ok: false, err: e.message.slice(0, 500) }));
  await browser.close(); return `${r.ok && !errors.length ? 'ok ' : 'BAD'} ${name.padEnd(56)} ${JSON.stringify(r)} ${errors.slice(0, 2).join(' ')}`; };
const pick = process.argv.slice(2), todo = Object.entries(WAYS).filter(([n]) => !pick.length || pick.some((p) => n.includes(p))), out = []; let bad = 0;
await Promise.all(Array.from({ length: 4 }, async () => { for (let w; (w = todo.shift());) { const l = await run1(w); if (l.startsWith('BAD')) bad++; console.log(l); } }));
process.exit(bad ? 1 : 0);
