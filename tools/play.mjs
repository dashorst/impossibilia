// node tools/play.mjs <world> [--shots]
// Plays a world from its spawn with walking input only, at walking speed, along the route the world describes. Prints when each
// wonder and tessera was reached and what it took to get there; exits 1 when one of them was not. --shots keeps a picture of each.
import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from './harness.mjs';
const args = process.argv.slice(2), shots = args.includes('--shots'), w = args.find((a) => !a.startsWith('-')) ?? '1', BATCH = 1500;
const { browser, page, errors } = await open({ w, width: shots ? 1600 : 640, height: shots ? 900 : 360 });

await page.evaluate(({ shots }) => {
  const g = window.game, W = g.world, V = g.walker.pos.constructor, HZ = 60, dt = 1 / HZ, log = [], failed = [], pictures = [];
  // without a route the walker tries the tesserae one after another, stepping aside when something is in the way
  const planned = !!W.route?.length, legs = planned ? W.route : W.tesserae.map((t) => t.p);
  let leg = 0, t = 0, legT = 0, still = 0, aside = 0, from = null, best = Infinity, last = { t: 0, m: 0 }, jumped = 0;
  const flat = (v) => v.addScaledVector(g.walker.up, -v.dot(g.walker.up)), where = () => g.walker.pos.toArray().map((x) => +x.toFixed(1));
  const note = (kind, name) => { const m = g.walker.travelled; log.push({ kind, name, t, m, dt: t - last.t, dm: m - last.m, at: where() }); last = { t, m }; if (shots) pictures.push(`${kind}-${name}`); };
  g.on('wonder', (e) => note('wonder', e.id)); g.on('tessera', (e) => note('tessera', e.index));
  const next = () => { leg++; legT = still = aside = 0; best = Infinity; from = null; };
  const give = (why) => { failed.push({ leg, why, at: where() }); next(); };
  g.sheet.call = () => {};   // a route is walked blind, and the way to the next place may hang across it
  g.script = () => {
    for (let guard = 0; guard < 8 && leg < legs.length; guard++) {
      const L = legs[leg], p = g.walker.pos; legT += dt; let press;
      if (typeof L === 'function') { press = L(g, dt); if (!press) { next(); continue; } } else {
        const d = flat(L.clone().sub(p)), r = d.length(); if (r < .45 || (!planned && W.tesserae[leg] && (g.save.tiles[W.key] ?? []).includes(leg))) { next(); continue; }
        if (r < best - .05) { best = r; still = 0; } else still += dt;
        if (!planned && still > 1.2) aside = aside > 0 ? -1.4 : 1.4; if (still > (planned ? 5 : 20)) { give(`no way on, ${r.toFixed(1)} m short`); continue; }
        press = { wish: d.normalize() }; if (!planned && aside && still > 1.2) press.wish.applyAxisAngle(g.walker.up, aside * (Math.floor(legT / 3) % 2 ? 1 : -1));
      }
      if (typeof L === 'function') { from ??= g.walker.travelled; if (g.walker.travelled - from > 1 || press.yaw || press.pitch || press.zoom) { from = g.walker.travelled; still = 0; } else still += dt; if (still > 40 || legT > 400) { give(`steering went nowhere for ${still.toFixed(0)} s`); continue; } }
      // what a player has: a direction along the ground no longer than one, one jump per press, and the camera
      const wish = press.wish ? flat(press.wish.clone()) : new V(); if (wish.length() > 1) wish.normalize();
      g.input.yaw += press.yaw ?? 0; g.input.pitch += press.pitch ?? 0; g.input.zoom += press.zoom ?? 0; const jump = !!press.jump && jumped <= 0; jumped = jump ? .4 : jumped - dt;
      return { wish, run: false, jump };
    }
    return { wish: new V(), run: false, jump: false };
  };
  window.play = async (n) => {
    const shotsNow = []; for (let i = 0; i < n && leg < legs.length; i++) { g.update(dt); t += dt; if (g.world !== W) { failed.push({ leg, why: `left for ${g.world.key}`, at: where() }); leg = legs.length; break; } if (pictures.length) { for (let k = 0; k < 24; k++) g.draw(); shotsNow.push([pictures.splice(0).join('+'), g.canvas.toDataURL('image/png')]); } }
    if (leg >= legs.length) for (let i = 0; i < HZ; i++) { g.update(dt); t += dt; }
    return { shotsNow, done: leg >= legs.length, leg, legs: legs.length, t, m: g.walker.travelled, at: where(), log: log.splice(0), failed: failed.splice(0), planned };
  };
}, { shots });

const pad = (s, n) => String(s).padStart(n), clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const about = await page.evaluate(() => { const W = window.game.world; return { key: W.key, name: W.name, wonders: W.wonders.map((x) => x.id), tiles: W.tesserae.length }; });
console.log(`${about.name} (${about.key}): ${about.wonders.length} wonders, ${about.tiles} tesserae, walking at 3.1 m/s`); console.log('                      at     took    walked    total');
const got = new Set(), t0 = Date.now(); let r, bad = [];
do {
  r = await page.evaluate((n) => window.play(n), BATCH);
  for (const e of r.log) { got.add(`${e.kind} ${e.name}`); console.log(`  ${e.kind.padEnd(8)}${String(e.name).padEnd(8)}${pad(clock(e.t), 7)}${pad(e.dt.toFixed(1) + ' s', 9)}${pad(e.dm.toFixed(0) + ' m', 10)}${pad(e.m.toFixed(0) + ' m', 9)}   at ${e.at.join(', ')}`); }
  for (const f of r.failed) { bad.push(f); console.log(`  STUCK   leg ${f.leg}: ${f.why}, at ${f.at.join(', ')}`); }
  for (const [name, url] of r.shotsNow) { mkdirSync('captures/play', { recursive: true }); writeFileSync(`captures/play/w${w}-${name}.png`, Buffer.from(url.split(',')[1], 'base64')); }
} while (!r.done);
const missing = [...about.wonders.map((x) => `wonder ${x}`), ...Array.from({ length: about.tiles }, (_, i) => `tessera ${i}`)].filter((x) => !got.has(x));
console.log(`${about.wonders.filter((x) => got.has(`wonder ${x}`)).length}/${about.wonders.length} wonders, ${about.tiles - missing.filter((x) => x.startsWith('tessera')).length}/${about.tiles} tesserae, ${r.m.toFixed(0)} m walked in ${clock(r.t)} (played in ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
if (!r.planned) console.log('this world has no route; the walker went for the tesserae in a straight line');
if (missing.length) console.log('NOT REACHED: ' + missing.join(', ')); if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 4).join('\n'));
await browser.close(); process.exit(missing.length || errors.length ? 1 : 0);
