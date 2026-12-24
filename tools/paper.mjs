// node tools/paper.mjs [name...] : reaches the wonders of the Paper World from the first step on with keys and mouse only, each in several ways. Exits 1 when one stays away.
import { open } from './harness.mjs';
const KEYS = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', run: 'ShiftLeft', jump: 'Space' };
class Player {
  held = new Set(); t = 0;
  constructor(page) { this.page = page; }
  async keys(...want) { for (const k of [...this.held]) if (!want.includes(k)) { await this.page.keyboard.up(KEYS[k]); this.held.delete(k); } for (const k of want) if (!this.held.has(k)) { await this.page.keyboard.down(KEYS[k]); this.held.add(k); } }
  /** Lets the game run for some frames and tells what can be seen of it. */
  async tick(n = 6) { this.t += n / 60; return this.page.evaluate((n) => { const g = game; for (let i = 0; i < n; i++) g.update(1 / 60); const p = g.walker.pos, d = g.orbit.dir; return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(d.z, d.x), drawn: !!g.world.debug.drawn, got: g.save.found.paper ?? [] }; }, n); }
  /** Turns the eye with a sideways swipe. */
  async turn(a) { if (Math.abs(a) > .02) await this.page.mouse.wheel(Math.max(-110, Math.min(110, a / .0022)), 0); }
  async go(...points) {
    for (const [x, z] of points) { let best = 1e9, since = 0;
      for (let i = 0; ; i++) { await this.keys('w', 'run'); const s = await this.tick(), d = Math.hypot(x - s.x, z - s.z); if (d < 1.2) break; if (d < best - .2) { best = d; since = 0; } else if (++since % 15 === 0) await this.keys('w', 'run', 'jump'); if (since > 80) throw new Error(`no way to ${x}, ${z} from ${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${s.z.toFixed(1)}${s.drawn ? ' (drawn)' : ''}`);
        let a = Math.atan2(z - s.z, x - s.x) - s.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); await this.turn(a * .6); } }
    await this.keys();
  }
  /** Looks towards a point and walks on until a drawing takes the walker in. */
  async into(x, z) { for (let i = 0; i < 80; i++) { await this.keys('w'); const s = await this.tick(3); if (s.drawn) return; let a = Math.atan2(z - s.z, x - s.x) - s.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); await this.turn(a * .5); } throw new Error('the drawing stays shut'); }
  /** Holds keys until a wonder has been found, or for so many seconds. */
  async hold(keys, id, seconds = 40) { await this.keys(...keys); for (let i = 0; i < seconds * 10; i++) { const s = await this.tick(); if (id && s.got.includes(id)) { await this.keys(); return true; } } await this.keys(); if (id) { const s = await this.tick(1); throw new Error(`no ${id}, at ${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${s.z.toFixed(1)}${s.drawn ? ' (drawn)' : ''}`); } }
}
const DOWN = [[99, 34], [90, 31]], WEST = [...DOWN, [86, 35], [78, 34], [24, 34], [18, 38], [17, 54]], LEFT = [...WEST, [4, 58], [-18, 60], [-34, 60]], CARD = [...LEFT, [-48, 62]];
const WAYS = {
  flat: { 'into the first sheet and to the right': async (p) => { await p.go(...DOWN, [89, 25]); await p.into(84, 25); await p.hold(['d'], 'flat'); }, 'a few steps to and fro': async (p) => { await p.go(...DOWN, [89, 28]); await p.into(84, 28); for (let i = 0; i < 6; i++) { await p.hold(['a'], null, .8); await p.hold([], null, .5); await p.hold(['d'], null, .8); } await p.hold(['d'], 'flat', 1); } },
  leaf: { 'round the right edge, walking': async (p) => { await p.go(...DOWN, [89, 25]); await p.into(84, 25); await p.hold(['d'], 'leaf'); }, 'round the left edge, running, with a pause': async (p) => { await p.go(...DOWN, [89, 28]); await p.into(84, 28); await p.hold(['a', 'run'], null, .6); await p.hold([], null, 2); await p.hold(['a', 'run'], 'leaf'); },
    'from the night side': async (p) => { await p.go(...DOWN, [86, 35], [78, 33], [79, 25]); await p.into(84, 25); await p.hold(['d'], 'leaf'); }, 'at the folded picture, by the books': async (p) => { await p.go(...WEST.slice(0, -2), [17, 20], [16, -8], [16, -17]); await p.into(8, -17); await p.hold(['d'], 'leaf'); } },
  climb: { 'up the front': async (p) => { await p.go(...WEST.slice(0, -1), [16, 44]); await p.into(8, 44); await p.hold(['d'], 'climb', 60); }, 'up the back, running': async (p) => { await p.go(...WEST, [2, 54], [2, 42]); await p.into(12, 42); await p.hold(['a', 'run'], 'climb', 60); }, 'out by a jump': async (p) => { await p.go(...WEST.slice(0, -1), [16, 44]); await p.into(8, 44); await p.hold(['d'], null, 20); await p.hold(['jump'], 'climb', 3); } },
  door: { 'up the stair on the night side': async (p) => { await p.go(...LEFT, [-38, 65]); await p.into(-38, 70); await p.hold(['w', 'a'], 'door'); }, 'round the edge, then up the stair on the front': async (p) => { await p.go(...LEFT, [-38, 65]); await p.into(-38, 70); await p.hold(['d'], null, 5); await p.hold(['w', 'd'], 'door', 25); } },
  thin: { 'down the street and out of its gate': async (p) => { await p.go(...CARD, [-56, 64], [-70, 64], [-100, 64]); await p.hold(['w', 'run'], 'thin'); }, 'in by the gate, out at the front': async (p) => { await p.go(...LEFT, [-46, 52], [-70, 50], [-76, 64], [-66, 64]); await p.hold(['w', 'run'], 'thin'); },
    ...Object.fromEntries([['right', 59.1], ['left', 69.2]].map(([side, z]) => [`in on the far ${side}, beside the street`, async (p) => { await p.go(...CARD, [-54, z]); await p.go([-61, z]).catch(() => {}); await p.go([-66, z > 64 ? 67.5 : 60.5], [-80, 64], [-100, 64]); await p.hold(['w', 'run'], 'thin'); }])),
    'in and out again, then past the side': async (p) => { await p.go(...CARD, [-56, 64], [-70, 64], [-102, 64], [-70, 64], [-54, 60], [-53, 52]); await p.go([-68, 51]); await p.hold([], 'thin', 1); } },
};
const want = process.argv.slice(2), jobs = Object.entries(WAYS).filter(([id]) => !want.length || want.includes(id)).flatMap(([id, ways]) => Object.entries(ways).map(([how, f]) => ({ id, how, f }))); let bad = 0;
const work = async () => { for (let j; (j = jobs.shift());) { const { browser, page, errors } = await open({ w: 8, width: 640, height: 360 }), p = new Player(page); let note = ''; await page.mouse.move(320, 180); try { await page.evaluate(() => { game.orbit.intro = 0; }); await j.f(p); if (!(await p.tick(1)).got.includes(j.id)) note = 'not found'; } catch (e) { note = e.message; } if (errors.length) note += ' ' + errors[0]; if (note) bad++; console.log(`${note ? 'NO' : 'ok'}  ${j.id.padEnd(6)} ${j.how}, ${p.t.toFixed(0)} s after the first step${note ? ': ' + note : ''}`); await browser.close(); } };
await Promise.all([work(), work(), work(), work()]); process.exit(bad ? 1 : 0);
