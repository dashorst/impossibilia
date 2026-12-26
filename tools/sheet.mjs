// node tools/sheet.mjs [worlds] [--shots dir] ; finishes a place at its door, waits for the sheet to the next one, leans on it and turns back, and then walks into it
import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from './harness.mjs';
const a = process.argv.slice(2), dir = a.includes('--shots') ? a[a.indexOf('--shots') + 1] : null, ws = /^[\d,]+$/.test(a[0] ?? '') ? a[0].split(',').map(Number) : [4, 5, 6, 7, 9, 10] /* the others have a gate */; if (dir) mkdirSync(dir, { recursive: true });
let bad = 0;
for (const w of ws) {
  const { browser, page, errors } = await open({ w, width: 1280, height: 720 });
  const r = await page.evaluate(async (w) => {
    const g = window.game, s = g.sheet, wait = (ms) => new Promise((r) => setTimeout(r, ms)), shots = [], snap = async () => { for (let i = 0; i < 12; i++) { g.update(1 / 60); g.draw(); if (i % 4 === 0) await wait(0); } shots.push(g.canvas.toDataURL('image/jpeg', .85)); };
    for (let i = 0; i < 420; i++) g.update(1 / 60); const seen = []; g.on('leave', (e) => seen.push(e.index)); g.on('sheet', (e) => seen.push(`sheet ${e.index}`));
    for (const x of g.world.wonders) g.wonder(x.id); let t = 0; for (; t < 60 * 60 && !s.shown; t++) g.update(1 / 60); if (!s.shown) return { t: t / 60, shown: false, seen, shots }; await wait(400);
    for (let i = 0; i < 130; i++) g.update(1 / 60); await snap();
    // walk straight at it: the aim is taken again every frame until it fills the view, as a player would
    let aim = null; g.script = () => { const k = g.walker, f = s.near(g).clone().negate(); f.addScaledVector(k.up, -f.dot(k.up)); if (!aim || f.length() > 1.2 * k.scale) aim = f.normalize(); return { wish: aim.clone() }; }; const into = g.script; let lean = 0, back = 0; for (; lean < 60 * 25 && s.sunk < .5 && !g.leaving; lean++) g.update(1 / 60); await snap(); const deep = +s.sunk.toFixed(2); g.script = () => { const k = g.walker, f = s.near(g); return { wish: f.addScaledVector(k.up, -f.dot(k.up)).normalize() }; }; for (; back < 90; back++) g.update(1 / 60); const letGo = !g.leaving && s.sunk === 0 && s.shown, off = +s.near(g).length().toFixed(2); g.script = into; let near = 1e9, u = 0, held = 0; for (; u < 60 * 25 && !g.leaving; u++) { g.update(1 / 60); near = Math.min(near, s.near(g).length()); if (s.sunk) held++; }
    const to = g.pending; return { t: +(t / 60).toFixed(1), shown: true, near: +near.toFixed(2), walked: +(u / 60).toFixed(1), deep, letGo, off, held: +(held / 60).toFixed(2), to, seen, shots };
  }, w).catch((e) => ({ err: e.message.slice(0, 600), shots: [] }));
  const ORDER = [0, 1, 2, 7, 4, 5, 8, 6, 3, 9], ok = r.to === ORDER[(ORDER.indexOf(w - 1) + 1) % 10] && r.letGo; if (!ok || errors.length) bad++; r.shots?.forEach((u, i) => dir && writeFileSync(`${dir}/${w}-${i}.jpg`, Buffer.from(u.split(',')[1], 'base64'))); delete r.shots; console.log(ok ? 'ok ' : 'BAD', w, JSON.stringify(r), errors.slice(0, 2).join('\n')); await browser.close();
}
process.exit(bad ? 1 : 0);
