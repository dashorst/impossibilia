import * as THREE from 'three';
import { Geo } from '../../engine/geo';
import { cornice, dome, lantern, railing, windowBay } from '../../engine/kit';
import { inkMaterial, type WorldShader } from '../../engine/material';
import { LAYER, type Room } from '../../engine/pipeline';
import { U } from '../../engine/uniforms';
import type { Body, Collider } from '../../engine/collider';
import type { Game } from '../../engine/game';
import type { Lamp } from '../../engine/world';
import { Halves, type Part } from './halves';
import { Helix, hullRing, hullWall, ironRail, sector, stairs } from './helix';

/*
 * The lighthouse whose stair only goes down.
 *
 * One door on the terrace, one on the gallery TOP metres above it. The shaft between them is an ordinary winding stair, DROP metres deep, that starts at the
 * lower door and ends at the upper one. So it cannot stand still: while somebody walks down it, it rises, by exactly as much as the two doors ask for. Nothing jumps.
 * Whoever is inside sees nothing of that: each window looks out from where it would be if the stair stood still (halves.ts). And whoever looks on from far off sees somebody
 * go up an ordinary stair from the one door to the other.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), TAU = Math.PI * 2;
const PALE = '#e2d0ae', STONE = '#cdb48c', TERRA = '#bf5f3d', VERD = '#5b9187', TEAL = '#2f7f86', GOLD = '#d9b36a', PLASTER = '#e6cfa6';
const RI = 2.7, EYE = 1.12, TURNS = 2, DROP = 7.2, STEPS = 36, HEAD = 3.4, DOOR = .64, SPRING = 1.72;
/** From how far off somebody looks on, instead of going along. */
const FAR = 14;
/** How far behind somebody the eye goes through a door, along the way they went. */
const CLOSE = 2.7;
/** Between which windows what they look out on changes. */
const SPLIT = 5.63;
/** The part of the stair at either end where the shaft stands still. */
const SHUT = .115;
/** Where along the stair the windows are. The sill of the second is level with the terrace. */
const PANES = [1.05, 2.1, ...Array.from({ length: 7 }, (_, i) => 3.67 + i * 1.31)];
/** Where the floors outside begin, clear of what the windows are looked through. */
export const BRINK = 3.06;
/** Height of the gallery, its outer edge, and how high the drum stands above it. */
export const TOP = 9.6, GALLERY = 5.15; const DRUM = 4.3;
const wall = (y: number) => 3.42 - .4 * y / (TOP + DRUM);
interface Hole { a: number; half: number; y: number; spring: number; rise: number }

/** Round wall with arched openings, one quad thick, facing in or out. */
function pierced(g: Geo, r: (y: number) => number, side: 1 | -1, y0: number, y1: number, holes: Hole[], n = 72) {
  const P: number[] = [], N: number[] = [], I: number[] = [], cuts = new Set<number>(), norm = (a: number) => ((a % TAU) + TAU) % TAU; for (let i = 0; i < n; i++) cuts.add(i / n * TAU); for (const h of holes) for (let j = 0; j <= 10; j++) cuts.add(norm(h.a - h.half * Math.cos(j / 10 * Math.PI)));
  const at = [...cuts].sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 1e-5); at.push(at[0] + TAU);
  const edge = (h: Hole, a: number) => h.y + h.spring + h.rise * Math.sqrt(Math.max(0, 1 - (Math.atan2(Math.sin(a - h.a), Math.cos(a - h.a)) / h.half) ** 2));
  const quad = (a: number, b: number, l0: number, l1: number, h0: number, h1: number) => { const i = P.length / 3; for (const [t, y] of [[a, l0], [b + 2e-3, l1], [b + 2e-3, h1], [a, h0]]) { P.push(Math.cos(t) * r(y), y, Math.sin(t) * r(y)); N.push(Math.cos(t) * side, 0, Math.sin(t) * side); } if (side > 0) I.push(i, i + 2, i + 1, i, i + 3, i + 2); else I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  for (let i = 0; i < at.length - 1; i++) { const a = at[i], b = at[i + 1], m = (a + b) / 2; let la = y0, lb = y0; for (const h of holes.filter((q) => Math.abs(Math.atan2(Math.sin(m - q.a), Math.cos(m - q.a))) < q.half).sort((p, q) => p.y - q.y)) { if (h.y > la + 1e-3) quad(a, b, la, lb, h.y, h.y); la = edge(h, a); lb = edge(h, b); } quad(a, b, la, lb, y1, y1); }
  g.with({ collide: false }, () => g.mesh(P, N, I));
}
/** Outline of an arched opening of half width w. */
const arched = (w: number, spring: number, foot = 0): [number, number][] => [[-w, foot], [w, foot], ...Array.from({ length: 13 }, (_, i): [number, number] => [Math.cos(i / 12 * Math.PI) * w, spring + Math.sin(i / 12 * Math.PI) * w])];
/** The band round such an opening, open at the foot. */
const arch = (w: number, spring: number, wide: number, foot = 0): [number, number][] => [[w, foot], [w + wide, foot], ...arched(w + wide, spring).slice(2), [-w - wide, foot], [-w, foot], ...arched(w, spring).slice(2).reverse()];
/** Stand in a round wall at bearing a, facing out. */
const facing = (g: Geo, a: number, r: number, y: number, f: () => void) => g.at(Math.cos(a) * r, y, Math.sin(a) * r, f, Math.PI / 2 - a);

export class Lighthouse {
  readonly helix: Helix; /** The walker is on the stair. */ inside = false; private from: 0 | 1 = 0; private off = 0; private lit = 0; private open = [0, 0]; private body!: Body; /** What closes the two doors for the eye while nobody is near them. */ private plugs: Body[] = [];
  readonly halves: Halves; private upward: Helix; /** What there is of it for who looks on from outside. */ private climb: THREE.Mesh[] = []; /** How far it is them for whom it is drawn: 0 for an eye that goes along, 1 for one that looks on from far off. */ private away = 0; lamps: Lamp[] = []; private skin: THREE.Mesh[] = []; private cage: THREE.Mesh[] = []; private leaves!: THREE.InstancedMesh; private beam!: THREE.Mesh; private glass = { value: .5 }; private inner = { value: 0 }; /** How much there is of the shaft for the eye. */ private shown = { value: 1 }; private sweep!: Lamp;
  /** `at` is the middle of the terrace, `a` the bearing of both doors. */
  constructor(ws: WorldShader, readonly at: THREE.Vector3, readonly a: number) {
    this.helix = new Helix({ c: at.clone().setY(0), r0: EYE, r1: RI, a0: a, dir: 1, end: TURNS * TAU, drop: DROP, steps: STEPS, flat: [.55, .55] }, [{ half: .3, out: 3.86 }, { half: .3, out: 3.86 }]);
    // the same way, seen from outside: it goes round as the other does and has as many steps, but up
    this.upward = new Helix({ ...this.helix.s, c: at.clone().setY(TOP), dir: -1, drop: TOP }, [{ half: 0 }, { half: 0 }]);
    const h = this.helix, W = PANES.map((p) => ({ a: h.angle(p), y: h.level(p) + 1.8, p })); W.push({ a, y: 1.2, p: 0 }, { a, y: 1.2 - DROP, p: h.s.end });
    this.halves = new Halves({ at, helix: h, r: 3.02, drop: DROP, head: HEAD, split: SPLIT, tops: [0, TOP + DROP] }, W); this.halves.dress(ws);
  }
  /** Puts it up. What its windows show changes every material of the place, so those are made in between. */
  build(ws: WorldShader, scene: THREE.Scene) {
    const { at } = this, add = (g: Geo, m: THREE.Material, l: THREE.Mesh[]) => { const o = new THREE.Mesh(g.build(), m); o.position.copy(at); scene.add(o); l.push(o); return o; };
    this.outside(ws, add); this.shaft(ws, add, this.upward, [], this.climb); this.shaft(ws, add, this.helix, PANES, this.cage); for (const m of this.climb) m.position.y = TOP; this.leaves = this.doors(ws); scene.add(this.leaves);
    this.beam = this.light(); scene.add(this.beam);
    const lamp = (r: number, k: number) => ({ p: V(), r, c: new THREE.Color('#ff9d4a').multiplyScalar(k), flicker: .12 }); this.lamps = [lamp(6, 1), lamp(6, 1), lamp(7.5, 2.8), lamp(7.5, 2.8), lamp(7.5, 2.8)]; this.sweep = { p: V(), r: 26, c: new THREE.Color(0, 0, 0) }; this.lamps.push(this.sweep);
    this.lamps[0].p.copy(at).add(this.helix.out(0).multiplyScalar(4.1)).setY(2.9); this.lamps[1].p.copy(at).add(this.helix.out(0).multiplyScalar(4)).setY(TOP + 2.9);
  }
  /** What the world's collider and masonry need: the walls, and the gallery round the top. Drawn at the middle of the terrace. */
  masonry(o: Geo) {
    const A = this.a, gap = DOOR / 3.4, seg = 26; for (const y of [0, TOP]) hullWall(o, wall(y) + .02, y, y + 4.6, A + gap, A + TAU - gap, 26); hullWall(o, wall(5), 4.6, TOP, 0, TAU, 20);
    hullRing(o, RI + .04, GALLERY, TOP, 0, TAU, 30); hullRing(o, RI + .04, GALLERY, TOP - .7, 0, TAU, 30); hullRing(o, RI + .04, 5.7, 0, 0, TAU, 30);
    o.with({ color: STONE, collide: false }, () => o.lathe([[wall(TOP - 2.6), TOP - 2.6], [3.3, TOP - 2.1], [3.45, TOP - 1.5], [4.1, TOP - .95], [4.75, TOP - .62], [4.95, TOP - .5]], 48)); o.with({ color: PALE, collide: false }, () => o.lathe([[4.95, TOP - .5], [GALLERY + .12, TOP - .42], [GALLERY + .16, TOP - .16], [GALLERY + .02, TOP - .1], [GALLERY + .02, TOP], [BRINK, TOP]], 48)); for (const y of [0, TOP]) o.with({ color: PALE, collide: false }, () => o.at(0, y, 0, () => sector(o, RI + .03, BRINK + .04, A - .7, A + .7, -.06, 0, 12)));
    // the floor of the terrace is as thick as the ones it leads to: from the windows that pass it one sees its edge, and then what is under it
    o.with({ color: STONE, collide: false }, () => o.lathe([[BRINK, 0], [BRINK, -.5], [GALLERY + .4, -.5]], 48));
    for (let i = 0; i < 18; i++) facing(o, i / 18 * TAU, 3.2, TOP - 2, () => o.with({ color: PALE, collide: false }, () => o.at(0, 0, 0, () => o.extrude([[0, 0], [.28, .18], [.62, .74], [1.35, 1.2], [1.35, 1.45], [0, 1.45]], .16, { smooth: .6 }), -Math.PI / 2)));
    for (let i = 0; i < 24; i++) { const t = (i + .5) / 24 * TAU; o.with({ color: i % 2 ? '#c98b62' : '#ead9b8', collide: false }, () => o.at(Math.cos(t) * 4.62, TOP, Math.sin(t) * 4.62, () => o.box(.5, .02, .86, 0, 0, 0, .008), -t)); }
    for (let i = 0; i < seg; i++) { const t = (i + .5) / seg * TAU; o.with({ color: PALE }, () => o.at(Math.cos(t) * (GALLERY - .12), TOP, Math.sin(t) * (GALLERY - .12), () => railing(o, TAU * (GALLERY - .12) / seg, { posts: i % 2 === 0, step: .4 }), -t + Math.PI / 2)); }
    for (const y of [0, TOP]) facing(o, A, 0, y, () => o.with({ collide: false }, () => { for (let i = 0; i < 4; i++) o.with({ color: i % 2 ? TEAL : GOLD, vary: .1 }, () => o.box(1.25 - i * .05, .024, .3, 0, 0, 3.78 + i * .33, .008)); }));
  }
  private outside(ws: WorldShader, add: (g: Geo, m: THREE.Material, l: THREE.Mesh[]) => THREE.Mesh) {
    const g = new Geo(81), A = this.a, door = (y: number): Hole => ({ a: A, half: DOOR / 3.3, y, spring: SPRING, rise: DOOR }), y1 = TOP + DRUM; g.paint({ color: STONE, vary: .02, collide: false });
    g.with({ pattern: 1 }, () => pierced(g, wall, 1, 0, y1, [door(0), door(TOP)]));
    g.with({ color: PALE }, () => { for (const y of [0, 4.75]) { const q = y ? [[0, 0], [.1, .06], [.12, .2], [0, .28]] : [[.1, 0], [.12, .3], [0, .42]]; const n = 40, gap = y ? 0 : DOOR / 3.3 + .08; g.at(0, y, 0, () => g.lathe(q.map(([d, h]) => [wall(y) + d, h] as [number, number]), n, { arc: TAU - 2 * gap }), -A - gap); } });
    for (const y of [0, TOP]) facing(g, A, 0, y, () => {   // the same door twice
      g.with({ color: PALE, vary: 0 }, () => { g.at(0, 0, 3.4, () => { for (const s of [-1, 1]) { g.box(.34, .16, .62, s * (DOOR + .24), SPRING - .1, 0, .03); g.box(.36, .22, .64, s * (DOOR + .25), 0, 0, .03); } g.box(.2, .34, .66, 0, SPRING + DOOR - .02, 0, .03); }); });
      g.with({ color: TERRA, vary: 0 }, () => g.at(0, 0, 3.3, () => g.extrude(arch(DOOR + .22, SPRING, .12), .44)));
      g.at(0, SPRING + DOOR + .72, 3.55, () => lantern(g, { s: 1.5, glow: 10 })); g.with({ color: '#2d2a2e' }, () => g.box(.05, .05, .5, 0, SPRING + DOOR + .72, 3.36, .01)); });
    for (let i = 0; i < 7; i++) { const a = A + .95 + i * .72, y = 1.9 + i * .98; if (Math.abs(y - 4.9) < .1) continue; facing(g, a, wall(y) - .05, y, () => windowBay(g, .62, 1.35, { glow: i % 3 ? 1.6 : .2, pane: '#e89a45', frame: PALE })); }
    // the lamp room
    g.at(0, y1, 0, () => { cornice(g, 0, 0, 0, 0, PALE); g.with({ color: PALE }, () => g.lathe([[3.1, -.45], [3.3, -.3], [3.5, -.2], [3.5, .02], [2.6, .02], [2.6, .5], [2.44, .56], [0, .56]], 44)); g.with({ color: '#3a3436', rough: .5 }, () => { for (let i = 0; i < 12; i++) { const t = i / 12 * TAU; g.box(.07, 2.1, .07, Math.cos(t) * 2.34, .56, Math.sin(t) * 2.34, .015); g.at(Math.cos(t) * 3.36, 0, Math.sin(t) * 3.36, () => g.box(.03, .8, .03, 0, 0, 0, .005)); } for (const y of [1.25, 1.95]) g.lathe([[2.31, y], [2.38, y], [2.38, y + .05], [2.31, y + .05]], 24); for (const y of [.45, .78]) g.lathe([[3.33, y], [3.39, y], [3.39, y + .04], [3.33, y + .04]], 36); });
      g.with({ color: PALE }, () => g.lathe([[2.3, 2.62], [2.72, 2.66], [2.78, 2.84], [2.5, 2.96], [0, 2.96]], 44)); g.at(0, 2.9, 0, () => dome(g, 2.45, { color: VERD, ribs: 12, k: .86 })); });
    const stripe = `if (vMat.w > .5) { float w = fwidth(vP.y) / 4.8 + 1e-4, f = fract(vP.y / 4.8 - atan(vP.z, vP.x) / 6.28319); w = min(w, .02); s.albedo *= mix(vec3(1.13, 1.16, 1.2), vec3(.86, .4, .27), smoothstep(0., w, f) * smoothstep(.36 + w, .36, f)); }`;
    // The inside of it is there for an eye between the two walls, on its way through a door. What is seen by way of the shaft and out of one of its windows is not the tower
    const c = Math.cos(A).toFixed(5), n = Math.sin(A).toFixed(5), top = (TOP + DRUM).toFixed(2), hollow = /* glsl */ `if (uShaft.z > .5 || !gl_FrontFacing) {
      vec2 o = uEye.xz - uShaft.xy, d = vW.xz - uEye.xz; float a = max(dot(d, d), 1e-6), b = dot(o, d), q = b * b - a * (dot(o, o) - ${((RI - .01) ** 2).toFixed(4)}); bool past = false;
      if (q > 0.) { float t = (sqrt(q) - b) / a; if (t > 0. && t < 1.) { vec3 w = uEye + (vW - uEye) * t; vec2 k = w.xz - uShaft.xy; float up = w.y < ${(TOP / 2).toFixed(2)} ? w.y : w.y - ${TOP.toFixed(2)};
        bool door = k.x * ${c} + k.y * ${n} > 0. && abs(k.y * ${c} - k.x * ${n}) < ${DOOR.toFixed(2)} && up > -.05 && up < ${(SPRING + DOOR).toFixed(2)}; past = !door && w.y > uHalf.x - ${DROP.toFixed(2)} && w.y < (length(o) < 3.1 ? uHalf.x + 4.5 : ${top}); } }
      if (past || (!gl_FrontFacing && uShaft.z < .5)) discard; }\n`, near = /* what comes right before the lens goes as a whole */ `(uShaft.z > .5 ? smoothstep(.5, 1.15, dist) : 1.)`;
    add(g, inkMaterial(ws, { surface: hollow + stripe, side: THREE.DoubleSide, wall: true, left: `${near} * (gl_FrontFacing ? 1. : uShown)`, uniforms: { uShown: this.shown }, common: SHOWN }), this.skin);
    // the stone round either door is there from inside as well: a stop for the leaves when they are shut, and a recess for when they are open
    const trim = new Geo(86); trim.paint({ color: PALE, vary: 0, collide: false }); for (const y of [0, TOP]) facing(trim, A, 0, y, () => { trim.at(0, 0, 3.06, () => trim.extrude(arch(DOOR - .03, SPRING, .25), .08)); trim.at(0, 0, 3.35, () => trim.extrude(arch(DOOR + .06, SPRING, .16), .5)); }); add(trim, inkMaterial(ws, { left: near }), []);
    // the light itself: a stack of glass rings round a flame, dark until the whole place has been seen
    const l = new Geo(82); l.paint({ color: '#ffd9a0', rough: .1, vary: 0, collide: false }); l.at(0, y1, 0, () => { l.lathe([[0, .7], [.5, .74], [.62, .95], [.62, 1.1], [.78, 1.12], [.78, 1.3], [.9, 1.33], [.9, 1.75], [.78, 1.78], [.78, 1.96], [.62, 1.98], [.62, 2.1], [.4, 2.3], [0, 2.34]], 28); });
    add(l, inkMaterial(ws, { uniforms: { uGlass: this.glass }, common: '#ifndef attribute\nuniform float uGlass;\n#endif\n', surface: 's.emissive = s.albedo * uGlass;' }), this.skin);
  }
  /** The stair with the wall round it, its top at level 0: the one somebody goes down, or the one they are seen to go up. */
  private shaft(ws: WorldShader, add: (g: Geo, m: THREE.Material, l: THREE.Mesh[]) => THREE.Mesh, h: Helix, panes: number[], list: THREE.Mesh[]) {
    const DROP = h.s.drop;
    const g = new Geo(83), A = this.a, holes: Hole[] = [0, -DROP].map((y) => ({ a: A, half: DOOR / RI, y, spring: SPRING, rise: DOOR })), sash = .6; g.paint({ color: PLASTER, vary: .02, collide: false });
    for (const p of panes) holes.push({ a: h.angle(p), half: (sash + .02) / RI, y: h.level(p) + .98, spring: 1.1, rise: sash });
    const round = new Geo(85); round.paint({ color: PLASTER, vary: 0, collide: false }); pierced(round, () => RI, -1, -DROP - .02, HEAD, holes, 60);
    holes.forEach((q, i) => facing(g, q.a, 0, q.y, () => { const w = i < 2 ? DOOR : sash; g.with({ color: PALE, vary: 0 }, () => { g.at(0, 0, RI + (i < 2 ? .1 : .04), () => i < 2 ? g.extrude(arch(w, q.spring, .13), .36) : g.extrude(arched(w + .13, q.spring, -.1), .36, { holes: [arched(w, q.spring)] })); if (i > 1) g.box(w * 2 + .4, .07, .34, 0, -.1, RI - .06, .02); }); }));
    // a painted band that follows the stair, with a line above it
    const n = STEPS - 1, w = h.width; for (let i = 0; i <= n + 1; i++) { const a = i === 0 ? -.55 : i === n + 1 ? h.s.end - .55 : .55 + (i - 1) * w, b = i === 0 ? .55 : i === n + 1 ? h.s.end + .55 : a + w; if (i === 0 || i === n + 1) { for (const s of [-1, 1]) { const m = (a + b) / 2, e = DOOR / RI + .06; band(g, h, s < 0 ? a : m + e, s < 0 ? m - e : b, h.level(m)); } } else band(g, h, a, b, -i * DROP / STEPS); }
    for (const y of [0, -DROP]) g.with({ color: PALE, vary: 0 }, () => sector(g, RI - .03, 3.01, A - .3, A + .3, y - .06, y + .002, 6));   // the sill of either door goes with the shaft
    stairs(g, h, { tread: '#b98d62', nose: PALE, stone: STONE }); if (h === this.helix) ironRail(g, h, EYE + .07, -.55, h.s.end + .5, { iron: '#3a3436' });   // from outside one sees no more of it than there is round the walker, and there a rail would be a scratch
    // both ends: a rail across, a floor of tiles round a star, a vault with the line of the plumb bob
    for (const [p, y] of [[-.5, 0], [h.s.end + .5, -DROP]]) { const a = h.angle(p); g.at(0, y, 0, () => { for (const [y0, r] of [[.95, .032], [.5, .016]]) g.with({ color: y0 > .9 ? '#c99a4e' : '#3a3436', rough: .4 }, () => g.tube([V(Math.cos(a) * EYE, y0, Math.sin(a) * EYE), V(Math.cos(a) * RI, y0, Math.sin(a) * RI)], r, 6)); for (let i = 1; i < 7; i++) { const r = EYE + (RI - EYE) * i / 7; g.with({ color: '#3a3436' }, () => g.at(Math.cos(a) * r, 0, Math.sin(a) * r, () => g.lathe([[.014, 0], [.014, .95]], 5))); } }); }
    g.at(0, -DROP, 0, () => { g.with({ color: STONE }, () => sector(g, 0, RI + .02, 0, TAU, -.3, -.02, 40)); for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) g.with({ color: [[TERRA, PALE], [TEAL, GOLD], [PALE, TERRA]][r][i % 2], vary: .1 }, () => sector(g, [.05, 1.0, 1.75][r], [.98, 1.73, 2.68][r], (i + r * .5) / 12 * TAU, (i + r * .5 + .97) / 12 * TAU, -.02, 0, 2)); });
    g.at(0, HEAD - .05, 0, () => { g.with({ color: '#d8bd90' }, () => vault(g, RI, 1.1)); g.with({ color: GOLD, rough: .35 }, () => g.lathe([[.3, .98], [.26, .9], [.1, .86], [0, .86]].reverse() as [number, number][], 16)); });
    if (h === this.helix) g.with({ color: '#c9a878' }, () => g.tube([V(0, HEAD + .9, 0), V(0, -DROP + 1.1, 0)], .012, 5)); g.with({ color: GOLD, rough: .25 }, () => g.at(0, -DROP + .34, 0, () => g.lathe([[0, 0], [.03, .1], [.17, .46], [.19, .58], [.15, .68], [.05, .72], [.04, .82], [0, .84]], 20)));
    for (const p of LAMPS) { const q = h.level(p) + 2.25; facing(g, h.angle(p), RI - .22, q, () => { lantern(g, { s: 1.15, glow: 9 }); g.with({ color: '#2d2a2e' }, () => g.box(.04, .04, .26, 0, -.03, .12, .008)); }); }
    const clip = { uniforms: { uInner: this.inner, uShown: this.shown }, common: `#ifndef attribute\nuniform float uInner;\n// while they and the eye are both on the stair, nothing of its wall is ever between them: beside a hat or a cloak that all but touches it, it would be open for no reason\nfloat give(vec3 w){ return length(w.xz - uShaft.xy) < 2.5 ? 1. : max(smoothstep(2.5, 3., length(uFocus.xz - uShaft.xy)), smoothstep(2.5, 2.9, length(uEye.xz - uShaft.xy))); }\n#endif\n${SHOWN}`, left: 'uShown', gives: 'give(vW)', surface: `if (uInner < .5 && vW.y > ${(TOP + DRUM).toFixed(2)}) discard;` }; add(g, inkMaterial(ws, clip), list); add(round, inkMaterial(ws, { ...clip, side: THREE.DoubleSide, wall: true }), list); for (const m of list) m.frustumCulled = false; this.solid = g;
    hullWall(g, RI, -DROP, HEAD, A + DOOR / RI, A + TAU - DOOR / RI, 28); for (const [y0, y1] of [[SPRING + DOOR, HEAD], [-DROP + SPRING + DOOR, 0]]) hullWall(g, RI, y0, y1, A - DOOR / RI, A + DOOR / RI, 2); hullRing(g, 0, RI, -DROP); hullRing(g, 0, RI, HEAD + .3);
  }
  private solid!: Geo;
  /** The shaft is solid for the eye and for feet, and moves. */
  join(c: Collider) { this.plugs = [0, -DROP].map((y) => { const g = new Geo(1); hullWall(g, RI, y, y + SPRING + DOOR, this.a - DOOR / RI, this.a + DOOR / RI, 2); return c.add(g.collision(), M4.makeTranslation(this.at.x, 0, this.at.z)); }); this.bars = [0, TOP].map((y) => { const g = new Geo(1); hullWall(g, wall(y) + .02, y, y + SPRING + DOOR, this.a - DOOR / 3.4, this.a + DOOR / 3.4, 3); return c.add(g.collision(), M4.makeTranslation(this.at.x, 0, this.at.z)); }); this.body = c.add(this.solid.collision(), M4.makeTranslation(this.at.x, 0, this.at.z)); }
  private doors(ws: WorldShader) {
    const g = new Geo(84), w = DOOR - .012;
    const leaf: [number, number][] = [[0, .02], [w, .02], ...Array.from({ length: 9 }, (_, i): [number, number] => { const t = Math.PI / 2 * (1 + i / 8); return [w + Math.cos(t) * w, SPRING + Math.sin(t) * (DOOR - .02)]; })];
    g.paint({ color: TEAL, rough: .6, vary: .02, collide: false }); g.extrude(leaf, .07); g.with({ color: '#256a78' }, () => { for (const [y, h] of [[.2, .55], [.95, .62]]) g.box(w - .2, h, .1, w / 2, y, 0, .02); }); g.with({ color: GOLD, rough: .3 }, () => { for (const s of [-1, 1]) g.sphere(.045, w - .09, .92, s * .08, 10); for (const y of [.3, 1.55]) g.box(.34, .05, .09, .17, y, 0, .01); });
    g.with({ color: '#256a78' }, () => g.box(.07, SPRING + DOOR - .06, .03, w + .012, .02, .052, .008));   // over the slit between them, one inside and one outside
    g.with({ color: '#ffb45a', glow: 2.2, vary: 0 }, () => g.box(.2, .26, .085, w * .56, SPRING + .02, 0, .02));
    const m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide }), 4); m.frustumCulled = false; return m;
  }
  /** Two beams over the sea of cloud, seen as lit air. */
  private light() {
    const L = 190, n = 20, P: number[] = [], T: number[] = [], I: number[] = []; for (const s of [-1, 1]) for (const tilt of [0, 1, 2]) { const b = P.length / 3; for (let i = 0; i <= n; i++) for (const k of [-1, 0, 1]) { const x = i / n, w = .5 + x * 13, c = Math.cos(tilt * Math.PI / 3), z = Math.sin(tilt * Math.PI / 3); P.push(s * x * L, k * w * c, k * w * z); T.push(x, k); } for (let i = 0; i < n; i++) for (const k of [0, 1]) { const q = b + i * 3 + k; I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2)); g.setIndex(I);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uEye: U.uEye, uLit: { value: 0 } },
      vertexShader: 'out vec2 vT; out vec3 vW, vN; void main(){ vT = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'in vec2 vT; in vec3 vW; layout(location=0) out vec4 o; uniform vec3 uEye; uniform float uLit; void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); float e = 1. - vT.y * vT.y, f = abs(dot(n, normalize(uEye - vW))), k = e * e * e * f * f * pow(1. - vT.x, 1.6) * smoothstep(0., .012, vT.x) * smoothstep(3., 14., distance(uEye, vW)); o = vec4(vec3(1., .74, .4) * k * uLit * .62, 1.); }' }));
    m.position.copy(this.at).setY(TOP + DRUM + 1.5); m.frustumCulled = false; m.layers.set(LAYER.clear); m.userData.noShadow = true; m.visible = false; return m;
  }

  /** How far the shaft has risen when the walker stands at `part` of the way down. It stands still until the door they came in by is shut, and again before the other one opens, or one would look out under the floor outside. */
  private lift(part: number) { const q = Math.min(1, Math.max(0, (part - SHUT) / (1 - 2 * SHUT))); return (TOP + DROP) * (q - .7 * Math.sin(q * TAU) / TAU); } /** How far it has to have risen for them to go up by as much as they would on a stair to the gallery. */ private raised() { return -this.helix.level() * (1 + TOP / DROP); } /** How high it hangs. */ get top() { return this.off; } readonly rises = TOP + DROP; /** The eye is in it. */ get entered() { return this.within; }
  /** Whether they walk at the door. Who only brushes along the wall goes past it, and it is shut for them. */ private aims = false; private bars: Body[] = [];
  /** Whether somebody who walks from p towards `wish` goes in through one of the doors. */
  enters(p: THREE.Vector3, wish: THREE.Vector3) {
    const d = V(p.x - this.at.x, 0, p.z - this.at.z), r = d.length(), out = this.helix.out(0); this.aims = r < 6 && d.dot(out) > 0 && wish.lengthSq() > .1 && wish.dot(out) < (r < 3.55 ? .1 : -.5) * wish.length(); if (r > 3.84 || !this.aims) return false; const lat = Math.abs(d.x * out.z - d.z * out.x), end = Math.abs(p.y) < 1 ? 0 : Math.abs(p.y - TOP) < 1 ? 1 : -1;
    if (end < 0 || lat > DOOR) return false; this.helix.board(p, end as 0 | 1); this.from = end as 0 | 1; this.inside = true; return true;
  }
  /** All the rest is there now. */
  stands(scene: THREE.Scene) { this.halves.stands(scene.children.filter((o) => !this.cage.includes(o as THREE.Mesh))); }
  leave() { this.inside = this.aims = false; this.trace.length = 0; }
  /** The way somebody went, for as long as there is a door between them and the eye. */ private trace: THREE.Vector3[] = [];
  /** Through a door the eye goes after them the way they went: nearer as they come up to it, then through it, and only then along the stair, or away from the tower. Says whether it is on its way. */
  private follow(g: Game, dt: number) {
    const o = g.orbit, k = V(g.walker.pos.x, 0, g.walker.pos.z), d = k.clone().sub(this.at).setY(0), r = d.length(), out = this.helix.out(0), t = this.trace, y = Math.abs(g.walker.pos.y) < 1 || Math.abs(g.walker.pos.y - TOP) < 1;
    if (!this.inside && !t.length && !(this.aims && y && Math.abs(d.x * out.z - d.z * out.x) < DOOR * 1.4) || r > 6 || o.dist > FAR || o.touring) { t.length = 0; return false; }
    if (!t.length) {   // from where it is now, and round by the front of the door for who came in along the wall
      if (this.inside && r < RI - .1) return false; const e = o.cam.position.clone().setY(0), via = this.inside ? [e, this.at.clone().setY(0).addScaledVector(out, 4.4), k] : [e.clone().sub(k).setLength(9).add(k), k]; this.left = Math.min(o.reach, 7);
      for (let j = 1; j < via.length; j++) { const n = Math.ceil(via[j].distanceTo(via[j - 1]) / .2); for (let i = 0; i < n; i++) t.push(via[j - 1].clone().lerp(via[j], i / n)); } } if (t[t.length - 1].distanceTo(k) > .05) { const met = t.findIndex((p, i) => i < t.length - 12 && p.distanceTo(k) < .5); if (met > 0) t.length = met; t.push(k.clone()); }   // who turns back takes back their way
    // so far behind them along their way
    const want = CLOSE + (Math.min(o.dist, 7) - CLOSE) * (this.inside ? 0 : THREE.MathUtils.smoothstep(r, 3.2, 5.2)); let left = this.left += THREE.MathUtils.clamp(want - this.left, -5 * dt, 5 * dt), q = t[0]; for (let i = t.length - 1, p = k; i >= 0; p = t[i--]) { const l = p.distanceTo(t[i]); if (l >= left) { q = p.clone().lerp(t[i], left / l); break; } left -= l; }
    const eye = Math.hypot(q.x - this.at.x, q.z - this.at.z); if (this.inside ? eye < RI - .25 : !this.aims && eye > 4) { t.length = 0; return false; }
    if (o.idle < .35) return false; const to = k.sub(q), l = to.length(), a = Math.atan2(o.dir.clone().cross(to).y, o.dir.dot(to)); o.dir.applyAxisAngle(Y, THREE.MathUtils.clamp(a * 7, -3, 3) * dt); o.pitch += (.2 - o.pitch) * (1 - Math.exp(-dt * 4)); o.room = () => l / Math.cos(o.pitch); return true;
  }
  private left = 9; /** It was far off, and is on its way in. */ private comes = false;
  /** The eye stays in the shaft with the walker, and on the gallery it turns to look along it, where there is room. */
  view(g: Game, dt: number) {
    const o = g.orbit, h = this.helix, k = g.walker.pos; const goes = this.follow(g, dt); o.follow = !goes && !this.inside; if (!this.inside || o.want > FAR) this.comes = this.inside && this.away > 0; else if (this.comes && h.brings(o, dt)) this.comes = false; if (goes) { h.still(); return; } if (this.inside) h.view(o, dt); const out = h.out(0), door = this.inside && Math.min(Math.abs(h.phi), Math.abs(h.phi - h.s.end)) < .9; o.room = this.inside ? (back) => door && back.dot(out) > .35 ? 99 : this.free(g, back) : null;   // from outside it sees them through the door, until it looks along the stair
    const d = V(k.x - this.at.x, 0, k.z - this.at.z); if (this.inside || Math.abs(k.y - TOP) > .5 || d.length() > GALLERY || o.idle < .35 || o.dist > FAR) return;
    d.normalize(); const a = Math.atan2(d.clone().cross(o.dir).y, d.dot(o.dir)), s = a < -.05 ? -1 : 1; if (Math.abs(a) < 1.05) o.dir.applyAxisAngle(Y, s * Math.min(1.05 - Math.abs(a), .02 + (1.05 - Math.abs(a)) * 1.6 * dt, dt * 1.2));
  }
  private free(g: Game, back: THREE.Vector3) {
    const o = g.orbit.target, x = o.x - this.at.x, z = o.z - this.at.z, R = RI - .24, a = back.x * back.x + back.z * back.z, b = x * back.x + z * back.z, c = Math.min(0, x * x + z * z - R * R), d = a > 1e-6 ? (-b + Math.sqrt(b * b - a * c)) / a : 9;
    const hit = g.world.collider.cast(o, back, d + .3); return Math.max(.6, hit && Math.abs(hit.n.y) > .55 ? Math.min(d, hit.dist - .3) : d);
  }
  /** One step of walking inside. Says where the walker came out: true when through the other door than they went in by. Null while they are still inside. */
  walk(g: Game, wish: THREE.Vector3, dt: number): { across: boolean } | null {
    const k = g.walker, h = this.helix, was = this.off, out = h.walk(k, wish, dt); const far = THREE.MathUtils.smoothstep(this.away, 0, 1); this.rise(this.lift(h.part) * (1 - far) + this.raised() * far); const d = this.within || this.away < 1 ? this.off - was : 0;
    if (d) { M4.makeTranslation(0, d, 0); g.avatar.transform(M4); g.orbit.target.y += d; g.orbit.cam.position.y += d; }   // the walker, their cloth and the eye ride along with the shaft. Who looks on from far off sees them climb, and does not
    h.at(h.phi, h.r, k.pos); if (!out) { g.measure('tower', this.from ? 1 - h.part : h.part); return null; }
    k.pos.y = out === 'top' ? 0 : TOP; this.inside = false; return { across: (out === 'bottom' ? 1 : 0) !== this.from };
  }
  private rise(y: number) { this.off = this.helix.s.c.y = y; for (const m of this.cage) m.position.y = y; this.body?.jump(M4.makeTranslation(this.at.x, y, this.at.z)); }
  update(g: Game, dt: number, finished: boolean) {
    const k = g.walker.pos, eye = g.orbit.cam.position, r = Math.hypot(eye.x - this.at.x, eye.z - this.at.z), h = this.helix, d = Math.hypot(k.x - this.at.x, k.z - this.at.z);
    if (!this.inside) this.rise(k.y > TOP * .5 ? TOP + DROP : 0);
    const within = this.inside && r < RI - (this.away > 0 ? .04 : .2) && eye.y < this.off + HEAD + 1.2 && eye.y > this.off - DROP - .5; this.inner.value = this.inside && r < 3.2 ? 1 : 0; for (const m of this.skin) m.visible = !within; this.within = within;
    const out = h.out(0), tan = V(-out.z, 0, out.x), rel = k.clone().sub(this.at), M = new THREE.Matrix4(), q = new THREE.Quaternion(), ONE = V(1, 1, 1);
    for (const e of [0, 1]) {
      const lvl = e ? this.off - DROP : this.off, world = e ? TOP : 0, near = this.inside ? Math.abs(h.phi - (e ? h.s.end : 0)) * h.r < 2.3 : Math.abs(k.y - world) < 2 && d < 6.4 && rel.dot(out) > 1 && Math.abs(rel.dot(tan)) < 2.6, was = this.open[e];
      this.open[e] += ((near ? 1 : 0) - was) * (1 - Math.exp(-dt * (near ? 5 : this.inside ? 6 : 2.6))); if (near && !this.said[e]) { this.said[e] = true; g.emit('chime', { note: e ? 7 : 0, far: false, level: .35 }); } else if (!near && this.open[e] < .1) this.said[e] = false;
      this.plugs[e]?.jump(M4.makeTranslation(this.at.x, near ? -1e4 : this.inside ? this.off : world + (e ? DROP : 0), this.at.z));
      this.bars[e]?.jump(M4.makeTranslation(this.at.x, this.inside || this.aims || d < 3.42 ? -1e4 : 0, this.at.z));
      const y = world, sw = this.open[e] * Math.PI / 2; for (const s of [-1, 1]) { const p = this.at.clone().addScaledVector(out, 3.06).addScaledVector(tan, s * DOOR * -1); p.y = y; q.setFromAxisAngle(Y, Math.atan2(out.x, out.z) + (s > 0 ? Math.PI + sw : -sw)); this.leaves.setMatrixAt(e * 2 + (s < 0 ? 0 : 1), M.compose(p, q, ONE)); }
    }
    this.leaves.instanceMatrix.needsUpdate = true; const there = this.inside || r > 3.35; this.shown.value = this.inside ? 1 : THREE.MathUtils.clamp(this.shown.value + (there ? 6 : -6) * dt, 0, 1); for (const m of this.cage) m.visible = this.shown.value > .004 && (this.inside || this.open[0] > .004 || this.open[1] > .004);
    // from far off it is the other stair that is seen in the tower. Which of the two it is changes while the eye is in the shaft, where nothing shows it, or with nobody on it
    const far = g.orbit.dist > FAR || g.orbit.want > FAR; if (!this.inside) this.away = far ? 1 : 0; else if (within || far) this.away = THREE.MathUtils.clamp(this.away + (far ? within ? 4 : 12 : -4) * dt, 0, 1);
    const up = !within && this.away >= .5; for (const m of this.climb) m.visible = up && this.cage[0].visible; if (up) for (const m of this.cage) m.visible = false;   // from behind somebody who has just come out it goes out of the way
    this.halves.set(this.off, this.cage[0].visible, within); this.lamp();
    // once everything here has been seen, the lamp burns for good
    this.lit += ((finished ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * .5)); if (this.lit < .002) { this.beam.visible = false; return; }
    const a = g.time * .32, amb = this.beam.material as THREE.ShaderMaterial; this.beam.visible = !within; this.beam.rotation.set(0, a, .035); amb.uniforms.uLit.value = this.lit; this.glass.value = .5 + this.lit * 11;
    const b = Math.atan2(-(k.z - this.at.z), k.x - this.at.x), off = Math.abs(Math.atan2(Math.sin(2 * (b - a)), Math.cos(2 * (b - a)))) / 2, on = Math.exp(-((off / .13) ** 2)) * this.lit * (this.inside ? 0 : 1); this.sweep.p.copy(k).lerp(this.beam.position, .12).setY(k.y + 5); this.sweep.c.set('#ffc070').multiplyScalar(on * 3.2);
  }
  private said = [false, false]; private within = false;
  /** The lamps in the shaft, `up` metres higher, and those over the two doors: for the shaft both of them hang before its own. */
  private lamp(part: Part = this.within ? 2 : 0, up = 0) { const h = this.climb[0].visible ? this.upward : this.helix; LAMPS.forEach((p, i) => { h.at(p, RI - .4, this.lamps[2 + i].p); this.lamps[2 + i].p.y += 2.4 + up; }); for (const e of [0, 1]) this.lamps[e].p.y = 2.9 + (part === 2 ? this.off - e * DROP : e * TOP); }
  /** The shadows in the shaft are its own, and for everything outside it is the tower that stands there. */
  /** Lays the place for the shadows, and back. */ shades: (on: boolean) => void = () => {}; private seen = [true, true]; private readonly hall: Room = { c: V(), r: 7.6, swap: (on) => { this.shades(on); if (on) { this.seen = [this.skin[0].visible, this.cage[0].visible]; for (const m of this.skin) m.visible = true; for (const m of this.cage) m.visible = false; } else { for (const m of this.skin) m.visible = this.seen[0]; for (const m of this.cage) m.visible = this.seen[1]; } } };
  room(g: Game): Room | null { if (!this.cage[0].visible) return null; this.hall.c.copy(this.at).setY(this.off + (HEAD + 1 - DROP) / 2); for (const m of this.cage) m.layers.enable(LAYER.indoors); g.avatar.root.traverse((m) => { if (m.layers.isEnabled(LAYER.shadow)) m.layers.enable(LAYER.indoors); }); return this.hall; }
  /** Everything there is, through its doors and windows. `turn` lets the place lay for the eye there what depends on where the eye is. */
  draw(gl: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, g: Game, scene: THREE.Scene, turn: (eye: THREE.Vector3, shaft: boolean) => void) {
    if (!this.within) { gl.render(scene, cam); return; }
    this.halves.draw(gl, scene, cam, [...this.cage, g.avatar.root], (part, up, eye) => { this.lamp(part, up); g.stepLamps(up); turn(eye, part === 2); });
  }
}
const SHOWN = '#ifndef attribute\nuniform float uShown;\n#endif\n', M4 = new THREE.Matrix4(), LAMPS = [1.7, 5.63, 9.56];
/** A strip of paint along the wall between two bearings, standing on the step at level y. */
function band(g: Geo, h: Helix, a: number, b: number, y: number) { const A = h.angle(a), B = h.angle(b); g.with({ color: TEAL, vary: .05 }, () => sector(g, RI - .02, RI + .01, A, B, y, y + .62, 3)); g.with({ color: GOLD, vary: 0, rough: .4 }, () => sector(g, RI - .03, RI + .01, A, B, y + .62, y + .67, 3)); }
/** The inside of a shallow dome, seen from below. */
function vault(g: Geo, r: number, h: number) {
  const P: number[] = [], N: number[] = [], I: number[] = [], n = 40, m = 8; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const t = j / m * Math.PI / 2, a = i / n * TAU, c = Math.cos(t) * r; P.push(Math.cos(a) * c, Math.sin(t) * h, Math.sin(a) * c); const v = V(-Math.cos(a) * Math.cos(t) * h, -Math.sin(t) * r, -Math.sin(a) * Math.cos(t) * h).normalize(); N.push(v.x, v.y, v.z); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i; I.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); } g.mesh(P, N, I);
}
