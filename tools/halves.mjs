// node tools/halves.mjs <out> [up] : at several places on the stair of the lighthouse the same moment drawn from either half, and how much differs
import { open } from './harness.mjs'; import { writeFileSync } from 'node:fs';
const out = process.argv[2], up = process.argv[3] === 'up', { browser, page, errors } = await open({ w: 1, width: 1280, height: 720 });
const r = await page.evaluate(async (up) => {
  const g = game, V = g.walker.pos.constructor, res = []; g.pipe.adaptive = false; const L = () => (g.world.debug ?? g.world.probe).light;
  g.put(new V(21.2, up ? 9.6 : 0, -21.2 + 4.4), new V(0, 0, -1)); const run = (n, wish) => { g.script = () => ({ wish }); for (let i = 0; i < n; i++) g.update(1 / 60); };
  run(80, new V(0, 0, -1)); const lt = L(), h = lt.helix; let k = 0; const own = lt.half.bind(lt);
  const grab = () => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); g.draw(); x.drawImage(g.canvas, 0, 0, 1280, 720); return [c, x.getImageData(0, 0, 1280, 720).data]; };
  const S = up ? -1 : 1; for (const at of up ? [.75, .6, .5, .42, .3] : [.3, .42, .5, .58, .7]) {
    lt.half = own; g.script = () => ({ wish: h.along().multiplyScalar(S) }); for (let i = 0; i < 900 && (h.part - at) * S < 0; i++) g.update(1 / 60); g.script = () => ({ wish: new V() }); for (let i = 0; i < 40; i++) g.update(1 / 60);
    const shots = {}; for (const f of [0, 1, 0]) { lt.half = () => f; g.update(0); g.update(0); const [c, d] = grab(); const key = shots[f] ? 'again' : f; shots[key] = { c, d, y: g.walker.pos.y }; }
    const cmp = (a, b) => { let n = 0, sum = 0, most = 0; for (let i = 0; i < a.length; i += 4) { const e = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); sum += e; if (e > 12) n++; most = Math.max(most, e); } return { pct: +(n / (a.length / 4) * 100).toFixed(3), mean: +(sum / (a.length / 4)).toFixed(3), most }; };
    const D = document.createElement('canvas'); D.width = 1280 * 3; D.height = 720; const x = D.getContext('2d'); x.drawImage(shots[0].c, 0, 0); x.drawImage(shots[1].c, 1280, 0); const im = x.createImageData(1280, 720); for (let i = 0; i < im.data.length; i += 4) { for (let j = 0; j < 3; j++) im.data[i + j] = Math.min(255, 6 * Math.abs(shots[0].d[i + j] - shots[1].d[i + j])); im.data[i + 3] = 255; } x.putImageData(im, 2560, 0);
    res.push({ part: +h.part.toFixed(2), y: [shots[0].y, shots[1].y].map((q) => +q.toFixed(2)), over: cmp(shots[0].d, shots[1].d), same: cmp(shots[0].d, shots.again.d), pic: D.toDataURL('image/jpeg', .88) }); }
  return res; }, up);
r.forEach((q, i) => { writeFileSync(`${out}/cross-${up ? 'up' : 'down'}-${i}.jpg`, Buffer.from(q.pic.split(',')[1], 'base64')); delete q.pic; console.log(JSON.stringify(q)); }); console.log(errors.slice(0, 3)); await browser.close();
