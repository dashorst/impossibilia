// node tools/plunge.mjs [frames a second, or 'jitter', by commas] : off the springboard of the City in 120 ways, walking, running and jumping, straight and at an angle, with the key held, let go or turned.
// Whoever leaves the board comes down again, on it or on something else, and nobody falls on until they are fetched back. Exits 1 when somebody does.
import { open } from './harness.mjs';
const rates = (process.argv[2] ?? '60,30,20,jitter').split(','), HOLDS = ['let go', 'held', 'run held', 'jump held', 'run jump held', 'held left', 'held right', 'then back']; let bad = 0;
const jobs = rates.flatMap((hz) => [0, 1].map((part) => [hz, HOLDS.slice(part * 4, part * 4 + 4)]));
const job = async ([hz, holds]) => {
  const { browser, page, errors } = await open({ w: 4, width: 160, height: 90 });
  const r = await page.evaluate(async ({ hz, holds }) => {
    const g = game, k = g.walker, W = g.world, V = k.pos.constructor, B = W.debug.board, F = W.debug.F[0][0], [x, U, z] = [0, 1, 2].map((i) => new V().setFromMatrixColumn(F, i)); g.draw = () => {}; g.wonder = (id) => { won ||= id === 'fall'; }; let won = false; if (W.gate) W.gate.detour = true;
    let s = 11; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, step = () => hz === 'jitter' ? (R() < .15 ? .05 : R() < .5 ? 1 / 60 : 1 / 30) : 1 / +hz, res = { ways: 0, off: 0, board: 0, on: [] };
    for (const hold of holds) for (const dx of [-.42, -.2, 0, .2, .42]) for (const turn of [-.5, 0, .5]) {
      won = false; g.script = null; g.put(B.clone().addScaledVector(x, dx).addScaledVector(z, -.4).addScaledVector(U, .1), z.clone(), U.clone()); g.orbit.intro = 0; for (let i = 0; i < 10; i++) g.update(1 / 60);
      const d = z.clone().applyAxisAngle(U, turn); let t = 0, left = -1, fetched = false, jumped = false; res.ways++;
      g.script = () => { let w = d.clone(); const a = left < 0 ? 0 : t - left; if (left >= 0) { if (hold === 'let go' && a > .1) w = new V(); if (hold === 'held left') w.applyAxisAngle(U, 1.2); if (hold === 'held right') w.applyAxisAngle(U, -1.2); if (hold === 'then back') w.negate(); } const jump = hold.includes('jump') && !jumped && k.grounded && k.pos.clone().sub(B).dot(z) > 1.6; jumped ||= jump; return { wish: w.projectOnPlane(k.up), run: hold.includes('run'), jump }; };
      while (t < 14) { const dt = step(); g.update(dt); t += dt; if (left < 0 && !k.grounded) left = t; if (g.pending !== null) { fetched = true; break; } if (left < 0 && t > 4 || left >= 0 && k.grounded && t > left + .1) break; }
      if (left >= 0) res.off++; if (won) res.board++; if (fetched || left >= 0 && !k.grounded) res.on.push(`${hold}, ${dx} m aside, turned ${turn}`); g.script = null; for (let i = 0; i < 400 && (g.pending !== null || g.fadeT > 0); i++) g.update(1 / 60); if (res.ways % 6 === 0) await new Promise((q) => setTimeout(q)); }
    return res; }, { hz, holds }); await browser.close();
  const no = r.on.length || errors.length || r.off < r.ways / 3; if (no) bad++; console.log(no ? 'BAD' : 'ok ', `${hz} a second, ${holds.join(', ')}: ${r.off} of ${r.ways} went off, ${r.board} came down on the board again, ${r.on.length} fell on ${r.on.slice(0, 3).join(' | ')} ${errors[0] ?? ''}`);
};
await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await job(jobs.shift()); })); process.exit(bad ? 1 : 0);
