// node tools/plates.mjs [worlds] ; the picture of every place, for the folio and for the sheet that leads there: public/plates/<n>.jpg
import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from './harness.mjs';
// distance, pitch and turn of the eye; left out, the opening view
const VIEW = { 4: [10, .25, .5], 10: [999, .5, 0], 11: [10, .25, .5] };
const ws = process.argv[2]?.split(',').map(Number) ?? Array.from({ length: 11 }, (_, i) => i + 1); mkdirSync('public/plates', { recursive: true });
for (const w of ws) {
  const { browser, page, errors } = await open({ w, width: 1920, height: 1080 });
  const url = await page.evaluate(async (v) => {
    const g = window.game, o = g.orbit, go = (n) => { for (let i = 0; i < n; i++) g.update(1 / 60); }; g.world.mark = false; go(2);
    if (v) { o.intro = 0; o.want = o.dist = Math.min(v[0], g.world.cam.max); o.pitch = v[1]; o.dir.applyAxisAngle(o.up, v[2]); go(60); }
    for (let i = 0; i < 40; i++) { go(1); g.draw(); if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0)); }
    g.draw(); const c = document.createElement('canvas'); c.width = 960; c.height = 540; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(g.canvas, 0, 0, 960, 540); return c.toDataURL('image/jpeg', .84);
  }, VIEW[w]);
  const b = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(`public/plates/${w}.jpg`, b); console.log(w, `${Math.round(b.length / 1024)} KB`, errors.slice(0, 2).join('\n')); await browser.close();
}
