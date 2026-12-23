// node tools/firefox.mjs <outdir> <worlds…> : opens the live build in Firefox, walks a while, reports errors, frame times and a picture
import { firefox } from 'playwright'; import { mkdirSync } from 'node:fs';
const [out, ...W] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await firefox.launch({ headless: false, firefoxUserPrefs: { 'media.volume_scale': '0.0', 'webgl.enable-debug-renderer-info': true, 'media.autoplay.default': 0 } });
for (const w of W) { const p = await b.newPage({ viewport: { width: 1512, height: 860 } }), E = []; p.on('console', (m) => ['error', 'warning'].includes(m.type()) && E.push(m.text().slice(0, 400))); p.on('pageerror', (e) => E.push('PAGE ' + e.message + (e.stack ?? '').slice(0, 300)));
  const t0 = Date.now(); await p.goto(`http://127.0.0.1:5261/?fresh&w=${w}`); await p.waitForTimeout(6000); await p.keyboard.down('KeyW'); await p.waitForTimeout(3000);
  const r = await p.evaluate(() => new Promise((f) => { const T = []; let l = performance.now(), n = 0; const s = (t) => { const x = performance.now(); T.push(x - l); l = x; if (++n < 240) requestAnimationFrame(s); else { T.sort((a, b) => a - b); const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'); f({ scale: window.game?.pipe?.scale, audio: window.game?.audio?.ctx?.state, median: T[120].toFixed(1), p95: T[228].toFixed(1), gpu: g ? g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) : 'none' }); } }; requestAnimationFrame(s); }));
  await p.screenshot({ path: `${out}/${w}.png` }); console.log(w, JSON.stringify(r), [...new Set(E)].slice(0, 5)); await p.close(); }
await b.close();
