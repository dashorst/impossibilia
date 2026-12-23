// node tools/robust.mjs : falls out of every world, plays with damaged saves, a full disk, a folio opened in mid-stride and changed minds, and checks that nothing is lost and nothing leaks.
import { open, BASE } from './harness.mjs';
const { browser, page, errors } = await open({ w: 1, width: 640, height: 360 }); let bad = 0;
const say = (ok, what, more = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${more ? `   ${more}` : ''}`); };

for (let i = 0; i < 11; i++) {
  const r = await page.evaluate((i) => {
    const g = window.game, V = g.walker.pos.constructor, step = (n) => { for (let k = 0; k < n; k++) g.update(1 / 60); }; g.load(i); step(40); const out = [];
    for (const [x, z] of [[300, 0], [-300, 40], [20, 260], [-30, -280]]) {
      const from = g.walker.pos.clone(); g.walker.pos.set(x, 3, z); g.walker.grounded = false; g.walker.vy = -1; let t = 0, low = 0; while (t < 1200 && (!g.walker.grounded || t < 60)) { step(1); t++; low = Math.min(low, g.walker.pos.y); }
      out.push({ t: +(t / 60).toFixed(1), back: +g.walker.pos.distanceTo(from).toFixed(1), ground: g.walker.grounded }); step(30);
    }
    return { key: g.world.key, out };
  }, i);
  say(r.out.every((o) => o.ground), `fall out of ${r.key}`, r.out.map((o) => `${o.t} s, ${o.back} m off`).join('; '));
}

const leak = await page.evaluate(() => { const g = window.game, m = g.pipe.gl.info.memory, round = () => { for (let i = 0; i < 11; i++) { g.load(i); g.update(1 / 60); g.draw(); } g.load(0); g.update(1 / 60); g.draw(); return { ...m, far: g.orbit.cam.far }; }; round(); return [round(), round(), round()]; });
say(leak[2].textures <= leak[0].textures && leak[2].geometries <= leak[0].geometries && leak[2].far === 2400, 'three rounds of all worlds leave nothing behind', JSON.stringify(leak));
say(await page.evaluate(() => { const g = window.game; g.resize(900, 0); g.resize(640, 360); g.update(1 / 60); return Number.isFinite(g.orbit.cam.aspect); }), 'a window without height');

// the page writes its save when it closes, so what it should find is laid ready as the next one opens
await page.addInitScript(() => { const p = sessionStorage.getItem('plant'); if (!p) return; sessionStorage.removeItem('plant'); const { save, setup } = JSON.parse(p); localStorage.clear(); if (save !== null) localStorage.setItem('impossibilia.v1', save); new Function(setup)(); });
const real = async (save, setup = '') => { await page.evaluate((p) => sessionStorage.setItem('plant', p), JSON.stringify({ save, setup })); errors.length = 0; await page.goto(BASE); await page.waitForFunction(() => window.game?.world, null, { timeout: 60000 }); await page.waitForTimeout(1200); };
for (const [what, save] of Object.entries({ 'not JSON': '{oops', 'null fields': '{"found":null,"tiles":null,"plates":null,"last":null,"seconds":null,"prints":null}', 'wrong types': '{"found":{"stair":"up","canal":[1,"down"]},"tiles":[1],"plates":[1,["stair"],["stair","#e2703a"]],"last":"x","seconds":"long"}', 'a list': '[1,2]', 'a world that is not there': '{"last":77}' })) {
  await real(save); const r = await page.evaluate(() => ({ save: window.game.save, t: window.game.time })); say(!errors.length && r.t > .3, `a save with ${what}`, errors[0]?.slice(0, 200) ?? JSON.stringify(r.save).slice(0, 150));
}
const KEYS = ['stair', 'canal', 'house', 'city', 'meadow', 'town', 'disc', 'paper', 'gyroid', 'tower'], ten = (n, more = {}) => JSON.stringify({ plates: KEYS.slice(0, n).map((k) => [k, '#e2703a']), ...more }), plate = () => page.evaluate(() => { window.ui.toggle(true); const on = document.querySelectorAll('#folio button.on').length; window.ui.toggle(false); return { key: window.game.world.key, on, plates: window.game.save.plates.length }; });
await real(ten(10, { last: 10 })); let e = await plate(); say(e.key === 'coda' && e.on === 1 && e.plates === 10 && !errors.length, 'the finale is there again after a reload', errors[0]?.slice(0, 200) ?? JSON.stringify(e));
await real(ten(9, { last: 10 })); e = await plate(); say(e.key !== 'coda' && e.on === 0, 'but not without the tenth plate', JSON.stringify(e));
await real(JSON.stringify({ last: 10, plates: Array(12).fill(['stair', '#e2703a']) })); e = await plate(); say(e.key !== 'coda' && e.on === 0, 'nor with one plate twelve times over', JSON.stringify(e));
await real(ten(9, { last: 9 })); await page.evaluate(() => { const g = window.game; g.save.tiles[g.world.key] = g.world.tesserae.map((_, i) => i); for (const w of g.world.wonders) g.wonder(w.id); }); await page.waitForTimeout(500); const last = await plate(); await page.waitForFunction(() => window.game.world.key === 'coda', null, { timeout: 30000 }).catch(() => {}); e = await plate(); say(last.plates === 10 && e.key === 'coda' && e.on === 1, 'the tenth plate leads into it by itself', JSON.stringify([last, e]));
await real('{"found":{"stair":["up"]},"prints":{"stair":"data:image/jpeg;base64,AAAA"}}'); say(await page.evaluate(() => window.game.prints.get('stair')?.startsWith('data:') && window.game.got('up')), 'a save from before the pictures moved');
await real('{}', `try { let s = 'x'.repeat(1e6); for (let i = 0; ; i++) localStorage.setItem('fill' + i, s); } catch {} try { for (let i = 0, s = 'x'.repeat(2e4); ; i++) localStorage.setItem('fil' + i, s); } catch {}`);
await page.evaluate(() => { window.game.wonder('up'); }); await page.waitForTimeout(400); await page.evaluate(() => { window.game.wonder('down'); }); await page.waitForTimeout(400);
say((await page.evaluate(() => JSON.parse(localStorage.getItem('impossibilia.v1')).found?.stair?.length)) === 2, 'progress on a full disk');

await real(null); await page.mouse.wheel(0, 40); say(await page.evaluate(() => !window.audio.c), 'scrolling alone does not start the sound'); await page.keyboard.down('KeyW'); await page.waitForTimeout(900); say(await page.evaluate(() => window.audio.c?.state === 'running'), 'the first key starts it');
await page.evaluate(() => { const a = window.audio, f = a.step.bind(a); window.steps = 0; a.step = (v) => { window.steps++; f(v); }; }); await page.keyboard.press('Tab'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW'); say(await page.evaluate(() => window.steps === 0), 'no steps while the folio is open');
await page.keyboard.press('Tab'); await page.waitForTimeout(400); const at = await page.evaluate(() => window.game.walker.pos.toArray()); await page.waitForTimeout(700); say(await page.evaluate((at) => Math.hypot(...window.game.walker.pos.toArray().map((x, i) => x - at[i])) < .1, at), 'and nobody walks on by themselves after it');
await page.keyboard.press('Digit5'); await page.waitForTimeout(120); await page.keyboard.press('Digit7'); await page.waitForTimeout(6000); say((await page.evaluate(() => window.game.world.key)) === 'disc', 'a second number during the fade wins');
await page.keyboard.press('Digit5'); await page.waitForTimeout(100); await page.keyboard.press('Digit7'); await page.waitForTimeout(3000); say(await page.evaluate(() => window.game.world.key === 'disc' && window.game.fadeT === 0), 'and the number of this world takes it back');
if (errors.length) { bad++; console.log('ERRORS', [...new Set(errors)].slice(0, 4).join('\n')); } await browser.close(); process.exit(bad ? 1 : 0);
