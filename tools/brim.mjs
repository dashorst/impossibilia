// node tools/brim.mjs [folder for pictures] : is a side of the house ever left out while somebody can see it?
// It draws only the sides the eye can see something of. From many eyes all round it, above all low ones near the rounded edges and the brim, and along a whole ride of the basket, the picture has to be the same as with all sides drawn. Exits 1 when it is not.
import { writeFileSync } from 'node:fs'; import { open } from './harness.mjs';
const out = process.argv[2], PARTS = 4, bad = [], sum = { eyes: 0, left: 0, spare: 0 };
await Promise.all(Array.from({ length: PARTS }, async (_, part) => {
  const { browser, page, errors } = await open({ w: 3, width: 480, height: 300 });
  const r = await page.evaluate(({ part }) => {
    const g = game, k = g.walker, o = g.orbit, W = g.world, V = k.pos.constructor, dt = 1 / 60, gl = g.pipe.gl, res = { eyes: 0, left: 0, spare: 0, bad: [], pics: [] }; g.sheet.call = () => {}; o.intro = 0; g.pipe.adaptive = false; g.update(dt);
    const sides = W.debug.sides, T = 3, R = 5, N = 30, cam = o.cam, w = 240, h = 150, rt = new g.pipe.ldr.constructor(w, h, { depthBuffer: true }), px = [0, 1].map(() => new Uint8Array(w * h * 4));
    // the scene alone, without the print: that moves by itself
    const shot = (to) => { gl.setRenderTarget(rt); gl.clear(true, true, true); gl.render(W.scene, cam); gl.readRenderTargetPixels(rt, 0, 0, w, h, to); return to; };
    const picture = () => { const c = document.createElement('canvas'); c.width = w; c.height = h * 2; const x = c.getContext('2d'); px.forEach((p, i) => { const q = x.createImageData(w, h); for (let j = 0; j < p.length; j++) q.data[((h - 1 - Math.floor(j / 4 / w)) * w + j / 4 % w | 0) * 4 + j % 4] = j % 4 === 3 ? 255 : p[j]; x.putImageData(q, 0, i * h); }); return c.toDataURL('image/png'); };
    const look = (name) => { cam.updateMatrixWorld(); const on = sides.map((s) => s.visible); res.eyes++; if (on.every(Boolean)) return; res.left += on.filter((q) => !q).length; const a = shot(px[0]); let miss = -1, most = 0;
      sides.forEach((s, i) => { if (on[i]) return; s.visible = true; const b = shot(px[1]); s.visible = false; let n = 0; for (let j = 0; j < a.length; j += 4) if (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]) > 12) n++; if (n > most) { most = n; miss = i; } if (n > 6 && res.pics.length < 2) res.pics.push(picture()); });
      if (most > 6) { res.bad.push(`${name}: ${['the hall', 'the yard', 'winter', 'the roof'][miss]} is missing from ${(most / w / h * 100).toFixed(1)}% of the picture, eye ${cam.position.toArray().map((q) => q.toFixed(1))}`); } };
    if (part === 0) { const b = W.debug.basket; for (const pitch of [.3, .1, 0, -.1, -.25]) { b.forget(); b.s = .5; b.dir = 0; const up = new V(0, 0, -1); g.update(dt); g.put(b.start.clone().addScaledVector(up, .15), new V(0, -1, 0), up); o.want = o.dist = 5.5; for (let i = 0; i < 60 * 10; i++) { o.pitch = pitch; g.update(dt); if (i % 4 === 0) look(`basket, view ${pitch}, ${(i / 60).toFixed(1)} s`); } } }
    // eyes at a man's height and higher all round the body, on both sides, looking along it
    let seed = 7 + part; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, FR = ['y', 'z', 'x'];
    cam.near = .05; cam.updateProjectionMatrix(); const n = part === 0 ? 0 : 1200; for (let i = 0; i < n; i++) {
      const p = new V(), q = i % 3, h1 = .4 + rnd() ** 2 * 7, along = R + rnd() * (N - R), fwd = new V(), up = new V(), a = FR[q], b = FR[(q + 1) % 3], c = FR[(q + 2) % 3], t = rnd() * Math.PI / 2;
      if (i % 4 < 2) { const r = R + T + h1; p[a] = R - Math.cos(t) * r; p[b] = R - Math.sin(t) * r; p[c] = along; up[a] = -Math.cos(t); up[b] = -Math.sin(t); }   // round an edge outside
      else if (i % 4 === 2) { const u = rnd() * Math.PI / 2, r = R + T + h1; up.set(-Math.sin(t) * Math.sin(u), -Math.cos(u), -Math.cos(t) * Math.sin(u)); p.set(R, R, R).addScaledVector(up, r); }   // round the corner
      else { const e = (rnd() - .5) * Math.PI, r = T / 2 + h1; p[a] = -T / 2 + Math.sin(e) * r; p[b] = N + Math.cos(e) * r; p[c] = along; up[a] = Math.sin(e); up[b] = Math.cos(e); }   // round the brim
      fwd.set(rnd() - .5, rnd() - .5, rnd() - .5); fwd.addScaledVector(up, -fwd.dot(up)).normalize().addScaledVector(up, -.1 - rnd() * .5); cam.position.copy(p); cam.up.copy(up); cam.lookAt(p.clone().add(fwd)); cam.updateMatrixWorld(); W.debug.show(p); look(['edge', 'edge', 'corner', 'brim'][i % 4]);
    }
    return res; }, { part });
  sum.eyes += r.eyes; sum.left += r.left; bad.push(...r.bad, ...errors.slice(0, 1)); if (out) r.pics.forEach((u, i) => writeFileSync(`${out}/brim-${part}-${i}.png`, Buffer.from(u.split(',')[1], 'base64'))); await browser.close(); }));
console.log(bad.length ? 'BAD ' : 'ok  ', `${sum.eyes} eyes round the house, ${sum.left} sides left out, ${bad.length} of them in view`); for (const b of bad.slice(0, 12)) console.log('     ', b); process.exit(bad.length ? 1 : 0);
