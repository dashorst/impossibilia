// node tools/tower.mjs [names…] [--shots dir] : reaches every wonder of world 10 in two ways or more, with the W key, Shift, Space and the mouse only. The camera is turned to where the walk goes, as a player does. Exits 1 when a way does not lead there.
import { mkdirSync, writeFileSync } from 'node:fs'; import { open } from './harness.mjs';
const A = process.argv.slice(2), at = A.indexOf('--shots'), dir = at < 0 ? null : A.splice(at, 2)[1]; if (dir) mkdirSync(dir, { recursive: true });
/** Steps: ring n turns along the path (r: how far out), to [turn, radius], in/out of the tower, pillar n turns inside, wait, jump, look: turn the camera by so much. */
const WAYS = {
  'year on foot': ['year', 'ring 4.1'], 'year backwards, running': ['year', 'run', 'ring -4.1'],
  'year with detours': ['year', 'ring .8', 'wait 6', 'ring -.3', 'ring 1.1 31', 'jump', 'ring .4 9.5', 'ring .6', 'enter', 'wait 2', 'leave', 'run', 'ring 2.6'],
  'self, turning back after half a round': ['self', 'ring .6', 'ring -.6'], 'self, running and far off': ['self', 'zoom 13', 'run', 'ring 1.3', 'wait 5', 'ring -.8'], 'self, starting backwards': ['self', 'ring -.7', 'ring .6'],
  'self, after a year': ['self', 'ring 4.13'], 'self, off the path': ['self', 'ring .7 20', 'ring -.6 20'],
  'door, once round': ['door', 'ring .605', 'enter', 'pillar 1', 'leave'], 'door, the other way, running': ['door', 'run', 'ring -.395', 'enter', 'pillar -2', 'leave'],
  'rooms in one visit': ['rooms', 'ring .605', 'enter', 'pillar 3.1'], 'rooms, one each season': ['rooms', 'ring .605', 'enter', 'leave', 'ring 1', 'enter', 'leave', 'ring 1', 'enter', 'leave', 'ring 1', 'enter'],
  'prints round the tower': ['prints', 'ring 4.2'], 'prints by way of the pillar': ['prints', 'ring -.395', 'enter', 'pillar 4', 'leave', 'ring .2'], 'prints, running beside the path': ['prints', 'run', 'ring 4.3 15.5'],
  'seed, from spring to autumn': ['seed', 'ring .36', 'to .2546 17.6', 'ring 2'], 'seed by way of the pillar': ['seed', 'ring .36', 'to .2546 17.6', 'ring .245', 'enter', 'pillar 2', 'leave', 'ring -.245'], 'seed with a jump, from summer': ['seed', 'run', 'ring 1.36', 'jump', 'to .2546 17', 'jump', 'ring 2'],
};
const pick = Object.keys(WAYS).filter((k) => !A.length || A.some((a) => k.includes(a))); let bad = 0;
const one = async (name) => { const [id, ...steps] = WAYS[name], { browser, page, errors } = await open({ w: 10, width: dir ? 1600 : 480, height: dir ? 900 : 270 });
  const r = await page.evaluate(async ({ id, steps, pics }) => {
    const g = window.game, k = g.walker, o = g.orbit, T = Math.PI * 2, key = (t, code) => dispatchEvent(new KeyboardEvent(t, { code })), order = [], shots = []; g.on('wonder', (e) => order.push(e.id)); g.sheet.call = () => {}; o.intro = 0; o.want = o.dist = 11; let t = 0, r = 12.6;
    const step = async () => { g.update(1 / 60); t += 1 / 60; if (Math.round(t * 60) % 900 === 0) await new Promise((f) => setTimeout(f, 0)); }, L = () => g.world.debug.L;
    // W down, and the mouse turned towards the aim at no more than a hand does
    const walk = async (aim, done, limit = 120) => { const from = t; while (!done() && t - from < limit && !g.got(id)) { const p = aim(), dx = p[0] - k.pos.x, dz = p[1] - k.pos.z, a = Math.atan2(o.dir.z * dx - o.dir.x * dz, o.dir.x * dx + o.dir.z * dz); key(Math.abs(a) < 1 ? 'keydown' : 'keyup', 'KeyW'); g.input.yaw += Math.max(-2.6, Math.min(2.6, a * 5)) / 60; await step(); } key('keyup', 'KeyW'); if (!g.got(id) && !done()) return `no end to it at ${k.pos.toArray().map((x) => x.toFixed(1))}`; };
    const pt = (a, q) => [Math.cos(a) * q, Math.sin(a) * q], near = (p, d) => () => Math.hypot(k.pos.x - p[0], k.pos.z - p[1]) < d, wait = async (s) => { for (let i = 0; i < s * 60 && !g.got(id); i++) await step(); };
    const round = (n, q, lead) => { const to = L() + n, d = Math.sign(n); return walk(() => pt(Math.atan2(k.pos.z, k.pos.x) + d * lead, q), () => (to - L()) * d <= 0, 200); }; let fault = null;
    await wait(1); for (const s of steps) { if (g.got(id) || fault) break; const [c, x, y] = s.split(' ');
      if (c === 'run') key('keydown', 'ShiftLeft'); else if (c === 'zoom') o.want = +x; else if (c === 'wait') await wait(+x); else if (c === 'jump') { key('keydown', 'Space'); await wait(1); }
      else if (c === 'ring') fault = await round(+x, +(y ?? r), .22); else if (c === 'pillar') fault = await round(+x, 2.3, .5); else if (c === 'to') fault = await walk(() => pt(+x * T, +y), near(pt(+x * T, +y), .8), 25);
      else if (c === 'enter') { for (const q of [9.5, 2.6]) fault ??= await walk(() => [-q, 0], near([-q, 0], .7), 25); } else if (c === 'leave') { for (const q of [3.6, 6.5, 9.5]) fault ??= await walk(() => [-q, 0], near([-q, 0], .8), 25); } }
    await wait(12); const got = g.got(id); if (pics) { for (let i = 0; i < 50; i++) { g.update(1 / 60); g.draw(); } shots.push(g.canvas.toDataURL('image/jpeg', .9)); }
    return { got, t: +t.toFixed(0), fault, order, at: k.pos.toArray().map((x) => +x.toFixed(1)), L: +L().toFixed(2), planted: g.world.debug.planted, selves: got ? undefined : g.world.debug.selves, shots };
  }, { id, steps, pics: !!dir }).catch((e) => ({ err: e.message.slice(0, 700), shots: [] }));
  r.shots.forEach((u) => writeFileSync(`${dir}/${name.replace(/[^a-z]+/g, '-')}.jpg`, Buffer.from(u.split(',')[1], 'base64'))); delete r.shots; if (!r.got || errors.length) bad++; console.log(r.got ? 'ok ' : 'BAD', name.padEnd(40), JSON.stringify(r), errors.slice(0, 2).join('\n')); await browser.close(); };
const queue = [...pick]; await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await one(queue.shift()); })); console.log(`${pick.length - bad}/${pick.length} ways lead there`); process.exit(bad ? 1 : 0);
