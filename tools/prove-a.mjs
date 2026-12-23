// node tools/prove.mjs <world> [name ...] : walks into every wonder with walking input only and reports what fired.
// tools/proofs/w<world>.js is an object of async (t) => {...}; each entry gets a fresh page and must make its own wonder fire.
import { readFileSync } from 'node:fs';
import { open } from './harness.mjs';
const [w, ...only] = process.argv.slice(2), src = readFileSync(new URL(`./proofs/w${w}.js`, import.meta.url), 'utf8');
const names = [...src.matchAll(/^  async (\w+)\(/gm)].map((m) => m[1]).filter((n) => !only.length || only.includes(n));
let bad = 0;
const run = async (name) => {
  const { browser, page, errors } = await open({ w, width: 640, height: 360 });
  const r = await page.evaluate(async ({ src, name }) => {
    const g = window.game, V = (x = 0, y = 0, z = 0) => g.walker.pos.clone().set(x, y, z), log = []; g.on('wonder', (e) => log.push(`${e.id} at ${(ticks / 60).toFixed(0)}s after ${g.walker.travelled.toFixed(0)}m`)); let ticks = 0;
    const step = async (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); if (++ticks % 120 === 0) { if (ticks % 480 === 0) g.draw(); await new Promise((r) => setTimeout(r, 0)); } } };
    const t = { g, V, step, log, got: (id) => log.some((l) => l.startsWith(id + ' ')), note: (s) => log.push(`(${s})`),
      /** Walk to a point with walking input. `aim` may return a moving target. */
      async go(aim, o = {}) { const at = typeof aim === 'function' ? aim : () => aim; let left = (o.max ?? 25) * 60; g.script = () => { const d = at().clone().sub(g.walker.pos); d.addScaledVector(g.walker.up, -d.dot(g.walker.up)); return { wish: d.normalize(), run: o.run ?? true }; };
        while (left-- > 0) { await step(1); if (o.until ? o.until() : at().distanceTo(g.walker.pos) < (o.near ?? .7)) { g.script = () => ({ wish: V(), run: false }); return true; } } g.script = () => ({ wish: V(), run: false }); log.push(`(gave up at ${g.walker.pos.toArray().map((x) => x.toFixed(1))})`); return false; } };
    /** Pick up tessera i on foot, stepping aside when something is in the way. */
    t.fetch = async (i, max = 30) => { const had = () => (g.save.tiles[g.world.key] ?? []).includes(i), p = () => g.world.tesserae[i].p, w = g.walker; let side = 1, turn = 0, was = w.pos.clone();
      g.script = () => { const d = p().clone().sub(w.pos); d.addScaledVector(w.up, -d.dot(w.up)).normalize(); return { wish: turn > 0 ? d.applyAxisAngle(w.up, side * 1.25) : d, run: true }; };
      for (let k = 0; k < max * 4 && !had(); k++) { await step(15); if (turn > 0) turn--; else if (w.pos.distanceTo(was) < .5) { side = -side; turn = 3 + (k % 4) * 2; } was = w.pos.clone(); } g.script = () => ({ wish: V(), run: false }); if (!had()) log.push(`(tessera ${i} missed: tile ${p().toArray().map((x) => x.toFixed(1))}, walker ${w.pos.toArray().map((x) => x.toFixed(1))})`); return had(); };
    g.script = () => ({ wish: V(), run: false }); await step(2); const all = new Function(`return ${src}`)(); const out = await all[name](t); if (!log.some((l) => l.startsWith(name + ' ')) && out !== true) log.push(`ended at ${g.walker.pos.toArray().map((x) => x.toFixed(1))} up ${g.walker.up.toArray().map((x) => x.toFixed(1))} ${JSON.stringify(g.world.debug ?? {}, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v).slice(0, 500)}`); return { log, out: out ?? null };
  }, { src, name }).catch((e) => ({ log: [], err: e.message.slice(0, 600) }));
  const ok = r.log.some((l) => l.startsWith(name + ' ')) || r.out === true; if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${r.err ?? r.log.join('; ')}${r.out && r.out !== true ? ' ' + JSON.stringify(r.out) : ''}`); if (errors.length) console.log('  errors', errors[0].slice(0, 300)); await browser.close();
};
await Promise.all(names.map(run)); process.exit(bad ? 1 : 0);
