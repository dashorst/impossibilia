import * as THREE from 'three';

/** Points on the ground, and which of them lie a step apart. Recorded by tools/ways.mjs from the walk that every world describes past everything in it. */
interface Net { p: THREE.Vector3[]; up: THREE.Vector3[]; to: [number, number][][]; /** Whether something takes one along from here: 1 lifts whoever stands there, 2 has to come by first. */ ride: number[] }
/** Two points this near belong together, in metres. Something further than FAR from every point is not on the net. */
const STEP = 1.15, FAR = 7;

/** What the lamp asks of the ways through a place. `start` says where somebody is, before `far` and `next`. */
export interface Footways {
  start(p: THREE.Vector3, up: THREE.Vector3): boolean;
  /** How many metres there are to walk to q, or null when no way is known. */
  far(q: THREE.Vector3): number | null;
  /** A point `ahead` metres on along the way to q, or null where one waits for it. */
  next(q: THREE.Vector3, ahead: number): THREE.Vector3 | null;
  /** Whether q lies on the other side of a wall that has one way through. */
  across?(q: THREE.Vector3): boolean;
}

/** The places that have been recorded. */
const KNOWN = new Set(['stair', 'canal', 'house', 'meadow', 'paper', 'tower']);

/** The ways through a place, for a lamp that shows somebody where to go: in a straight line that would be through walls. */
export class Ways implements Footways {
  private net: Net | null = null; private cost = new Float64Array(0); private via = new Int32Array(0); private from = -1;
  constructor(key: string) { if (KNOWN.has(key)) fetch(`ways/${key}.json`).then((r) => r.ok ? r.json() : null).then((d: number[][] | null) => { if (d) this.net = Ways.build(d); }).catch(() => { /* then the lamp points straight at things */ }); }
  get ready() { return this.net !== null; }
  /** Every row: place in decimetres, up in tenths, and whether one walked here from the row before (1) or was carried (0). */
  private static build(d: number[][]): Net {
    const p = d.map((r) => new THREE.Vector3(r[0], r[1], r[2]).multiplyScalar(.1)), up = d.map((r) => new THREE.Vector3(r[3], r[4], r[5]).normalize()), to: [number, number][][] = d.map(() => []), ride = d.map(() => 0);
    const cells = new Map<string, number[]>(), at = (q: THREE.Vector3, i = 0, j = 0, k = 0) => `${Math.floor(q.x / 2) + i},${Math.floor(q.y / 2) + j},${Math.floor(q.z / 2) + k}`; p.forEach((q, i) => { const c = at(q), l = cells.get(c); if (l) l.push(i); else cells.set(c, [i]); });
    p.forEach((q, i) => {
      if (i) { const v = q.clone().sub(p[i - 1]), l = v.length(); if (d[i][6] && v.dot(up[i]) < .9 * l) { to[i - 1].push([i, l]); to[i].push([i - 1, l]); } else { to[i - 1].push([i, d[i][6] ? l : 6]); ride[i - 1] = d[i][6] ? 1 : 2; } }   // a ride goes one way, and so does whatever lifts somebody straight up
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of cells.get(at(q, a, b, c)) ?? []) if (Math.abs(j - i) > 1 && up[i].dot(up[j]) > .8) { const l = q.distanceTo(p[j]); if (l < STEP && Math.abs(q.clone().sub(p[j]).dot(up[i])) < .5) to[i].push([j, l]); }
    }); return { p, up, to, ride };
  }
  private nearest(q: THREE.Vector3, up?: THREE.Vector3) { const n = this.net!; let best = -1, d = FAR; for (let i = 0; i < n.p.length; i++) { const l = n.p[i].distanceTo(q); if (l < d && (!up || n.up[i].dot(up) > .6)) { d = l; best = i; } } return best; }
  /** Measures the ways from where somebody is. Before `far` and `next`. */
  start(p: THREE.Vector3, up: THREE.Vector3) {
    const n = this.net; if (!n) return false; const s = this.nearest(p, up); if (s < 0) return false; if (s === this.from) return true; this.from = s;
    const N = n.p.length, cost = this.cost = new Float64Array(N).fill(1e9), via = this.via = new Int32Array(N).fill(-1), heap: [number, number][] = [[0, s]]; cost[s] = 0;
    while (heap.length) { const [c, i] = heap[0], e = heap.pop()!; if (heap.length) { let k = 0; for (;;) { let m = 2 * k + 1; if (m >= heap.length) break; if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++; if (heap[m][0] >= e[0]) break; heap[k] = heap[m]; k = m; } heap[k] = e; } if (c > cost[i]) continue;
      for (const [j, l] of n.to[i]) { const t = c + l; if (t < cost[j] - 1e-4) { cost[j] = t; via[j] = i; let k = heap.length; heap.push([t, j]); while (k) { const h = (k - 1) >> 1; if (heap[h][0] <= t) break; heap[k] = heap[h]; k = h; } heap[k] = [t, j]; } } }
    return true;
  }
  /** How many metres there are to walk to q, or null when no way is known. */
  far(q: THREE.Vector3) { const i = this.nearest(q); return i < 0 || this.cost[i] > 1e8 ? null : this.cost[i] + this.net!.p[i].distanceTo(q); }
  /** A point some steps ahead on the way to q, but not beyond where a ride begins before one is there. Null where one waits for it. */
  next(q: THREE.Vector3, ahead: number) { const n = this.net!; let i = this.nearest(q); if (i < 0 || this.cost[i] > 1e8) return q; if (this.cost[i] <= ahead) return q; let j = i, stop = -1; while (this.via[j] >= 0) { const k = this.via[j]; if (n.ride[k] === 2 && this.cost[k] <= 1.6) return null; if (n.ride[k] && this.cost[k] > .9) stop = k; if (this.cost[j] > ahead) i = j; j = k; } return n.p[stop >= 0 && this.cost[stop] < this.cost[i] ? stop : i]; }
}
