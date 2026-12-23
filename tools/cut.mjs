// node tools/cut.mjs <outdir> <worlds, comma separated> : pictures of the moments in an aimless walk where the see-through cut changes the picture most
import { mkdirSync, writeFileSync } from 'node:fs'; import { open } from './harness.mjs';
const [dir, list] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
for (const w of list.split(',')) { const { browser, page } = await open({ w, width: 960, height: 540 });
  const r = await page.evaluate(async () => { const g = game, k = g.walker, o = g.orbit, gl = g.pipe.gl.getContext(), V = k.pos.constructor, WD = g.canvas.width, H = g.canvas.height; let s = 5 * 7919 + 13; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    g.pipe.adaptive = false; o.intro = 0; let dir = [0, 1], run = false, yaw = 0, left = 0; const pics = [], a = new Uint8Array(WD * H * 4), b = new Uint8Array(WD * H * 4), sets = [];
    const px = (q) => { g.draw(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, WD, H, gl.RGBA, gl.UNSIGNED_BYTE, q); };
    g.script = (gm, d) => { const u = k.up, f = o.dir.clone().addScaledVector(u, -o.dir.dot(u)).normalize(), r = new V().crossVectors(f, u); gm.input.yaw += yaw * d; return { wish: f.multiplyScalar(dir[1]).addScaledVector(r, dir[0]), run, jump: false }; };
    let U = null; g.world.scene.traverse((m) => { for (const x of [m.material].flat()) U ??= x?.uniforms?.uCut; });
    for (let i = 0; i < 420 * 60; i++) { if ((left -= 1 / 60) <= 0) { left = 1 + R() * 5; const q = R(); dir = q < .7 ? [0, 1] : q < .85 ? [R() < .5 ? 1 : -1, 0] : [0, -1]; run = R() < .55; yaw = R() < .55 ? (R() - .5) * 2.4 : 0; const z = R(); if (z < .1) o.want = 4 + R() * 5; else if (z < .25) o.want = 12 + R() * 14; }
      g.update(1 / 60); if (i % 90 === 0) { px(a); const y = U.value.y; U.value.y = 0; px(b); U.value.y = y; let n = 0; for (let j = 0; j < a.length; j += 16) if (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) > 24) n++; n /= a.length / 16; if (n > .015) { g.draw(); pics.push({ i, n, u: g.canvas.toDataURL('image/jpeg', .9) }); } await new Promise((r) => setTimeout(r, 0)); } }
    const best = pics.sort((x, y) => y.n - x.n).filter((_, i, l) => i % Math.max(1, Math.floor(l.length / 8)) === 0).slice(0, 8); return { total: pics.length, best }; });
  console.log(w, r.total, 'of 280 moments with a cut'); r.best.forEach((q, i) => writeFileSync(`${dir}/${w}-${i}.jpg`, Buffer.from(q.u.split(',')[1], 'base64'))); await browser.close(); }
