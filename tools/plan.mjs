// node tools/plan.mjs : somebody walks onto the drawing of the table in the Paper World, from all sides. Do they get to see themselves on it, both of them in one picture, and does it count only then?
// And for whoever turns the view away while it is being shown, does it come again? Exits 1 when not.
import { open } from './harness.mjs';
const todo = [['from the long side', -100, -8], ['from the short side', -40, -52], ['over the corner', -52, -14], ['from its far corner', -128, -69], ['looking away', -100, -8, true]]; let bad = 0;
await Promise.all(todo.map(async ([how, x, z, away]) => { const { browser, page, errors } = await open({ w: 8, width: 640, height: 360 });
  const r = await page.evaluate(async ({ x, z, away }) => { const g = game, k = g.walker, o = g.orbit, V = k.pos.constructor, M = new V(-100, 0, -52); g.sheet.call = () => {}; o.intro = 0; const p = new V(x, .6, z); g.put(p, M.clone().sub(p).setY(0).normalize(), new V(0, 1, 0)); let t = 0, got = null, turned = 0; const inside = (q) => { const c = q.clone().project(o.cam); return Math.abs(c.x) < .97 && Math.abs(c.y) < .97 && c.z < 1; };
    // where the one on the drawing stands: a quarter of the way out from its middle that they are from the middle of the table
    const drawn = () => new V(M.x + k.pos.x / 132 * 32.5, .1, M.z + k.pos.z / 86 * 21); g.on('wonder', (e) => { if (e.id === 'table') got = { t: +t.toFixed(1), both: inside(drawn()) && inside(k.pos), far: Math.round(o.cam.position.distanceTo(drawn())), turned }; });
    let a = 0; g.script = () => { const c = M.clone().add(new V(Math.cos(a) * 12, 0, Math.sin(a) * 8)), to = c.sub(k.pos).setY(0); if (to.length() < 2) a += .8; if (away && o.touring && turned < 40) { g.input.yaw += .06; turned++; } return { wish: to.normalize() }; };
    for (; t < 60 && !got; t += 1 / 60) { g.update(1 / 60); if (Math.round(t * 60) % 300 === 0) await new Promise((f) => setTimeout(f, 0)); } return got; }, { x, z, away }); await browser.close();
  const ok = r?.both && r.far < 75 && (!away || r.turned > 10) && !errors.length; if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', how.padEnd(30), JSON.stringify(r), errors[0] ?? ''); }));
process.exit(bad ? 1 : 0);
