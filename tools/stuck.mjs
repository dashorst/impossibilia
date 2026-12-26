// node tools/stuck.mjs [worlds, e.g. 1,4,7] [minutes]
// Walks every world at random, turning and jumping, and every ten seconds asks the question that matters: is there still a way to go?
// Eight directions, two seconds each, with a jump halfway. Exits 1 when the walker is somewhere where none of them gets them half a metre further.
import { open } from './harness.mjs';
const [list = '1,2,3,4,5,6,7,8,9,10,11', minutes = 12] = process.argv.slice(2); let bad = 0;
const { browser, page, errors } = await open({ w: 1, width: 480, height: 270 });
for (const w of list.split(',').map(Number)) {
  const r = await page.evaluate(async ({ w, minutes }) => {
    const g = window.game; await g.go(w - 1); for (let i = 0; i < 400; i++) { g.update(1 / 60); if (i % 20 === 0) await new Promise((r) => setTimeout(r, 5)); }
    let s = 1000 + w; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, k = g.walker, V = k.pos.constructor, K = g.world, out = []; if (K.gate) K.gate.detour = true;
    const along = (a) => { const f = k.fwd.clone(); return f.addScaledVector(k.up, -f.dot(k.up)).normalize().applyAxisAngle(k.up, a); }, at = (v) => v.toArray().map((x) => +x.toFixed(2)); let checks = 0, away = 0;
    for (let t = 0; t < minutes * 60 && g.world === K;) {
      for (let j = 0; j < 5; j++) { const d = along((R() - .5) * 4), run = R() < .4; let jump = R() < .3; g.script = () => { const q = { wish: d, run, jump }; jump = false; return q; }; for (let i = 0; i < 120; i++) g.update(1 / 60); t += 2; }
      const p0 = k.pos.clone(), was = k.travelled; let far = 0; checks++;
      for (let j = 0; j < 8 && far < .5; j++) { const d = along(j * Math.PI / 4 + .2); let n = 0; g.script = () => ({ wish: d, run: false, jump: n++ === 60 }); for (let i = 0; i < 120 && far < .5; i++) { g.update(1 / 60); far = Math.max(far, k.pos.distanceTo(p0)); } t += 2; }
      if (far < .5 && g.world === K) { out.push({ at: at(p0), up: at(k.up), body: !!k.body, air: !k.grounded, inHand: k.travelled - was }); g.put(K.spawn.p.clone(), K.spawn.fwd.clone(), new V(0, 1, 0)); away++; }
      if (checks % 10 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    g.script = null; return { name: K.name, out, checks, left: g.world !== K };
  }, { w, minutes: +minutes });
  bad += r.out.length; console.log(`${String(w).padStart(2)} ${r.name}: ${r.checks} places asked, ${r.out.length} without a way on${r.left ? ', left the world' : ''}`); for (const o of r.out) console.log('     ', JSON.stringify(o));
}
if (errors.length) { console.log(errors.slice(0, 5)); bad++; }
await browser.close(); process.exit(bad ? 1 : 0);
