// node tools/air.mjs [worlds] ; steps in the air: how many a jump holds with 0, 4, 8 and 12 tiles, and whether somebody with all twelve who climbs the air for a minute comes back to solid ground, without being fetched back while there is some below them
import { open } from './harness.mjs';
const ws = process.argv[2] ? process.argv[2].split(',').map(Number) : Array.from({ length: 10 }, (_, i) => i + 1); let bad = 0;
await Promise.all(ws.map(async (w) => {
  const { browser, page, errors } = await open({ w, width: 480, height: 270 });
  const r = await page.evaluate(async () => {
    const g = window.game, k = g.walker, V = k.pos.constructor, W = g.world; g.pipe.adaptive = false; g.sheet.call = () => {}; g.orbit.intro = 0; for (let i = 0; i < 300; i++) g.update(1 / 60);
    let s = 41 + g.index; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, have = (n) => { g.save.tiles[W.key] = Array.from({ length: n }, (_, i) => i); }, steps = []; let up = 0; const was = g.stepUp.bind(g); g.stepUp = () => { up++; was(); };
    for (const n of [0, 4, 8, 12]) { have(n); g.home(); for (let i = 0; i < 200; i++) g.update(1 / 60); up = 0; let t = 0; g.script = () => ({ jump: true }); g.update(1 / 60); g.script = () => ({ jump: t % 20 === 0 }); for (t = 1; t < 60 * 4 && (!k.grounded || t < 5); t++) g.update(1 / 60); steps.push(up); g.script = () => ({}); for (let i = 0; i < 400; i++) g.update(1 / 60); }
    // a minute of wandering through the air, six times
    const out = []; for (let run = 0; run < 6; run++) { g.home(); for (let i = 0; i < 200; i++) g.update(1 / 60); let dir = new V(), t = 0, high = 0, falls = 0, lost = 0; const p0 = k.pos.clone(); g.script = () => { if (t % 90 === 0) dir.set(R() - .5, R() - .5, R() - .5).addScaledVector(k.up, 0); const q = dir.clone().addScaledVector(k.up, -dir.dot(k.up)); return { wish: q.lengthSq() ? q.normalize() : q, run: R() < .7, jump: t % 18 === 0 }; };
      let back = 0; for (; t < 3600; t++) { const calm = g.pending === null; g.update(1 / 60); if (calm && g.pending === g.index && W.collider?.cast) { const h = W.collider.cast(k.pos.clone().addScaledVector(k.up, .5 * k.scale), k.up.clone().negate(), 60 * k.scale); if (h && h.n.dot(k.up) > .4) back++; } high = Math.max(high, k.pos.distanceTo(p0)); if (!Number.isFinite(k.pos.x + k.vy)) lost = 1; } g.script = () => ({}); let down = 0; for (; down < 60 * 15 && !k.grounded; down++) g.update(1 / 60); for (let i = 0; i < 200; i++) g.update(1 / 60); const at = k.pos.clone(); g.script = () => ({ wish: k.fwd.clone(), run: true }); let far = 0; for (let i = 0; i < 180; i++) { g.update(1 / 60); far = Math.max(far, k.pos.distanceTo(at), k.speed); } g.script = null; out.push({ high: +high.toFixed(0), down: +(down / 60).toFixed(1), ground: k.grounded || k.airTime < 3, walks: +far.toFixed(1), lost, back }); }
    return { key: W.key, steps, out };
  }).catch((e) => ({ err: e.message.slice(0, 400), out: [], steps: [] }));
  const ok = !r.err && r.steps[0] === 0 && r.steps[1] === 1 && r.steps[2] === 2 && r.steps[3] > 4 && r.out.every((o) => !o.lost && !o.back && o.ground && o.down < 15 && o.walks > 1) && !errors.length; if (!ok) bad++;
  console.log(ok ? 'ok ' : 'BAD', w, r.key ?? r.err, 'steps', r.steps.join('/'), r.out.map((o) => `${o.high}m down ${o.down}s walks ${o.walks}${o.ground ? '' : ' IN THE AIR'}${o.lost ? ' LOST' : ''}${o.back ? ` FETCHED BACK ${o.back}x above solid ground` : ''}`).join(' | '), errors.slice(0, 1).join('')); await browser.close();
}));
process.exit(bad ? 1 : 0);
