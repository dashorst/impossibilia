// node tools/falls.mjs [seeds, e.g. 2,6,8,9] [frames] : flights through the Twin Labyrinths by somebody with all twelve tiles, who jumps on and on in the air and lets themselves fall
// Nobody gets to the other side of the wall except through the gate, nobody ends up standing inside it, and nobody falls so long that they are fetched back. Exits 1 when somebody does.
import { open } from './harness.mjs';
const [seeds = '2,5,6,8,9', frames = 23000] = process.argv.slice(2); let bad = 0;
await Promise.all(seeds.split(',').map(Number).map(async (seed, i) => { const hz = [60, 60, 60, 120, 30][i % 5], { browser, page, errors } = await open({ w: 9, width: 160, height: 90 });
  const r = await page.evaluate(async ({ seed, hz, frames }) => {
    const g = window.game, k = g.walker, W = g.world, V = k.pos.constructor, D = () => W.debug, L = 36, K = Math.PI * 2 / L, S = Math.sin, C = Math.cos; g.sheet.call = () => {}; g.orbit.intro = 0; g.wonder = () => {}; g.save.tiles[W.key] = Array.from({ length: 12 }, (_, i) => i);
    let s = seed * 7919 + 3; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const field = (p) => S(K * p.x) * C(K * p.y) + S(K * p.y) * C(K * p.z) + S(K * p.z) * C(K * p.x), out = (p) => new V(C(K * p.x) * C(K * p.y) - S(K * p.z) * S(K * p.x), C(K * p.y) * C(K * p.z) - S(K * p.x) * S(K * p.y), C(K * p.z) * C(K * p.x) - S(K * p.y) * S(K * p.z)).multiplyScalar(field(p) < 0 ? -1 : 1).normalize();
    const gate = () => Math.hypot(...['x', 'y', 'z'].map((c) => { const x = k.pos[c] - D().GATE[c]; return x - L * Math.round(x / L); })), at = () => k.pos.toArray().map((x) => x.toFixed(1)).join(' ');
    let wish = new V(), t = 0, every = 18, was = false, longest = 0, landed = 0; const wrong = []; for (let i = 0; i < 2 * hz; i++) g.update(1 / hz);
    g.script = () => { if (t % 80 === 0) { wish = new V(R() - .5, R() - .5, R() - .5); every = [10, 18, 30, 45][Math.floor(R() * 4)]; } const w = wish.clone().addScaledVector(k.up, -wish.dot(k.up)); if (w.lengthSq()) w.normalize(); return { wish: w, run: true, jump: Math.floor(t / 400) % 3 !== 2 && t % every === 0 }; };
    for (; t < frames; t++) { const side = Math.sign(field(k.pos)), from = gate(), air = !k.grounded, calm = g.pending === null; g.update(1 / hz); if (air && k.grounded) landed++; longest = Math.max(longest, g.fallen);
      if (calm && g.pending === g.index) wrong.push(`${t}: fetched back at ${at()}`); if (from > 3.5 && Math.sign(field(k.pos)) !== side) wrong.push(`${t}: through the wall at ${at()}`);
      const inside = k.grounded && gate() > 4 && Math.abs(field(k.pos)) < .3 && out(k.pos).dot(k.up) < -.3; if (inside && !was) wrong.push(`${t}: head first in the wall at ${at()}`); was = inside; if (t % 600 === 0) await new Promise((f) => setTimeout(f, 0)); }
    return { landed, longest, wrong }; }, { seed, hz, frames: +frames }).catch((e) => ({ wrong: [e.message.slice(0, 400)] })); await browser.close(); if (r.wrong.length || errors.length) bad++;
  console.log(r.wrong.length || errors.length ? 'BAD' : 'ok ', `flight ${seed} at ${hz} a second, ${(frames / hz / 60).toFixed(1)} minutes: ${r.landed} landings, longest fall ${r.longest?.toFixed(1)} s, ${r.wrong.length} times wrong ${r.wrong.slice(0, 3).join(' | ')} ${errors[0] ?? ''}`); }));
process.exit(bad ? 1 : 0);
