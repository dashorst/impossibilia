import * as THREE from 'three';
import type { Geo } from '../../engine/geo';

/*
 * The body of the house: one sheet with three flat floors, three quarter-pipes and an eighth of a sphere, T metres thick and
 * round at the rim. Every floor therefore has another floor on its far side. The solid is everything within T / 2 of the sheet
 * in its middle, so "up" is the direction away from the nearest point of that sheet, on both sides and round the rim alike.
 */
export type V3 = THREE.Vector3;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Length of a floor, radius of the inner curves, thickness, radius of the outer curves. */
export const W = 30, R = 5, T = 3, OUTER = R + T;
const TURN = new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
const IN = [new THREE.Matrix4(), TURN, TURN.clone().multiply(TURN)], FLIP = new THREE.Matrix4().set(0, 0, 1, 0, 0, -1, 0, -T, 1, 0, 0, 0, 0, 0, 0, 1);
/** Reading hall, conservatory, map room, and what is on the other side of each. */
export const READING = 0, GARDEN = 1, MAPS = 2, YARD = 3, WINTER = 4, ROOF = 5;
/** Frames of the six floors. The far side of a floor has its x and z exchanged: what stands at (x, z) inside is at (z, x) out there. */
export const FRAME = [...IN, ...IN.map((m) => m.clone().multiply(FLIP))];
export const UPS = [V(0, 1, 0), V(0, 0, 1), V(1, 0, 0), V(0, -1, 0), V(0, 0, -1), V(-1, 0, 0)];
/** World axis a floor (or its far side) is perpendicular to. */
export const AXIS = ['y', 'z', 'x', 'y', 'z', 'x'] as const;
/** A point given in the frame of floor k: x and z along the floor, h above it. */
export const on = (k: number, x: number, h: number, z: number) => V(x, h, z).applyMatrix4(FRAME[k]);
export const TURNED = TURN;

const Q = V(), C = V();
/** Height above the inner side of the shell. Below -T one stands outside. */
export const lift = (p: V3) => { Q.set(Math.max(R - p.x, 0), Math.max(R - p.y, 0), Math.max(R - p.z, 0)); return R - Q.length(); };
/** Vector from the nearest point of the middle sheet to p, in Q. False in mid-air of the hall, where no floor is nearest. */
const fromSheet = (p: V3) => {
  C.set(Math.min(p.x, W), Math.min(p.y, W), Math.min(p.z, W)); Q.set(Math.max(R - C.x, 0), Math.max(R - C.y, 0), Math.max(R - C.z, 0)); const l = Q.length(); if (l < 1e-3) return false;
  C.set(Math.max(C.x, R), Math.max(C.y, R), Math.max(C.z, R)).addScaledVector(Q, -(R + T / 2) / l); Q.copy(p).sub(C); return true;
};
export const upAt = (p: V3, n: V3) => { if (!fromSheet(p)) return n; const l = Q.length(); return l > 1e-3 ? n.copy(Q).divideScalar(l) : n; };
/** Distance to the solid itself, rim included. */
export const clearance = (p: V3) => fromSheet(p) ? Q.length() - T / 2 : R;
/** Which of the six floors a point stands on, or -1 on the curves and the rim. */
export const floorAt = (p: V3) => {
  const inX = p.x > R && p.x < W, inY = p.y > R && p.y < W, inZ = p.z > R && p.z < W;
  if (inX && inZ) return p.y > -.1 && p.y < 1.6 ? READING : p.y < .1 - T ? YARD : -1; if (inX && inY) return p.z > -.1 && p.z < 1.6 ? GARDEN : p.z < .1 - T ? WINTER : -1; if (inY && inZ) return p.x > -.1 && p.x < 1.6 ? MAPS : p.x < .1 - T ? ROOF : -1; return -1;
};

/** Parametric sheet with the winding set from its normals. */
export function sheet(g: Geo, nu: number, nv: number, f: (u: number, v: number) => { p: V3; n: V3; c?: [number, number, number]; flex?: number }, collide = false) {
  const P: number[] = [], N: number[] = [], K: number[] = [], F: number[] = [], I: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = f(i / nu, j / nv); P.push(q.p.x, q.p.y, q.p.z); N.push(q.n.x, q.n.y, q.n.z); if (q.c) K.push(...q.c); if (q.flex !== undefined) F.push(q.flex); }
  const a = V(), b = V(), at = (k: number) => V(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); const m = nv + 1, k0 = Math.floor(nu / 2) * m + Math.floor(nv / 2); a.copy(at(k0 + m)).sub(at(k0)); b.copy(at(k0 + 1)).sub(at(k0)); const flip = a.cross(b).dot(V(N[k0 * 3], N[k0 * 3 + 1], N[k0 * 3 + 2])) < 0;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = i * m + j; flip ? I.push(q, q + 1, q + m, q + 1, q + m + 1, q + m) : I.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); }
  g.mesh(P, N, I, { collide, colors: K.length ? K : undefined, flex: F.length ? F : undefined });
}
/** The quarter-pipe on the low-x side of a floor. t runs 0..1 from this floor to the next one, r is measured from the axis. */
export const pipe = (t: number, z: number, r = R) => { const a = t * Math.PI / 2, s = Math.sin(a), c = Math.cos(a); return { p: V(R - s * r, R - c * r, z), n: V(s, c, 0), t: V(-c, s, 0) }; };

/** Three floors at depth h under the hall (0 is the hall's side, T the far side) with their curves. */
export function skin(g: Geo, far: boolean, collide: boolean) {
  const s = far ? -1 : 1, h = far ? T : 0, r = R + h, n = V(0, s, 0);
  for (let k = 0; k < 3; k++) g.mat4(IN[k], () => {
    sheet(g, 1, 1, (u, v) => ({ p: V(R + u * (W - R), -h, R + v * (W - R)), n }), collide);
    sheet(g, 28, 1, (u, v) => { const q = pipe(u, R + v * (W - R), r); return { p: q.p, n: q.n.multiplyScalar(s) }; }, collide);
  });
  corner(g, r, s, collide);
}
export const corner = (g: Geo, r: number, s: number, collide: boolean) => sheet(g, 28, 28, (u, v) => { const a = u * Math.PI / 2, b = Math.max(1e-3, v) * Math.PI / 2, n = V(Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)); return { p: V(R, R, R).addScaledVector(n, -r), n: n.multiplyScalar(s) }; }, collide);

/** The half-round rim, `d` proud of the solid. */
export function rim(g: Geo, collide: boolean, d = 0) {
  const r = T / 2 + d, H = Math.PI, half = (c: V3, o: V3, n: V3, v: number) => { const a = (v - .5) * H, k = o.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a)); return { p: c.clone().addScaledVector(k, r), n: k }; }, Y = V(0, 1, 0);
  for (let k = 0; k < 3; k++) g.mat4(IN[k], () => {
    sheet(g, 1, 14, (u, v) => half(V(W, -T / 2, R + u * (W - R)), V(1, 0, 0), Y, v), collide); sheet(g, 1, 14, (u, v) => half(V(R + u * (W - R), -T / 2, W), V(0, 0, 1), Y, v), collide);
    sheet(g, 10, 14, (u, v) => half(V(W, -T / 2, W), V(Math.cos(u * H / 2), 0, Math.sin(u * H / 2)), Y, v), collide); sheet(g, 28, 14, (u, v) => { const q = pipe(u, W, R + T / 2); return half(q.p, V(0, 0, 1), q.n, v); }, collide);
  });
}

/** A way out: where a floor's rim is open and a carpet runs round it. `side` is the rim, x or z in the frame of the floor. */
export interface Gate { k: number; side: 'x' | 'z'; c: number }
export const GATES: Gate[] = [{ k: READING, side: 'x', c: 20.65 }, { k: GARDEN, side: 'x', c: 14.35 }, { k: MAPS, side: 'z', c: 14.35 }];
export const GATE = 1.7, LIP = Math.PI * T / 2;
/** Point on the way through a gate: s = 0 on the brim inside, LIP on the brim outside, beyond either on the flat. */
export function through(gate: Gate, s: number, off = 0, d = 0): { p: V3; n: V3; t: V3 } {
  const r = T / 2, a = Math.PI / 2 - Math.min(Math.max(s, 0), LIP) / r, o = Math.cos(a) * r, h = Math.sin(a) * r - r, e = s < 0 ? s : s > LIP ? LIP - s : 0, sx = gate.side === 'x', put = (u: number, y: number, w: number) => sx ? V(u, y, w) : V(-w, y, u);
  // along (u) points out over the rim; across (w) is chosen so that the two gates' frames have the same hand
  const p = sx ? V(W + o + e, h, gate.c + off) : V(gate.c - off, h, W + o + e), n = put(Math.cos(a), Math.sin(a), 0), t = put(Math.sin(a), -Math.cos(a), 0); p.addScaledVector(n, d);
  return { p: p.applyMatrix4(FRAME[gate.k]), n: n.transformDirection(FRAME[gate.k]), t: t.transformDirection(FRAME[gate.k]) };
}
/** Which rim a gate is on, seen from the far side, as (x, z) there. */
export const outside = (g: Gate, inwards = 0, off = 0) => g.side === 'x' ? { x: g.c + off, z: W - inwards } : { x: W - inwards, z: g.c + off };

/**
 * Can anything on the far side of floor k be seen from this eye, or is it all behind the slab? True as soon as one sight line to the box
 * of what stands there (up to `top` high) misses it. The edges and the brim are round, and whoever is outside of the low ones may see all three.
 */
export function overRim(eye: V3, k: number, top: number) {
  const a = AXIS[k], [b, c] = (['x', 'y', 'z'] as const).filter((q) => q !== a); if (lift(eye) <= -T) return true; const t = (eye[a] + T) / (eye[a] + T + top);
  for (const u of [-T, W + 1]) for (const v of [-T, W + 1]) { const x = eye[b] + (u - eye[b]) * t, y = eye[c] + (v - eye[c]) * t; if (Math.min(x, y) < -T || Math.max(x, y) > W) return true; } return false;
}
/** Can the inside of the hall be seen from this eye? Near the brim what stands on it on that side looks over. */
export const overlooks = (e: V3) => lift(e) > -T || Math.max(e.x, e.y, e.z) > W - 4;
