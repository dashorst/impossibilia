// node tools/video.mjs <out.mp4> <seconds> <world> <js director: called as (g, t, step) every frame> [WxH] [fps]
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { open } from './harness.mjs';
const [out, secs, w, src, size = '1920x1080', fps = '60'] = process.argv.slice(2);
const [W, H] = size.split('x').map(Number), js = existsSync(src) ? readFileSync(src, 'utf8') : src;
const { browser, page, errors } = await open({ w, width: W, height: H });
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', fps, '-c:v', 'mjpeg', '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libopenh264', '-b:v', process.env.BITRATE ?? '9M', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
await page.evaluate((js) => { window.__dir = new Function('g', 't', 'dt', js); for (let i = 0; i < 6; i++) { game.update(1 / 60); game.draw(); } }, js);
const n = Math.round(secs * fps), t0 = Date.now();
for (let i = 0; i < n; i += 4) {
  const batch = await page.evaluate(async ([i, k, dt]) => {
    const r = []; for (let j = 0; j < k; j++) { window.__dir(game, (i + j) * dt, dt); game.update(dt); game.draw(); const b = await new Promise((f) => game.canvas.toBlob(f, 'image/jpeg', .94)); const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let o = 0; o < a.length; o += 32768) s += String.fromCharCode.apply(null, a.subarray(o, o + 32768)); r.push(btoa(s)); } return r;
  }, [i, Math.min(4, n - i), 1 / fps]);
  for (const b of batch) if (!ff.stdin.write(Buffer.from(b, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
}
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await browser.close();
console.log(out, `${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`); if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 4).join('\n'));
