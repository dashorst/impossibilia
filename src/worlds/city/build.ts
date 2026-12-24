import * as THREE from 'three';
import { fold, type Emitter } from '../../engine/endless';
import { Geo, arc } from '../../engine/geo';
import { lantern, pot } from '../../engine/kit';
import { rng } from '../../engine/noise';

/** What the city is built from: its measures, a place to build in, and the houses, towers, trams and street things that go there. */
export const L = 40, HALF = L / 2, CORE = 5, ROW = 3.4, FRONT = -CORE + ROW, TRACK = 1.35, GAP = L / 2 - 2 * CORE;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), AX = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];
export const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Street k of terrace r, in space. */
export const frame = (r: number, k: number) => { const a = AX[r], b = AX[(r + 1) % 3], c = AX[(r + 2) % 3], up = [b, c, b.clone().negate(), c.clone().negate()][k], lat = [c, b.clone().negate(), c.clone().negate(), b][k]; return new THREE.Matrix4().makeBasis(a, up, lat).setPosition(c.clone().multiplyScalar(HALF).addScaledVector(up, CORE)); };
export const crossing = (k: number) => k % 2 ? HALF : 0;
export const NEON = { coral: '#ff4a4a', amber: '#ff9a2e', gold: '#ffc861', mint: '#35f0b4', cyan: '#34c3ff', violet: '#9a6bff', pink: '#ff5cc0', milk: '#ffe3b8' };
export const HUES = [[NEON.coral, NEON.amber, NEON.pink, NEON.cyan], [NEON.mint, NEON.cyan, NEON.gold, NEON.coral], [NEON.violet, NEON.pink, NEON.cyan, NEON.amber]];
export const LAMPS = ['#ffbe78', '#8fe6e0', '#c4a6ff'];
export const WALLS = [['#7d4a52', '#5c4a6e', '#94604c', '#4c4f74', '#a07a58'], ['#3f6a70', '#47597f', '#5f7f78', '#6d5a80', '#8f8f78'], ['#64508a', '#7e4f78', '#4a5a88', '#8a5f66', '#55648c']];

export type Pt = [number, number];
/** Letters of a script nobody has taught: a bowed stem, hooks that hang from it, and a seed that floats free. */
export function glyph(R: () => number): Pt[][] {
  const s = R() < .5 ? 1 : -1, b = .1 + R() * .16, stem: Pt[] = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [s * (Math.sin(t * Math.PI) * b - .14), .5 - t]; }), o: Pt[][] = [stem];
  const n = 1 + (R() * 2.4 | 0), at = [.44, .12, -.2, -.48]; let k = R() * 2 | 0;
  for (let i = 0; i < n && k < 4; i++, k += 1 + (R() * 2 | 0)) { const y = at[k], x = s * (Math.sin((.5 - y) * Math.PI) * b - .14), q = R(), d = R() < .75 ? s : -s; if (q < .4) o.push(arc(x + d * .2, y, .2, d > 0 ? Math.PI : 0, d > 0 ? Math.PI * 2.15 : -Math.PI * 1.15, 7)); else if (q < .75) o.push([[x, y], [x + d * .2, y + .09], [x + d * .42, y - .06]]); else o.push([[x, y], [x + d * .3, y - .02], [x + d * .36, y + .17]]); }
  const y = R() < .5 ? .34 : -.3; if (R() < .8) o.push(arc(-s * .34, y, .065, 0, 6.283, 6)); else o.push([[-s * .42, y], [-s * .3, y + .08]]);
  return o;
}
/** Shop signs that need no letters. */
export const PICT: Pt[][][] = [
  [[[-.4, .02], ...arc(0, .02, .42, Math.PI, 0, 12), [.4, .02], [.22, -.04], [.13, .04], [0, -.04], [-.13, .04], [-.22, -.04], [-.4, .02]], [[0, 0], [0, -.42], ...arc(.09, -.42, .09, Math.PI, 2 * Math.PI, 5)]],
  [arc(-.05, -.05, .3, 0, 6.283, 16, .26), [[.22, 0], [.36, .1], [.44, .22]], arc(-.36, -.04, .13, 1.2, 5, 8), [[-.16, .21], [.06, .21]], arc(-.05, .27, .05, 0, 6.283, 6)],
  [arc(0, 0, .42, .9, 5.4, 16), arc(.16, 0, .33, 1.35, 4.95, 14)],
  [arc(0, .26, .19, 0, 6.283, 12), [[0, .07], [0, -.46], [.16, -.46]], [[0, -.28], [.12, -.28]]],
  [[[-.45, 0], ...arc(0, -.32, .56, 2.4, .74, 9), [.45, 0], ...arc(0, .32, .56, -.74, -2.4, 9)], arc(0, 0, .14, 0, 6.283, 10)],
  [[[-.15, .45], [-.15, -.1], [-.42, -.28], [-.42, -.42], [.2, -.42], [.2, .45], [-.15, .45]], [[-.15, .28], [.2, .28]]],
  [[[-.42, -.34], [.4, -.34]], arc(.08, -.06, .27, -1.2, 4.6, 14), arc(.08, -.06, .13, 1, 5.6, 10), [[-.42, -.34], [-.36, .06], [-.3, .2]], [[-.36, .06], [-.44, .2]]],
];

export interface Parts { far: Geo; mass: Geo; mid: Geo; fine: Geo; soft: Geo }
/** A place to build: a frame, the three levels of detail it writes to, and the lamps it leaves behind. */
export class Site {
  constructor(readonly M: THREE.Matrix4, readonly p: Parts, readonly town: Town) {}
  sub(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) { return new Site(this.M.clone().multiply(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1))), this.p, this.town); }
  mass(f: (g: Geo) => void) { this.p.mass.mat4(this.M, () => f(this.p.mass)); return this; }
  /** Seen at any distance: silhouettes and lit panes. */
  all(f: (g: Geo) => void) { this.p.far.mat4(this.M, () => f(this.p.far)); return this.mass(f); }
  far(f: (g: Geo) => void) { this.p.far.mat4(this.M, () => f(this.p.far)); return this; }
  mid(f: (g: Geo) => void) { this.p.mid.mat4(this.M, () => f(this.p.mid)); return this; }
  fine(f: (g: Geo) => void) { this.p.fine.mat4(this.M, () => f(this.p.fine)); return this; }
  world(x: number, y: number, z: number) { return V(x, y, z).applyMatrix4(this.M); }
  emit(x: number, y: number, z: number, c: THREE.ColorRepresentation, k: number, r: number, facing?: THREE.Vector3) { this.town.lights.push({ p: this.world(x, y, z), c: new THREE.Color(c).multiplyScalar(k), r, n: facing?.clone().transformDirection(this.M) }); }
  /** Matter: walked on, and dark to the lamps. */
  solid(w: number, h: number, d: number, x: number, y: number, z: number) { this.mass((g) => g.hull(w, h, d, x, y, z)); this.town.box(this, w, h, d, x, y, z); }
  /** Matter that is walked round, never up. */
  thing(w: number, h: number, d: number, x: number, y: number, z: number) { this.mass((g) => g.hull(w, h, d, x, y, z)); this.town.things.push(new THREE.Box3(V(x - w / 2, y, z - d / 2), V(x + w / 2, y + h, z + d / 2)).applyMatrix4(this.M).expandByScalar(.04)); }
}
export const N = 64, CELL = L / N;
export class Town {
  readonly lights: Emitter[] = []; readonly things: THREE.Box3[] = []; /** Paper lanterns over the street, the middle of each. */ readonly globes: THREE.Vector3[] = []; readonly grid = new Uint8Array(N ** 3); readonly steam: { p: THREE.Vector3; up: THREE.Vector3; s: number }[] = [];
  box(s: Site, w: number, h: number, d: number, x: number, y: number, z: number) { const b = new THREE.Box3(V(x - w / 2, y, z - d / 2), V(x + w / 2, y + h, z + d / 2)).applyMatrix4(s.M), f = (v: number) => Math.ceil(v / CELL - .5 - 1e-6), t = (v: number) => Math.floor(v / CELL - .5 + 1e-6); for (let k = f(b.min.z); k <= t(b.max.z); k++) for (let j = f(b.min.y); j <= t(b.max.y); j++) for (let i = f(b.min.x); i <= t(b.max.x); i++) this.grid[mod(i, N) + (mod(j, N) + mod(k, N) * N) * N] = 1; }
}

export const quad = (g: Geo, w: number, h: number, x: number, y: number, z: number) => g.mesh([x - w / 2, y, z, x + w / 2, y, z, x + w / 2, y + h, z, x - w / 2, y + h, z], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3]);
export const strokes = (g: Geo, s: Pt[][], size: number, x: number, y: number, z: number, r = .045) => { for (const l of s) g.tube(l.map(([a, b]) => V(x + a * size, y + b * size, z)), r * size, 5); };
export const neon = (g: Geo, c: string, f: () => void, k = 5) => g.with({ color: c, glow: k, vary: 0, rough: .4, pattern: 0 }, f);

export function windowAt(s: Site, R: () => number, x: number, y: number, w: number, h: number, hue: string, lit: number, trim: string) {
  const on = R() < lit, c = on ? (R() < .72 ? '#ffb765' : R() < .5 ? '#ffd9a0' : hue) : '#27324a';
  s.all((g) => g.with({ color: c, glow: on ? 1 + R() * .9 : .08, pattern: 2, rough: .1, vary: .1 }, () => quad(g, w, h, x, y, .03)));
  s.mid((g) => g.with({ color: trim }, () => { g.box(w + .2, .1, .16, x, y - .1, .06, 0); g.box(w + .14, .09, .1, x, y + h, .04, 0); for (const q of [-1, 1]) g.box(.07, h, .08, x + q * (w / 2 + .03), y, .04, 0); g.box(.035, h, .05, x, y, .04, 0); g.box(w, .035, .05, x, y + h * .62, .04, 0); }));
  if (on && R() < .25) s.fine((g) => g.with({ color: '#1c1622' }, () => { g.sphere(.1, x - w * .2, y + h * .42, .05, 8); g.box(.22, h * .36, .04, x - w * .2, y, .05, .02); })); // somebody at home
}
export function bladeSign(s: Site, R: () => number, x: number, y: number, h: number, hue: string, side = 1) {
  s.mid((g) => { g.with({ color: '#1d1a2b', rough: .3 }, () => { g.box(.12, h, .74, x, y, .62, .03); g.box(.05, .05, .3, x, y + .2, .14, 0); g.box(.05, .05, .3, x, y + h - .25, .14, 0); });
    const n = Math.max(1, Math.round(h / .72)), gl = Array.from({ length: n }, () => glyph(R)); for (const q of [-1, 1]) g.at(x + q * .075, y, .62, () => { neon(g, hue, () => gl.forEach((t, i) => strokes(g, t, .46, 0, (n - i - .5) * h / n, 0, .06)), 5.5); neon(g, NEON.milk, () => g.tube([V(-.33, .05, 0), V(-.33, h - .05, 0), V(.33, h - .05, 0), V(.33, .05, 0), V(-.33, .05, 0)], .012, 4), 3); }, q * Math.PI / 2); });
  s.emit(x + side * .5, y + h / 2, .75, hue, 1.5, 7.5);
}
export function awning(s: Site, w: number, y: number, a: string, b: string) {
  const n = Math.round(w / .3), sw = w / n; s.mid((g) => g.at(0, y, 0, () => { for (let i = 0; i < n; i++) g.with({ color: i % 2 ? a : b, rough: .75, vary: .04 }, () => { const x = (i + .5) * sw - w / 2; g.box(sw, .035, 1.2, x, 0, .58, 0); g.at(x, -.02, 1.17, () => g.extrude([[-sw / 2, .04], [-sw / 2, -.1], ...arc(0, -.1, sw / 2, Math.PI, 2 * Math.PI, 5), [sw / 2, .04]], .025)); }); }, 0, 1, .3));
}
export function balcony(s: Site, x: number, y: number, w: number, R: () => number, iron: string) {
  s.mid((g) => { g.with({ color: '#8d8296' }, () => g.box(w, .1, .7, x, y, .35, .02)); g.with({ color: iron, rough: .4 }, () => { g.box(w, .045, .045, x, y + .68, .68, 0); for (const q of [-1, 1]) g.box(.045, .045, .66, x + q * (w / 2 - .03), y + .68, .35, 0); const n = Math.round(w / .16); for (let i = 0; i <= n; i++) g.box(.02, .6, .02, x + (i / n - .5) * (w - .06), y + .09, .68, 0); }); });
  if (R() < .8) s.fine((g) => { for (let i = 0; i < 3; i++) g.at(x + (i - 1) * w * .28, y + .1, .45, () => { pot(g, .085, ['#a8563f', '#3f6f78', '#c79a4e'][i]); bush(g, .17, .22, R); }); });
}
/** Handful of leaves, cheap. The back of a leaf lies a little behind its front, because the town is drawn from both sides when it is cut open. */
export function bush(g: Geo, r: number, y: number, R: () => number, cols = ['#4f8a5c', '#6fa55f', '#3b6d5a']) { g.with({ color: cols[(R() * cols.length) | 0], rough: .8, vary: .2 }, () => { for (let i = 0; i < 9; i++) { const a = R() * 6.283, e = R() * 1.3; g.at(Math.cos(a) * r * .5, y + e * r * .6, Math.sin(a) * r * .5, () => { for (const back of [0, .012]) g.mesh([0, 0, -back, r * .3, r * .4, -back, 0, r, r * .1 - back, -r * .3, r * .4, -back], [0, .5, .8, 0, .5, .8, 0, .5, .8, 0, .5, .8], back ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]); }, a, 1, e * .5); } }); }
export function table(s: Site, R: () => number, hue: string) {
  s.fine((g) => { g.with({ color: '#c9b08a', rough: .5 }, () => g.lathe([[0, .6], [.34, .6], [.36, .62], [.36, .65], [0, .65]], 14)); g.with({ color: '#2b2838' }, () => { g.lathe([[.18, 0], [.16, .03], [.03, .06], [.025, .6]], 8); for (const a of [.4, 3.4]) g.at(Math.cos(a) * .62, 0, Math.sin(a) * .62, () => { g.with({ color: hue }, () => g.lathe([[0, .36], [.17, .36], [.18, .39], [0, .41]], 10)); for (let i = 0; i < 3; i++) g.box(.025, .37, .025, Math.cos(i * 2.1) * .12, 0, Math.sin(i * 2.1) * .12, 0); }); }); g.with({ color: '#efe6da', rough: .3 }, () => { g.at(.12, .65, .05, () => g.lathe([[.035, 0], [.055, .05], [.05, .08]], 8)); g.at(-.12, .65, -.06, () => g.lathe([[.035, 0], [.055, .05], [.05, .08]], 8)); }); neon(g, '#ffb765', () => g.sphere(.04, 0, .7, 0, 8), 5); });
}
/** Each quarter hangs its light differently: a lantern on a post, a bell on a bowed stem, a branch of globes. */
export function streetLamp(s: Site, x: number, z: number, hue: string, k = 2.4, r = LAMPS.indexOf(hue)) {
  const iron = '#23263a'; s.mid((g) => g.at(x, 0, z, () => {
    if (r === 1) { g.with({ color: '#2a4a4c', rough: .4 }, () => { g.lathe([[.16, 0], [.16, .08], [.06, .2], [.05, .4]], 8); g.tube([V(0, .3, 0), V(0, 2, 0), V(0, 2.7, -.1), V(0, 3.02, -.42), V(0, 2.95, -.78), V(0, 2.78, -.86)], (t) => .05 - t * .025, 7); g.at(0, 2.45, -.86, () => g.lathe([[.3, 0], [.29, .04], [.2, .16], [.1, .3], [.03, .36], [0, .36]], 14)); }); neon(g, hue, () => g.sphere(.13, 0, 2.46, -.86, 10), 8); }
    else if (r === 2) { g.with({ color: '#3a2a4a', rough: .4 }, () => { g.lathe([[.18, 0], [.18, .07], [.08, .18], [.04, .5], [.035, 2.5], [.07, 2.56], [0, 2.6]], 8); g.box(.9, .035, .035, 0, 2.3, 0, 0); g.box(.035, .035, .9, 0, 2.1, 0, 0); }); neon(g, hue, () => { g.sphere(.15, 0, 2.74, 0, 10); for (const [a, y, b] of [[.45, 2.45, 0], [-.45, 2.45, 0], [0, 2.25, .45], [0, 2.25, -.45]]) g.sphere(.1, a, y, b, 8); }, 6); }
    else { lantern(g, { post: 2.5, color: hue, glow: 8, metal: iron, s: 1.25 }); g.with({ color: iron }, () => { g.box(.5, .03, .03, 0, 2.15, 0, 0); g.lathe([[.2, 0], [.2, .1], [.12, .16], [.09, .5], [.06, .55]], 8); }); } })); s.emit(x, 2.75, z, hue, k, 9.5); }

/** One house. Front on z = 0, body behind it. */
export function house(s: Site, R: ReturnType<typeof rng>, w: number, h: number, r: number, o: { shop: boolean; sign: boolean; bare?: boolean }) {
  const hues = HUES[r], hue = R.pick(hues), hue2 = R.pick(hues), wall = R.pick(WALLS[r]), trim = R.pick(['#cdbfae', '#a99bb0', '#d8b98c', '#8f8aa8']), stores = Math.max(0, Math.floor((h - 2.75) / 2.05));
  s.solid(w, h, ROW, 0, 0, -ROW / 2); s.far((g) => g.with({ color: wall, pattern: 3 }, () => g.box(w - .05, h, ROW - .04, 0, 0, -ROW / 2, 0, false)));
  s.mass((g) => { g.with({ color: wall, pattern: 3 }, () => g.box(w - .05, h, ROW - .04, 0, 0, -ROW / 2, .05, false)); g.with({ color: '#2f2b3f' }, () => { g.box(w - .02, .3, .1, 0, 0, .02, .02, false); }); g.with({ color: trim }, () => { g.box(w, .14, .22, 0, 2.62, .04, .03, false); g.box(w + .02, .2, .3, 0, h - .24, .06, .05, false); }); });
  s.mid((g) => g.with({ color: trim }, () => { g.box(w, .07, .14, 0, 2.5, .03, .015); g.box(w - .1, .08, .16, 0, h - .4, .04, .02); const n = Math.round(w / .42); for (let i = 0; i < n; i++) g.box(.1, .16, .2, (i + .5) / n * w - w / 2, h - .42, .08, 0); for (const q of [-1, 1]) g.box(.2, h - 3, .08, q * (w / 2 - .14), 2.76, .03, .02); for (const [z, d] of [[-.06, .12], [-ROW + .1, .12]]) g.box(w - .06, .16, d, 0, h, z, .02); }));
  // ground floor
  if (!o.bare) if (o.shop) {
    const door = R() < .5 ? -1 : 1, sw = w - 1.75, sx = -door * .62; const inner = R.pick(['#ffc27a', '#ffd9a4', '#ffb15e', hue]);
    s.all((g) => g.with({ color: inner, glow: 2.3, pattern: 2, rough: .08, vary: .04 }, () => { quad(g, sw, 1.62, sx, .5, .03); quad(g, .72, 1.95, door * (w / 2 - .6), .14, .03); }));
    s.mid((g) => { g.with({ color: R.pick(['#2c4a5a', '#5a2c3c', '#6a4a2c', '#2f4a40']), rough: .35 }, () => { g.box(sw + .16, .42, .16, sx, .08, .06, .03); for (const q of [-1, 0, 1]) g.box(.07, 1.62, .1, sx + q * sw / 2, .5, .05, 0); g.box(sw, .05, .08, sx, 1.62, .05, 0); g.box(sw + .1, .08, .12, sx, 2.1, .05, 0); for (const q of [-1, 1]) g.box(.08, 2, .1, door * (w / 2 - .6) + q * .4, .1, .05, 0); g.box(.88, .08, .12, door * (w / 2 - .6), 2.08, .05, 0); g.box(.9, .1, .5, door * (w / 2 - .6), 0, .25, .02); }); g.with({ color: '#1b1826', rough: .3 }, () => g.box(w - .5, .42, .1, 0, 2.18, .06, .02)); const n = Math.max(3, Math.round((w - 1) / .5)); neon(g, hue, () => { for (let i = 0; i < n; i++) strokes(g, glyph(R), .28, (i + .5) / n * (w - .9) - (w - .9) / 2, 2.39, .13, .07); }, 5); });
    if (R() < .7) awning(s, sw + .5, 2.14, hue2 === NEON.milk ? '#c8553f' : R.pick(['#b8433f', '#2f6f7f', '#c98a35', '#6d4a94']), '#e8dcc6');
    s.fine((g) => { for (let i = 0; i < 7; i++) { const x = sx + (i / 6 - .5) * (sw - .3); g.with({ color: R.pick(['#e07a4a', '#e7c14e', '#7fb06a', '#c95a78', '#6aa0b8']), vary: .15, rough: .5 }, () => { const q = R(); if (q < .4) for (let j = 0; j < 4; j++) g.sphere(.055, x + (j % 2 - .5) * .11, .55 + (j >> 1) * .09, .12, 7); else if (q < .7) g.at(x, .5, .12, () => g.lathe([[.05, 0], [.075, .08], [.05, .18], [.025, .22], [.03, .26]], 9)); else g.box(.16, .12 + R() * .2, .12, x, .5, .12, .01); }); } });
    s.fine((g) => { for (let i = 0; i < 3; i++) g.at(sx + (i - 1) * .52, 0, .42, () => { g.with({ color: '#8a6242', vary: .14 }, () => { g.box(.46, .05, .34, 0, .02, 0, 0); for (const q of [-1, 1]) { g.box(.46, .2, .03, 0, .02, q * .17, 0); g.box(.03, .2, .34, q * .23, .02, 0, 0); } }); const c = R.pick(['#e8733c', '#d9b13c', '#9a3f5a', '#79a34a']); g.with({ color: c, vary: .12, rough: .4 }, () => { for (let j = 0; j < 9; j++) g.sphere(.06, (j % 3 - 1) * .13, .2 + (j % 2) * .02, ((j / 3 | 0) - 1) * .1, 6); }); }); });
    s.emit(sx, 1.25, .75, inner, 1.9, 6.5, V(0, -.2, 1)); s.emit(0, 2.4, .55, hue, .9, 5);
  } else {
    const n = Math.max(1, Math.round((w - 1.4) / 1.3)), dx = R() < .5 ? -1 : 1; for (let i = 0; i < n; i++) windowAt(s, R, -dx * .55 + ((i + .5) / n - .5) * (w - 1.6), .85, .7, 1.15, hue, .55, trim);
    s.mass((g) => g.with({ color: R.pick(['#3f6d74', '#8c3f3f', '#a07238']), rough: .4 }, () => g.box(.8, 1.95, .08, dx * (w / 2 - .7), .1, .02, .02, false))); s.mid((g) => { g.with({ color: trim }, () => { for (const q of [-1, 1]) g.box(.12, 2.1, .16, dx * (w / 2 - .7) + q * .47, 0, .05, .02); g.box(1.2, .14, .4, dx * (w / 2 - .7), 2.1, .14, .03); g.box(.95, .1, .5, dx * (w / 2 - .7), 0, .25, .02); }); neon(g, NEON.gold, () => g.sphere(.07, dx * (w / 2 - .7), 2.0, .24, 8), 7); }); s.emit(dx * (w / 2 - .7), 1.9, .5, NEON.gold, .8, 4.5);
  }
  // upper floors
  const cols = Math.max(1, Math.floor((w - .5) / 1.22)); if (!o.bare) for (let f = 0; f < stores; f++) { const y = 3.12 + f * 2.05, bal = R() < .4 ? (R() * cols) | 0 : -1; for (let i = 0; i < cols; i++) { const x = ((i + .5) / cols - .5) * (w - .5); if (i === bal) { windowAt(s, R, x, y - .28, .72, 1.55, hue, .9, trim); balcony(s, x, y - .36, 1.15, R, '#2a2c40'); } else windowAt(s, R, x, y, .66, 1.12, hue, .58, trim); } }
  if (!o.bare && o.sign && h > 4.2) bladeSign(s, R, (R() < .5 ? -1 : 1) * (w / 2 - .22), 2.75, Math.min(h - 3.1, 2.2 + R() * 1.6), hue2, 1);
  if (!o.bare && stores > 0 && R() < .5) s.mid((g) => { const x = (R() - .5) * (w - 1.2); neon(g, hue, () => strokes(g, R.pick(PICT), .95, x, h - .95, .16, .035), 5); g.with({ color: '#1d1a2b' }, () => g.box(1.1, 1.1, .05, x, h - 1.5, .07, .02)); }).emit(0, h - .9, .6, hue, .8, 5);
  // pipes and boxes
  if (!o.bare) s.mid((g) => { g.with({ color: '#5d6478', rough: .45 }, () => { const x = (R() < .5 ? -1 : 1) * (w / 2 - .36); g.tube([V(x, .1, .1), V(x, h - .5, .1)], .04, 6); if (R() < .6) { const u = (R() - .5) * (w - 1); g.box(.6, .42, .34, u, h - 1.6 > 2.8 ? 2.8 : 2.74, .2, .03); g.with({ color: '#2a2f40' }, () => g.at(u, (h - 1.6 > 2.8 ? 2.8 : 2.74) + .21, .38, () => g.lathe([[.16, 0], [.15, .02], [0, .02]], 10), 0, 1, Math.PI / 2)); } }); });
  // roof: a small square of ground of its own
  const top = s.sub(0, h, -ROW / 2), q = R();
  if (q < .3) { top.thing(1.3, 1.9, 1.3, 0, 0, 0); top.mid((g) => { g.with({ color: '#3a3648' }, () => { for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.box(.08, .7, .08, a * .42, 0, b * .42, 0); g.box(1.1, .08, 1.1, 0, .66, 0, .01); }); g.with({ color: '#7a5a48', vary: .1 }, () => g.at(0, .74, 0, () => g.lathe([[.55, 0], [.57, .3], [.57, .9], [.55, 1.1]], 14))); g.with({ color: '#4f6d78' }, () => g.at(0, 1.84, 0, () => g.lathe([[.64, 0], [0, .45]], 14))); }); }
  else if (q < .55) { const c = R.pick(hues); top.mid((g) => { g.with({ color: '#2a2838' }, () => { for (const x of [-.9, 0, .9]) { g.box(.06, 1.75, .06, x, 0, .1, 0); g.box(.05, .05, .9, x, .8, -.3, 0); } g.box(2.1, .05, .05, 0, .5, .1, 0); g.box(2.1, .05, .05, 0, 1.6, .1, 0); }); neon(g, c, () => { const n = R() < .5 ? 1 : 3; if (n === 1) strokes(g, R.pick(PICT), 1.5, 0, 1.1, .16, .03); else for (let i = 0; i < 3; i++) strokes(g, glyph(R), .72, (i - 1) * .72, 1.05, .16, .055); }, 6); }); top.emit(0, 1.1, .5, c, 1.7, 8); }
  else if (q < .8) { top.mid((g) => { for (const x of [-1, 1]) g.with({ color: '#6e5b52' }, () => g.box(w * .36, .3, .8, x * w * .23, 0, -.6, .03)); }); top.fine((g) => { for (let i = 0; i < 12; i++) g.at((R() - .5) * (w - .8), .28, -.6 + (R() - .5) * .5, () => bush(g, .26, 0, R)); }); table(top.sub(0, 0, .6), R, hue); }
  else top.mid((g) => { g.with({ color: '#5a6076', rough: .4 }, () => { for (let i = 0; i < 3; i++) g.at((i - 1) * w * .28, 0, (i % 2 - .5) * .9, () => g.lathe([[.13, 0], [.13, .5], [.24, .56], [.24, .66], [0, .78]], 10)); g.tube([V(w * .3, 0, -.9), V(w * .3, 2.4, -.9)], .02, 5); for (let i = 0; i < 4; i++) g.box(.8 - i * .14, .02, .02, w * .3, 1.4 + i * .26, -.9, 0); }); });
  // the back wall, which the next street uses as pavement
  const back = s.sub(0, 0, -ROW, Math.PI), yard = back.sub(0, h / 2, 0, 0, Math.PI / 2); // yard: y points out of the wall
  const sk = Math.max(1, Math.round(h / 2.6)); for (let i = 0; i < sk; i++) { const x = (R() - .5) * (w - 2), y = (i + .5) / sk * h - .5; if (R() < .35) continue; const c = R.pick(['#ffb765', '#ffd9a0', hue]); back.all((g) => g.with({ color: c, glow: 1.7, pattern: 2, rough: .1 }, () => quad(g, 1.1, .8, x, y, .025))); back.mid((g) => g.with({ color: '#3a4460', rough: .4 }, () => { g.box(1.26, .08, .07, x, y - .08, .03, .01); g.box(1.26, .08, .07, x, y + .8, .03, .01); for (const q of [-1, 0, 1]) g.box(.05, .8, .06, x + q * .58, y, .03, 0); })); back.emit(x, y + .4, .7, c, .9, 4.5); }
  back.mid((g) => { const y = .5 + R() * (h - 1.2); g.with({ color: trim }, () => { g.box(w - .1, .07, .07, 0, h * .33, .02, 0); g.box(w - .1, .07, .07, 0, h * .67, .02, 0); }); g.with({ color: '#3b4a5e', rough: .4 }, () => { const x = (R() - .5) * (w - 1.4); g.box(.9, .9, .05, x, y, .02, .01); g.box(.06, .5, .09, x + .3, y + .2, .04, 0); g.tube([V(-w / 2 + .3, .2, .1), V(-w / 2 + .3, h * .6, .1), V(-w / 2 + .9, h * .6 + .3, .1), V(-w / 2 + .9, h - .2, .1)], .05, 6); }); });
  if (R() < .6) back.mid((g) => { const c = R.pick(['#e8dcc6', '#e7b04e', '#7fc4c0']), x = (R() - .5) * (w - 2.6), y = 1 + R() * Math.max(0, h - 3.2); g.with({ color: c, rough: .9 }, () => { for (let i = 0; i < 6; i++) { const q = i === 3 ? .27 : 0; for (const z of q ? [-q, q] : [0]) g.at(x + z, y + i * .42, .022, () => { g.box(.42, .025, .012, 0, 0, 0, 0); g.box(.42, .025, .012, 0, .4, 0, 0); for (const u of [-.2, .2]) g.box(.025, .4, .012, u, 0, 0, 0); }); } }); }); // hopping squares, chalked on the wall
  for (const q of [-1, 1]) { const side = s.sub(q * (w / 2 - .02), 0, -ROW / 2, q * Math.PI / 2); for (let f = 0; f < stores; f++) if (R() < .6) windowAt(side, R, (R() - .5) * 1.4, 3.1 + f * 2.05, .6, 1, hue, .6, trim); side.mid((g) => g.with({ color: '#5d6478', rough: .45 }, () => g.tube([V(.9, .1, .08), V(.9, h - .3, .08)], .045, 6))); }
  if (h > 4.2 && R() < .85) { const z = (R() - .5) * (h - 2.4), x = (R() - .5) * (w - 2); if (R() < .5) { table(yard.sub(x, 0, z), R, hue); yard.sub(x, 0, z).fine((g) => { g.with({ color: '#2b2838' }, () => g.box(.03, 1.9, .03, .0, .6, .0, 0)); for (let i = 0; i < 8; i++) g.with({ color: i % 2 ? '#d9cbb4' : '#b8433f' }, () => { const P = [0, .32, 0, Math.cos(i * .785) * .95, 0, Math.sin(i * .785) * .95, Math.cos(i * .785 + .785) * .95, 0, Math.sin(i * .785 + .785) * .95], n = [Math.cos(i * .785 + .4) * .4, .9, Math.sin(i * .785 + .4) * .4], N = [0, 1, 0, ...n, ...n]; g.at(0, 2.2, 0, () => g.mesh(P, N, [0, 2, 1])); g.at(0, 2.185, 0, () => g.mesh(P, N.map((x) => -x), [0, 1, 2])); }); }); } else streetLamp(yard, x, z, LAMPS[r], 1.6); }
}

/** A tower between two streets that face each other. Both ends are its foot. */
export function tower(s: Site, R: ReturnType<typeof rng>, r: number) {
  const w = 2.2, hue = R.pick(HUES[r]); s.solid(w, GAP, w, 0, 0, 0); s.far((g) => g.with({ color: '#574b72', pattern: 3 }, () => g.box(w, GAP, w, 0, 0, 0, 0, false)));
  s.mass((g) => { g.with({ color: '#574b72', pattern: 3 }, () => g.box(w - .04, GAP, w - .04, 0, 0, 0, .1, false)); g.with({ color: '#c9b49c' }, () => { for (const y of [0, 2.5, 7.3, 9.68]) g.box(w + .2, .32, w + .2, 0, y, 0, .06, false); for (const y of [4.1, 5.76]) g.box(w + .12, .14, w + .12, 0, y, 0, .03, false); }); });
  for (let k = 0; k < 4; k++) { const f = s.sub(0, 0, 0, k * Math.PI / 2).sub(0, 0, w / 2 - .02), up = f.sub(0, GAP, 0, 0, 0, Math.PI);
    for (const e of [f, up]) { if (k % 2 === 0) { e.all((g) => g.with({ color: '#ffc27a', glow: 2, pattern: 2, rough: .1 }, () => quad(g, .8, 1.7, 0, .36, .03))); e.mid((g) => { g.with({ color: '#c9b49c' }, () => { for (const q of [-1, 1]) g.box(.12, 1.9, .16, q * .48, .3, .06, .02); g.box(1.3, .12, .5, 0, 2.14, .2, .03); }); neon(g, hue, () => strokes(g, glyph(R), .3, 0, 2.42, .2, .07)); }); e.emit(0, 1.2, .6, '#ffc27a', 1.1, 5); } windowAt(e, R, 0, 2.98, .7, .95, hue, 1, '#c9b49c'); }
    f.mid((g) => { neon(g, '#ffe9c8', () => g.at(0, GAP / 2, .04, () => g.lathe([[0, .03], [.52, .03], [.52, 0]], 22), 0, 1, Math.PI / 2), 1.6); g.with({ color: '#2a2233' }, () => { for (let i = 0; i < 12; i++) g.at(0, GAP / 2, .09, () => g.box(.03, .1, .02, 0, .38, 0, 0), 0, 1, 0, i * Math.PI / 6); }); neon(g, hue, () => g.at(0, GAP / 2, .06, () => g.tube(arc(0, 0, .6, 0, 6.283, 24).map(([a, b]) => V(a, b, 0)), .025, 5)), 5); }); f.emit(0, GAP / 2, .7, '#ffe0b8', 1.2, 6);
    f.mid((g) => g.with({ color: hue, glow: 1, vary: 0, pattern: 4 }, () => { for (let i = 0; i < 19; i++) if (i < 7 || i > 11) for (const q of [-1, 1]) g.box(.2, .06, .05, q * .86, .5 + i * .5, .02, 0); })); }
}

/** Things on the esplanade. */
export function stall(s: Site, R: ReturnType<typeof rng>, hue: string, a: string) {
  s.thing(1.9, 1, .9, 0, 0, 0); s.mid((g) => { g.with({ color: '#5f4636' }, () => { g.box(1.9, .85, .85, 0, 0, 0, .03); for (const q of [-1, 1]) for (const z of [-1, 1]) g.box(.05, 2, .05, q * .9, 0, z * .42, 0); }); g.with({ color: '#c9a878' }, () => g.box(2, .06, .98, 0, .85, 0, .01)); for (let i = 0; i < 8; i++) g.with({ color: i % 2 ? a : '#e8dcc6', vary: .03 }, () => { for (const z of [-1, 1]) g.at((i - 3.5) * .27, 2.2, 0, () => g.box(.27, .03, .82, 0, -.0, z * .38, 0), 0, 1, z * .35); }); neon(g, hue, () => { for (let i = 0; i < 4; i++) g.at((i - 1.5) * .46, 1.72, .5, () => g.lathe([[.04, 0], [.13, .05], [.16, .15], [.13, .25], [.04, .3]], 10)); }, 2.6); });
  s.fine((g) => { for (let i = 0; i < 14; i++) g.with({ color: R.pick(['#e8733c', '#e2bf4a', '#8bb05a', '#c14f6a', '#efe6d6']), vary: .12, rough: .4 }, () => g.sphere(.075, (i % 7 - 3) * .24, .96, ((i / 7 | 0) - .5) * .34, 8)); g.with({ color: '#4a4f66', rough: .3 }, () => g.at(.5, .91, 0, () => g.lathe([[.18, 0], [.2, .22], [.21, .24]], 14))); }); s.emit(0, 1.7, .75, hue, 1.7, 6); s.emit(0, 1.7, -.75, hue, 1.1, 5);
}
export function washing(s: Site, a: THREE.Vector3, b: THREE.Vector3, R: ReturnType<typeof rng>, down = V(0, -1, 0)) {
  const n = 16, sag = a.distanceTo(b) * .05, pts = Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n).addScaledVector(down, sag * Math.sin(i / n * Math.PI))); s.mid((g) => g.with({ color: '#b9b2c4' }, () => g.tube(pts, .012, 4)));
  const len = a.distanceTo(b), dir = b.clone().sub(a).normalize(), nn = V().crossVectors(dir, down).normalize(); const cloth = s.p.soft; let t = .5; cloth.mat4(s.M, () => { while (t < len - .9) { const w = .4 + R() * .5, h = .5 + R() * .7, c = R.pick(['#efe4d2', '#d9694f', '#6fa6b8', '#e6bd5e', '#c8c2dc', '#8a5a94', '#efe4d2']), P: number[] = [], NN: number[] = [], I: number[] = [], F: number[] = [], shirt = R() < .4; for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) { const u = (t + i / 4 * w) / len, q = a.clone().lerp(b, u).addScaledVector(down, sag * Math.sin(u * Math.PI) + j / 4 * h), pinch = shirt && j > 1 ? .72 : 1; q.addScaledVector(dir, (i / 4 - .5) * w * (pinch - 1)).addScaledVector(nn, Math.sin(i * 1.6 + t) * .025 * j); P.push(q.x, q.y, q.z); NN.push(nn.x, nn.y, nn.z); F.push(j / 4 * 1.5); } for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const k = j * 5 + i; I.push(k, k + 1, k + 5, k + 1, k + 6, k + 5); } cloth.with({ color: c, rough: .9, vary: .05 }, () => cloth.mesh(P, NN, I, { flex: F })); t += w + .12 + R() * .3; } });
}
/** Line of bulbs or paper lanterns. */
export function festoon(s: Site, a: THREE.Vector3, b: THREE.Vector3, R: ReturnType<typeof rng>, cols: string[], paper: boolean) {
  const len = a.distanceTo(b), n = 14, at = (t: number) => a.clone().lerp(b, t).add(V(0, -len * .09 * Math.sin(t * Math.PI), 0)); s.mid((g) => { g.with({ color: '#1b1826' }, () => g.tube(Array.from({ length: n + 1 }, (_, i) => at(i / n)), .012, 4)); const m = Math.floor(len / (paper ? .95 : .42)); for (let i = 1; i < m; i++) { const p = at(i / m), c = cols[i % cols.length]; if (paper) { s.town.globes.push(s.world(p.x, p.y - .23, p.z)); neon(g, c, () => g.at(p.x, p.y - .42, p.z, () => g.lathe([[.06, 0], [.135, .035], [.19, .1], [.21, .19], [.19, .28], [.135, .345], [.06, .38]], 18)), 2.4); g.with({ color: '#1b1826' }, () => { g.box(.12, .03, .12, p.x, p.y - .05, p.z, 0); g.box(.12, .03, .12, p.x, p.y - .45, p.z, 0); }); } else neon(g, c, () => g.sphere(.045, p.x, p.y - .07, p.z, 6), 8); } });
  for (const t of [.25, .5, .75]) { const p = at(t); s.emit(p.x, p.y - .3, p.z, cols[(t * 4 | 0) % cols.length], paper ? 1 : .7, 5.5); } void R;
}

/** Someone on their way home: a seed-shaped body, a collar, a small light carried low. */
export function rider(g: Geo, x: number, y: number, z: number, R: ReturnType<typeof rng>) { g.at(x, y, z, () => { g.with({ color: R.pick(['#3f6f86', '#8a4a6a', '#8a6a3a', '#4f7a5a']), rough: .6 }, () => g.lathe([[0, -.02], [.17, .02], [.2, .2], [.13, .5], [.07, .6], [0, .62]], 12)); g.with({ color: '#e9dcc0' }, () => { g.at(0, .47, 0, () => g.lathe([[.13, 0], [.17, .03], [.09, .08]], 12)); g.sphere(.1, 0, .68, 0, 10, 1.15); }); neon(g, '#ffd08a', () => g.sphere(.045, .16, .3, -Math.sign(z) * .16, 7), 6); }); }

export const TRAM = { len: 6, w: 1.75, floor: .34 };
export function tramGeo(R: ReturnType<typeof rng>, body: string, hue: string) {
  const g = new Geo(77), hw = TRAM.w / 2, hl = TRAM.len / 2; g.paint({ color: body, rough: .28, vary: .02, collide: false });
  g.with({ color: '#2a2836' }, () => { g.box(TRAM.len - .7, .16, TRAM.w - .3, 0, .12, 0, .03); for (const x of [-1.7, 1.7]) for (const z of [-.48, .48]) g.at(x, .2, z, () => { g.at(0, 0, -.03, () => g.lathe([[0, 0], [.2, 0], [.2, .06], [0, .06]], 16), 0, 1, Math.PI / 2); }); });
  g.with({ color: '#8a5f3e', vary: .08 }, () => { for (let i = 0; i < 9; i++) g.box(TRAM.len - .1, .06, TRAM.w / 9 - .01, 0, TRAM.floor - .06, (i - 4) * TRAM.w / 9, 0); });
  const end = arc(hl - .55, 0, .55, -Math.PI / 2, Math.PI / 2, 8); void end;
  for (const q of [-1, 1]) { // closed ends, bowed
    g.at(q * (hl - .02), 0, 0, () => { const o: Pt[] = arc(0, 0, hw, -1.57, 1.57, 8, 1).map(([a, b]) => [a * .42, b * hw]); g.at(0, 0, 0, () => { g.at(0, .14, 0, () => g.extrude([...o, [0, hw]] as Pt[], .95, {}), 0, 1, -Math.PI / 2); }, q > 0 ? 0 : Math.PI); });
    g.at(q * (hl - .02), .62, 0, () => { g.box(.12, .62, TRAM.w - .06, 0, 0, 0, .04); });
    neon(g, '#fff0cf', () => g.at(q * (hl + .37), .62, 0, () => g.sphere(.13, 0, 0, 0, 12)), 9); neon(g, hue, () => { for (let i = 0; i < 3; i++) g.at(q * (hl + .12), 2.32, 0, () => strokes(g, glyph(R), .24, (i - 1) * .3, 0, 0, .08), q * Math.PI / 2); }, 6);
    g.with({ color: '#1b1826' }, () => g.box(.1, .34, 1.1, q * (hl + .05), 2.15, 0, .02));
  }
  for (const z of [-1, 1]) for (const x of [-1, 1]) { g.box(1.75, .78, .07, x * 1.95, .3, z * (hw - .04), .025); g.with({ color: '#d9b36a', rough: .3 }, () => { g.box(1.8, .05, .1, x * 1.95, 1.08, z * (hw - .04), .015); g.box(1.6, .035, .02, x * 1.95, .52, z * (hw + .005), 0); g.tube([V(x * 1.02, .36, z * (hw - .06)), V(x * 1.02, 2.1, z * (hw - .06))], .025, 6); }); for (const u of [1.05, 1.95, 2.85]) g.with({ color: '#efe3cb' }, () => g.box(.07, 1.05, .07, x * u, 1.08, z * (hw - .04), .015)); g.with({ color: '#9b6d45', vary: .06 }, () => { g.box(1.5, .07, .4, x * 1.95, .74, z * (hw - .3), .02); g.box(1.5, .4, .05, x * 1.95, .78, z * (hw - .1), .02); }); }
  g.with({ color: '#efe3cb' }, () => g.box(TRAM.len + .1, .09, TRAM.w + .16, 0, 2.12, 0, .04)); g.with({ color: body }, () => { g.box(TRAM.len - .5, .16, TRAM.w - .2, 0, 2.2, 0, .07); g.box(TRAM.len - 1.6, .2, TRAM.w - .8, 0, 2.34, 0, .06); });
  g.with({ color: '#2a2836' }, () => { g.tube([V(-.3, 2.5, 0), V(.5, 3.2, 0), V(-.2, 4.18, 0)], .03, 5); g.box(.08, .04, 1, -.2, 4.17, 0, 0); });
  for (const [x, z] of [[-2.3, 1], [-1.6, -1], [2.1, 1]] as Pt[]) if (R() < .8) rider(g, x, TRAM.floor + .42, z * (hw - .32), R);
  neon(g, '#ffd394', () => { for (const x of [-1.9, 0, 1.9]) g.box(.9, .04, .12, x, 2.07, 0, 0); }, 6); neon(g, hue, () => { for (const z of [-1, 1]) g.box(TRAM.len - .2, .03, .02, 0, 2.17, z * (hw + .09), 0); }, 5); return g.build();
}
export function tramHull() { const g = new Geo(1), hw = TRAM.w / 2, hl = TRAM.len / 2; g.hull(TRAM.len, .08, TRAM.w, 0, TRAM.floor - .08, 0); for (const z of [-1, 1]) for (const x of [-1, 1]) g.hull(1.9, .85, .1, x * 1.95, TRAM.floor, z * (hw - .04)); for (const q of [-1, 1]) g.hull(.4, 1.6, TRAM.w, q * (hl + .15), .1, 0); return g.collision(); }
/** What closes its two openings while it runs. */
export function tramDoors() { const g = new Geo(1); for (const z of [-1, 1]) g.hull(2.1, 1.5, .1, 0, 0, z * (TRAM.w / 2 - .04)); return g.collision(); }

/** Brolly: opens to fall slowly, folds to rise. Drifts between the streets and rains a little of its own light. */
/** The one the surveyor carries here. It is what one recognises oneself by, a block away and in the rain. */
export function umbrellaGeo() {
  const g = new Geo(92), n = 8, top = 2.2, r = .74, hand = V(.27, 1.02, .16), tip = V(.05, top, 0), P: number[] = [], N: number[] = [], I: number[] = [];
  const at = (i: number, t: number) => { const a = i / n * Math.PI * 2, dip = i % 1 ? .93 : 1; return V(Math.cos(a) * r * t * dip + tip.x, top - t * t * .3 + (i % 1 ? .02 * t : 0), Math.sin(a) * r * t * dip + tip.z); };
  for (let i = 0; i < n; i++) for (const h of [0, .5]) for (let j = 0; j < 4; j++) { const b = P.length / 3, q = [at(i + h, j / 4), at(i + h, (j + 1) / 4), at(i + h + .5, (j + 1) / 4), at(i + h + .5, j / 4)], m = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(); if (m.y < 0) m.negate(); for (const p of q) { P.push(p.x, p.y, p.z); N.push(m.x, m.y, m.z); } I.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  g.with({ color: '#e0262c', glow: .16, vary: 0, rough: .35, collide: false }, () => g.mesh(P, N, I));
  g.with({ color: '#1e1a2b', vary: 0, rough: .4, collide: false }, () => { g.tube([hand.clone().add(V(.02, -.16, .05)), hand, tip, tip.clone().add(V(-.02, .1, -.01))], .016, 6); for (let i = 0; i < n; i++) g.tube([0, .5, 1].map((t) => at(i, t).add(V(0, -.012, 0))), .008, 4); });
  return g.build();
}
export function brollyGeo() {
  const g = new Geo(91); g.paint({ color: '#ffffff', vary: 0, collide: false, rough: .5 }); const n = 8, P: number[] = [], NN: number[] = [], I: number[] = [], F: number[] = []; // flex marks how far out on a rib a point lies
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 2; k++) { const b = P.length / 3; for (const [u, v] of [[j, k], [j + 1, k], [j + 1, k + 1], [j, k + 1]]) { const t = u / 4, w = v / 2, a = (i + w) / n * 6.283, dip = 1 - .16 * t * Math.sin(w * Math.PI); P.push(Math.cos(a) * t * .5 * dip, .22 - t * t * .24 - (1 - dip) * .1, Math.sin(a) * t * .5 * dip); const l = Math.hypot(t * .9, 1); NN.push(Math.cos(a) * t * .9 / l, 1 / l, Math.sin(a) * t * .9 / l); F.push(t); } I.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  g.mesh(P, NN, I, { flex: F }); g.with({ color: '#1e1a2b' }, () => { for (let i = 0; i < n; i++) { const a = i / n * 6.283; g.mesh([0, .2, 0, Math.cos(a) * .5, -.04, Math.sin(a) * .5, Math.cos(a + .03) * .5, -.06, Math.sin(a + .03) * .5], [0, -1, 0, 0, -1, 0, 0, -1, 0], [0, 1, 2, 0, 2, 1], { flex: [0, 1, 1] }); } g.tube([V(0, .34, 0), V(0, -.2, 0)], .014, 5); g.at(0, -.36, 0, () => g.lathe([[0, 0], [.05, .03], [.065, .1], [.03, .18], [0, .2]], 9)); for (let i = 0; i < 3; i++) g.tube([V(0, -.32, 0), V(Math.cos(i * 2.1) * .07, -.5, Math.sin(i * 2.1) * .07), V(Math.cos(i * 2.1) * .03, -.72, Math.sin(i * 2.1) * .03)], .008, 4); }); g.with({ color: '#ffd9a0', glow: 6 }, () => { g.sphere(.022, .04, -.24, .045, 6); g.sphere(.022, -.04, -.24, .045, 6); }); return g.build();
}
