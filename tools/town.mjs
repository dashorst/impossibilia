// node tools/town.mjs [part of a name…] : somebody with nothing but keys, mouse and wheel looks for the wonders of the sixth world, each in more than one way, always from where a visitor starts.
// Everything goes in as real events on the window. Exits 1 when a wonder does not come.
import { open } from './harness.mjs';
const only = process.argv.slice(2);
/** Legs in the page: { to } walks with W and steers with the mouse, { keys, turn, tilt, wheel } is anything else, null is done. `h` is the helper below. */
const WAYS = {
  'ball: walk up to it': ['ball', (h) => [h.ball({})]],
  'ball: brush past it sideways': ['ball', (h) => [h.turnTo(94, 6), h.ball({ side: true })]],
  'ball: back into it, running': ['ball', (h) => [h.turnTo(92, 8), h.ball({ back: true })]],
  'in: outward, only W held': ['in', (h) => [h.to(94, 0), h.turnTo(110, 0), h.hold(['KeyW'], 400)]],
  'in: inward, running, with pauses and steps back': ['in', (h) => [h.along(100, 0, -1, { until: 'in', fits: true, run: true })]],
  'fountain: look up along the water': ['fountain', (h) => [h.to(97, 3), h.to(100.8, 3), h.turnTo(104, 6.2), h.look(-.4), h.hold([], 4)]],
  'fountain: jump into the basin': ['fountain', (h) => [h.to(97, 4), h.to(101, 6.2), h.jump(104, 5.2), h.hold([], 4)]],
  'fountain: watch it come down from the other side': ['fountain', (h) => [h.to(97, 3), h.to(100, 9), h.hold(['KeyE'], .5), h.turnTo(104, 6.2), h.look(-.3), h.hold([], 4)]],
  'zoom: the wheel, all at once': ['zoom', (h) => [h.wheel(120, 8)]],
  'zoom: F, in bits, with a walk between': ['zoom', (h) => [h.hold(['KeyF'], 1), h.hold([], 2), h.hold(['KeyF', 'KeyW'], 1), h.hold([], 1), h.hold(['KeyF'], 6)]],
  'giant: up the steps to the eyepiece': ['giant', (h) => [h.to(94, 0), h.along(262, 0, 1), h.to(262, 1), h.to(262, 5.2), h.hold([], 8)]],
  'giant: at the edge of the platform, seen from far': ['giant', (h) => [h.to(94, 0), h.along(262, 0, 1), h.to(262, 1), h.to(262, 4.6), h.to(263, 5.9), h.wheel(120, .1), h.hold([], 8)]],
  'giant: from before the telescope, round its legs': ['giant', (h) => [h.to(94, 0), h.along(262, 0, 1), h.to(262, 1), h.to(262, 4.6), h.to(261, 5.2), h.to(261.2, 6), h.hold([], 9)]],
  'gate: knock when large, then come back small': ['gate', (h) => [h.to(94, 0), h.along(118, 0, 1), h.to(118, -2.4), h.to(118, -12), h.along(200, -12, 1), h.to(200, -15), h.gate(), h.to(200, -12), h.along(220, -12, 1), h.to(220, -10.9), h.to(220, 0), h.along(232, 0, 1), h.to(232, 2.4), h.to(232, 12.6), h.along(h.gateX, 12.6, 1), h.to(h.gateX, 13.6), h.to(200, -12)]],
  'gate: small first, and down the pier': ['gate', (h) => [h.to(94, 0), h.along(126, 0, 1), h.to(126, 2.4), h.to(126, 12.6), h.along(h.gateX, 12.6, 1), h.to(h.gateX, 13.6), h.to(200, -12)]],
};
const names = Object.keys(WAYS).filter((n) => !only.length || only.some((o) => n.includes(o))); let bad = 0;
const one = async (name) => { const [id, legs] = WAYS[name], { browser, page, errors } = await open({ w: 6, width: 320, height: 180 });
  const r = await page.evaluate(async ({ id, src }) => {
    const g = game, k = g.walker, o = g.orbit, el = g.canvas, V = k.pos.constructor, D = () => g.world.debug, down = new Set(), mod = (a, n) => ((a % n) + n) % n; g.pipe.adaptive = false; g.draw = () => {}; let t = 0, walked = 0, blocked = 0, worst = 0;
    const key = (code, on) => { if (on === down.has(code)) return; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true })); on ? down.add(code) : down.delete(code); }, keys = (want) => { for (const c of [...down]) if (!want.includes(c)) key(c, false); for (const c of want) key(c, true); };
    const mouse = (yaw, pitch) => { if (Math.abs(yaw) + Math.abs(pitch) < 1e-3) return; el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })); dispatchEvent(new PointerEvent('pointermove', { movementX: Math.round(-yaw / .0028), movementY: Math.round(pitch / .0024) })); dispatchEvent(new PointerEvent('pointerup', {})); };
    const place = (x, z) => { const q = D().at(mod(x, D().LEN), z); return [-2, -1, 0, 1, 2].map((n) => q.clone().applyMatrix4(D().G(n))).reduce((a, b) => b.distanceTo(k.pos) < a.distanceTo(k.pos) ? b : a); };
    const angle = (p) => { const d = p.clone().sub(k.pos).setY(0); return Math.atan2(o.dir.z * d.x - o.dir.x * d.z, o.dir.x * d.x + o.dir.z * d.z); }, far = (p) => p.clone().sub(k.pos).setY(0).length() / k.scale, cap = (a) => Math.max(-.06, Math.min(.06, a * .2)), walk = (p, more = []) => { const a = angle(p); mouse(cap(a), 0); keys(Math.abs(a) < .8 ? ['KeyW', ...more] : []); };
    const h = { gateX: mod(D().gateX, D().LEN),
      to: (x, z) => () => { const p = place(x, z); if (far(p) < .45) return true; walk(p); },
      along: (x, z, dir, q = {}) => () => { const at = mod(D().sx, D().LEN), left = mod((x - at) * dir, D().LEN); if (q.until ? g.got(q.until) : left < 1 || left > D().LEN - 6) return true; if (q.fits) { const c = t % 17; if (c > 14.5) { keys([]); return; } if (c > 12.5) { keys(['KeyS']); return; } } walk(place(at + dir * 2.5, z), q.run ? ['ShiftLeft'] : []); },
      turnTo: (x, z) => () => { const a = angle(place(x, z)); if (Math.abs(a) < .04) return true; keys([]); mouse(cap(a), 0); },
      look: (p) => () => { if (Math.abs(o.pitch - p) < .04) return true; keys([]); mouse(0, cap(p - o.pitch)); },
      hold: (c, s) => { let e = null; return () => { e ??= t + s; if (t >= e) return true; keys(c); }; },
      wheel: (dy, s) => { let e = null; return () => { e ??= t + s; if (t >= e) return true; keys([]); el.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true })); }; },
      jump: (x, z) => { let n = 0; return () => { const p = place(x, z); if (far(p) < .5) return true; walk(p, n++ % 40 === 8 ? ['Space'] : []); }; },
      gate: () => () => { if (D().knocked) return true; walk(place(200, D().gateZ)); },
      // whoever does not look at it: the keys that take them there with the eye where it is
      ball: ({ side, back }) => { let e = null; return () => { const b = D().ball; if (b.flying || b.size) { keys([]); e ??= t + 6; return t > e; } const a = angle(b.place); if (!side && !back) { walk(b.place); return; } const c = []; if (Math.cos(a) > .38) c.push('KeyW'); if (Math.cos(a) < -.38) c.push('KeyS'); if (Math.sin(a) > .38) c.push('KeyA'); if (Math.sin(a) < -.38) c.push('KeyD'); keys(back ? [...c, 'ShiftLeft'] : c); }; } };
    const list = new Function(`return (${src})`)()(h); g.update(1 / 60); o.intro = 0; let when = null, i = 0, was = k.pos.clone();
    for (; i < list.length && t < 700 && when === null; i++) for (const began = t; t - began < 420;) { const done = list[i](); g.update(1 / 60); t += 1 / 60; const step = was.distanceTo(k.pos) / k.scale; if (step < 1) walked += step; blocked = down.has('KeyW') && step < .008 ? blocked + 1 / 60 : 0; worst = Math.max(worst, blocked); was.copy(k.pos); if (g.got(id)) { when = t; break; } if (done) break; if (Math.round(t * 60) % 2400 === 0) await new Promise((r) => setTimeout(r, 0)); }
    return { when, t, walked, worst, astray: id === 'giant' && when !== null && !D().posed, leg: i, of: list.length, x: mod(D().sx, D().LEN), z: D().sz }; }, { id, src: legs.toString() }).catch((e) => ({ err: e.message }));
  await browser.close(); const ok = r.when != null && !r.astray && !errors.length; if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'NO '} ${name.padEnd(52)} ${r.err ?? (r.when == null ? `not after ${r.t.toFixed(0)} s, leg ${r.leg}/${r.of}, at x ${r.x.toFixed(1)} z ${r.z.toFixed(1)}` : `${r.when.toFixed(1).padStart(6)} s  ${r.walked.toFixed(0).padStart(4)} m  longest halt with W held ${r.worst.toFixed(1)} s${r.astray ? ', and they do not stand at the eyepiece' : ''}`)}${errors.length ? ' ' + errors[0].slice(0, 200) : ''}`); };
const queue = [...names]; await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) await one(queue.shift()); }));
process.exit(bad ? 1 : 0);
