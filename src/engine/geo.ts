import * as THREE from 'three';
import { rng, type Rng } from './noise';

const V3 = THREE.Vector3;
type C = THREE.ColorRepresentation;

export interface Paint { color?: C; rough?: number; glow?: number; flex?: number; pattern?: number; vary?: number; collide?: boolean }

/** Added to the roughness of what is thin, for the shader to tell. */
export const THIN = 4;
/**
 * Accumulates coloured, bevelled geometry plus a separate, simpler collision soup.
 * All shapes are placed through a matrix stack, so a kit piece can be built once and stamped anywhere.
 */
export class Geo {
  pos: number[] = []; nor: number[] = []; col: number[] = []; mat: number[] = []; idx: number[] = [];
  cpos: number[] = [];
  /** The first vertex of every piece, in the order in which they were made. */
  readonly pieces: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private p: Required<Paint> = { color: '#cbb89a', rough: 0.85, glow: 0, flex: 0, pattern: 0, vary: 0.06, collide: true };
  private c = new THREE.Color('#cbb89a');
  /** Whether the piece being made is a rail, a rope or a post: long, and too thin for somebody to be hidden by it. */
  private thin = false;
  readonly rnd: Rng;
  constructor(seed = 1) { this.rnd = rng(seed); }

  paint(p: Paint) { Object.assign(this.p, p); if (p.color !== undefined) this.c.set(p.color); return this; }
  /** Run `f` with a temporary paint. */
  with(p: Paint, f: () => void) { const q = { ...this.p }, c = this.c.clone(); this.paint(p); f(); this.p = q; this.c = c; return this; }
  get m() { return this.stack[this.stack.length - 1]; }
  at(x: number, y: number, z: number, f: () => void, ry = 0, s = 1, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V3(s, s, s));
    return this.mat4(m, f);
  }
  mat4(m: THREE.Matrix4, f: () => void) { this.stack.push(this.m.clone().multiply(m)); f(); this.stack.pop(); return this; }

  private shade() { const k = 1 + (this.rnd() - .5) * 2 * this.p.vary, h = (this.rnd() - .5) * this.p.vary * .35; return [this.c.r * (k + h), this.c.g * k, this.c.b * (k - h)] as const; }
  private vert(v: THREE.Vector3, n: THREE.Vector3, c: readonly number[], flex = this.p.flex) {
    this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z); this.col.push(c[0], c[1], c[2]);
    this.mat.push(this.p.rough + (this.thin ? THIN : 0), this.p.glow, flex, this.p.pattern);
    return this.pos.length / 3 - 1;
  }
  private slim(yes: boolean, f: () => void) { this.thin = yes; f(); this.thin = false; }
  /** Raw indexed mesh in local space. `flex` per vertex is optional. */
  mesh(pos: ArrayLike<number>, nor: ArrayLike<number>, idx: ArrayLike<number>, o: { collide?: boolean; flex?: ArrayLike<number>; colors?: ArrayLike<number> } = {}) {
    const m = this.m, nm = new THREE.Matrix3().getNormalMatrix(m), c = this.shade(), b = this.pos.length / 3, v = new V3(), n = new V3();
    const flip = m.determinant() < 0; this.pieces.push(b);
    for (let i = 0; i < pos.length; i += 3) {
      v.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(m); n.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix3(nm).normalize();
      this.vert(v, n, o.colors ? [o.colors[i], o.colors[i + 1], o.colors[i + 2]] : c, o.flex ? o.flex[i / 3] : this.p.flex);
    }
    for (let i = 0; i < idx.length; i += 3) flip ? this.idx.push(b + idx[i], b + idx[i + 2], b + idx[i + 1]) : this.idx.push(b + idx[i], b + idx[i + 1], b + idx[i + 2]);
    if (o.collide ?? false) for (let i = 0; i < idx.length; i++) { const k = idx[i] * 3; v.set(pos[k], pos[k + 1], pos[k + 2]).applyMatrix4(m); this.cpos.push(v.x, v.y, v.z); }
    return this;
  }
  buffer(g: THREE.BufferGeometry, collide = this.p.collide) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    return this.mesh(g.attributes.position.array, g.attributes.normal.array, g.index ? g.index.array : Array.from({ length: n }, (_, i) => i), { collide });
  }

  /** Box centred on x/z, standing on y. The bevel is a real chamfer with rounded normals, so edges catch light. */
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, bevel = 0.04, collide = this.p.collide) {
    const hx = w / 2, hy = h / 2, hz = d / 2, b = Math.min(bevel, hx * .45, hy * .45, hz * .45), cy = y + hy;
    const P: number[] = [], N: number[] = [], I: number[] = [];
    const id: Record<string, number> = {};
    const H = [hx, hy, hz];
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const q = [0, 0, 0]; const a1 = (a + 1) % 3, a2 = (a + 2) % 3;
      q[a] = s * H[a]; q[a1] = u * (H[a1] - b); q[a2] = v * (H[a2] - b);
      const n = [0, 0, 0]; n[a] = s;
      const sg = [0, 0, 0]; sg[a] = s; sg[a1] = u; sg[a2] = v;
      id[`${a}|${sg}`] = P.length / 3; P.push(q[0] + x, q[1] + cy, q[2] + z); N.push(...n);
    }
    const tri = (i: number, j: number, k: number) => {
      const e1 = [P[j * 3] - P[i * 3], P[j * 3 + 1] - P[i * 3 + 1], P[j * 3 + 2] - P[i * 3 + 2]], e2 = [P[k * 3] - P[i * 3], P[k * 3 + 1] - P[i * 3 + 1], P[k * 3 + 2] - P[i * 3 + 2]];
      const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const d2 = c[0] * (N[i * 3] + N[j * 3] + N[k * 3]) + c[1] * (N[i * 3 + 1] + N[j * 3 + 1] + N[k * 3 + 1]) + c[2] * (N[i * 3 + 2] + N[j * 3 + 2] + N[k * 3 + 2]);
      d2 >= 0 ? I.push(i, j, k) : I.push(i, k, j);
    };
    const g = (a: number, s: number[]) => id[`${a}|${s}`];
    for (let a = 0; a < 3; a++) {
      const a1 = (a + 1) % 3, a2 = (a + 2) % 3;
      for (const s of [-1, 1]) {
        const c = (u: number, v: number) => { const q = [0, 0, 0]; q[a] = s; q[a1] = u; q[a2] = v; return g(a, q); };
        tri(c(-1, -1), c(1, -1), c(1, 1)); tri(c(-1, -1), c(1, 1), c(-1, 1));
      }
      if (b > 0) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) { // edge along a, between faces a1 and a2
        const q = (t: number, f: number) => { const k = [0, 0, 0]; k[a] = t; k[a1] = s1; k[a2] = s2; return g(f, k); };
        tri(q(-1, a1), q(1, a1), q(1, a2)); tri(q(-1, a1), q(1, a2), q(-1, a2));
      }
    }
    if (b > 0) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const q = [sx, sy, sz]; tri(g(0, q), g(1, q), g(2, q)); }
    const [least, middle, most] = [w, h, d].sort((p, q) => p - q), k = this.m.getMaxScaleOnAxis(); this.slim(least * k <= .15 && middle * k <= .36 && most > 3 * middle, () => this.mesh(P, N, I));
    if (collide) this.hull(w, h, d, x, y, z);
    return this;
  }
  /** Invisible collision box. */
  hull(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
    const g = BOX, a = g.attributes.position, i = g.index!, v = new V3();
    for (let k = 0; k < i.count; k++) { v.fromBufferAttribute(a, i.getX(k)); v.set(v.x * w + x, (v.y + .5) * h + y, v.z * d + z).applyMatrix4(this.m); this.cpos.push(v.x, v.y, v.z); }
    return this;
  }
  /** Collision-only quad (guards, ramps over stairs). */
  hullQuad(a: number[], b: number[], c: number[], d: number[]) { const v = new V3(); for (const q of [a, b, c, a, c, d]) { v.set(q[0], q[1], q[2]).applyMatrix4(this.m); this.cpos.push(v.x, v.y, v.z); } return this; }

  /** Surface of revolution from [radius, y] points; a repeated point makes a hard edge. */
  lathe(profile: [number, number][], seg = 24, o: { collide?: boolean; arc?: number; flute?: number; flex?: boolean } = {}) {
    const P: number[] = [], N: number[] = [], I: number[] = [], F: number[] = [], arc = o.arc ?? Math.PI * 2;
    const n = profile.length, y0 = profile[0][1], y1 = profile[n - 1][1];
    const seN = (i: number) => { const a = profile[i], b = profile[i + 1]; const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l, l] as const; };
    const rows: { r: number; y: number; nr: number; ny: number }[] = [];
    for (let i = 0; i < n - 1; i++) {
      const s = seN(i); if (Math.hypot(profile[i + 1][0] - profile[i][0], profile[i + 1][1] - profile[i][1]) < 1e-6) continue;
      const smooth = (j: number) => { if (j < 0 || j >= n - 1) return null; const q = seN(j); return Math.hypot(profile[j + 1][0] - profile[j][0], profile[j + 1][1] - profile[j][1]) < 1e-6 ? null : q; };
      const pv = smooth(i - 1), nx = smooth(i + 1);
      const mk = (q: readonly number[] | null) => { let a = s[0], b = s[1]; if (q && s[0] * q[0] + s[1] * q[1] > .5) { a += q[0]; b += q[1]; } const l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
      const n0 = mk(pv), n1 = mk(nx);
      rows.push({ r: profile[i][0], y: profile[i][1], nr: n0[0], ny: n0[1] }, { r: profile[i + 1][0], y: profile[i + 1][1], nr: n1[0], ny: n1[1] });
    }
    for (const r of rows) for (let j = 0; j <= seg; j++) {
      const a = j / seg * arc, c = Math.cos(a), s = Math.sin(a), rr = r.r * (o.flute ? 1 - o.flute * (.5 + .5 * Math.cos(a * seg * .5)) : 1);
      P.push(c * rr, r.y, s * rr); N.push(c * r.nr, r.ny, s * r.nr); F.push(o.flex ? (r.y - y0) / (y1 - y0) * this.p.flex : this.p.flex);
    }
    const w = seg + 1;
    for (let i = 0; i < rows.length; i += 2) for (let j = 0; j < seg; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; I.push(a, c, b, b, c, d); }
    const R = Math.max(...profile.map((q) => q[0])), k = this.m.getMaxScaleOnAxis(); let mean = 0; for (let i = 1; i < n; i++) mean += (profile[i][0] + profile[i - 1][0]) / 2 * (profile[i][1] - profile[i - 1][1]) / ((y1 - y0) || 1e-6);
    this.slim(R * k <= .2 && Math.abs(mean) * k <= .08 && Math.abs(y1 - y0) > 6 * Math.abs(mean), () => this.mesh(P, N, I, { flex: F }));
    if (o.collide ?? this.p.collide) { this.hullCyl(R, y1 - y0, y0); }
    return this;
  }
  hullCyl(r: number, h: number, y = 0, seg = 8) {
    for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2, b = (j + 1) / seg * Math.PI * 2, A = [Math.cos(a) * r, y, Math.sin(a) * r], B = [Math.cos(b) * r, y, Math.sin(b) * r], up = (q: number[]) => [q[0], y + h, q[2]];
      this.hullQuad(A, up(A), up(B), B); const v = new V3(); for (const q of [[0, y + h, 0], up(B), up(A)]) { v.set(q[0], q[1], q[2]).applyMatrix4(this.m); this.cpos.push(v.x, v.y, v.z); } }
    return this;
  }
  cyl(r: number, h: number, x = 0, y = 0, z = 0, seg = 20, b = 0.04, r2 = r) { return this.at(x, y, z, () => this.lathe([[0, 0], [r - b, 0], [r, b], [r2, h - b], [r2 - b, h], [0, h]], seg)); }
  sphere(r: number, x = 0, y = 0, z = 0, seg = 16, sy = 1) {
    const p: [number, number][] = []; const k = Math.max(5, seg >> 1); for (let i = 0; i <= k; i++) { const a = -Math.PI / 2 + i / k * Math.PI; p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * sy]); }
    return this.at(x, y, z, () => this.lathe(p, seg));
  }
  /** Extrude a closed outline (x,y, counter-clockwise) along z, centred. */
  extrude(outline: [number, number][], depth: number, o: { holes?: [number, number][][]; collide?: boolean; smooth?: number } = {}) {
    const P: number[] = [], N: number[] = [], I: number[] = [], hz = depth / 2;
    const all = [outline, ...(o.holes ?? [])];
    const f = THREE.ShapeUtils.triangulateShape(outline.map((p) => new THREE.Vector2(...p)), (o.holes ?? []).map((h) => h.map((p) => new THREE.Vector2(...p))));
    const flat = all.flat();
    for (const s of [1, -1]) { const b = P.length / 3; for (const q of flat) { P.push(q[0], q[1], s * hz); N.push(0, 0, s); } for (const t of f) s > 0 ? I.push(b + t[0], b + t[1], b + t[2]) : I.push(b + t[0], b + t[2], b + t[1]); }
    for (const ring of all) {
      const area = ring.reduce((a, q, i) => { const r = ring[(i + 1) % ring.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0), hole = ring !== outline, sg = (area > 0) !== hole ? 1 : -1;
      const en = ring.map((q, i) => { const r = ring[(i + 1) % ring.length], dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1; return [dy / l * sg, -dx / l * sg]; });
      ring.forEach((q, i) => {
        const j = (i + 1) % ring.length, r = ring[j], e = en[i], pv = en[(i + ring.length - 1) % ring.length], nx = en[j];
        const blend = (u: number[]) => { const d = e[0] * u[0] + e[1] * u[1]; if (d < (o.smooth ?? .8)) return e; const l = Math.hypot(e[0] + u[0], e[1] + u[1]); return [(e[0] + u[0]) / l, (e[1] + u[1]) / l]; };
        const a = blend(pv), c = blend(nx), b = P.length / 3;
        P.push(q[0], q[1], hz, r[0], r[1], hz, r[0], r[1], -hz, q[0], q[1], -hz); N.push(a[0], a[1], 0, c[0], c[1], 0, c[0], c[1], 0, a[0], a[1], 0);
        sg > 0 ? I.push(b, b + 2, b + 1, b, b + 3, b + 2) : I.push(b, b + 1, b + 2, b, b + 2, b + 3);
      });
    }
    // outward winding check on the first side quad keeps callers free of orientation rules
    for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3]; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      if ((uy * vz - uz * vy) * N[a] + (uz * vx - ux * vz) * N[a + 1] + (ux * vy - uy * vx) * N[a + 2] < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
    return this.mesh(P, N, I, { collide: o.collide ?? this.p.collide });
  }
  /** Tube along points with a radius function, closed at both ends. Used for branches, rails, ribs. */
  tube(pts: THREE.Vector3[], r: number | ((t: number) => number), seg = 8, o: { collide?: boolean; flex?: (t: number) => number } = {}) {
    const P: number[] = [], N: number[] = [], I: number[] = [], F: number[] = [], n = pts.length, R = typeof r === 'number' ? () => r : r;
    const t0 = new V3().subVectors(pts[1], pts[0]).normalize(); let u = new V3(1, 0, 0); if (Math.abs(t0.x) > .8) u.set(0, 0, 1); u.addScaledVector(t0, -u.dot(t0)).normalize();
    for (let i = 0; i < n; i++) {
      const t = new V3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); u.addScaledVector(t, -u.dot(t)).normalize(); const v = new V3().crossVectors(t, u), rr = R(i / (n - 1));
      for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = u.x * c + v.x * s, ny = u.y * c + v.y * s, nz = u.z * c + v.z * s; P.push(pts[i].x + nx * rr, pts[i].y + ny * rr, pts[i].z + nz * rr); N.push(nx, ny, nz); F.push(o.flex ? o.flex(i / (n - 1)) : this.p.flex); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; I.push(a, b, c, b, d, c); }
    if (pts[0].distanceTo(pts[n - 1]) > 1e-3) for (const i of [0, n - 1]) {
      if (R(i / (n - 1)) < .012) continue;   // a point needs no lid
      const t = new V3().subVectors(pts[i], pts[i ? n - 2 : 1]).normalize(), o0 = i * (seg + 1), b = P.length / 3;
      for (let j = 0; j < seg; j++) { P.push(P[(o0 + j) * 3], P[(o0 + j) * 3 + 1], P[(o0 + j) * 3 + 2]); N.push(t.x, t.y, t.z); F.push(F[o0]); }
      for (let j = 1; j < seg - 1; j++) i ? I.push(b, b + j, b + j + 1) : I.push(b, b + j + 1, b + j);
    }
    this.slim(Math.max(...pts.map((_, i) => R(i / (n - 1)))) * this.m.getMaxScaleOnAxis() <= .08, () => this.mesh(P, N, I, { flex: F, collide: o.collide ?? false })); return this;
  }

  get empty() { return this.pos.length === 0; }
  get triangles() { return this.idx.length / 3; }
  /**
   * Pieces that share a plane where they overlap would be drawn in the same place, and which one shows is then up to the graphics chip. Whatever was made later lies on top, by a few millimetres.
   */
  private apart() {
    if (this.settled) return; this.settled = true;
    const { pos, nor, idx, pieces } = this, TIE = 8e-4, STEP = .003, n = idx.length / 3, D = new Float64Array(n), of = new Int32Array(n), planes = new Map<number, number>(), next = new Int32Array(n).fill(-1), first: number[] = [], last: number[] = [], mixed: boolean[] = [], lift = new Uint8Array(pos.length / 3); let any = false;
    if (pieces.length < 2) return;
    for (let t = 0, piece = 0; t < n; t++) {
      const i = idx[t * 3], a = i * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z); if (l < .004) continue; x /= l; y /= l; z /= l;
      while (piece + 1 < pieces.length && pieces[piece + 1] <= i) piece++; while (pieces[piece] > i) piece--;
      of[t] = piece; D[t] = pos[a] * x + pos[a + 1] * y + pos[a + 2] * z;
      const key = ((Math.round(x * 300) + 300) * 601 + Math.round(y * 300) + 300) * 601 + Math.round(z * 300) + 300, k = planes.get(key);
      if (k === undefined) { planes.set(key, first.length); first.push(t); last.push(t); mixed.push(false); } else { next[last[k]] = t; last[k] = t; if (piece !== of[first[k]]) mixed[k] = true; }
    }
    for (let k = 0; k < first.length; k++) if (mixed[k]) {
      const l: number[] = []; for (let t = first[k]; t >= 0; t = next[t]) l.push(t); l.sort((p, q) => D[p] - D[q]);
      for (let i = 0, j = 0; i < l.length; i = j) { let two = false; for (j = i + 1; j < l.length && D[l[j]] - D[l[j - 1]] < TIE; j++) two ||= of[l[j]] !== of[l[i]]; if (two) any = this.stackUp(l.slice(i, j), of, lift) || any; }
    }
    // what meets the raised face at a corner of the same piece goes along with it, or a crack would open there
    if (any) for (let q = 0; q < pieces.length; q++) {
      const from = pieces[q], to = pieces[q + 1] ?? lift.length, at = new Map<string, number[]>(), name = (v: number) => `${Math.round(pos[v * 3] * 2e3)},${Math.round(pos[v * 3 + 1] * 2e3)},${Math.round(pos[v * 3 + 2] * 2e3)}`;
      for (let v = from; v < to; v++) if (lift[v]) { const i = v * 3, k = name(v), d = at.get(k) ?? [0, 0, 0], more = lift[v] * STEP - (d[0] * nor[i] + d[1] * nor[i + 1] + d[2] * nor[i + 2]); if (more > 0) for (let j = 0; j < 3; j++) d[j] += nor[i + j] * more; at.set(k, d); }
      if (at.size) for (const [v, d] of Array.from({ length: to - from }, (_, i) => [from + i, at.get(name(from + i))] as const)) if (d) for (let j = 0; j < 3; j++) pos[v * 3 + j] += d[j];
    }
  }
  private settled = false;
  /** The same for several meshes that stand in one frame, such as a house and its finer parts: the later ones lie on top. */
  static settle(...list: Geo[]) {
    const all = new Geo(), at = list.map((g) => { const b = all.pos.length / 3; for (const k of ['pos', 'nor'] as const) for (const x of g[k]) all[k].push(x); for (const i of g.idx) all.idx.push(b + i); for (const v of g.pieces) all.pieces.push(b + v); return b * 3; });
    all.apart(); list.forEach((g, i) => { for (let k = 0; k < g.pos.length; k++) g.pos[k] = all.pos[at[i] + k]; g.settled = true; });
  }
  private stackUp(tris: number[], of: Int32Array, lift: Uint8Array) {
    const { pos, nor, idx } = this, o = idx[tris[0] * 3] * 3, big = [0, 1, 2].reduce((p, q) => Math.abs(nor[o + q]) > Math.abs(nor[o + p]) ? q : p), a = big === 0 ? 1 : 0, b = big === 2 ? 1 : 2, E = .004;
    type Piece = { id: number; tris: number[]; q: number[][]; x0: number; y0: number; x1: number; y1: number; layer: number; under: Piece[] }; const parts = new Map<number, Piece>();
    for (const t of tris) { let p = parts.get(of[t]); if (!p) parts.set(of[t], p = { id: of[t], tris: [], q: [], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, layer: 0, under: [] }); const q: number[] = []; for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k] * 3, x = pos[v + a], y = pos[v + b]; q.push(x, y); if (x < p.x0) p.x0 = x; if (y < p.y0) p.y0 = y; if (x > p.x1) p.x1 = x; if (y > p.y1) p.y1 = y; } p.tris.push(t); p.q.push(q); }
    const list = [...parts.values()].sort((p, q) => p.x0 - q.x0); let some = false;
    for (let i = 0; i < list.length; i++) for (let j = i + 1, p = list[i]; j < list.length && list[j].x0 < p.x1 - E; j++) { const q = list[j]; if (p.y0 > q.y1 - E || q.y0 > p.y1 - E || !p.q.some((s) => q.q.some((t) => overlap(s, t, E)))) continue; some = true; if (p.id < q.id) q.under.push(p); else p.under.push(q); }
    if (some) for (const p of list.sort((p, q) => p.id - q.id)) if (p.under.length) {
      const L = p.under.map((q) => q.layer); p.layer = Math.max(...L) + 1; if (p.layer > 5) p.layer = [0, 1, 2, 3, 4, 5].find((k) => !L.includes(k)) ?? 5;
      for (const t of p.tris) for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k]; lift[v] = Math.max(lift[v], p.layer); }
    }
    return some;
  }
  build(): THREE.BufferGeometry {
    this.apart();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(this.mat), 4));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  collision(): Float32Array { return new Float32Array(this.cpos); }
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
/** Whether two triangles in a plane, [x, y] three times, share more than an edge. */
const overlap = (p: number[], q: number[], e: number) => { for (const [s, o] of [[p, q], [q, p]]) for (let i = 0; i < 6; i += 2) { const j = (i + 2) % 6, k = (i + 4) % 6, l = Math.hypot(s[j] - s[i], s[j + 1] - s[i + 1]) || 1; let nx = (s[j + 1] - s[i + 1]) / l, ny = (s[i] - s[j]) / l; if ((s[k] - s[i]) * nx + (s[k + 1] - s[i + 1]) * ny > 0) { nx = -nx; ny = -ny; } if ([0, 2, 4].every((m) => (o[m] - s[i]) * nx + (o[m + 1] - s[i + 1]) * ny > -e)) return false; } return true; };

export const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number, ry = r): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });

/** Cut a big mesh into pieces of about `size` metres that share their vertices, so that what lies outside the picture is not drawn. */
export function pieces(g: THREE.BufferGeometry, size: number): THREE.BufferGeometry[] {
  const p = g.attributes.position.array, ix = g.index!.array, cells = new Map<string, number[]>(); for (let i = 0; i < ix.length; i += 3) { const k = [0, 2].map((a) => Math.round((p[ix[i] * 3 + a] + p[ix[i + 1] * 3 + a] + p[ix[i + 2] * 3 + a]) / 3 / size)).join(); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(ix[i], ix[i + 1], ix[i + 2]); }
  return [...cells.values()].map((idx) => { const q = new THREE.BufferGeometry(), b = new THREE.Box3(), v = new V3(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); for (const i of idx) b.expandByPoint(v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])); q.boundingBox = b; q.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return q; });
}
