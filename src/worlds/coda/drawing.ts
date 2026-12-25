import type * as THREE from 'three';
import { frame, L, mod, sheetAt, SHEETS } from './tape';

/** A finished plate, in the order in which they were finished: its picture and its colour. */
export interface Stretch { url: string; hue: string }
/** Metres of tape in one piece of the drawing, half its width there (three times what it is, or nobody would see it), and half the length of a picture on it. */
const STEP = 2, WIDE = 8, IN = .8, PIC = WIDE * IN * 16 / 9;
/** How steeply the knot is looked at, how far from, and how many seconds it takes to turn round once. */
const TILT = .39, AWAY = 420, ROUND = 110;
const PAPER = '#f4ebd8', INK = '#1f1a17', PENCIL = '#1f1a178a', N = Math.round(L / STEP);
type P = [x: number, y: number, z: number];

/** As far as the tape lies for so many finished plates, and for the part that is found of the next one. A picture stands in the middle of its stretch. */
export const reachOf = (done: number, part: number) => done >= SHEETS ? L : sheetAt(0) - 32 + 64 * (done + Math.min(part, .99));

/** The last place as the surveyor draws it: their own tape, in pencil as far as it still has to be walked, in ink and colour as far as it has been, with the finished plates on it. It turns while it is being looked at. */
export class Drawing {
  readonly canvas = document.createElement('canvas'); private x = this.canvas.getContext('2d')!;
  private f: ReturnType<typeof frame>[] = []; private rims: THREE.Vector3[][] = []; /** How far the knot reaches above and below its middle, however it is turned. */ private above = 0; private below = 0; private stretches: Stretch[] = []; private pictures = new Map<string, HTMLCanvasElement>(); private reach = 0; private shown = 0; private yaw = .9; private last = 0; private going = 0;
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** What there is to draw from now on. The tape runs out from where it was when somebody last looked. */
  set(stretches: Stretch[], part: number) {
    this.stretches = stretches; this.reach = reachOf(stretches.length, part); if (this.reach < this.shown) this.shown = 0;
    for (const { url } of stretches) if (!this.pictures.has(url)) { const small = document.createElement('canvas'), im = new Image(); this.pictures.set(url, small); im.onload = () => { small.width = 256; small.height = 144; const c = small.getContext('2d')!; c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, 256, 144); if (this.still) this.draw(); }; im.src = url; }
  }
  /** Whoever opens the folio sees the walker come round the front, with the end of the tape in their hands. */
  start() { this.stop(); this.last = performance.now(); const { p } = frame(this.reach); this.yaw = Math.PI + Math.atan2(p.x, p.y) - .5; if (this.still) this.shown = this.reach; const go = (t: number) => { const dt = Math.min(.1, Math.max(0, t - this.last) / 1000); this.last = t; this.yaw += dt * 2 * Math.PI / ROUND; this.shown += (this.reach - this.shown) * (1 - Math.exp(-dt * 1.9)); if (this.reach - this.shown < .2) this.shown = this.reach; this.draw(); if (!this.still) this.going = requestAnimationFrame(go); }; this.going = requestAnimationFrame(go); }
  stop() { cancelAnimationFrame(this.going); }

  /** Every place on the tape, and the size and the height at which the knot stays on the sheet however it is turned. */
  private measure() {
    if (!this.f.length) {
      this.f = Array.from({ length: N }, (_, i) => frame(i * STEP)); const ct = Math.cos(TILT), st = Math.sin(TILT); this.rims = [-WIDE, WIDE].map((v) => this.f.map(({ p, a }) => p.clone().addScaledVector(a, v)));
      for (const q of this.rims.flat()) { const flat = Math.hypot(q.x, q.y); for (let y = 0; y < 6.3; y += .1) { const u = flat * Math.sin(y), s = AWAY / (AWAY + u * ct - q.z * st), h = (q.z * ct + u * st) * s; this.above = Math.max(this.above, h); this.below = Math.max(this.below, -h); } }
    }
    const c = this.canvas, d = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const k = h * .93 / (this.above + this.below); return [w, h, k, h * .035 + this.above * k] as const;
  }

  private draw() {
    const [W, H, k, M] = this.measure(), x = this.x, whole = this.stretches.length >= SHEETS; if (!W) return;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), ct = Math.cos(TILT), st = Math.sin(TILT), px = H / 320;
    const eye = (p: THREE.Vector3): P => { const u = p.x * cy - p.y * sy, v = p.x * sy + p.y * cy, z = v * ct - p.z * st, s = k * AWAY / (AWAY + z); return [W / 2 + u * s, M - (p.z * ct + v * st) * s, z]; };
    const [A, B] = this.rims.map((rim) => rim.map(eye)), mid = (i: number): P => [(A[i][0] + B[i][0]) / 2, (A[i][1] + B[i][1]) / 2, (A[i][2] + B[i][2]) / 2];
    const path = (...q: number[][]) => { x.beginPath(); q.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); }, line = (p: number[], q: number[]) => { x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); }, on = (p: P, q: P, t: number) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

    // the sheet: bare paper with a wash of every finished place behind its own stretch, and evening over it when all ten are there
    x.globalAlpha = 1; x.setLineDash([]); x.fillStyle = PAPER; if (whole) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#54549c'); g.addColorStop(.55, '#b98fb0'); g.addColorStop(1, '#f0b99c'); x.fillStyle = g; } x.fillRect(0, 0, W, H);
    if (whole) { x.fillStyle = '#fff6e0'; for (let i = 0; i < 70; i++) { const a = some(i * 3.1), b = some(i * 7.7), y = a * a * H * .8, r = px * (.5 + some(i * 1.9) * .8); x.globalAlpha = .25 + .65 * b * (1 - y / H); x.beginPath(); x.arc(some(i * 5.3) * W, y, r, 0, 7); x.fill(); } x.globalAlpha = 1; }
    this.stretches.forEach(({ hue }, j) => { const wet = Math.min(1, Math.max(0, (this.shown - sheetAt(j) + 24) / 40)); if (!wet) return; const q = mid(Math.round(sheetAt(j) / STEP)); wash(x, W / 2 + (q[0] - W / 2) * 1.3, M + (q[1] - M) * 1.15, H * .37 * (.5 + .5 * wet), hue, j, whole ? .13 : .17 * wet); });
    // the pencil lines it was set out with
    x.strokeStyle = whole ? '#fff8ea38' : '#1f1a172e'; x.lineWidth = px * .8; for (const r of [21, 42, 63]) { x.beginPath(); x.ellipse(W / 2, M, r * k, r * k * st, 0, 0, 7); x.stroke(); } x.beginPath(); for (let i = 0; i < 3; i++) { const a = this.yaw + i * Math.PI / 3, c = Math.cos(a) * 74 * k, s = Math.sin(a) * 74 * k * st; line([W / 2 - c, M - s], [W / 2 + c, M + s]); } x.stroke();

    const pieces: { z: number; paint: () => void }[] = [];
    for (let i = 0; i < N; i++) {
      const i2 = (i + 1) % N, s = i * STEP, z = (mid(i)[2] + mid(i2)[2]) / 2, a = A[i], b = B[i], c = A[i2], d = B[i2], inked = s < this.shown, j = Math.round((s + 1 - sheetAt(0)) / 64), off = s - sheetAt(Math.min(SHEETS - 1, Math.max(0, j))), framed = off >= -PIC && off + STEP <= PIC;
      pieces.push({ z, paint: () => {
        const { n } = this.f[i], front = (c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0]) < 0, u = n.x * cy - n.y * sy, v = n.x * sy + n.y * cy, lit = Math.abs(u * .55 + n.z * .5 - v * .67), m = .62 + .46 * lit;
        x.setLineDash([]); path(a, c, d, b); x.closePath(); x.fillStyle = !inked ? PAPER : front ? `rgb(${238 * m | 0},${172 * m | 0},${48 * m | 0})` : `rgb(${206 * m | 0},${132 * m | 0},${58 * m | 0})`; x.fill(); x.strokeStyle = x.fillStyle; x.lineWidth = px * .7; x.stroke();
        // shadow is cut in lines, as everywhere here: the darker, the further they run across
        const dark = Math.max(0, .78 - lit * 1.15); if (inked && !framed && dark > .04) { x.strokeStyle = INK; x.globalAlpha = .5; x.lineWidth = px * .55; x.beginPath(); for (const t of [0, .5]) { const p = on(a, c, t), q = on(b, d, t), l = dark * (.8 + .35 * Math.sin(i * 1.7 + t * 5)); x.moveTo(p[0], p[1]); x.lineTo(p[0] + (q[0] - p[0]) * l, p[1] + (q[1] - p[1]) * l); } x.stroke(); x.globalAlpha = 1; }
        const lo = (1 - IN) / 2, hi = 1 - lo;
        if (framed) { // one upright strip of the picture on it. It is never mirrored, whichever side of the tape is looked at
          const up = on(a, b, hi)[1] < on(a, b, lo)[1] ? hi : lo, dn = 1 - up; let p = on(a, b, up), q = on(c, d, up), r = on(a, b, dn), u0 = (off + PIC) / (2 * PIC), wide = STEP / (2 * PIC); if (q[0] < p[0]) { r = on(c, d, dn); [p, q] = [q, p]; u0 = 1 - u0 - wide; }
          const e = .12, pic = j < this.stretches.length && this.shown > sheetAt(j) + PIC ? this.pictures.get(this.stretches[j].url) : undefined, f = [q[0] + r[0] - p[0], q[1] + r[1] - p[1]];
          if (inked) { path(p, q, f, r); x.closePath(); x.fillStyle = PAPER; x.fill(); x.strokeStyle = PAPER; x.lineWidth = px * .5; x.stroke(); }
          if (pic?.width) { x.save(); x.transform(q[0] - p[0], q[1] - p[1], r[0] - p[0], r[1] - p[1], p[0], p[1]); const s0 = Math.max(0, u0 - e * wide), s1 = Math.min(1, u0 + wide * (1 + e)); x.drawImage(pic, s0 * 256, 0, (s1 - s0) * 256, 144, (s0 - u0) / wide, 0, (s1 - s0) / wide, 1); x.globalAlpha = Math.max(0, 1 - m) * .8; x.fillStyle = '#1a1020'; x.fillRect((s0 - u0) / wide, 0, (s1 - s0) / wide, 1); x.restore(); }
          x.strokeStyle = inked ? INK : PENCIL; x.lineWidth = px * .8; if (inked || i % 2) { x.beginPath(); line(p, q); line(r, f); if (Math.abs(off) + STEP * 2 > PIC && (off < 0 ? off - STEP < -PIC : off + 2 * STEP > PIC)) { const l = (off < 0) === (p[0] === on(a, b, up)[0]) ? [p, r] : [q, f]; line(l[0], l[1]); } x.stroke(); }
        }
        x.strokeStyle = inked ? INK : PENCIL; x.lineWidth = px * (inked ? 1.1 : .8); if (inked || i % 2) { x.beginPath(); line(a, c); line(b, d); x.stroke(); }
        if (inked) { const t = i % 5 ? .055 : .1; x.lineWidth = px * .8; x.beginPath(); line(a, on(a, b, t)); line(b, on(b, a, t)); x.stroke(); }
      } });
    }
    // the metres stand on it in tens, the right way up on either side
    for (let s = 10; s < L && s < this.shown - 4; s += 10) { const j = Math.min(SHEETS - 1, Math.max(0, Math.round((s - sheetAt(0)) / 64))); if (Math.abs(s - sheetAt(j)) < PIC + 6) continue; const i = s / STEP, a = A[i], b = B[i], q = mid(i), n = mid((i + 1) % N), way = [(n[0] - q[0]) / STEP, (n[1] - q[1]) / STEP], over = [(a[0] - b[0]) / (2 * WIDE), (a[1] - b[1]) / (2 * WIDE)], u = way[0] < 0 ? -1 : 1, v = over[1] < 0 ? -1 : 1; if (Math.abs(way[0] * over[1] - way[1] * over[0]) < k * k * .12) continue;
      pieces.push({ z: q[2] - 4, paint: () => { x.save(); x.transform(way[0] * u, way[1] * u, over[0] * v, over[1] * v, q[0], q[1]); x.fillStyle = INK; x.globalAlpha = .82; x.font = `${s < 100 ? 6.4 : 5}px "Hoefler Text","Iowan Old Style",Palatino,Georgia,serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(s), 0, .3); x.restore(); } }); }
    // whoever does the measuring stands where the tape ends for now
    if (this.shown > 4) { const i = Math.min(N - 1, Math.floor(this.shown / STEP)) % N, q = mid(whole && this.shown >= L ? 0 : i); pieces.push({ z: q[2] - 9, paint: () => surveyor(x, q[0], q[1] + 3 * k, px * 1.15 * AWAY / (AWAY + q[2])) }); }
    pieces.sort((p, q) => q.z - p.z); for (const p of pieces) p.paint();
  }
}

/** The same number between 0 and 1 for the same n. */
const some = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** Water colour: a few thin layers with an edge that ran out, darkest where they lie over each other and along the rim where the water stood. */
const LAYERS = new Map<number, Path2D[]>();
const layers = (seed: number) => Array.from({ length: 5 }, (_, l) => { const path = new Path2D(); for (let i = 0; i < 110; i++) { const a = i / 110 * Math.PI * 2, d = (1.06 - l * .13) * (1 + .13 * Math.sin(a * 2 + seed * 2.1 + l) + .07 * Math.sin(a * 5 + seed + l * 2.3) + .03 * Math.sin(a * 11 + seed * 3.7 + l * 1.9) + .012 * Math.sin(a * 17 + seed + l)); path.lineTo(Math.cos(a) * d * 1.3, Math.sin(a) * d); } path.closePath(); return path; });
function wash(c: CanvasRenderingContext2D, x: number, y: number, r: number, hue: string, seed: number, strength: number) {
  let all = LAYERS.get(seed); if (!all) LAYERS.set(seed, all = layers(seed)); c.save(); c.translate(x, y); c.scale(r, r); c.fillStyle = c.strokeStyle = hue; c.lineWidth = .012;
  for (const l of all) { c.globalAlpha = strength; c.fill(l); c.globalAlpha = strength * .8; c.stroke(l); }
  c.restore();
}

/** Hat, cloak, lamp: about twenty-eight dots high at size 1, with the feet at x, y. */
function surveyor(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.save(); c.setLineDash([]); c.translate(x, y); c.scale(s, s); c.lineJoin = 'round'; c.lineWidth = 1; c.strokeStyle = INK;
  const g = c.createRadialGradient(9, -17, 0, 9, -17, 11); g.addColorStop(0, '#ffd77af0'); g.addColorStop(.25, '#ffd77a90'); g.addColorStop(1, '#ffd77a00'); c.fillStyle = g; c.fillRect(-4, -30, 26, 26); c.fillStyle = '#fff3cf'; c.beginPath(); c.arc(9, -17, 1.7, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#232a4e'; c.beginPath(); c.moveTo(-1.6, -21); c.quadraticCurveTo(-5.4, -9, -6.6, 0); c.quadraticCurveTo(0, 1.8, 6.6, 0); c.quadraticCurveTo(5.2, -9, 1.6, -21); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(1.8, -17); c.quadraticCurveTo(3, -8, 2.6, .6); c.stroke();
  c.fillStyle = '#fbf5e6'; c.beginPath(); c.moveTo(0, -29); c.lineTo(7.4, -20.4); c.quadraticCurveTo(0, -18.2, -7.4, -20.4); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(0, -29); c.lineTo(-1, -19.4); c.stroke(); c.restore();
}
