import * as THREE from 'three';

/** Being drawn: surfaces a flat walker can live in, and the line they walk along. */

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where a point of a page is right now. X runs along the page, Y is up in the drawing, N looks out of it. */
export interface Frame { p: THREE.Vector3; X: THREE.Vector3; Y: THREE.Vector3; N: THREE.Vector3 }
export interface Page { w: number; h: number; at(x: number, y: number): Frame; standing: boolean }

export class FlatPage implements Page {
  readonly N: THREE.Vector3; readonly standing: boolean;
  constructor(readonly o: THREE.Vector3, readonly X: THREE.Vector3, readonly Y: THREE.Vector3, readonly w: number, readonly h: number) { this.N = V().crossVectors(X, Y).normalize(); this.standing = Y.y > .7; }
  at(x: number, y: number): Frame { return { p: this.o.clone().addScaledVector(this.X, x).addScaledVector(this.Y, y), X: this.X, Y: this.Y, N: this.N }; }
  get matrix() { return new THREE.Matrix4().makeBasis(this.X, this.Y, this.N).setPosition(this.o); }
}

/** The side edge of a standing sheet: half a turn from the end of one face to the start of the other, on the spot where the paper stops. x runs over the arc. */
export class EdgePage implements Page {
  static R = 1.1; readonly standing = false; readonly w = Math.PI * EdgePage.R;
  constructor(readonly from: FlatPage, readonly h = from.h) {}
  at(x: number, y: number): Frame {
    const { X, N, Y, o, w } = this.from, a = x / EdgePage.R, c = Math.cos(a), s = Math.sin(a);
    return { p: o.clone().addScaledVector(X, w).addScaledVector(Y, y), X: X.clone().multiplyScalar(c).addScaledVector(N, -s), Y, N: N.clone().multiplyScalar(c).addScaledVector(X, s) };
  }
}
/** The other face of a sheet. */
export const behind = (p: FlatPage) => new FlatPage(p.o.clone().addScaledVector(p.X, p.w), p.X.clone().negate(), p.Y, p.w, p.h);

/** The turning leaf. `turn` 0 lies on the right, 1 on the left; between them the leaf is an arc whose outer edge leads. */
export class Leaf implements Page {
  turn = 0; readonly standing = false;
  constructor(readonly o: THREE.Vector3, readonly w: number, readonly h: number, readonly verso: boolean) {}
  static angles(turn: number) { const s = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }, a = Math.PI * s(turn * 1.35 - .35), b = Math.PI * s(turn * 1.35); return [a, b] as const; }
  at(x: number, y: number): Frame {
    const [a, b] = Leaf.angles(this.turn), k = (b - a) / this.w, u = this.verso ? this.w - x : x, f = a + k * u;
    const px = Math.abs(k) < 1e-5 ? Math.cos(a) * u : (Math.sin(f) - Math.sin(a)) / k, py = Math.abs(k) < 1e-5 ? Math.sin(a) * u : (Math.cos(a) - Math.cos(f)) / k, s = this.verso ? -1 : 1;
    return { p: this.o.clone().add(V(px, py, -y)), X: V(Math.cos(f) * s, Math.sin(f) * s, 0), Y: V(0, 0, -1), N: V(-Math.sin(f) * s, Math.cos(f) * s, 0) };
  }
}

/** Splits every edge that runs further than `d` along x, so that straight things on a page can follow its bend. */
export function bendable(g: THREE.BufferGeometry, d: number) {
  const src = g.toNonIndexed(), names = Object.keys(src.attributes), size = names.map((n) => src.attributes[n].itemSize), P = names.indexOf('position'), out: number[][] = names.map(() => []);
  type Vert = number[][]; const mid = (a: Vert, b: Vert): Vert => a.map((v, i) => v.map((x, j) => (x + b[i][j]) / 2)), dx = (a: Vert, b: Vert) => Math.abs(a[P][0] - b[P][0]);
  const put = (a: Vert, b: Vert, c: Vert) => { const e = [dx(a, b), dx(b, c), dx(c, a)], m = Math.max(...e); if (m > d) { const [p, q, r] = e[0] === m ? [a, b, c] : e[1] === m ? [b, c, a] : [c, a, b], h = mid(p, q); put(p, h, r); put(h, q, r); return; } for (const v of [a, b, c]) v.forEach((x, i) => out[i].push(...x)); };
  const at = (k: number): Vert => names.map((n, i) => Array.from({ length: size[i] }, (_, j) => src.attributes[n].getComponent(k, j)));
  for (let k = 0; k < src.attributes.position.count; k += 3) put(at(k), at(k + 1), at(k + 2));
  const r = new THREE.BufferGeometry(); names.forEach((n, i) => r.setAttribute(n, new THREE.Float32BufferAttribute(out[i], size[i]))); g.dispose(); return r;
}

/** A corner of the walked line. `n` is the number of drawn steps on the way here from the corner before. */
export interface Stop { page: Page; x: number; y: number; n?: number }
export interface Gate { /** direction a solid walker comes in by */ into: THREE.Vector3; /** where a solid walker leaves */ out?: THREE.Vector3; face?: THREE.Vector3; /** or the line that goes on elsewhere */ link?: { strip: Strip; end: 0 | 1 }; act?: () => boolean;
  /** or a spot on a longer line that this one branches off */ join?: { strip: Strip; s: number } }

export class Strip {
  private s0: number[] = [0]; readonly length: number; ends: [Gate | null, Gate | null] = [null, null];
  /** Lines that leave this one: whoever holds up when they pass takes the branch. */
  readonly branches: { s: number; strip: Strip }[] = [];
  /** `closed` lines run back into their own beginning. */
  constructor(readonly name: string, readonly stops: Stop[], readonly closed = false) {
    for (let i = 1; i < stops.length; i++) { const a = stops[i - 1], b = stops[i]; this.s0.push(this.s0[i - 1] + (a.page === b.page ? Math.hypot(b.x - a.x, b.y - a.y) : 0)); }
    this.length = this.s0[this.s0.length - 1];
  }
  private seg(s: number, dir: number) { const e = 1e-5 * dir; let i = 1; while (i < this.stops.length - 1 && (s + e >= this.s0[i] || this.s0[i] === this.s0[i - 1])) i++; return i; }
  /** On a closed line the beginning is also the end; which of the two it is depends on where one is going. */
  private turn(s: number, dir: number) { if (!this.closed) return Math.min(this.length, Math.max(0, s)); s = ((s % this.length) + this.length) % this.length; return dir < 0 && s < 1e-6 ? this.length : dir > 0 && s > this.length - 1e-6 ? 0 : s; }
  /** Point, frame and forward direction. `dir` picks the side at a corner. */
  at(s: number, dir = 1) {
    s = this.turn(s, dir); const i = this.seg(s, dir), a = this.stops[i - 1], b = this.stops[i], l = this.s0[i] - this.s0[i - 1] || 1, u = Math.min(1, Math.max(0, (s - this.s0[i - 1]) / l)), x = a.x + (b.x - a.x) * u; let y = a.y + (b.y - a.y) * u;
    if (b.n) { const c = u * b.n, f = c - Math.floor(c), up = Math.sign(b.y - a.y), g = up > 0 ? Math.min(1, f / .3) : Math.max(0, (f - .7) / .3); y += (g * g * (3 - 2 * g) - f) * (b.y - a.y) / b.n; }
    const f = b.page.at(x, y), t = f.X.clone().multiplyScalar(b.x - a.x).addScaledVector(f.Y, b.y - a.y).normalize();
    return { ...f, x, y, t, page: b.page, i };
  }
  /** The place on this line that lies at x on a face, as near to height y as there is one, or null. */
  find(page: Page, x: number, y: number) {
    let best: { s: number; off: number } | null = null;
    for (let i = 1; i < this.stops.length; i++) { const a = this.stops[i - 1], b = this.stops[i]; if (a.page !== page || b.page !== page || a.x === b.x || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue; const u = (x - a.x) / (b.x - a.x), off = Math.abs(a.y + (b.y - a.y) * u - y); if (!best || off < best.off) best = { s: this.s0[i - 1] + u * (this.s0[i] - this.s0[i - 1]), off }; }
    return best;
  }
  /** Moves along the line towards `wish`, continuing through switchbacks. Returns the new s, the direction taken and the way made. */
  walk(s: number, last: number, wish: THREE.Vector3, d: number): { s: number; dir: number; moved: number } {
    const want = (q: number) => { let f = -2, b = -2; if (this.closed || q < this.length - 1e-6) f = this.at(q, 1).t.dot(wish); if (this.closed || q > 1e-6) b = -this.at(q, -1).t.dot(wish); const T = .16; return f > T && b > T ? last || 1 : f > T ? 1 : b > T ? -1 : 0; };
    let dir = 0, moved = 0; for (let guard = 0; guard < 8 && d > 1e-7; guard++) { const k = want(s); if (!k) break; dir = last = k; s = this.turn(s, k); const i = this.seg(s, k), stop = k > 0 ? this.s0[i] : this.s0[i - 1], room = Math.abs(stop - s), m = Math.min(room, d); s += k * m; d -= m; moved += m; if (m < room - 1e-9) break; s = stop; if (!this.closed && (k > 0 ? s >= this.length - 1e-6 : s <= 1e-6)) break; }
    return { s, dir, moved };
  }
}
