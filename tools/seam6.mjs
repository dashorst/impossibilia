// node tools/seam6.mjs   The town's symmetry must not show: draws the same instant on either side of each wrap and compares the pictures.
import { writeFileSync } from 'node:fs'; import { open } from './harness.mjs';
const { browser, page, errors } = await open({ w: 6 });
const r = await page.evaluate(async () => {
  const g = window.game, W = g.world, wrap = W.wrap.bind(W); for (let i = 0; i < 3; i++) g.update(1 / 60); const D = () => W.debug, LEN = D().LEN, out = {}, urls = {};
  const shot = () => { g.draw(); const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(g.canvas, 0, 0); return { d: x.getImageData(0, 0, 1600, 900).data, url: c.toDataURL() }; };
  const diff = (a, b) => { let s = 0, n = 0; for (let i = 0; i < a.d.length; i++) { const e = Math.abs(a.d[i] - b.d[i]); s += e; if (e > 24) n++; } return `mean ${(s / a.d.length).toFixed(3)}/255, ${(n / a.d.length * 100).toFixed(3)}% of channels off by more than 24`; };
  for (const [name, from, dir] of [['walk in', 3, -1], ['walk out', LEN - 3, 1]]) {
    let block = true; W.wrap = (q) => block ? null : wrap(q); g.walker.pos.copy(D().at(from, 0, D().street(from))); W.placed(g); g.script = () => { const p = g.walker.pos, x = D().x; return { wish: D().at(x + dir * 2, 0, p.y).sub(p).setY(0).normalize() }; };
    let i = 0; for (; i < 900 && (dir < 0 ? D().th > -.045 : D().th < D().LEN / 50 + .045); i++) g.update(1 / 60); g.script = null; g.orbit.pitch = .14; g.update(0); g.update(0); const a = shot(), a2 = shot(), acc = D().acc, s = g.walker.scale; block = false; g.update(0); const b = shot(); g.update(0); const c = shot();
    out[name] = { crossed: D().acc !== acc, scale: [s, g.walker.scale].map((v) => +v.toFixed(3)), still: diff(a, a2), wrap: diff(a, b), after: diff(b, c) }; urls[name] = [a.url, b.url];
  }
  W.wrap = wrap; g.save.found.town = W.wonders.map((w) => w.id); g.pipe.ring.w = -1; for (const [name, d0, k] of [['zoom out', 247.99, 1.0001], ['zoom in', 61.075, .9998]]) { g.orbit.dist = g.orbit.want = d0; for (let i = 0; i < 90; i++) { g.orbit.dist = g.orbit.want = d0; g.update(1 / 60); } g.update(0); const a = shot(), acc = D().acc; g.orbit.dist *= k; g.orbit.want = g.orbit.dist; g.update(0); const b = shot(); out[name] = { crossed: D().acc !== acc, dist: g.orbit.dist, wrap: diff(a, b) }; urls[name] = [a.url, b.url]; }
  return { out, urls };
}); for (const [k, v] of Object.entries(r.out)) console.log(k, JSON.stringify(v, null, 1)); for (const [k, v] of Object.entries(r.urls)) v.forEach((u, i) => writeFileSync(`captures/seam-${k.replace(' ', '-')}-${i ? 'after' : 'before'}.png`, Buffer.from(u.split(',')[1], 'base64'))); if (errors.length) console.log(errors.slice(0, 3)); await browser.close();
