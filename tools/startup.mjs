// node tools/startup.mjs <world> : where the time goes between opening a world and its first picture.
import { open } from './harness.mjs';
const t0 = Date.now(), { browser, page, errors } = await open({ w: process.argv[2] }), t1 = Date.now();
const r = await page.evaluate(async () => { const g = window.game, i = g.index, t = [performance.now()], m = () => t.push(performance.now()); g.factories[i](g); m(); g.update(1 / 60); m(); g.draw(); g.pipe.gl.getContext().finish(); m(); for (let k = 0; k < 40; k++) { g.update(1 / 60); g.draw(); } g.pipe.gl.getContext().finish(); m(); for (let k = 0; k < 40; k++) g.update(1 / 60); m(); return t.slice(1).map((x, k) => Math.round(x - t[k])); });
console.log(`open ${t1 - t0} ms; build, first update, first draw, 40 frames, 40 updates:`, r.join(', '), errors.length ? errors[0].slice(0, 400) : ''); await browser.close();
