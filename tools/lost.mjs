// node tools/lost.mjs [worlds…] [--minutes 6] [--seed 1] [--shots dir] : lets somebody without a plan loose in each world. They hold a direction for a while, look around, zoom, jump.
// Reports where they could not get away for twelve seconds of trying, and how often the picture did not show them: the walker out of sight, or the screen filled with one surface. Exits 1 above the limits at the end.
import { mkdirSync, writeFileSync } from 'node:fs'; import { open } from './harness.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; }, MIN = +opt('--minutes', 6), SEED = +opt('--seed', 1), SHOTS = opt('--shots', null), W = A.length ? A : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
if (SHOTS) mkdirSync(SHOTS, { recursive: true }); let bad = 0;
for (const w of W) { const { browser, page } = await open({ w, width: 480, height: 270 });
  const r = await page.evaluate(async ({ MIN, SEED, SHOTS }) => {
    const g = game, k = g.walker, o = g.orbit, gl = g.pipe.gl.getContext(), V = k.pos.constructor, H = g.canvas.height, WD = g.canvas.width; let s = SEED * 7919 + 13; const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    g.pipe.adaptive = false; o.intro = 0; let t = 0, dir = [0, 1], run = false, yaw = 0, pitch = 0, left = 0, looks = 0, home = k.pos.clone(), went = 0, tried = 0; const stuck = [], seen = { n: 0, gone: 0, wall: 0, near: 0, far: 0 }, pics = [], buf = new Uint8Array(WD * H * 4), buf2 = new Uint8Array(WD * H * 4);
    const skin = (on) => g.avatar.root.traverse((q) => { if (q.isMesh) q.material.visible = on; });   // worlds that repeat themselves draw the walker elsewhere, in the same clothes
    const px = (b) => { g.draw(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, WD, H, gl.RGBA, gl.UNSIGNED_BYTE, b); };
    g.script = (gm, d) => { const u = k.up, f = o.dir.clone().addScaledVector(u, -o.dir.dot(u)).normalize(), r = new V().crossVectors(f, u), jump = jumpNow; jumpNow = false; gm.input.yaw += yaw * d; gm.input.pitch += pitch * d; return { wish: f.multiplyScalar(dir[1]).addScaledVector(r, dir[0]), run, jump }; }; let jumpNow = false;
    for (let i = 0; i < MIN * 3600; i++) { t += 1 / 60;
      if ((left -= 1 / 60) <= 0) { left = 1 + R() * 5; const q = R(); dir = q < .62 ? [0, 1] : q < .74 ? [R() < .5 ? 1 : -1, 0] : q < .86 ? [R() < .5 ? .7 : -.7, .7] : q < .95 ? [0, -1] : [0, 0]; run = R() < .55; yaw = R() < .55 ? (R() - .5) * 2.4 : 0; pitch = R() < .25 ? (R() - .5) * .8 : 0; jumpNow = R() < .22; const z = R(); if (z < .1) o.want = 3 + R() * 5; else if (z < .16) o.want = 12 + R() * 14; else if (z < .19) o.want = 60; else if (z < .4) o.want = g.world.cam.start; }
      if (i % 90 === 0 && dir[0] + dir[1]) yaw = R() < .4 ? (R() - .5) * 2.4 : yaw;
      const was = k.pos.clone(); g.update(1 / 60);
      if (dir[0] || dir[1]) tried += 1 / 60; const still = k.pos.lengthSq() < 1e-6;   // the disc slides under a walker who stays where they are
      if (still ? k.travelled - went > 6 : k.pos.distanceTo(home) > 2 * k.scale || was.distanceTo(k.pos) > 1.2 * k.scale || k.body) { home.copy(k.pos); went = k.travelled; tried = 0; }
      if (tried > 12) { const p = home.toArray().map((x) => +x.toFixed(1)), q = stuck.find((x) => Math.hypot(...x.p.map((y, j) => y - p[j])) < 4 * k.scale); if (q) q.times++; else { px(buf); stuck.push({ at: +t.toFixed(0), p, times: 1, pic: SHOTS ? g.canvas.toDataURL('image/jpeg', .8) : '' }); } tried = 0; const d = g.world.spawn; g.put(d.p, d.fwd, d.up); home.copy(k.pos); went = k.travelled; }
      if (i % 45 === 44) { px(buf); skin(false); px(buf2); skin(true); let n = 0, m = 0, m2 = 0, c = 0; for (let j = 0; j < buf.length; j += 4) { const a = buf[j] + buf[j + 1] + buf[j + 2], b = buf2[j] + buf2[j + 1] + buf2[j + 2]; if (Math.abs(a - b) > 40) n++; if (j % 64 === 0) { m += b; m2 += b * b; c++; } }
        const flat = Math.sqrt(m2 / c - (m / c) ** 2) < 26, far = o.dist > 14; seen.n++; if (far) seen.far++; const gone = !far && n < 60; if (gone) seen.gone++; if (flat) seen.wall++; if (n > WD * H * .3) seen.near++; if ((gone || flat) && pics.length < 12 && SHOTS && (!pics.length || t - pics[pics.length - 1].t > 8)) { px(buf); pics.push({ t: +t.toFixed(0), n, flat, p: k.pos.toArray().map((x) => +x.toFixed(1)), dist: +o.dist.toFixed(1), reach: +o.reach.toFixed(1), pic: g.canvas.toDataURL('image/jpeg', .8) }); } }
      if (i % 1200 === 0) await new Promise((r) => setTimeout(r, 0)); }
    return { key: g.world.key, stuck: stuck.sort((a, b) => b.times - a.times), seen, pics, found: g.save.found[g.world.key] ?? [], tiles: g.save.tiles[g.world.key]?.length ?? 0 }; }, { MIN, SEED, SHOTS });
  const pc = (x) => `${(100 * x / r.seen.n).toFixed(1)}%`, n = r.stuck.reduce((a, b) => a + b.times, 0); if (n > 0 || r.seen.gone / r.seen.n > .02 || r.seen.wall / r.seen.n > .01) bad++;
  console.log(`${String(w).padStart(2)} ${r.key.padEnd(7)} stuck ${n}x${r.stuck.slice(0, 6).map((q) => ` [${q.p}]x${q.times}@${q.at}s`).join('')}; out of sight ${pc(r.seen.gone)}, one surface ${pc(r.seen.wall)}, inside the cloak ${pc(r.seen.near)}; found ${r.found.length} and ${r.tiles} tiles without trying`);
  if (SHOTS) { r.stuck.forEach((q, i) => writeFileSync(`${SHOTS}/${w}-stuck-${i}.jpg`, Buffer.from(q.pic.split(',')[1], 'base64'))); r.pics.forEach((q, i) => { writeFileSync(`${SHOTS}/${w}-lost-${i}.jpg`, Buffer.from(q.pic.split(',')[1], 'base64')); delete q.pic; console.log('    ', JSON.stringify(q)); }); }
  await browser.close(); }
process.exit(bad ? 1 : 0);
