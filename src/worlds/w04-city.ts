import * as THREE from 'three';
import { Wickstilt, type Ground } from '../creatures/creatures';
import { Cells, lattice } from '../engine/cells';
import type { Body } from '../engine/collider';
import { bakeGlow, ENDLESS, ENDLESS_AIR, ENDLESS_LIGHT, endlessUniforms, Echo, fold, onClear, section, Torus, TorusCollider, wetMaterial, type Emitter } from '../engine/endless';
import { Geo, arc } from '../engine/geo';
import { column, lantern, pot, tree } from '../engine/kit';
import { glowMaterial, inkMaterial, type WorldShader } from '../engine/material';
import { rng } from '../engine/noise';
import { CAM } from '../engine/orbit';
import { LOOK } from '../engine/pipeline';
import { U } from '../engine/uniforms';
import type { Game } from '../engine/game';
import { toward, watching } from '../engine/route';
import type { Leg, Lamp, World } from '../engine/world';
import { guide } from './city/guide';

/*
 * The City Without Down.
 *
 * Space is a 3-torus of side L. Three terraces of houses run through it, one along each axis, and never cut each other:
 * they pass at a distance, like threads of a weave. A terrace has a square core, and each of its four sides is a street with a row
 * of houses along one edge. The rows turn round the core like the sails of a mill, so the back walls of one street are the
 * widened pavement of the next. Where two terraces pass, their streets face each other, and one tower stands on both.
 *
 * Street coordinates: x along the terrace, y up from the paving, z across, houses at the negative edge.
 */
const L = 40, HALF = L / 2, CORE = 5, ROW = 3.4, FRONT = -CORE + ROW, TRACK = 1.35, GAP = L / 2 - 2 * CORE;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), AX = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Street k of terrace r, in space. */
const frame = (r: number, k: number) => { const a = AX[r], b = AX[(r + 1) % 3], c = AX[(r + 2) % 3], up = [b, c, b.clone().negate(), c.clone().negate()][k], lat = [c, b.clone().negate(), c.clone().negate(), b][k]; return new THREE.Matrix4().makeBasis(a, up, lat).setPosition(c.clone().multiplyScalar(HALF).addScaledVector(up, CORE)); };
const crossing = (k: number) => k % 2 ? HALF : 0;
const NEON = { coral: '#ff4a4a', amber: '#ff9a2e', gold: '#ffc861', mint: '#35f0b4', cyan: '#34c3ff', violet: '#9a6bff', pink: '#ff5cc0', milk: '#ffe3b8' };
const HUES = [[NEON.coral, NEON.amber, NEON.pink, NEON.cyan], [NEON.mint, NEON.cyan, NEON.gold, NEON.coral], [NEON.violet, NEON.pink, NEON.cyan, NEON.amber]];
const LAMPS = ['#ffbe78', '#8fe6e0', '#c4a6ff'];
const WALLS = [['#7d4a52', '#5c4a6e', '#94604c', '#4c4f74', '#a07a58'], ['#3f6a70', '#47597f', '#5f7f78', '#6d5a80', '#8f8f78'], ['#64508a', '#7e4f78', '#4a5a88', '#8a5f66', '#55648c']];

type Pt = [number, number];
/** Letters of a script nobody has taught: a bowed stem, hooks that hang from it, and a seed that floats free. */
function glyph(R: () => number): Pt[][] {
  const s = R() < .5 ? 1 : -1, b = .1 + R() * .16, stem: Pt[] = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [s * (Math.sin(t * Math.PI) * b - .14), .5 - t]; }), o: Pt[][] = [stem];
  const n = 1 + (R() * 2.4 | 0), at = [.44, .12, -.2, -.48]; let k = R() * 2 | 0;
  for (let i = 0; i < n && k < 4; i++, k += 1 + (R() * 2 | 0)) { const y = at[k], x = s * (Math.sin((.5 - y) * Math.PI) * b - .14), q = R(), d = R() < .75 ? s : -s; if (q < .4) o.push(arc(x + d * .2, y, .2, d > 0 ? Math.PI : 0, d > 0 ? Math.PI * 2.15 : -Math.PI * 1.15, 7)); else if (q < .75) o.push([[x, y], [x + d * .2, y + .09], [x + d * .42, y - .06]]); else o.push([[x, y], [x + d * .3, y - .02], [x + d * .36, y + .17]]); }
  const y = R() < .5 ? .34 : -.3; if (R() < .8) o.push(arc(-s * .34, y, .065, 0, 6.283, 6)); else o.push([[-s * .42, y], [-s * .3, y + .08]]);
  return o;
}
/** Shop signs that need no letters. */
const PICT: Pt[][][] = [
  [[[-.4, .02], ...arc(0, .02, .42, Math.PI, 0, 12), [.4, .02], [.22, -.04], [.13, .04], [0, -.04], [-.13, .04], [-.22, -.04], [-.4, .02]], [[0, 0], [0, -.42], ...arc(.09, -.42, .09, Math.PI, 2 * Math.PI, 5)]],
  [arc(-.05, -.05, .3, 0, 6.283, 16, .26), [[.22, 0], [.36, .1], [.44, .22]], arc(-.36, -.04, .13, 1.2, 5, 8), [[-.16, .21], [.06, .21]], arc(-.05, .27, .05, 0, 6.283, 6)],
  [arc(0, 0, .42, .9, 5.4, 16), arc(.16, 0, .33, 1.35, 4.95, 14)],
  [arc(0, .26, .19, 0, 6.283, 12), [[0, .07], [0, -.46], [.16, -.46]], [[0, -.28], [.12, -.28]]],
  [[[-.45, 0], ...arc(0, -.32, .56, 2.4, .74, 9), [.45, 0], ...arc(0, .32, .56, -.74, -2.4, 9)], arc(0, 0, .14, 0, 6.283, 10)],
  [[[-.15, .45], [-.15, -.1], [-.42, -.28], [-.42, -.42], [.2, -.42], [.2, .45], [-.15, .45]], [[-.15, .28], [.2, .28]]],
  [[[-.42, -.34], [.4, -.34]], arc(.08, -.06, .27, -1.2, 4.6, 14), arc(.08, -.06, .13, 1, 5.6, 10), [[-.42, -.34], [-.36, .06], [-.3, .2]], [[-.36, .06], [-.44, .2]]],
];

interface Parts { far: Geo; mass: Geo; mid: Geo; fine: Geo; soft: Geo }
/** A place to build: a frame, the three levels of detail it writes to, and the lamps it leaves behind. */
class Site {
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
const N = 64, CELL = L / N;
class Town {
  readonly lights: Emitter[] = []; readonly things: THREE.Box3[] = []; readonly grid = new Uint8Array(N ** 3); readonly steam: { p: THREE.Vector3; up: THREE.Vector3; s: number }[] = [];
  box(s: Site, w: number, h: number, d: number, x: number, y: number, z: number) { const b = new THREE.Box3(V(x - w / 2, y, z - d / 2), V(x + w / 2, y + h, z + d / 2)).applyMatrix4(s.M), f = (v: number) => Math.ceil(v / CELL - .5 - 1e-6), t = (v: number) => Math.floor(v / CELL - .5 + 1e-6); for (let k = f(b.min.z); k <= t(b.max.z); k++) for (let j = f(b.min.y); j <= t(b.max.y); j++) for (let i = f(b.min.x); i <= t(b.max.x); i++) this.grid[mod(i, N) + (mod(j, N) + mod(k, N) * N) * N] = 1; }
}

const quad = (g: Geo, w: number, h: number, x: number, y: number, z: number) => g.mesh([x - w / 2, y, z, x + w / 2, y, z, x + w / 2, y + h, z, x - w / 2, y + h, z], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3]);
const strokes = (g: Geo, s: Pt[][], size: number, x: number, y: number, z: number, r = .045) => { for (const l of s) g.tube(l.map(([a, b]) => V(x + a * size, y + b * size, z)), r * size, 5); };
const neon = (g: Geo, c: string, f: () => void, k = 5) => g.with({ color: c, glow: k, vary: 0, rough: .4, pattern: 0 }, f);

function windowAt(s: Site, R: () => number, x: number, y: number, w: number, h: number, hue: string, lit: number, trim: string) {
  const on = R() < lit, c = on ? (R() < .72 ? '#ffb765' : R() < .5 ? '#ffd9a0' : hue) : '#27324a';
  s.all((g) => g.with({ color: c, glow: on ? 1 + R() * .9 : .08, pattern: 2, rough: .1, vary: .1 }, () => quad(g, w, h, x, y, .03)));
  s.mid((g) => g.with({ color: trim }, () => { g.box(w + .2, .1, .16, x, y - .1, .06, 0); g.box(w + .14, .09, .1, x, y + h, .04, 0); for (const q of [-1, 1]) g.box(.07, h, .08, x + q * (w / 2 + .03), y, .04, 0); g.box(.035, h, .05, x, y, .04, 0); g.box(w, .035, .05, x, y + h * .62, .04, 0); }));
  if (on && R() < .25) s.fine((g) => g.with({ color: '#1c1622' }, () => { g.sphere(.1, x - w * .2, y + h * .42, .05, 8); g.box(.22, h * .36, .04, x - w * .2, y, .05, .02); })); // somebody at home
}
function bladeSign(s: Site, R: () => number, x: number, y: number, h: number, hue: string, side = 1) {
  s.mid((g) => { g.with({ color: '#1d1a2b', rough: .3 }, () => { g.box(.12, h, .74, x, y, .62, .03); g.box(.05, .05, .3, x, y + .2, .14, 0); g.box(.05, .05, .3, x, y + h - .25, .14, 0); });
    const n = Math.max(1, Math.round(h / .72)), gl = Array.from({ length: n }, () => glyph(R)); for (const q of [-1, 1]) g.at(x + q * .075, y, .62, () => { neon(g, hue, () => gl.forEach((t, i) => strokes(g, t, .46, 0, (n - i - .5) * h / n, 0, .06)), 5.5); neon(g, NEON.milk, () => g.tube([V(-.33, .05, 0), V(-.33, h - .05, 0), V(.33, h - .05, 0), V(.33, .05, 0), V(-.33, .05, 0)], .012, 4), 3); }, q * Math.PI / 2); });
  s.emit(x + side * .5, y + h / 2, .75, hue, 1.5, 7.5);
}
function awning(s: Site, w: number, y: number, a: string, b: string) {
  const n = Math.round(w / .3), sw = w / n; s.mid((g) => g.at(0, y, 0, () => { for (let i = 0; i < n; i++) g.with({ color: i % 2 ? a : b, rough: .75, vary: .04 }, () => { const x = (i + .5) * sw - w / 2; g.box(sw, .035, 1.2, x, 0, .58, 0); g.at(x, -.02, 1.17, () => g.extrude([[-sw / 2, .04], [-sw / 2, -.1], ...arc(0, -.1, sw / 2, Math.PI, 2 * Math.PI, 5), [sw / 2, .04]], .025)); }); }, 0, 1, .3));
}
function balcony(s: Site, x: number, y: number, w: number, R: () => number, iron: string) {
  s.mid((g) => { g.with({ color: '#8d8296' }, () => g.box(w, .1, .7, x, y, .35, .02)); g.with({ color: iron, rough: .4 }, () => { g.box(w, .045, .045, x, y + .68, .68, 0); for (const q of [-1, 1]) g.box(.045, .045, .66, x + q * (w / 2 - .03), y + .68, .35, 0); const n = Math.round(w / .16); for (let i = 0; i <= n; i++) g.box(.02, .6, .02, x + (i / n - .5) * (w - .06), y + .09, .68, 0); }); });
  if (R() < .8) s.fine((g) => { for (let i = 0; i < 3; i++) g.at(x + (i - 1) * w * .28, y + .1, .45, () => { pot(g, .085, ['#a8563f', '#3f6f78', '#c79a4e'][i]); bush(g, .17, .22, R); }); });
}
/** Handful of leaves, cheap. */
function bush(g: Geo, r: number, y: number, R: () => number, cols = ['#4f8a5c', '#6fa55f', '#3b6d5a']) { g.with({ color: cols[(R() * cols.length) | 0], rough: .8, vary: .2 }, () => { for (let i = 0; i < 9; i++) { const a = R() * 6.283, e = R() * 1.3; g.at(Math.cos(a) * r * .5, y + e * r * .6, Math.sin(a) * r * .5, () => g.mesh([0, 0, 0, r * .3, r * .4, 0, 0, r, r * .1, -r * .3, r * .4, 0], [0, .5, .8, 0, .5, .8, 0, .5, .8, 0, .5, .8], [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]), a, 1, e * .5); } }); }
function table(s: Site, R: () => number, hue: string) {
  s.fine((g) => { g.with({ color: '#c9b08a', rough: .5 }, () => g.lathe([[0, .6], [.34, .6], [.36, .62], [.36, .65], [0, .65]], 14)); g.with({ color: '#2b2838' }, () => { g.lathe([[.18, 0], [.16, .03], [.03, .06], [.025, .6]], 8); for (const a of [.4, 3.4]) g.at(Math.cos(a) * .62, 0, Math.sin(a) * .62, () => { g.with({ color: hue }, () => g.lathe([[0, .36], [.17, .36], [.18, .39], [0, .41]], 10)); for (let i = 0; i < 3; i++) g.box(.025, .37, .025, Math.cos(i * 2.1) * .12, 0, Math.sin(i * 2.1) * .12, 0); }); }); g.with({ color: '#efe6da', rough: .3 }, () => { g.at(.12, .65, .05, () => g.lathe([[.035, 0], [.055, .05], [.05, .08]], 8)); g.at(-.12, .65, -.06, () => g.lathe([[.035, 0], [.055, .05], [.05, .08]], 8)); }); neon(g, '#ffb765', () => g.sphere(.04, 0, .7, 0, 8), 5); });
}
function streetLamp(s: Site, x: number, z: number, hue: string, k = 2.4) { s.mid((g) => g.at(x, 0, z, () => { lantern(g, { post: 2.5, color: hue, glow: 8, metal: '#23263a', s: 1.25 }); g.with({ color: '#23263a' }, () => { g.box(.5, .03, .03, 0, 2.15, 0, 0); g.lathe([[.2, 0], [.2, .1], [.12, .16], [.09, .5], [.06, .55]], 8); }); })); s.emit(x, 2.75, z, hue, k, 9.5); }

/** One house. Front on z = 0, body behind it. */
function house(s: Site, R: ReturnType<typeof rng>, w: number, h: number, r: number, o: { shop: boolean; sign: boolean }) {
  const hues = HUES[r], hue = R.pick(hues), hue2 = R.pick(hues), wall = R.pick(WALLS[r]), trim = R.pick(['#cdbfae', '#a99bb0', '#d8b98c', '#8f8aa8']), stores = Math.max(0, Math.floor((h - 2.75) / 2.05));
  s.solid(w, h, ROW, 0, 0, -ROW / 2); s.far((g) => g.with({ color: wall, pattern: 3 }, () => g.box(w - .05, h, ROW - .04, 0, 0, -ROW / 2, 0, false)));
  s.mass((g) => { g.with({ color: wall, pattern: 3 }, () => g.box(w - .05, h, ROW - .04, 0, 0, -ROW / 2, .05, false)); g.with({ color: '#2f2b3f' }, () => { g.box(w - .02, .3, .1, 0, 0, .02, .02, false); }); g.with({ color: trim }, () => { g.box(w, .14, .22, 0, 2.62, .04, .03, false); g.box(w + .02, .2, .3, 0, h - .24, .06, .05, false); }); });
  s.mid((g) => g.with({ color: trim }, () => { g.box(w, .07, .14, 0, 2.5, .03, .015); g.box(w - .1, .08, .16, 0, h - .4, .04, .02); const n = Math.round(w / .42); for (let i = 0; i < n; i++) g.box(.1, .16, .2, (i + .5) / n * w - w / 2, h - .42, .08, 0); for (const q of [-1, 1]) g.box(.2, h - 3, .08, q * (w / 2 - .14), 2.76, .03, .02); for (const [z, d] of [[-.06, .12], [-ROW + .1, .12]]) g.box(w - .06, .16, d, 0, h, z, .02); }));
  // ground floor
  if (o.shop) {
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
  const cols = Math.max(1, Math.floor((w - .5) / 1.22)); for (let f = 0; f < stores; f++) { const y = 3.12 + f * 2.05, bal = R() < .4 ? (R() * cols) | 0 : -1; for (let i = 0; i < cols; i++) { const x = ((i + .5) / cols - .5) * (w - .5); if (i === bal) { windowAt(s, R, x, y - .28, .72, 1.55, hue, .9, trim); balcony(s, x, y - .36, 1.15, R, '#2a2c40'); } else windowAt(s, R, x, y, .66, 1.12, hue, .58, trim); } }
  if (o.sign && h > 4.2) bladeSign(s, R, (R() < .5 ? -1 : 1) * (w / 2 - .22), 2.75, Math.min(h - 3.1, 2.2 + R() * 1.6), hue2, 1);
  if (stores > 0 && R() < .5) s.mid((g) => { const x = (R() - .5) * (w - 1.2); neon(g, hue, () => strokes(g, R.pick(PICT), .95, x, h - .95, .16, .035), 5); g.with({ color: '#1d1a2b' }, () => g.box(1.1, 1.1, .05, x, h - 1.5, .07, .02)); }).emit(0, h - .9, .6, hue, .8, 5);
  // pipes and boxes
  s.mid((g) => { g.with({ color: '#5d6478', rough: .45 }, () => { const x = (R() < .5 ? -1 : 1) * (w / 2 - .36); g.tube([V(x, .1, .1), V(x, h - .5, .1)], .04, 6); if (R() < .6) { const u = (R() - .5) * (w - 1); g.box(.6, .42, .34, u, h - 1.6 > 2.8 ? 2.8 : 2.74, .2, .03); g.with({ color: '#2a2f40' }, () => g.at(u, (h - 1.6 > 2.8 ? 2.8 : 2.74) + .21, .38, () => g.lathe([[.16, 0], [.15, .02], [0, .02]], 10), 0, 1, Math.PI / 2)); } }); });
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
  if (h > 4.2 && R() < .85) { const z = (R() - .5) * (h - 2.4), x = (R() - .5) * (w - 2); if (R() < .5) { table(yard.sub(x, 0, z), R, hue); yard.sub(x, 0, z).fine((g) => { g.with({ color: '#2b2838' }, () => g.box(.03, 1.9, .03, .0, .6, .0, 0)); for (let i = 0; i < 8; i++) g.with({ color: i % 2 ? '#d9cbb4' : '#b8433f' }, () => g.at(0, 2.2, 0, () => g.mesh([0, .32, 0, Math.cos(i * .785) * .95, 0, Math.sin(i * .785) * .95, Math.cos(i * .785 + .785) * .95, 0, Math.sin(i * .785 + .785) * .95], [0, 1, 0, Math.cos(i * .785 + .4) * .4, .9, Math.sin(i * .785 + .4) * .4, Math.cos(i * .785 + .4) * .4, .9, Math.sin(i * .785 + .4) * .4], [0, 2, 1, 0, 1, 2]))); }); } else streetLamp(yard, x, z, LAMPS[r], 1.6); }
}

/** A tower between two streets that face each other. Both ends are its foot. */
function tower(s: Site, R: ReturnType<typeof rng>, r: number) {
  const w = 2.2, hue = R.pick(HUES[r]); s.solid(w, GAP, w, 0, 0, 0); s.far((g) => g.with({ color: '#574b72', pattern: 3 }, () => g.box(w, GAP, w, 0, 0, 0, 0, false)));
  s.mass((g) => { g.with({ color: '#574b72', pattern: 3 }, () => g.box(w - .04, GAP, w - .04, 0, 0, 0, .1, false)); g.with({ color: '#c9b49c' }, () => { for (const y of [0, 2.5, 7.3, 9.68]) g.box(w + .2, .32, w + .2, 0, y, 0, .06, false); for (const y of [4.1, 5.76]) g.box(w + .12, .14, w + .12, 0, y, 0, .03, false); }); });
  for (let k = 0; k < 4; k++) { const f = s.sub(0, 0, 0, k * Math.PI / 2).sub(0, 0, w / 2 - .02), up = f.sub(0, GAP, 0, 0, 0, Math.PI);
    for (const e of [f, up]) { if (k % 2 === 0) { e.all((g) => g.with({ color: '#ffc27a', glow: 2, pattern: 2, rough: .1 }, () => quad(g, .8, 1.7, 0, .36, .03))); e.mid((g) => { g.with({ color: '#c9b49c' }, () => { for (const q of [-1, 1]) g.box(.12, 1.9, .16, q * .48, .3, .06, .02); g.box(1.3, .12, .5, 0, 2.14, .2, .03); }); neon(g, hue, () => strokes(g, glyph(R), .3, 0, 2.42, .2, .07)); }); e.emit(0, 1.2, .6, '#ffc27a', 1.1, 5); } windowAt(e, R, 0, 2.98, .7, .95, hue, 1, '#c9b49c'); }
    f.mid((g) => { neon(g, '#ffe9c8', () => g.at(0, GAP / 2, .04, () => g.lathe([[0, .03], [.52, .03], [.52, 0]], 22), 0, 1, Math.PI / 2), 1.6); g.with({ color: '#2a2233' }, () => { for (let i = 0; i < 12; i++) g.at(0, GAP / 2, .09, () => g.box(.03, .1, .02, 0, .38, 0, 0), 0, 1, 0, i * Math.PI / 6); g.at(0, GAP / 2, .1, () => { g.box(.04, .34, .02, 0, 0, 0, 0); }, 0, 1, 0, 1.1 + k); g.at(0, GAP / 2, .1, () => g.box(.05, .24, .02, 0, 0, 0, 0), 0, 1, 0, 3.4 + k * 2); }); neon(g, hue, () => g.at(0, GAP / 2, .06, () => g.tube(arc(0, 0, .6, 0, 6.283, 24).map(([a, b]) => V(a, b, 0)), .025, 5)), 5); }); f.emit(0, GAP / 2, .7, '#ffe0b8', 1.2, 6); }
}

/** Things on the esplanade. */
function stall(s: Site, R: ReturnType<typeof rng>, hue: string, a: string) {
  s.thing(1.9, 1, .9, 0, 0, 0); s.mid((g) => { g.with({ color: '#5f4636' }, () => { g.box(1.9, .85, .85, 0, 0, 0, .03); for (const q of [-1, 1]) for (const z of [-1, 1]) g.box(.05, 2, .05, q * .9, 0, z * .42, 0); }); g.with({ color: '#c9a878' }, () => g.box(2, .06, .98, 0, .85, 0, .01)); for (let i = 0; i < 8; i++) g.with({ color: i % 2 ? a : '#e8dcc6', vary: .03 }, () => { for (const z of [-1, 1]) g.at((i - 3.5) * .27, 2.2, 0, () => g.box(.27, .03, .82, 0, -.0, z * .38, 0), 0, 1, z * .35); }); neon(g, hue, () => { for (let i = 0; i < 4; i++) g.at((i - 1.5) * .46, 1.72, .5, () => g.lathe([[.04, 0], [.13, .05], [.16, .15], [.13, .25], [.04, .3]], 10)); }, 2.6); });
  s.fine((g) => { for (let i = 0; i < 14; i++) g.with({ color: R.pick(['#e8733c', '#e2bf4a', '#8bb05a', '#c14f6a', '#efe6d6']), vary: .12, rough: .4 }, () => g.sphere(.075, (i % 7 - 3) * .24, .96, ((i / 7 | 0) - .5) * .34, 8)); g.with({ color: '#4a4f66', rough: .3 }, () => g.at(.5, .91, 0, () => g.lathe([[.18, 0], [.2, .22], [.21, .24]], 14))); }); s.emit(0, 1.7, .75, hue, 1.7, 6); s.emit(0, 1.7, -.75, hue, 1.1, 5);
}
function washing(s: Site, a: THREE.Vector3, b: THREE.Vector3, R: ReturnType<typeof rng>, down = V(0, -1, 0)) {
  const n = 16, sag = a.distanceTo(b) * .05, pts = Array.from({ length: n + 1 }, (_, i) => a.clone().lerp(b, i / n).addScaledVector(down, sag * Math.sin(i / n * Math.PI))); s.mid((g) => g.with({ color: '#b9b2c4' }, () => g.tube(pts, .012, 4)));
  const len = a.distanceTo(b), dir = b.clone().sub(a).normalize(), nn = V().crossVectors(dir, down).normalize(); const cloth = s.p.soft; let t = .5; cloth.mat4(s.M, () => { while (t < len - .9) { const w = .4 + R() * .5, h = .5 + R() * .7, c = R.pick(['#efe4d2', '#d9694f', '#6fa6b8', '#e6bd5e', '#c8c2dc', '#8a5a94', '#efe4d2']), P: number[] = [], NN: number[] = [], I: number[] = [], F: number[] = [], shirt = R() < .4; for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) { const u = (t + i / 4 * w) / len, q = a.clone().lerp(b, u).addScaledVector(down, sag * Math.sin(u * Math.PI) + j / 4 * h), pinch = shirt && j > 1 ? .72 : 1; q.addScaledVector(dir, (i / 4 - .5) * w * (pinch - 1)).addScaledVector(nn, Math.sin(i * 1.6 + t) * .025 * j); P.push(q.x, q.y, q.z); NN.push(nn.x, nn.y, nn.z); F.push(j / 4 * 1.5); } for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const k = j * 5 + i; I.push(k, k + 1, k + 5, k + 1, k + 6, k + 5); } cloth.with({ color: c, rough: .9, vary: .05 }, () => cloth.mesh(P, NN, I, { flex: F })); t += w + .12 + R() * .3; } });
}
/** Line of bulbs or paper lanterns. */
function festoon(s: Site, a: THREE.Vector3, b: THREE.Vector3, R: ReturnType<typeof rng>, cols: string[], paper: boolean) {
  const len = a.distanceTo(b), n = 14, at = (t: number) => a.clone().lerp(b, t).add(V(0, -len * .09 * Math.sin(t * Math.PI), 0)); s.mid((g) => { g.with({ color: '#1b1826' }, () => g.tube(Array.from({ length: n + 1 }, (_, i) => at(i / n)), .012, 4)); const m = Math.floor(len / (paper ? .95 : .42)); for (let i = 1; i < m; i++) { const p = at(i / m), c = cols[i % cols.length]; if (paper) { neon(g, c, () => g.at(p.x, p.y - .42, p.z, () => g.lathe([[.06, 0], [.17, .07], [.21, .19], [.17, .31], [.06, .38]], 12)), 2.4); g.with({ color: '#1b1826' }, () => { g.box(.12, .03, .12, p.x, p.y - .05, p.z, 0); g.box(.12, .03, .12, p.x, p.y - .45, p.z, 0); }); } else neon(g, c, () => g.sphere(.045, p.x, p.y - .07, p.z, 6), 8); } });
  for (const t of [.25, .5, .75]) { const p = at(t); s.emit(p.x, p.y - .3, p.z, cols[(t * 4 | 0) % cols.length], paper ? 1 : .7, 5.5); } void R;
}

const TRAM = { len: 6, w: 1.75, floor: .34 };
function tramGeo(R: ReturnType<typeof rng>, body: string, hue: string) {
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
  neon(g, '#ffd394', () => { for (const x of [-1.9, 0, 1.9]) g.box(.9, .04, .12, x, 2.07, 0, 0); }, 6); neon(g, hue, () => { for (const z of [-1, 1]) g.box(TRAM.len - .2, .03, .02, 0, 2.17, z * (hw + .09), 0); }, 5); return g.build();
}
function tramHull() { const g = new Geo(1), hw = TRAM.w / 2, hl = TRAM.len / 2; g.hull(TRAM.len, .08, TRAM.w, 0, TRAM.floor - .08, 0); for (const z of [-1, 1]) for (const x of [-1, 1]) g.hull(1.9, .85, .1, x * 1.95, TRAM.floor, z * (hw - .04)); for (const q of [-1, 1]) g.hull(.4, 1.6, TRAM.w, q * (hl + .15), .1, 0); return g.collision(); }

/** Brolly: opens to fall slowly, folds to rise. Drifts between the streets and rains a little of its own light. */
function brollyGeo() {
  const g = new Geo(91); g.paint({ color: '#ffffff', vary: 0, collide: false, rough: .5 }); const n = 8, P: number[] = [], NN: number[] = [], I: number[] = [], F: number[] = []; // flex marks how far out on a rib a point lies
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 2; k++) { const b = P.length / 3; for (const [u, v] of [[j, k], [j + 1, k], [j + 1, k + 1], [j, k + 1]]) { const t = u / 4, w = v / 2, a = (i + w) / n * 6.283, dip = 1 - .16 * t * Math.sin(w * Math.PI); P.push(Math.cos(a) * t * .5 * dip, .22 - t * t * .24 - (1 - dip) * .1, Math.sin(a) * t * .5 * dip); const l = Math.hypot(t * .9, 1); NN.push(Math.cos(a) * t * .9 / l, 1 / l, Math.sin(a) * t * .9 / l); F.push(t); } I.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  g.mesh(P, NN, I, { flex: F }); g.with({ color: '#1e1a2b' }, () => { for (let i = 0; i < n; i++) { const a = i / n * 6.283; g.mesh([0, .2, 0, Math.cos(a) * .5, -.04, Math.sin(a) * .5, Math.cos(a + .03) * .5, -.06, Math.sin(a + .03) * .5], [0, -1, 0, 0, -1, 0, 0, -1, 0], [0, 1, 2, 0, 2, 1], { flex: [0, 1, 1] }); } g.tube([V(0, .34, 0), V(0, -.2, 0)], .014, 5); g.at(0, -.36, 0, () => g.lathe([[0, 0], [.05, .03], [.065, .1], [.03, .18], [0, .2]], 9)); for (let i = 0; i < 3; i++) g.tube([V(0, -.32, 0), V(Math.cos(i * 2.1) * .07, -.5, Math.sin(i * 2.1) * .07), V(Math.cos(i * 2.1) * .03, -.72, Math.sin(i * 2.1) * .03)], .008, 4); }); g.with({ color: '#ffd9a0', glow: 6 }, () => { g.sphere(.022, .04, -.24, .045, 6); g.sphere(.022, -.04, -.24, .045, 6); }); return g.build();
}

export function cityWorld(game: Game): World {
  const eu = endlessUniforms(L, { offset: .5, gain: .3, haze: .022, reach: 50 }), scene = new THREE.Scene(), town = new Town(), R = rng(404);
  const ws: WorldShader = {
    uniforms: { ...eu, uBeam: { value: V() }, uBeamUp: { value: V(0, 1, 0) } } as unknown as Record<string, THREE.IUniform>, extraLight: ENDLESS_LIGHT, air: `if (gCut > .5) { float b = abs(fract((vW.x + vW.y + vW.z) * 1.6) - .5) * 2.; col = mix(vec3(.115, .022, .085), vec3(.30, .07, .09), smoothstep(.7, .9, b)); } ${ENDLESS_AIR}`,
    sky: `${ENDLESS}
      vec3 skyBase(vec3 d){ vec3 a = d * d; vec3 c = a.x * mix(vec3(.5, .1, .5), vec3(1., .3, .3), d.x * .5 + .5) + a.y * mix(vec3(.2, .12, .6), vec3(.1, .22, .7), d.y * .5 + .5) + a.z * mix(vec3(.34, .12, .6), vec3(.06, .4, .62), d.z * .5 + .5); return c * .34; }
      vec3 skyColor(vec3 d){ vec3 c = mix(uFogColor, skyBase(d), .55); return uClip.w > 0. ? c : c + airGlow(uEye, d, 42., .5); }`,
  };
  const K = (100 / L).toFixed(4), surface = `
    if (!gl_FrontFacing) gCut = 1.;
    if (uClip.w > 0.) { vec3 q = abs(vW - uClip.xyz); if (max(q.x, max(q.y, q.z)) > uClip.w) discard; }
    { vec3 m = vP / ${K}; vec3 an = abs(vPN); int ax = an.x > an.y ? (an.x > an.z ? 0 : 2) : (an.y > an.z ? 1 : 2);
      vec2 q = ax == 0 ? m.yz : ax == 1 ? m.xz : m.xy; int pt = int(vMat.w + .5);
      if (pt == 1) { // setts, wet
        vec2 c = q * vec2(1.6, 2.4); c.x += .5 * mod(floor(c.y), 2.); vec2 id = mod(floor(c), vec2(64., 96.)), f = fract(c) - .5; float h = hash12(id + 3.); float far = 1. - smoothstep(14., 40., dist);
        float gr = max(smoothstep(.42, .49, abs(f.x)), smoothstep(.4, .48, abs(f.y))); s.albedo *= .72 + .5 * h; s.albedo *= 1. - gr * .6 * far; vec3 t = ax == 0 ? vec3(0., f.x, f.y) : ax == 1 ? vec3(f.x, 0., f.y) : vec3(f.x, f.y, 0.); s.N = normalize(s.N + t * .22 * far * (1. - gr)); s.rough = .38 + .3 * h; }
      else if (pt == 2) { // rooms behind glass
        vec3 rd = -V; float S = 3.2; vec3 c = floor(m / S), tt; for (int i = 0; i < 3; i++) { float b = (c[i] + (rd[i] > 0. ? 1. : 0.)) * S; tt[i] = (b - m[i]) / (abs(rd[i]) < 1e-4 ? 1e-4 : rd[i]); } tt[ax] = 1.7 / max(abs(rd[ax]), .05); float t = min(tt.x, min(tt.y, tt.z)); vec3 h = m + rd * t, l = (c + .5) * S - s.N * 0.; l[ax] = m[ax] - s.N[ax] * .8; float d = length(h - l); bool back = t == tt[ax];
        vec2 w = ax == 0 ? h.yz : ax == 1 ? h.xz : h.xy; float sh = back ? .55 + .45 * step(.16, fract(w.y * 1.55)) : .8; float it = back ? step(.45, hash12(mod(floor(w * vec2(4.7, 1.55)), vec2(188., 62.)))) * .4 : 0.; float lum = (1.15 / (.5 + d * d * .55)) * sh * (1. - it);
        s.emissive = vCol * vMat.y * (.14 + lum * .92); s.albedo = vec3(.02); s.rough = .06; s.hatch *= .35; }
      else if (pt == 3) { // rendered brick
        vec2 c = q * vec2(3., 6.); c.x += .5 * mod(floor(c.y), 2.); vec2 f = abs(fract(c) - .5); float h = hash12(mod(floor(c), vec2(120., 240.)) + 9.), far = 1. - smoothstep(9., 24., dist), bare = smoothstep(.5, .6, texture(uNoise, vP * .05).r + (h - .5) * .12); s.albedo *= 1. + (h - .5) * .24 * far * bare; s.albedo *= 1. - max(smoothstep(.44, .49, f.x), smoothstep(.42, .48, f.y)) * .4 * far * bare; s.rough = .62 - .25 * texture(uNoise, vP * .02).b; }
    }`;
  const VSCALE = `vP = p * ${K}; vSeed = 0.;`, SWAY = `{ vec3 wq = (M * vec4(p, 1.)).xyz * ${(Math.PI * 2 / L).toFixed(6)}; p += aMat.z * vec3(sin(uTime * 1.7 + wq.x * 4. + wq.y * 3.), .4 * sin(uTime * 2.3 + wq.z * 6.), cos(uTime * 1.4 + wq.z * 4. + wq.x * 2.)) * .06; }`;
  const stone = inkMaterial(ws, { vertex: VSCALE, surface, castShadow: false }), soft = inkMaterial(ws, { side: THREE.DoubleSide, vertex: SWAY + VSCALE, translucency: .7, grain: .3, hatch: .5, castShadow: false, surface: 'if (uClip.w > 0.) { vec3 q = abs(vW - uClip.xyz); if (max(q.x, max(q.y, q.z)) > uClip.w) discard; }' });

  // ---- building the cell --------------------------------------------------------------------------
  const parts: Parts[] = Array.from({ length: 24 }, (_, i) => { const mk = (s: number) => { const g = new Geo(s); g.paint({ color: '#6d6580', rough: .6, vary: .05, collide: false }); return g; }; return { far: mk(i + 91), soft: mk(i + 121), mass: mk(i + 1), mid: mk(i + 31), fine: mk(i + 61) }; });
  const F = Array.from({ length: 3 }, (_, r) => Array.from({ length: 4 }, (_, k) => frame(r, k))), film: { M: THREE.Matrix4; w: number; d: number }[] = []; 
  const site = (r: number, k: number, x: number) => new Site(F[r][k], parts[(r * 4 + k) * 2 + (mod(x + HALF, L) >= HALF ? 1 : 0)], town);
  const mate = (r: number, k: number, x: number, z: number) => { // the street overhead, and this spot in its coordinates
    const p = V(x, GAP, z).applyMatrix4(F[r][k]), up = V(0, 1, 0).transformDirection(F[r][k]); for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) { if (a === r) continue; const u2 = V(0, 1, 0).transformDirection(F[a][b]); if (u2.dot(up) > -.9) continue; const q = p.clone().applyMatrix4(F[a][b].clone().invert()); q.x -= L * Math.round(q.x / L); q.z -= L * Math.round(q.z / L); q.y -= L * Math.round(q.y / L); if (Math.abs(q.y) < .01 && Math.abs(q.z) <= CORE + .01) return { r: a, k: b, x: q.x, z: q.z }; } return null; };
  const roofs: { r: number; k: number; x: number; w: number; h: number }[] = [], done = new Set<string>(), towers: { r: number; k: number; x: number }[] = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) for (const sx of [-1, 1]) { const x = crossing(k) + sx * 3.75, m = mate(r, k, x, 3.75); if (!m || Math.abs(m.z - 3.75) > .01) continue; const key = [`${r}${k}`, `${m.r}${m.k}`].sort().join(); towers.push({ r, k, x: mod(x + HALF, L) - HALF }); if (done.has(key)) continue; done.add(key); tower(site(r, k, x).sub(x, 0, 3.75), R, r); }

  for (let r = 0; r < 3; r++) { const m = new Site(F[r][0].clone().multiply(new THREE.Matrix4().makeTranslation(0, -CORE, 0)), parts[r * 8], town); m.solid(L, CORE * 2, CORE * 2, 0, -CORE, 0); }
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) {
    const xc = crossing(k), hues = HUES[r], tw = towers.find((t) => t.r === r && t.k === k)!, near = (x: number) => Math.abs(mod(x - xc + HALF, L) - HALF), tracks = k % 2 === 0;
    for (const h of [-1, 1]) { const s = site(r, k, h * 5).sub(h * HALF / 2, 0, 0); // paving
      s.all((g) => g.with({ color: tracks ? '#4a4d68' : '#5a5270', pattern: 1, rough: .5 }, () => g.mesh([-10, 0, -CORE, 10, 0, -CORE, 10, 0, CORE, -10, 0, CORE], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 2, 1, 0, 3, 2])));
      s.mass((g) => { g.with({ color: '#7a728e', pattern: 1 }, () => g.box(HALF, .1, 1.5, 0, 0, FRONT + .75, .03, false)); g.hull(HALF, .1, 1.5, 0, 0, FRONT + .75); });
      if (tracks) s.mid((g) => { g.with({ color: '#b9c0d4', rough: .16 }, () => { for (const z of [-.5, .5]) g.box(HALF, .035, .07, 0, 0, TRACK + z, 0); }); g.with({ color: '#23222f' }, () => { for (const z of [-.42, .42]) g.box(HALF, .012, .08, 0, 0, TRACK + z, 0); }); }); 
      if (tracks) s.mid((g) => g.with({ color: '#15131f' }, () => { g.box(HALF, .022, .022, 0, 4.2, TRACK, 0); for (const x of [-6.6, 0, 6.6]) g.box(.018, .018, 6.4, x, 4.32, 1.2, 0); }));
      film.push({ M: s.M.clone(), w: HALF, d: CORE - FRONT });
    }
    // the row: plots of uneven width, now and then an alley, low where another street passes overhead
    let x = -HALF + .3; const plots: { x: number; w: number }[] = []; const endX = HALF + .3; while (x < endX - .01) { let w = 3.6 + R() * 2.9; if (endX - x - w < 3.4) w = endX - x; if (w > 7.2) w /= 2; plots.push({ x: x + w / 2, w }); x += w; if (R() < .34 && endX - x > 6) x += 1.7; }
    plots.forEach((p, i) => { const d = Math.max(0, near(p.x) - p.w / 2), roof = d < 6.4 ? 4.4 : 8.6, h = Math.min(roof, d < 6.4 ? 3.3 + R() * 1.1 : 4.9 + R() * 3.7); roofs.push({ r, k, x: p.x, w: p.w, h }); const s = site(r, k, p.x).sub(p.x, 0, FRONT); house(s, R, p.w, h, r, { shop: R() < (tracks ? .78 : .5), sign: R() < .7 }); film.push({ M: s.sub(0, h / 2, -ROW, Math.PI, Math.PI / 2).M, w: p.w, d: h });
      const nx = plots[i + 1]; if (nx && nx.x - nx.w / 2 - (p.x + p.w / 2) > 1) { const ax = p.x + p.w / 2 + .85, al = site(r, k, ax).sub(ax, 0, FRONT - 1.4); al.mid((g) => { neon(g, R.pick(hues), () => g.at(0, 2.6, 1.3, () => strokes(g, R.pick(PICT), .7, 0, 0, 0, .04)), 5); g.with({ color: '#574c60' }, () => { g.box(.5, .62, .5, -.45, 0, -.6, .04); g.at(.4, 0, -.9, () => g.lathe([[.22, 0], [.24, .6], [.26, .64], [0, .74]], 12)); }); }); al.emit(0, 2.2, .8, R.pick(hues), 1.4, 6); town.steam.push({ p: al.world(0, .1, .2), up: V(0, 1, 0).transformDirection(al.M), s: 1 }); washing(al, V(-.85, 3 + R(), .4), V(.85, 3.1 + R(), .4), R); } });
    // esplanade
    const street = (x: number) => site(r, k, mod(x + HALF, L) - HALF), free = (x: number) => Math.abs(mod(x - tw.x + HALF, L) - HALF);
    for (let i = 0; i < 5; i++) { const x = -HALF + (i + .5) * 8 + (R() - .5); if (free(x) < 2) continue; streetLamp(street(x), x, 2.75, LAMPS[r], 1.9); }
    for (let i = 0; i < 6; i++) { const x = -HALF + 1.2 + i * 6.7 + R() * 1.6; if (free(x) < 2.5 || (r === 0 && k === 0 && x < -9)) continue; const s = street(x).sub(x, 0, 3.95), q = (i + r * 2 + k) % 6;
      if (q === 0 || (!tracks && q === 3)) stall(s, R, R.pick(hues), R.pick(['#b8433f', '#2f6f7f', '#c98a35', '#6d4a94']));
      else if (q === 1) { s.mid((g) => { g.with({ color: '#6c6380' }, () => g.lathe([[.62, 0], [.66, .3], [.72, .34], [.72, .42], [.54, .42], [.52, .34], [0, .34]], 16)); }); s.thing(1.1, .45, 1.1, 0, 0, 0); s.p.mid.mat4(s.M, () => s.p.soft.mat4(s.M, () => s.p.mid.at(0, .3, 0, () => s.p.soft.at(0, .3, 0, () => tree(s.p.mid, s.p.soft, { h: 3.4, r: .12, seed: 40 + i + r * 7 + k * 3, depth: 3, density: .5, leafSize: .27, bark: '#4a3b48', leaf: r === 0 ? ['#e0578a', '#f08aa6', '#c94277'] : r === 1 ? ['#5fc9a8', '#8fdcae', '#3fa08c'] : ['#a884ff', '#d0a0ff', '#7f62d8'] }))))); }
      else if (q === 2) { table(s.sub(-.7, 0, 0), R, R.pick(hues)); table(s.sub(.9, 0, .2), R, R.pick(hues)); }
      else if (q === 3) { s.thing(1, 1.8, .6, 0, 0, 0); const c = R.pick(hues); s.mid((g) => { g.with({ color: '#3a4664', rough: .3 }, () => g.box(.95, 1.75, .55, 0, 0, 0, .05)); for (const z of [-1, 1]) g.at(0, 0, z * .285, () => { neon(g, c, () => { for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) if (R() < .8) g.at((b - 1.5) * .19, .72 + a * .3, 0, () => g.lathe([[.045, 0], [.05, .13], [.03, .17], [.03, .2]], 7)); g.box(.8, .16, .02, 0, 1.53, 0, 0); }, 2.4); }, z < 0 ? Math.PI : 0); }); s.emit(0, 1.1, -.6, c, 1.2, 5); }
      else if (q === 4) s.mid((g) => { g.with({ color: '#7d5a44' }, () => { g.box(1.7, .07, .42, 0, .42, 0, .02); g.box(1.7, .36, .06, 0, .52, .2, .02); }); g.with({ color: '#2a2c40' }, () => { for (const a of [-.7, .7]) g.box(.07, .45, .4, a, 0, 0, .01); }); });
      else { town.steam.push({ p: s.world(0, .05, 0), up: V(0, 1, 0).transformDirection(s.M), s: 1.5 }); s.mid((g) => { g.with({ color: '#23222f' }, () => g.box(1.1, .03, .7, 0, 0, 0, 0)); g.with({ color: '#6a7088' }, () => { for (let a = 0; a < 7; a++) g.box(.04, .045, .7, (a - 3) * .16, 0, 0, 0); }); }); s.emit(0, .3, 0, NEON.amber, .5, 3); } }
    for (let i = 0; i < 4; i++) { const x = -HALF + 3 + i * 10.3 + R() * 2; const s = street(x); if (free(x) < 2 || near(x) < 4 && R() < .5) continue; if (tracks ? i % 2 : i % 2 === 0) festoon(s, V(x, 4.1, FRONT + .1), V(x + 1.5, 2.6, 4.7), R, hues.slice(0, 3), !tracks || i > 1); else if (r === 1 || !tracks) washing(s, V(x, 3.6, FRONT + .1), V(x + .6, 3.2, 4.8), R); }
  }
  // two lines of washing between streets that hang from each other: each half has its own down
  for (const [r, k] of [[0, 0], [1, 0], [2, 2]]) { const x = crossing(k) - 1.8, s = site(r, k, x); washing(s, V(x, 5.6, 4.6), V(x + 3.6, 5.6, 4.6), R); washing(s, V(x, 5.9, 4.9), V(x + 3.6, 5.9, 4.9), R, V(0, 1, 0)); }

  // ---- a springboard, over a drop with nothing in it but the street itself ---------------------------
  const board = roofs.filter((q) => q.r === 0 && q.k === 1 && Math.abs(q.x) > 9.5 && Math.abs(q.x) < 16).sort((a, b) => b.h - a.h)[0], boardAt = V(board.x, 0, CORE + board.h);
  { const s = site(0, 1, board.x), q = new Site(F[0][0], s.p, town).sub(boardAt.x, 0, boardAt.z); q.mass((g) => { g.with({ color: '#b98a5a', vary: .06, rough: .5 }, () => { for (let i = 0; i < 3; i++) g.box(.3, .1, 3.6, (i - 1) * .32, 0, .3, .02, false); }); g.hull(1, .1, 3.6, 0, 0, .3); }); q.mid((g) => { g.with({ color: '#c94f3a' }, () => { for (let i = 0; i < 3; i++) g.box(1, .012, .16, 0, .1, 1.9 - i * .5, 0); }); g.with({ color: '#2a2c40' }, () => { for (const x of [-.7, .7]) { g.box(.07, 1.1, .07, x, 0, -.2, 0); g.box(.05, .05, 1.6, x, 1.05, -.9, 0); g.box(.07, 1.1, .07, x, 0, -1.6, 0); } g.box(.08, 2.6, .08, 1.15, 0, -.9, 0); g.box(.1, .9, .7, 1.15, 2.1, -.9, .02); }); neon(g, NEON.mint, () => { for (const z of [-1, 1]) g.at(1.15 + z * .07, 2.55, -.9, () => strokes(g, [[[0, .34], [0, -.3]], [[-.2, -.1], [0, -.34], [.2, -.1]], arc(0, .1, .2, .6, 2.5, 6)], 1, 0, 0, 0, .045), z * Math.PI / 2); g.box(.9, .03, .05, 0, .06, 2.12, 0); }, 6); }); q.emit(1.3, 2.5, -.6, NEON.mint, 1.6, 6); }

  // ---- the lamp that shines the other way ----------------------------------------------------------
  const lx = [-1, 1].map((q) => q * 3.75).find((x) => { const m = mate(0, 0, x, -.75); return m && Math.abs(m.z - 3.75) < .1; })!, lampSite = site(0, 0, lx).sub(lx, .1, -.72), pool = mate(0, 0, lx, -.72)!, poolM = F[pool.r][pool.k];
  lampSite.mid((g) => { g.with({ color: '#23263a' }, () => g.lathe([[.26, 0], [.26, .1], [.1, .2], [.05, .5], [.045, 2.3], [.1, 2.4], [.34, 2.62], [.36, 2.72]], 14)); neon(g, '#fff2d0', () => g.at(0, 2.56, 0, () => g.lathe([[0, 0], [.2, .05], [.3, .14], [0, .16]], 16)), 9); });
  const poolSite = new Site(poolM, parts[(pool.r * 4 + pool.k) * 2 + (pool.x >= 0 ? 1 : 0)], town).sub(pool.x, 0, pool.z); for (let i = 0; i < 5; i++) poolSite.emit(Math.cos(i * 1.257) * .9, .9, Math.sin(i * 1.257) * .9, '#ffedc4', 2.6, 4.5);
  const lampAt = lampSite.world(0, 0, 0), poolAt = poolSite.world(0, 0, 0), beamUp = V(0, 1, 0);
  const cone = (() => { const n = 40, P: number[] = [], NN: number[] = [], I: number[] = []; for (let i = 0; i <= n; i++) { const a = i / n * 6.283; for (const [r, y] of [[.3, 2.7], [1.75, GAP - .1]]) { P.push(Math.cos(a) * r, y, Math.sin(a) * r); NN.push(Math.cos(a), -.2, Math.sin(a)); } if (i < n) { const b = i * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(NN), 3)); g.setIndex(I); return g.applyMatrix4(lampSite.M); })();

  // ---- light, then meshes --------------------------------------------------------------------------
  const glow = bakeGlow(L, N, (x, y, z) => town.grid[(x / CELL | 0) + ((y / CELL | 0) + (z / CELL | 0) * N) * N] === 1, town.lights, { bounce: .6, rounds: 14 }); eu.uGlow.value = glow.fluence; eu.uToward.value = glow.toward; eu.uSource.value = glow.source;
  const many = lattice(L, 3), near27 = lattice(L, 2), lattice1 = lattice(L, 1), around: THREE.InstancedMesh[] = [], centre = V(NaN), cells: Cells[] = [], cellsOf = (ps: ConstructorParameters<typeof Cells>[0], ts = many) => { const box = new THREE.Box3(); ps.forEach((p) => { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!); }); const s = box.getBoundingSphere(new THREE.Sphere()), c = new Cells(ps, ts, s.radius, s.center); cells.push(c); c.addTo(scene); return c; };
  const levels: { m: THREE.InstancedMesh; near: [number, number]; cut: [number, number] }[] = [];
  for (const p of parts) { const c = cellsOf([{ geometry: p.far.build(), material: stone, minDist: 34 }, { geometry: p.mass.build(), material: stone, maxDist: 34 }, { geometry: p.mid.build(), material: stone, maxDist: 24 }, { geometry: p.fine.build(), material: stone, maxDist: 6 }, { geometry: p.soft.build(), material: soft, maxDist: 16 }]); c.meshes.forEach((m, i) => levels.push({ m, near: [[34, 1e9], [-1e9, 34], [-1e9, 24], [-1e9, 6], [-1e9, 16]][i] as [number, number], cut: [[1e8, 1e9], [-1e9, 1e9], [-1e9, 1e9], [-1e9, -1e8], [-1e9, 1e9]][i] as [number, number] })); }
  const fg = (() => { const P: number[] = [], NN: number[] = [], v = V(); for (const f of film) for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) { const strip = f.d === CORE - FRONT; v.set(a * f.w / 2, strip ? .012 : .006, strip ? (b < 0 ? FRONT + 1.5 : CORE) : b * f.d / 2).applyMatrix4(f.M); P.push(v.x, v.y, v.z); v.set(0, 1, 0).transformDirection(f.M); NN.push(v.x, v.y, v.z); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(NN), 3)); return g; })();
  const wet = wetMaterial(ws, game.pipe, { strength: 1.15,
    mask: `if (uClip.w > 0.) { vec3 q = abs(vW - uClip.xyz); if (max(q.x, max(q.y, q.z)) > uClip.w) discard; } vec3 an = abs(G); vec2 fq = an.x > .5 ? vP.yz : an.y > .5 ? vP.xz : vP.xy; vec3 hp = vP * ${K}; float nn = texture(uNoise, hp * .03).r * .7 + texture(uNoise, hp * .11).r * .3; float pud = smoothstep(.5, .56, nn); wet = mix(.3, 1., pud);`,
    ripple: `{ float fade = 1. - smoothstep(6., 22., dist); vec2 rn = vec2(0.); if (fade > 0.) for (int i = 0; i < 2; i++) { vec2 c = fq * 2. + float(i) * vec2(.5, .5), id = mod(floor(c), 80.); vec2 h = vec2(hash12(id + float(i) * 17.), hash12(id + 41. + float(i) * 9.)); float t = fract(uTime * (.9 + h.x * .5) + h.y); vec2 f = fract(c) - .5 - (h - .5) * .4; float r = length(f), w = (r - t * .42) * 26.; rn += f / (r + 1e-3) * sin(w) * exp(-w * w * .12) * (1. - t) * .3; } rn *= fade * pud; rn += (vec2(texture(uNoise, hp * .37 + uTime * .02).r, texture(uNoise, hp * .37 - uTime * .02 + .5).r) - .5) * mix(.32, .05, pud); vec3 t1 = an.x > .5 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), t2 = an.z > .5 ? vec3(0., 1., 0.) : vec3(0., 0., 1.); N += t1 * rn.x + t2 * rn.y; }` });
  const filmMesh = onClear(new THREE.InstancedMesh(fg, wet, 27)); filmMesh.frustumCulled = false; around.push(filmMesh); scene.add(filmMesh);

  // ---- trams ---------------------------------------------------------------------------------------
  const col = new TorusCollider((() => { const all: number[] = []; for (const p of parts) for (const v of p.mass.cpos) all.push(v); return new Float32Array(all); })(), L);
  interface Tram { r: number; k: number; dir: number; s: number; v: number; wait: number; stop: number; body: Body; m: THREE.Matrix4[]; lamp: Lamp; bell: number }
  const trams: Tram[] = [[0, 0, 1, -7], [2, 2, 1, 6], [1, 0, -1, 12], [0, 2, -1, 3], [2, 0, 1, -14], [1, 2, 1, 2]].map(([r, k, dir, s], i) => {
    const geo = tramGeo(rng(60 + i), ['#a8342f', '#2f6f7f', '#c08a34', '#5a4690', '#3f7f62', '#a84a6a'][i], HUES[r][i % 4]), m = near27.map((x) => x.clone()), c = new Cells([{ geometry: geo, material: stone, maxDist: 90 }], m, 4.2, V(0, 1.6, 0)); cells.push(c); c.addTo(scene); return { r, k, dir, s, v: 0, wait: i ? 2 + i : 9, stop: s, body: col.add(tramHull()), m, lamp: { p: V(), r: 7, c: new THREE.Color('#ffd394').multiplyScalar(2.2) }, bell: 0 }; });
  const tramM = (t: Tram, s: number, out: THREE.Matrix4) => out.copy(F[t.r][t.k]).multiply(TM.makeTranslation(s, 0, TRACK)), TM = new THREE.Matrix4(), M1 = new THREE.Matrix4();
  trams.forEach((t) => t.body.jump(tramM(t, t.s, M1)));
  const inTram = (p: THREE.Vector3) => trams.some((t) => { const q = fold(p, V().setFromMatrixPosition(t.body.matrix), L).applyMatrix4(t.body.inverse); return Math.abs(q.x) < 3.6 && Math.abs(q.z) < 1.1 && q.y > -.1 && q.y < 3; });
  let nudge = 0; const SX = V(), SY = V();
  const climb = (_n: THREE.Vector3, p: THREE.Vector3) => { for (const b of town.things) { const c = b.getCenter(TV); if (b.containsPoint(fold(p, c, L, TV2))) return false; } return !inTram(p); }, TV = V(), TV2 = V();

  // ---- weather and company ---------------------------------------------------------------------------
  const rainN = 2600, rain = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const uFall = { value: V(0, 1, 0) }; const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, ...ws.uniforms, uFall },
      vertexShader: `${COMMON_VERT}${ws.sky} uniform vec3 uFall; out vec3 vC; out float vA; void main(){ float i = float(gl_InstanceID); vec3 r = vec3(hash11(i + .5), hash11(i * 1.7 + 9.), hash11(i * 2.3 + 31.)); float B = 20.; vec3 c = r * B - uFall * uTime * (11. + r.x * 5.); c -= uEye; c -= B * floor(c / B + .5); c += uEye; vec3 e = normalize(uEye - c), sd = normalize(cross(uFall, e)); vec3 w = c + sd * position.x * .0035 + uFall * position.y * .5; vA = smoothstep(2., 4.5, distance(c, uEye)) * smoothstep(10., 7., distance(c, uEye)); vC = texture(uGlow, c * uCell.x).rgb * .5 + .03; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `precision highp float; in vec3 vC; in float vA; layout(location=0) out vec4 o; void main(){ o = vec4(vC * vA * .6, 1.); }` }); const o = onClear(new THREE.InstancedMesh(g, m, rainN)); o.frustumCulled = false; scene.add(o); return { o, uFall }; })();
  const steam = (() => { const per = 9, n = town.steam.length * per, g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4), u = new Float32Array(n * 4); town.steam.forEach((s, i) => { for (let j = 0; j < per; j++) { a.set([s.p.x, s.p.y, s.p.z, s.s], (i * per + j) * 4); u.set([s.up.x, s.up.y, s.up.z, (j + (i * .37 % 1)) / per], (i * per + j) * 4); } }); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aUp', new THREE.InstancedBufferAttribute(u, 4)); g.instanceCount = n; const pu = game.pipe.passUniforms;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, ...ws.uniforms, tDepth: pu.tDepth, uNearFar: pu.uNearFar },
      vertexShader: `${COMMON_VERT}${ws.sky} in vec4 aAt; in vec4 aUp; out vec2 vQ; out vec3 vC; out float vA; out float vZ; out float vS; void main(){ float t = fract(uTime * .16 + aUp.w); vec3 p = aAt.xyz; p += home(p - uEye) + uEye - p; float h = hash11(aUp.w * 91. + aAt.x); vec3 sd = normalize(cross(aUp.xyz, vec3(.31, .77, .55))); vec3 c = p + aUp.xyz * t * 2.9 * aAt.w + sd * sin(t * 5. + h * 6.) * .28 * t; float d = distance(c, uEye), R = (.2 + t * .95) * aAt.w; vec3 e = normalize(uEye - c), x = normalize(cross(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), e)), y = cross(e, x); vec3 w = c + (x * position.x + y * position.y) * R; vQ = position.xy; vA = smoothstep(0., .15, t) * smoothstep(1., .45, t) * smoothstep(19., 13., d) * smoothstep(1.5, 5.5, d); vC = texture(uGlow, c * uCell.x).rgb; vC /= 1. + luma(vC) * 1.6; vS = h + t * .3; vec4 v = viewMatrix * vec4(w, 1.); vZ = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `${COMMON_VERT}${ws.sky} uniform sampler2D tDepth; uniform vec2 uNearFar; in vec2 vQ; in vec3 vC; in float vA, vZ, vS; layout(location=0) out vec4 o; void main(){ float r = length(vQ); float n = texture(uNoise, vec3(vQ * .16 + vS, vS * 1.7)).r; float a = smoothstep(1., .1, r + (n - .5) * 1.3) * vA; float z = texture(tDepth, gl_FragCoord.xy / vec2(textureSize(tDepth, 0))).r * 2. - 1.; z = 2. * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); a *= sat((z - vZ) * 1.6); a *= .26; o = vec4((vC * .6 + uFogColor * .4) * a, a); }` }); const o = onClear(new THREE.Mesh(g, m)); o.frustumCulled = false; scene.add(o); return o; })(); void steam;
  { const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, ...ws.uniforms }, vertexShader: `${COMMON_VERT} out vec3 vW, vN, vL; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vL = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${COMMON_VERT}${ws.sky} in vec3 vW, vN, vL; layout(location=0) out vec4 o; void main(){ vec3 V = normalize(uEye - vW); if (uClip.w > 0.) { vec3 q = abs(vW - uClip.xyz); if (max(q.x, max(q.y, q.z)) > uClip.w) discard; } float h = (vL.y - ${(lampAt.y).toFixed(3)}) / ${GAP.toFixed(1)}; float e = pow(abs(dot(V, normalize(vN))), 2.2); float n = texture(uNoise, vL * .125 - vec3(0., uTime * .09, 0.)).r; o = vec4(vec3(1., .82, .5) * e * (.35 + 1.3 * n * n) * .30 * mix(1., .35, h) * smoothstep(1.5, 13., distance(uEye, vW)) * exp(-distance(uEye, vW) * uFog.x), 1.); }` }), o = onClear(new THREE.InstancedMesh(cone, m, 27)); around.push(o); o.frustumCulled = false; scene.add(o); }
  { // sparks that fall away from the ground
    const g = new Geo(3); g.paint({ color: '#fff0c8', vary: 0, collide: false }); g.buffer(new THREE.OctahedronGeometry(.028, 0), false); const c = lampAt; const m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { solid: true, hatch: 0, grain: 0, castShadow: false, vertex: `{ float i = float(gl_InstanceID), t = fract(uTime * (.1 + hash11(i) * .08) + hash11(i + 7.)), a = hash11(i + 3.) * 6.283 + t * 2.; float r = (.25 + t * 1.3) * sqrt(hash11(i + 5.)); vec3 b = vec3(${c.x.toFixed(3)}, ${c.y.toFixed(3)}, ${c.z.toFixed(3)}); vec3 q = b + vec3(cos(a) * r, 2.7 + t * t * ${(GAP - 2.9).toFixed(2)}, sin(a) * r); q -= ${L.toFixed(1)} * floor((q - uEye) / ${L.toFixed(1)} + .5); p = p * smoothstep(0., .1, t) * smoothstep(1., .94, t) + q; }`, finish: 'col = s.albedo * 5.;' }), 60); for (let i = 0; i < 60; i++) m.setMatrixAt(i, new THREE.Matrix4()); m.frustumCulled = false; scene.add(m); }

  // brollies
  const BN = 16, bro = Array.from({ length: BN }, () => ({ p: V(R() * L, R() * L, R() * L), v: V(), up: V(0, 1, 0), ph: R() * 9 })), broMesh = new THREE.InstancedMesh(brollyGeo(), inkMaterial(ws, { side: THREE.DoubleSide, solid: true, grain: .1, translucency: .9, castShadow: false, vertex: 'vSeed = 0.; { float k = .5 + .5 * sin(uTime * 1.5 + instanceMatrix[0][3] * 1.); }', surface: 'if (vMat.y < .1 && vP.y > -.15) s.emissive += vCol * .5 * (1. - smoothstep(0., .5, length(vP.xz)));' }), BN * 125); broMesh.frustumCulled = false; scene.add(broMesh); { const c = ['#ff8a8a', '#ffd07a', '#8fe8d0', '#c9a8ff'].map((x) => new THREE.Color(x)); for (let i = 0; i < BN * 125; i++) broMesh.setColorAt(i, c[0]); (broMesh as any).cols = c; }
  const stilts = [[0, 0, -10, 4.2], [1, 0, 6, 3.6], [0, 1, 3, 3.5]].map(([r, k, x, z], i) => { const M = F[r][k], p = V(x, 0, z).applyMatrix4(M), w = new Wickstilt(ws, p, [1, .8, .9][i], ['#3f6f86', '#8a4a6a', '#8a6a3a'][i], 5 + i * 9); w.up.set(0, 1, 0).transformDirection(M); return { w, home: p.clone(), echo: null as Echo | null }; });
  const ground: Ground = (p, up) => { const h = col.cast(p.clone().addScaledVector(up, 1), up.clone().negate(), 2.4); return h && h.n.dot(up) > .6 && !inTram(h.p) ? { p: h.p, up: h.n } : null; };

  // ---- places to find --------------------------------------------------------------------------------
  const pt = (r: number, k: number, x: number, y: number, z: number, u: 'floor' | 'front' | 'back' = 'floor') => ({ p: V(x, y, z).applyMatrix4(F[r][k]), up: (u === 'floor' ? V(0, 1, 0) : u === 'front' ? V(0, 0, 1) : V(0, 0, -1)).transformDirection(F[r][k]) });
  const tesserae = [pt(0, 0, 2, 0, 2.6), pt(0, 1, -6, 0, 1), pt(0, 2, 10, 0, 1.4), pt(0, 3, 4, 0, 1), pt(1, 0, -8, 0, 1.3), pt(1, 1, 5, 0, 2), pt(1, 2, 12, 0, 1.3), pt(1, 3, -3, 0, 1), pt(2, 0, 9, 0, 1.3), pt(2, 1, -7, 0, 1), pt(2, 2, -12, 0, 1.3), pt(2, 3, 2, 0, 1)];
  const lamps: Lamp[] = [...trams.map((t) => t.lamp), ...stilts.map((s) => s.w.lamp)], torus = new Torus(L), cam = { ...CAM, start: 6.6, from: 13, max: 70, pitch: .24, minPitch: -.6, focus: V(), focusFrom: 24, focusTo: 60, fov: 52 };
  let echo: Echo | null = null, tiles: THREE.InstancedMesh[] = [], echoOf: unknown = null;

  // ---- a walk through all of it ----------------------------------------------------------------------
  type Steer = Exclude<Leg, THREE.Vector3>;
  const way = guide(L, F, towers, GAP), goal = (i: number, r: number, k: number, x: number, z: number): Leg => { const l = way.to(r, k, x, z, .3) as Steer; return (g, dt) => (g.save.tiles.city ?? []).includes(i) ? null : l(g, dt); };
  /** Stand beside the tram until it is there, get on, and stay until it has brought its passenger back. */
  const rideTram = (t: Tram): Leg => { const inside = V(), go = toward((g) => t.wait > .8 || g.walker.body === t.body ? g.walker.pos.clone().sub(inside.setY(0).transformDirection(t.body.matrix).multiplyScalar(3)) : fold(way.at(t.r, t.k, t.stop, 3.2), g.walker.pos, L), 0) as Steer; return (g, dt) => { const w = g.walker; if (g.got('tram')) return null; fold(w.pos, inside.setFromMatrixPosition(t.body.matrix), L, inside).applyMatrix4(t.body.inverse); return w.body === t.body && Math.hypot(inside.x, inside.z) < .4 || !w.body && t.wait <= .8 && Math.abs(inside.z) < 2 ? {} : go(g, dt); }; };
  const boardP = boardAt.clone().applyMatrix4(F[0][0]);
  const leapOff = (): Leg => { let gone = false; const z = AX[(0 + 2) % 3]; return (g) => { const w = g.walker, d = fold(boardP, w.pos, L).sub(w.pos); if (gone && w.grounded) return null; if (gone) return w.airTime < .45 ? { wish: z } : {}; if (d.clone().negate().dot(z) > 1.2 && Math.abs(d.x) < .6) { gone = true; return { wish: z, jump: true }; } return { wish: Math.abs(d.x) > .3 ? d.clone().setZ(Math.min(0, d.z + 2.6)).normalize() : z }; }; };
  const along = (r: number, dir: number, until: (g: Game) => boolean): Leg => (g) => until(g) ? null : { wish: AX[r].clone().multiplyScalar(dir) };
  /** Let a tram go by before stepping onto the rails. */
  const mind = (l: Steer): Leg => (g, dt) => { const p = l(g, dt), w = g.walker; if (!p?.wish || w.body) return p; return trams.some((t) => { const q = fold(w.pos, V().setFromMatrixPosition(t.body.matrix), L).applyMatrix4(t.body.inverse), h = p.wish!.clone().transformDirection(t.body.inverse); return t.v > .5 && Math.abs(q.y) < .8 && q.x * t.dir > -3.6 && q.x * t.dir < 9 && Math.abs(q.z) > .9 && Math.abs(q.z) < 2 && h.z * q.z < -.2 * Math.abs(q.z); }) ? {} : p; };
  const T = [[0, 0, 2, 2.6], [0, 1, -6, 1], [0, 2, 10, 1.4], [0, 3, 4, 1], [1, 0, -8, 1.3], [1, 1, 5, 2], [1, 2, 12, 1.3], [1, 3, -3, 1], [2, 0, 9, 1.3], [2, 1, -7, 1], [2, 2, -12, 1.3], [2, 3, 2, 1]];
  const pick = (i: number) => goal(i, T[i][0], T[i][1], T[i][2], T[i][3]);
  const route: Leg[] = ([rideTram(trams[0]), way.to(0, 0, -5, -1.25, .25), along(0, 1, (g) => g.got('return')), pick(0), way.to(0, 0, lx, -.9, 1.5), way.to(0, 0, boardAt.x, 4), leapOff(), toward((g) => way.under(g.walker) ? null : fold(way.at(0, 0, boardAt.x, 4.5), g.walker.pos, L), 0), way.to(0, 0, -7, 3), pick(1), way.to(0, 2, -6, -1), way.to(0, 3, -6, 1), way.to(0, 0, -1, -1), way.to(0, 1, -3, 0), pick(2), pick(3), pick(4), pick(5), pick(6), pick(7), pick(8), pick(9), pick(10), pick(11), way.to(pool.r, pool.k, pool.x, pool.z, .8)] as Leg[]).map((l) => watching(mind(l as Steer)));
  // what the walker has been through
  const far = V(), start = V(), dir0 = V(), up0 = V(), off = V(); let air = false, rod = -1, ang = 0, turned = 0, ax0 = 0, seen = 0, seenFrom = 0, ride = 0, riding: Body | null = null, atLamp = false, atPool = false;

  const world: World = {
    key: 'city', name: 'The City Without Down', shader: ws, scene, collider: col, footing: { mode: 'cling', edge: 'hold', climb }, tesserae, lamps, cam, route,
    wonders: [
      { id: 'return', line: 'Straight on, all the way back.' },
      { id: 'fall', line: 'You fell off the street and onto it.' },
      { id: 'round', line: 'Four streets, one house.' },
      { id: 'back', line: 'Someone in your coat, always one block ahead.' },
      { id: 'tram', line: 'It left to the east and came in from the west.' },
      { id: 'lamp', line: 'The lamp stands there. Its light lands here.' },
    ],
    look: { ...LOOK, sunDir: [.3, .8, .5], sunColor: '#000000', sunPower: 0, skyAmb: '#6a74c8', midAmb: '#7a5a9a', lowAmb: '#8a4a7a', ambPower: .16, skyPower: .8, cloud: [0, 0, 0, 0], fogColor: '#1f2058', fog: [.0165, 0, 0, 0], mist: [0, 0, .1, .01], shafts: 0, exposure: 1.05, contrast: 1.08, saturation: 1.12, shadowTint: '#bcc4ff', highTint: '#fff3e6', bloom: .42, hatch: .55, outline: .5, vignette: .4, aoTint: '#140a24', aoRadius: 1.5, ink: '#1a1226', paper: '#efe2d6' },
    spawn: { p: V(-9.3, 0, 3).applyMatrix4(F[0][0]), fwd: V(1, 0, 0) },
    tile: [[-1, -.35], [-.35, -.35], [-.35, -1], [.35, -1], [.35, -.35], [1, -.35], [1, .35], [.35, .35], [.35, 1], [-.35, 1], [-.35, .35], [-1, .35]], tileColor: '#ff7a5c',
    wrap: (g) => torus.wrap(g),
    placed(g) { torus.turns.set(0, 0, 0); start.copy(g.walker.pos); up0.copy(g.walker.up); air = false; rod = -1; turned = 0; ride = 0; riding = null; seen = 0; },
    update(g, dt) {
      const w = g.walker, c = g.orbit.cam;
      if (echoOf !== g.avatar) { echoOf = g.avatar; g.avatar.visible = false; g.avatar.root.visible = false; echo = new Echo(g.avatar.root, near27, scene); stilts.forEach((s) => { s.echo = new Echo(s.w.root, near27, scene, 2); s.w.root.visible = false; }); tiles = [g.tiles, g.tileCore].map((t) => { t.visible = false; const m = new THREE.InstancedMesh(t.geometry, t.material, t.count * 27); m.frustumCulled = false; scene.add(m); return m; }); }
      cam.focus.copy(w.pos); rain.uFall.value.lerp(w.up, 1 - Math.exp(-dt * 2.2)).normalize();
      for (const t of tesserae) fold(t.p, w.pos, L, t.p); // the game looks for them where they are, not where they also are
      // trams keep a timetable, and wait for people
      for (const t of trams) { const q = fold(w.pos, V().setFromMatrixPosition(t.body.matrix), L).applyMatrix4(t.body.inverse), ahead = q.x * t.dir > 2.9 && q.x * t.dir < 7 && Math.abs(q.z) < 1.3 && Math.abs(q.y) < 1.5, left = mod((t.stop - t.s) * t.dir, L); let want = 6.4; if (t.wait > 0) { t.wait -= dt; want = 0; if (t.wait <= 0) t.s += t.dir * .02; } else if (left < 6.5) { want = Math.max(.35, left * .95); if (left < .06) { t.wait = 6.5; want = 0; t.s = t.stop; } } if (ahead) want = 0; t.v += Math.max(-9 * dt, Math.min(2.2 * dt, want - t.v)); if (want === 0 && t.wait > 0) t.v = 0; const s0 = t.s; t.s += t.v * t.dir * dt; if (Math.abs(t.s) > HALF) t.s -= Math.sign(t.s) * L; t.body.prev.copy(tramM(t, t.s - (t.v * t.dir * dt), M1)); t.body.matrix.copy(tramM(t, t.s, M1)); t.body.sync(); void s0; t.lamp.p.copy(fold(V(0, 1.7, 0).applyMatrix4(t.body.matrix), w.pos, L)); }
      for (const s of stilts) { const near = Object.create(g, { walker: { value: { pos: fold(w.pos, s.w.pos, L) } } }) as Game; s.w.update(near, ground, s.home, 4, dt); s.w.lamp.p.copy(fold(s.w.lamp.p, w.pos, L)); }
      { const m = M1, cols = (broMesh as any).cols as THREE.Color[]; let n = 0; bro.forEach((b, i) => { const beat = Math.sin(g.time * 1.3 + b.ph), a = V(Math.sin(g.time * .13 + b.ph), Math.sin(g.time * .17 + b.ph * 2), Math.cos(g.time * .11 + b.ph * 3)).multiplyScalar(.35).addScaledVector(b.up, Math.max(0, beat) * 1.5 - .35); const d = b.v.lengthSq() > 1e-4 ? b.v.clone().normalize() : b.up, h = col.cast(b.p, d, 2.4); if (h) a.addScaledVector(h.n, (2.4 - h.dist) * 2.6); b.v.addScaledVector(a, dt).multiplyScalar(Math.exp(-dt * .7)); b.p.addScaledVector(b.v, dt); b.up.lerp(b.v.clone().normalize().addScaledVector(b.up, 1.2).normalize(), dt * .5).normalize(); const k = 1 + beat * .22, x = V(1, 0, 0).applyQuaternion(TQ.setFromUnitVectors(V(0, 1, 0), b.up)), z = V().crossVectors(x, b.up); for (const im of near27) { const p = fold(b.p, V(), L).applyMatrix4(im); if (p.distanceTo(c.position) > 70 && eu.uClip.value.w === 0 || eu.uClip.value.w > 0 && Math.max(Math.abs(p.x - w.pos.x), Math.abs(p.y - w.pos.y), Math.abs(p.z - w.pos.z)) > eu.uClip.value.w) continue; m.makeBasis(x.clone().multiplyScalar(k), b.up.clone().multiplyScalar(2 - k), z.clone().multiplyScalar(k)).setPosition(p); broMesh.setMatrixAt(n, m); broMesh.setColorAt(n, cols[i % 4]); n++; } }); broMesh.count = n; broMesh.instanceMatrix.needsUpdate = true; broMesh.instanceColor!.needsUpdate = true; }

      // ---- wonders
      torus.far(w.pos, far); const body = w.body, onFoot = w.grounded && !body;
      { const v = w.vel.clone(), sp = v.length(); if (!onFoot || w.up.dot(up0) < .9 || (sp > .6 && v.normalize().dot(dir0) < .5)) { start.copy(far); up0.copy(w.up); dir0.copy(w.vel).normalize(); } off.copy(far).sub(start); for (let i = 0; i < 3; i++) { const a = off.getComponent(i); if (Math.abs(a) > L - .4 && Math.hypot(off.getComponent((i + 1) % 3), off.getComponent((i + 2) % 3)) < 6) { g.wonder('return'); start.copy(far); } } }
      if (!w.grounded && !air) { air = true; leap.copy(far); leapUp.copy(w.up); }
      if (!w.grounded && air) { const d = far.clone().sub(leap), fell = -d.dot(leapUp); if (fell > 9) { d.addScaledVector(leapUp, fell); if (d.length() > .4) w.vel.addScaledVector(d.normalize(), -dt * 5.5); } }
      if (w.grounded && air) { air = false; const d = far.clone().sub(leap), fell = -d.dot(leapUp); d.addScaledVector(leapUp, fell); if (fell > L * .9 && d.length() < 6) g.wonder('fall'); }
      { const r = way.under(w)?.r ?? Math.max(rod, 0), b = w.pos.getComponent((r + 1) % 3), q = w.pos.getComponent((r + 2) % 3), cc = q - HALF - L * Math.round((q - HALF) / L), bb = b - L * Math.round(b / L), a = Math.atan2(cc, bb); // a terrace is left for another one only by standing in its street
        const al = far.getComponent(r); if (r !== rod || !w.grounded) { rod = r; ang = a; turned = 0; ax0 = al; } else { turned += Math.atan2(Math.sin(a - ang), Math.cos(a - ang)); ang = a; if (Math.abs(turned) > 6.25 && Math.abs(al - ax0) < 14) { g.wonder('round'); turned = 0; ax0 = al; } if (Math.abs(al - ax0) > 20) { turned = 0; ax0 = al; } } }
      { const f = c.getWorldDirection(V()); let i = 0; for (let j = 1; j < 3; j++) if (Math.abs(f.getComponent(j)) > Math.abs(f.getComponent(i))) i = j; const d = V().setComponent(i, Math.sign(f.getComponent(i))), chest = w.pos.clone().addScaledVector(w.up, 1.1), to = chest.clone().addScaledVector(d, L).sub(chest), ok = onFoot && f.dot(d) > .93 && Math.abs(w.up.dot(d)) < .1 && w.vel.dot(d) > 1.5 && g.orbit.dist < 16; if (ok && !col.cast(chest, d, L - 1)) { seen += dt; if (seen > 2.5 && far.getComponent(i) * d.getComponent(i) - seenFrom > 5) g.wonder('back', chest.clone().add(to)); } else { seen = 0; seenFrom = far.getComponent(i) * d.getComponent(i); } }
      if (body) { if (riding !== body) { riding = body; ride = 0; } const t = trams.find((q) => q.body === body)!; ride += t.v * dt; if (ride > L - .8) g.wonder('tram'); } else riding = null;
      { const a = fold(lampAt, w.pos, L, off).distanceTo(w.pos); if (a < 2.2) atLamp = true; if (fold(poolAt, w.pos, L, off).distanceTo(w.pos) < 1.7) atPool = true; if (atLamp && atPool) g.wonder('lamp'); }
      (world as any).debug = { parts: parts.map((p) => [p.mass.triangles, p.mid.triangles, p.fine.triangles]), cells, lights: town.lights.length, trams, torus, towers, F, lampAt, poolAt, pool, board: boardAt.clone().applyMatrix4(F[0][0]), seen, turned, ride, off: far.clone().sub(start) };
    },
    draw(gl, c, g) { U.uCut.value.y *= g.orbit.dist < 20 && Math.abs(nudge) < .15 ? 1 : 0; gl.render(scene, c); },
    camera(g, dt) {
      const o = g.orbit; if (o.overview > .1) { const min = .5 * o.overview; if (o.pitch < min) o.pitch += (min - o.pitch) * (1 - Math.exp(-dt * 3)); if (o.idle > .6) o.dir.applyAxisAngle(o.up, dt * .1 * o.overview); }
      if (o.dist < 14) { // a camera that brushes along a front moves away from it
        const c = o.cam, x = SX.setFromMatrixColumn(c.matrixWorld, 0); let want = 0; for (const s of [1, -1]) { const h = col.cast(c.position, SY.copy(x).multiplyScalar(s), 1.5); if (h) want -= s * (1.5 - h.dist); } nudge += (want - nudge) * (1 - Math.exp(-dt * 6)); if (Math.abs(nudge) > 1e-3) { c.position.addScaledVector(x, nudge); c.updateMatrixWorld(); }
      } else nudge = 0;
      const c = g.orbit.cam, k = section(g, eu, { from: 11, size: L * .5, depth: L * .95 }); stone.side = k > 0 ? THREE.DoubleSide : THREE.FrontSide; rain.o.visible = g.orbit.dist < 26;
      { const x = Math.round(c.position.x / L), y = Math.round(c.position.y / L), z = Math.round(c.position.z / L); if (centre.x !== x || centre.y !== y || centre.z !== z) { // the drawn copies surround the eye, not the origin
        for (const [im, n] of [[many, 3], [near27, 2], [lattice1, 1]] as const) { let i = 0; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (let d = -n; d <= n; d++) im[i++].makeTranslation((a + x) * L, (b + y) * L, (d + z) * L); } centre.set(x, y, z); for (const m of around) { lattice1.forEach((q, i) => m.setMatrixAt(i, q)); m.instanceMatrix.needsUpdate = true; } } }
      trams.forEach((t) => near27.forEach((x, i) => t.m[i].multiplyMatrices(x, t.body.matrix)));
      const ov = o.overview, box = eu.uClip.value.w > 0 ? CB.setFromCenterAndSize(TP.copy(o.target), V(1, 1, 1).multiplyScalar(eu.uClip.value.w * 2)) : null; eu.uAir.value.x = .022 * (1 - .9 * ov); eu.uCell.value.w = .3 * (1 + ov * 2.2); U.uFog.value.x = .0165 * (1 - .88 * ov); for (const l of levels) { const d = ov > .3 ? l.cut : l.near; l.m.userData.minDist = d[0]; l.m.userData.maxDist = d[1]; } for (const x of cells) x.cull(c, 1.1, box); const cut = eu.uClip.value, inside = (p: THREE.Vector3) => cut.w === 0 || Math.max(Math.abs(p.x - cut.x), Math.abs(p.y - cut.y), Math.abs(p.z - cut.z)) < cut.w; echo?.update(c, g.walker.pos, 230); stilts.forEach((s) => s.echo?.update(c, s.w.pos, 80, (M) => inside(TP.copy(s.w.pos).applyMatrix4(M)))); const t = [g.tiles, g.tileCore]; tiles.forEach((m, a) => { let n = 0; const im = lattice1; for (const M of im) for (let i = 0; i < t[a].count; i++) { t[a].getMatrixAt(i, M1); if (M1.elements[0] === 0 && M1.elements[1] === 0 && M1.elements[2] === 0) continue; M1.premultiply(M); if (!inside(TP.setFromMatrixPosition(M1))) continue; m.setMatrixAt(n++, M1); } m.count = n; m.instanceMatrix.needsUpdate = true; });
    },
    dispose() { glow.fluence.dispose(); glow.toward.dispose(); glow.source.dispose(); },
  };
  const leap = V(), leapUp = V(), TQ = new THREE.Quaternion(), TP = V(), CB = new THREE.Box3();
  void column; void glowMaterial; void dir0; void beamUp; return world;
}
/** Only what a vertex or sprite shader needs from the common source, precision included. */
import { COMMON as COMMON_VERT } from '../engine/glsl';
