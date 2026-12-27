// node tools/trailer.mjs film <dir> [WxH] [fps] [shot,shot] : films the shots of tools/trailer/shots.js, picture and sound of each from the same steps, so that neither waits for the other.
// ... with SOUND=1 only the sound of them once more, for pictures that are good already.
// node tools/trailer.mjs music <dir>                         : the score under all of them, in one piece.
// node tools/trailer.mjs cut <dir> [out.mp4] [bits]        : all of it in one film.
// node tools/trailer.mjs look <dir> [shot,shot] [every]      : a sheet of small pictures of what has been filmed, one for so many seconds.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright';
const [what, dir, ...rest] = process.argv.slice(2), BASE = process.env.BASE ?? 'http://127.0.0.1:5260/', SHOTS = new URL('./trailer/shots.js', import.meta.url).pathname; mkdirSync(dir, { recursive: true });
const RATE = 48000, POST = 1.5;

/** Every sound context becomes one that is worked out step by step. */
const offline = (rate) => { window.AudioContext = function () { const c = new OfflineAudioContext(2, Math.ceil(window.SECONDS * rate), rate); Object.defineProperty(c, 'state', { get: () => 'running' }); window.CTX = c; return c; };
  const later = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => later(f, ms === 3000 ? 30000 : ms, ...a); };
/** The rendered sound as a file of floats. */
const wav = async () => { const b = await window.DONE, n = b.length, L = b.getChannelData(0), R = b.getChannelData(1), v = new DataView(new ArrayBuffer(44 + n * 8)), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * 8, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 2, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 8, true); v.setUint16(32, 8, true); v.setUint16(34, 32, true); s(36, 'data'); v.setUint32(40, n * 8, true);
  for (let i = 0; i < n; i++) { v.setFloat32(44 + i * 8, L[i], true); v.setFloat32(48 + i * 8, R[i], true); } const a = new Uint8Array(v.buffer); let q = ''; for (let i = 0; i < a.length; i += 32768) q += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(q); };

async function start(w, W, H, seconds, query = '') {
  const browser = await chromium.launch({ env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'disabled:' }, channel: 'chromium', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }), errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)); }); page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.stack));
  await page.addInitScript(offline, RATE); await page.addInitScript((s) => { window.SECONDS = s; }, seconds);
  if (process.env.GATES) for (const f of readdirSync(process.env.GATES)) await page.route(`**/gates/${f}`, (r) => r.fulfill({ path: `${process.env.GATES}/${f}` }));   // a finer picture of what is behind a gate, made with FINE=2 tools/gates.mjs
  await page.goto(`${BASE}?manual&fresh&w=${w}${query}`, { waitUntil: 'load' }); await page.waitForFunction(() => window.game?.ready, null, { timeout: 90000 }); await page.addScriptTag({ path: SHOTS }); return { browser, page, errors };
}

async function film(name, W, H, fps) {
  const spec = JSON.parse(spawnSync('node', ['-e', `globalThis.window = globalThis; require('vm').runInThisContext(require('fs').readFileSync(${JSON.stringify(SHOTS)}, 'utf8')); const s = SHOTS[${JSON.stringify(name)}]; console.log(JSON.stringify({ w: s.w, secs: s.secs, pre: s.pre ?? 3 }))`]).stdout), { w, secs, pre } = spec, t0 = Date.now();
  const { browser, page, errors } = await start(w, W, H, pre + secs + POST);
  await page.evaluate(async ([name, pre, fps, W, H]) => {
    const g = game, s = SHOTS[name]; await s.init?.(g); const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d'); window.STEP = 0;
    audio.play = () => {}; if (!s.sings) audio.found = audio.chime = audio.tile = () => {}; audio.start(); audio.out.gain.cancelScheduledValues(0); audio.out.gain.setValueAtTime(.8, 0); let stop = CTX.suspend(1 / fps); window.DONE = CTX.startRendering(); window.ENDS = Math.floor(window.SECONDS * fps) - 1;
    /** One step of everything. With `see` it is drawn as well, with what still lies over it from the place before. */
    window.STEPS = async (n, see) => { const r = []; for (let i = 0; i < n && STEP < ENDS; i++) { await stop; const t = ++STEP / fps - pre, dt = (s.pace?.(t) ?? 1) / fps; s.step?.(g, t, dt); g.update(dt); s.cam?.(g, t, dt); audio.update(1 / fps); if (audio.buses.bells && !s.sings) audio.buses.bells.gain.value = 0; s.after?.(g, t, dt); if (STEP + 1 < ENDS) stop = CTX.suspend((STEP + 1) / fps); void CTX.resume();
      if (see) { g.draw(); x.globalAlpha = 1; x.drawImage(g.canvas, 0, 0, W, H); for (const o of document.querySelectorAll('canvas[style*="pointer-events"]')) if (o !== g.canvas && o !== c) { x.globalAlpha = +o.style.opacity || (o.style.opacity === '' ? 1 : 0); x.drawImage(o, 0, 0, W, H); } x.globalAlpha = 1; s.over?.(x, W, H, t, g); const b = await new Promise((f) => c.toBlob(f, 'image/jpeg', .96)), a = new Uint8Array(await b.arrayBuffer()); let q = ''; for (let o = 0; o < a.length; o += 32768) q += String.fromCharCode.apply(null, a.subarray(o, o + 32768)); r.push(btoa(q)); } else if (STEP % 15 === 0) await new Promise((f) => setTimeout(f, 1)); } return r; };
    for (let i = 0; i < 6; i++) g.draw(); await STEPS(Math.round(pre * fps), false); for (let i = 0; i < 4; i++) g.draw();
  }, [name, pre, fps, W, H]);
  if (!process.env.SOUND) { const out = `${dir}/${name}.mp4`, ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', fps, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'copy', out.replace('.mp4', '.mov')], { stdio: ['pipe', 'inherit', 'inherit'] }), n = Math.round(secs * fps);
  for (let i = 0; i < n; i += 4) for (const b of await page.evaluate((k) => STEPS(k, true), Math.min(4, n - i))) if (!ff.stdin.write(Buffer.from(b, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
  ff.stdin.end(); await new Promise((r) => ff.on('close', r)); } await page.evaluate(async () => { await STEPS(1e6, false); });
  writeFileSync(`${dir}/${name}.wav`, Buffer.from(await page.evaluate(wav), 'base64')); const log = await page.evaluate((name) => SHOTS[name].log ?? null, name); await browser.close(); console.log(name, `${Math.round(secs * fps)} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`, log ? JSON.stringify(log) : '', errors.length ? 'ERRORS ' + [...new Set(errors)].slice(0, 4).join('\n') : '');
}

if (what === 'film') { const [size = '1920x1080', fps = '60', names] = rest, [W, H] = size.split('x').map(Number), all = names?.split(',') ?? [...readFileSync(SHOTS, 'utf8').matchAll(/^SHOTS\.(\w+)/gm)].map((m) => m[1]), many = Number(process.env.AT_ONCE ?? 3); await Promise.all(Array.from({ length: many }, async () => { while (all.length) { const n = all.shift(); await film(n, W, H, Number(fps)).catch((e) => console.log(n, 'FAILED', e.message.slice(0, 1200))); } })); }
if (what === 'look') { const [names, every = '.5'] = rest; for (const n of names.split(',')) spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${dir}/${n}.mov`, '-vf', `fps=1/${every},scale=480:-1,tile=4x5:padding=4`, '-frames:v', '1', '-q:v', '3', `${dir}/${n}.jpg`], { stdio: 'inherit' }); }
if (what === 'cut') {
  // place after place; only the last one comes up out of the one before
  const all = ['stair', 'canal', 'paper', 'meadow', 'town', 'city', 'folio'], secs = (f) => Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout), len = all.map((n) => secs(`${dir}/${n}.mov`)), OVER = .6, from = len.map((_, i) => len.slice(0, i).reduce((s, q) => s + q, 0) - (i === 6 ? OVER : 0)), whole = from[6] + len[6], [out = `${dir}/trailer.mp4`, bits = '9M'] = rest;
  const PRE = JSON.parse(spawnSync('node', ['-e', `globalThis.window = globalThis; require('vm').runInThisContext(require('fs').readFileSync(${JSON.stringify(SHOTS)}, 'utf8')); console.log(JSON.stringify(Object.fromEntries(Object.entries(SHOTS).map(([k, s]) => [k, s.pre ?? 3]))))`]).stdout), H = .12, LOUD = { town: '-6dB', folio: '0dB', canal: '-1dB' };
  const v = `${all.slice(0, 6).map((_, i) => `[${i}:v]`).join('')}concat=n=6:v=1:a=0,settb=AVTB[a];[6:v]settb=AVTB[b];[a][b]xfade=transition=fade:duration=${OVER}:offset=${from[6]},fade=t=out:st=${whole - .8}:d=0.8,format=yuv420p[v]`;
  const s = all.map((n, i) => { const a = Math.max(0, from[i] - H), lead = from[i] - a, tail = i === 6 ? 0 : i === 5 ? OVER : .35; return `[${i + 7}:a]atrim=start=${PRE[n] - lead}:duration=${lead + len[i] + tail},asetpts=PTS-STARTPTS,afade=t=in:d=${i ? H * 2 : .3},afade=t=out:st=${lead + len[i] - (i === 6 ? 1.5 : 0)}:d=${i === 6 ? 1.5 : tail},volume=${LOUD[n] ?? '-3dB'},adelay=${Math.round(a * 1000)}:all=1[p${i}]`; }).join(';');
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...all.flatMap((n) => ['-i', `${dir}/${n}.mov`]), ...all.flatMap((n) => ['-i', `${dir}/${n}.wav`]), '-i', `${dir}/music.wav`, '-filter_complex', `${v};${s};[14:a]atrim=duration=${whole},afade=t=out:st=${whole - 1.2}:d=1.2,volume=2dB[m];${all.map((_, i) => `[p${i}]`).join('')}[m]amix=inputs=8:normalize=0:duration=longest,atrim=duration=${whole},volume=${process.env.GAIN ?? '7dB'},alimiter=limit=.89:level=0[s]`, '-map', '[v]', '-map', '[s]', '-c:v', 'libopenh264', '-b:v', bits, '-maxrate', process.env.MOST ?? '24M', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', out], { stdio: 'inherit' }); console.log(out, r.status ? 'FAILED' : `${whole.toFixed(1)} s`, from.map((q) => q.toFixed(1)).join(' '));
}
if (what === 'music') { const { browser, page, errors } = await start(1, 320, 180, 60); await page.evaluate(async () => { audio.start(); await SCORE(audio, CTX, game); window.DONE = CTX.startRendering(); }); writeFileSync(`${dir}/music.wav`, Buffer.from(await page.evaluate(wav), 'base64')); await browser.close(); console.log('music', errors.join('\n')); }
