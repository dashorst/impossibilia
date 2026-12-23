import * as THREE from 'three';
import { fold } from '../../engine/endless';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Ways over the net of the sheet. The net repeats with period L, so every step between two points carries the shift of its cell. */
export class Paths {
  private first: Int32Array; private to: Int32Array; private move: Float32Array; private len: Float32Array; private buckets: number[][]; private readonly B = 12;
  constructor(private p: V3[], quads: { v: number; s: V3 }[][], private L: number) {
    const adj = p.map(() => new Map<number, V3>());
    for (const q of quads) for (let i = 0; i < 4; i++) for (const j of [1, 2]) { const a = q[i], b = q[(i + j) % 4], s = b.s.clone().sub(a.s); adj[a.v].set(b.v, s); adj[b.v].set(a.v, s.clone().negate()); }
    const n = adj.reduce((a, m) => a + m.size, 0); this.first = new Int32Array(p.length + 1); this.to = new Int32Array(n); this.move = new Float32Array(n * 3); this.len = new Float32Array(n); let e = 0;
    adj.forEach((m, u) => { this.first[u] = e; for (const [v, s] of m) { const d = p[v].clone().add(s).sub(p[u]); this.to[e] = v; d.toArray(this.move, e * 3); this.len[e++] = d.length(); } }); this.first[p.length] = e;
    this.buckets = Array.from({ length: this.B ** 3 }, () => []); p.forEach((q, i) => this.buckets[this.cell(q, 0, 0, 0)].push(i));
  }
  private cell(p: V3, dx: number, dy: number, dz: number) { const B = this.B, c = (v: number, d: number) => (((Math.floor(v / this.L * B) + d) % B) + B) % B; return c(p.x, dx) + (c(p.y, dy) + c(p.z, dz) * B) * B; }
  /** Point of the net nearest to p. */
  nearest(p: V3) { let b = 0, d = 1e9; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const i of this.buckets[this.cell(p, x, y, z)]) { const e = fold(this.p[i], p, this.L, T).distanceToSquared(p); if (e < d) { d = e; b = i; } } return b; }
  /** Metres to walk from every point of the net to the goal. Ground near an `avoid` counts twelvefold. */
  field(goal: V3, avoid: { p: V3; r: number }[] = []): Float32Array {
    const slow = new Uint8Array(this.p.length); for (const a of avoid) this.p.forEach((q, i) => { if (fold(q, a.p, this.L, T).distanceTo(a.p) < a.r) slow[i] = 1; }); return this.spread(this.nearest(goal), slow);
  }
  private spread(g: number, slow: Uint8Array): Float32Array {
    const D = new Float32Array(this.p.length).fill(1e9), heap = new Heap(); D[g] = 0; heap.push(0, g);
    while (heap.size) { const u = heap.pop(), d = heap.key; if (d > D[u]) continue; for (let e = this.first[u]; e < this.first[u + 1]; e++) { const v = this.to[e], w = d + this.len[e] * (slow[u] ? 12 : 1); if (w < D[v]) { D[v] = w; heap.push(w, v); } } } return D;
  }
  /** Where the way down a field has led after `reach` metres. The answer lies beside p, not in the home cell. */
  ahead(D: Float32Array, p: V3, reach: number): V3 { let u = this.nearest(p), left = reach; const o = fold(this.p[u], p, this.L); while (left > 0) { const e = this.down(D, u); if (e < 0) break; o.x += this.move[e * 3]; o.y += this.move[e * 3 + 1]; o.z += this.move[e * 3 + 2]; left -= this.len[e]; u = this.to[e]; } return o; }
  private down(D: Float32Array, u: number) { let b = -1, d = D[u]; for (let e = this.first[u]; e < this.first[u + 1]; e++) if (D[this.to[e]] < d) { d = D[this.to[e]]; b = e; } return b; }
  /** Shortest walk that ends one period further along each of the axes in `turn`: a road home without a turn back. It starts near `from` and keeps to points that are `free` where it can. */
  loop(from: V3, free: (p: V3) => boolean, turn: V3): V3[] {
    const n = this.p.length, L = this.L, slow = new Uint8Array(n); this.p.forEach((p, i) => { slow[i] = free(p) ? 0 : 1; }); const D0 = this.spread(this.nearest(from), slow); let a = -1; slow.forEach((o, i) => { if (!o && (a < 0 || D0[i] < D0[a])) a = i; });
    // the net unrolled into as many cells as the way can touch; a point is its number plus the cell it is in
    const W = 5, cells = W ** 3, mid = 1, cost = new Float32Array(n * cells).fill(1e9), via = new Int32Array(n * cells).fill(-1), done = new Uint8Array(n * cells), key = (u: number, x: number, y: number, z: number) => u + n * (x + mid + W * (y + mid + W * (z + mid))), start = this.p[a], goal = start.clone().addScaledVector(turn, L), at = (k: number, o: V3) => { const c = Math.floor(k / n), p = this.p[k % n]; return o.set(p.x + (c % W - mid) * L, p.y + (Math.floor(c / W) % W - mid) * L, p.z + (Math.floor(c / W / W) - mid) * L); };
    const s = key(a, 0, 0, 0), e0 = key(a, turn.x, turn.y, turn.z), heap = new Heap(), A = V(), B = V(); cost[s] = 0; heap.push(0, s);
    while (heap.size) { const k = heap.pop(); if (done[k]) continue; done[k] = 1; if (k === e0) break; const u = k % n; at(k, A); for (let e = this.first[u]; e < this.first[u + 1]; e++) { const v = this.to[e], q = this.p[v]; B.fromArray(this.move, e * 3).add(A); const x = Math.round((B.x - q.x) / L), y = Math.round((B.y - q.y) / L), z = Math.round((B.z - q.z) / L); if (Math.min(x, y, z) < -mid || Math.max(x, y, z) >= W - mid) continue; const j = key(v, x, y, z), c = cost[k] + this.len[e] * (slow[u] ? 12 : 1); if (c < cost[j]) { cost[j] = c; via[j] = k; heap.push(c + B.distanceTo(goal), j); } } }
    const o: V3[] = []; for (let k = e0; k >= 0; k = via[k]) o.push(at(k, V())); return o.reverse();
  }
  /** Shortest way as points of unwrapped space, the first one beside `from`. */
  way(from: V3, goal: V3, avoid: { p: V3; r: number }[] = []): V3[] { const D = this.field(goal, avoid); let u = this.nearest(from); const o = [fold(this.p[u], from, this.L)]; for (let e = this.down(D, u); e >= 0; e = this.down(D, u)) { o.push(o[o.length - 1].clone().add(V().fromArray(this.move, e * 3))); u = this.to[e]; } return o; }
}
const T = V();
class Heap {
  private k: number[] = []; private v: number[] = []; key = 0;
  get size() { return this.k.length; }
  push(k: number, v: number) { let i = this.k.length; this.k.push(k); this.v.push(v); while (i) { const p = (i - 1) >> 1; if (this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; } this.k[i] = k; this.v[i] = v; }
  pop() { const r = this.v[0]; this.key = this.k[0]; const k = this.k.pop()!, v = this.v.pop()!, n = this.k.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && this.k[c + 1] < this.k[c]) c++; if (this.k[c] >= k) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c; } this.k[i] = k; this.v[i] = v; } return r; }
}
