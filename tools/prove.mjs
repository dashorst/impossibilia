// node tools/prove.mjs <world> [wonder...] : walks into every wonder with walking input only and reports when it fired.
// A proof file returns { id: { at(g), script(g, dt), camera?(g), seconds } }; nothing in it may call wonder().
import { readFileSync } from 'node:fs';
import { open } from './harness.mjs';
const [w, ...only] = process.argv.slice(2), src = readFileSync(new URL(`./proofs/w${w}.js`, import.meta.url), 'utf8');
const { browser, page, errors } = await open({ w, width: 480, height: 270 });
const ids = only.length ? only : await page.evaluate((s) => Object.keys(new Function('g', s)(game)), src);
let bad = 0;
for (const id of ids) {
  const r = await page.evaluate(([s, id, w]) => {
    const g = window.game; g.save.found = {}; g.save.tiles = {}; g.load(w - 1); const p = new Function('g', s)(g)[id]; p.at?.(g); const early = [];
    g.script = (g, dt) => p.script(g, dt); let t = 0; const limit = p.seconds ?? 120;
    while (t < limit && !g.got(id)) { p.camera?.(g); g.update(1 / 60); t += 1 / 60; for (const f of g.save.found[g.world.key] ?? []) if (!early.includes(f)) early.push(f); }
    return { ok: g.got(id), t: +t.toFixed(1), walked: +g.walker.travelled.toFixed(0), fired: early, note: p.note?.(g) };
  }, [src, id, w]);
  if (!r.ok) bad++; console.log(r.ok ? 'FIRED ' : 'SILENT', id.padEnd(8), `after ${r.t}s, ${r.walked} m walked; fired so far: ${r.fired.join(' ')}`, r.note ?? '');
}
if (errors.length) console.log('ERRORS', errors.slice(0, 3).join('\n')); await browser.close(); process.exit(bad ? 1 : 0);
