import * as THREE from 'three';
import { Geo } from '../../engine/geo';

/*
 * The loop of canals. The coordinate s runs downstream in metres, v runs across (positive towards the middle of the garden).
 * Six straight reaches joined by six bends; two weirs on every reach, each a DROP lower than the last. The walker's own place on the
 * loop is always at height 0, so the whole ring rises and sinks past them, and nothing of it ever moves sideways. Where the end of a turn
 * is seen to meet its beginning, from above or from an island, the water climbs again between the weirs what it has fallen over them, three
 * and a half centimetres in a metre. Nobody sees that, for every weir still falls. Low over the water the two ends lie a turn apart, opposite the eye.
 */
export const DROP = .42, WATER = -.32, HALF_WATER = 1.6, HALF = 4.05, BEND = 7;
const REACH = [20, 13, 16, 20, 13, 16], TURN = [60, 75, 45, 60, 75, 45], CELLS = [8, 5, 6, 8, 5, 6], WEIRS = [[2, 5], [1, 3], [1, 4], [2, 5], [1, 3], [1, 4]], BENDS = [3, 4, 2, 3, 4, 2];
const mod = (a: number, n: number) => ((a % n) + n) % n, D2R = Math.PI / 180;
export interface Cell { reach: number; bend: boolean; len: number; s0: number; th: number; c: number; weir: boolean; x: number; z: number; lv: number }
export interface Spot { s: number; v: number; d: number }

export class Ring {
  readonly cells: Cell[] = []; readonly L: number; readonly H: number; readonly corner: number[] = []; readonly mid: number[] = []; readonly weirs: number[] = [];
  anchor = 0; lo = 0; /** 0 while the ring falls all the way, 1 when it ends at the height it began. */ closure = 0; /** The cell that begins where the loop is cut open, opposite the eye. */ seam = 0;
  /** How much it climbs in a metre along the water. */ private climb = 0;
  readonly uA: THREE.Vector4[]; readonly uB: THREE.Vector4[];
  constructor() {
    let x = 0, z = 0, th = 0, s = 0, lv = 0; const C = this.cells;
    const push = (reach: number, bend: boolean, len: number, c: number, weir: boolean) => { C.push({ reach, bend, len, s0: s, th, c, weir, x, z, lv }); const p = arcStep(th, c, len); x += p[0]; z += p[1]; th += c * len; s += len; if (weir) lv -= DROP; };
    REACH.forEach((l, e) => {
      this.mid.push(s + l / 2); for (let i = 0; i < CELLS[e]; i++) { const w = WEIRS[e].includes(i); if (w) this.weirs.push(s + l / CELLS[e] / 2); push(e, false, l / CELLS[e], 0, w); }
      const a = TURN[e] * D2R * BEND; this.corner.push(s + a / 2); for (let i = 0; i < BENDS[e]; i++) push(e, true, a / BENDS[e], 1 / BEND, false);
    });
    this.L = s; this.H = -lv; const n = C.length; let cx = 0, cz = 0; for (const c of C) { cx += c.x / n; cz += c.z / n; } for (const c of C) { c.x -= cx; c.z -= cz; }
    this.uA = C.map((c) => new THREE.Vector4(c.x, 0, c.z, c.th)); this.uB = C.map((c) => new THREE.Vector4(c.c, 0, 0, 0));
  }
  index(s: number) { s = mod(s, this.L); let a = 0, b = this.cells.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.cells[m].s0 <= s + 1e-9) a = m; else b = m - 1; } return a; }
  /** Height of the towpath inside a cell, measured from its upstream edge. */
  ramp(c: Cell, x: number) { if (!c.weir) return 0; const t = Math.min(1, Math.max(0, x / c.len)); return -DROP * t * t * (3 - 2 * t); }
  /** Towpath height over the covering line: always falling with s. */
  level(s: number) { const m = Math.floor(s / this.L), c = this.cells[this.index(s)]; return -m * this.H + c.lv + this.ramp(c, s - m * this.L - c.s0); }
  heading(s: number) { const c = this.cells[this.index(s)]; return c.th + c.c * (mod(s, this.L) - c.s0); }
  curv(s: number) { return this.cells[this.index(s)].c; }
  /** Where s lies, seen from above. */
  rest(s: number, v = 0, out = new THREE.Vector3()) { const c = this.cells[this.index(s)], x = mod(s, this.L) - c.s0, p = arcStep(c.th, c.c, x), t = c.th + c.c * x; return out.set(c.x + p[0] - Math.sin(t) * v, 0, c.z + p[1] + Math.cos(t) * v); }
  nearest(p: THREE.Vector3): Spot {
    let best: Spot = { s: 0, v: 0, d: 1e9 };
    for (const c of this.cells) {
      let x: number; const dx = p.x - c.x, dz = p.z - c.z;
      if (!c.bend) x = dx * Math.cos(c.th) + dz * Math.sin(c.th); else { const mx = c.x - Math.sin(c.th) * BEND, mz = c.z + Math.cos(c.th) * BEND, a = Math.atan2(p.z - mz, p.x - mx) - (c.th - Math.PI / 2); x = Math.atan2(Math.sin(a), Math.cos(a)) * BEND; }
      x = Math.min(c.len - 1e-6, Math.max(0, x)); const q = arcStep(c.th, c.c, x), t = c.th + c.c * x, ex = p.x - c.x - q[0], ez = p.z - c.z - q[1], d = Math.hypot(ex, ez); if (d < best.d) best = { s: c.s0 + x, v: -ex * Math.sin(t) + ez * Math.cos(t), d };
    }
    return best;
  }
  /** Lays the ring for an eye, and for somebody at `anchor` or, by `away` from 0 to 1, further and further off it. */
  solve(anchor: number, eye: THREE.Vector3, away = 0) {
    const n = this.cells.length; this.anchor = anchor;
    // the seam sits on a cell edge opposite the eye, never near the walker; it moves only when another edge is clearly better
    const len = Math.hypot(eye.x, eye.z) || 1, ex = eye.x / len, ez = eye.z / len, score = (i: number) => { const c = this.cells[i], d = mod(c.s0 - anchor, this.L) / this.L; return -(c.x * ex + c.z * ez) - Math.max(0, .27 - Math.min(d, 1 - d)) * 400 - (c.weir ? 3 : 0); };
    let b = this.seam, bs = score(b) + 1.6; for (let i = 0; i < n; i++) { const q = score(i); if (q > bs) { bs = q; b = i; } } this.seam = b;
    const s0 = this.cells[b].s0; this.lo = s0 + Math.floor((anchor - s0) / this.L) * this.L; if (anchor - this.lo < 1e-6) this.lo -= this.L;
    const la = this.level(anchor), over = THREE.MathUtils.smoothstep(eye.y - this.level(this.lo) + la, 3, 10); this.closure = 1 - (1 - over) * (1 - away); this.climb = this.closure * this.H / this.L;
    for (const [i, c] of this.cells.entries()) { const s = this.lo + mod(c.s0 - s0, this.L); this.uA[i].y = this.level(s + 1e-6) - la + (s - anchor) * this.climb; this.uB[i].y = this.climb; }
  }
  /** Where the point (s, v, height above the path) is drawn. */
  at(s: number, v = 0, y = 0, out = new THREE.Vector3()) {
    const i = this.index(s), c = this.cells[i], x = mod(s, this.L) - c.s0; return this.rest(s, v, out).setY(this.uA[i].y + this.ramp(c, x) + x * this.climb + y);
  }
  /** Angle on screen between the two loose ends. Zero means the picture is closed. */
  gap(eye: THREE.Vector3) { const A = this.uA[this.seam], a = new THREE.Vector3(A.x, A.y, A.z), b = a.clone(); b.y -= this.H * (1 - this.closure); return a.sub(eye).angleTo(b.sub(eye)); }
}
const arcStep = (th: number, c: number, x: number): [number, number] => Math.abs(c) < 1e-9 ? [Math.cos(th) * x, Math.sin(th) * x] : [(Math.sin(th + c * x) - Math.sin(th)) / c, (Math.cos(th) - Math.cos(th + c * x)) / c];

/** Vertex code that lays authored geometry (x = s, y above the path, z = v) onto the ring as it is drawn this frame. */
export const ringGlsl = (n: number) => `
#ifdef attribute
uniform vec4 uCA[${n}], uCB[${n}]; attribute vec4 aRing;
void onRing(inout vec3 p, inout vec3 nr){ int c = int(aRing.x + .5); vec4 A = uCA[c], B = uCB[c]; float x = aRing.y, t = A.w + B.x * x; vec2 o = abs(B.x) < 1e-5 ? vec2(cos(A.w), sin(A.w)) * x : vec2(sin(A.w + B.x * x) - sin(A.w), cos(A.w) - cos(A.w + B.x * x)) / B.x;
  vec3 T = vec3(cos(t), 0., sin(t)), I = vec3(-sin(t), 0., cos(t)); p = vec3(A.x + o.x, A.y + aRing.z + B.y * x + p.y, A.z + o.y) + T * aRing.w + I * p.z; nr = T * nr.x + vec3(0., nr.y, 0.) + I * nr.z; }
#endif
`;

/** Collects geometry in ring coordinates and remembers which point of the ring carries every vertex. */
export class RingGeo {
  readonly g: Geo; private a: number[] = [];
  constructor(private ring: Ring, seed: number) { this.g = new Geo(seed); }
  /** A rigid thing standing at (s, v). */
  obj(s: number, v: number, f: (g: Geo) => void, ry = 0, y = 0, scale = 1) {
    s = mod(s, this.ring.L); const i = this.ring.index(s), c = this.ring.cells[i], x = s - c.s0, n0 = this.g.pos.length / 3; this.g.at(s, y, v, () => f(this.g), ry, scale); const lv = this.ring.ramp(c, x);
    for (let q = n0; q < this.g.pos.length / 3; q++) this.a.push(i, x, lv, this.g.pos[q * 3] - s); return this;
  }
  /** A surface swept along one cell. The profile is [v, y] with the visible side on its left when walking from -v to +v over the top. */
  strip(i: number, prof: [number, number][], lv?: { xs: number[]; y: (x: number) => number }) {
    const c = this.ring.cells[i], n = c.bend ? 4 : c.weir ? 7 : 2, xs = lv?.xs ?? Array.from({ length: n + 1 }, (_, k) => k / n * c.len), Y = lv?.y ?? ((x: number) => this.ring.ramp(c, x)), P: number[] = [], N: number[] = [], I: number[] = [], n0 = this.g.pos.length / 3, A: number[] = [];
    for (let q = 0; q < prof.length - 1; q++) { const [z0, y0] = prof[q], [z1, y1] = prof[q + 1], l = Math.hypot(z1 - z0, y1 - y0) || 1, nz = -(y1 - y0) / l, ny = (z1 - z0) / l, b = P.length / 3; for (const x of xs) for (const [z, y] of [[z0, y0], [z1, y1]]) { const e = .02, sl = (Y(Math.min(c.len, x + e)) - Y(Math.max(0, x - e))) / (2 * e), m = Math.hypot(1, sl * ny); P.push(c.s0 + x, y, z); N.push(-sl * ny / m, ny / m, nz); A.push(i, x, Y(x), 0); } for (let k = 0; k < xs.length - 1; k++) { const o = b + k * 2; I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } }
    this.g.mesh(P, N, I); void n0; this.a.push(...A); return this;
  }
  build() { const b = this.g.build(); if (this.a.length !== this.g.pos.length / 3 * 4) throw new Error('ring geometry out of step'); b.setAttribute('aRing', new THREE.BufferAttribute(new Float32Array(this.a), 4)); return b; }
}
