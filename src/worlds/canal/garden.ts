import * as THREE from 'three';
import { arc, type Geo } from '../../engine/geo';
import { rng } from '../../engine/noise';

export const C = { stone: '#bccac0', pale: '#e2e6dc', path: '#cfc9b2', moss: '#749a5c', tile: '#2c8a78', tile2: '#3fa58c', wood: '#5d3f38', coral: '#d8604a', gold: '#d9b36a', deep: '#8fa394', earth: '#6d6a4c' };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** One hanging shoot with paired narrow leaves. Sways more towards its end. */
export function strand(g: Geo, R: () => number, top: THREE.Vector3, len: number, out: THREE.Vector3, colors: string[], leaf = .2, gap = .17) {
  const n = Math.max(3, Math.round(len / gap)), P: number[] = [], N: number[] = [], I: number[] = [], F: number[] = [], bow = .25 + R() * .35, tw = R() * 6.28;
  for (let i = 0; i < n; i++) {
    const t = i / n, y = top.y - len * t, o = bow * Math.sin(Math.min(1, t * 1.6) * Math.PI * .5), x = top.x + out.x * o + Math.sin(tw + t * 5) * .05, z = top.z + out.z * o + Math.cos(tw + t * 4) * .05, a0 = tw + i * 2.4, s = leaf * (.75 + R() * .5) * (1 - t * .35);
    for (const k of [0, Math.PI]) { const a = a0 + k, ca = Math.cos(a), sa = Math.sin(a), b = P.length / 3, w = s * .2, nx = ca * .45 + out.x * .7, nz = sa * .45 + out.z * .7, l = Math.hypot(nx, .6, nz); P.push(x, y, z, x + ca * s * .42 - sa * w, y - s * .5, z + sa * s * .42 + ca * w, x + ca * s * .42 + sa * w, y - s * .5, z + sa * s * .42 - ca * w, x + ca * s * .55, y - s * 1.15, z + sa * s * .55); for (let q = 0; q < 4; q++) { N.push(nx / l, .6 / l, nz / l); F.push(.3 + t * 2.6); } I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  g.with({ color: colors[(R() * colors.length) | 0], rough: .75, vary: .16, collide: false }, () => g.mesh(P, N, I, { flex: F }));
}
/** Willow: a leaning trunk, a fan of arching limbs and curtains that stop just above the ground. */
export function willow(wood: Geo, leaves: Geo, o: { h?: number; seed?: number; strands?: number; floor?: number; leaf?: string[]; spread?: number } = {}) {
  const R = rng(o.seed ?? 1), H = o.h ?? 8, pal = o.leaf ?? ['#8fae4c', '#a9c45c', '#7a9c45', '#c2d071'], tips: { p: THREE.Vector3; d: THREE.Vector3 }[] = [], lean = R() * 6.28, sp = o.spread ?? 1;
  const trunk = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return V(Math.cos(lean) * t * t * H * .1 + Math.sin(t * 5) * .08, t * H * .5, Math.sin(lean) * t * t * H * .1); }), top = trunk[6], limbs = 9;
  wood.with({ color: '#5a4a3c', rough: .95, vary: .05, collide: false }, () => {
    wood.tube(trunk, (t) => H * .05 * (1 - t * .45) + H * .035 * (1 - t) ** 6, 10);
    for (let i = 0; i < limbs; i++) {
      const a = i / limbs * 6.283 + R() * .5, r = H * (.26 + R() * .2) * sp, up = H * (.3 + R() * .2), pts = Array.from({ length: 9 }, (_, k) => { const t = k / 8; return V(top.x + Math.cos(a + t * .3) * r * t, top.y + up * Math.sin(t * Math.PI * .62) - H * .04 * t * t, top.z + Math.sin(a + t * .3) * r * t); });
      wood.tube(pts, (t) => H * .022 * (1 - t * .85), 6); for (let k = 2; k < 9; k++) tips.push({ p: pts[k], d: V(Math.cos(a), 0, Math.sin(a)) });
    }
  });
  wood.hullCyl(H * .07, H * .5, 0, 7);
  const n = o.strands ?? 230; for (let i = 0; i < n; i++) { const t = tips[(R() * tips.length) | 0], a = R() * 6.283, q = t.p.clone().add(V(Math.cos(a) * R() * H * .11, (R() - .4) * H * .06, Math.sin(a) * R() * H * .11)), d = V(q.x, 0, q.z).normalize(), len = Math.min(q.y - (o.floor ?? .7), H * (.24 + R() * .42)); if (len > .5) strand(leaves, R, q, len, d, pal, H * .032, H * .024); }
}

/** Low roof with a hollow slope and lifted corners, standing on the current origin. Half sides a and b. */
export function roof(g: Geo, a: number, b: number, h: number, o: { lift?: number; color?: string; rib?: string; ridge?: number } = {}) {
  const lift = o.lift ?? .42, ridge = o.ridge ?? Math.max(0, a - b), top = (sx: number, t: number, u: number, side: number) => { // u across the slope -1..1, t eave to ridge
    const w = side ? b * (1 - t) : ridge + (a - ridge) * (1 - t), dep = side ? ridge + (a - ridge) * (1 - t) : b * (1 - t), y = h * Math.pow(t, 1.45) + lift * Math.pow(Math.abs(u), 4) * (1 - t) ** 2; return side ? V(sx * dep, y, u * w * sx) : V(-u * w * sx, y, sx * dep); };
  for (const side of [0, 1]) for (const sx of [-1, 1]) {
    const U = 12, T = 7, P: number[] = [], N: number[] = [], I: number[] = []; for (let i = 0; i <= T; i++) for (let j = 0; j <= U; j++) { const t = i / T, u = j / U * 2 - 1, p = top(sx, t, u, side), e = .02, du = top(sx, t, u + e, side).sub(top(sx, t, u - e, side)), dt = top(sx, Math.min(1, t + e), u, side).sub(top(sx, Math.max(0, t - e), u, side)), n = du.cross(dt).normalize(); if (n.y < 0 || !Number.isFinite(n.y)) n.negate(); if (n.lengthSq() < .5) n.set(0, 1, 0); P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); }
    for (let i = 0; i < T; i++) for (let j = 0; j < U; j++) { const q = i * (U + 1) + j; I.push(q, q + 1, q + U + 1, q + 1, q + U + 2, q + U + 1); }
    fixWinding(P, N, I); g.with({ color: o.color ?? C.tile, rough: .42, vary: .05 }, () => g.mesh(P, N, I)); g.with({ color: C.wood }, () => g.mesh(P.map((x, i) => i % 3 === 1 ? x - .07 : x), N.map((x) => -x), flip(I)));
    const m = side ? b : a, ribs = Math.max(4, Math.round(m * 2 / .42)); g.with({ color: o.rib ?? C.tile2, rough: .4, vary: .08 }, () => { for (let j = 0; j <= ribs; j++) { const u = j / ribs * 2 - 1; g.tube([0, .2, .42, .68, .97].map((t) => top(sx, t, u, side).add(V(0, .02, 0))), .045, 5); } });
  }
  g.with({ color: C.pale, rough: .6 }, () => { for (const x of [-1, 1]) for (const z of [-1, 1]) { const pts = [0, .15, .35, .6, 1].map((t) => { const p = top(z, t, -x * z, 0); return V(p.x, p.y + .07, p.z); }); g.tube(pts, .075, 6); g.sphere(.1, pts[0].x, pts[0].y, pts[0].z, 8); } if (ridge > .05) g.tube([V(-ridge, h + .08, 0), V(0, h + .05, 0), V(ridge, h + .08, 0)], .1, 6); });
  g.with({ color: C.gold, rough: .35 }, () => { if (ridge < .05) g.at(0, h, 0, () => g.lathe([[.16, 0], [.2, .1], [.08, .2], [.14, .36], [.05, .5], [0, .72]], 12)); });
}
const flip = (I: number[]) => { const o: number[] = []; for (let i = 0; i < I.length; i += 3) o.push(I[i], I[i + 2], I[i + 1]); return o; };
function fixWinding(P: number[], N: number[], I: number[]) { for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], u = V(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), v = V(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]); if (u.cross(v).dot(V(N[a], N[a + 1], N[a + 2])) < 0) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } } }

/** Slim post on a stone foot, with a bracket under the beam. */
export function post(g: Geo, h: number, r = .1) { g.with({ color: C.pale }, () => g.lathe([[r * 2, 0], [r * 2.1, .1], [r * 1.5, .2]], 10)); g.with({ color: C.coral, rough: .55, vary: .03 }, () => { g.lathe([[r, .18], [r * .94, h - .25], [r * 1.5, h - .12], [r * 1.5, h]], 10); }); g.hullCyl(r * 1.6, h, 0, 5); }

/** Freestanding ring of stone. The opening is a full circle whose centre hangs at height cy. */
export function moonGate(g: Geo, r: number, cy: number, o: { d?: number; w?: number; cap?: boolean } = {}) {
  const w = o.w ?? .5, d = o.d ?? .6, seg = 72, circ = (q: number): [number, number][] => Array.from({ length: seg }, (_, i) => { const a = i / seg * Math.PI * 2; return [Math.cos(a) * q, cy + Math.sin(a) * q]; });
  g.with({ color: C.pale, collide: false }, () => { g.extrude(circ(r + w), d, { holes: [circ(r)] }); }); g.with({ color: C.stone, collide: false }, () => { g.extrude(circ(r + .16), d + .14, { holes: [circ(r - .03)] }); g.extrude(circ(r + w + .03), d + .1, { holes: [circ(r + w - .11)] }); });
  if (o.cap !== false) { const a0 = .22, n = 30; g.with({ color: C.tile, rough: .42, vary: .1, collide: false }, () => { for (let i = 0; i < n; i++) { const a = Math.PI * (a0 + (1 - 2 * a0) * (i + .5) / n); g.at(Math.cos(a) * (r + w), cy + Math.sin(a) * (r + w), 0, () => { g.box((r + w) * Math.PI * (1 - 2 * a0) / n * 1.02, .09, d + .5, 0, 0, 0, .03); g.box(.07, .13, d + .56, 0, .02, 0, .03); }, 0, 1, 0, a - Math.PI / 2); } }); for (const s of [a0, 1 - a0]) { const a = Math.PI * s; g.with({ color: C.gold, rough: .35, collide: false }, () => g.sphere(.15, Math.cos(a) * (r + w + .06), cy + Math.sin(a) * (r + w + .06), 0, 10)); } }
}
/** Pierced parapet panel along x: a rail, a sill and a ring between them. */
export function fret(g: Geo, len: number, h = .62) { g.with({ collide: false }, () => { g.box(len, .1, .2, 0, 0, 0, .025); g.box(len + .02, .1, .24, 0, h - .1, 0, .03); const r = (h - .2) / 2; g.at(0, h / 2, 0, () => { const c = (q: number) => arc(0, 0, q, 0, Math.PI * 2 * 15 / 16, 15); g.extrude(c(r), .1, { holes: [c(r - .055)] }); }); for (const s of [-1, 1]) g.box(.07, h - .18, .12, s * (r + .1), .09, 0, .015); }); }
export function stoneLamp(g: Geo, h = 1) { g.with({ color: C.stone, collide: false }, () => { g.lathe([[.2, 0], [.2, .1], [.09, .18], [.08, h * .6], [.2, h * .7], [.2, h * .76]], 8); g.at(0, h * .76, 0, () => { for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.box(.05, .24, .05, x * .11, 0, z * .11, .01); }); g.at(0, h * .76 + .24, 0, () => g.lathe([[.33, .02], [.3, .08], [.12, .2], [.05, .24], [.07, .3], [0, .38]], 8)); }); g.with({ color: '#ffcf8a', glow: 3.2, vary: 0, collide: false }, () => g.box(.15, .2, .15, 0, h * .76 + .02, 0, .03)); }

export function lilyPad(g: Geo, r: number, color: string) { const n = 12, P = [0, 0, 0], N = [0, 1, 0], I: number[] = []; for (let i = 0; i <= n; i++) { const a = .22 + i / n * (6.283 - .44), c = Math.cos(a), s = Math.sin(a); P.push(c * r, .02 + .03 * Math.sin(a * 3), s * r); N.push(c * -.12, 1, s * -.12); if (i) I.push(0, i + 1, i); } g.with({ color, rough: .4, vary: .12, collide: false }, () => g.mesh(P, N, I)); }
export function lotus(g: Geo, s: number, color: string) {
  g.with({ color, rough: .6, vary: .08, collide: false }, () => { for (const [n, open, len, a0] of [[8, 1.05, 1, 0], [7, .62, .92, .4], [5, .25, .75, .1]]) for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, ca = Math.cos(a), sa = Math.sin(a), up = Math.cos(open), ou = Math.sin(open), P: number[] = [], N: number[] = [], w = .3 * s; for (const [t, k] of [[0, .15], [.45, 1], [.8, .7], [1, 0]]) for (const q of [-1, 1]) { const r = ou * t * len * s, y = up * t * len * s + t * t * .12 * s; P.push(ca * r - sa * w * k * q * .5, y, sa * r + ca * w * k * q * .5); N.push(-ca * up, ou, -sa * up); } g.mesh(P, N, [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]); } });
  g.with({ color: '#f0c04a', collide: false }, () => g.lathe([[.1 * s, .05 * s], [.13 * s, .25 * s], [0, .27 * s]], 8));
}
/** Weathered limestone pillar hill. */
export function karst(g: Geo, r: number, h: number, seed: number) {
  const R = rng(seed), U = 24, T = 16, P: number[] = [], I: number[] = [], w = Array.from({ length: 6 }, (_, i) => [i + 2, R() * 6.28, (.14 + R() * .1) / Math.sqrt(i + 1)]), lx = (R() - .5) * .5, lz = (R() - .5) * .5;
  for (let i = 0; i <= T; i++) for (let j = 0; j <= U; j++) { const t = i / T, a = j / U * 6.2832, prof = Math.pow(Math.max(0, 1 - Math.pow(t, 1.9)), .8) * (1 + .5 * (1 - t) ** 4); let d = 1; for (const [f, p, m] of w) d += m * Math.sin(f * a + p + t * f * 1.1); d += .06 * Math.sin(t * 21 + seed); P.push(Math.cos(a) * r * prof * d + lx * t * r, t * h * (1 + .05 * Math.sin(a * 2 + seed)) - 3, Math.sin(a) * r * prof * d + lz * t * r); }
  for (let i = 0; i < T; i++) for (let j = 0; j < U; j++) { const q = i * (U + 1) + j; I.push(q, q + U + 1, q + 1, q + 1, q + U + 1, q + U + 2); }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); b.setIndex(I); b.computeVertexNormals(); const nn = b.attributes.normal, base = new THREE.Color('#9fae9c'), moss = new THREE.Color('#5f8a5c'), col: number[] = []; for (let i = 0; i < nn.count; i++) { const m = THREE.MathUtils.smoothstep(nn.getY(i) + Math.sin(i * 7.7) * .12, .12, .5), c = base.clone().lerp(moss, m); col.push(c.r, c.g, c.b); } g.mesh(P, nn.array, I, { colors: col });
}
/** Boat grown from one leaf: a cupped hull with a raised midrib and a curling stem that carries a lamp. Bow at +x. */
export function leafBoat(g: Geo) {
  const U = 18, W = 6, half = (t: number) => .68 * Math.pow(Math.sin(Math.PI * Math.min(1, t * .94 + .03)), .8), keel = (t: number) => .55 * Math.pow(Math.abs(t * 2 - 1), 3.2); const P: number[] = [], I: number[] = [];
  for (let i = 0; i <= U; i++) for (let j = -W; j <= W; j++) { const t = i / U, u = j / W, w = half(t); P.push((t - .5) * 3, keel(t) + .34 * Math.pow(Math.abs(u), 2.2) * (w / .68) + .02, u * w); } const m = W * 2 + 1; for (let i = 0; i < U; i++) for (let j = 0; j < m - 1; j++) { const q = i * m + j; I.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); b.setIndex(I); b.computeVertexNormals(); g.with({ color: '#9fbf4f', rough: .5, vary: 0, collide: false }, () => g.buffer(b, false));
  g.with({ color: '#dfe39a', rough: .5, collide: false }, () => { g.tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return V((t - .5) * 3, keel(t) + .045, 0); }), .035, 6); for (let i = 2; i < 16; i += 2) for (const s of [-1, 1]) { const t = i / 18, t2 = t + .07, w = half(t2); g.tube([V((t - .5) * 3, keel(t) + .04, 0), V((t2 - .5) * 3 - .02, keel(t2) + .06 + .34 * .22 * (w / .68), s * w * .5), V((t2 - .5) * 3 + .03, keel(t2) + .05 + .3 * (w / .68), s * w * .93)], .014, 4); } g.tube(Array.from({ length: 14 }, (_, i) => { const t = i / 13; return V(1.45 + Math.sin(t * 2.6) * .42, .5 + t * 1.25, 0); }), (t) => .045 * (1 - t * .6), 6); });
  g.with({ color: '#ffcf80', glow: 4, vary: 0, collide: false }, () => g.at(1.62, 1.42, 0, () => g.lathe([[0, 0], [.09, .05], [.11, .16], [.06, .27], [0, .3]], 10)));
}
export function carp(g: Geo) { // nose at +x
  const pr: [number, number][] = [[0, -.42], [.035, -.34], [.075, -.15], [.1, .08], [.08, .26], [.035, .36], [0, .4]]; g.with({ rough: .35, vary: 0, collide: false }, () => { g.at(0, 0, 0, () => g.lathe(pr, 10), 0, 1, 0, -Math.PI / 2); g.mesh([-.36, .02, 0, -.66, .14, .02, -.56, 0, 0, -.66, -.13, .02], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3]); for (const s of [-1, 1]) g.mesh([.12, 0, s * .07, -.02, -.03, s * .27, -.1, 0, s * .08], [0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2]); });
}
/** Clipped shrub: a dark heart under a skin of small leaves, some of them blossoms. Half axes a along x, h up, b along z. */
export function bush(g: Geo, R: () => number, a: number, h: number, b: number, leaf: string[], bloom: string[] = [], k = 1) {
  g.with({ color: '#3f5a34', rough: 1, flex: .1, vary: .05, collide: false }, () => g.mat4(new THREE.Matrix4().makeScale(a * .9, h * .92, b * .9), () => g.sphere(1, 0, 0, 0, 10)));
  const n = Math.round(150 * k * Math.sqrt((a * h + b * h + a * b) / 1.2)); for (let i = 0; i < n; i++) { const u = R() * .98, t = R() * 6.283, q = Math.sqrt(1 - u * u), nx = Math.cos(t) * q, nz = Math.sin(t) * q, wob = 1 + .1 * Math.sin(t * 5 + u * 4), x = nx * a * wob, y = u * h * wob, z = nz * b * wob, fl = bloom.length > 0 && R() < .3, s = (fl ? .075 : .1) * (.8 + R() * .5), r = R() * 6.283, e1 = V(-Math.sin(t), 0, Math.cos(t)), N0 = V(nx / a, u / h, nz / b).normalize(), e2 = V(0, 0, 0).crossVectors(N0, e1), A = e1.clone().multiplyScalar(Math.cos(r)).addScaledVector(e2, Math.sin(r)), B = V(0, 0, 0).crossVectors(N0, A), P: number[] = [], N: number[] = []; for (const [p, w] of [[-1, 0], [0, .55], [0, -.55], [1, 0]]) { const l = s * (fl ? 1 : 1.25), v = V(x, y, z).addScaledVector(A, p * l).addScaledVector(B, w * l * (fl ? 1.7 : 1)).addScaledVector(N0, .03 + Math.abs(p) * -.03 + R() * .03); P.push(v.x, v.y, v.z); N.push(N0.x, N0.y, N0.z); } g.with({ color: fl ? bloom[(R() * bloom.length) | 0] : leaf[(R() * leaf.length) | 0], flex: .35, vary: .16, rough: .7, collide: false }, () => g.mesh(P, N, [0, 2, 1, 1, 2, 3])); }
}
