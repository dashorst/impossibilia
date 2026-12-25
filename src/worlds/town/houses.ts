import * as THREE from 'three';
import { bush } from '../../engine/flora';
import { arc, type Geo } from '../../engine/geo';
import { dome, pot, windowBay } from '../../engine/kit';
import { rng, type Rng } from '../../engine/noise';

export const T = { white: '#e6e4df', cream: '#eadfcb', blush: '#ecd2c4', sky: '#cfdfec', sand: '#d8c7a2', stone: '#aaa7a2', blue: '#1f5fb4', azure: '#2f86c8', teal: '#2a9aa6', ochre: '#dfa840', wood: '#7a5a42', pink: ['#e2307e', '#f0559a', '#c81f6a'], leaf: ['#5f8a48', '#4c7a40', '#7a9c52'], red: '#c8482f' };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** `sill`: height of the ground before the wall, x metres from its middle as one faces it, where the street climbs. */
export interface Face { side: 1 | -1; door?: boolean; from: number; to: number; sill?: (x: number) => number }
export interface HouseSpec { w: number; d: number; y0: number; y1: number; z: number; color: string; trim: string; faces: Face[]; roof: 'flat' | 'dome' | 'vault' | 'loft'; seed: number }
/** One whitewashed block. Level 0 has frames, shutters and steps, level 1 has painted openings, level 2 is a box with a hint of blue. */
export function house(g: Geo, lod: number, o: HouseSpec, R: Rng) {
  const { w, d, y0, y1 } = o, h = y1 - y0;
  g.at(0, 0, o.z, () => {
    g.with({ color: o.color, vary: .025, rough: .95 }, () => {
      g.box(w, h, d, 0, y0, 0, lod ? 0 : .14);
      if (lod < 2 && o.roof !== 'vault') { const t = .22, p = .3; for (const s of [-1, 1]) { g.box(w, p, t, 0, y1 - .02, s * (d / 2 - t / 2), lod ? 0 : .07, false); g.box(t, p, d - t * 2, s * (w / 2 - t / 2), y1 - .02, 0, lod ? 0 : .07, false); } }
    });
    if (o.roof === 'dome') { const r = Math.min(w, d) * .36; if (!lod) { g.hullCyl(r * 1.08, .62 + r * .5, y1, 10); g.at(0, y1 + .62 + r * .5, 0, () => g.hullCyl(r * .8, r * .35, 0, 8)); } g.with({ color: o.color, collide: false }, () => g.at(0, y1, 0, () => g.lathe([[r * 1.08, -.05], [r * 1.08, .55], [r, .62]], lod ? 10 : 24))); if (lod) g.with({ color: T.blue, collide: false }, () => g.at(0, y1 + .6, 0, () => g.lathe([[r, 0], [r * .87, r * .5], [r * .5, r * .87], [0, r]], lod === 1 ? 14 : 8))); else g.at(0, y1 + .6, 0, () => g.with({ collide: false }, () => dome(g, r, { color: T.blue, rib: T.azure, ribs: 10, k: 1 }))); }
    if (o.roof === 'vault' && !lod) { const v = arc(0, 0, w / 2, Math.PI, 0, 8, w * .3); for (let i = 0; i < 8; i++) { const [a, b] = [v[i], v[i + 1]]; g.hullQuad([a[0], y1 + a[1], -d / 2], [a[0], y1 + a[1], d / 2], [b[0], y1 + b[1], d / 2], [b[0], y1 + b[1], -d / 2]); for (const s of [-1, 1]) g.hullQuad([a[0], y1, s * d / 2], [a[0], y1 + a[1], s * d / 2], [b[0], y1 + b[1], s * d / 2], [b[0], y1, s * d / 2]); } }
    if (o.roof === 'vault') g.with({ color: o.color, collide: false }, () => g.at(0, y1 - .05, 0, () => g.extrude([[-w / 2, 0], ...arc(0, 0, w / 2, Math.PI, 0, lod ? 6 : 14, w * .3), [w / 2, 0]].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1e-4) as [number, number][], d)));
    if (o.roof === 'loft') { const lw = w * .5, ld = d * .55, x = (R() - .5) * w * .4, lh = 2 + R() * .6; g.with({ color: o.color }, () => g.box(lw, lh, ld, x, y1 - .02, 0, lod ? 0 : .1)); if (lod < 2) for (const s of [-1, 1]) g.with({ color: o.trim, collide: false }, () => g.box(.75, 1.5, .08, x, y1 + .2, s * ld / 2, 0)); }
    if (lod < 2 && o.roof === 'flat') { const k = R(); if (k < .5) g.with({ color: o.color, collide: false }, () => { const x = (R() - .5) * w * .6, z = (R() - .5) * d * .5; g.box(.5, 1, .5, x, y1, z, lod ? 0 : .06); g.box(.66, .12, .66, x, y1 + 1, z, lod ? 0 : .03); }); }
    const Q = rng(o.seed * 31 + 7); // openings must not move between levels of detail
    for (const f of o.faces) g.at(0, 0, f.side * d / 2, () => {
      const hh = f.to - f.from, floors = Math.max(1, Math.round(hh / 2.7)), cols = Math.max(1, Math.round(w / 2.3));
      for (let r = 0; r < floors; r++) for (let c = 0; c < cols; c++) {
        const x = ((c + .5) / cols - .5) * w * .92, y = f.from + r * (hh / floors) + .75, door = f.door && r === 0 && c === (o.seed % cols), k = Q(); if (door) { doorway(g, lod, x, f.sill?.(x) ?? f.from, o.trim, k); continue; } if (k < .16 || y + 1.2 > f.to) continue;
        if (lod === 0) g.at(x, y, 0, () => windowBay(g, .68, 1.05, { pane: '#2b4a6c', frame: '#f1efea', shutters: o.trim, arched: k > .8 })); else if (lod === 1) g.with({ color: '#2b4a6c', collide: false }, () => { g.box(.68, 1.05, .08, x, y, 0, 0); g.with({ color: o.trim }, () => { for (const s of [-1, 1]) g.box(.32, 1.05, .12, x + s * .54, y, 0, 0); }); }); else if (k < .75) g.with({ color: o.trim, collide: false }, () => g.box(1.3, 1.05, .1, x, y, 0, 0));
      }
    }, f.side < 0 ? Math.PI : 0);
  });
}
export function doorway(g: Geo, lod: number, x: number, y: number, trim: string, k: number) {
  if (lod) { if (lod === 1 || k < .5) g.with({ color: trim, collide: false }, () => g.box(1, 2.1, .1, x, y, 0, 0)); return; }
  g.at(x, y, 0, () => { const top = arc(0, 1.65, .48, 0, Math.PI, 10); g.with({ color: trim, rough: .6, collide: false }, () => { g.at(0, 0, .03, () => g.extrude([[-.48, 0], [.48, 0], ...top], .1)); for (let i = 0; i < 4; i++) g.box(.02, 1.9, .03, (i - 1.5) * .22, .05, .09, .005); g.with({ color: T.ochre, rough: .3 }, () => g.sphere(.045, .3, .95, .12, 8)); }); g.with({ color: '#f1efea', collide: false }, () => { g.at(0, 0, .06, () => g.extrude([[-.62, 0], [.62, 0], ...arc(0, 1.65, .62, 0, Math.PI, 10)], .16, { holes: [[[-.48, 0.001], [.48, 0.001], ...top]] })); g.box(1.4, .14, .55, 0, 0, .25, .04); }); if (k > .45) for (const s of [-1, 1]) if (k > .7 || s > 0) g.at(s * .95, 0, .32, () => { pot(g, .2, k > .6 ? '#c06a45' : T.azure); }); });
}
/** Bougainvillea climbing a wall that faces +z. */
export function climber(g: Geo, lod: number, R: Rng, w: number, h: number) {
  if (lod === 2) { g.with({ color: T.pink[1], collide: false }, () => g.box(w * 1.1, h * .5, .4, 0, h * .55, .1, 0)); return; }
  // cushions that stand out from the wall: up one side of the doorway, then along above it, hanging lower towards the end
  const side = R() < .5 ? -1 : 1, spots: [number, number, number, number][] = [[-.62, .3, .2, .3], [-.6, .55, .26, .24], [-.48, .82, .36, .26], [-.12, .98, .4, .24], [.28, .96, .36, .22], [.58, .84, .28, .24], [.68, .66, .17, .2]];
  g.with({ color: '#6b5640', collide: false }, () => g.tube([[-.66, 0, .1], [-.6, .3, .12], [-.63, .6, .1]].map(([x, y, z]) => new THREE.Vector3(x * w * side, y * h, z)), .035, 5));
  for (const [x, y, a, b] of spots) { if (lod && R() < .3) continue; g.at((x + (R() - .5) * .08) * w * side, (y + (R() - .5) * .05) * h, .02, () => bush(g, R, a * w * (.85 + R() * .3), .22 + R() * .14, b * h * .62, [...T.leaf, T.leaf[0], T.pink[0]], T.pink, lod ? .6 : 1.7), 0, 1, Math.PI / 2); }
}
export function pots(g: Geo, lod: number, R: Rng, x: number, y: number | ((x: number) => number), z: number, n: number) { for (let i = 0; i < n; i++) { const r = .17 + R() * .13; g.at(x + i * .55, typeof y === 'number' ? y : y(x + i * .55), z + R() * .15, () => { if (lod) g.with({ color: '#c06a45', collide: false }, () => g.box(r * 1.8, r * 1.6, r * 1.8, 0, 0, 0, 0)); else pot(g, r, R.pick(['#c06a45', '#d98a5a', T.azure, '#e6e4df'])); }); } }

export function windmill(g: Geo, lod: number) { const s = lod ? 10 : 24; g.with({ color: T.white }, () => { g.lathe([[2.1, 0], [1.72, 5.4], [1.8, 5.5], [1.8, 5.7], [1.5, 5.7]], s); }); g.with({ color: '#a98d62', rough: 1, vary: .1, collide: false }, () => g.at(0, 5.65, 0, () => g.lathe([[2, 0], [1.1, 1.1], [0, 1.9]], s))); if (lod < 2) { g.at(0, 0, 2.1, () => doorway(g, lod, 0, .02, T.blue, .2)); for (const [a, y] of [[1.6, 2.6], [-1.6, 3.4], [.4, 3.8]]) g.with({ color: '#2b4a6c', collide: false }, () => g.at(Math.sin(a) * 1.86, y, Math.cos(a) * 1.86, () => g.box(.45, .6, .16, 0, 0, 0, .02), a)); } }
/** The turning part of a mill, hub at the origin, facing +z. */
export function sails(g: Geo) { g.paint({ collide: false }); g.with({ color: T.wood }, () => { g.at(0, 0, -.9, () => g.cyl(.11, 1.4, 0, 0, 0, 8, .02), 0, 1, Math.PI / 2); }); for (let i = 0; i < 10; i++) g.at(0, 0, .35, () => { g.with({ color: T.wood }, () => g.box(.06, 2.9, .06, 0, 0, 0, .01)); g.with({ color: '#f2ece0', rough: .9 }, () => g.mesh([.03, .7, 0, .03, 2.75, 0, .85, 2.3, .22, .45, .9, .1], [0, 0, 1, 0, 0, 1, -.25, 0, .95, -.25, 0, .95], [0, 2, 1, 0, 3, 2])); }, 0, 1, 0, i / 10 * Math.PI * 2); }
/** Church: a nave under a blue dome, a half-round apse and an open bell wall. The bells are in life.ts. Stands on the origin, door at -z. */
export function church(g: Geo, lod: number) {
  const s = lod === 0 ? 36 : lod === 1 ? 16 : 10, b = lod ? 0 : .16; g.with({ color: T.white, vary: .02 }, () => {
    g.box(8.4, 4.6, 6.4, 0, 0, 0, b); g.box(5, 6.6, 6.8, 0, 0, 0, b); g.at(0, 6.55, 0, () => g.lathe([[2.75, 0], [2.75, 1.5], [2.95, 1.55], [2.95, 1.75], [2.6, 1.8]], s, { collide: false }));
    for (const x of [-1, 1]) g.at(x * 4.2, 0, 0, () => g.lathe([[1.7, 0], [1.7, 3.2], [1.2, 4.1], [0, 4.5]], s >> 1, { collide: false }));
    g.at(-3.1, 4.5, -2.7, () => { if (lod === 0) { for (const [w, h, y, hw] of [[2.8, 2.3, 0, .42], [1.5, 1.7, 2.3, .34]]) g.at(0, y, 0, () => g.extrude([[-w / 2, 0], [w / 2, 0], [w / 2, h * .72], ...(y ? arc(0, h * .72, w / 2, 0, Math.PI, 10) : [[w / 2, h], [-w / 2, h]] as [number, number][])], .55, { holes: (y ? [0] : [-.68, .68]).map((x) => [[x - hw, .25], [x + hw, .25], ...arc(x, h * .58, hw, 0, Math.PI, 8)] as [number, number][]), collide: false })); } else { g.box(2.8, 2.3, .55, 0, 0, 0, 0, false); g.box(1.5, 1.8, .55, 0, 2.3, 0, 0, false); } });
  });
  if (lod === 0) { g.at(0, 8.3, 0, () => g.with({ collide: false }, () => dome(g, 2.62, { color: T.blue, rib: T.azure, ribs: 16, k: 1.02, finial: T.white }))); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.283; g.at(Math.cos(a) * 2.72, 6.9, Math.sin(a) * 2.72, () => windowBay(g, .42, .85, { pane: '#2b4a6c', frame: '#f1efea' }), -a + Math.PI / 2); } } else g.with({ color: T.blue, collide: false }, () => g.at(0, 8.3, 0, () => g.lathe([[2.62, 0], [2.27, 1.31], [1.31, 2.27], [0, 2.65]], s)));
  if (lod < 2) for (const [x, z, r] of [[-3.4, -3.2, Math.PI], [3.4, -3.2, Math.PI], [-3.4, 3.2, 0], [3.4, 3.2, 0], [0, 3.4, 0]]) g.at(x, 1.7, z, () => { if (lod) g.with({ color: '#2b4a6c', collide: false }, () => g.box(.6, 1.5, .1, 0, 0, 0, 0)); else windowBay(g, .6, 1.5, { pane: '#2b4a6c', frame: '#f1efea', arched: true }); }, r);
  g.at(0, 0, -3.4, () => { g.at(0, .02, 0, () => { if (lod < 2) { doorway(g, lod, 0, 0, T.blue, .1); if (lod === 0) g.with({ color: T.azure, collide: false }, () => g.at(0, 3.6, .02, () => { const c = (q: number) => arc(0, 0, q, 0, 6.283 * 19 / 20, 19); g.extrude(c(.62), .1, { holes: [c(.5)] }); for (let i = 0; i < 8; i++) g.at(0, 0, 0, () => g.box(.06, .5, .08, 0, 0, 0, .01), 0, 1, 0, i / 8 * 6.283); })); } else g.with({ color: T.blue, collide: false }, () => g.box(1.2, 2.2, .1, 0, 0, 0, 0)); }); }, Math.PI);
}
/** Small fishing boat with a painted sheer strake, bow at +x, floating at y = 0. */
export function caique(g: Geo, lod: number, color: string, mast: boolean) {
  const U = lod ? 6 : 12, W = lod ? 3 : 6, P: number[] = [], C: number[] = [], I: number[] = [], hull = new THREE.Color(T.white), band = new THREE.Color(color), half = (t: number) => .85 * Math.pow(Math.sin(Math.PI * Math.min(1, .16 + t * .84)), .75), top = (t: number) => .5 + .75 * Math.pow(Math.abs(t * 1.9 - .8), 2.2) * .8;
  for (const s of [-1, 1]) { const o = P.length / 3; for (let i = 0; i <= U; i++) for (let j = 0; j <= W; j++) { const t = i / U, u = j / W, w = half(t) * Math.pow(u, .55), y = -.4 + (top(t) + .4) * Math.pow(u, 1.6); P.push((t - .45) * 5, y, s * w); const c = u > .74 ? band : hull; C.push(c.r, c.g, c.b); } for (let i = 0; i < U; i++) for (let j = 0; j < W; j++) { const q = o + i * (W + 1) + j; s > 0 ? I.push(q, q + W + 1, q + 1, q + 1, q + W + 1, q + W + 2) : I.push(q, q + 1, q + W + 1, q + 1, q + W + 2, q + W + 1); } }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); b.setIndex(I); b.computeVertexNormals(); g.with({ collide: false }, () => { g.mesh(P, b.attributes.normal.array, I, { colors: C }); g.with({ color: T.wood }, () => g.mesh(P, (b.attributes.normal.array as Float32Array).map((v) => -v), I.map((_, i) => I[i - i % 3 + 2 - i % 3])));   // and from within, for a boat is open
    if (lod < 2) { g.with({ color: '#c79a5e' }, () => { const d: number[] = [], n: number[] = [], k: number[] = []; for (let i = 0; i <= U; i++) { const t = i / U; for (const s of [-1, 1]) { d.push((t - .45) * 5, .22, s * half(t) * .78); n.push(0, 1, 0); } if (i < U) k.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); } g.mesh(d, n, k); for (const x of [-1.1, .1, 1.2]) g.box(.3, .08, 1.35, x, .45, 0, 0); }); if (mast) { g.with({ color: T.wood }, () => { g.box(.09, 3.6, .09, .4, .2, 0, 0); }); g.with({ color: color, vary: 0 }, () => g.mesh([.45, 1, 0, .45, 3.6, 0, -1.7, 1.1, .1], [0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2])); } } });
}
/** A cat asleep or sitting on a warm wall. */
export function cat(g: Geo, color: string, up: boolean) { g.with({ color, rough: .9, vary: .03, collide: false }, () => { if (up) { g.at(0, 0, 0, () => g.lathe([[0, 0], [.12, .02], [.13, .12], [.08, .27], [.05, .32], [0, .33]], 10)); g.sphere(.075, .02, .37, 0, 10, .9); for (const s of [-1, 1]) g.at(.02, .42, s * .042, () => g.lathe([[.028, 0], [0, .055]], 4)); g.tube([V(-.1, .03, 0), V(-.2, .03, .06), V(-.24, .04, .16), V(-.18, .05, .24)], (t) => .024 * (1 - t * .4), 6, { flex: (t) => t * .5 }); } else { g.at(0, 0, 0, () => g.lathe([[0, 0], [.2, .02], [.21, .08], [.12, .15], [0, .16]], 12)); g.sphere(.07, .13, .13, .08, 10, .85); for (const s of [-1, 1]) g.at(.14 + s * .03, .175, .08 + s * .02, () => g.lathe([[.026, 0], [0, .05]], 4)); g.tube([V(-.15, .05, -.08), V(-.05, .05, -.21), V(.12, .05, -.18), V(.2, .05, -.04)], .024, 6); } }); }

/** How high the eyepiece is: at the eyes of the walker with their head tipped back a little. */
export const EYEPIECE = 1.3;
/** A brass telescope on three legs, its eyepiece over the origin, looking along +x and `tilt` upward. Whoever stands behind it is seen past it, so the cut round the walker leaves it whole. */
export function telescope(g: Geo, lod: number, tilt: number) {
  const n = lod ? 8 : 20; g.with({ color: T.wood, collide: false, pattern: -1 }, () => { for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; g.tube([new THREE.Vector3(.62 + Math.cos(a) * .1, EYEPIECE - .15, Math.sin(a) * .1), new THREE.Vector3(.62 + Math.cos(a) * .55, 0, Math.sin(a) * .55)], .035, 6); } });
  g.with({ color: '#c9962f', rough: .28, collide: false, pattern: -1 }, () => g.at(0, EYEPIECE, 0, () => g.lathe([[0, 0], [.07, 0], [.08, .05], [.05, .09], [.05, .4], [.075, .42], [.075, .85], [.1, .87], [.1, 1.42], [.13, 1.44], [.13, 1.5], [.09, 1.5], [.085, 1.38], [0, 1.37]], n), 0, 1, 0, tilt - Math.PI / 2));
}

/** A garden wall with a coping that closes the space between two houses; where there is room, with a door in it. Its face looks to -z, or to +z for side 1. */
export function gap(g: Geo, lod: number, w: number, d: number, y0: number, y1: number, z: number, side: 1 | -1, sill: number, color: string, trim: string, seed: number) {
  g.with({ color, vary: .025, rough: .95 }, () => { g.box(w, y1 - y0, d, 0, y0, z, 0); if (lod < 2) g.box(w + .02, .14, d + .1, 0, y1 - .02, z, lod ? 0 : .05, false); });
  if (lod < 2 && w > 1.5 && y1 - sill > 2.35) g.at(0, sill, z + side * d / 2, () => doorway(g, lod, 0, 0, trim, seed % 3 ? .6 : .2), side < 0 ? Math.PI : 0);
}
