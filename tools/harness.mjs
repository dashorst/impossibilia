import { chromium } from 'playwright';
export const BASE = process.env.BASE ?? 'http://127.0.0.1:5260/';
/** Opens the game in manual mode: nothing moves until the tool steps it, so captures are repeatable. */
export async function open({ w = 1, width = 1600, height = 900, query = '' } = {}) {
  const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 3000)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.stack));
  await page.goto(`${BASE}?manual&fresh&w=${w}${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.game?.world, null, { timeout: 60000 }).catch(() => errors.push('game never loaded'));
  return { browser, page, errors };
}
