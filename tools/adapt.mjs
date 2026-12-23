// node tools/adapt.mjs : drives pipe.adapt with modelled machines and prints how the resolution and the frame rate behave
import { open } from './harness.mjs';
const { browser, page, errors } = await open({ w: 1, width: 1512, height: 860 });
const cases = {
  'fast machine': { cost: 5 }, 'fast, 1 ms clock with jitter': { cost: 5, ms: 1, jit: 1.2 },
  'gpu 20 ms at full size, no timer': { cost: 20, ms: 1 }, 'gpu 30 ms at full size, no timer': { cost: 30, ms: 1 }, 'gpu 16 ms, no timer': { cost: 16, ms: 1 },
  'gpu 20 ms, timer': { cost: 20, timer: 1 }, '30 Hz power saving, no timer': { cost: 5, hz: 30, ms: 1 },
  'busy for 5 s, then quiet, no timer': { cost: 5, busy: [600, 900], ms: 1, jit: 1.2 }, 'gpu 20 ms for 10 s, then 6 ms, no timer': { cost: 20, cost2: 6, at: 600, ms: 1 }, '120 Hz, gpu 6': { cost: 6, hz: 120 },
  'fast gpu, half of all frames late': { cost: 5, noise: .55, ms: 1 }, 'fast gpu, 3 s busy, 5 s quiet': { cost: 5, noise: .7, every: [180, 480], ms: 1 }, 'gpu 20 ms and a busy machine at times': { cost: 20, noise: .7, every: [120, 1200], ms: 1 },  'gpu 45 ms, no timer': { cost: 45, ms: 1 },
};
for (const [name, c] of Object.entries(cases)) { const r = await page.evaluate((c) => {
  const p = game.pipe, keep = p.resize; p.resize = () => {}; const g = Object.getOwnPropertyDescriptor(p, 'gpuMs'); let gpu = 0; Object.defineProperty(p, 'gpuMs', { get: () => c.timer ? gpu : 0, set() {}, configurable: true }); p.adaptive = true;
  Object.assign(p, { scale: 1, cool: 0, top: 1, hold: 0, trial: 300, idle: 900, rose: 0, late: 0, doubt: false, from: null }); p.frameTimes.length = 0;
  const V = 1000 / (c.hz ?? 60), N = 120 * 60; let rnd = 7, t = 0, last = 0, slow = 0, ch = 0, prev = 1, sum = 0, spells = []; const S = [];
  for (let f = 0; t < 240000; f++) { rnd = (rnd * 16807) % 2147483647; const u = rnd / 2147483647 - .5; const cost = (c.at && f > c.at ? c.cost2 : c.cost) * p.scale ** 2 + (c.busy && f > c.busy[0] && f < c.busy[1] ? 12 + 8 * u : 0); gpu = cost;
    const dt = (Math.max(1, Math.ceil(cost / V - 1e-6)) + (c.noise && (!c.every || f % c.every[1] < c.every[0]) && u + .5 < c.noise ? 1 : 0)) * V; t += dt; if (dt > 17.5 && !(c.hz === 30)) slow++; const now = t + u * (c.jit ?? 0), q = c.ms ? Math.round(now) : now; p.adapt(q - last); last = q; if (p.scale !== prev) { ch++; prev = p.scale; } sum += p.scale; S.push(p.scale); }
  p.resize = keep; if (g) Object.defineProperty(p, 'gpuMs', g); else { delete p.gpuMs; p.gpuMs = 0; }
  const n = S.length; return { mean: (sum / n).toFixed(2), end: p.scale.toFixed(2), changes: ch, late: slow, lateLastMinute: 0, trace: [.02, .05, .1, .2, .4, .6, .8, 1].map((k) => S[Math.min(n - 1, (n * k) | 0)].toFixed(2)).join(' ') }; }, c); console.log(name.padEnd(44), JSON.stringify(r)); }
if (errors.length) console.log(errors.slice(0, 3)); await browser.close();
