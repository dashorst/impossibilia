// node tools/sound.mjs <world> "name=js" ... : puts the walker somewhere in the real-time build and prints how loud each ambience layer is there.
import { open, BASE } from './harness.mjs';
const [w, ...pairs] = process.argv.slice(2), { browser, page, errors } = await open({ w }); await page.goto(`${BASE}?fresh&w=${w}`); await page.waitForFunction(() => window.game?.ready);
await page.keyboard.press('KeyC'); await page.waitForTimeout(500);
for (const p of ['start=', ...pairs]) { const i = p.indexOf('='); await page.evaluate((js) => new Function('g', 'V', js)(game, game.walker.pos.constructor), p.slice(i + 1)); await page.waitForTimeout(3500);
  console.log(p.slice(0, i).padEnd(12), await page.evaluate(() => `${audio.c?.state} step ${game.world.step?.(game) ?? 'default'}  ` + Object.entries(audio.live).map(([k, v]) => `${k} ${v.toFixed(2)} (bus ${(audio.buses[k]?.gain.value ?? -1).toFixed(2)})`).join(', '))); }
if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 4).join('\n')); await browser.close();
