import * as THREE from 'three';
import type { Geo } from '../../engine/geo';
import { rock } from '../../engine/kit';
import { rng } from '../../engine/noise';
import { T } from './houses';
import type { Period } from './spiral';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ss = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
export type Put = (x: number, coarsest: number, f: (g: Geo, lod: number) => void) => void;

/** A sandy cove outside the quay. Its sand runs from the quay wall into the water. */
export const COVE = { x0: 44.5, x1: 74.5, x: 59, z: 19.2 };
const SAND: [number, number][] = [[14.6, .67], [16, .52], [18.5, .34], [21, .1], [23.4, -.2], [26, -.75], [30, -2.4]];
const bay = (x: number) => ss(x, COVE.x0, COVE.x0 + 6) * (1 - ss(x, COVE.x1 - 6, COVE.x1));
/** At either end the sea takes the sand from the outside in. Against the quay it lies high until there is none left to stand on, so that nobody ends up in a pit below the edge. */
const HEAP = [4, 3, 2];
const profile = (x: number) => { const w = bay(x); return SAND.map(([z, y], i): [number, number] => [14.6 + (z - 14.6) * (.55 + .45 * w), mix(-1.9, y, Math.min(1, w * (HEAP[i] ?? 1.25)))]); };
export const sandAt = (x: number, z: number) => { const p = profile(x); for (let i = 1; i < p.length; i++) if (z <= p[i][0]) { const [a, b] = [p[i - 1], p[i]]; return mix(a[1], b[1], Math.max(0, (z - a[0]) / (b[0] - a[0]))); } return -3; };

/** How deep somebody may wade before the sand stops carrying them. */
const WADE = -.42;
/** How high the sand has to lie against the quay, so that one can step up from it. */
const REACH = .36;
/** The sand to walk on, as quads of [x, y, z], down to where the water comes to the knees. */
export function strand(quad: (a: [number, number, number][]) => void) { for (let x = COVE.x0; x < COVE.x1; x += .75) for (let z = 14.6; z < 26; z += .4) { const q = [[x, z], [x, z + .4], [x + .75, z + .4], [x + .75, z]].map(([a, b]): [number, number, number] => [a, sandAt(a, b), b]); if (q.every((v) => v[1] > WADE) && Math.min(sandAt(x, 14.6), sandAt(x + .75, 14.6)) > REACH) quad(q); } }
export function cove(p: Period) {
  p.sweep(COVE.x0, COVE.x1, profile, '#ecdcb2', { step: 1 }); const R = rng(515);
  // two heads of rock hold the sand
  for (const [x, z, r] of [[45.6, 17, 1.7], [44.6, 19.4, 1.2], [47, 21.6, 1], [73.4, 17, 1.6], [74.6, 19.6, 1.3], [72, 22, .9], [48.4, 23.6, .6], [70.6, 24, .7]]) p.put(x, 2, (g, l) => g.with({ color: R.pick(['#a89e8c', '#978f82', '#b7ab94']), collide: false, vary: .08 }, () => g.at(0, -.7, z, () => { rock(g, r, x | 0, .9, l ? 1 : 3); if (!l) g.hullCyl(r * .8, r * 1.5, -.4, 8); })));
  // parasols, towels, a boat hauled up, and what the sea leaves
  for (const [x, z, a, b, t] of [[52.2, 17.4, T.azure, '#f6f1e6', .12], [67, 17.8, T.red, '#f6f1e6', -.1], [64.2, 20.6, T.ochre, '#f6f1e6', .08]] as const) { const y = sandAt(x, z); p.put(x, 2, (g, l) => g.at(0, y, z, () => { const n = 12; g.with({ color: '#f1efea', collide: false }, () => g.cyl(.035, 2.35, 0, -.1, 0, 8, .005)); for (let i = 0; i < n; i++) { const w0 = i / n * 6.2832, w1 = (i + 1) / n * 6.2832, P: number[] = [], N: number[] = [], I: number[] = []; for (const [r, h] of [[0, 2.35], [.75, 2.2], [1.42, 1.86]]) for (const w of [w0, w1]) { P.push(Math.cos(w) * r, h, Math.sin(w) * r); N.push(Math.cos(w) * .35, .93, Math.sin(w) * .35); } for (const k of [0, 2]) I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k, k + 2, k + 1, k + 1, k + 2, k + 3); g.with({ color: i % 2 ? a : b, vary: 0, collide: false }, () => { g.mesh(P, N, I); const m = (w0 + w1) / 2; g.at(Math.cos(m) * 1.37, 1.7, Math.sin(m) * 1.37, () => g.box(.02, .19, .72, 0, 0, 0, 0), -m); }); } g.with({ color: '#f1efea', collide: false }, () => g.sphere(.06, 0, 2.38, 0, 8)); if (!l) g.hullCyl(.06, 2, 0, 5); }, 0, 1, t, t)); 
    p.put(x, 1, (g) => g.at(.9, y - .02, z + .7, () => { for (let i = 0; i < 6; i++) g.with({ color: i % 2 ? b : a, collide: false, vary: .02 }, () => g.box(.76, .035, .3, 0, .02, (i - 2.5) * .3, 0)); g.with({ color: b, collide: false }, () => g.box(.6, .13, .3, 0, .05, -.8, .05)); }, .4)); }
  for (let i = 0; i < 46; i++) { const x = 48 + R() * 23, z = 15.6 + R() * 6.6, k = R(), a = R() * 6.28, s = .07 + R() * .08; p.put(x, 0, (g) => g.at(0, sandAt(x, z) + .005, z, () => { if (k < .3) g.with({ color: R.pick(['#e0744a', '#d9506a', '#e8a04a']), collide: false }, () => { for (let q = 0; q < 5; q++) g.tube([V(0, .02, 0), V(s * .9, .025, 0), V(s * 2, .005, 0)].map((v) => v.applyAxisAngle(V(0, 1, 0), q / 5 * 6.2832)), (t) => s * .38 * (1 - t * .8), 5); }); else if (k < .75) g.with({ color: R.pick(['#f7e6da', '#f0c9b8', '#f4f0e6']), collide: false }, () => g.at(0, .01, 0, () => g.lathe([[0, s * .9], [s * .3, s * .5], [s * .42, s * .2], [s * .8, s * .12], [s * .85, 0]], 7, { flute: .1 }), 0, 1, .5)); else g.with({ color: '#a89e8c', collide: false }, () => g.sphere(s, 0, 0, 0, 7, .6)); }, a)); }
}

/** An iron post with a lamp on a crook, hanging over -x. */
const lantern = (g: Geo) => { g.with({ color: '#2f4a6a', rough: .5, collide: false }, () => { g.cyl(.045, 2.5, 0, 0, 0, 8, .01); g.tube([V(0, 2.4, 0), V(-.12, 2.62, 0), V(-.36, 2.64, 0), V(-.42, 2.5, 0)], .03, 6); g.at(-.42, 2.12, 0, () => { g.lathe([[.17, .28], [.02, .4], [0, .4]], 8); g.lathe([[0, -.04], [.12, -.04], [.12, 0]], 8); for (let k = 0; k < 4; k++) { const a = k * 1.571 + .785; g.box(.015, .28, .015, Math.cos(a) * .12, 0, Math.sin(a) * .12, 0); } }); }); g.with({ color: '#ffe2a4', glow: .55, vary: 0, collide: false }, () => g.at(-.42, 2.12, 0, () => g.lathe([[.06, 0], [.1, .08], [.09, .2], [.04, .27]], 8))); };
/** Collision of something that stands at the edge of a quay. Its sides slant out towards the water, so that whoever walks into one slides past and is not caught in a corner. `s` is 1 where the water is at +z. */
const fence = (g: Geo, w: number, h: number, s: number) => { const f = -s * .2, e = s * 1.3, q = w + 1.1; g.hullQuad([-w, 0, f], [w, 0, f], [w, h, f], [-w, h, f]); for (const k of [-1, 1]) g.hullQuad([k * w, 0, f], [k * q, 0, e], [k * q, h, e], [k * w, h, f]); };
/** What stands along the quays: lamps, nets hung up to dry between poles, coils of rope, oars against a trestle. */
export function quays(p: Period, y: number, inner: number, outer: number, keep: number[]) {
  const R = rng(808); for (let x = 7; x < 388; x += 9.6 + R() * 3) for (const s of [-1, 1]) {
    const k = R(), r = R(), q = x + s * 2, z = s < 0 ? inner + .75 : outer - .75; if (keep.some((c) => Math.abs(c - q) < 3.2) || (s > 0 && q > COVE.x0 - 1 && q < COVE.x1 + 1)) continue;
    if (k < .42) p.put(q, 1, (g) => g.at(0, y, z, () => lantern(g), s * Math.PI / 2));
    else if (k < .68) p.put(q, 1, (g, l) => g.at(0, y, z, () => { if (!l) p.guard(q, (b) => b.at(0, y, z, () => fence(b, 1.4, 3.4, s))); g.with({ color: T.wood, collide: false }, () => { for (const e of [-1.3, 1.3]) g.cyl(.05, 1.9, e, 0, 0, 6, .01); g.box(2.9, .06, .06, 0, 1.78, 0, .01); }); g.with({ color: ['#3f8f9a', '#c8653a', '#4a78b0'][(r * 3) | 0], vary: .05, collide: false }, () => { const n = l ? 5 : 11, top = (t: number) => V((t - .5) * 2.5, 1.77, .04), low = (t: number) => V((t - .5) * 2.6, .5 + .3 * Math.sin(t * 9 + r * 6), .1 + .12 * Math.sin(t * 14)); for (let i = 0; i <= n; i++) { const t = i / n; g.tube([top(t), top(t).lerp(low(t), .5).add(V(.05, 0, .1)), low(t)], .014, 3); } for (let j = 1; j <= (l ? 2 : 6); j++) g.tube(Array.from({ length: 8 }, (_, i) => top(i / 7).lerp(low(i / 7), j / (l ? 2 : 6)).add(V(0, -.05 * Math.sin(i * 1.7), .03))), .012, 3); }); if (!l) for (let i = 0; i < 6; i++) g.with({ color: '#e8743c', collide: false }, () => g.sphere(.07, -1.1 + i * .44, .5 + .3 * Math.sin((i * .44 + .15) / 2.6 * 9 + r * 6), .13, 8)); }));
    else if (k < .86) p.put(q, 0, (g) => g.at(0, y, z, () => { g.with({ color: '#d8c39a', collide: false }, () => { for (let i = 0; i < 5; i++) g.at(0, .05 + i * .075, 0, () => g.lathe([[.26, -.04], [.37 - i * .012, 0], [.26, .04]], 18)); }); }));
    else p.put(q, 1, (g, l) => g.at(0, y, z, () => { if (!l) p.guard(q, (b) => b.at(0, y, z, () => fence(b, .95, 3.4, s))); g.with({ color: T.wood, collide: false }, () => { for (const e of [-.7, .7]) for (const f of [-1, 1]) g.tube([V(e, .95, 0), V(e + f * .3, 0, 0)], .035, 5); g.box(1.7, .07, .07, 0, .92, 0, .01); }); for (let i = 0; i < 4; i++) g.with({ color: i % 2 ? '#f1efea' : [T.azure, T.red][(r * 2) | 0], collide: false }, () => g.at(-.6 + i * .4, 0, .42, () => { g.cyl(.028, 1.9, 0, .5, 0, l ? 4 : 7, .005); g.box(.17, .62, .035, 0, .02, 0, .015); }, 0, 1, -.42)); }));
  }
}

/** How large things on the pier are at depth t: it leads to a smaller town, and everything on it gets ready for that. */
export interface Pier { x: number; z0: number; len: number; y: number; ratio: number }
export const onPierAt = (o: Pier, t: number) => ({ z: o.z0 - o.len * t, s: 1 + (o.ratio - 1) * t, y: o.y * (1 + (o.ratio - 1) * t) });
/** Depths of the mooring posts: every gap is a little smaller than the one before. */
export const moorings = (o: Pier) => { const T0: number[] = []; for (let t = .035; t < .97;) { T0.push(t); t += 2.5 * onPierAt(o, t).s / o.len; } return T0; };
export function pier(put: Put, o: Pier) {
  const posts = moorings(o);
  put(o.x, 2, (g, l) => {
    const planks: number[] = []; for (let t = 0; t < 1;) { planks.push(t); t += (l ? 2.2 : .34) * onPierAt(o, t).s / o.len; } planks.push(1); const Q = rng(33);
    for (let i = 0; i + 1 < planks.length; i++) { const { z, y, s } = onPierAt(o, (planks[i] + planks[i + 1]) / 2), d = (planks[i + 1] - planks[i]) * o.len; g.with({ color: ['#a9835c', '#b8916a', '#9c7853', '#c09a72'][(Q() * 4) | 0], vary: .05, rough: .9, pattern: -1, collide: false }, () => g.at((Q() - .5) * .06 * s, y - .1 * s, z, () => g.box(2.3 - (1 - s) * .5 + Q() * .08, .1 * s, d * (l ? 1 : .94), 0, 0, 0, l ? 0 : .012), l ? 0 : (Q() - .5) * .02)); }
    for (const s of [-1, 1]) g.with({ color: T.wood, collide: false }, () => { const a = onPierAt(o, 0), b = onPierAt(o, 1), y = (q: { y: number; s: number }) => q.y - .2 * q.s; g.tube([V(s * .8, y(a), a.z), V(s * .72, y(b), b.z)], .09, 6); });
    posts.forEach((t, i) => { const q = onPierAt(o, t), w = 1.2 - (1 - q.s) * .22; for (const s of [-1, 1]) g.at(s * w, q.y, q.z, () => { g.with({ color: '#7d5f46', collide: false }, () => g.cyl(.12, 3.6, 0, -2.7, 0, l ? 6 : 12, .02, .11)); g.with({ color: '#f1efea', collide: false }, () => g.cyl(.135, .16, 0, .62, 0, l ? 6 : 12, .02)); if (!l && (i + (s > 0 ? 1 : 0)) % 2) g.with({ color: '#d8c39a', collide: false }, () => { for (let k = 0; k < 4; k++) g.at(0, .2 + k * .06, 0, () => g.lathe([[.12, 0], [.165, .03], [.12, .06]], 12)); }); }, 0, q.s);
      if (i) { const p = onPierAt(o, posts[i - 1]), w0 = 1.2 - (1 - p.s) * .22; if (l < 2) for (const s of [-1, 1]) g.with({ color: '#d8c39a', collide: false }, () => g.tube(Array.from({ length: l ? 3 : 9 }, (_, k) => { const u = k / (l ? 2 : 8); return V(s * mix(w0, w, u), mix(p.y + .5 * p.s, q.y + .5 * q.s, u) - .34 * q.s * 4 * u * (1 - u), mix(p.z, q.z, u)); }), .028 * q.s, 5)); }
      // a lantern on every third pair, a crate or a pile of floats now and then, always outside the walking width
      if (l < 2 && i % 3 === 1) g.at(w, q.y, q.z, () => lantern(g), 0, q.s);
    });
    // fenders and a rowing boat's worth of gear stand on brackets beside the deck
    if (l < 2) for (const [t, s, k] of [[.11, -1, 0], [.27, 1, 1], [.45, -1, 1], [.62, 1, 0], [.78, -1, 0], [.9, 1, 1]]) { const q = onPierAt(o, t); g.at(s * (1.72 - (1 - q.s) * .4), q.y, q.z, () => { g.with({ color: '#a9835c', collide: false }, () => g.box(1.1, .08, 1.1, 0, -.1, 0, .01)); if (k) for (let j = 0; j < 5; j++) g.with({ color: j % 2 ? '#e8743c' : '#f3efe6', collide: false }, () => g.sphere(.17, (j % 3) * .3 - .3, .14 + (j > 2 ? .24 : 0), j > 2 ? .05 : (j % 2) * .25 - .1, l ? 6 : 12)); else { g.with({ color: T.azure, collide: false }, () => { for (let r = 0; r < 3; r++) g.box(.84, .1, .6, 0, r * .13, 0, l ? 0 : .01); for (const x of [-.4, .4]) for (const z of [-.28, .28]) g.box(.05, .38, .05, x, 0, z, 0); }); if (!l) for (let j = 0; j < 11; j++) g.with({ color: j % 3 ? '#cfd9e2' : '#9fb6c8', rough: .25, collide: false }, () => g.at((j % 4) * .19 - .28, .4, ((j * 7) % 5) * .1 - .2, () => g.lathe([[0, -.15], [.035, -.08], [.05, 0], [.03, .1], [.01, .14], [.05, .19]], 7), j * 1.3, 1, 1.45)); } }, 0, q.s); }
    if (!l) g.hullQuad([-1.1, o.y, o.z0 + .2], [1.1, o.y, o.z0 + .2], [1.1, o.y * o.ratio, o.z0 - o.len - .12], [-1.1, o.y * o.ratio, o.z0 - o.len - .12]);
  });
}

/** Washing hung across the outer lanes, and flags across the street. They are made of leaf material, so that the wind takes them. */
export function lines(p: Period, lanes: number[], flags: number[], street: (x: number) => number) {
  const cols = [T.azure, '#f4f0e8', T.red, '#f4f0e8', T.ochre, '#f3c9cf', T.teal, '#f4f0e8'];
  const cloth = (g: Geo, x: number, y: number, w: number, h: number, l: number, taper = 1) => { const n = l ? 1 : 4, P: number[] = [], N: number[] = [], F: number[] = [], I: number[] = []; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const t = i / n; P.push(x + s * w / 2 * (1 + (taper - 1) * t), y - h * t, .03 * Math.sin(t * 5 + x * 9)); N.push(0, .1, 1); F.push(t * t * 2.6); } for (let i = 0; i < n; i++) { const o = i * 2; I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } g.mesh(P, N, I, { flex: F }); };
  for (const [k, x] of lanes.entries()) for (const [j, z, up] of [[0, 4.3, 2.75], [1, 6.6, 1.35]] as const) { const y = street(x) + up, R = rng(k * 9 + j); p.plant(x, 1, (g, l) => g.at(0, 0, z, () => { const Q = rng(k * 9 + j); g.with({ color: '#e8e2d4', collide: false }, () => g.tube([-1.9, -.95, 0, .95, 1.9].map((q) => V(q, y - .16 * (1 - (q / 1.9) ** 2), 0)), .014, 4)); for (let q = -1.45, i = 0; q < 1.4; i++) { const w = .34 + Q() * .32, h = .5 + Q() * .6; g.with({ color: cols[(k * 3 + j * 2 + i) % cols.length], vary: .03, rough: .95, collide: false }, () => cloth(g, q + w / 2, y - .16 * (1 - ((q + w / 2) / 1.9) ** 2), w, h, l)); q += w + .08; } })); void R; }
  for (const [k, x] of flags.entries()) { const y = street(x); p.put(x, 1, (g, l) => { g.with({ color: T.blue, collide: false }, () => g.cyl(.05, 4.1, 0, y - .7, -2.24, l ? 5 : 8, .01)); g.with({ color: T.ochre, rough: .4, collide: false }, () => g.sphere(.09, 0, y + 3.45, -2.24, 8)); });
    p.plant(x, 1, (g, l) => g.at(0, 0, 0, () => { const y0 = y + 3.3, y1 = y + 3.05, h = (t: number) => mix(y0, y1, t) - .55 * 4 * t * (1 - t) * .5, n = 9; g.with({ color: '#e8e2d4', collide: false }, () => g.tube(Array.from({ length: 7 }, (_, i) => V(-2.24 + i / 6 * 4.36, h(i / 6), 0)), .012, 4)); for (let i = 0; i < n; i++) { const t = (i + .5) / n; g.with({ color: cols[(i + k * 3) % cols.length], vary: .02, collide: false }, () => cloth(g, -2.24 + t * 4.36, h(t), .34, .42, l, .06)); } }, -Math.PI / 2)); }
}
