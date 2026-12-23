// node tools/proofs/run.mjs <world number> <checks.js> [names...] : every check in a page of its own, all at once.
// A check is `name(g, step, lib)`; it moves the walker with walking input only and returns what it saw. A check named after a wonder must make that wonder fire.
import { BASE, open } from '../harness.mjs';
import { readFileSync } from 'node:fs';
const [w, file, ...only] = process.argv.slice(2), src = readFileSync(file, 'utf8'), names = [...src.matchAll(/^async function (\w+)/gm)].map((m) => m[1]).filter((n) => !only.length || only.includes(n));
let bad = 0; const { browser, page: first } = await open({ w, width: 960, height: 540 }); await first.close();
await Promise.all(names.map(async (n) => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), errors = []; page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(e.stack));
  await page.goto(`${BASE}?manual&fresh&w=${w}`); await page.waitForFunction(() => window.game?.world); await page.evaluate(() => { window.game.update(1 / 60); });
  const r = await page.evaluate(async ([src, n]) => {
    const g = window.game, V = g.walker.pos.constructor, fired = []; g.on('wonder', (e) => fired.push(`${e.id}@${g.time.toFixed(1)}s`));
    const step = (n, f) => { for (let i = 0; i < n; i++) { if (f && f(i)) return i; g.update(1 / 60); } return n; };
    const lib = { V, v: (x, y, z) => new V(x, y, z), fired, has: (id) => fired.some((f) => f.startsWith(id + '@')), walk: (d, run = false) => { g.script = () => ({ wish: d ? (typeof d === 'function' ? d() : d.clone()) : new V(), run }); }, stop: () => { g.script = () => ({ wish: new V() }); } };
    const f = new Function('return ' + src.slice(src.indexOf('async function ' + n)).split(/^async function (?!\b)/m)[0].split(/\nasync function /)[0])(); try { const out = await f(g, step, lib); return { out, fired }; } catch (e) { return { err: e.stack.slice(0, 600), fired }; }
  }, [src, n]);
  const wonder = await page.evaluate((n) => window.game.world.wonders.some((x) => x.id === n), n.replace(/_$/, '')), ok = !r.err && !errors.length && (wonder ? r.fired.some((f) => f.startsWith(n.replace(/_$/, '') + '@')) : r.out?.ok === true); if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${JSON.stringify(r)}${errors.length ? ' ERRORS ' + errors[0].slice(0, 600) : ''}`); await page.close();
}));
await browser.close(); process.exit(bad ? 1 : 0);
