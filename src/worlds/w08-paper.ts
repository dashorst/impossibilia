import * as THREE from 'three';
import { Foldwings } from '../creatures/creatures';
import type { Game } from '../engine/game';
import { besides, facing, Gate as Onward } from '../engine/gate';
import { TEAR } from '../engine/covers';
import { Collider } from '../engine/collider';
import { arc } from '../engine/geo';
import { archBay } from '../engine/kit';
import type { WorldShader } from '../engine/material';
import { rng } from '../engine/noise';
import { CAM } from '../engine/orbit';
import { LOOK } from '../engine/pipeline';
import type { Footing } from '../engine/walker';
import type { Lamp, Leg as Step, World } from '../engine/world';
import { ARCH, BACK, CARD, CARD_AIR, CARD_COMMON, cardUniforms, DeepCard } from './paper/card';
import { figureInk, ScrollSnail, TableMap } from './paper/life';
import { behind, bendable, EdgePage, FlatPage, Leaf, Strip, type Gate, type Page, type Stop } from './paper/pages';
import { BLUE, CREAM, DIM, foldPrint, INK, Ink, nightPrint, OCHRE, pagePrint, printUniforms, RED, solidPrint, ST } from './paper/print';
import { book, burin, crumple, deskLamp, dividers, door, heavens, house, lampPost, masonry, pane, paperTree, pen, pencil, plate, shaving, tack, type HouseOpts, type Leg } from './paper/props';

/*
 * The Paper World.
 *
 * One engraver's table, 264 metres long to someone the size of a full stop. Everything on it is printed: light only decides how
 * much ink a surface gets. A drawing here is the solid thing with its depth pressed out, so a sheet, a house and the walker can
 * each go from one state to the other without being replaced. While drawn, the walker lives on a Strip: a line that runs over
 * one or more pages and is walked with the same input as the table is. A standing sheet has two faces. On the front it is day, on
 * the back the same town is seen from behind, at night, and the line runs on round the edge from the one to the other.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), H = Math.PI / 2;
const TX = 132, TZ = 86;                                                   // half size of the table
const STREET = { x0: 15, x1: 91, z0: 9, z1: 59, z: 34 }, MESA = { x: 10, z: -46, w: 44, d: 39.6, y: 12 }, PEN = { x: 118, z: -6, ry: 2.6 };
const MAP = { x: -100, z: -52, w: TX / 4, d: TZ / 4 }, BOOK = { x: -60, y: 1.7, z: 26, w: 25, h: 36 };
const POOL = { x: -42, z: -53 };
const SUN: [number, number, number] = [-.70, .60, .30];

const SKY = /* glsl */ `
vec3 skyBase(vec3 d){
  vec3 c = mix(vec3(.0125, .0145, .030), vec3(.0050, .0060, .0140), sat(d.y * 1.6 + .1)); float s = max(dot(d, uSunDir), 0.);
  return c + vec3(1., .62, .28) * (pow(s, 3.) * .055 + pow(s, 20.) * .16);
}
// the room beyond the table, cut in white line: shelves of books and one tall window
float edgeLine(float d, float f){ return 1. - smoothstep(f * .5, f * 1.5, abs(d)); }
vec3 skyColor(vec3 d){
  vec3 c = skyBase(d); float az = atan(d.z, d.x), el = d.y / length(d.xz), s = max(dot(d, uSunDir), 0.); float near = .35 + 1.5 * pow(s, 2.5);
  float line = 0., fe = fwidth(el) + 1e-5;
  if (el > -.42 && el < 1.35) {
    float rh = .115, v = (el + .42) / rh, r = floor(v), fy = fract(v), u = az * 40. + r * 3.7; u += .34 * sin(u * 1.9 + r * 5.) + .2 * sin(u * 4.3 + r); float col = floor(u), fu = fract(u), fw = fwidth(u) + 1e-5; if (fw > .5) fw = .02;
    float h = .52 + .36 * hash12(vec2(col, r)), on = step(fy, h) * step(.06, fy); float gap = step(hash12(vec2(col * .5, r + 40.)), .06);
    float e = max(edgeLine(min(fu, 1. - fu), fw), edgeLine((fy - h) * rh, fe) ) * on; float band = (edgeLine((fy - h * .8) * rh, fe) + edgeLine((fy - h * .22) * rh, fe)) * on;
    float tone = hash12(vec2(col + 3., r)); float fill = (1. - smoothstep(.10, .34, abs(fract(fu * 5.) - .5))) * on * step(.45, tone) * .5;
    line = max(max(e, band * .8), fill) * (1. - gap); line = max(line, edgeLine((fy - .045) * rh, fe)); line *= smoothstep(1.35, .7, el) * smoothstep(-.42, -.1, el);
  }
  float wa = az + 1.02, wx = wa / .20, wy = (el - .38) / .46;                 // the window, on the far side of the table
  if (abs(wx) < 1.12 && abs(wy) < 1.1) {
    line = 0.; if (abs(wx) < 1. && abs(wy) < 1.) { c = mix(vec3(.02, .035, .085), vec3(.05, .085, .17), wy * .5 + .5); vec2 m = vec2(wx - .28, (wy - .35) * 1.9); float md = length(m); c += vec3(.8, .86, 1.) * (smoothstep(.24, .22, md) * .9 + .10 * exp(-md * 3.)); line = (1. - smoothstep(.08, .3, abs(fract(el * 95.) - .5))) * smoothstep(.2, 1.4, md) * .22;
      float bars = min(abs(wx) * .20, min(abs(wy - .33), abs(wy + .33)) * .46); if (bars < .008) { c = vec3(.012, .013, .024); line = 0.; } }
    line = max(line, edgeLine((max(abs(wx), abs(wy)) - 1.) * .2, fe) * .8);
  }
  return c + vec3(.050, .052, .068) * line * near;
}
`;

export function paperWorld(game: Game): World {
  const U = { ...printUniforms(), ...cardUniforms() }, ws: WorldShader = { sky: SKY, uniforms: U, common: CARD_COMMON, air: CARD_AIR }, scene = new THREE.Scene(), R = rng(88);
  const solid = solidPrint(ws), sheetMat = solidPrint(ws, { translucency: .85, side: THREE.DoubleSide }), flat = pagePrint(ws), night = nightPrint(ws, { vertex: 'p.z += .03;' }), fold = foldPrint(ws), unshadowed = solidPrint(ws, { castShadow: false, side: THREE.DoubleSide });
  const add = (g: Ink, m: THREE.Material = solid) => { const o = new THREE.Mesh(g.build(), m); scene.add(o); return o; };
  const lamps: Lamp[] = [], warm = (x: number, y: number, z: number, r = 9, k = 1.6) => lamps.push({ p: V(x, y, z), r, c: new THREE.Color('#ffae5c').multiplyScalar(k), flicker: .12 });
  const col = new Ink(1);                                                  // hulls that belong to nothing visible
  const paint = { color: CREAM, vary: .015, rough: .92 };

  // ---- table ---------------------------------------------------------------------------------------------------------------
  const table = new Ink(2); table.style(ST.wood, () => table.quad(V(-TX, 0, TZ), V(TX, 0, TZ), V(TX, 0, -TZ), V(-TX, 0, -TZ), { eu: false, ev: false }), { color: '#54402c', vary: 0 });
  table.style(ST.hatch, () => { table.box(TX * 2 + 3, 5, TZ * 2 + 3, 0, -5.02, 0, 0, false); table.box(TX * 2 - 6, 9, TZ * 2 - 6, 0, -14, 0, 0, false); for (const x of [-1, 1]) for (const z of [-1, 1]) table.box(14, 90, 14, x * (TX - 14), -104, z * (TZ - 14), 0, false); }, { color: '#5b4a38' });
  table.hull(TX * 2, 6, TZ * 2, 0, -6, 0); add(table);
  const g = new Ink(3); g.paint(paint);
  /** A sheet lying on the table, corners pinned. */
  const lay = (x: number, z: number, w: number, d: number, ry = 0, o: { style?: number; h?: number; tacks?: boolean; color?: string; y?: number } = {}) => g.at(x, o.y ?? 0, z, () => {
    g.style(o.style ?? ST.paper, () => g.quad(V(-w / 2, .05, d / 2), V(w / 2, .05, d / 2), V(w / 2, .05, -d / 2), V(-w / 2, .05, -d / 2)), { color: o.color ?? CREAM, flex: o.h ?? 1 }); g.hull(w, .05, d); if (o.tacks) for (const a of [-1, 1]) for (const b of [-1, 1]) g.at(a * (w / 2 - 1.1), .05, b * (d / 2 - 1.1), () => tack(g, OCHRE));
  }, ry);

  // ---- fold-out street, letter grove and wood --------------------------------------------------------------------------------
  lay(53, 34, STREET.x1 - STREET.x0, STREET.z1 - STREET.z0, 0, { tacks: true });
  g.at(53, .06, 34, () => { for (const s of [-1, 1]) { g.stroke([V(-37, 0, s * 4.4), V(37, 0, s * 4.4)], .12, Y); g.stroke([V(-37, 0, s * 4.75), V(37, 0, s * 4.75)], .05, Y); } for (let i = 0; i < 37; i++) g.at(-36 + i * 2, 0, 0, () => { for (const s of [-1, 1]) g.stroke([V(0, 0, s * .25), V(.35, 0, s * 2.2), V(-.1, 0, s * 4.3)], .05, Y, { taper: .7 }); }); });
  const types: HouseOpts[] = [
    { w: 7, h: 8.6, d: 7, roof: 'gable', tile: RED, shutters: BLUE }, { w: 5.4, h: 11.2, d: 6, roof: 'steps', tint: '#f0dfbd', door: BLUE }, { w: 8.2, h: 6.4, d: 7.5, roof: 'hip', tile: BLUE },
    { w: 5, h: 9.2, d: 5, roof: 'cone', tile: RED, door: BLUE }, { w: 6.4, h: 9.6, d: 7, roof: 'gable', tint: '#e8dabd', tile: '#c9bb98' }, { w: 6, h: 8.8, d: 6, roof: 'onion', tile: BLUE }, { w: 7.4, h: 8.4, d: 7, roof: 'steps', tint: '#efe0c4', tile: RED, shutters: RED }];
  const spots: { t: number; x: number; z: number; ry: number }[] = []; for (const s of [-1, 1]) { let x = 77, k = s > 0 ? 3 : 0; while (true) { const t = k++ % types.length, w = types[t].w; if (x - w < 19) break; spots.push({ t, x: x - w / 2, z: STREET.z + s * 5.4, ry: s > 0 ? Math.PI : 0 }); x -= w + .45; } }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), one = V(1, 1, 1);
  /** Fold-outs of one kind. `tall` and `wide` tell how much of the sheet each covers behind its hinge when it lies down. */
  interface Folds { at: { x: number; z: number; ry: number }[]; tall: number[]; wide: number[]; raw: Float32Array; up: THREE.InstancedBufferAttribute }
  const folds: Folds[] = [];
  const stamp = (geo: THREE.BufferGeometry, at: { x: number; z: number; ry: number; s?: number; y?: number }[]) => {
    const o = new THREE.InstancedMesh(geo, fold, at.length), up = new THREE.InstancedBufferAttribute(new Float32Array(at.length), 1); up.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aUp', up); geo.computeBoundingBox(); const b = geo.boundingBox!;
    at.forEach((a, i) => o.setMatrixAt(i, M.compose(V(a.x, a.y ?? .06, a.z), Q.setFromAxisAngle(Y, a.ry), one.clone().multiplyScalar(a.s ?? 1)))); o.frustumCulled = false; scene.add(o);
    folds.push({ at, tall: at.map((a) => b.max.y * (a.s ?? 1)), wide: at.map((a) => (b.max.x - b.min.x) / 2 * (a.s ?? 1)), raw: new Float32Array(at.length), up }); return o; };
  types.forEach((t, i) => { const h = new Ink(100 + i), at = spots.filter((s) => s.t === i); h.paint(paint); h.solid = false; house(h, rng(40 + i), { ...t, glow: 1.5 }); if (at.length) stamp(h.build(), at); at.forEach((a) => col.at(a.x, 0, a.z, () => col.hull(t.w + .5, t.h, 7.5, 0, 0, -3.75), a.ry)); });
  const lp = new Ink(120); lampPost(lp); stamp(lp.build(), Array.from({ length: 12 }, (_, i) => ({ x: 75 - (i >> 1) * 10.4, z: STREET.z + (i % 2 ? 3.7 : -3.7), ry: i % 2 ? Math.PI : 0 }))); for (let i = 0; i < 6; i++) warm(75 - i * 10.4, 3.2, STREET.z, 9, .9);
  const trees = [0, 1, 2].map((k) => { const t = new Ink(130 + k); t.solid = false; paperTree(t, 6, rng(k + 5), k, ['#eadfbe', '#dfe0cf', '#efd2b4'][k]); return t.build(); }), wood: { x: number; z: number; ry: number; s: number }[][] = [[], [], []];
  const plant = (x: number, z: number, k: number, s: number) => { wood[k].push({ x, z, ry: (R() - .5) * .5, s }); col.at(x, 0, z, () => col.hullCyl(.3 * s, 3, 0, 5)); };
  lay(82, -42, 70, 54, 0, { tacks: true });
  const byPen = (x: number, z: number) => { const dx = Math.cos(PEN.ry), dz = -Math.sin(PEN.ry), t = THREE.MathUtils.clamp((x - PEN.x) * dx + (z - PEN.z) * dz, 0, 52); return Math.hypot(x - PEN.x - dx * t, z - PEN.z - dz * t); };   // the pen lies among the trees, not through them
  for (let i = 0; i < 420 && wood.flat().length < 104; i++) { const x = 50 + R() * 64, z = -65 + R() * 50, path = Math.abs(z + 42 + Math.sin(x * .13) * 7), c = Math.hypot(x - 84, z + 42); if (path < 3 || c < 7 || byPen(x, z) < 3.4 || wood.flat().some((t) => Math.hypot(t.x - x, t.z - z) < 3.6)) continue; plant(x, z, R() < .45 ? 1 : R() < .6 ? 0 : 2, .8 + R() * .9); }
  for (let k = 0; k < 7; k++) g.stroke(Array.from({ length: 60 }, (_, i) => { const x = 48 + i / 59 * 68; return V(x, .06, -42 - Math.sin(x * .13) * 7 + (k - 3) * .55); }), k === 3 ? .16 : .06, Y, { taper: .3 });
  lay(-12, 41, 36, 30, .04, { style: ST.script, h: 1.5, tacks: true }); for (let i = 0; i < 9; i++) plant(-26 + (i % 3) * 13 + R() * 4, 31 + (i / 3 | 0) * 9 + R() * 3, i % 3, 1 + R() * .5);
  wood.forEach((at, k) => stamp(trees[k], at));

  // ---- the concertina: six drawn panels, one line from the table to the top of the books --------------------------------------
  const P = (i: number) => V(i % 2 ? 14.1 : 8, 0, 50 - i * 12.6), panels = Array.from({ length: 6 }, (_, i) => new FlatPage(P(i), P(i + 1).sub(P(i)).normalize(), Y, P(i).distanceTo(P(i + 1)), 19)), PW = panels[0].w;
  const sheets = new Ink(1);                                               // standing sheets are walls to who walks past, and nothing to who is drawn on them
  const stand = (p: FlatPage) => { sheets.mat4(p.matrix, () => sheets.hull(p.w, p.h, .08, p.w / 2, 0, 0)); return behind(p); };
  const pageMesh = (p: FlatPage, draw: (g: Ink, dark: boolean) => void, back?: FlatPage) => {
    const s = new Ink(200 + scene.children.length); s.paint(paint); s.solid = false; s.style(ST.paper, () => s.sheet(8, 6, (u, v, q) => q.set(u * p.w, v * p.h, 0), [p.w, p.h])); add(s, sheetMat).applyMatrix4(p.matrix);
    const d = new Ink(300 + scene.children.length); d.paint(paint); d.solid = false; d.flat = true; draw(d, false); add(d, flat).applyMatrix4(p.matrix); if (!back) return;
    // the same drawing from behind: what was left is right
    const n = new Ink(300 + scene.children.length); n.paint(paint); n.solid = false; n.flat = true; n.style(ST.paper, () => n.quad(V(.22, .22, -7.4), V(p.w - .22, .22, -7.4), V(p.w - .22, p.h - .22, -7.4), V(.22, p.h - .22, -7.4), { eu: false, ev: false })); n.mat4(new THREE.Matrix4().makeScale(-1, 1, 1).setPosition(p.w, 0, 0), () => draw(n, true)); add(n, night).applyMatrix4(back.matrix);
  };
  /** A line on the front as it is seen from behind. */
  const mirror = (pts: [number, number, number?][], w: number) => pts.map(([x, y, n]) => [w - x, y, n] as [number, number, number?]), reversed = (pts: [number, number, number?][]) => pts.map((_, i) => { const k = pts.length - 1 - i; return [pts[k][0], pts[k][1], pts[k + 1]?.[2]] as [number, number, number?]; });
  const round = (e: EdgePage, y = 0) => stops(e, [[0, y], [e.w, y]]);
  const stops = (page: Page, pts: [number, number, number?][]): Stop[] => pts.map(([x, y, n]) => ({ page, x, y, n })), legs = (pts: [number, number, number?][]): Leg[] => pts.slice(1).map((b, i) => ({ a: [pts[i][0], pts[i][1]], b: [b[0], b[1]], n: b[2] }));
  const climbPts: [number, number, number?][][] = [[[0, 0], [PW, 0]], [[0, 0], [PW, 0]], [[0, 0], [2.6, 0], [10.6, 4.4, 22], [PW, 4.4]], [[0, 4.4], [4, 4.4], [10.8, 8, 18], [PW, 8]], [[0, 8], [3, 8], [10.6, 12, 20], [PW, 12]], [[0, 12], [PW, 12]]];
  const backdrop = (d: Ink, r: ReturnType<typeof rng>, w: number, base: (x: number) => number, z: number, tops: number, s = .8, glow = 0) => {
    const row = (z: number, s: number, lift: number, tint?: string) => { let x = .95; while (x < w - 2.4) { const t: HouseOpts = { ...types[r() * types.length | 0] }; t.w = Math.min(3.8 + r() * 3.2, (w - .9 - x) / s); if (t.w < 2.6) break; t.h = 4.6 + r() * tops; if (tint) { t.tint = t.tile = tint; t.door = tint; t.shutters = undefined; } const ww = t.w * s; d.at(x + ww / 2, base(x + ww * .8) + lift, z - r() * .3, () => house(d, r, { ...t, back: false, glow }), 0, s); x += ww + .08; } };
    row(z - 2.6, s * .62, 3.6 * s, '#e9dfc6'); row(z, s, 0); };
  const backs = panels.map(stand);
  panels.forEach((p, i) => pageMesh(p, (d, dark) => { const r = rng(60 + i * 7), pts = climbPts[i], yAt = (x: number) => { for (let k = 1; k < pts.length; k++) if (x <= pts[k][0]) return Math.max(pts[k - 1][1], pts[k][1]); return pts[pts.length - 1][1]; };
    plate(d, p.w, p.h); heavens(d, r, p.w, p.h, dark ? { disc: i === 4 ? 'moon' : null, x: 9.6, y: 15.8, r: 1.4, stars: 26 } : { disc: i === 1 ? 'sun' : i === 4 ? 'moon' : null, x: 9.6, y: 15.8, r: 1.4 }); masonry(d, legs(pts)); if (i > 1) masonry(d, legs([[i > 2 ? 0 : 2.6, 0], [PW, 0]])); if (i < 5) backdrop(d, r, p.w, yAt, -2.2, i < 2 ? 6 : i < 4 ? 3 : 1.4, .72, dark ? 1.4 : 0); if (i === 1) d.at(7, 0, -.9, () => { d.at(0, 0, .2, () => door(d, 3, 5.4, RED)); d.style(ST.brick, () => d.box(7, 7.4, 1, 0, 0, -.6)); d.with({ color: '#fbf4e2' }, () => { d.box(7.6, .4, 1.4, 0, 7.4, -.6); d.box(7.2, .2, 1.2, 0, 6.6, -.5); }); });
    if (i === 5) { for (let k = 0; k < 3; k++) d.at(3 + k * 4, 12, -2.4, () => paperTree(d, 4.4, r, k)); } }, backs[i]));
  const climb = new Strip('climb', [...[5, 4, 3, 2, 1, 0].flatMap((i) => stops(backs[i], mirror(reversed(climbPts[i]), PW))), ...round(new EdgePage(backs[0])), ...panels.flatMap((p, i) => stops(p, climbPts[i]))]);
  // along the foot of the far panels, for whoever steps in there: round the edge by the books, and at both ends back to where the stair begins
  const feet = (() => { const pts = (i: number): [number, number, number?][] => [[i > 2 ? 0 : 2.6, 0], [PW, 0]], q = new Strip('foot', [...[2, 3, 4, 5].flatMap((i) => stops(panels[i], pts(i))), ...round(new EdgePage(panels[5])), ...[5, 4, 3, 2].flatMap((i) => stops(backs[i], mirror(reversed(pts(i)), PW)))]), foot = (p: Page, x: number): Gate => ({ into: V(), join: { strip: climb, s: climb.find(p, x, 0)!.s } }); q.ends = [foot(panels[2], 2.6), foot(backs[2], PW - 2.6)]; return q; })();

  // ---- the stack of books and the scroll that leaves it -----------------------------------------------------------------------
  g.at(MESA.x, 0, MESA.z, () => { book(g, MESA.w, 4, MESA.d, '#5f7ba6', { title: false }); g.at(.6, 4, -.4, () => book(g, MESA.w - 2, 4, MESA.d - 1, '#e6d3a8', { title: false }), .015); g.at(0, 8, 0, () => book(g, MESA.w, 4, MESA.d, '#b8432c')); });
  g.at(24, 12, -58, () => { for (const [y, r] of [[0, 5], [.5, 4.3], [1, 3.6]]) g.style(ST.rings, () => g.at(0, y, 0, () => g.lathe([[r, 0], [r, .5], [0, .5]], 40, { collide: false }))); g.hullCyl(5, .5, 0, 16); g.hullCyl(4.3, 1, 0, 16); g.hullCyl(3.6, 1.5, 0, 16); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.at(Math.cos(a) * 3, 1.5, Math.sin(a) * 3, () => g.style(ST.meridian, () => g.lathe([[.34, 0], [.34, .2], [.24, .3], [.21, 3.6], [.34, 3.8], [.34, 4]], 12))); } g.style(ST.meridian, () => g.at(0, 5.5, 0, () => g.with({ collide: false }, () => g.lathe([[3.5, 0], [3.6, .3], [3.2, 1.6], [2, 2.9], [.5, 3.5], [.3, 4.6], [0, 4.7]], 32, { collide: false }))), { color: BLUE }); });
  const bez = (p: number[][], t: number, i: number) => { const u = 1 - t; return u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]; }, C1 = [[-12, 12.08], [-23, 23], [-41, 25], [-54, 14]], C2 = [[-54, 14], [-61.5, 7.6], [-66, .06], [-76, .06]];
  const scrollAt = (s: number): [number, number] => s < .1 ? [-5 - s * 70, 12.08] : s < .58 ? [bez(C1, (s - .1) / .48, 0), bez(C1, (s - .1) / .48, 1)] : s < .96 ? [bez(C2, (s - .58) / .38, 0), bez(C2, (s - .58) / .38, 1)] : [-76 - (s - .96) * 100, .06];
  const SW = 6.4, SZ = -52, scroll = new Ink(400); scroll.paint(paint); scroll.style(ST.script, () => { scroll.sheet(90, 10, (u, v, o) => { const [x, y] = scrollAt(u), k = Math.abs(v * 2 - 1), e = Math.max(0, k - .82) / .18 * THREE.MathUtils.smoothstep(Math.min(u - .09, .95 - u), 0, .07); o.set(x, y + e * e * .8, SZ + (v - .5) * -SW); }, [92, SW], { both: true, collide: true, edge: true }); }, { flex: .8, color: '#f0e2c0' });
  for (const [x, y, sg] of [[-5, 12, 1], [-80, 0, -1]] as const) scroll.at(x, y, SZ, () => scroll.style(ST.paper, () => scroll.sheet(60, 1, (u, v, o) => { const a = u * 3.2 * Math.PI * 2, r = 1.25 - u * .7; o.set(sg * (Math.sin(a) * r), 1.32 - Math.cos(a) * r, (v - .5) * SW); }, [22, SW], { both: true }), { color: '#ead9b4' })); scroll.hull(2.4, 2.4, SW, -4.4, 12, SZ); scroll.hull(2.4, 2.4, SW, -80.8, 0, SZ); add(scroll, solidPrint(ws, { translucency: .7 }));

  // ---- the lake of ink --------------------------------------------------------------------------------------------------------
  const shore = (a: number) => 17 + 1.7 * Math.sin(a * 3 + .5) + 1.1 * Math.sin(a * 5 + 2) + 9 * Math.exp(-((Math.atan2(Math.sin(a + 1.08), Math.cos(a + 1.08))) ** 2) / .05), SHN = 96, sp = Array.from({ length: SHN }, (_, i) => { const a = i / SHN * Math.PI * 2, r = shore(a); return [POOL.x + Math.cos(a) * r, POOL.z + Math.sin(a) * r * .9] as [number, number]; });
  const ink = new Ink(5); ink.style(ST.ink, () => { const p: number[] = [POOL.x, .07, POOL.z], n = [0, 1, 0], ix: number[] = []; sp.forEach(([x, z], i) => { p.push(x, .07, z); n.push(0, 1, 0); ix.push(0, (i + 1) % SHN + 1, i + 1); }); ink.mesh(p, n, ix); }, { color: '#06080f', vary: 0 });
  add(ink, solidPrint(ws, { castShadow: false, finish: `{ float pool = lampPool(vW); vec2 c = vW.xz - vec2(${POOL.x.toFixed(1)}, ${POOL.z.toFixed(1)}); float a = atan(c.y, c.x); vec2 fl = c + vec2(texture(uNoise, vec3(c * .03, uTime * .012)).r, texture(uNoise, vec3(c.yx * .03, uTime * .01)).r) * 5.;
    vec3 n = normalize(vec3((texture(uNoise, vec3(c * .06, uTime * .02)).b - .5) * .12, 1., (texture(uNoise, vec3(c.yx * .06, uTime * .017)).b - .5) * .12)), Rr = reflect(-V, n); float fr = .04 + .96 * pow(1. - sat(dot(n, V)), 5.);
    float ring = rule(length(fl) - uTime * .10, .10 + .30 * fr + .12 * pool, 11.); float gl = pow(sat(dot(Rr, uSunDir)), 260.) * 5. + pow(sat(dot(Rr, uSunDir)), 14.) * .10; col = vec3(.0045, .006, .014) + skyBase(Rr) * fr * .9 + ring * vec3(.50, .47, .40) * (.10 + .5 * fr) * (.35 + .65 * pool) + uSunColor * gl * sh * pool * .30; s.ink = ring * .8; }` }));
  g.style(ST.ink, () => { const pts = sp.map(([x, z]) => V(x, .075, z)); g.stroke([...pts, pts[0]], .5, Y, { color: '#0a0d18' }); });
  for (let i = 0; i < 46; i++) { const a = R() * 6.283, q = shore(a) + .8 + R() * R() * 9, r = .12 + R() * R() * .9; if (Math.abs(POOL.z + Math.sin(a) * q * .9 - SZ) < 4 && Math.cos(a) < 0) continue; g.at(POOL.x + Math.cos(a) * q, .06, POOL.z + Math.sin(a) * q * .9, () => g.style(ST.ink, () => g.lathe([[r, 0], [r * .7, .03], [0, .05]], 14, { collide: false }), { color: '#090c16' })); }
  const bottle = new Ink(6); bottle.paint({ color: '#7f97bd', vary: 0 }); bottle.at(-9, 8.1, -76, () => { bottle.style(ST.meridian, () => { bottle.lathe([[0, 0], [7.4, 0], [8, .6], [8, 12.4], [7.3, 13.6], [3.8, 15.2], [3.6, 17.4], [4.5, 17.6], [4.5, 19.2], [3.9, 19.4], [3.2, 19.2]], 48, { collide: false }); }); bottle.style(ST.script, () => bottle.at(0, 3.2, 0, () => bottle.lathe([[8.06, 0], [8.06, 6.6]], 48, { collide: false })), { color: CREAM, flex: 1 }); bottle.style(ST.ink, () => bottle.lathe([[3.3, 18.9], [0, 18.9]], 24, { collide: false }), { color: '#05070d' }); }, 0, 1, 0, H); bottle.hull(20, 15, 15, -18, 0, -76); add(bottle);
  g.at(-52, 0, -12.5, () => g.style(ST.stipple, () => { g.extrude([[-1.6, 0], [1.6, 0], [1.6, .02], [-1.6, .02]], .1); }), 0);
  const jetty = { a: V(-50.2, 0, -19.6), b: V(-43.4, 0, -46) }, jd = jetty.b.clone().sub(jetty.a).normalize(), jr = Math.atan2(-jd.z, jd.x); g.at(jetty.a.x, 0, jetty.a.z, () => pen(g, 28, 1.3, '#c5452c'), jr);
  const wedge = (x: number, z: number, ry: number, L: number, h: number, w: number, color = CREAM, style: number = ST.stipple) => g.at(x, 0, z, () => { g.style(style, () => { g.quad(V(-w / 2, .02, 0), V(w / 2, .02, 0), V(w / 2, h, -L), V(-w / 2, h, -L), { collide: true }); g.quad(V(w / 2, 0, -L), V(-w / 2, 0, -L), V(-w / 2, h, -L), V(w / 2, h, -L)); for (const s of [-1, 1]) g.mesh([s * w / 2, 0, 0, s * w / 2, 0, -L, s * w / 2, h, -L], [s, 0, 0, s, 0, 0, s, 0, 0], s > 0 ? [0, 1, 2] : [0, 2, 1]); }, { color }); }, ry);
  wedge(jetty.a.x - jd.x * 5.6, jetty.a.z - jd.z * 5.6, Math.atan2(-jd.x, -jd.z), 6, 2.25, 2.2, '#f2e3c2'); col.at(jetty.a.x, 0, jetty.a.z, () => col.hull(28, 2.27, 1.7, 14, 0, 0), jr);
  const boats = [0, 1, 2, 3, 4].map((i) => { const b = new Ink(500 + i); b.paint(paint); b.solid = false; const L = 2.1, w = .85, h = .9; for (const s of [-1, 1]) { b.quad(V(-L, h, 0), V(-L * .62, 0, s * .12), V(L * .62, 0, s * .12), V(L, h, 0)); b.mesh([-L, h, 0, L, h, 0, L * .5, h * .8, s * w, -L * .5, h * .8, s * w], [0, .3, s, 0, .3, s, 0, .3, s, 0, .3, s], [0, 1, 2, 0, 2, 3]); b.mesh([-L * .62, 0, s * .12, L * .62, 0, s * .12, L * .5, h * .8, s * w, -L * .5, h * .8, s * w], [0, -.3, s, 0, -.3, s, 0, -.3, s, 0, -.3, s], [0, 1, 2, 0, 2, 3]); } b.mesh([-.9, h * .5, 0, .9, h * .5, 0, 0, 2.3, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2], { edge: [0, 0, 1.8, 0, 1.8, 0, 1.8, 0, .9, 1.8, 1.8, 0] }); const m = add(b, sheetMat); return m; });

  // ---- the open book, its turning leaf ---------------------------------------------------------------------------------------
  const bx = BOOK.x, by = BOOK.y, bz = BOOK.z, bw = BOOK.w, bh = BOOK.h, mid = bz - bh / 2;
  g.style(ST.cloth, () => g.box(bw * 2 + 3, .3, bh + 1.6, bx, 0, mid), { color: '#3f5c8a' }); g.style(ST.pages, () => { for (const s of [-1, 1]) g.box(bw + .4, by - .34, bh + .3, bx + s * (bw / 2 + .2), .3, mid, 0, true); }, { color: '#fbf4e2' });
  const still = (o: THREE.Vector3, draw: (d: Ink) => void) => pageMesh(new FlatPage(o, V(1, 0, 0), V(0, 0, -1), bw, bh), draw), textBlock = (d: Ink, x: number, y: number, w: number, h: number, s = .62) => d.style(ST.script, () => d.at(x, y, -6.5, () => d.quad(V(), V(w), V(w, h), V(0, h), { eu: false, ev: false })), { flex: s });
  still(V(bx - bw, by, bz), (d) => { plate(d, bw, bh); heavens(d, rng(7), bw, bh, { disc: 'moon', x: 12.5, y: 27, r: 3.4 }); textBlock(d, 3, 3, 19, 17); }); still(V(bx, by, bz), (d) => { plate(d, bw, bh); textBlock(d, 3, 21, 19, 12); d.at(12.5, 3.2, -1, () => house(d, rng(9), { w: 8, h: 9, d: 5, roof: 'onion', tile: RED, back: false })); });
  const lo = V(bx, by + .06, bz), recto = new Leaf(lo, bw, bh, false), verso = new Leaf(lo, bw, bh, true);
  const leafMat = (back: boolean) => pagePrint(ws, { translucency: .8, vertex: `lead = 0.; { float a = uLeaf.x, k = (uLeaf.y - a) / uLeaf.z, u = ${back ? 'uLeaf.z - p.x' : 'p.x'}, f = a + k * u; vec2 q = abs(k) < 1e-5 ? vec2(cos(a), sin(a)) * u : vec2(sin(f) - sin(a), cos(a) - cos(f)) / k; vec3 n = vec3(-sin(f), cos(f), 0.) * ${back ? '-1.' : '1.'}; float up = p.z - .03 + ${back ? '.03' : '.03'} + min(abs(k) * 1.2, .16) * step(.5, aMat.w - ${(ST.paper + .5).toFixed(1)} + 9. * step(aMat.w, .5)); p = vec3(q.x, q.y, -p.y) + n * up; nrm = n; }` });
  const upPts: [number, number, number?][] = [[23, 2], [15, 2], [6, 8, 30], [2.6, 8], [6, 8], [15.4, 14, 30], [22, 14], [19, 14], [9.6, 20, 30], [2.6, 20], [7, 20], [17, 26.6, 33], [23.6, 26.6]], downPts: [number, number, number?][] = [[1.4, 26.6], [6, 26.6], [15.6, 20.2, 32], [22.4, 20.2], [18.4, 20.2], [9, 14, 31], [2.6, 14], [6, 14], [15.4, 8, 30], [22, 8], [18.6, 8], [9.6, 2, 30], [2, 2]];
  const leafMeshes = ([[false, upPts], [true, downPts]] as const).map(([back, pts]) => { const d = new Ink(back ? 611 : 610); d.paint(paint); d.solid = false; d.flat = true; d.style(ST.paper, () => d.at(0, 0, -7.4, () => d.sheet(48, 2, (u, v, o) => o.set(u * bw, v * bh, 0), [bw, bh])));
    plate(d, bw, bh); masonry(d, legs(pts as any), { slab: true, tint: back ? '#eadbb8' : CREAM }); const r = rng(back ? 71 : 70); for (const y of [2, 8, 14, 20]) for (let i = 0; i < 6; i++) d.at(2.95 + i * 3.82, y, -5.6 - (y / 6) * .1, () => archBay(d, { w: 3.82, h: 5.5, d: .5, pier: .55, spring: 3.4, trim: '#efe4c8', collide: false })); d.style(ST.stipple, () => d.at(0, 0, -6.6, () => d.quad(V(1, 1.6), V(bw - 1, 1.6), V(bw - 1, 25.8), V(1, 25.8))), { color: '#cfc3a4' });
    for (const [x, y, k] of back ? [[4, 29.4, 0], [19, 23, 1], [5, 16.6, 2], [12.4, 3, 0]] : [[20, 5, 1], [4, 11, 0], [20, 17, 2], [5, 23, 1]]) d.at(x, y - 2.6, -2.5, () => paperTree(d, 4, r, k)); textBlock(d, back ? 9 : 2.2, back ? 30 : 29.6, 13, 4.6, .55); d.at(back ? 20 : 12, back ? 9 : 27.6, -3, () => house(d, r, { w: 4.4, h: 5, d: 3, roof: back ? 'cone' : 'gable', tile: back ? BLUE : RED, back: false }), 0, .8);
    const m = add(d, leafMat(back)); m.geometry = bendable(m.geometry, 1.4); m.position.copy(lo); m.frustumCulled = false; return m; });
  const up = new Strip('up', stops(recto, upPts)), down = new Strip('down', stops(verso, downPts));
  wedge(bx + 23, bz + 7, 0, 7.1, by, 4, '#efe0bc'); wedge(bx - 23, bz + 7, 0, 7.1, by, 4, '#efe0bc');

  // ---- drawings on the line, joined by doors ----------------------------------------------------------------------------------
  const first = new FlatPage(V(-46, 0, 70), V(1, 0, 0), Y, 24, 16), HY = 7.5, prints = [0, 1, 2].map((i) => new FlatPage(V(-12 + i * 26, HY, 72), V(1, 0, 0), Y, 22, 15)), hung = [first, ...prints], hungBack = hung.map(stand);
  const dPts: [number, number, number?][][] = [[[5, 0], [14.6, 5.4, 27], [21, 5.4]], [[2.2, 2], [8, 2], [16, 6.4, 22], [20, 6.4]], [[2, 6.4], [7, 6.4], [15, 2.2, 21], [20, 2.2]], [[2, 5], [7.4, 5], [13.6, 1.56, 17], [22, 1.56]]];
  hung.forEach((p, i) => pageMesh(p, (d, dark) => { const r = rng(140 + i * 3), pts = dPts[i], a = pts[0], b = pts[pts.length - 1]; plate(d, p.w, p.h); heavens(d, r, p.w, p.h, { disc: dark || i % 2 ? 'moon' : 'sun', x: [18, 5, 16, 6][i], y: 12.4, r: 1.5, stars: dark ? 30 : 0 }); if (!i) masonry(d, legs([[0, 0], [p.w, 0]])); masonry(d, legs(pts));
    if (i > 0) d.at(a[0], a[1], -.9, () => door(d, 1.7, 3.1, BLUE)); if (i < 3) d.at(b[0], b[1], -.9, () => door(d, 1.7, 3.1, RED)); if (i > 0) for (const [x, y] of [[a[0], a[1]], ...(i < 3 ? [[b[0], b[1]]] : [])]) d.style(ST.brick, () => d.at(x, y, -1.4, () => d.extrude([[-1.6, 0], [1.6, 0], [1.6, 4.1], [0, 5.2], [-1.6, 4.1]], .5))); else d.style(ST.brick, () => d.at(b[0], b[1], -1.4, () => d.extrude([[-1.6, 0], [1.6, 0], [1.6, 4.1], [0, 5.2], [-1.6, 4.1]], .5)));
    if (i === 0) backdrop(d, r, 16, (x) => (x < 5 ? 0 : 0), -4.2, 4, .8, dark ? 1.4 : 0); if (i === 1) for (let k = 0; k < 6; k++) d.at(2.4 + k * 3.4, k > 3 ? 6.4 : k > 1 ? 2 : 2, -3.4 - k * .1, () => paperTree(d, 5 + r() * 2.6, r, k % 3)); if (i === 2) backdrop(d, r, 20, () => 2.2, -4.2, 3, .74, dark ? 1.4 : 0); if (i === 3) for (let k = 0; k < 3; k++) d.at(9 + k * 4.4, 1.56, -3.6, () => house(d, r, { ...types[(k * 2 + 1) % 7], w: 4.4, h: 5 + k, back: false, glow: dark ? 1.4 : 0 }), 0, .8); }, hungBack[i]));
  /** Once round a sheet: along the front, round the edge, along the back and round the other edge. */
  const loop = (name: string, p: FlatPage, q: FlatPage, pts: [number, number, number?][]) => new Strip(name, [...stops(p, pts), ...round(new EdgePage(p)), ...stops(q, reversed(mirror(pts, p.w))), ...round(new EdgePage(q))], true);
  const S = [hung, hungBack].map((side, b) => side.map((p, i) => new Strip(`print${i}`, stops(p, b ? mirror(dPts[i], p.w) : dPts[i])))), quay = loop('quay', first, hungBack[0], [[0, 0], [24, 0]]);
  S.forEach(([stair], b) => { const f = quay.find(b ? hungBack[0] : first, b ? 19 : 5, 0)!; quay.branches.push({ s: f.s, strip: stair }); stair.ends[0] = { into: V(), join: { strip: quay, s: f.s } }; });

  // ---- the first drawing: it stands beside the way down from the door ---------------------------------------------------------------
  const hello = new FlatPage(V(84, 0, 32.4), V(0, 0, -1), Y, 14, 11), helloBack = stand(hello), hPts: [number, number, number?][] = [[0, 0], [3.4, 0], [5.8, 1.82, 7], [8.4, 1.82], [10.8, 0, 7], [14, 0]], bridge = loop('bridge', hello, helloBack, hPts);
  pageMesh(hello, (d, dark) => { const r = rng(12); plate(d, 14, 11); heavens(d, r, 14, 11, { disc: dark ? 'moon' : 'sun', x: 3.6, y: 8.6, r: 1.15, stars: dark ? 24 : 0 }); masonry(d, legs(hPts)); d.at(3.2, 0, -3.4, () => house(d, r, { ...types[4], h: 4.4, back: false, glow: 1.4 }), 0, .62); d.at(7.1, 0, -4, () => house(d, r, { ...types[3], h: 5, back: false, glow: 1.4 }), 0, .66); d.at(11, 0, -3.5, () => house(d, r, { ...types[5], h: 4, back: false, glow: 1.4 }), 0, .62); d.at(1.2, 0, -2.6, () => paperTree(d, 3.4, r, 1)); }, helloBack);
  const line = new Ink(7); line.paint(paint); for (let i = 0; i < 4; i++) line.at(-14 + i * 26, 0, 70, () => { line.style(ST.stipple, () => line.box(4.6, 2, 3.4, 0, 0, 0), { color: i % 2 ? '#e9b9a4' : CREAM }); line.at(0, 2.6, 0, () => pencil(line, 30, .62, i % 2 ? RED : BLUE)); });
  line.style(ST.ink, () => line.tube(Array.from({ length: 90 }, (_, i) => { const x = -14 + i / 89 * 78, k = ((x + 14) / 26) % 1; return V(x, 23.6 - Math.sin(k * Math.PI) * .7, 71 + Math.sin(k * Math.PI)); }), .11, 6), { color: INK });
  prints.forEach((p) => { for (const x of [2, 11, 20]) line.at(p.o.x + x, HY + 14.2, 72, () => { line.with({ color: OCHRE, collide: false }, () => { for (const s of [-1, 1]) line.at(0, 0, s * .22, () => line.extrude([[-.28, 0], [.28, 0], [.34, 1.9], [.16, 2.4], [-.16, 2.4], [-.34, 1.9]], .26)); line.style(ST.metal, () => line.box(.8, .16, .9, 0, 1.3, 0)); }); }); });
  line.at(-46, 0, 70, () => { for (const x of [1.4, 22.6]) line.with({ collide: false }, () => line.style(ST.metal, () => line.box(.5, .1, 2.2, x, .03, 0, 0, false), { color: OCHRE })); }); for (const z of [30.6, 20.2]) line.style(ST.metal, () => line.box(2.2, .1, .5, 84, .08, z, 0, false), { color: OCHRE }); add(line);
  const KS = { x: 76, z: 72, y: 9 }; g.at(KS.x, 0, KS.z, () => { book(g, 25, 3.2, 21, '#dcc89a', { title: false }); g.at(0, 3.2, 0, () => book(g, 24, 2.8, 20, '#4d6f9e', { title: false }), .02); g.at(0, 6, 0, () => book(g, 25, 3, 21, '#ded0ab')); });
  const ramp = (a: THREE.Vector3, b: THREE.Vector3, w: number, draw: (L: number) => void) => { const d = b.clone().sub(a), L = d.length(), x = d.clone().normalize(), z = V().crossVectors(x, Y).normalize(), y = V().crossVectors(z, x); g.mat4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a), () => { draw(L); g.hull(L, .3, w, L / 2, -.3, 0); }); };
  const ruler = (L: number, w: number) => { g.with({ color: '#ecd6a2', collide: false }, () => g.style(ST.hatch, () => g.box(L, .28, w, L / 2, -.29, 0, 0, false))); for (let i = 1; i < L * 2.5; i++) g.style(ST.ink, () => g.box(i % 10 ? .05 : .09, .02, i % 10 ? (i % 5 ? .6 : 1) : 1.5, i * .4, -.005, w / 2 - (i % 10 ? (i % 5 ? .3 : .5) : .75), 0, false), { color: INK }); };
  ramp(V(88, 9.03, 65), V(119, .05, 58), 2.2, (L) => ruler(L, 2.6));

  // ---- the street that is deeper than its sheet -------------------------------------------------------------------------------
  const cx = CARD.x, cz = CARD.z, card = new Ink(8); card.paint(paint); card.at(cx, 0, cz, () => { const w = CARD.w / 2, o = CARD.open; card.extrude([[-w, 0], [-o, 0], [-o, CARD.top], [o, CARD.top], [o, 0], [w, 0], [w, CARD.h], [-w, CARD.h]], .06);  card.at(0, CARD.top, .04, () => card.style(ST.ink, () => { for (let i = 0; i < 24; i++) card.at(-5.5 + i * .48, .5, 0, () => card.box(.28, .05, .02, 0, 0, 0)); }, { color: RED })); }, H); add(card, sheetMat); 
  // the back of it: a town wall at night, with the gate that is the far end of the street
  { const w = CARD.w, h = CARD.h, m = w / 2, d = new Ink(12), r = rng(31), { half, spring } = ARCH; d.paint(paint); d.solid = false; d.flat = true; d.style(ST.paper, () => d.quad(V(0, 0, -7.4), V(w, 0, -7.4), V(w, h, -7.4), V(0, h, -7.4), { eu: false, ev: false })); plate(d, w, h); heavens(d, r, w, h, { disc: 'moon', x: 2.9, y: 10.6, r: 1, stars: 26 });
    for (const [x, t, k, s] of [[2.4, 3, 5.2, .7], [12.4, 5, 5, .7]] as const) d.at(x, 0, -5, () => house(d, r, { ...types[t], h: k, back: false, glow: 1 }), 0, s); d.style(ST.brick, () => d.box(w, 4.6, .8, m, 0, -2)); for (let i = 0; i < 15; i++) d.style(ST.brick, () => d.box(.56, .5, .8, .5 + i, 4.6, -2));
    d.style(ST.brick, () => d.box(7.4, 7.6, 1, m, 0, -1.4)); d.with({ color: '#fbf4e2' }, () => { d.box(7.9, .4, 1.3, m, 7.6, -1.3); d.at(m, 0, -.6, () => d.extrude([...arc(0, spring, half + .5, 0, Math.PI, 18), [-half - .5, 0], [-half, 0], ...arc(0, spring, half, Math.PI, 0, 18), [half, 0], [half + .5, 0]] as [number, number][], .3)); }); for (const s of [-1, 1]) d.at(m + s * 2.9, 6.1, -.7, () => pane(d, .7, 1, { arched: true, glow: 1.4 }));
    add(d, nightPrint(ws, { surface: BACK })).applyMatrix4(new FlatPage(V(cx - .03, 0, cz - m), V(0, 0, 1), Y, w, h).matrix); }
  const inner = new Ink(9), deepX = (d: number) => cx - d; inner.paint(paint); inner.style(ST.hatch, () => inner.quad(V(cx, .08, cz + 6.6), V(cx, .08, cz - 6.6), V(cx - CARD.deep, .08, cz - 6.6), V(cx - CARD.deep, .08, cz + 6.6), { ev: false }), { color: '#eddfbf' });
  for (let i = 0; i < 46; i++) for (let j = 0; j < 9; j++) if ((i * 7 + j * 3) % 5) inner.style(ST.stipple, () => inner.box(.9, .03, .72, cx - .5 - i, .08, cz - 3.1 + j * .78, 0, false), { color: (i + j) % 2 ? '#e4d3ac' : '#f6ecd3' });
  // both rows begin a little way in: whatever reaches the sheet itself is cut off there, and a house without its end wall is hollow
  const dz = [1.2, .6]; ([-1, 1] as const).forEach((s, si) => { let k = 0; while (dz[si] < CARD.deep - 5) { const t = types[(k * 3 + si * 2) % 7]; k++; inner.at(deepX(dz[si] + t.w / 2), .08, cz + s * 4.4, () => house(inner, rng(900 + k + si * 20), { ...t, h: Math.min(t.h, 9), d: 2.2, glow: 1.4, back: false }), s > 0 ? Math.PI : 0); dz[si] += t.w + .1; } });
  inner.at(cx - CARD.deep, 0, cz, () => { inner.style(ST.paper, () => inner.quad(V(0, 0, 6.7), V(0, 0, -6.7), V(0, 22, -6.7), V(0, 22, 6.7), { eu: false, ev: false }), { color: '#f7e6bd' }); inner.at(.3, .08, 0, () => { inner.at(0, 0, 0, () => archBay(inner, { w: 8.6, h: 8, d: 1, pier: 1.8, spring: 3.4, trim: '#fbf4e2' })); inner.at(0, 8, 0, () => inner.style(ST.meridian, () => inner.lathe([[4, 0], [4.3, .6], [3.8, 2.6], [2.2, 4.6], [.5, 5.6], [0, 7.5]], 32), { color: BLUE })); }, H); });
  inner.quad(V(cx, 0, cz + 6.65), V(cx - CARD.deep, 0, cz + 6.65), V(cx - CARD.deep, 22, cz + 6.65), V(cx, 22, cz + 6.65), { eu: false, ev: false }); inner.quad(V(cx - CARD.deep, 0, cz - 6.65), V(cx, 0, cz - 6.65), V(cx, 22, cz - 6.65), V(cx - CARD.deep, 22, cz - 6.65), { eu: false, ev: false });
  inner.quad(V(cx, 22, cz + 6.7), V(cx - CARD.deep, 22, cz + 6.7), V(cx - CARD.deep, 22, cz - 6.7), V(cx, 22, cz - 6.7), { eu: false, ev: false });
  const street = add(inner, solidPrint(ws, { castShadow: false, side: THREE.DoubleSide, common: '#define STREET\n', vertex: 'vFlat = .55;', surface: `if (vW.x < ${(cx - CARD.deep + .9).toFixed(2)} && inArch(vW.zy)) discard;` }));
  const inCol = new Ink(10), end = cx - CARD.deep; inCol.hull(CARD.deep + 24, 1, 13.4, cx - CARD.deep / 2, -.92, cz); for (const s of [-1, 1]) { inCol.hull(CARD.deep, 14, 1, cx - CARD.deep / 2, 0, cz + s * 5.1); inCol.hull(.9, 14, 3, end + .45, 0, cz + s * (ARCH.half + 1.5)); } inCol.hull(.9, 8, 13, end + .45, ARCH.spring + ARCH.half, cz); const innerCol = new Collider(inCol.collision()); for (let i = 0; i < 4; i++) warm(cx - 7 - i * 11, 4.4, cz, 13, 1.9);
  const kept = V(end + 5, .1, cz), card3 = new DeepCard(U, scene, street, kept);

  // ---- things left lying about --------------------------------------------------------------------------------------------------
  lay(-14, -4, 36, 42, 0, { tacks: true }); g.at(-14, .06, -4, () => { // a construction in progress under the dividers
    const cir = (x: number, z: number, r: number, a0: number, a1: number, w: number, c = INK) => g.stroke(Array.from({ length: 64 }, (_, i) => { const a = a0 + (a1 - a0) * i / 63; return V(x + Math.cos(a) * r, .004, z + Math.sin(a) * r); }), w, Y, { color: c }); const T = Math.PI * 2; for (const r of [14, 13.7]) cir(0, 0, r, 0, T, r > 13.9 ? .16 : .05); for (let i = 0; i < 6; i++) { const a = i / 6 * T; cir(Math.cos(a) * 7, Math.sin(a) * 7, 7, 0, T, .07); cir(Math.cos(a) * 14, Math.sin(a) * 14, 14, a + Math.PI - 1.05, a + Math.PI + 1.05, .07, i % 2 ? INK : RED); } for (let i = 0; i < 12; i++) { const a = i / 12 * T + .26; g.stroke([V(Math.cos(a) * 2, 0, Math.sin(a) * 2), V(Math.cos(a) * 17, 0, Math.sin(a) * 17)], .035, Y); } });
  g.at(-14, 0, -4, () => dividers(g, 44, 14), .5);
  g.at(24, 0, -4, () => { g.at(0, .3, 0, () => ruler(76, 6)); g.hull(76, .3, 6, 38, 0, 0); }, .05);
  g.at(-34, 0, 47, () => pencil(g, 1, 1, RED, false), 0, .0001); g.at(-126, .95, 40, () => pencil(g, 44, .95, BLUE, false), -.42, 1, 0, -H); g.at(PEN.x, 0, PEN.z, () => pen(g, 52, 1.5, '#56709b'), PEN.ry);
  g.at(-122, 0, -20, () => burin(g, 2.1), .3); g.at(-124, 0, -30, () => burin(g, 1.8), .16); g.at(36, 0, -78, () => burin(g, 2), .12);
  const heap = (x: number, z: number, n: number, seed: number) => { const r = rng(seed); let a = x; for (let i = 0; i < n; i++) { const w = 3 + r() * 4, h = 17 + r() * 15, d = 11 + r() * 4, c = [DIM, '#b8432c', '#5f7ba6', '#e6d3a8', '#3a4b6e', '#cdb88a'][r() * 6 | 0]; g.at(a + w / 2, 0, z + d / 2, () => { g.with({ collide: false }, () => g.style(ST.cloth, () => g.box(w, h, d, 0, 0, 0), { color: c })); g.hull(w + .3, h, d, 0, 0, 0); g.with({ color: OCHRE, collide: false }, () => { for (const y of [.12, .18, .76, .82]) g.box(w + .2, .3, d + .2, 0, h * y, 0); }); g.style(ST.pages, () => g.box(w - 1, .1, d - 1, 0, h, 0), { color: '#fbf4e2' }); g.style(ST.script, () => g.quad(V(-w * .34, h * .3, d / 2 + .12), V(w * .34, h * .3, d / 2 + .12), V(w * .34, h * .7, d / 2 + .12), V(-w * .34, h * .7, d / 2 + .12)), { color: CREAM, flex: .95 }); }, 0, 1, 0, i === n - 1 ? -.13 : 0); if (i === n - 1) g.hull(w / 2, h, d, a + w / 4, 0, z + d / 2); a += w + .15; } };   // no slits between them, nor under the one that leans
  heap(-131.8, -TZ, 13, 5); heap(46, -TZ, 14, 6);   // right against the edge: nobody can go behind them
  for (const [x, z, r] of [[36, 72, 0], [126, 66, 1.8], [126, -72, 2.4], [-96, 36, 1.7], [-24, 24, 1.3], [40, -10.4, 1.4], [-70, -16, 1.9], [24, -20, 1.1], [98, 4, 1.5]]) if (r) g.at(x, 0, z, () => crumple(g, r, R), R() * 6);
  for (let i = 0; i < 12; i++) g.at(-30 + R() * 16, 0, 60 + R() * 4 - (i % 3) * 1.4, () => shaving(g, .5 + R() * .7, 1.2 + R(), .8), R() * 6);
  g.at(-90, 0, 41, () => { g.style(ST.stipple, () => g.lathe([[4.6, 0], [4.9, .3], [4.4, .7], [3.5, .8], [3.4, .5], [0, .45]], 40, {}), { color: RED }); g.at(0, .47, 0, () => g.with({ color: '#e8654a', collide: false }, () => g.extrude([[-1, -.5], [-.35, -.62], [0, -1], [.35, -.62], [1, -.5], [.72, 0], [1, .5], [.35, .38], [0, .02], [-.35, .38], [-1, .5], [-.72, 0]].map(([x, y]) => [x * 2.4, y * 2.4] as [number, number]), .5)), 0, 1, -H); }); // the seal of this place
  lay(-100, 18, 20, 15, .3, { style: ST.script, h: 1.1 }); lay(112, -4, 22, 16, -.24, { style: ST.script, h: .9 }); lay(30, 73, 30, 17, .05, { style: ST.script, h: 1.2 }); lay(-98, 78, 24, 12, -.08, { style: ST.script, h: .8 }); lay(-66, -30, 16, 20, .4);
  g.at(112, 0, 34, () => book(g, 26, 5, 30, '#3f5c8a')); 
  // the way down from the door is as wide as a street: a sheet that slid off the book, with a stair drawn on it
  { const at = (u: number): [number, number] => { const x = 102 - u * 16.4; return [x, .1 + 4.96 * (1 - THREE.MathUtils.smoothstep(u, .14, 1))]; }, z0 = 23, z1 = 45; g.style(ST.paper, () => g.sheet(40, 2, (u, v, o) => { const [x, y] = at(u); o.set(x, y, z0 + v * (z1 - z0)); }, [17.6, z1 - z0], { both: true, collide: true }));
    for (let i = 6; i < 38; i++) { const [x, y] = at(i / 40), w = 5 + (i - 6) * .1; g.stroke([V(x, y + .02, 34 - w), V(x, y + .02, 34), V(x, y + .02, 34 + w)], i % 4 ? .035 : .08, Y); } for (const s of [-1, 1]) g.stroke(Array.from({ length: 32 }, (_, k) => { const [x, y] = at((k + 6) / 40); return V(x, y + .025, 34 + s * (5.3 + k * .1)); }), .14, Y, { color: RED });
    for (const z of [z0, z1]) for (let i = 0; i < 20; i++) { const [x, y] = at(i / 20), [x2, y2] = at((i + 1) / 20); col.hullQuad([x, -.1, z], [x, y - .02, z], [x2, y2 - .02, z], [x2, -.1, z]); }
    for (const t of [.12, .3, .6, 1, 1.5]) for (let i = 0; i < 18; i++) { const [x, y] = at(i / 20), [x2, y2] = at((i + 1) / 20), a = Math.max(-.1, y - t), b = Math.max(-.1, y2 - t); col.hullQuad([x, a, z0], [x, a, z1], [x2, b, z1], [x2, b, z0]); } }   // thick enough to keep the eye above it
   lay(112, 34, 15, 11, -.12, { y: 5.02, style: ST.script, h: .42 });

  // candle ends along the side the lamp does not reach
  for (const [x, z, h, r] of [[124, 57, 4.6, 1.5], [128.4, 13, 2.6, 1.2], [121.6, 7, 6.2, 1.6], [127.6, -18, 3.4, 1.3], [118, -30, 5, 1.4], [-126, 62, 4.2, 1.5]]) { g.at(x, 0, z, () => {
      g.style(ST.rings, () => g.lathe([[r * 1.9, 0], [r * 2.1, .14], [r * 1.8, .3], [r * 1.3, .34], [r * 1.08, .7], [r, 1.2], [r, h], [r * .86, h + .1], [r * .5, h - .12], [0, h - .16]], 32, { collide: false }), { color: '#f3e3bd' }); g.hullCyl(r, h, 0, 12); g.hullCyl(r * 2, .3, 0, 12);
      g.with({ collide: false }, () => { for (let i = 0; i < 5; i++) { const a = i * 1.35 + x, l = .8 + (i * .37 % 1) * h * .5; g.at(Math.cos(a) * r, h - l, Math.sin(a) * r, () => g.lathe([[0, 0], [.17, .1], [.13, l], [0, l + .05]], 8, { collide: false })); } g.style(ST.ink, () => g.cyl(.05, .5, 0, h - .16, 0, 6)); g.with({ glow: 5, color: '#ffc46a' }, () => g.at(0, h + .28, 0, () => g.lathe([[0, 0], [.17, .16], [.2, .34], [.1, .7], [0, 1.05]], 12, { collide: false }))); }); }); warm(x, h + 1.6, z, 26, 13); }
  add(g);
  const lampG = new Ink(11), head = V(-90, 66, 20); deskLamp(lampG, V(-117, 0, 8), V(-128, 58, -14), head, V(...SUN).normalize().negate()); const lampMesh = add(lampG, unshadowed); col.at(-117, 0, 8, () => col.hullCyl(13, 3, 0, 20));
  // the beam: two shells of air that only add light
  const beamM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: {}, vertexShader: 'out vec3 vN2, vV; out float vT; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vN2 = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; vT = uv.y; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'precision highp float; in vec3 vN2, vV; in float vT; layout(location = 0) out vec4 o; void main(){ float r = abs(dot(normalize(vN2), normalize(vV))); o = vec4(vec3(1., .70, .36) * pow(r, 2.2) * pow(vT, 2.6) * .16, 0.); }' });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(15, 92, 150, 64, 1, true), beamM); beam.position.copy(head).addScaledVector(V(...SUN).normalize(), -90); beam.quaternion.setFromUnitVectors(Y, V(...SUN).normalize()); beam.layers.set(2); beam.frustumCulled = false; scene.add(beam);

  // the gate: a card that stands on two feet, with a round sheet in it that tears
  const begin = { p: V(108, 5.08, 34), fwd: V(-1, 0, -.02).normalize() }, onward = { ...besides(begin, [4, 1.5], [.26, .97]), r: 1.35, mid: 1.5, cover: TEAR, paper: true };
  { const q = new Ink(71), hole = Array.from({ length: 56 }, (_, i): [number, number] => { const a = i / 56 * Math.PI * 2; return [Math.cos(a) * onward.r, onward.mid + Math.sin(a) * onward.r]; }); q.paint(paint); q.at(onward.at.x, onward.at.y, onward.at.z, () => { q.extrude([[-1.95, 0], [1.95, 0], [1.95, 2.7], [1.55, 3.15], [.5, 3.15], [0, 3.6], [-.5, 3.15], [-1.55, 3.15], [-1.95, 2.7]], .07, { holes: [hole], collide: false }); for (const s of [-1, 1]) q.at(s * 1.72, 0, 0, () => q.extrude([[-.75, 0], [.75, 0], [0, 1.5]], .05, { collide: false }), Math.PI / 2); }, facing(onward.into)); add(q).userData.gate = true;
    col.at(onward.at.x, onward.at.y, onward.at.z, () => { for (const s of [-1, 1]) col.hull(.6, 3, .3, s * (onward.r + .3), 0, 0); }, facing(onward.into)); }
  col.cpos.push(...table.cpos, ...g.cpos, ...line.cpos, ...bottle.cpos, ...scroll.cpos); const collider = new Collider(col.collision()); col.cpos.push(...sheets.cpos); const walled = new Collider(col.collision()), gate = new Onward(onward, scene, collider, walled);

  // ---- life ----------------------------------------------------------------------------------------------------------------------
  const map = new TableMap(scene, ws, U, { x: MAP.x, z: MAP.z, w: MAP.w * 2, d: MAP.d * 2, tx: TX, tz: TZ }); map.hidden.push(lampMesh);
  const snails = ([[60, 34, 3], [70, -44, 5], [-94, -34, 7], [-20, 60, 9], [20, -40, 11]] as const).map(([x, z, s]) => { const q = new ScrollSnail(ws, V(x, 0, z), s); scene.add(q.root); return q; });
  const flock = new Foldwings(ws, 34, { center: V(-16, 24, -6), radius: 26, height: 12, colors: ['#fbf4e2', '#f3e8cd', '#d2452a'], size: 1.1 }); scene.add(flock.mesh);

  // ---- being drawn -----------------------------------------------------------------------------------------------------------------
  const strips = [bridge, quay, climb, feet, up, down, ...S.flat()], G = (into: THREE.Vector3, o: Partial<Gate> = {}): Gate => ({ into, ...o }), top = { out: V(P(6).x - .2, MESA.y, P(6).z - 1.6), face: V(0, 0, -1) };
  climb.ends = [G(panels[5].X.clone().negate(), top), G(panels[5].X.clone().negate(), top)];
  up.ends = [G(V(0, 0, -1), { out: V(bx + 23, by, bz - .9), face: V(0, 0, 1) }), G(V(-1, 0, 0), { act: () => { turning = turning || 1; return true; } })];
  down.ends = [null, G(V(0, 0, -1), { out: V(bx - 23, by, bz - .9), face: V(0, 0, 1) })];
  const L = V(-1, 0, 0), E = V(1);
  for (const q of S) { q[0].ends[1] = G(L, { link: { strip: q[1], end: 0 } }); q[1].ends = [G(E, { link: { strip: q[0], end: 1 } }), G(L, { link: { strip: q[2], end: 0 } })]; q[2].ends = [G(E, { link: { strip: q[1], end: 1 } }), G(L, { link: { strip: q[3], end: 0 } })]; q[3].ends = [G(E, { link: { strip: q[2], end: 1 } }), G(L, { out: V(63.6 + 1.6, KS.y + .02, 72), face: V(1, 0, 0) })]; }
  /** Every face a solid walker can push against, with the lines that run over it. */
  const faces = [hello, helloBack, ...hung, ...hungBack, ...panels, ...backs].map((p) => ({ p, lines: strips.filter((q) => q.stops.some((x) => x.page === p)) })), dark = new Set<Page>([helloBack, ...hungBack, ...backs]);

  /** `from` is how high the walker came in, `left` the face from which they last went round an edge, `round` how far they have gone since, or -1, `key` the way they hold on to while they follow the line, seen from the eye. */
  type Drawn = { strip: Strip; s: number; dir: number; walked: number; from: number; left: Page | null; round: number; key: number };
  type Frame = ReturnType<Strip['at']>;
  let drawn: Drawn | null = null, press = 0, coolT = 0, turning = 0, riding = false, sinceDoor = -1, inked = 0, mapWalk = 0, mapped = false, slide = V(), lastPage: { p: THREE.Vector3; N: THREE.Vector3; Y: THREE.Vector3 } = { p: V(), N: V(0, 0, 1), Y: Y.clone() }, woke = game.finished('paper') ? 1e4 : 0; const wokeAt = V();
  const flatInk = figureInk(ws), spare = new THREE.Mesh(new THREE.PlaneGeometry(.01, .01), flatInk); spare.visible = false; scene.add(spare); // nobody wears it yet, but it has to be ready
  const ownInk = new Map<THREE.Mesh, THREE.Material>(), ahead = V(0, 0, -1), footing: Footing = { mode: 'fixed', edge: 'hold' };
  const basis = (f: { X: THREE.Vector3; Y: THREE.Vector3; N: THREE.Vector3; p: THREE.Vector3 }) => new THREE.Matrix4().makeBasis(f.X, f.Y, f.N).setPosition(f.p), carry = (a: Frame, b: Frame) => basis(b).multiply(basis(a).invert());
  const enter = (k: Game['walker'], strip: Strip, s: number, dir: number) => { const f = strip.at(s, dir); drawn = { strip, s, dir, walked: 0, from: f.p.y, left: null, round: -1, key: NaN }; slide.copy(k.pos).sub(f.p); if (slide.length() > 2.8) slide.set(0, 0, 0); k.vy = 0; k.body = null; coolT = .5; };
  /** Back among the solid things, at p. */
  const leave = (gm: Game, p: THREE.Vector3, face: THREE.Vector3, up = 0, grounded = true) => {
    const k = gm.walker, d = drawn!; if (d.strip === climb && Math.abs(p.y - d.from) > 6) gm.wonder('climb', p); if (sinceDoor >= 0) { gm.wonder('door'); sinceDoor = -1; }
    slide.copy(k.pos).sub(p); k.pos.copy(p); k.up.copy(Y); k.fwd.copy(face).setY(0).normalize(); k.vel.copy(k.fwd).multiplyScalar(up ? 2.4 : k.speed * .6); k.vy = up; k.grounded = grounded; drawn = null; coolT = .7;
  };
  const clear = () => { drawn = null; press = 0; coolT = 0; riding = false; card3.reset(); sinceDoor = -1; slide.set(0, 0, 0); world.collider = walled; };

  /** One step of a walker who is a drawing. */
  const walkPage = (gm: Game, d: Drawn, wish: THREE.Vector3, run: boolean, jump: boolean, dt: number) => {
    const k = gm.walker, f0 = d.strip.at(d.s, d.dir || 1), edge0 = f0.page instanceof EdgePage, out = wish.dot(f0.N), along = wish.dot(f0.X), w = f0.X.clone().multiplyScalar(along).addScaledVector(f0.Y, wish.dot(f0.Y) - out * .35), go = wish.lengthSq() > .01;
    // the next panel of a folded picture faces another way: whoever just keeps their key down walks on, and does not step out by that
    const eye = gm.orbit, key = go ? Math.atan2(wish.dot(new THREE.Vector3().crossVectors(eye.dir, eye.up)), wish.dot(eye.dir)) : NaN, same = d.dir !== 0 && Math.abs(Math.atan2(Math.sin(key - d.key), Math.cos(key - d.key))) < .2; if (!go) d.key = NaN;
    // out of the picture: a jump always does it, a step towards the viewer where there is something to stand on
    if (!edge0 && coolT < 0) {
      const o = f0.p.clone().addScaledVector(f0.N, .8);
      if (jump) { leave(gm, f0.page.standing ? o : f0.p.clone(), f0.page.standing ? f0.N : k.fwd.clone(), k.jumpSpeed, false); return; }
      if (go && !same && f0.page.standing && out > .55 && out > Math.abs(along) * 1.1) { const h = collider.cast(o.clone().addScaledVector(Y, .6), V(0, -1, 0), 3); if (h) { const low = o.y - h.p.y > .5; leave(gm, low ? o : h.p.clone(), f0.N, 0, !low); return; } }
    }
    const speed = Math.min(run ? k.runSpeed : k.walkSpeed, edge0 ? k.walkSpeed : 99); k.speed += ((go ? speed : 0) - k.speed) * (1 - Math.exp(-dt * 11));
    let r = d.strip.walk(d.s, d.dir, w, k.speed * dt); const was = d.s;
    if (same && r.dir !== d.dir) { w.addScaledVector(f0.t, d.dir - w.dot(f0.t)); r = d.strip.walk(d.s, d.dir, w, k.speed * dt); } else if (r.dir && Math.abs(along) > .7) d.key = key;
    d.s = r.s; if (r.dir) d.dir = r.dir; d.walked += r.moved; k.travelled += r.moved; if (!r.moved) k.speed *= .8;
    // where a stair leaves the line, whoever holds up takes it
    if (r.moved && (w.dot(f0.Y) > .1 || wish.dot(eye.dir) > .35)) for (const b of d.strip.branches) if ((b.s - was) * (b.s - d.s) <= 0 && Math.abs(was - d.s) < 1 && b.strip.at(0, 1).t.dot(w) > .16) { d.strip = b.strip; d.s = Math.abs(d.s - b.s) + .01; d.dir = 1; break; }
    const f = d.strip.at(d.s, d.dir || 1), edge = f.page instanceof EdgePage;
    if (edge && !edge0) gm.emit('flutter', { count: 1 });
    if (edge || edge0) { // the paper stays where it is and everything else goes round: the eye, the cloak and the tape turn with the walker
      const T = carry(f0, f), q = new THREE.Quaternion().setFromRotationMatrix(T); gm.orbit.dir.applyQuaternion(q); gm.avatar.transform(T); k.fwd.applyQuaternion(q); if (edge) { d.round = 0; if (!edge0) d.left = f0.page; }
    } else if (d.round >= 0 && (d.round += r.moved) > 1.5) { d.round = -1; if (d.left && f.page !== d.left) gm.wonder('leaf'); }
    inked += r.moved; gm.measure('flat', inked / 6); if (inked > 6) gm.wonder('flat'); if (sinceDoor >= 0 && (sinceDoor += r.moved) > .5) { sinceDoor = -1; gm.wonder('door'); } if (d.strip === climb && f.p.y - d.from > .5) gm.measure('climb', (f.p.y - d.from) / 12);
    if (r.dir) k.fwd.lerp(f.t.clone().multiplyScalar(d.dir).addScaledVector(f.Y, -f.t.dot(f.Y) * d.dir), 1 - Math.exp(-dt * 14)); k.fwd.addScaledVector(f.Y, -k.fwd.dot(f.Y)).normalize(); k.up.copy(f.Y); k.vel.copy(f.t).multiplyScalar(d.dir * k.speed); k.grounded = true;
    slide.multiplyScalar(Math.exp(-dt * 9)); k.pos.copy(f.p).add(slide); lastPage = f;
    const e = d.strip.closed ? -1 : d.s >= d.strip.length - 1e-4 ? 1 : d.s <= 1e-4 ? 0 : -1, gate = e < 0 ? null : d.strip.ends[e as 0 | 1]; if (!gate || !go || coolT >= 0 && !gate.join) return;
    if (w.dot(d.strip.at(d.s, e ? 1 : -1).t.multiplyScalar(e ? 1 : -1)) < .2) return;
    if (gate.act) gate.act();
    else if (gate.join) { d.strip = gate.join.strip; d.s = gate.join.s; d.dir = Math.sign(w.dot(d.strip.at(d.s, 1).t)) || 1; }
    else if (gate.link) { // the same door on another sheet: carry the camera across so that only the surroundings change
      const t = gate.link.strip, s = gate.link.end ? t.length : 0, b = t.at(s, gate.link.end ? -1 : 1), T = carry(f, b);
      k.transform(T); gm.orbit.transform(T); gm.avatar.transform(T); drawn = { ...d, strip: t, s, dir: gate.link.end ? -1 : 1, round: -1 }; k.pos.copy(b.p); lastPage = b; slide.set(0, 0, 0); if (sinceDoor < 0) sinceDoor = 0; coolT = .25; if (gm.got('door')) gm.ripple(b.p);
    } else if (gate.out) leave(gm, gate.out.clone(), gate.face!);
  };
  /** Into a drawing: against a face, round its edge, or in at the end of a line. */
  const stepIn = (gm: Game, wish: THREE.Vector3) => {
    const k = gm.walker, eye = gm.orbit.cam.position;
    for (const s of strips) for (const e of [0, 1] as const) { const gate = s.ends[e]; if (!gate?.out || (s === up && recto.turn > .01) || (s === down && recto.turn < .99)) continue; const f = s.at(e ? s.length : 0, e ? -1 : 1); if (f.p.distanceTo(k.pos) < 1.15 && wish.dot(gate.into) > .55 && !(f.page.standing && eye.clone().sub(f.p).dot(f.N) < 0)) { enter(k, s, e ? s.length : 0, e ? -1 : 1); return; } }
    for (const { p, lines } of faces) {
      const rel = k.pos.clone().sub(p.o), n = rel.dot(p.N), x = rel.dot(p.X), side = x < 0 || x > p.w; if (n < (side ? -.45 : 0) || n > .62 || x < -.8 || x > p.w + .8 || rel.y < -.5 || rel.y > p.h) continue;
      if (side ? wish.dot(p.X) * (x < 0 ? 1 : -1) < .55 || eye.clone().sub(p.o).dot(p.N) < 0 : wish.dot(p.N) > -.25) continue;
      let best: { s: number; off: number } | null = null, line: Strip | null = null; for (const q of lines) { const h = q.find(p, Math.min(p.w, Math.max(0, x)), rel.y); if (h && h.off < 2.4 && (!best || h.off < best.off)) { best = h; line = q; } }
      if (best && line) { enter(k, line, best.s, Math.sign(wish.dot(line.at(best.s).t)) || 1); return; }
    }
  };
  /** One step of a walker who is as solid as anybody. */
  const walkTable = (gm: Game, wish: THREE.Vector3, run: boolean, jump: boolean, dt: number) => {
    const k = gm.walker, was = k.pos.clone(), wet = pool(was); k.up.copy(Y);
    // what is not higher than a jump down onto the table is stepped off; the books are high enough to hold on
    footing.edge = 'hold'; if (k.grounded && k.vel.lengthSq() > .2 && !card3.inside) { const h = collider.cast(k.pos.clone().addScaledVector(k.vel.clone().normalize(), .6).addScaledVector(Y, .6), V(0, -1, 0), 6.7); if (h && h.dist > 1.7 && !pool(h.p)) footing.edge = 'fall'; }
    world.collider = card3.inside ? innerCol : walled; k.step(world.collider, wish, run, jump, dt); if (coolT > 0) slide.multiplyScalar(Math.exp(-dt * 9));
    const within = card3.inside, by = card3.step(was, k.pos); if (within !== card3.inside) gm.emit('chime', { note: within ? 2 : 0, far: true, level: .5 }); if (by) { const T = new THREE.Matrix4().makeTranslation(by, 0, 0); k.pos.x += by; gm.orbit.transform(T); gm.avatar.transform(T); gm.moveRing(T); } if (card3.inside) { world.collider = innerCol; return; } world.collider = walled;
    k.pos.x = THREE.MathUtils.clamp(k.pos.x, .1 - TX, TX - .1); k.pos.z = THREE.MathUtils.clamp(k.pos.z, .1 - TZ, TZ - .1); if (k.pos.y < 0) { k.pos.y = 0; k.vy = 0; k.grounded = true; }   // a jump over the edge comes down on it
    if (!wet && k.pos.y < 1 && pool(k.pos)) { const c = k.pos.clone().setX(k.pos.x - POOL.x).setZ((k.pos.z - POOL.z) / .9), a = Math.atan2(c.z, c.x), on = (b: number) => V(POOL.x + Math.cos(b) * (shore(b) + .02), k.pos.y, POOL.z + Math.sin(b) * (shore(b) + .02) * .9); let to = on(a); for (let i = 1; i < 40 && !k.room(walled, to, 2); i++) to = on(a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .03); k.pos.x = to.x; k.pos.z = to.z; }   // there may be something standing on the shore just there
    if (wish.lengthSq() > .01 && coolT < 0) stepIn(gm, wish);
  };
  const pool = (p: THREE.Vector3) => { const x = p.x - POOL.x, z = (p.z - POOL.z) / .9; return p.y < 1 && Math.hypot(x, z) < shore(Math.atan2(z, x)); };

  /** Each fold-out stands up in time for a walker who comes near and lies down behind them, but never through the place where they stand. */
  const foldAll = (gm: Game, dt: number) => {
    const k = gm.walker.pos, ss = THREE.MathUtils.smoothstep, on = woke > 0; if (on) { const n = woke / 15 | 0; woke += dt * 30; if (woke < 240 && (woke / 15 | 0) > n) { gm.emit('chime', { note: n, far: true, level: .5 }); gm.emit('flutter', { count: 2 }); } }   // a finished town stays up
    for (const f of folds) {
      f.at.forEach((q, i) => {
        const x = k.x - q.x, z = k.z - q.z, d = Math.hypot(x, z) || .01, a = -(x * ahead.x + z * ahead.z) / d, c = Math.cos(q.ry), s = Math.sin(q.ry), lx = Math.abs(x * c - z * s) - f.wide[i] - .8, lz = -(x * s + z * c), clearance = Math.hypot(Math.max(0, lx), lz < 0 ? lz : Math.max(0, lz - f.tall[i] - .6));
        let want = 1 - ss(d + ((i * .618) % 1 - .5) * 5, 12 + 4 * a, 21 + 9 * a); if (clearance < 10 || (on && Math.hypot(q.x - wokeAt.x, q.z - wokeAt.z) < woke)) want = 1; if (clearance < .3 && f.raw[i] < .95) want = 0;
        f.raw[i] += THREE.MathUtils.clamp(want - f.raw[i], -dt * .8, dt * 1.25); f.up.array[i] = ss(f.raw[i], 0, 1); });
      f.up.needsUpdate = true;
    }
  };

  const wonders = [
    { id: 'flat', line: 'Ink, and rather thinner than usual.' },
    { id: 'climb', line: 'The stair was only drawn. The height is not.' },
    { id: 'door', line: 'In at one drawing, out at another.' },
    { id: 'leaf', line: 'Every sheet has another side. You are on it.' },
    { id: 'thin', line: 'Forty metres deep, and no thickness at all.' },
    { id: 'table', line: 'There you are, on the table, on the table.' },
  ];
  /** A tile hangs before the page, not in it, or its edges would show at the back. */
  const on = (s: Strip, d: number) => { const f = s.at(d); return { p: f.p.clone().addScaledVector(f.N, .42), up: f.Y.clone() }; };
  const leafTile = on(up, up.length * .62), onClimb = climb.find(panels[3], 1.2, 4.4)!.s;
  const tesserae = [{ p: V(48, .06, 34) }, on(climb, onClimb), { p: V(10, 12.02, -50) }, { p: V(scrollAt(.4)[0], scrollAt(.4)[1], SZ) }, { p: jetty.a.clone().addScaledVector(jd, 23.4).setY(2.3) }, { p: V(MAP.x, .1, MAP.z) }, leafTile, on(bridge, bridge.find(hello, 7.1, 1.8)!.s), { p: kept }, on(S[0][2], S[0][2].length * .5), { p: V(94, 2.75, 34) }, { p: V(84, .06, -42) }];

  // ---- a walk past everything, for tools/play.mjs ------------------------------------------------------------------------------------
  /** Push into a drawing until it takes the walker in, then keep to its line until it lets go again, holding up a little to take the stairs. */
  const trace = (into: THREE.Vector3, dir = 0): Step => { let was = false; return () => { if (!drawn) return was ? null : { wish: into.clone() }; if (!was && dir) drawn.dir = dir; was = true; if (riding) return {}; const f = drawn.strip.at(drawn.s, drawn.dir || 1); return { wish: f.t.multiplyScalar(drawn.dir || 1).multiplyScalar(.9).addScaledVector(f.N, -.42) }; }; };
  /** Round the sheet the walker is on until `done`, then out of it towards the viewer. */
  const roundTrip = (into: THREE.Vector3, dir: number, done: (g: Game) => boolean): Step => { let was = false, over = false; return (g) => { if (!drawn) return was ? null : { wish: into.clone() }; was = true; const f = drawn.strip.at(drawn.s, dir); over ||= done(g) && f.page.standing; return { wish: over ? f.N.clone() : f.t.multiplyScalar(dir) }; }; };
  const to = (...p: [number, number][]) => p.map(([x, z]) => V(x, 0, z)), N = V(0, 0, -1);
  const route: Step[] = [
    ...to([99, 34], [94, 34], [87, 30.4]), roundTrip(L, 1, (g) => g.got('leaf')), ...to([79, 33.5], [48, 34], [17, 36], [16, 45], [14, 47]), trace(L, 1), tesserae[2].p, ...to([4, -52], [-8, -46.5], [-8, -52]), tesserae[3].p, ...to([-75.5, -52], [-75.5, -46], [-88, -46]), tesserae[5].p,
    ...to([-88, -34], [-64, -20], [-52.2, -11.8]), V(jetty.a.x, 0, jetty.a.z), tesserae[4].p, V(jetty.a.x, 0, jetty.a.z), ...to([-52.2, -11.8], [-30, -13], [-30, 6], [-30, 30], [-37, 35], [-37, 25.6]), trace(N),
    ...to([-83, 35], [-76, 42], [-55, 48], [-54, 64], [-100, 64]), kept, ...to([-107, 64]), (g) => card3.inside ? { wish: L.clone() } : null, ...to([-66, 64], [-66, 52], [-48, 52], [-43, 66]), trace(V(0, 0, 1), -1), ...to([87, 65], [119, 58], [128.5, 48], [128.5, 20], [125, 10], [124.6, -14], [122, -28]), ...Array.from({ length: 6 }, (_, i) => { const x = 114 - i * 5; return V(x, 0, -42 - Math.sin(x * .13) * 7); }), tesserae[11].p,
  ];

  const world: World = {
    key: 'paper', name: 'The Paper World', shader: ws, scene, collider: walled, footing, wonders, tesserae, lamps, route,
    look: { ...LOOK, sunDir: SUN, sunColor: '#ffd49a', sunPower: 2.5, skyAmb: '#8a93bd', midAmb: '#7d7f9e', lowAmb: '#6b5a4a', ambPower: .62, skyPower: 1, cloud: [0, .2, 1, 1], fogColor: '#0d1020', fog: [.0011, .01, 0, .05], mist: [0, 0, .1, .02], shafts: .06, exposure: 1.0, contrast: 1.05, saturation: 1.06, shadowTint: '#eceefc', highTint: '#fffaf0', bloom: .22, hatch: .5, outline: .8, vignette: .5, paper: '#f3e8cd', ink: '#11141f', aoTint: '#1f2136', aoRadius: 1.7 },
    cam: { ...CAM, start: 9, max: 215, pitch: .16, focus: V(-12, 0, 0), focusFrom: 36, focusTo: 150, minPitch: -.3, fov: 50 },
    spawn: begin, gate,
    tile: [[-1, -.5], [-.35, -.62], [0, -1], [.35, -.62], [1, -.5], [.72, 0], [1, .5], [.35, .38], [0, .02], [-.35, .38], [-1, .5], [-.72, 0]], tileColor: '#d2452a',

    ground: { c: V(0, 0, 0), r: 158 },
    leads: () => ({ climb: climb.at(0).p.clone().setY(0), door: S[0][0].at(0).p.clone().setY(0), thin: V(cx, 0, cz), table: V(MAP.x, 0, MAP.z) }),
    move(gm: Game, wish, run, jump, dt) {
      const k = gm.walker; coolT -= dt; gm.orbit.follow = !drawn;   // before a picture the eye keeps facing the page
      if (riding && drawn) { k.speed = 0; k.vel.set(0, 0, 0); k.grounded = true; const f = drawn.strip.at(drawn.s); k.pos.copy(f.p); k.up.copy(f.Y); lastPage = f; return; }
      if (drawn) { walkPage(gm, drawn, wish, run, jump, dt); world.collider = drawn ? collider : walled; } else walkTable(gm, wish, run, jump, dt);
    },

    placed() { clear(); },

    update(gm: Game, dt) {
      const k = gm.walker, a = gm.avatar; world.whole = !!drawn; press += ((drawn ? 1 : 0) - press) * (1 - Math.exp(-dt * 9)); if (!drawn && press < .02) press = 0;
      // the leaf in the book
      if (turning) { const f0 = riding ? up.at(up.length) : null; recto.turn = Math.min(1, Math.max(0, recto.turn + turning * dt / 4.6)); if (riding) gm.measure('leaf', recto.turn); if (f0) { // feet, cloth and tape are simulated in the world, so the page has to carry them along
        const T = carry(f0, up.at(up.length)); a.transform(T); k.fwd.transformDirection(T); }
        const mine = drawn && (drawn.strip === up || drawn.strip === down); if (turning > 0 && mine) riding = true; if (recto.turn >= 1 || recto.turn <= 0) { if (riding && drawn && recto.turn >= 1) { drawn.strip = down; drawn.s = 0; drawn.dir = 1; verso.turn = 1; lastPage = down.at(0); gm.wonder('leaf'); coolT = .3; } riding = false; turning = 0; } }
      else if (recto.turn >= 1 && !drawn && Math.hypot(k.pos.x - bx, k.pos.z - mid) > 46) turning = -1;
      verso.turn = recto.turn; const [la, lb] = Leaf.angles(recto.turn); U.uLeaf.value.set(la, lb, bw, 0); if (riding && drawn) { lastPage = up.at(up.length); k.pos.copy(lastPage.p); }
      { const f = on(up, up.length * .62); leafTile.p.copy(f.p); leafTile.up.copy(f.up); if (recto.turn > .5) leafTile.p.y -= 4; }
      // press the walker into the page: every point of them moves along the normal of the sheet until nothing is left of it
      const sq = 1 - press * .985, N = lastPage.N; a.root.matrixAutoUpdate = false; const m = a.root.matrix; m.identity();
      if (press > 0) { const c = 1 - sq, o = lastPage.p.clone().addScaledVector(N, .09 * press), e = m.elements, d = o.dot(N) - lastPage.p.dot(N); e[0] -= c * N.x * N.x; e[1] = -c * N.x * N.y; e[2] = -c * N.x * N.z; e[4] = e[1]; e[5] -= c * N.y * N.y; e[6] = -c * N.y * N.z; e[8] = e[2]; e[9] = e[6]; e[10] -= c * N.z * N.z; const q = c * lastPage.p.dot(N) + d; e[12] = N.x * q; e[13] = N.y * q; e[14] = N.z * q; }
      a.root.matrixWorldNeedsUpdate = true; U.uPgN.value.copy(N); U.uPgY.value.copy(lastPage.Y); U.uSq.value = sq;
      if (drawn) { const f = drawn.strip.at(drawn.s, drawn.dir || 1), p = f.page; if (p instanceof EdgePage) U.uDark.value = dark.has(p.from) === f.x < p.w / 2 ? 1 : 0; else U.uDark.value = dark.has(p) ? 1 : 0; }
      const inkNow = press > .5; if (inkNow !== ownInk.size > 0) { if (inkNow) a.root.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh) { ownInk.set(x, x.material as THREE.Material); x.material = flatInk; } }); else { ownInk.forEach((v, x) => { x.material = v; }); ownInk.clear(); } }
      ahead.lerp(k.fwd, 1 - Math.exp(-dt * 2.4)); foldAll(gm, dt);
      // the street that has no thickness: right through it, or in and out again and then along its side
      if (card3.inside) gm.measure('thin', card3.part); else if (card3.been && Math.abs(k.pos.z - cz) < 24 && k.pos.x > cx - 22 && (card3.through ? Math.abs(k.pos.x - cx) > 1.2 : k.pos.x < cx + 1.2 && Math.abs(k.pos.z - cz) > CARD.w / 2)) gm.wonder('thin', V(cx, 4, cz)); world.mark = card3.seen;
      U.uPx.value = Math.max(4.6, gm.pipe.internalSize[1] / 900 * 5.6);
      const nearMap = !drawn && Math.abs(k.pos.x - MAP.x) < MAP.w + 2 && Math.abs(k.pos.z - MAP.z) < MAP.d + 2 && k.pos.y < 1; if (nearMap) { mapWalk += k.speed * dt; const me = map.at(k.pos), far = me.distanceTo(k.pos); if (!gm.got('table')) gm.measure('table', Math.min(.9, mapWalk / 9));
        // the one on the plan lies flat and mostly far off: the eye goes up to where both of them are in the picture, and only then does it count
        if (mapWalk > 9 && !(mapped && gm.got('table')) && !gm.orbit.touring && k.grounded) { mapped = true; mapWalk = 0; gm.orbit.show(Math.min(54, 20 + far), 1.24, { dir: V(0, 0, -1), at: me.clone().lerp(k.pos, .5).setY(0), stay: 4.6 }); }
        if (gm.sees(me, .8, 1) && (gm.orbit.touring && gm.orbit.pitch > .9 || gm.orbit.cam.position.distanceTo(me) < 13)) gm.wonder('table'); } map.update(gm, k, dt);
      snails.forEach((s) => s.update(gm, dt)); flock.update(gm, dt);
      boats.forEach((b, i) => { const A = i * 1.257 + gm.time * .018 * (i % 2 ? 1 : -.7), q = 7 + i * 1.7; b.position.set(POOL.x + Math.cos(A) * q, .02 + Math.sin(gm.time * .9 + i) * .05, POOL.z + Math.sin(A) * q * .85); b.rotation.set(Math.sin(gm.time * .7 + i) * .05, -A + i, Math.sin(gm.time * .5 + i * 2) * .06); });
      (world as any).debug = { drawn, press, turn: recto.turn, card: card3, riding, folds };
    },
    camera(gm, dt) {
      const o = gm.orbit; card3.seat(gm, dt);
      // the table has no underside worth seeing
      if (gm.walker.pos.y > -.5) { const least = Math.asin(THREE.MathUtils.clamp((.8 - o.target.y) / Math.max(1, o.dist), -1, .9)); if (o.pitch < least) o.pitch = least; }
      if (!drawn || o.overview > .3) return;
      const f = drawn.strip.at(drawn.s, drawn.dir || 1), high = .72, edge = f.page instanceof EdgePage, upright = f.page.standing || edge; if (o.pitch > high && upright) o.pitch += (high - o.pitch) * (1 - Math.exp(-dt * 7));   // from straight above a drawing is a line
      if (o.want < 11 && drawn.walked < 3) o.want += (11 - o.want) * dt * 2;
      if (!edge && (o.idle > .8 || drawn.walked < 4)) { const lean = f.page.standing ? .62 : .42, want = f.N.clone().multiplyScalar(-1).addScaledVector(f.X, Math.sign(f.t.dot(f.X)) * (drawn.dir || 1) * lean); if (riding) want.set(0, -1, 0); want.addScaledVector(o.up, -want.dot(o.up)).normalize(); if (o.dir.dot(want) < -.95) o.dir.applyAxisAngle(o.up, .1); o.dir.lerp(want, 1 - Math.exp(-dt * (drawn.walked < 4 ? 3.4 : 1.5))).addScaledVector(o.up, -o.dir.dot(o.up)).normalize(); }
      // the eye stays on the side of the sheet that the walker is on
      if (upright) { const c = -o.dir.dot(f.N), least = drawn.walked < 1.5 ? -1 : .3; if (c < least) { const t = o.dir.clone().addScaledVector(f.N, c); if (t.lengthSq() < 1e-6) t.copy(f.X); o.dir.copy(t.normalize().multiplyScalar(Math.sqrt(1 - least * least))).addScaledVector(f.N, -least); } }
    },
    draw(gl, cam, gm) { card3.draw(gl, cam, gm); },
    dispose() { map.dispose(); },
  };
  game.on('complete', (e) => { if (e.world === world) { woke = .1; wokeAt.copy(game.walker.pos); } });
  return world;
}
