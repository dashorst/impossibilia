// node tools/folio.mjs : what the folio leaves behind when it closes. Nobody may be taken to another place, or back to the door, by a jump.
import { chromium } from 'playwright';
const BASE = process.env.BASE ?? 'http://127.0.0.1:5260/'; let bad = 0;
const browser = await chromium.launch({ env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'disabled:' }, channel: 'chromium', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); await page.goto(`${BASE}?fresh&w=1`); await page.waitForFunction(() => window.game?.world, null, { timeout: 60000 }); await page.waitForTimeout(2500);
const state = () => page.evaluate(() => ({ index: game.index, leaving: game.leaving, open: ui.open, focus: document.activeElement?.tagName, off: game.walker.pos.distanceTo(window.__at ?? game.walker.pos) }));
const tell = (ok, what, s) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', what, JSON.stringify(s)); }, plate = (i) => page.locator('#folio .p button').nth(i).boundingBox(), walk = async () => { await page.keyboard.down('w'); await page.waitForTimeout(700); await page.keyboard.up('w'); await page.evaluate(() => { window.__at = game.walker.pos.clone(); }); };
const jump = async (key, delay = 60) => { await page.keyboard.press(key, { delay }); await page.waitForTimeout(1500); };
// a press on a picture that is let go somewhere else, and the folio closed with the key before or after that. N was taken from the City to the Disc by a jump this way
let r; for (const [when, x, y] of [['after', 940, 530], ['before', 940, 530], ['before', 480, 620]]) for (const [key, how] of [['Space', 0], ['Space', 700], ['Enter', 60]]) {
  await page.keyboard.press('1'); await page.waitForTimeout(3000); await page.keyboard.press('Tab'); await page.waitForTimeout(500); r = await plate(7); await page.mouse.move(r.x + r.width / 2, r.y + r.height / 3); await page.mouse.down(); if (when === 'before') { await page.keyboard.press('Tab'); await page.waitForTimeout(120); } await page.mouse.move(x, y, { steps: 4 }); await page.mouse.up(); if (when === 'after') await page.keyboard.press('Tab'); await page.waitForTimeout(500);
  await page.evaluate(() => { window.__at = game.walker.pos.clone(); }); await jump(key, how); const s = await state(); tell(s.index === 0 && !s.leaving, `${key} for ${how} ms; folio closed ${when} the mouse is let go at ${x}, ${y}`, s);
}
// a place chosen with the mouse, a few steps, and a jump
await page.keyboard.press('1'); await page.waitForTimeout(3500); await page.keyboard.press('Tab'); await page.waitForTimeout(500); r = await plate(1); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 3); await page.waitForTimeout(6000);
for (const key of ['Space', 'Enter']) { await walk(); await jump(key); const s = await state(); tell(s.index === 1 && !s.leaving && s.off < 3, `${key} after choosing a place with the mouse`, s); }
// with the keyboard alone the pictures can still be reached and chosen while it is open
await page.keyboard.press('Tab'); await page.waitForTimeout(500); await page.evaluate(() => document.querySelectorAll('#folio .p button')[2].focus()); await page.keyboard.press('Enter'); await page.waitForTimeout(6000); { const s = await state(); tell(s.index === 2 && !s.open, 'Enter on a picture while the folio is open', s); }
await browser.close(); process.exit(bad ? 1 : 0);
