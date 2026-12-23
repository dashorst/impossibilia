// node tools/wrap.mjs <4|9> : carrying the walker once round the world, along any axis, must not change the picture.
import { open } from './harness.mjs';
const w = process.argv[2] ?? '4', { browser, page, errors } = await open({ w, width: 960, height: 540 });
const r = await page.evaluate(() => {
  const g = window.game; g.update(1 / 60); const L = g.world.debug.torus.L, U = g.avatar.root.children[0].material.uniforms, M4 = g.orbit.cam.matrixWorld.constructor, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = g.canvas.width; c.height = g.canvas.height;
  const shot = () => { U.uFocus.value.copy(g.walker.pos).addScaledVector(g.walker.up, .9); g.world.camera(g, 0); g.draw(); x.drawImage(g.canvas, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
  const move = (t, s) => { const M = new M4().makeTranslation(t[0] * L * s, t[1] * L * s, t[2] * L * s); g.walker.transform(M); g.orbit.transform(M); g.avatar.transform(M); g.avatar.update(g.walker, g.world.collider, g.time, 1e-9); g.world.update(g, 0); g.stepTiles(0); g.stepLamps(); };
  for (let i = 1; i < 30; i++) g.update(1 / 60);
  return [[1, 0, 0], [0, -1, 0], [2, 1, -1]].map((t) => { move(t, 0); const a = shot(); move(t, 1); const b = shot(); move(t, -1); let n = 0, worst = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > 12) n++; worst = Math.max(worst, d); } return { by: t.join(), off: n / a.length, worst }; });
});
for (const q of r) console.log(`${q.off < .002 ? 'same   ' : 'CHANGED'} moved by ${q.by.padEnd(8)} ${(q.off * 100).toFixed(3)}% of samples differ by more than 12/255, worst ${q.worst}`);
if (errors.length) console.log('ERRORS', errors[0]); await browser.close(); process.exit(errors.length || r.some((q) => q.off >= .002) ? 1 : 0);
