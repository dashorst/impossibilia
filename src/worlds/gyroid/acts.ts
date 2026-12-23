import * as THREE from 'three';

/*
 * What a landmark does for whoever stands beneath it. The frame has its origin in the landmark and its y axis pointing away from the
 * one below, who stands at y = -H. An act moves the landmark itself and throws lights about; `e` swells from 0 to 1 and back.
 */
type V3 = THREE.Vector3;
export interface Act {
  /** Lights, their size in metres, and where light i of n is, t seconds into the act. */ n: number; size: number; at(i: number, e: number, t: number, o: V3, H: number): V3;
  /** The landmark: moved, turned faster (extra radians a second at e = 1), scaled. */ move?(e: number, t: number, o: V3, H: number): V3; spin?: number; flip?: boolean; grow?: number;
}
const TAU = Math.PI * 2, G = 2.39996, fr = (x: number) => x - Math.floor(x), polar = (o: V3, a: number, r: number, y: number) => o.set(Math.cos(a) * r, y, Math.sin(a) * r);
export const ACTS: Act[][] = [
  [ // pearl
    { n: 60, size: .06, grow: .3, at: (i, e, t, o, H) => { const u = fr(t * .16 + i / 60); return polar(o, i * G + u * 5, .5 + u * 3.4 * e, 1.2 * Math.sin(u * Math.PI) - u * u * (H - .3)); } }, // pollen, down in a wide spiral
    { n: 36, size: .05, move: (e, t, o, H) => o.set(Math.sin(t * .9) * e, -e * (H - 4.4) + Math.sin(t * 2.4) * .25 * e, Math.cos(t * .7) * e * .8), at: (i, e, t, o, H) => { const u = fr(t * .22 + i / 36); return polar(o, i * G + t * .4, 1.5 + u * 1.6, -e * (H - 4.4) - .4 - u * 1.4); } }, // the bell comes down to look
    { n: 72, size: .055, spin: 1.6, at: (i, e, t, o) => { const k = i % 4, u = fr(t * .3 + k / 4); return polar(o, (i >> 2) / 18 * TAU + k, 1.4 + u * 4.2 * e, Math.sin((i >> 2) / 18 * TAU * 3 + t * 3) * .3 * u); } }, // rings, like a sound one can see
    { n: 90, size: .05, grow: -.4, at: (i, e, _, o) => { const y = 1 - 2 * (i + .5) / 90, a = i * G + e * .8, r = Math.sqrt(1 - y * y), d = 1.6 + e * (3.2 + (i % 7) * .28); return o.set(Math.cos(a) * r * d, y * d, Math.sin(a) * r * d); } }, // every seed leaves, and thinks better of it
    { n: 28, size: .13, grow: .25, at: (i, e, t, o) => { const k = i % 2 ? 1 : -1, a = i / 28 * TAU + t * .9 * k; return o.set(Math.cos(a) * (1.4 + e * 1.8), Math.sin(a) * .9 * k * e, Math.sin(a) * (1.4 + e * 1.8)); } }, // a double string of pearls
    { n: 96, size: .045, at: (i, e, t, o, H) => { const u = fr(t * .28 + i * .618); return polar(o, i / 96 * TAU, 1.9 + .3 * Math.sin(i * 7), .4 - u * u * (H - .4) * e); } }, // a curtain of drops
    { n: 24, size: .05, move: (e, t, o, H) => o.set(Math.cos(t * 1.5) * 3 * e, -e * (H - 4.2) + Math.sin(t * 2.2) * .5 * e, Math.sin(t * 1.5) * 3 * e), at: (i, e, t, o, H) => { const s = t - i * .06; return o.set(Math.cos(s * 1.5) * 3 * e, -e * (H - 4.2) + Math.sin(s * 2.2) * .5 * e - i * .02, Math.sin(s * 1.5) * 3 * e); } }, // once round the visitor's head
    { n: 54, size: .16, grow: -.25, at: (i, e, t, o) => { const u = fr(t * (.12 + (i % 5) * .02) + i * .618); return polar(o, i * G + Math.sin(t + i) * .3, .8 + (i % 6) * .45 * (.4 + u) * e, (u * 7 - 3) * e); } }, // it boils over
  ],
  [ // teal
    { n: 40, size: .09, spin: 5, at: (i, e, t, o) => { const k = i % 5, a = t * (2.6 - k * .35) + (i / 5 | 0) * .11, r = 2 + k * .55 * e, q = k * .5; return o.set(Math.cos(a) * r, Math.sin(a) * r * Math.sin(q), Math.sin(a) * r * Math.cos(q)); } }, // five planets and their tails
    { n: 60, size: .045, spin: 4, at: (i, e, t, o) => { const u = fr(t * .7 + i / 60), a = i * G; return o.set(Math.cos(a) * 1.5 - Math.sin(a) * u * 3 * e, Math.sin(a) * 1.5 + Math.cos(a) * u * 3 * e, (i % 3 - 1) * .2); } }, // sparks off the teeth
    { n: 50, size: .06, flip: true, at: (i, e, t, o, H) => { const u = fr(t * .4 + i / 50); return polar(o, i * G, .1 + u * .5, -1.4 - u * u * (H - 1.6) * e); } }, // turned over, it runs out
    { n: 96, size: .05, grow: .45, at: (i, e, t, o) => { const k = i % 12, y = 1 - 2 * (k + .5) / 12, a = k * G, r = Math.sqrt(1 - y * y), d = 1.8 + fr((i / 12 | 0) / 8 + t * .5) * 4 * e; return o.set(Math.cos(a) * r * d, y * d, Math.sin(a) * r * d); } }, // twelve rays
    { n: 64, size: .085, spin: .8, at: (i, e, t, o) => { const a = i / 64 * TAU + t * .9, s = .75 * (1 + e * .55); return o.set((Math.sin(a) + 2 * Math.sin(2 * a)) * s, -Math.sin(3 * a) * s, (Math.cos(a) - 2 * Math.cos(2 * a)) * s); } }, // the knot, tied once more in light
    { n: 80, size: .06, spin: 2.4, at: (i, e, t, o, H) => { const u = fr(t * .2 + (i >> 1) / 40), a = u * TAU * 3 + (i % 2) * Math.PI; return polar(o, a, 1.2, (u - .5) * 2 * (H - .3) * Math.max(.24, e)); } }, // the ladder reaches floor and ceiling
    { n: 72, size: .055, spin: 3, at: (i, e, t, o) => { const k = i % 3, u = fr((i / 3 | 0) / 24 + t * .12) * TAU, r = 2.3 + 1.1 * e, c = Math.cos(u) * r, s = Math.sin(u) * r; return k === 0 ? o.set(c, s, 0) : k === 1 ? o.set(0, c, s) : o.set(s, 0, c); } }, // three great circles
    { n: 44, size: .075, at: (i, e, t, o, H) => { const s = t * (1.2 + (i % 4) * .15) + i * 1.3, r = .5 + e * (1.1 + (i % 5) * .3); return o.set(Math.cos(s) * r, -e * (H - 1.4) + Math.sin(s * 1.7 + i) * (.4 + e * .7), Math.sin(s) * r); } }, // the flock is let out
  ],
];
/** Seconds an act takes. */
export const LAST = 7;
