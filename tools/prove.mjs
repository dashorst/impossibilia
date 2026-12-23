// node tools/prove.mjs <world> [wonder ...]   Plays each wonder of a world with walking and camera input only and reports whether it fired.
// Drivers live in tools/proofs/w<world>.mjs: { wonder: { from: '(g) => put the walker somewhere', drive: '(g, t) => input for this frame', secs } }.
import { open } from './harness.mjs';
const [w, ...only] = process.argv.slice(2), { proofs } = await import(`./proofs/w${w}.mjs`), ids = only.length ? only : Object.keys(proofs);
let bad = 0;
const one = async (id) => {
  const p = proofs[id], { browser, page, errors } = await open({ w, width: 480, height: 270 });
  const r = await page.evaluate(async ([id, from, drive, secs]) => {
    const g = window.game, log = []; g.on('wonder', (e) => log.push(e.id)); for (let i = 0; i < 4; i++) g.update(1 / 60);
    const f = (0, eval)(from), d = (0, eval)(drive); f(g); let t = 0, early = null; const mark = log.length;
    g.script = () => d(g, t) ?? {}; for (; t < secs && !log.slice(mark).includes(id); t += 1 / 60) { g.update(1 / 60); if (Math.round(t * 60) % 240 === 0) { g.draw(); await new Promise((r) => setTimeout(r, 0)); } }
    return { fired: log.includes(id), t: +t.toFixed(1), walked: +g.walker.travelled.toFixed(1), log, at: g.walker.pos.toArray().map((x) => +x.toFixed(2)), scale: +g.walker.scale.toFixed(3), early };
  }, [id, p.from, p.drive, p.secs]).catch((e) => ({ err: e.message.slice(0, 600) }));
  if (!r.fired) bad++; console.log(r.fired ? 'FIRED ' : 'MISSED', id.padEnd(9), JSON.stringify(r)); if (errors.length) { bad++; console.log('  ERRORS', [...new Set(errors)].slice(0, 2).join('\n')); } await browser.close();
};
const queue = [...ids]; await Promise.all([0, 1, 2].map(async () => { while (queue.length) await one(queue.shift()); })); process.exit(bad ? 1 : 0);
