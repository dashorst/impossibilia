import * as THREE from 'three';
import { Foldwings } from '../creatures/creatures';
import type { Game } from '../engine/game';
import { Collider } from '../engine/collider';
import { archBay } from '../engine/kit';
import type { WorldShader } from '../engine/material';
import { rng } from '../engine/noise';
import { CAM } from '../engine/orbit';
import { LOOK } from '../engine/pipeline';
import type { Lamp, Leg as Step, World } from '../engine/world';
import { figureInk, ScrollSnail, TableMap } from './paper/life';
import { bendable, FlatPage, Leaf, Strip, type Gate, type Page, type Stop } from './paper/pages';
import { BLUE, CREAM, DIM, foldPrint, INK, Ink, OCHRE, pagePrint, printUniforms, RED, solidPrint, ST } from './paper/print';
import { book, burin, crumple, deskLamp, dividers, door, heavens, house, lampPost, masonry, pane, paperTree, pen, pencil, plate, shaving, tack, type HouseOpts, type Leg } from './paper/props';

/*
 * The Paper World.
 *
 * One engraver's table, 264 metres long to someone the size of a full stop. Everything on it is printed: light only decides how
 * much ink a surface gets. A drawing here is the solid thing with its depth pressed out, so a sheet, a house and the walker can
 * each go from one state to the other without being replaced. While drawn, the walker lives on a Strip: a line that runs over
 * one or more pages and is walked with the same input as the table is.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), H = Math.PI / 2;
const TX = 132, TZ = 86;                                                   // half size of the table
const STREET = { x0: 15, x1: 91, z0: 9, z1: 59, z: 34 }, MESA = { x: 10, z: -46, w: 44, d: 39.6, y: 12 };
const MAP = { x: -100, z: -52, w: TX / 4, d: TZ / 4 }, BOOK = { x: -60, y: 1.7, z: 26, w: 25, h: 36 };
const CARD = { x: -62, z: 64, w: 15, h: 13, open: 6.6, top: 12, deep: 46 }, POOL = { x: -42, z: -53 };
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
  const U = printUniforms(), ws: WorldShader = { sky: SKY, uniforms: U }, scene = new THREE.Scene(), R = rng(88);
  U.uGate.value.set(CARD.x, CARD.z, CARD.open, CARD.top);
  const solid = solidPrint(ws), sheetMat = solidPrint(ws, { translucency: .85, side: THREE.DoubleSide }), flat = pagePrint(ws), fold = foldPrint(ws), unshadowed = solidPrint(ws, { castShadow: false, side: THREE.DoubleSide });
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
    { w: 5, h: 13.4, d: 5, roof: 'cone', tile: RED, door: BLUE }, { w: 6.4, h: 9.6, d: 7, roof: 'gable', tint: '#e8dabd', tile: '#c9bb98' }, { w: 6, h: 10.6, d: 6, roof: 'onion', tile: BLUE }, { w: 7.4, h: 8.4, d: 7, roof: 'steps', tint: '#efe0c4', tile: RED, shutters: RED }];
  const spots: { t: number; x: number; z: number; ry: number }[] = []; for (const s of [-1, 1]) { let x = 77, k = s > 0 ? 3 : 0; while (true) { const t = k++ % types.length, w = types[t].w; if (x - w < 19) break; spots.push({ t, x: x - w / 2, z: STREET.z + s * 5.4, ry: s > 0 ? Math.PI : 0 }); x -= w + .45; } }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), one = V(1, 1, 1);
  const stamp = (geo: THREE.BufferGeometry, at: { x: number; z: number; ry: number; s?: number; y?: number }[], m = fold) => { const o = new THREE.InstancedMesh(geo, m, at.length); at.forEach((a, i) => o.setMatrixAt(i, M.compose(V(a.x, a.y ?? .06, a.z), Q.setFromAxisAngle(Y, a.ry), one.clone().multiplyScalar(a.s ?? 1)))); o.frustumCulled = false; scene.add(o); return o; };
  types.forEach((t, i) => { const h = new Ink(100 + i), at = spots.filter((s) => s.t === i); h.paint(paint); h.solid = false; house(h, rng(40 + i), { ...t, glow: 1.5 }); if (at.length) stamp(h.build(), at); at.forEach((a) => col.at(a.x, 0, a.z, () => col.hull(t.w, t.h, t.d, 0, 0, -t.d / 2), a.ry)); });
  const lp = new Ink(120); lampPost(lp); stamp(lp.build(), Array.from({ length: 12 }, (_, i) => ({ x: 75 - (i >> 1) * 10.4, z: STREET.z + (i % 2 ? 3.7 : -3.7), ry: i % 2 ? Math.PI : 0 }))); for (let i = 0; i < 6; i++) warm(75 - i * 10.4, 3.2, STREET.z, 9, .9);
  const trees = [0, 1, 2].map((k) => { const t = new Ink(130 + k); t.solid = false; paperTree(t, 6, rng(k + 5), k, ['#eadfbe', '#dfe0cf', '#efd2b4'][k]); return t.build(); }), wood: { x: number; z: number; ry: number; s: number }[][] = [[], [], []];
  const plant = (x: number, z: number, k: number, s: number) => { wood[k].push({ x, z, ry: (R() - .5) * .5, s }); col.at(x, 0, z, () => col.hullCyl(.3 * s, 3, 0, 5)); };
  lay(82, -42, 70, 54, 0, { tacks: true });
  for (let i = 0; i < 420 && wood.flat().length < 104; i++) { const x = 50 + R() * 64, z = -65 + R() * 50, path = Math.abs(z + 42 + Math.sin(x * .13) * 7), c = Math.hypot(x - 84, z + 42); if (path < 3 || c < 7 || wood.flat().some((t) => Math.hypot(t.x - x, t.z - z) < 3.6)) continue; plant(x, z, R() < .45 ? 1 : R() < .6 ? 0 : 2, .8 + R() * .9); }
  for (let k = 0; k < 7; k++) g.stroke(Array.from({ length: 60 }, (_, i) => { const x = 48 + i / 59 * 68; return V(x, .06, -42 - Math.sin(x * .13) * 7 + (k - 3) * .55); }), k === 3 ? .16 : .06, Y, { taper: .3 });
  lay(-12, 41, 36, 30, .04, { style: ST.script, h: 1.5, tacks: true }); for (let i = 0; i < 9; i++) plant(-26 + (i % 3) * 13 + R() * 4, 31 + (i / 3 | 0) * 9 + R() * 3, i % 3, 1 + R() * .5);
  wood.forEach((at, k) => stamp(trees[k], at));

  // ---- the concertina: six drawn panels, one line from the table to the top of the books --------------------------------------
  const P = (i: number) => V(i % 2 ? 14.1 : 8, 0, 50 - i * 12.6), panels = Array.from({ length: 6 }, (_, i) => new FlatPage(P(i), P(i + 1).sub(P(i)).normalize(), Y, P(i).distanceTo(P(i + 1)), 19)), PW = panels[0].w;
  const walls: FlatPage[] = [...panels];
  const pageMesh = (p: FlatPage, draw: (g: Ink) => void, o: { tint?: string } = {}) => {
    const s = new Ink(200 + scene.children.length); s.paint({ ...paint, color: o.tint ?? CREAM }); s.solid = false; s.style(ST.paper, () => s.sheet(8, 6, (u, v, q) => q.set(u * p.w, v * p.h, 0), [p.w, p.h])); const m = add(s, sheetMat); m.applyMatrix4(p.matrix);
    const d = new Ink(300 + scene.children.length); d.paint(paint); d.solid = false; draw(d); const c = add(d, flat); c.applyMatrix4(p.matrix); return [m, c];
  };
  const stops = (page: Page, pts: [number, number, number?][]): Stop[] => pts.map(([x, y, n]) => ({ page, x, y, n })), legs = (pts: [number, number, number?][]): Leg[] => pts.slice(1).map((b, i) => ({ a: [pts[i][0], pts[i][1]], b: [b[0], b[1]], n: b[2] }));
  const climbPts: [number, number, number?][][] = [[[1, 0], [PW, 0]], [[0, 0], [PW, 0]], [[0, 0], [2.6, 0], [10.6, 4.4, 22], [PW, 4.4]], [[0, 4.4], [4, 4.4], [10.8, 8, 18], [PW, 8]], [[0, 8], [3, 8], [10.6, 12, 20], [PW, 12]], [[0, 12], [PW, 12]]];
  const backdrop = (d: Ink, r: ReturnType<typeof rng>, w: number, base: (x: number) => number, z: number, tops: number, s = .8, far = true) => {
    const row = (z: number, s: number, lift: number, tint?: string) => { let x = .95; while (x < w - 2.4) { const t: HouseOpts = { ...types[r() * types.length | 0] }; t.w = Math.min(3.8 + r() * 3.2, (w - .9 - x) / s); if (t.w < 2.6) break; t.h = 4.6 + r() * tops; if (tint) { t.tint = t.tile = tint; t.door = tint; t.shutters = undefined; } const ww = t.w * s; d.at(x + ww / 2, base(x + ww * .8) + lift, z - r() * .3, () => house(d, r, { ...t, back: false }), 0, s); x += ww + .08; } };
    if (far) row(z - 2.6, s * .62, 3.6 * s, '#e9dfc6'); row(z, s, 0); };
  panels.forEach((p, i) => pageMesh(p, (d) => { const r = rng(60 + i * 7), pts = climbPts[i], yAt = (x: number) => { for (let k = 1; k < pts.length; k++) if (x <= pts[k][0]) return Math.max(pts[k - 1][1], pts[k][1]); return pts[pts.length - 1][1]; };
    plate(d, p.w, p.h); heavens(d, r, p.w, p.h, { disc: i === 1 ? 'sun' : i === 4 ? 'moon' : null, x: 9.6, y: 15.8, r: 1.4 }); masonry(d, legs(pts)); if (i < 5) backdrop(d, r, p.w, yAt, -2.2, i < 2 ? 6 : i < 4 ? 3 : 1.4, .72); if (i === 1) d.at(7, 0, -.9, () => { d.at(0, 0, .2, () => door(d, 3, 5.4, RED)); d.style(ST.brick, () => d.box(7, 7.4, 1, 0, 0, -.6)); d.with({ color: '#fbf4e2' }, () => { d.box(7.6, .4, 1.4, 0, 7.4, -.6); d.box(7.2, .2, 1.2, 0, 6.6, -.5); }); });
    if (i === 5) { for (let k = 0; k < 3; k++) d.at(3 + k * 4, 12, -2.4, () => paperTree(d, 4.4, r, k)); } }));
  const climb = new Strip('climb', panels.flatMap((p, i) => stops(p, climbPts[i])));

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
  sp.forEach(([x, z], i) => { const [x2, z2] = sp[(i + 1) % SHN]; col.hullQuad([x, -.2, z], [x, 1.3, z], [x2, 1.3, z2], [x2, -.2, z2]); });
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
  const leafMat = (back: boolean) => pagePrint(ws, { translucency: .8, vertex: `{ float a = uLeaf.x, k = (uLeaf.y - a) / uLeaf.z, u = ${back ? 'uLeaf.z - p.x' : 'p.x'}, f = a + k * u; vec2 q = abs(k) < 1e-5 ? vec2(cos(a), sin(a)) * u : vec2(sin(f) - sin(a), cos(a) - cos(f)) / k; vec3 n = vec3(-sin(f), cos(f), 0.) * ${back ? '-1.' : '1.'}; float up = p.z - .03 + ${back ? '.03' : '.03'} + min(abs(k) * 1.2, .16) * step(.5, aMat.w - ${(ST.paper + .5).toFixed(1)} + 9. * step(aMat.w, .5)); p = vec3(q.x, q.y, -p.y) + n * up; nrm = n; }` });
  const upPts: [number, number, number?][] = [[23, 2], [15, 2], [6, 8, 30], [2.6, 8], [6, 8], [15.4, 14, 30], [22, 14], [19, 14], [9.6, 20, 30], [2.6, 20], [7, 20], [17, 26.6, 33], [23.6, 26.6]], downPts: [number, number, number?][] = [[1.4, 26.6], [6, 26.6], [15.6, 20.2, 32], [22.4, 20.2], [18.4, 20.2], [9, 14, 31], [2.6, 14], [6, 14], [15.4, 8, 30], [22, 8], [18.6, 8], [9.6, 2, 30], [2, 2]];
  const leafMeshes = ([[false, upPts], [true, downPts]] as const).map(([back, pts]) => { const d = new Ink(back ? 611 : 610); d.paint(paint); d.solid = false; d.style(ST.paper, () => d.at(0, 0, -7.4, () => d.sheet(48, 2, (u, v, o) => o.set(u * bw, v * bh, 0), [bw, bh])));
    plate(d, bw, bh); masonry(d, legs(pts as any), { slab: true, tint: back ? '#eadbb8' : CREAM }); const r = rng(back ? 71 : 70); for (const y of [2, 8, 14, 20]) for (let i = 0; i < 6; i++) d.at(2.95 + i * 3.82, y, -5.6 - (y / 6) * .1, () => archBay(d, { w: 3.82, h: 5.5, d: .5, pier: .55, spring: 3.4, trim: '#efe4c8', collide: false })); d.style(ST.stipple, () => d.at(0, 0, -6.6, () => d.quad(V(1, 1.6), V(bw - 1, 1.6), V(bw - 1, 25.8), V(1, 25.8))), { color: '#cfc3a4' });
    for (const [x, y, k] of back ? [[4, 29.4, 0], [19, 23, 1], [5, 16.6, 2], [12.4, 3, 0]] : [[20, 5, 1], [4, 11, 0], [20, 17, 2], [5, 23, 1]]) d.at(x, y - 2.6, -2.5, () => paperTree(d, 4, r, k)); textBlock(d, back ? 9 : 2.2, back ? 30 : 29.6, 13, 4.6, .55); d.at(back ? 20 : 12, back ? 9 : 27.6, -3, () => house(d, r, { w: 4.4, h: 5, d: 3, roof: back ? 'cone' : 'gable', tile: back ? BLUE : RED, back: false }), 0, .8);
    const m = add(d, leafMat(back)); m.geometry = bendable(m.geometry, 1.4); m.position.copy(lo); m.frustumCulled = false; return m; });
  const up = new Strip('up', stops(recto, upPts)), down = new Strip('down', stops(verso, downPts));
  wedge(bx + 23, bz + 7, 0, 7.1, by, 4, '#efe0bc'); wedge(bx - 23, bz + 7, 0, 7.1, by, 4, '#efe0bc');

  // ---- drawings on the line, joined by doors ----------------------------------------------------------------------------------
  const first = new FlatPage(V(-46, 0, 70), V(1, 0, 0), Y, 24, 16); walls.push(first); const HY = 7.5, prints = [0, 1, 2].map((i) => new FlatPage(V(-12 + i * 26, HY, 72), V(1, 0, 0), Y, 22, 15));
  const dPts: [number, number, number?][][] = [[[.6, 0], [5, 0], [14.6, 5.4, 27], [21, 5.4]], [[2.2, 2], [8, 2], [16, 6.4, 22], [20, 6.4]], [[2, 6.4], [7, 6.4], [15, 2.2, 21], [20, 2.2]], [[2, 5], [7.4, 5], [13.6, 1.56, 17], [22, 1.56]]];
  [first, ...prints].forEach((p, i) => pageMesh(p, (d) => { const r = rng(140 + i * 3), pts = dPts[i], a = pts[0], b = pts[pts.length - 1]; plate(d, p.w, p.h); heavens(d, r, p.w, p.h, { disc: i % 2 ? 'moon' : 'sun', x: [18, 5, 16, 6][i], y: 12.4, r: 1.5 }); masonry(d, legs(pts));
    if (i > 0) d.at(a[0], a[1], -.9, () => door(d, 1.7, 3.1, BLUE)); if (i < 3) d.at(b[0], b[1], -.9, () => door(d, 1.7, 3.1, RED)); if (i > 0) for (const [x, y] of [[a[0], a[1]], ...(i < 3 ? [[b[0], b[1]]] : [])]) d.style(ST.brick, () => d.at(x, y, -1.4, () => d.extrude([[-1.6, 0], [1.6, 0], [1.6, 4.1], [0, 5.2], [-1.6, 4.1]], .5))); else d.style(ST.brick, () => d.at(b[0], b[1], -1.4, () => d.extrude([[-1.6, 0], [1.6, 0], [1.6, 4.1], [0, 5.2], [-1.6, 4.1]], .5)));
    if (i === 0) backdrop(d, r, 16, (x) => (x < 5 ? 0 : 0), -4.2, 4, .8); if (i === 1) for (let k = 0; k < 6; k++) d.at(2.4 + k * 3.4, k > 3 ? 6.4 : k > 1 ? 2 : 2, -3.4 - k * .1, () => paperTree(d, 5 + r() * 2.6, r, k % 3)); if (i === 2) backdrop(d, r, 20, () => 2.2, -4.2, 3, .74); if (i === 3) for (let k = 0; k < 3; k++) d.at(9 + k * 4.4, 1.56, -3.6, () => house(d, r, { ...types[(k * 2 + 1) % 7], w: 4.4, h: 5 + k, back: false }), 0, .8); }));
  const S = [first, ...prints].map((p, i) => new Strip(`print${i}`, stops(p, dPts[i])));
  const line = new Ink(7); line.paint(paint); for (let i = 0; i < 4; i++) line.at(-14 + i * 26, 0, 70, () => { line.style(ST.stipple, () => line.box(4.6, 2, 3.4, 0, 0, 0), { color: i % 2 ? '#e9b9a4' : CREAM }); line.at(0, 2.6, 0, () => pencil(line, 30, .62, i % 2 ? RED : BLUE)); });
  line.style(ST.ink, () => line.tube(Array.from({ length: 90 }, (_, i) => { const x = -14 + i / 89 * 78, k = ((x + 14) / 26) % 1; return V(x, 23.6 - Math.sin(k * Math.PI) * .7, 71 + Math.sin(k * Math.PI)); }), .11, 6), { color: INK });
  prints.forEach((p) => { for (const x of [2, 11, 20]) line.at(p.o.x + x, HY + 14.2, 72, () => { line.with({ color: OCHRE, collide: false }, () => { for (const s of [-1, 1]) line.at(0, 0, s * .22, () => line.extrude([[-.28, 0], [.28, 0], [.34, 1.9], [.16, 2.4], [-.16, 2.4], [-.34, 1.9]], .26)); line.style(ST.metal, () => line.box(.8, .16, .9, 0, 1.3, 0)); }); }); });
  line.at(-46, 0, 70, () => { for (const x of [1.4, 22.6]) line.at(x, 0, -.9, () => line.style(ST.stipple, () => line.box(3, 1.6, 1.5, 0, 0, 0), { color: '#e6d5b2' })); }); add(line);
  const KS = { x: 76, z: 72, y: 9 }; g.at(KS.x, 0, KS.z, () => { book(g, 25, 3.2, 21, '#dcc89a', { title: false }); g.at(0, 3.2, 0, () => book(g, 24, 2.8, 20, '#4d6f9e', { title: false }), .02); g.at(0, 6, 0, () => book(g, 25, 3, 21, '#ded0ab')); });
  const ramp = (a: THREE.Vector3, b: THREE.Vector3, w: number, draw: (L: number) => void) => { const d = b.clone().sub(a), L = d.length(), x = d.clone().normalize(), z = V().crossVectors(x, Y).normalize(), y = V().crossVectors(z, x); g.mat4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a), () => { draw(L); g.hull(L, .3, w, L / 2, -.3, 0); }); };
  const ruler = (L: number, w: number) => { g.with({ color: '#ecd6a2', collide: false }, () => g.style(ST.hatch, () => g.box(L, .28, w, L / 2, -.29, 0, 0, false))); for (let i = 1; i < L * 2.5; i++) g.style(ST.ink, () => g.box(i % 10 ? .05 : .09, .02, i % 10 ? (i % 5 ? .6 : 1) : 1.5, i * .4, -.005, w / 2 - (i % 10 ? (i % 5 ? .3 : .5) : .75), 0, false), { color: INK }); };
  ramp(V(88, 9.03, 65), V(119, .05, 58), 2.2, (L) => ruler(L, 2.6));

  // ---- the street that is deeper than its sheet -------------------------------------------------------------------------------
  const cx = CARD.x, cz = CARD.z, card = new Ink(8); card.paint(paint); card.at(cx, 0, cz, () => { const w = CARD.w / 2, o = CARD.open; card.extrude([[-w, 0], [-o, 0], [-o, CARD.top], [o, CARD.top], [o, 0], [w, 0], [w, CARD.h], [-w, CARD.h]], .06);  card.at(0, CARD.top, .04, () => card.style(ST.ink, () => { for (let i = 0; i < 24; i++) card.at(-5.5 + i * .48, .5, 0, () => card.box(.28, .05, .02, 0, 0, 0)); }, { color: RED })); }, H); add(card, sheetMat); const blank = new Ink(12); blank.paint(paint); blank.at(cx, 0, cz, () => blank.style(ST.script, () => blank.at(0, 0, -.05, () => blank.quad(V(CARD.w / 2), V(-CARD.w / 2), V(-CARD.w / 2, CARD.h), V(CARD.w / 2, CARD.h))), { flex: .9 }), H); add(blank);
  const inner = new Ink(9), deepX = (d: number) => cx - d; inner.paint(paint); inner.style(ST.hatch, () => inner.quad(V(cx, .08, cz + 6.6), V(cx, .08, cz - 6.6), V(cx - CARD.deep, .08, cz - 6.6), V(cx - CARD.deep, .08, cz + 6.6), { ev: false }), { color: '#eddfbf' });
  for (let i = 0; i < 46; i++) for (let j = 0; j < 9; j++) if ((i * 7 + j * 3) % 5) inner.style(ST.stipple, () => inner.box(.9, .03, .72, cx - .5 - i, .08, cz - 3.1 + j * .78, 0, false), { color: (i + j) % 2 ? '#e4d3ac' : '#f6ecd3' });
  const dz = [1.2, 0]; ([-1, 1] as const).forEach((s, si) => { let k = 0; while (dz[si] < CARD.deep - 5) { const t = types[(k * 3 + si * 2) % 7]; k++; inner.at(deepX(dz[si] + t.w / 2), .08, cz + s * 4.4, () => house(inner, rng(900 + k + si * 20), { ...t, h: Math.min(t.h, 9), d: 2.2, glow: 1.4, back: false }), s > 0 ? Math.PI : 0); dz[si] += t.w + .1; } });
  inner.at(cx - CARD.deep, 0, cz, () => { inner.style(ST.paper, () => inner.quad(V(0, 0, 6.7), V(0, 0, -6.7), V(0, 22, -6.7), V(0, 22, 6.7), { eu: false, ev: false }), { color: '#f7e6bd' }); inner.at(.3, .08, 0, () => { inner.at(0, 0, 0, () => archBay(inner, { w: 8.6, h: 8, d: 1, pier: 1.8, spring: 3.4, trim: '#fbf4e2' })); inner.at(0, 8, 0, () => inner.style(ST.meridian, () => inner.lathe([[4, 0], [4.3, .6], [3.8, 2.6], [2.2, 4.6], [.5, 5.6], [0, 7.5]], 32), { color: BLUE })); }, H); });
  inner.quad(V(cx, 0, cz + 6.65), V(cx - CARD.deep, 0, cz + 6.65), V(cx - CARD.deep, 22, cz + 6.65), V(cx, 22, cz + 6.65), { eu: false, ev: false }); inner.quad(V(cx - CARD.deep, 0, cz - 6.65), V(cx, 0, cz - 6.65), V(cx, 22, cz - 6.65), V(cx - CARD.deep, 22, cz - 6.65), { eu: false, ev: false });
  inner.quad(V(cx, 22, cz + 6.7), V(cx - CARD.deep, 22, cz + 6.7), V(cx - CARD.deep, 22, cz - 6.7), V(cx, 22, cz - 6.7), { eu: false, ev: false });
  const gateTest = `{ bool seen = uGateIn > .5; if (!seen && uEye.x > uGate.x) { vec3 r = vW - uEye; float t = (uGate.x - uEye.x) / r.x; vec3 h = uEye + r * t; seen = t > 0. && t < 1. && abs(h.z - uGate.y) < uGate.z && h.y > -.1 && h.y < uGate.w; } if (!seen) discard; }`;
  const deep = add(inner, solidPrint(ws, { castShadow: false, side: THREE.DoubleSide, vertex: 'vFlat = .55;', surface: gateTest })); void deep;
  const inCol = new Ink(10); inCol.hull(CARD.deep + 12, 1, 13.4, cx - CARD.deep / 2 + 6, -.92, cz); inCol.hull(1, 14, 14, cx - CARD.deep + 1.1, 0, cz); for (const s of [-1, 1]) inCol.hull(CARD.deep, 14, 1, cx - CARD.deep / 2, 0, cz + s * 5.1); const inner2 = new Collider(inCol.collision()); for (let i = 0; i < 4; i++) warm(cx - 7 - i * 11, 4.4, cz, 13, 1.9);

  // ---- things left lying about --------------------------------------------------------------------------------------------------
  lay(-14, -4, 36, 42, 0, { tacks: true }); g.at(-14, .06, -4, () => { // a construction in progress under the dividers
    const cir = (x: number, z: number, r: number, a0: number, a1: number, w: number, c = INK) => g.stroke(Array.from({ length: 64 }, (_, i) => { const a = a0 + (a1 - a0) * i / 63; return V(x + Math.cos(a) * r, .004, z + Math.sin(a) * r); }), w, Y, { color: c }); const T = Math.PI * 2; for (const r of [14, 13.7]) cir(0, 0, r, 0, T, r > 13.9 ? .16 : .05); for (let i = 0; i < 6; i++) { const a = i / 6 * T; cir(Math.cos(a) * 7, Math.sin(a) * 7, 7, 0, T, .07); cir(Math.cos(a) * 14, Math.sin(a) * 14, 14, a + Math.PI - 1.05, a + Math.PI + 1.05, .07, i % 2 ? INK : RED); } for (let i = 0; i < 12; i++) { const a = i / 12 * T + .26; g.stroke([V(Math.cos(a) * 2, 0, Math.sin(a) * 2), V(Math.cos(a) * 17, 0, Math.sin(a) * 17)], .035, Y); } });
  g.at(-14, 0, -4, () => dividers(g, 44, 14), .5);
  g.at(24, 0, -4, () => { g.at(0, .3, 0, () => ruler(76, 6)); g.hull(76, .3, 6, 38, 0, 0); }, .05);
  g.at(-34, 0, 47, () => pencil(g, 1, 1, RED, false), 0, .0001); g.at(-126, .95, 40, () => pencil(g, 44, .95, BLUE, false), -.42, 1, 0, -H); g.at(118, 1.4, -6, () => pen(g, 52, 1.5, '#56709b'), 2.6);
  g.at(-122, 0, -20, () => burin(g, 2.1), .3); g.at(-124, 0, -30, () => burin(g, 1.8), .16); g.at(36, 0, -78, () => burin(g, 2), .12);
  const heap = (x: number, z: number, n: number, seed: number) => { const r = rng(seed); let a = x; for (let i = 0; i < n; i++) { const w = 3 + r() * 4, h = 17 + r() * 15, d = 11 + r() * 4, c = [DIM, '#b8432c', '#5f7ba6', '#e6d3a8', '#3a4b6e', '#cdb88a'][r() * 6 | 0]; g.at(a + w / 2, 0, z, () => { g.style(ST.cloth, () => g.box(w, h, d, 0, 0, 0), { color: c }); g.with({ color: OCHRE, collide: false }, () => { for (const y of [.12, .18, .76, .82]) g.box(w + .2, .3, d + .2, 0, h * y, 0); }); g.style(ST.pages, () => g.box(w - 1, .1, d - 1, 0, h, 0), { color: '#fbf4e2' }); g.style(ST.script, () => g.quad(V(-w * .34, h * .3, d / 2 + .12), V(w * .34, h * .3, d / 2 + .12), V(w * .34, h * .7, d / 2 + .12), V(-w * .34, h * .7, d / 2 + .12)), { color: CREAM, flex: .95 }); }, 0, 1, 0, i === n - 1 ? -.13 : 0); a += w + .15; } };
  heap(-128, -78, 13, 5); heap(46, -79, 14, 6);
  for (const [x, z, r] of [[36, 72, 0], [126, 66, 1.8], [126, -72, 2.4], [-96, 36, 1.7], [-24, 24, 1.3], [40, -10.4, 1.4], [-70, -16, 1.9], [24, -20, 1.1], [98, 4, 1.5]]) if (r) g.at(x, 0, z, () => crumple(g, r, R), R() * 6);
  for (let i = 0; i < 12; i++) g.at(-30 + R() * 16, 0, 60 + R() * 4 - (i % 3) * 1.4, () => shaving(g, .5 + R() * .7, 1.2 + R(), .8), R() * 6);
  g.at(-90, 0, 41, () => { g.style(ST.stipple, () => g.lathe([[4.6, 0], [4.9, .3], [4.4, .7], [3.5, .8], [3.4, .5], [0, .45]], 40, {}), { color: RED }); g.at(0, .47, 0, () => g.with({ color: '#e8654a', collide: false }, () => g.extrude([[-1, -.5], [-.35, -.62], [0, -1], [.35, -.62], [1, -.5], [.72, 0], [1, .5], [.35, .38], [0, .02], [-.35, .38], [-1, .5], [-.72, 0]].map(([x, y]) => [x * 2.4, y * 2.4] as [number, number]), .5)), 0, 1, -H); }); // the seal of this place
  lay(-100, 18, 20, 15, .3, { style: ST.script, h: 1.1 }); lay(112, -4, 22, 16, -.24, { style: ST.script, h: .9 }); lay(30, 73, 30, 17, .05, { style: ST.script, h: 1.2 }); lay(-98, 78, 24, 12, -.08, { style: ST.script, h: .8 }); lay(-66, -30, 16, 20, .4);
  g.at(112, 0, 34, () => book(g, 26, 5, 30, '#3f5c8a')); ramp(V(99.6, 5.02, 34), V(80, .06, 34), 3.6, (L) => ruler(L, 4)); lay(112, 34, 15, 11, -.12, { y: 5.02, style: ST.script, h: .42 });

  // candle ends along the side the lamp does not reach
  for (const [x, z, h, r] of [[123.5, 53.5, 4.6, 1.5], [129.6, 27, 2.6, 1.2], [122.6, 6, 6.2, 1.6], [128.6, -18, 3.4, 1.3], [118, -30, 5, 1.4], [-126, 62, 4.2, 1.5]]) { g.at(x, 0, z, () => {
      g.style(ST.rings, () => g.lathe([[r * 1.9, 0], [r * 2.1, .14], [r * 1.8, .3], [r * 1.3, .34], [r * 1.08, .7], [r, 1.2], [r, h], [r * .86, h + .1], [r * .5, h - .12], [0, h - .16]], 32), { color: '#f3e3bd' });
      g.with({ collide: false }, () => { for (let i = 0; i < 5; i++) { const a = i * 1.35 + x, l = .8 + (i * .37 % 1) * h * .5; g.at(Math.cos(a) * r, h - l, Math.sin(a) * r, () => g.lathe([[0, 0], [.17, .1], [.13, l], [0, l + .05]], 8, { collide: false })); } g.style(ST.ink, () => g.cyl(.05, .5, 0, h - .16, 0, 6)); g.with({ glow: 5, color: '#ffc46a' }, () => g.at(0, h + .28, 0, () => g.lathe([[0, 0], [.17, .16], [.2, .34], [.1, .7], [0, 1.05]], 12, { collide: false }))); }); }); warm(x, h + 1.6, z, 26, 13); }
  add(g);
  const lampG = new Ink(11), head = V(-90, 66, 20); deskLamp(lampG, V(-117, 0, 8), V(-128, 58, -14), head, V(...SUN).normalize().negate()); const lampMesh = add(lampG, unshadowed); col.at(-117, 0, 8, () => col.hullCyl(13, 3, 0, 20));
  // the beam: two shells of air that only add light
  const beamM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: {}, vertexShader: 'out vec3 vN2, vV; out float vT; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vN2 = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; vT = uv.y; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'precision highp float; in vec3 vN2, vV; in float vT; layout(location = 0) out vec4 o; void main(){ float r = abs(dot(normalize(vN2), normalize(vV))); o = vec4(vec3(1., .70, .36) * pow(r, 2.2) * pow(vT, 2.6) * .16, 0.); }' });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(15, 92, 150, 64, 1, true), beamM); beam.position.copy(head).addScaledVector(V(...SUN).normalize(), -90); beam.quaternion.setFromUnitVectors(Y, V(...SUN).normalize()); beam.layers.set(2); beam.frustumCulled = false; scene.add(beam);

  col.cpos.push(...table.cpos, ...g.cpos, ...line.cpos, ...bottle.cpos, ...scroll.cpos); const collider = new Collider(col.collision());

  // ---- life ----------------------------------------------------------------------------------------------------------------------
  const map = new TableMap(scene, ws, U, { x: MAP.x, z: MAP.z, w: MAP.w * 2, d: MAP.d * 2, tx: TX, tz: TZ }); map.hidden.push(lampMesh);
  const snails = ([[60, 34, 3], [70, -44, 5], [-94, -34, 7], [-20, 60, 9], [20, -40, 11]] as const).map(([x, z, s]) => { const q = new ScrollSnail(ws, V(x, 0, z), s); scene.add(q.root); return q; });
  const flock = new Foldwings(ws, 34, { center: V(-16, 24, -6), radius: 26, height: 12, colors: ['#fbf4e2', '#f3e8cd', '#d2452a'], size: 1.1 }); scene.add(flock.mesh);

  // ---- being drawn -----------------------------------------------------------------------------------------------------------------
  const strips = [climb, up, down, ...S], G = (into: THREE.Vector3, o: Partial<Gate> = {}): Gate => ({ into, ...o });
  climb.ends = [G(panels[0].X, { out: P(0).add(V(-.4, 0, 1.4)), face: V(0, 0, 1) }), G(panels[5].X.clone().negate(), { out: V(P(6).x - .2, MESA.y, P(6).z - 1.6), face: V(0, 0, -1) })];
  up.ends = [G(V(0, 0, -1), { out: V(bx + 23, by, bz - .9), face: V(0, 0, 1) }), G(V(-1, 0, 0), { act: () => { turning = turning || 1; return true; } })];
  down.ends = [null, G(V(0, 0, -1), { out: V(bx - 23, by, bz - .9), face: V(0, 0, 1) })];
  S[0].ends = [G(V(1, 0, 0), { out: V(-47.2, 0, 70), face: V(-1, 0, 0) }), G(V(-1, 0, 0), { link: { strip: S[1], end: 0 } })];
  S[1].ends = [G(V(1, 0, 0), { link: { strip: S[0], end: 1 } }), G(V(-1, 0, 0), { link: { strip: S[2], end: 0 } })]; S[2].ends = [G(V(1, 0, 0), { link: { strip: S[1], end: 1 } }), G(V(-1, 0, 0), { link: { strip: S[3], end: 0 } })];
  S[3].ends = [G(V(1, 0, 0), { link: { strip: S[2], end: 1 } }), G(V(-1, 0, 0), { out: V(63.6 + 1.6, KS.y + .02, 72), face: V(1, 0, 0) })];

  type Drawn = { strip: Strip; s: number; dir: number; side: number; walked: number; low: number };
  let drawn: Drawn | null = null, press = 0, coolT = 0, turning = 0, riding = false, sinceDoor = -1, inside = false, deepest = 0, mapWalk = 0, slide = V(), lastPage: { p: THREE.Vector3; N: THREE.Vector3; Y: THREE.Vector3 } = { p: V(), N: V(0, 0, 1), Y: Y.clone() }, lastSide = 1, quick = 0;
  const flatInk = figureInk(ws), spare = new THREE.Mesh(new THREE.PlaneGeometry(.01, .01), flatInk); spare.visible = false; scene.add(spare); // nobody wears it yet, but it has to be ready
  const ownInk = new Map<THREE.Mesh, THREE.Material>(), ahead = V(0, 0, -1);
  const enter = (k: Game['walker'], strip: Strip, s: number, dir: number, side: number) => { const f = strip.at(s, dir); drawn = { strip, s, dir, side, walked: 0, low: f.p.y }; slide.copy(k.pos).sub(f.p); if (slide.length() > 2.4) slide.set(0, 0, 0); coolT = .5; };
  const leave = (k: Game['walker'], p: THREE.Vector3, face: THREE.Vector3) => { slide.copy(k.pos).sub(p); k.pos.copy(p); k.up.copy(Y); k.fwd.copy(face).setY(0).normalize(); k.vel.copy(k.fwd).multiplyScalar(k.speed * .6); k.vy = 0; k.grounded = true; drawn = null; coolT = .7; quick = .5; };
  const clear = (gm: Game) => { drawn = null; press = 0; coolT = 0; riding = false; inside = false; deepest = 0; sinceDoor = -1; slide.set(0, 0, 0); world.collider = collider; void gm; };

  const wonders = [
    { id: 'flat', line: 'Ink, and rather thinner than usual.' },
    { id: 'climb', line: 'The stair was only drawn. The height is not.' },
    { id: 'door', line: 'In at one drawing, out at another.' },
    { id: 'leaf', line: 'The page was turned. You were on it.' },
    { id: 'thin', line: 'Forty metres deep, and no thickness at all.' },
    { id: 'table', line: 'There you are, on the table, on the table.' },
  ];
  const on = (s: Strip, d: number) => { const f = s.at(d); return { p: f.p.clone().addScaledVector(f.N, .1), up: f.Y.clone() }; };
  const leafTile = on(up, up.length * .62), versoTile = on(down, down.length * .45);
  const tesserae = [{ p: V(48, .06, 34) }, on(climb, 14 * 3.3), { p: V(10, 12.02, -50) }, { p: V(scrollAt(.4)[0], scrollAt(.4)[1], SZ) }, { p: jetty.a.clone().addScaledVector(jd, 23.4).setY(2.3) }, { p: V(MAP.x, .1, MAP.z) }, leafTile, versoTile, { p: V(cx - CARD.deep + 5, .1, cz) }, on(S[2], S[2].length * .5), { p: V(-14, .06, -4) }, { p: V(84, .06, -42) }];

  // ---- a walk past everything, for tools/play.mjs ------------------------------------------------------------------------------------
  /** Push into a drawing until it takes the walker in, then keep to its line until it lets go again. */
  const trace = (into: THREE.Vector3): Step => { let was = false; return () => { if (!drawn) return was ? null : { wish: into.clone() }; was = true; return riding ? {} : { wish: drawn.strip.at(drawn.s, drawn.dir || 1).t.multiplyScalar(drawn.dir || 1) }; }; };
  const to = (...p: [number, number][]) => p.map(([x, z]) => V(x, 0, z)), E = V(1), N = V(0, 0, -1);
  const route: Step[] = [
    ...to([99, 34], [79, 34], [48, 34], [17, 36], [16, 45], [14, 52], [8, 51.6]), trace(panels[0].X), tesserae[2].p, ...to([4, -52], [-8, -46.5], [-8, -52]), tesserae[3].p, ...to([-75.5, -52], [-75.5, -46], [-88, -46]), tesserae[5].p,
    ...to([-88, -34], [-64, -20], [-52.2, -11.8]), V(jetty.a.x, 0, jetty.a.z), tesserae[4].p, V(jetty.a.x, 0, jetty.a.z), ...to([-52.2, -11.8], [-28, -13]), tesserae[10].p, ...to([-30, 6], [-30, 30], [-37, 35], [-37, 25.6]), trace(N),
    ...to([-83, 35], [-76, 42], [-55, 48], [-54, 64]), tesserae[8].p, ...to([-54, 64], [-55, 53.5], [-63.5, 53.5], [-54, 58], [-48, 70]), trace(E), ...to([87, 65], [119, 58], [128.5, 48], [128.5, 0], [124, -16]), ...Array.from({ length: 6 }, (_, i) => { const x = 114 - i * 5; return V(x, 0, -42 - Math.sin(x * .13) * 7); }), tesserae[11].p,
  ];

  const world: World = {
    key: 'paper', name: 'The Paper World', shader: ws, scene, collider, footing: { mode: 'fixed', edge: 'hold' }, wonders, tesserae, lamps, route,
    look: { ...LOOK, sunDir: SUN, sunColor: '#ffd49a', sunPower: 2.5, skyAmb: '#8a93bd', midAmb: '#7d7f9e', lowAmb: '#6b5a4a', ambPower: .62, skyPower: 1, cloud: [0, .2, 1, 1], fogColor: '#0d1020', fog: [.0011, .01, 0, .05], mist: [0, 0, .1, .02], shafts: .06, exposure: 1.0, contrast: 1.05, saturation: 1.06, shadowTint: '#eceefc', highTint: '#fffaf0', bloom: .22, hatch: .5, outline: .8, vignette: .5, paper: '#f3e8cd', ink: '#11141f', aoTint: '#1f2136', aoRadius: 1.7 },
    cam: { ...CAM, start: 9, max: 215, pitch: .16, focus: V(-12, 0, 0), focusFrom: 36, focusTo: 150, minPitch: -.3, fov: 50 },
    spawn: { p: V(108, 5.08, 34), fwd: V(-1, 0, -.02).normalize() },
    tile: [[-1, -.5], [-.35, -.62], [0, -1], [.35, -.62], [1, -.5], [.72, 0], [1, .5], [.35, .38], [0, .02], [-.35, .38], [-1, .5], [-.72, 0]], tileColor: '#d2452a',

    move(gm: Game, wish, run, jump, dt) {
      const k = gm.walker; coolT -= dt; quick -= dt; const speed = run ? k.runSpeed : k.walkSpeed;
      if (riding && drawn) { k.speed = 0; k.vel.set(0, 0, 0); k.grounded = true; const f = drawn.strip.at(drawn.s); k.pos.copy(f.p); k.up.copy(f.Y); lastPage = { p: f.p, N: f.N, Y: f.Y }; return; }
      if (drawn) {
        const d = drawn, f0 = d.strip.at(d.s, d.dir || 1), w = f0.X.clone().multiplyScalar(wish.dot(f0.X)).addScaledVector(f0.Y, wish.dot(f0.Y) - wish.dot(f0.N) * d.side * .35); const go = wish.lengthSq() > .01;
        // standing sheets let you step out towards the side you came from, wherever the line runs along solid ground
        if (go && f0.page.standing && coolT < 0 && wish.dot(f0.N) * d.side > .8) { const o = f0.p.clone().addScaledVector(f0.N, d.side * .8), h = collider.cast(o.clone().addScaledVector(Y, .6), V(0, -1, 0), 1); if (h) { leave(k, h.p.clone(), f0.N.clone().multiplyScalar(d.side)); return; } }
        k.speed += ((go ? speed : 0) - k.speed) * (1 - Math.exp(-dt * 11)); const r = d.strip.walk(d.s, d.dir, w, k.speed * dt), moved = Math.abs(r.s - d.s); d.s = r.s; if (r.dir) d.dir = r.dir; d.walked += moved; k.travelled += moved; if (!moved) k.speed *= .8;
        if (sinceDoor >= 0) { sinceDoor += moved; if (sinceDoor > 3) { gm.wonder('door'); sinceDoor = -1; } } gm.measure('flat', d.walked / 9); if (d.walked > 9) gm.wonder('flat');
        const f = d.strip.at(d.s, d.dir || 1); d.low = Math.min(d.low, f.p.y);
        if (r.dir) k.fwd.lerp(f.t.clone().multiplyScalar(d.dir).addScaledVector(f.Y, -f.t.dot(f.Y) * d.dir), 1 - Math.exp(-dt * 14)); k.fwd.addScaledVector(f.Y, -k.fwd.dot(f.Y)).normalize(); k.up.copy(f.Y); k.vel.copy(f.t).multiplyScalar(d.dir * k.speed); k.grounded = true;
        slide.multiplyScalar(Math.exp(-dt * 9)); k.pos.copy(f.p).add(slide); lastPage = { p: f.p, N: f.N, Y: f.Y }; lastSide = d.side;
        const e = d.s >= d.strip.length - 1e-4 ? 1 : d.s <= 1e-4 ? 0 : -1, gate = e < 0 ? null : d.strip.ends[e as 0 | 1];
        if (gate && go && coolT < 0) {
          const out = d.strip.at(d.s, e ? 1 : -1).t.multiplyScalar(e ? 1 : -1); if (w.dot(out) < .2) return;
          if (gate.act) { gate.act(); return; }
          if (gate.link) { // the same door on another sheet: carry the camera across so that only the surroundings change
            const a = f, t = gate.link.strip, s = gate.link.end ? t.length : 0, b = t.at(s, gate.link.end ? -1 : 1), T = new THREE.Matrix4().makeBasis(b.X, b.Y, b.N).setPosition(b.p).multiply(new THREE.Matrix4().makeBasis(a.X, a.Y, a.N).setPosition(a.p).invert());
            k.transform(T); gm.orbit.transform(T); gm.avatar.transform(T); drawn = { strip: t, s, dir: gate.link.end ? -1 : 1, side: d.side, walked: d.walked, low: 1e9 }; k.pos.copy(b.p); lastPage = { p: b.p, N: b.N, Y: b.Y }; slide.set(0, 0, 0); sinceDoor = 0; coolT = .25; gm.ripple(b.p); return;
          }
          if (gate.out) { if (d.strip === climb && e === 1 && gate.out.y - d.low > 9) gm.wonder('climb', gate.out); leave(k, gate.out.clone(), gate.face!); }
        }
        return;
      }
      const was = k.pos.clone(); k.up.copy(Y); k.step(world.collider, wish, run, jump, dt);
      if (coolT > 0 && slide.lengthSq() > 1e-6) slide.multiplyScalar(Math.exp(-dt * 9));
      // through the card
      const d0 = was.x - cx, d1 = k.pos.x - cx, zz = Math.abs(k.pos.z - cz);
      if (!inside && zz < CARD.w / 2 + .25) { if (d0 >= 0 && d1 < .3) { if (zz < CARD.open - .35) { if (d1 < 0) { inside = true; world.collider = inner2; } } else k.pos.x = cx + .3; } else if (d0 < 0 && d1 > -.35) k.pos.x = cx - .35; }
      else if (inside) { deepest = Math.max(deepest, -d1); if (d1 > .05) { inside = false; world.collider = collider; } }
      if (!inside && deepest > 30 && d1 < 1.2 && d1 > -3 && zz > CARD.w / 2 && zz < CARD.w / 2 + 7) gm.wonder('thin', V(cx, 4, cz));
      if (inside || wish.lengthSq() < .01) return;
      // into a drawing: at the end of its line, or straight into a standing sheet where the line meets the ground
      if (coolT < 0) for (const s of strips) for (const e of [0, 1] as const) { const gate = s.ends[e]; if (!gate || !gate.out || (s === up && recto.turn > .01) || (s === down && recto.turn < .99)) continue; const f = s.at(e ? s.length : 0, e ? -1 : 1); if (f.p.distanceTo(k.pos) < 1.15 && wish.dot(gate.into) > .55) { enter(k, s, e ? s.length : 0, e ? -1 : 1, f.page.standing ? Math.sign(gm.orbit.cam.position.clone().sub(f.p).dot(f.N)) || 1 : 1); return; } }
      for (const p of walls) { const rel = k.pos.clone().sub(p.o), x = rel.dot(p.X), y = rel.y, n = rel.dot(p.N), nw = was.clone().sub(p.o).dot(p.N), sg = Math.sign(nw) || 1; if (x < -.1 || x > p.w + .1 || y < -.5 || y > p.h || n * sg > .34) continue;
        const s = p === first ? S[0] : climb; if (coolT < 0) for (let i = 1; i < s.stops.length; i++) { const a = s.stops[i - 1], b = s.stops[i]; if (a.page !== p || b.page !== p || a.x === b.x || x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue; const q = s.sAt(i, x), f = s.at(q); if (Math.abs(f.y - y) < .4 && wish.dot(p.N) * sg < -.25) { enter(k, s, q, Math.sign(wish.dot(f.t)) || 1, sg); return; } }
        k.pos.addScaledVector(p.N, sg * .34 - n); }
    },

    placed(gm: Game) { clear(gm); },

    update(gm: Game, dt) {
      const k = gm.walker, a = gm.avatar, eye = gm.orbit.cam.position; press += ((drawn ? 1 : 0) - press) * (1 - Math.exp(-dt * 9)); if (!drawn && press < .02) press = 0;
      // the leaf
      if (turning) { const f0 = riding ? up.at(up.length) : null; recto.turn = Math.min(1, Math.max(0, recto.turn + turning * dt / 4.6)); if (f0) { // feet, cloth and tape are simulated in the world, so the page has to carry them along
        const f1 = up.at(up.length), T = new THREE.Matrix4().makeBasis(f1.X, f1.Y, f1.N).setPosition(f1.p).multiply(new THREE.Matrix4().makeBasis(f0.X, f0.Y, f0.N).setPosition(f0.p).invert()); a.transform(T); k.fwd.transformDirection(T); }
        const mine = drawn && (drawn.strip === up || drawn.strip === down); if (turning > 0 && mine) riding = true; if (recto.turn >= 1 || recto.turn <= 0) { if (riding && drawn && recto.turn >= 1) { drawn.strip = down; drawn.s = 0; drawn.dir = 1; drawn.side = 1; lastSide = 1; verso.turn = 1; { const f = down.at(0); lastPage = { p: f.p, N: f.N, Y: f.Y }; } gm.wonder('leaf'); coolT = .3; } riding = false; turning = 0; } }
      else if (recto.turn >= 1 && !drawn && Math.hypot(k.pos.x - bx, k.pos.z - mid) > 46) turning = -1;
      verso.turn = recto.turn; const [la, lb] = Leaf.angles(recto.turn); U.uLeaf.value.set(la, lb, bw, 0); if (riding && drawn) { const f = up.at(up.length), q = gm.orbit.cam.position.clone().sub(f.p).dot(f.N); lastPage = { p: f.p, N: f.N, Y: f.Y }; lastSide = q >= 0 ? 1 : -1; k.pos.copy(f.p); }
      { const f = on(up, up.length * .62), h = on(down, down.length * .45); leafTile.p.copy(f.p); versoTile.p.copy(h.p); leafTile.up.copy(f.up); versoTile.up.copy(h.up); if (recto.turn < .5) versoTile.p.y -= 4; else leafTile.p.y -= 4; }
      // press the walker into the page: every point of them moves along the normal of the sheet until nothing is left of it
      const sq = 1 - press * .985, N = lastPage.N; a.root.matrixAutoUpdate = false; const m = a.root.matrix; m.identity();
      if (press > 0) { const c = 1 - sq, o = lastPage.p.clone().addScaledVector(N, lastSide * .09 * press), e = m.elements, d = o.dot(N) - lastPage.p.dot(N); e[0] -= c * N.x * N.x; e[1] = -c * N.x * N.y; e[2] = -c * N.x * N.z; e[4] = e[1]; e[5] -= c * N.y * N.y; e[6] = -c * N.y * N.z; e[8] = e[2]; e[9] = e[6]; e[10] -= c * N.z * N.z; const q = c * lastPage.p.dot(N) + d; e[12] = N.x * q; e[13] = N.y * q; e[14] = N.z * q; }
      a.root.matrixWorldNeedsUpdate = true; U.uPgN.value.copy(N).multiplyScalar(lastSide); U.uPgY.value.copy(lastPage.Y); U.uSq.value = sq;
      const inkNow = press > .5; if (inkNow !== ownInk.size > 0) { if (inkNow) a.root.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh) { ownInk.set(x, x.material as THREE.Material); x.material = flatInk; } }); else { ownInk.forEach((v, x) => { x.material = v; }); ownInk.clear(); } }
      ahead.lerp(k.fwd, 1 - Math.exp(-dt * 2.4)); U.uAhead.value.set(ahead.x, 1, ahead.z);
      // seen from in front the card is a street; the walker behind it is behind forty metres of houses
      const eyeIn = inside && eye.x < cx; U.uGateIn.value = eyeIn ? 1 : 0; const t = (cx - eye.x) / (k.pos.x - eye.x || 1e-6); a.visible = !(!inside && eye.x > cx && k.pos.x < cx && k.pos.x > cx - CARD.deep && t > 0 && t < 1 && Math.abs(eye.z + (k.pos.z - eye.z) * t - cz) < CARD.open && eye.y + (k.pos.y + 1 - eye.y) * t < CARD.top); a.root.visible = a.visible;
      U.uPx.value = Math.max(4.6, gm.pipe.internalSize[1] / 900 * 5.6);
      const nearMap = !drawn && Math.abs(k.pos.x - MAP.x) < MAP.w + 2 && Math.abs(k.pos.z - MAP.z) < MAP.d + 2 && k.pos.y < 1; if (nearMap) { mapWalk += k.speed * dt; gm.measure('table', mapWalk / 9); if (mapWalk > 9) gm.wonder('table'); } map.update(gm, k, dt);
      snails.forEach((s) => s.update(gm, dt)); flock.update(gm, dt);
      boats.forEach((b, i) => { const A = i * 1.257 + gm.time * .018 * (i % 2 ? 1 : -.7), q = 7 + i * 1.7; b.position.set(POOL.x + Math.cos(A) * q, .02 + Math.sin(gm.time * .9 + i) * .05, POOL.z + Math.sin(A) * q * .85); b.rotation.set(Math.sin(gm.time * .7 + i) * .05, -A + i, Math.sin(gm.time * .5 + i * 2) * .06); });
      (world as any).debug = { drawn, press, turn: recto.turn, inside, riding };
    },
    camera(gm, dt) {
      const o = gm.orbit; if (!drawn || o.overview > .3) return;
      const f = drawn.strip.at(drawn.s, drawn.dir || 1); if (o.idle > .8 || drawn.walked < 4) { const lean = drawn.strip.stops[0].page.standing ? .62 : .42, want = f.N.clone().multiplyScalar(-drawn.side).addScaledVector(f.X, Math.sign(f.t.dot(f.X)) * (drawn.dir || 1) * lean); if (riding) want.set(0, -1, 0); want.addScaledVector(o.up, -want.dot(o.up)).normalize(); if (o.dir.dot(want) < -.95) o.dir.applyAxisAngle(o.up, .1); o.dir.lerp(want, 1 - Math.exp(-dt * (drawn.walked < 4 ? 3.4 : 1.5))).addScaledVector(o.up, -o.dir.dot(o.up)).normalize(); if (o.want < 11 && drawn.walked < 3) o.want += (11 - o.want) * dt * 2; }
    },
    dispose() { map.dispose(); },
  };
  return world;
}
