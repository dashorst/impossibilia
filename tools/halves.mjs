// node tools/halves.mjs <out> [up] : at several places on the stair of the lighthouse the same moment with the shaft hanging at two heights. From inside nobody may see which: how much of the picture differs, and how much when it is simply drawn twice
import { open } from './harness.mjs'; import { writeFileSync } from 'node:fs';
const out = process.argv[2], up = process.argv[3] === 'up', { browser, page, errors } = await open({ w: 1, width: 1280, height: 720 });
const r = await page.evaluate(async (up) => {
  const g = game, V = g.walker.pos.constructor, res = []; g.pipe.adaptive = false; const L = () => (g.world.debug ?? g.world.probe).light;
  g.put(new V(21.2, up ? 9.6 : 0, -21.2 + 4.4), new V(0, 0, -1)); const run = (n, wish) => { g.script = () => ({ wish }); for (let i = 0; i < n; i++) g.update(1 / 60); };
  run(80, new V(0, 0, -1)); const lt = L(), h = lt.helix, own = lt.lift.bind(lt);
  const grab = () => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); g.draw(); x.drawImage(g.canvas, 0, 0, 1280, 720); return [c, x.getImageData(0, 0, 1280, 720).data]; };
  const S = up ? -1 : 1; for (const at of up ? [.85, .75, .6, .5, .42, .3, .15] : [.15, .3, .42, .5, .58, .7, .85]) {
    lt.lift = own; g.script = () => ({ wish: h.along().multiplyScalar(S) }); for (let i = 0; i < 900 && (h.part - at) * S < 0; i++) g.update(1 / 60); g.script = () => ({ wish: new V() }); for (let i = 0; i < 40; i++) g.update(1 / 60);
    const shots = {}; for (const f of [0, 5.3, 0]) { lt.lift = (p) => own(p) + f; g.update(0); g.update(0); const [c, d] = grab(); const key = shots[f] ? 'again' : f ? 'other' : 0; shots[key] = { c, d, y: g.walker.pos.y }; }
    const cmp = (a, b) => { let n = 0, sum = 0; for (let i = 0; i < a.length; i += 4) { const e = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); sum += e; if (e > 12) n++; } return { pct: +(n / (a.length / 4) * 100).toFixed(2), mean: +(sum / (a.length / 4)).toFixed(2) }; };
    const D = document.createElement('canvas'); D.width = 1280 * 3; D.height = 720; const x = D.getContext('2d'); x.drawImage(shots[0].c, 0, 0); x.drawImage(shots.other.c, 1280, 0); const im = x.createImageData(1280, 720); for (let i = 0; i < im.data.length; i += 4) { for (let j = 0; j < 3; j++) im.data[i + j] = Math.min(255, 6 * Math.abs(shots[0].d[i + j] - shots.other.d[i + j])); im.data[i + 3] = 255; } x.putImageData(im, 2560, 0);
    res.push({ part: +h.part.toFixed(2), y: [shots[0].y, shots.other.y].map((q) => +q.toFixed(2)), higher: cmp(shots[0].d, shots.other.d), twice: cmp(shots[0].d, shots.again.d), pic: D.toDataURL('image/jpeg', .88) }); }
  return res; }, up);
r.forEach((q, i) => { writeFileSync(`${out}/still-${up ? 'up' : 'down'}-${i}.jpg`, Buffer.from(q.pic.split(',')[1], 'base64')); delete q.pic; console.log(JSON.stringify(q)); }); console.log(errors.slice(0, 3)); await browser.close();
