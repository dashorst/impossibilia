import * as THREE from 'three';
import { arc } from '../../engine/geo';
import { archBay } from '../../engine/kit';
import type { Rng } from '../../engine/noise';
import { BLUE, CREAM, DIM, INK, Ink, OCHRE, RED, ST } from './print';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), H = Math.PI / 2, Z = V(0, 0, 1), Y = V(0, 1, 0);
type Pt = [number, number];
const dark = '#232a40', white = '#fbf4e2';

// ---- the drawn town: everything faces +z, stands on y = 0 and keeps its depth behind z = 0 -----------------------------------

export function pane(g: Ink, w: number, h: number, o: { glow?: number; arched?: boolean; shutters?: string; sill?: boolean } = {}) {
  const hw = w / 2, sp = h - hw, f = .09, out: Pt[] = o.arched ? [[-hw, 0], [hw, 0], ...arc(0, sp, hw, 0, Math.PI, 9)] : [[-hw, 0], [hw, 0], [hw, h], [-hw, h]], big: Pt[] = o.arched ? [[-hw - f, -f], [hw + f, -f], ...arc(0, sp, hw + f, 0, Math.PI, 9)] : [[-hw - f, -f], [hw + f, -f], [hw + f, h + f], [-hw - f, h + f]];
  g.style(ST.hatch, () => g.extrude(out, .06, { line: 0 }), { color: o.glow ? '#8a7350' : dark, glow: o.glow ?? 0, vary: 0 });
  g.with({ color: white }, () => { g.at(0, 0, .05, () => g.extrude(big, .12, { holes: [out], line: .02 })); g.box(.05, h - .04, .07, 0, 0, .05); g.box(w, .05, .07, 0, h * .55, .05); if (o.sill !== false) g.box(w + .36, .1, .26, 0, -.2, .1); });
  if (o.shutters) g.with({ color: o.shutters }, () => { for (const s of [-1, 1]) { g.box(hw * .92, h, .05, s * (hw * 1.5 + f), 0, .08); for (let i = 1; i < 6; i++) g.box(hw * .7, .03, .08, s * (hw * 1.5 + f), h * i / 6, .08); } });
}
export function door(g: Ink, w: number, h: number, color = RED, o: { open?: boolean } = {}) {
  const hw = w / 2, sp = h - hw, a: Pt[] = [[-hw, 0], [hw, 0], ...arc(0, sp, hw, 0, Math.PI, 12)], b: Pt[] = [[-hw - .2, 0], [hw + .2, 0], ...arc(0, sp, hw + .2, 0, Math.PI, 12)];
  g.with({ color: white }, () => { g.extrude(b, .2, { holes: [a] }); g.box(.24, .34, .34, 0, h - .02, .06); }); g.style(o.open ? ST.ink : ST.meridian, () => g.extrude(a, .08), { color: o.open ? INK : color });
  if (!o.open) g.with({ color: INK, pattern: ST.ink }, () => { for (let i = 1; i < 4; i++) g.box(.02, sp + hw * .6, .1, -hw + w * i / 4, 0, 0); g.box(.12, .12, .16, hw * .6, sp * .6, 0); });
  g.with({ color: DIM }, () => { g.box(w + .7, .14, .5, 0, -.02, .24); });
}
const gable = (g: Ink, w: number, d: number, y: number, h: number, color: string, wall: string, over = .3) => {
  const X = w / 2 + over, k = h / (w / 2), yy = y - over * k; g.at(0, y, -d / 2, () => g.style(ST.brick, () => g.extrude([[-w / 2, 0], [w / 2, 0], [0, h]], d), { color: wall }));
  g.style(ST.tiles, () => { for (const s of [-1, 1]) { const a = V(s * X, yy, over), b = V(s * X, yy, -d - over), c = V(0, y + h + .06, -d - over), e = V(0, y + h + .06, over); s > 0 ? g.quad(a, b, c, e) : g.quad(b, a, e, c); } }, { color });
  g.with({ color: white }, () => { for (const s of [-1, 1]) { const L = Math.hypot(X, h + over * k); g.at(s * X / 2, (yy + y + h) / 2, over, () => g.box(L, .16, .14, 0, -.12, 0), 0, 1, 0, s * -Math.atan2(h + over * k, X)); } g.box(.16, .7, .16, 0, y + h - .1, over); });
};
const hip = (g: Ink, w: number, d: number, y: number, h: number, color: string, top = .3, over = .35) => {
  const X = w / 2 + over, D = d / 2 + over, x = w / 2 * top, z = d / 2 * top, q = (s: number, t: number, u: boolean) => V(s * (u ? x : X), y + (u ? h : 0), -d / 2 + t * (u ? z : D));
  g.style(ST.tiles, () => { for (const [a, b] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]) g.quad(q(a[0], a[1], false), q(b[0], b[1], false), q(b[0], b[1], true), q(a[0], a[1], true)); }, { color }); g.with({ color: white }, () => g.box(x * 2 + .2, .16, z * 2 + .2, 0, y + h, -d / 2));
};
export interface HouseOpts { w: number; h: number; d: number; roof: 'gable' | 'hip' | 'onion' | 'cone' | 'steps'; tint?: string; tile?: string; door?: string; shutters?: string; glow?: number; tower?: boolean; back?: boolean }
export function house(g: Ink, R: Rng, o: HouseOpts) {
  const { w, h, d } = o, wall = o.tint ?? CREAM, tile = o.tile ?? DIM, n = Math.max(1, Math.round((h - 3) / 2.7)), glow = o.glow ?? 0;
  g.with({ color: wall, vary: .02, collide: false }, () => {
    g.style(ST.brick, () => g.box(w, h, d, 0, 0, -d / 2)); g.with({ color: DIM }, () => { g.box(w + .16, .55, d + .16, 0, 0, -d / 2); for (let i = 1; i <= n; i++) g.box(w + .14, .13, d + .14, 0, 3 + (i - 1) * 2.7, -d / 2); g.box(w + .36, .22, d + .36, 0, h - .1, -d / 2); g.box(w + .2, .16, d + .2, 0, h - .3, -d / 2); });
    for (const s of [-1, 1]) for (let i = 0; i < h / .52 - 1; i++) g.with({ color: white }, () => g.box(i % 2 ? .34 : .5, .24, .08, s * (w / 2 - (i % 2 ? .17 : .25)), .6 + i * .52, .02));
    const dx = w > 5 ? (R() < .5 ? -1 : 1) * w * .24 : 0; g.at(dx, 0, .06, () => door(g, 1.25, 2.4, o.door ?? RED)); if (w > 5) g.at(-dx, .95, .05, () => pane(g, 1.9, 1.5, { glow }));
    const c = Math.max(1, Math.round(w / 2.1)), kind = R() < .5; for (let i = 0; i < n; i++) for (let j = 0; j < c; j++) { const y = 3.65 + i * 2.7, tall = Math.min(1.5, h - .42 - y), lit = R() < .6 ? glow : 0; if (tall > .7) g.at((j + .5) / c * w - w / 2, y, .05, () => pane(g, .82, tall, { arched: kind, glow: lit, shutters: w / c > 2.2 ? o.shutters : undefined })); }   // the highest ones stay below the cornice
    if (o.back !== false) for (const s of [-1, 1]) for (let i = 0; i <= n; i++) g.at(s * (w / 2 + .05), .95 + i * 2.7, -d / 2, () => pane(g, .82, 1.5, { arched: kind, glow: R() < .5 ? glow : 0 }), s * H);
    if (R() < .55 && n > 1) { const y = 3.3 + 2.7 * (R() * (n - 1) | 0); g.at(0, y, 0, () => { g.box(2.2, .16, .9, 0, -.1, .45); g.with({ color: INK, pattern: ST.ink }, () => { g.box(2.2, .05, .05, 0, .85, .86); for (let i = 0; i <= 10; i++) g.box(.025, .85, .025, -1.1 + i * .22, 0, .86); for (const s of [-1, 1]) g.box(.03, .05, .86, s * 1.1, .85, .45); }); }); }
    if (o.roof === 'gable') { const rh = w * (.55 + R() * .3); gable(g, w, d, h, rh, tile, wall); g.at(0, h + rh * .22, .05, () => pane(g, .7, 1.1, { arched: true, glow, sill: false })); }
    else if (o.roof === 'hip') { hip(g, w, d, h, w * .5, tile); g.at(0, h + .15, .1, () => { g.box(1.3, 1.5, 1.6, 0, 0, -.6); g.at(0, .3, .22, () => pane(g, .7, .9, { glow, sill: false })); gable(g, 1.3, 1.6, 1.5, .7, tile, wall, .12); }); }
    else if (o.roof === 'steps') { const k = 5, sw = w / (k * 2 - 1), rh = w * .12; g.style(ST.brick, () => { for (let i = 0; i < k; i++) g.box(w - i * 2 * sw, rh, .5, 0, h + i * rh, -.25); }); g.with({ color: white }, () => { for (let i = 0; i < k; i++) for (const s of i === k - 1 ? [0] : [-1, 1]) g.box(sw + .1, .1, .62, s * (w / 2 - (i + .5) * sw), h + (i + 1) * rh, -.25); }); gable(g, w - .5, d - .5, h, w * .5, tile, wall, .05); g.at(0, h + .4, .05, () => pane(g, .8, 1.1, { arched: true, glow, sill: false })); }
    else { const r = Math.min(w, d) * .46; g.at(0, h + .1, -d / 2, () => { g.style(ST.brick, () => g.lathe([[r, 0], [r, 1.5]], 20)); g.with({ color: white }, () => g.lathe([[r + .15, 1.4], [r + .22, 1.5], [r + .22, 1.64], [r, 1.66]], 20)); if (o.roof === 'cone') g.style(ST.tiles, () => g.lathe([[r * 1.16, 1.62], [r * .6, 1.62 + r * 1.2], [.05, 1.62 + r * 3.1]], 20), { color: tile }); else g.style(ST.meridian, () => g.lathe([[r * .9, 1.62], [r * 1.12, 1.62 + r * .4], [r * 1.05, 1.62 + r * .9], [r * .6, 1.62 + r * 1.5], [r * .16, 1.62 + r * 2], [.05, 1.62 + r * 2.7]], 24), { color: tile }); g.with({ color: INK, pattern: ST.ink }, () => { g.box(.05, 1.6, .05, 0, 1.6 + r * (o.roof === 'cone' ? 3 : 2.6), 0); }); g.with({ color: RED }, () => g.at(.42, 2.6 + r * (o.roof === 'cone' ? 3 : 2.6), 0, () => g.extrude([[-.4, 0], [.5, .22], [-.4, .5]], .03))); }); }
    if (R() < .7) g.style(ST.brick, () => { const x = (R() < .5 ? -1 : 1) * w * .3; g.box(.6, w * .5 + 1.2, .6, x, h, -d * .6); g.with({ color: white }, () => g.box(.8, .16, .8, x, h + w * .5 + 1.2, -d * .6)); });
  });
}
export function paperTree(g: Ink, h: number, R: Rng, kind = 0, tint = '#e9e0c0') {
  const lobes = (r: number, k: number, ry: number): Pt[] => Array.from({ length: k * 5 }, (_, i) => { const a = i / (k * 5) * Math.PI * 2, b = 1 + .13 * Math.abs(Math.sin(a * k / 2 + .4)); return [Math.cos(a) * r * b, Math.sin(a) * ry * b] as Pt; });
  g.with({ collide: false, vary: .03 }, () => {
    g.style(ST.meridian, () => g.at(0, 0, -.6, () => g.lathe([[h * .05, 0], [h * .028, h * .1], [h * .02, h * .6]], 8)), { color: DIM });
    if (kind === 0) for (const [dy, s] of [[.62, 1]] as const) g.style(ST.leaves, () => { for (const a of [0, H * .67, H * 1.33]) g.at(0, h * dy, -.6, () => g.extrude(lobes(h * .27 * s, 9, h * .36 * s), .06, { line: .045 }), a); }, { color: tint });
    else if (kind === 1) g.style(ST.leaves, () => { const k = 5, o: Pt[] = []; for (let i = 0; i < k; i++) { const y = i / k, r = .24 * (1 - y * .82); o.push([r, y], [r * .55, y + .17]); } o.push([0, 1.08]); const full = [...o, ...o.slice(0, -1).reverse().map(([x, y]) => [-x, y] as Pt)]; for (const a of [0, H * .67, H * 1.33]) g.at(0, h * .14, -.6, () => g.extrude(full.map(([x, y]) => [x * h, y * h * .84] as Pt), .06, { line: .045 }), a); }, { color: tint });
    else { for (let i = 0; i < 5; i++) { const y = h * (.42 + i * .13), r = h * (.2 - .02 * Math.abs(i - 1.5)); g.style(ST.leaves, () => g.at((i % 2 - .5) * h * .1, y, -.6, () => g.lathe([[r, 0], [r * 1.02, .08], [r * .3, h * .07], [0, h * .08]], 18)), { color: tint }); } } void R;
  });
}
export function lampPost(g: Ink, h = 3.4) {
  g.with({ collide: false, color: INK, pattern: ST.ink, vary: 0 }, () => { g.at(0, 0, -.2, () => { g.lathe([[.2, 0], [.2, .14], [.1, .3], [.05, .6], [.045, h - .3], [.12, h - .2], [.04, h]], 8); g.box(.4, .05, .4, 0, h, 0); g.lathe([[.32, h + .55], [.2, h + .72], [.05, h + .84], [0, h + 1.05]], 4); for (const s of [-1, 1]) for (const t of [-1, 1]) g.box(.025, .52, .025, s * .16, h + .04, t * .16); }); });
  g.with({ collide: false, color: '#ffce86', glow: 5, vary: 0 }, () => g.at(0, h + .08, -.2, () => g.lathe([[0, 0], [.1, .05], [.11, .3], [0, .42]], 8)));
}

// ---- drawings: a walked line dressed as architecture ---------------------------------------------------------------------------
export interface Leg { a: Pt; b: Pt; n?: number }
/** Supports, steps and rails under each leg of the line. `slab` keeps them thin so that what lies below stays visible. */
export function masonry(g: Ink, legs: Leg[], o: { slab?: boolean; tint?: string; rail?: boolean } = {}) {
  const tint = o.tint ?? CREAM;
  legs.forEach((l, k) => { const [x0, y0] = l.a, [x1, y1] = l.b, dx = x1 - x0, L = Math.abs(dx), s = Math.sign(dx) || 1, z = -k * .16;
    g.at(0, 0, z, () => g.with({ color: tint, collide: false }, () => {
      if (l.n) {
        const n = l.n, r = (y1 - y0) / n, w = dx / n, top: Pt[] = []; for (let i = 0; i < n; i++) { const up = r > 0, h = y0 + (up ? i + 1 : i) * r; top.push([x0 + i * w, h], [x0 + (i + 1) * w, h]); }
        const lo = (x: number, y: number): Pt => o.slab ? [x, y - .75] : [x, 0]; const poly: Pt[] = [...top, lo(x1, Math.min(y1, y1)), lo(x0, y0)]; if (!o.slab && y0 < .05) poly.pop();
        g.style(ST.brick, () => g.extrude(poly, .8)); if (!o.slab) { const cx = (x0 + x1) / 2 + s * Math.sign(r) * L * .1, hh = Math.min(y0, y1) + Math.abs(y1 - y0) * .5; if (hh > 2.4) { const hw = Math.min(1.5, L * .2), sp = hh - hw - .6; g.at(cx, 0, .41, () => { g.style(ST.ink, () => g.extrude([[-hw, 0], [hw, 0], ...arc(0, sp, hw, 0, Math.PI, 14)], .02), { color: INK, flex: 9 }); g.with({ color: white }, () => g.extrude([...arc(0, sp, hw + .3, 0, Math.PI, 14), ...arc(0, sp, hw, Math.PI, 0, 14)], .12)); }); } }
        g.with({ color: white }, () => { for (let i = 0; i < n; i++) g.box(Math.abs(w) + .06, .09, .95, x0 + (i + .5) * w, y0 + (r > 0 ? i + 1 : i) * r - .09, 0); });
        if (o.rail !== false) { g.with({ color: INK, pattern: ST.ink }, () => { for (let i = 0; i <= n; i += 2) g.box(.04, .95, .04, x0 + i * w, y0 + i * r, -.5); }); g.stroke([V(x0, y0 + .98, -.5), V(x1, y1 + .98, -.5)], .09, Z); }
      } else if (y0 > .6) {
        if (o.slab) { g.style(ST.brick, () => g.box(L + .2, .42, .8, (x0 + x1) / 2, y0 - .42, 0)); g.with({ color: white }, () => { g.box(L + .4, .12, .95, (x0 + x1) / 2, y0 - .12, 0); for (let i = 0; i <= Math.floor(L / 1.6); i++) g.at(Math.min(x0, x1) + .3 + i * 1.6, y0 - .42, 0, () => g.extrude([[-.14, 0], [-.05, -.62], [.05, -.62], [.14, 0]], .5)); }); }
        else { const n = Math.max(1, Math.round(L / 3.1)), bw = L / n; for (let i = 0; i < n; i++) g.at(Math.min(x0, x1) + (i + .5) * bw, 0, 0, () => { if (y0 > 7) { archBay(g, { w: bw, h: y0 * .5, d: .8, pier: .5, spring: y0 * .5 - bw * .5 - .4, trim: white, collide: false }); g.at(0, y0 * .5, 0, () => archBay(g, { w: bw, h: y0 * .5, d: .8, pier: .5, spring: y0 * .5 - bw * .5 - .3, trim: white, collide: false })); } else archBay(g, { w: bw, h: y0, d: .8, pier: .5, spring: Math.max(.5, y0 - bw * .5 - .3), trim: white, collide: false }); }); g.style(ST.stipple, () => g.box(L, y0 - .1, .2, (x0 + x1) / 2, 0, -.7), { color: '#c9bd9f' }); g.with({ color: white }, () => g.box(L + .3, .16, 1, (x0 + x1) / 2, y0 - .16, 0)); }
        if (o.rail !== false) { g.with({ color: INK, pattern: ST.ink }, () => { for (let i = 0; i <= L / .5; i++) g.box(i % 5 ? .025 : .07, .95, .04, Math.min(x0, x1) + i * .5, y0, -.5); }); g.stroke([V(x0, y0 + .98, -.5), V(x1, y1 + .98, -.5)], .09, Z); }
      } else { g.style(ST.rings, () => g.box(L, .28, .9, (x0 + x1) / 2, y0 - .28, 0), { color: DIM }); g.stroke([V(x0, y0, .5), V(x1, y0, .5)], .1, Z); }
    })); });
}
/** Clouds, a round thing in the sky and birds: strokes only. */
export function heavens(g: Ink, R: Rng, w: number, h: number, o: { disc?: 'sun' | 'moon' | null; x?: number; y?: number; r?: number; stars?: number } = {}) {
  g.at(0, 0, -6.2, () => {
    for (let i = 0; i < (o.stars ?? 0); i++) { const x = 1.2 + R() * (w - 2.4), y = h * (.42 + R() * .52), s = .07 + R() * R() * .28; for (const a of R() < .4 ? [0, H, H / 2, -H / 2] : [0, H]) g.stroke([V(x - Math.cos(a) * s, y - Math.sin(a) * s, 0), V(x, y, 0), V(x + Math.cos(a) * s, y + Math.sin(a) * s, 0)], .05, Z, { taper: 1 }); }
    for (let i = 0; i < 7; i++) { const cx = R() * w, cy = h * (.62 + R() * .32), L = 2 + R() * 5; for (let j = 0; j < 5; j++) { const l = L * (1 - Math.abs(j - 2) * .28) * (.7 + R() * .5), x = cx + (R() - .5) * 1.4; const a = Math.max(.8, x - l / 2), b = Math.min(w - .8, x + l / 2); if (b - a > .8) g.stroke(Array.from({ length: 12 }, (_, k) => V(a + (b - a) * k / 11, cy + j * .26 + Math.sin(k * .9 + j * 2) * .05, 0)), .07, Z, { taper: .9 }); } }
    if (o.disc) { const x = o.x ?? w * .7, y = o.y ?? h * .8, r = o.r ?? 1.7; g.with({ color: o.disc === 'sun' ? RED : white, collide: false, glow: o.disc === 'sun' ? 0 : .8 }, () => g.at(x, y, .1, () => g.style(o.disc === 'sun' ? ST.paper : ST.stipple, () => g.extrude(arc(0, 0, r, 0, Math.PI * 2 * 47 / 48, 47), .04, { line: .07 })))); const n = o.disc === 'sun' ? 48 : 28; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r0 = r * 1.18, r1 = r * (i % 2 ? 1.5 : 1.95); g.stroke([V(x + Math.cos(a) * r0, y + Math.sin(a) * r0, 0), V(x + Math.cos(a) * (r0 + r1) / 2, y + Math.sin(a) * (r0 + r1) / 2, 0), V(x + Math.cos(a) * r1, y + Math.sin(a) * r1, 0)], .07, Z, { taper: .8 }); } }
  });
}
/** Plate mark, double rule and a caption nobody can read. */
export function plate(g: Ink, w: number, h: number, caption = true) {
  g.with({ collide: false }, () => { for (const [m, t] of [[.45, .09], [.72, .035]]) g.stroke([V(m, m, -6.8), V(w - m, m, -6.8), V(w - m, h - m, -6.8), V(m, h - m, -6.8), V(m, m, -6.8)], t, Z); void caption; });
}

// ---- the table -----------------------------------------------------------------------------------------------------------------
export function book(g: Ink, w: number, h: number, d: number, color: string, o: { spine?: 'x' | 'z'; title?: boolean } = {}) {
  const t = Math.min(.5, h * .14), solid = g.solid; g.solid = false; g.with({ color, vary: .01 }, () => { g.style(ST.cloth, () => { g.box(w, t, d, 0, 0, 0); g.box(w, t, d, 0, h - t, 0); }); });
  g.with({ color: white }, () => g.style(ST.pages, () => g.box(w - 1.4, h - 2 * t, d - 1.6, -.2, t, 0))); g.style(ST.cloth, () => { g.at(w / 2 - .5, 0, 0, () => g.extrude([[0, 0], [.5, 0], [.9, h * .2], [1, h * .5], [.9, h * .8], [.5, h], [0, h]], d, { collide: true })); }, { color });
  g.with({ color: OCHRE }, () => { for (const z of [-.36, -.3, .3, .36]) g.box(1.62, h * .9, .22, w / 2 - .24, h * .05, z * d); });
  if (o.title !== false) g.style(ST.script, () => g.quad(V(-w * .28, h + .02, d * .2), V(w * .28, h + .02, d * .2), V(w * .28, h + .02, -d * .2), V(-w * .28, h + .02, -d * .2)), { color: CREAM, flex: 1.9 });
  g.style(ST.ink, () => { const m = 1.2, y = h + .015, X = w / 2 - m, D = d / 2 - m; g.stroke([V(-X, y, D), V(X, y, D), V(X, y, -D), V(-X, y, -D), V(-X, y, D)], .16, Y, { color: OCHRE }); });
  // one block to walk against: between the covers there is a slit nobody comes out of
  g.solid = solid; g.hull(w + .4, h, d, .2, 0, 0);
}
/** Dip pen lying along +x, nib at the far end. */
export function pen(g: Ink, L: number, r: number, color: string) {
  g.at(0, r, 0, () => g.at(0, 0, 0, () => {
    g.style(ST.meridian, () => g.lathe([[0, 0], [r * .4, .05], [r * .62, L * .06], [r, L * .5], [r * 1.05, L * .72]], 20, { collide: false }), { color }); g.style(ST.metal, () => g.lathe([[r * 1.12, L * .72], [r * 1.12, L * .735], [r * 1.08, L * .74], [r * 1.08, L * .79], [r * .9, L * .8]], 20, { collide: false }), { color: OCHRE });
    const N = L * .2, y0 = L * .79; g.style(ST.metal, () => g.sheet(10, 14, (u, v, o) => { const w = r * .92 * (v < .35 ? .8 + v * .6 : (1 - (v - .35) / .65) * 1.01 + .02), a = (u - .5) * 2.4 * (1 - v * .55); o.set(Math.sin(a) * w, y0 + v * N, -Math.cos(a) * w * .9 + (v > .35 ? (v - .35) * r * .4 : 0)); }, [r * 2, N], { both: true }), { color: '#cfc6b0' });
  }, 0, 1, 0, -H)); g.hull(L, r * 1.75, r * 1.2, L / 2, 0, 0); g.hull(L * .4, r * 1.05, r * 1.7, L * .25, r * .3, 0); g.hull(L * .42, r * 1.1, r * 2.16, L * .6, r * .3, 0);   // as thick as it is seen
}
export function pencil(g: Ink, L: number, r: number, color: string, hull = true) {
  g.with({ collide: false }, () => { g.style(ST.meridian, () => g.lathe([[r, 0], [r, L - r * 6]], 6), { color }); g.style(ST.meridian, () => g.lathe([[r, L - r * 6], [r * .28, L - r * 1.6]], 18), { color: OCHRE }); g.style(ST.ink, () => g.lathe([[r * .28, L - r * 1.6], [0, L]], 12), { color: INK }); g.style(ST.metal, () => g.lathe([[r * 1.04, 0], [r * 1.04, r * 1.6]], 18), { color: OCHRE }); g.with({ color: RED }, () => g.lathe([[0, -r * 1.2], [r * .8, -r * 1.2], [r, -r], [r, 0]], 18)); }); if (hull) g.hullCyl(r, L, 0, 6);
}
/** Burin: a steel graver in a mushroom handle, lying along +x. */
export function burin(g: Ink, s: number) { g.at(0, .75 * s, 0, () => g.at(0, 0, 0, () => g.with({ collide: false }, () => { g.style(ST.meridian, () => g.lathe([[0, 0], [.75, .1], [.95, .7], [.8, 1.3], [.45, 1.9], [.5, 2.6], [.34, 3]], 20), { color: '#c9a06a' }); g.style(ST.metal, () => { g.lathe([[.37, 2.8], [.37, 3.2]], 16); g.at(0, 3.1, 0, () => g.box(.26, 6, .26, 0, 0, 0)); }, { color: '#d9d4c4' }); }), 0, s, 0, -H)); g.hull(3 * s, 1.5 * s, 1.8 * s, 1.5 * s, 0, 0); g.hull(6 * s, .9 * s, .4 * s, 6 * s, 0, 0); }
/** Sheet of paper that has given up: a faceted ball. */
export function crumple(g: Ink, r: number, R: Rng) { const ico = new THREE.IcosahedronGeometry(r, 2), a = ico.attributes.position, m = new Map<string, number>(); for (let i = 0; i < a.count; i++) { const k = [a.getX(i), a.getY(i), a.getZ(i)].map((x) => x.toFixed(2)).join(); if (!m.has(k)) m.set(k, .72 + R() * .42); const f = m.get(k)!; a.setXYZ(i, a.getX(i) * f, a.getY(i) * f * .85, a.getZ(i) * f); } ico.computeVertexNormals(); g.at(0, r * .62, 0, () => g.with({ color: CREAM, vary: 0 }, () => { const n = ico.attributes.position.count, p = ico.attributes.position.array, q = ico.attributes.normal.array; for (let i = 0; i < n; i += 3) { const A = V(...([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]] as [number, number, number])), B = V(p[i * 3 + 3], p[i * 3 + 4], p[i * 3 + 5]), C = V(p[i * 3 + 6], p[i * 3 + 7], p[i * 3 + 8]), h = A.distanceTo(B); g.mesh([...A.toArray(), ...B.toArray(), ...C.toArray()], Array.from(q.slice(i * 3, i * 3 + 9)), [0, 1, 2], { edge: [0, 0, h, 0, h, 0, h, 0, h / 2, h, h, 0] }); } })); g.hullCyl(r * .8, r * 1.5, 0, 7); }
export function shaving(g: Ink, r: number, turns: number, w: number) { g.with({ collide: false }, () => g.style(ST.meridian, () => g.sheet(48, 2, (u, v, o) => { const a = u * turns * Math.PI * 2, q = r * (.35 + u * .65); o.set(Math.cos(a) * q, r + Math.sin(a) * q, (v - .5) * w + u * w * .8); }, [r * 6, w], { both: true }), { color: OCHRE })); }
export function tack(g: Ink, color = OCHRE) { g.with({ collide: false }, () => g.style(ST.metal, () => g.lathe([[.62, .02], [.6, .14], [.42, .3], [0, .38]], 18), { color })); }

/** Dividers standing open: two tapering legs, a hinge drum and a grip. Feet at (+-spread, 0). */
export function dividers(g: Ink, h: number, spread: number) {
  const L = Math.hypot(h, spread), a = Math.atan2(spread, h);
  for (const s of [-1, 1]) g.at(s * spread, 0, 0, () => g.at(0, 0, 0, () => { g.with({ collide: false }, () => {
    g.style(ST.metal, () => { g.lathe([[.02, 0], [.3, 2.4], [.34, 9]], 14); g.lathe([[.6, 8.6], [.7, 8.8], [.7, 9.6], [.6, 9.8]], 16); }, { color: '#d8d2bf' });
    g.style(ST.meridian, () => { g.at(0, 9.6, 0, () => g.extrude([[-.55, 0], [.55, 0], [1.05, L * .3], [1.2, L - 10.4], [-1.2, L - 10.4], [-1.05, L * .3]], 1.3)); }, { color: OCHRE }); g.with({ color: white }, () => { g.box(1.8, .5, 1.6, 0, L * .42, 0); g.box(1.9, .3, 1.7, 0, L * .42 + .7, 0); }); }); g.hullCyl(.7, 9, 0, 6); }, 0, 1, 0, s * a));
  g.at(0, h - .6, 0, () => g.with({ collide: false }, () => { g.at(0, 0, -1.5, () => g.style(ST.metal, () => g.lathe([[0, 0], [2.4, 0], [2.6, .2], [2.6, 2.8], [2.4, 3], [0, 3]], 36), { color: OCHRE }), 0, 1, H); g.at(0, 0, -1.9, () => g.with({ color: RED }, () => g.lathe([[0, 0], [.9, 0], [.9, 3.8], [0, 3.8]], 8)), 0, 1, H); g.style(ST.meridian, () => g.lathe([[.9, 2.4], [.7, 3.4], [1.05, 5], [.9, 6.6], [.3, 7.4], [0, 7.5]], 20), { color: OCHRE }); }));
}

/** The lamp over the table: weighted foot, two sprung arms and a bell. `head` is where the bell hangs. */
export function deskLamp(g: Ink, foot: THREE.Vector3, elbow: THREE.Vector3, head: THREE.Vector3, aim: THREE.Vector3) {
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, off: THREE.Vector3) => g.style(ST.metal, () => g.tube([a.clone().add(off), a.clone().lerp(b, .5).add(off), b.clone().add(off)], r, 10), { color: '#8c94ab' });
  g.with({ collide: false }, () => {
    g.at(foot.x, foot.y, foot.z, () => { g.style(ST.rings, () => g.lathe([[13, 0], [13, 1.6], [12, 2.6], [5, 3.6], [2.4, 5], [2, 8], [0, 8]], 64), { color: '#56607c' }); }); const f = foot.clone().add(V(0, 7.5, 0)), side = V().crossVectors(Y, head.clone().sub(foot)).setY(0).normalize();
    for (const s of [-1, 1]) { rod(f, elbow, .62, side.clone().multiplyScalar(s * 1.7)); rod(elbow, head, .55, side.clone().multiplyScalar(s * 1.5)); } for (const [a, b] of [[f, elbow], [elbow, head]]) { const n = 60, d = b.clone().sub(a), u = d.clone().normalize(), p = V().crossVectors(u, side); g.style(ST.ink, () => g.tube(Array.from({ length: n * 5 }, (_, i) => { const t = i / (n * 5 - 1), w = i / 5 * Math.PI * 2; return a.clone().addScaledVector(d, .12 + t * .5).addScaledVector(side, Math.cos(w) * .7).addScaledVector(p, Math.sin(w) * .7); }), .13, 5), { color: '#7d86a0' }); }
    for (const j of [f, elbow, head]) g.mat4(new THREE.Matrix4().makeBasis(V().crossVectors(side, Y), side, Y.clone().negate()).setPosition(j), () => g.style(ST.metal, () => g.lathe([[0, -2.6], [1.7, -2.6], [1.8, -2.4], [1.8, 2.4], [1.7, 2.6], [0, 2.6]], 24), { color: OCHRE }));
    const up = aim.clone().negate().normalize(), M = new THREE.Matrix4().compose(head, new THREE.Quaternion().setFromUnitVectors(Y, up), V(1, 1, 1));
    g.mat4(M, () => { g.style(ST.rings, () => g.lathe([[15, -17], [15.3, -16.6], [13.4, -11], [9.6, -6], [5, -3.4], [3.6, 0], [3.4, 4.5], [2.4, 5.6], [0, 5.8]], 64), { color: '#5d6886' }); g.with({ color: '#fff0c4', glow: 1.7 }, () => g.lathe([[4.6, -4.4], [9.2, -7], [13, -11.8], [14.8, -17]].reverse() as Pt[], 64)); g.with({ color: '#fff2cc', glow: 9 }, () => g.sphere(3.6, 0, -8.5, 0, 24)); });
  });
}
