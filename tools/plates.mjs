// node tools/plates.mjs [worlds] ; the picture of every place, for the folio and for the sheet that leads there: public/plates/<n>.jpg, and how it is cut into the cards that lie in the page there: <n>.webp
// Red, green and blue say what is on the first card, on the first two and on the first three. The rest is on the last. Every card holds about as much of the picture, and its edge goes where it is half.
import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from './harness.mjs';
// distance, pitch and turn of the eye; left out, the opening view
const VIEW = { 4: [8, .05, 0], 10: [999, .5, 0], 11: [10, .25, .5] };
const ws = process.argv[2]?.split(',').map(Number) ?? Array.from({ length: 11 }, (_, i) => i + 1); mkdirSync('public/plates', { recursive: true });
for (const w of ws) {
  const { browser, page, errors } = await open({ w, width: 1920, height: 1080 });
  const [url, cut] = await page.evaluate(async (v) => {
    const g = window.game, o = g.orbit, go = (n) => { for (let i = 0; i < n; i++) g.update(1 / 60); }; g.world.mark = false; go(2);
    if (v) { o.intro = 0; o.want = o.dist = Math.min(v[0], g.world.cam.max); o.pitch = v[1]; o.dir.applyAxisAngle(o.up, v[2]); go(60); }
    for (let i = 0; i < 40; i++) { go(1); g.draw(); if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0)); }
    g.draw(); const c = document.createElement('canvas'); c.width = 960; c.height = 540; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(g.canvas, 0, 0, 960, 540); 
    const pipe = g.pipe, gl = pipe.gl, cam = o.cam, [w, h] = pipe.internalSize, RT = pipe.lit.constructor, rt = new RT(w, h, { type: 1015, depthBuffer: false }), SM = pipe.m.light.constructor, m = new SM({ glslVersion: '300 es', depthTest: false, depthWrite: false, vertexShader: pipe.m.light.vertexShader, uniforms: { tD: { value: pipe.lit.depthTexture }, nf: { value: cam.projectionMatrixInverse.clone() } }, fragmentShader: 'precision highp float; uniform sampler2D tD; uniform mat4 nf; layout(location=0) out vec4 o; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); float d = texelFetch(tD, p, 0).r; vec2 q = (vec2(p) + .5) / vec2(textureSize(tD, 0)) * 2. - 1.; vec4 v = nf * vec4(q, d * 2. - 1., 1.); o = vec4(d >= .99999 ? 9e3 : -v.z / v.w); }' });
    pipe.tri.material = m; gl.setRenderTarget(rt); gl.render(pipe.fsScene, pipe.fsCam); const a = new Float32Array(w * h * 4); gl.readRenderTargetPixels(rt, 0, 0, w, h, a); gl.setRenderTarget(null);
    const X = 480, Y = 270, far = new Float32Array(X * Y); for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) far[j * X + i] = Math.log(a[(Math.floor((1 - (j + .5) / Y) * h) * w + Math.floor((i + .5) / X * w)) * 4]);
    // where the cuts go: in the emptiest places between a quarter, a half and three quarters of the picture
    const all = [...far].sort((p, q) => p - q), at = (p) => all[Math.min(all.length - 1, Math.floor(p * all.length))], ends = [[.12, .34], [.38, .62], [.66, .88]].map(([lo, hi]) => { let best = -1, end = 0; for (let p = lo; p < hi; p += .01) { const gap = (at(p + .012) - at(p)) * (1 - Math.abs(p - (lo + hi) / 2)); if (gap > best) { best = gap; end = (at(p + .012) + at(p)) / 2; } } return end; });
    const R = 7, blur = (s) => { let q = s; for (let n = 0; n < 3; n++) for (const [dx, dy] of [[1, 0], [0, 1]]) { const t = new Float32Array(X * Y); for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { let sum = 0; for (let k = -R; k <= R; k++) sum += q[Math.min(Y - 1, Math.max(0, j + dy * k)) * X + Math.min(X - 1, Math.max(0, i + dx * k))]; t[j * X + i] = sum / (2 * R + 1); } q = t; } return q; };
    const masks = ends.map((e) => blur(far.map((v) => v <= e ? 1 : 0))), k = document.createElement('canvas'); k.width = X; k.height = Y; const y = k.getContext('2d'), im = y.createImageData(X, Y); for (let i = 0; i < X * Y; i++) { for (let n = 0; n < 3; n++) im.data[i * 4 + n] = Math.round(masks[n][i] * 255); im.data[i * 4 + 3] = 255; } y.putImageData(im, 0, 0);
    return [c.toDataURL('image/jpeg', .84), k.toDataURL('image/webp', .9)];
  }, VIEW[w]);
  const b = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(`public/plates/${w}.jpg`, b); const q = Buffer.from(cut.split(',')[1], 'base64'); writeFileSync(`public/plates/${w}.webp`, q); console.log(w, `${Math.round(b.length / 1024)} KB, cut ${Math.round(q.length / 1024)} KB`, errors.slice(0, 2).join('\n')); await browser.close();
}
