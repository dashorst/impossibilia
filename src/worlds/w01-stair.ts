import { U as uniforms } from '../engine/uniforms';
import * as THREE from 'three';
import { castGround, Foldwings, Wickstilt } from '../creatures/creatures';
import { Houseback } from '../creatures/houseback';
import { Sitters } from '../creatures/sitters';
import { Helix, ironRail, stairs } from './stair/helix';
import { GALLERY, Lighthouse, TOP } from './stair/lighthouse';
import { endlessNote, PaperLamps, Pavement } from './stair/round';
import { ArchBells, dress, potted, rillWater, type Way } from './stair/ways';
import { Collider } from '../engine/collider';
import { drift, grass, leafMaterial } from '../engine/flora';
import { Geo, pieces } from '../engine/geo';
import { archBay, bench, column, cornice, cypress, dome, flight, lantern, pot, railing, rock, tree, windowBay } from '../engine/kit';
import { Laid, rounded, type Lay } from '../engine/laid';
import { inkMaterial, type WorldShader } from '../engine/material';
import { rng } from '../engine/noise';
import { besides, facing, Gate, roundFrame } from '../engine/gate';
import { TREADS } from '../engine/covers';
import { Rings, waterDisc, waterMaterial } from '../engine/water';
import { CAM } from '../engine/orbit';
import { LOOK } from '../engine/pipeline';
import type { Walker } from '../engine/walker';
import type { Game } from '../engine/game';
import type { Lamp, Leg, World } from '../engine/world';

/*
 * The Stair That Never Arrives.
 *
 * A square ring of four flights. The loop coordinate s runs 0..4, one unit per side, and height always grows with s.
 * The walker stands at height 0 for good: the ring sinks under them exactly as fast as they climb. The missing height H
 * has to go somewhere, and it goes into a seam that is kept on the far side of the loop from the viewer. From above, where
 * the seam could be seen, the treads of the four flights are re-proportioned every frame so that both loose ends lie on the
 * same line of sight, the nearer one smaller by exactly the ratio perspective asks for. The picture closes from any angle.
 * What is nearest to the eye stays where it is, or the wall before somebody would give way while they step back. All of it goes
 * into the far side, where it lies along the line of sight and hardly shows.
 */
const N = 11, RISE = .2, TREAD = 1.2, W = 3.2, SIDE = N * TREAD + W, H = 4 * N * RISE, HALF = SIDE / 2, GARDEN = -10.5;
const DIR = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)];
const OUT = [new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)];
const CORNER = [[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]].map(([x, z]) => new THREE.Vector3(x, 0, z));
const mod = (a: number, n: number) => ((a % n) + n) % n;
const Y = new THREE.Vector3(0, 1, 0);
/** By how much of its own length a flight may get longer or shorter. */
const GIVES = .94;
/** How many metres in all may be hidden in the flights to close the picture. What is missing in height asks for more of them the lower the eye is. So from far off a flight climbs less than it does from close by, as little as it takes. Its steps stay as high as they are: every tread leans back a little, and loses again what its riser has won. */
const HIDDEN = 4.4;

/** Steps climbed at loop coordinate s, counted over the covering line (no wrap). */
const climbed = (s: number) => { const e = Math.floor(s), u = (s - e) * SIDE; return e * N + Math.min(N, Math.max(0, (u - W / 2) / TREAD)); };
/** s at the middle of a side offset: 0 is the centre of the landing at corner e. */
const stepS = (e: number, i: number) => e + (W / 2 + i * TREAD) / SIDE;

class Ring {
  anchor = 0; seam = 2; /** How much one gets up by a step, and by all of the four flights. */ rise = RISE; high = H; /** How far a tread goes down again from its front to its back. */ get leans() { return RISE - this.rise; } private k = 1; private ext = [0, 0, 0, 0]; private origin = new THREE.Vector3(); closure = 0; /** The piece that keeps its size, and whether the ring may shift under the walker: not while they are on something that hangs from one corner of it. */ private ref = 0; free = 1;
  /** Static, unstretched position. */
  rest(s: number, out = new THREE.Vector3()) { const e = mod(Math.floor(s), 4), u = s - Math.floor(s); return out.copy(CORNER[e]).addScaledVector(DIR[e], u * SIDE); }
  /** Where loop coordinate s (covering line, near the anchor) is drawn. */
  at(s: number, out = new THREE.Vector3()) {
    out.copy(this.origin); let a = this.anchor; const up = s >= a;
    while (Math.abs(a - s) > 1e-9) { const e = up ? Math.floor(a + 1e-9) : Math.ceil(a - 1e-9) - 1, b = up ? Math.min(s, e + 1) : Math.max(s, e); out.addScaledVector(DIR[mod(e, 4)], (b - a) * SIDE + this.stretch(b, e) - this.stretch(a, e)); a = b; }
    out.y = this.origin.y + (climbed(s) - climbed(this.anchor)) * this.rise; return out;
  }
  /** Extra length gained along side e up to s. Landings keep their size, treads take it all. */
  private stretch(s: number, e: number) { const u = Math.min(1, Math.max(0, ((s - e) * SIDE - W / 2) / (SIDE - W))); return this.ext[mod(e, 4)] * u; }
  /** Loop travel per metre walked on side e: longer treads take longer to cross. */
  pace(e: number) { return N * TREAD / (N * TREAD + this.ext[e]); }
  size(s: number) { return Math.pow(this.k, (s - this.ref) / 4); }
  solve(anchor: number, eye: THREE.Vector3) {
    this.anchor = this.ref = anchor; this.rest(anchor, this.origin); this.ext = [0, 0, 0, 0]; this.k = 1;
    // from above the seam lies across from the eye, and is not seen. From below it can be: there it keeps to the far side from the walker, whichever way they look, and does not answer to a step or two. In between it stays away from them
    const near = this.nearest(new THREE.Vector3(eye.x, 0, eye.z)), round = mod(near - anchor + 2, 4) - 2, high = THREE.MathUtils.smoothstep(eye.y, 11, 19), over = THREE.MathUtils.smoothstep(eye.y, 6, 13), most = 1 + high, d = 2 + Math.min(most, Math.max(-most, round)) * over, slack = .35 * (1 - over), want = anchor + d;
    const held = this.seam + Math.round((want - this.seam) / 4) * 4; this.seam = Math.min(want + slack, Math.max(want - slack, held)); const away = Math.hypot(eye.x, eye.z) || 1;
    // Somebody across from the eye may be two flights over what is nearest, or two under it, and that changes when one looks round it. So the ring comes to the height where both are the same
    const hi = this.seam, lo = hi - 4, hold = anchor + round, up = (rise: number) => { const lift = -(climbed(hold) - climbed(anchor)) * rise * THREE.MathUtils.smoothstep(Math.abs(round), 1, 2) * high * this.free; return [lift, lift + (climbed(hi) - climbed(anchor)) * rise]; };
    const above = eye.y - up(RISE)[1]; this.closure = THREE.MathUtils.smoothstep(above, 8, 17); this.high = H + (Math.min(H, HIDDEN * Math.max(1, eye.y) / away) - H) * THREE.MathUtils.smoothstep(above, 3, 11); this.rise = this.high / 4 / N;
    const [lift, yHi] = up(this.rise), yLo = yHi - this.high; this.origin.y = lift; if (this.closure <= 0) return;
    // how much each side has to give of what there is along it, by how far it lies from the eye
    const share = [0, 1, 2, 3].map((e) => THREE.MathUtils.smoothstep(-(OUT[e].x * eye.x + OUT[e].z * eye.z) / away, -.5, .5)), x0 = share[0] / (share[0] + share[2]), z1 = share[1] / (share[1] + share[3]);
    const stays = this.rest(near), start = this.origin.clone(), lim = N * TREAD * GIVES, c = (v: number) => Math.max(-lim, Math.min(lim, v)); this.ref = anchor + (hold - anchor) * this.free;
    for (let it = 0; it < 6; it++) {
      const k = (eye.y - yHi) / (eye.y - yLo), L = this.at(lo), U = this.at(hi), ex = (eye.x + k * (L.x - eye.x) - U.x) * this.closure, ez = (eye.z + k * (L.z - eye.z) - U.z) * this.closure;
      this.k = 1 + (k - 1) * this.closure; this.ext[0] = c(this.ext[0] + ex * x0); this.ext[2] = c(this.ext[2] - ex * (1 - x0)); this.ext[1] = c(this.ext[1] + ez * z1); this.ext[3] = c(this.ext[3] - ez * (1 - z1));
      this.origin.copy(start); const off = this.at(hold).sub(stays); this.origin.x -= off.x * this.free; this.origin.z -= off.z * this.free;
    }
  }
  /** Remaining distance on screen between the loose ends, in radians. Zero means the picture is closed. */
  gap(eye: THREE.Vector3) { const a = this.at(this.seam).sub(eye).normalize(), b = this.at(this.seam - 4).sub(eye).normalize(); return a.angleTo(b); }
  nearest(p: THREE.Vector3) { let best = 0, bd = 1e9; for (let e = 0; e < 4; e++) { const u = Math.min(SIDE, Math.max(0, (p.x - CORNER[e].x) * DIR[e].x + (p.z - CORNER[e].z) * DIR[e].z)), q = CORNER[e].clone().addScaledVector(DIR[e], u), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = e + Math.min(.9999, u / SIDE); } } return best; }
}

/** The floor of the pond: glazed tiles in rings, with arms of lighter ones that wind outward and never get there. Bare stone under so little water looks like no water at all. */
function mosaic(o: Geo, R: number, y: number) {
  const P: number[] = [], N: number[] = [], I: number[] = [], C: number[] = [], c = new THREE.Color(), rings = 13, w = (R - .02) / rings, blues = ['#0f4f78', '#14688f', '#1b83a3', '#2b9db0'], rnd = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < rings; i++) { const r = i * w, n = Math.max(6, Math.round(6.2832 * (r + w / 2) / .36 / 6) * 6); for (let k = 0; k < n; k++) {
    const arm = (k / n * 6 + i * .21) % 1, pale = i > 1 && arm < .2, t = rnd(i, k); c.set(i < 1 ? '#d9b46a' : pale ? '#7fc3c6' : blues[Math.min(3, Math.floor(t * 2.2 + i / rings * 2))]).multiplyScalar(.9 + .2 * rnd(k, i + 7));
    const g = .012, r0 = r + g, r1 = r + w - g, a0 = k / n * 6.2832 + g / (r + w), a1 = (k + 1) / n * 6.2832 - g / (r + w), b = P.length / 3; for (const [q, a] of [[r0, a0], [r1, a0], [r1, a1], [r0, a1]]) { P.push(Math.cos(a) * q, y, Math.sin(a) * q); N.push(0, 1, 0); C.push(c.r, c.g, c.b); } I.push(b, b + 2, b + 1, b, b + 3, b + 2); } }
  o.with({ color: '#1d5f7c', vary: 0, rough: .95 }, () => { o.lathe([[R, y - .02], [0, y - .02]], 48, { collide: false }); o.mesh(P, N, I, { collide: false, colors: C }); });
}

export function stairWorld(game: Game): World {
  const ws: WorldShader = {}, scene = new THREE.Scene(), R = rng(11), ring = new Ring();
  const STONE = '#cdb48c', PALE = '#e2d0ae', TERRA = '#bf5f3d', VERD = '#5b9187', DEEP = '#a98a68';
  const stone = inkMaterial(ws), leaf = leafMaterial(ws), foliage = inkMaterial(ws, { side: THREE.DoubleSide, crown: true, translucency: .25 });
  const add = (g: Geo, m: THREE.Material = stone) => { const o = new THREE.Mesh(g.build(), m); scene.add(o); return o; };
  const spread = (g: Geo, m: THREE.Material = stone) => { for (const q of pieces(g.build(), 46)) scene.add(new THREE.Mesh(q, m)); };
  const inst = (g: Geo, n: number, m: THREE.Material = stone) => { const o = new THREE.InstancedMesh(g.build(), m, n); o.frustumCulled = false; scene.add(o); return o; };
  const col = new Geo(1);                                   // static collision
  const lamps: Lamp[] = []; const warm = (x: number, y: number, z: number, r = 7, k = 2.2) => lamps.push({ p: new THREE.Vector3(x, y, z), r, c: new THREE.Color('#ff9d4a').multiplyScalar(k), flicker: .18 });

  // ---- moving parts of the ring -------------------------------------------------------------
  const tread = new Geo(21); tread.paint({ color: STONE, vary: .05 }); tread.box(1.02, .5, W, .5, -.5, 0, .02); tread.with({ color: PALE }, () => tread.box(1.05, .06, W + .06, .48, -.06, 0, .02));
  tread.with({ vary: .16 }, () => { for (let i = 0; i < 7; i++) tread.with({ color: i % 2 ? '#2f7f86' : '#b9502f' }, () => tread.box(.03, RISE - .06, W / 7 - .02, -.012, -RISE, (i - 3) * W / 7, .004)); for (let i = 0; i < 5; i++) tread.with({ color: i % 2 ? '#d3bd97' : '#dcc9a6' }, () => tread.box(.86, .012, W / 5 - .05, .52, -.004, (i - 2) * W / 5, .004)); });
  const treads = inst(tread, 4 * N);
  const rail = new Geo(22); rail.paint({ color: PALE, vary: .03 });
  rail.box(1.02, .1, .24, .5, .0, 0, .02); rail.box(1.02, .12, .28, .5, .84, 0, .03); for (let i = 0; i < 3; i++) rail.at((i + .5) / 3, .1, 0, () => rail.lathe([[.06, 0], [.06, .05], [.035, .1], [.078, .26], [.06, .38], [.03, .5], [.05, .58], [.03, .62], [.06, .7], [.06, .74]], 6));
  const rails = inst(rail, 8 * N);
  const BAY = 4, bw = N * TREAD / BAY, bay = new Geo(23); bay.paint({ color: STONE });
  // one bay of the raking facade, x 0..bw, hanging from y = 0
  bay.at(bw / 2, 0, 0, () => {
    bay.box(bw + .02, .7, W - .1, 0, -.75, 0, .01); bay.with({ color: PALE }, () => { bay.box(bw + .02, .16, W + .3, 0, -.36, 0, .03); bay.box(bw + .02, .1, W + .16, 0, -.5, 0, .02); });
    for (const z of [-1, 1]) bay.at(0, -5.4, z * (W / 2 - .28), () => archBay(bay, { w: bw + .01, h: 4.7, d: .56, pier: .42, spring: 2.6, trim: PALE }));
    bay.with({ color: DEEP }, () => bay.box(bw + .02, .3, W - .2, 0, -5.6, 0, .01)); bay.with({ color: PALE }, () => { bay.box(bw + .02, .2, W + .34, 0, -5.75, 0, .04); bay.box(bw + .02, .12, W + .18, 0, -5.9, 0, .02); });
    bay.box(bw + .02, 74, W - .16, 0, -79.9, 0, .01);
    for (const z of [-1, 1]) for (const [y, h] of [[-9.2, 2.1], [-13.6, 2.6]]) bay.at(0, y, z * (W / 2 - .08), () => windowBay(bay, .95, h, { glow: R() < .7 ? 1.5 : 0, pane: '#e89a45', frame: PALE, shutters: y < -10 ? VERD : undefined }), z < 0 ? Math.PI : 0);
    bay.with({ color: PALE }, () => { bay.box(bw + .02, .16, W + .22, 0, -10.4, 0, .03); bay.box(bw + .02, .22, W + .3, 0, -15, 0, .04); }); bay.with({ color: DEEP }, () => { for (const z of [-1, 1]) bay.box(.55, 64, .5, bw / 2, -79.4, z * (W / 2 + .1), .08); });
  });
  const bays = inst(bay, 4 * BAY);
  const post = new Geo(24); post.paint({ color: STONE });    // corner towers
  post.box(W, .5, W, 0, -.5, 0, .02); post.with({ color: PALE }, () => { post.box(W + .06, .07, W + .06, 0, -.07, 0, .02); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) post.with({ color: '#c98b62' }, () => post.box(.56, .02, .56, (i - 1.5) * .62, -.005, (j - 1.5) * .62, .005)); });
  post.box(W + .5, 79, W + .5, 0, -79.5, 0, .06); cornice(post, W + .5, W + .5, -.82, 1.1, PALE); cornice(post, W + .5, W + .5, -6.1, .9, PALE); cornice(post, W + .5, W + .5, -15.2, .9, PALE);
  for (let s = 0; s < 4; s++) post.at(0, 0, 0, () => { post.at(0, -5, W / 2 + .25, () => windowBay(post, 1.3, 3, { glow: 1.4, pane: '#e89a45', frame: PALE })); post.at(0, -13.6, W / 2 + .25, () => windowBay(post, 1.1, 3.4, { glow: 0, frame: PALE, shutters: VERD })); }, s * Math.PI / 2);
  const posts = inst(post, 4);
  const plank = new Geo(25); plank.paint({ color: '#9a6a45', rough: .9, vary: .12 }); plank.box(1.7, .07, .3, 0, -.07, 0, .015); const PL = 22, planks = inst(plank, 4 * PL);
  const rope = new Geo(26); rope.paint({ color: '#c9a878' }); rope.box(.045, .045, 1, 0, .85, 0, .01); rope.box(.035, .85, .035, 0, 0, 0, .01); const ropes = inst(rope, 8 * PL);

  const LEAVES = 2, lift = new THREE.Vector3(Math.sign(CORNER[LEAVES].x) * 4.5, GARDEN, Math.sign(CORNER[LEAVES].z) * 4.5), LIFT = 1.6;   // the place where leaves fall upward
  // ---- the well: garden, tree, three winding stairs --------------------------------------------
  const well = HALF - W / 2, g = new Geo(31); g.paint({ color: '#8f9a55', rough: 1, vary: .02 }); g.box(well * 2 + .3, 1.2, well * 2 + .3, 0, GARDEN - 1.2, 0, .02);
  col.at(0, 0, 0, () => { for (let e = 0; e < 4; e++) { const o = OUT[e]; col.hull(Math.abs(o.x) ? .4 : SIDE, 7.4, Math.abs(o.z) ? .4 : SIDE, o.x * (well + .1), GARDEN, o.z * (well + .1)); } });
  for (let a = 0; a < 26; a++) { const t = a / 26 * Math.PI * 2, r = 3.55 + (a % 2) * .04; g.with({ color: a % 2 ? '#d9c39a' : '#c98b62', vary: .1 }, () => g.at(Math.cos(t) * r, GARDEN, Math.sin(t) * r, () => g.box(.74, .07, .8, 0, 0, 0, .03), -t)); }
  g.with({ color: PALE }, () => { g.at(0, GARDEN, 0, () => g.lathe([[2.5, 0], [2.55, .5], [2.75, .55], [2.75, .7], [2.3, .7], [2.3, .42], [0, .4]], 40)); });
  const HR = 2.05, HE = .62, hc = CORNER.map((c) => new THREE.Vector3(Math.sign(c.x) * (well - HR - .15), 0, Math.sign(c.z) * (well - HR - .15))), WINDS = [0, 1, 3];   // no stair in the corner across from the door: whoever just walks on from there is stopped by a railing, and sees leaves come up behind it
  /** Half of the way in at the top, in radians round the axis of the stair. */
  const WIDE = .6;
  const helices = WINDS.map((e) => new Helix({ c: hc[e], r0: HE, r1: HR, a0: Math.atan2(CORNER[e].z - hc[e].z, CORNER[e].x - hc[e].x), dir: 1, end: 5 * Math.PI, drop: -GARDEN, steps: 44, flat: [WIDE, 0] }, [{ half: .72, out: 3.85 }, { half: 0 }]));
  const helixAt = (e: number) => helices[WINDS.indexOf(e)];
  const wind = new Geo(32), h0 = helices[0]; wind.paint({ color: STONE, collide: false }); stairs(wind, h0, { solid: 3.05, tread: '#4f7d72', nose: PALE, stone: STONE });
  ironRail(wind, h0, HR - .05, WIDE + .02, h0.s.end - .1, { step: .3, iron: '#33403d' }); ironRail(wind, h0, HE + .05, -WIDE, h0.s.end - .1, { step: .42, iron: '#33403d' });
  for (const [phi, r0, r1] of [[-WIDE, HE, HR]]) { const a = h0.angle(phi), q = (r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); wind.with({ color: '#c99a4e', rough: .35 }, () => wind.tube([q(r0, .95), q(r1, .95)], .03, 6)); wind.with({ color: '#33403d' }, () => { for (let i = 0; i <= 5; i++) { const p = q(r0 + (r1 - r0) * i / 5, 0); wind.at(p.x, 0, p.z, () => wind.lathe([[.014, 0], [.014, .95]], 5)); } }); }
  // its mouth at the top is all there is between the ends of the two balustrades: a floor that fills the corner between the flights, and a post with a ball where the railings of the stair begin
  for (const phi of [-WIDE, WIDE + .02]) { const a = h0.angle(phi), x = Math.cos(a) * (HR - .03), z = Math.sin(a) * (HR - .03); wind.at(x, 0, z, () => { wind.with({ color: '#33403d' }, () => wind.lathe([[.03, 0], [.03, .97]], 6)); wind.with({ color: '#c99a4e', rough: .35 }, () => wind.sphere(.065, 0, 1.02, 0, 12)); }); }
  wind.at(0, 0, 0, () => { const P: [number, number][] = [[-1.2, 1.6], [1.2, 1.6], [1.2, 1.9], [1.48, 2.33], [.36, 3.46], [-.36, 3.46], [-1.48, 2.33], [-1.2, 1.9]], pos: number[] = [], nor: number[] = [], idx: number[] = [], top = -.02, foot = -.5; P.forEach(([x, z]) => { pos.push(x, top, z); nor.push(0, 1, 0); }); for (let i = 1; i < P.length - 1; i++) idx.push(0, i + 1, i);
    P.forEach(([x, z], i) => { const [u, v] = P[(i + 1) % P.length], l = Math.hypot(u - x, v - z), n = [(v - z) / l, 0, -(u - x) / l], j = pos.length / 3; for (const [a, y, c] of [[x, top, z], [u, top, v], [u, foot, v], [x, foot, z]]) { pos.push(a, y, c); nor.push(...n); } idx.push(j, j + 1, j + 2, j, j + 2, j + 3); }); wind.with({ color: PALE }, () => wind.mesh(pos, nor, idx)); }, Math.PI / 2 - h0.angle(0));
  for (let i = 0; i < 2; i++) { const phi = h0.s.end - 2.2 - i * 1.5, a = h0.angle(phi), y = Math.max(.35, h0.level(phi) - GARDEN - 2.1); wind.at(Math.cos(a) * (HR - .02), GARDEN + y, Math.sin(a) * (HR - .02), () => windowBay(wind, .42, 1, { glow: 1.5, pane: '#e89a45', frame: PALE }), Math.PI / 2 - a); }
  wind.at(0, GARDEN, 0, () => { wind.with({ color: PALE }, () => wind.lathe([[HE - .02, 0], [HE - .02, .5], [HE + .03, .55], [HE + .03, .66], [.4, .66], [.4, .5], [0, .5]], 22)); wind.with({ color: '#5f7d39', rough: 1, vary: .1 }, () => wind.sphere(.46, 0, .74, 0, 12, .7)); wind.hullCyl(HE + .02, 1.6, 0, 10); });
  // between the foot of the stair and the walls of the garden: a stone trough on either side, so that nobody squeezes in behind it
  for (const t of [0, 1]) wind.at(0, GARDEN, 0, () => { wind.hull(3.1, 1.2, .95, 0, 0, HR - .18); wind.with({ color: PALE }, () => { wind.box(.86, .5, .66, 1.7 * (t ? 1 : -1), 0, HR - .18, .04); wind.box(.94, .09, .74, 1.7 * (t ? 1 : -1), .46, HR - .18, .03); }); wind.with({ color: '#5f7d39', rough: 1, vary: .12 }, () => { for (const [d, r] of [[-.2, .27], [.16, .33]]) wind.sphere(r, 1.7 * (t ? 1 : -1) + d, .62, HR - .25, 9, .8); }); }, t ? -Math.PI / 2 : Math.PI);
  const winds = inst(wind, 3); for (const h of helices) { const m = new THREE.Matrix4().makeRotationY(h0.s.a0 - h.s.a0).setPosition(h.s.c), v = new THREE.Vector3(); for (let i = 0; i < wind.cpos.length; i += 3) { v.fromArray(wind.cpos, i).applyMatrix4(m); col.cpos.push(v.x, v.y, v.z); } }
  const troughs = WINDS.map((e) => hc[e]).flatMap((c) => { const x = Math.sign(c.x), z = Math.sign(c.z); return [[c.x - x * 1.7, c.z + z * 1.87], [c.x + x * 1.87, c.z - z * 1.7]]; }), clearOf = (x: number, z: number, r: number) => helices.every((h) => Math.hypot(x - h.s.c.x, z - h.s.c.z) > r) && troughs.every(([a, b]) => Math.hypot(x - a, z - b) > .55);
  for (const [x, z, r] of [[0, 5.2, 0], [0, -5.2, Math.PI], [5.2, 0, Math.PI / 2], [-5.2, 0, -Math.PI / 2]]) g.at(x, GARDEN, z, () => { g.with({ color: PALE }, () => bench(g, 1.7)); }, r + Math.PI);
  for (let i = 0; i < 14; i++) { const a = R() * 6.28, r = 4.6 + R() * 1.6; if (!clearOf(Math.cos(a) * r, Math.sin(a) * r, HR + .9) || Math.hypot(Math.cos(a) * r - lift.x, Math.sin(a) * r - lift.z) < 2.6) continue; g.at(Math.cos(a) * r, GARDEN, Math.sin(a) * r, () => g.with({ color: '#9b8f80' }, () => rock(g, .16 + R() * .3, i, .7, 1))); }
  add(g); col.cpos.push(...g.cpos);
  const wood = new Geo(41), leaves = new Geo(42);
  // its boughs grow round the mouths of the winding stairs: over them, or before the eye of whoever wants to go down, there is nothing
  const around = (p: THREE.Vector3) => { const y = p.y + GARDEN + .3, tall = THREE.MathUtils.smoothstep(y, -3.5, -1.5) * (1 - THREE.MathUtils.smoothstep(y, 5, 7)); if (tall > 0) for (const e of WINDS) { const x = hc[e].x * 1.22, z = hc[e].z * 1.22, d = Math.hypot(p.x - x, p.z - z), r = 3.1 * tall; if (d < r) { const l = d || 1; p.x = x + (p.x - x) / l * r; p.z = z + (p.z - z) / l * r; } } };
  wood.at(0, GARDEN + .3, 0, () => leaves.at(0, GARDEN + .3, 0, () => tree(wood, leaves, { around, h: 19, r: .92, seed: 23, depth: 5, spread: .62, gnarl: .34, density: 1.25, leafSize: .52, bark: '#6a4a38', leaf: ['#e8a32c', '#f2c14a', '#d9732a', '#e98a2f', '#c9562c'] })));
  // no leaves where the eye follows somebody up the stair: they would hang in front of the picture
  { const n = 36, keep: number[] = []; for (let i = 0; i < leaves.idx.length; i += n) { let x = 0, y = 0, z = 0; for (let j = 0; j < n; j++) { const v = leaves.idx[i + j] * 3; x += leaves.pos[v] / n; y += leaves.pos[v + 1] / n; z += leaves.pos[v + 2] / n; } const out = Math.max(Math.abs(x), Math.abs(z)); if (!(out > 5 && out < 12 && y > -2 && y < 4.7)) keep.push(...leaves.idx.slice(i, i + n)); } leaves.idx = keep; }
  add(wood, inkMaterial(ws, { grain: 1.6, crown: true })); add(leaves, leaf); col.at(0, GARDEN, 0, () => col.hullCyl(2.6, 1.6, 0, 12));
  const spots = []; for (let i = 0; i < 15000; i++) { const x = (R() - .5) * well * 2, z = (R() - .5) * well * 2, r = Math.hypot(x, z); if (r < 2.9 || (r > 3.05 && r < 4.1) || !clearOf(x, z, HR) || Math.hypot(x - lift.x, z - lift.z) < 1.75) continue; spots.push({ p: new THREE.Vector3(x, GARDEN, z), h: .16 + .2 * R() * (r > 6 ? 1.7 : 1) }); }
  scene.add(grass(ws, spots, { color: '#4d6a2c', tip: '#d3c45c' }));
  const fl = new Geo(43); for (let i = 0; i < 420; i++) { const x = (R() - .5) * well * 1.94, z = (R() - .5) * well * 1.94, r = Math.hypot(x, z); if (r < 4.4 || !clearOf(x, z, HR + .1) || Math.hypot(x - lift.x, z - lift.z) < 1.8) continue; const h = .22 + R() * .3; fl.at(x, GARDEN, z, () => { fl.with({ color: R.pick(['#fff3dd', '#f3b9a4', '#e6603f', '#fbd66a']), flex: .9, vary: .1 }, () => { const k = 5, a0 = R() * 6; for (let j = 0; j < k; j++) { const a = a0 + j / k * 6.283, c = Math.cos(a) * .05, s = Math.sin(a) * .05; fl.mesh([0, h, 0, c * 1.1 - s * .5, h + .018, s * 1.1 + c * .5, c * 1.9, h + .01, s * 1.9, c * 1.1 + s * .5, h + .018, s * 1.1 - c * .5], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3]); } }); }); } add(fl, leaf);
  scene.add(drift(ws, 260, { colors: ['#f2b13c', '#e98a2f', '#f7d06a', '#d9602c'], size: .13, period: 13, path: `float a = rnd.x * 6.283 + t * 1.6; float r = 1. + rnd.y * 8.5; pos = vec3(cos(a) * r, mix(7., ${GARDEN.toFixed(1)}, t), sin(a) * r) + vec3(sin(uTime + rnd.z * 9.), 0., cos(uTime * .8 + rnd.w * 9.)) * .5;` }));
  { const q = new Geo(33); q.paint({ color: PALE }); q.at(lift.x, GARDEN, lift.z, () => { q.with({ collide: false }, () => { q.lathe([[LIFT + .22, 0], [LIFT + .2, .1], [LIFT + .1, .14], [LIFT - .02, .14], [LIFT - .06, .05], [0, .05]], 44); for (let r = 0; r < 3; r++) for (let i = 0; i < 14; i++) { const a = (i + r * .5) / 14 * 6.2832, R0 = [1.36, .92, .48][r]; q.with({ color: [['#d9732a', '#f2c14a'], ['#f2c14a', '#e9d8b4'], ['#e9d8b4', '#d9732a']][r][i % 2], vary: .1 }, () => q.at(Math.cos(a) * R0, .05, Math.sin(a) * R0, () => q.box(.36, .02, R0 * .4, 0, 0, 0, .008), -a - .5)); } }); }); add(q); }
  const swirl = (n: number, o: { size: number; period: number; glow: number; wide: string; shape?: 'mote'; colors: string[] }) => scene.add(drift(ws, n, { ...o, path: `float h = t * t * (1.6 - .6 * t), a = rnd.x * 6.283 + t * (7. + rnd.z * 5.), e = smoothstep(.72, 1., t), r = (.2 + rnd.y * ${o.wide}) * (1. - .35 * smoothstep(0., .5, h)) * (1. + e * .7); pos = vec3(${lift.x.toFixed(2)}, 0., ${lift.z.toFixed(2)}) + vec3(${(lift.x / 3).toFixed(2)}, 0., ${(lift.z / 3).toFixed(2)}) * e + vec3(cos(a) * r, mix(${(GARDEN + .1).toFixed(1)}, 2.6, h), sin(a) * r);` }));
  swirl(210, { colors: ['#f2b13c', '#f7d06a', '#e98a2f', '#fff0b8'], size: .13, period: 5.2, glow: 1.25, wide: '1.35' }); swirl(110, { colors: ['#fff0b8', '#ffd877'], size: .028, period: 3.6, glow: 4, wide: '1.5', shape: 'mote' });

  // ---- the level way round: four terraces joined by galleries, all at height 0 --------------
  const o = new Geo(51); o.paint({ color: STONE }); const TR = HALF + 16.5, tc = CORNER.map((c) => new THREE.Vector3(Math.sign(c.x) * TR * .86, 0, Math.sign(c.z) * TR * .86)), pad = 5.6;
  /** Where the ring of arches with the bells lies among what is solid. */ let bellsAt = 0, bellsTo = 0;
  const deep = new Geo(55); deep.paint({ color: DEEP, collide: false });   // what hangs below: a mesh of its own, so that the pieces of the terraces stay small enough to leave out
  const below = (f: () => void) => deep.mat4(o.m, f), under = (r: number) => { below(() => deep.lathe([[r * .68, -96], [r * .56, -24], [r * .6, -13], [r * .66, -9.4], [r * .74, -9.2], [r * .74, -8.6], [r * .68, -8.4], [r * .74, -5.4], [r * .9, -2.6], [r, -1.4], [r, -.5]], 28)); };
  /** What stands on a railing has no collision of its own: it would hold the eye close behind whoever walks past. */
  const bare = (f: () => void) => { const n = o.cpos.length; f(); o.cpos.length = n; };
  /** Railings round a terrace of radius r, exactly from one way in to the next. A gate is a bearing and half its width. */
  const balustrade = (r: number, seg: number, gates: [number, number][]) => { const q = r - .06, cut = gates.map(([a, w]) => [mod(a, 6.28319), Math.asin(w / q)]).sort((a, b) => a[0] - b[0]); cut.forEach(([a, w], j) => { const [b, v] = cut[(j + 1) % cut.length], a0 = a + w, arc = mod(b - a - 1e-6, 6.28319) + 1e-6 - w - v, n = Math.max(1, Math.round(arc / 6.28319 * seg)); for (let i = 0; i < n; i++) { const t = a0 + (i + .5) * arc / n; o.with({ color: PALE }, () => o.at(Math.cos(t) * q, 0, Math.sin(t) * q, () => railing(o, 2 * q * Math.sin(arc / n / 2), { posts: i % 2 === 0 || i === n - 1 }), -t + Math.PI / 2)); } }); };
  const light = new Lighthouse(ws, scene, tc[1], Math.PI / 2);
  tc.forEach((c, e) => o.at(c.x, 0, c.z, () => {   // the second one is open in the middle: that is where the shaft of the lighthouse goes down
    under(pad); o.with({ color: PALE }, () => o.lathe([[pad, -.75], [pad + .3, -.6], [pad + .32, -.3], [pad + .12, -.2], [pad + .12, 0], [e === 1 ? 2.74 : 0, 0]], 48, { collide: false })); if (e !== 1) o.hullCyl(pad + .1, .6, -.6, 24);
    for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832; o.with({ color: i % 2 ? '#c98b62' : '#ead9b8', collide: false }, () => o.at(Math.cos(a) * (pad - .8), 0, Math.sin(a) * (pad - .8), () => o.box(.8, .025, .72, 0, 0, 0, .01), -a)); }
    const to = (q: THREE.Vector3) => Math.atan2(q.z - c.z, q.x - c.x); balustrade(pad, 26, [[Math.atan2(c.z, c.x), 1.3], [Math.atan2(-c.z, -c.x), 1.05], [to(tc[(e + 1) % 4]), 1.4], [to(tc[(e + 3) % 4]), 1.4]]);
  }));
  const iLeaf = new Geo(54), R2 = rng(29);
  // galleries: level arcaded bridges between terraces
  for (let e = 0; e < 4; e++) { const A = tc[e], B = tc[(e + 1) % 4], d = B.clone().sub(A), L = d.length() - pad * 2 + .6, m = A.clone().add(B).multiplyScalar(.5); o.at(m.x, 0, m.z, () => {
      const n = Math.round(L / 4), bwL = L / n; o.box(L, .5, 3, 0, -.5, 0, .02); o.with({ color: PALE }, () => { o.box(L, .14, 3.3, 0, -.42, 0, .04, false); for (const z of [-1, 1]) o.at(0, 0, z * 1.4, () => railing(o, L - .4, { posts: false, step: .42 })); });
      for (let i = 0; i < n; i++) o.at((i + .5) * bwL - L / 2, -5.8, 0, () => { archBay(o, { w: bwL, h: 5.3, d: 1.5, pier: .5, spring: 2.6, pointed: .25, trim: PALE, collide: false }); });
      for (let i = 0; i <= n; i++) o.at(i * bwL - L / 2 + (i ? i < n ? 0 : -.42 : .42), -5.8, 0, () => below(() => { deep.box(1.0, 84, 1.5, 0, -84, 0, .05); deep.with({ color: PALE }, () => { deep.box(1.25, .22, 1.75, 0, -.22, 0, .04); deep.box(1.2, .2, 1.7, 0, -9, 0, .04); }); }));
      for (let i = 0; i < n; i += 1) for (const z of [-1, 1]) o.with({ color: STONE }, () => o.at((i + .5) * bwL - L / 2, 0, z * 1.4, () => { bare(() => { if (i % 2) lantern(o, { post: 1.9, s: 1.15 }); else o.at(0, 1, 0, () => iLeaf.mat4(o.m, () => potted(o, iLeaf, R2))); }); }));
    }, Math.atan2(-d.z, d.x)); }
  // ---- four outer isles, each at the end of a long level causeway ---------------------------
  const ISLE = 46, ir = 8.4, ic = tc.map((c) => c.clone().addScaledVector(c.clone().normalize(), ISLE)), iWood = new Geo(53), ways: Way[] = [];
  ic.forEach((c, e) => {
    const n = c.clone().normalize(), back = Math.atan2(-n.z, -n.x), L = ISLE - pad - ir + .7, m = c.clone().addScaledVector(n, -(ir + L / 2 - .35)); ways.push({ m, ry: Math.atan2(-n.z, n.x), len: L });
    o.at(m.x, 0, m.z, () => { const k = Math.round(L / 4.2), w = L / k; o.box(L, .5, 2.8, 0, -.5, 0, .02); o.with({ color: PALE }, () => { o.box(L, .14, 3.1, 0, -.42, 0, .04, false); for (const z of [-1, 1]) o.at(0, 0, z * 1.3, () => railing(o, L - .5, { posts: false, step: .42 })); });
      for (let i = 0; i < k; i++) o.at((i + .5) * w - L / 2, -5.8, 0, () => archBay(o, { w, h: 5.3, d: 1.4, pier: .5, spring: 2.5, pointed: .25, trim: PALE, collide: false }));
      for (let i = 0; i <= k; i++) { o.at(i * w - L / 2 + (i ? i < k ? 0 : -.42 : .42), -5.8, 0, () => below(() => deep.box(.95, 84, 1.35, 0, -84, 0, .05))); if (i % 2 && i < k) o.at(i * w - L / 2, 0, i % 4 === 1 ? 1.3 : -1.3, () => bare(() => lantern(o, { post: 1.9, s: 1.15 }))); }
    }, Math.atan2(-n.z, n.x));
    o.at(c.x, 0, c.z, () => { under(ir); o.with({ color: PALE }, () => o.lathe([[ir, -.75], [ir + .3, -.6], [ir + .32, -.3], [ir + .12, -.2], [ir + .12, 0], [0, 0]], 56, { collide: false })); o.hullCyl(ir + .1, .6, -.6, 28);
      balustrade(ir, 38, [[back, 1.3]]);
      if (e === 0) for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832 + .3, x = Math.cos(a) * 5.4, z = Math.sin(a) * 5.4; o.at(x, 0, z, () => o.with({ color: PALE }, () => o.lathe([[1, 0], [1.05, .32], [1.14, .36], [1.14, .46], [.86, .46], [.86, .36], [0, .36]], 20))); iWood.at(c.x + x, .3, c.z + z, () => iLeaf.at(c.x + x, .3, c.z + z, () => tree(iWood, iLeaf, { h: 4.6, seed: 60 + i, depth: 3, density: .6, leafSize: .37, leaf: ['#8a9a3e', '#a9ab4a', '#e0a23a'], bark: '#6a4a38' }))); }
      if (e === 1) bellsAt = o.cpos.length; if (e === 1) for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832; o.at(Math.cos(a) * 5.6, 0, Math.sin(a) * 5.6, () => archBay(o, { w: 3.5, h: 4.4 + (i % 3) * .7, d: .55, pier: .5, spring: 2.5, trim: PALE }), -a + Math.PI / 2); const b = a + Math.PI / 10; o.at(Math.cos(b) * 5.87, 0, Math.sin(b) * 5.87, () => o.with({ color: PALE }, () => { o.lathe([[.68, 0], [.68, .22], [.6, .3], [.54, 2.3], [.64, 2.42], [.64, 2.6], [0, 2.66]], 14, { collide: false }); o.hullCyl(.66, 3.2, 0, 10); })); }   // a round pier over every joint: in the notch between two flat ones people got stuck
      if (e === 1) bellsTo = o.cpos.length; if (e === 2) { mosaic(o, 4.3, .05); o.with({ color: PALE }, () => { o.lathe([[4.7, 0], [4.7, .34], [4.3, .34], [4.3, .03]], 48, { collide: false }); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; o.at(Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5, () => o.hull(.4, .9, 1.25), -a); } o.hullCyl(4.4, .14, -.02, 20); /* they wade: any deeper and the rim would be a wall from inside */ for (let i = 0; i < 4; i++) { const a = i / 4 * 6.2832; o.at(Math.cos(a) * 6.6, 0, Math.sin(a) * 6.6, () => bench(o, 1.7), -a - Math.PI / 2); } }); }
      if (e === 3) o.at(0, 0, 0, () => { for (let i = 0; i < 3; i++) { const w = 7.6 - i * 2.2; o.box(w, 1.2, w, 0, i * 1.2, 0, .05); o.with({ color: PALE, collide: false }, () => { o.box(w + .12, .12, w + .12, 0, i * 1.2 + 1.09, 0, .03); o.box(w + .16, .14, w + .16, 0, i * 1.2, 0, .03); }); for (let s = 0; s < 4; s++) o.at(0, i * 1.2, 0, () => { const k = Math.round(w / .8); for (let j = 0; j < k; j++) { const x = (j + .5) * w / k - w / 2; if (s === 2 && Math.abs(x) < .95) continue; o.with({ color: (i + j) % 2 ? '#2f7f86' : '#b9502f', vary: .12, collide: false }, () => o.box(w / k - .12, .16, .05, x, .84, w / 2, .01)); if (j % 2 === (i & 1)) o.at(x, .26, w / 2 + .01, () => windowBay(o, .3, .44, { glow: 1.8, pane: '#e89a45', frame: PALE })); } }, s * Math.PI / 2); } for (let i = 0; i < 3; i++) o.at(0, i * 1.2, -(3.8 - i * 1.1) - 1.1 + .02, () => flight(o, 6, 1.5, .2, .1834)); o.at(1.1, 3.6, 1.1, () => lantern(o, { post: 2.4, s: 1.8 })); }, Math.atan2(n.x, n.z));
    });
    warm(c.x, 2.8, c.z, 11, 2.4);
  });
  dress(o, iLeaf, ways); rillWater(ws, game, ways[2], ic[2]).forEach((m) => scene.add(m));
  const arches = new ArchBells(ws, Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.2832; return { p: new THREE.Vector3(ic[1].x + Math.cos(a) * 5.6, 3.55, ic[1].z + Math.sin(a) * 5.6), ry: -a + Math.PI / 2 }; })); scene.add(arches.mesh);
  add(iWood, inkMaterial(ws, { grain: 1.6 })); spread(iLeaf, leaf); col.cpos.push(...iWood.cpos);
  const pond = new Rings(new THREE.Vector3(ic[2].x, .12, ic[2].z), 4.25);
  { const pool = waterDisc(4.28, waterMaterial(ws, game.pipe, { deep: '#0b4a68', shallow: '#7fd2dc', clarity: 3.4, ripple: .34, foam: 0, speed: .45, caustics: 1.5, ...pond.water })); pool.position.set(ic[2].x, .24, ic[2].z); scene.add(pool); }
  // terrace 0: domed pavilion where the walk begins
  o.at(tc[0].x, 0, tc[0].z, () => { for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.2832; o.at(Math.cos(a) * 3, 0, Math.sin(a) * 3, () => column(o, 3.7, .2)); } o.with({ color: PALE, collide: false }, () => o.lathe([[2.6, 3.7], [3.5, 3.7], [3.55, 3.95], [3.75, 4.05], [3.75, 4.25], [3.4, 4.3], [2.6, 4.3], [2.6, 3.7]], 40)); o.at(0, 4.25, 0, () => o.with({ collide: false }, () => dome(o, 3.1, { color: VERD, ribs: 16 }))); });
  // terrace 1: the lighthouse
  o.at(tc[1].x, 0, tc[1].z, () => light.masonry(o)); lamps.push(...light.lamps);
  // terrace 2: sundial with two gnomons; terrace 3: cypress garden
  o.at(tc[2].x, 0, tc[2].z, () => { o.with({ color: PALE }, () => { o.lathe([[1.9, 0], [1.9, .18], [1.5, .18], [1.5, .36], [1.1, .36], [1.1, 1], [1.35, 1.1], [1.35, 1.2], [0, 1.2]], 32); }); for (const s of [1, -1]) o.with({ color: '#d9b36a', rough: .35, collide: false }, () => o.at(0, 1.2, 0, () => o.extrude([[-.05, 0], [1.05, 0], [-.05, s > 0 ? 1.5 : .9]], .06), s > 0 ? 0 : 2.2)); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; o.at(Math.cos(a) * 3.6, 0, Math.sin(a) * 3.6, () => o.with({ color: i % 3 ? '#d9b36a' : TERRA, collide: false }, () => o.box(.5, .04, .14, 0, 0, 0, .01)), -a); } });
  const cy = new Geo(52); tc.forEach((c, e) => { const n = e === 3 ? 7 : e < 2 ? 0 : 2; for (let i = 0; i < n; i++) { const a = e === 3 ? i / n * 6.2832 + .5 : Math.atan2(c.z, c.x) + (i ? .5 : -.5), r = e === 3 ? 3.6 : 4.4; cy.at(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r, () => { cypress(cy, 5 + R() * 2.4, '#46603a', i + e * 9); }); o.at(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r, () => o.with({ color: PALE }, () => o.lathe([[.62, 0], [.66, .3], [.74, .34], [.74, .42], [.5, .42], [.5, .34], [0, .34]], 18))); } });
  o.at(tc[3].x, 0, tc[3].z, () => { o.with({ color: PALE }, () => { o.lathe([[1.5, 0], [1.55, .4], [1.7, .45], [1.7, .55], [1.3, .55], [1.3, .3], [0, .3]], 32); o.lathe([[.3, .3], [.2, .5], [.16, 1.1], [.7, 1.35], [.72, 1.42], [0, 1.36]], 20, { collide: false }); }); });
  add(cy, foliage); col.cpos.push(...cy.cpos); spread(o); add(deep).userData.noShadow = true; bellsAt += col.cpos.length; bellsTo += col.cpos.length; col.cpos.push(...o.cpos); tc.forEach((c, e) => { if (e !== 2 && e !== 1) warm(c.x, e === 0 ? 3.3 : 2.6, c.z, 9, 2.6); }); hc.forEach((c) => warm(c.x * .6, GARDEN + 3, c.z * .6, 8, 1.8)); warm(lift.x, GARDEN + 1.4, lift.z, 6, 2.6);

  // ---- far away: other houses adrift on the cloud -------------------------------------------
  const f = new Geo(61); f.paint({ color: '#d8bf9a', collide: false }); for (let i = 0; i < 15; i++) { const a = i / 15 * 6.2832 + R() * .3, r = 168 + R() * 180, y = -30 + R() * 34, s = 1.2 + R() * 2.4; f.at(Math.cos(a) * r, y, Math.sin(a) * r, () => { f.with({ color: '#a58a6d' }, () => f.lathe([[0, -20], [1.5, -14], [3.6, -5], [5.4, -1], [5.4, 0], [0, 0]], 14)); const k = 3 + (R() * 4 | 0); for (let j = 0; j < k; j++) { const x = (R() - .5) * 6, z = (R() - .5) * 6, h = 3 + R() * 9, w = 1.2 + R() * 1.6; f.box(w, h, w, x, 0, z, .05); if (R() < .5) f.at(x, h, z, () => f.with({ color: TERRA }, () => f.lathe([[w * .8, 0], [0, w * 1.5]], 4)), Math.PI / 4); else f.at(x, h, z, () => f.with({ color: VERD }, () => f.lathe(Array.from({ length: 7 }, (_, q): [number, number] => [Math.cos(q / 6 * Math.PI / 2) * w * .52, Math.sin(q / 6 * Math.PI / 2) * w * .58]), 14))); f.with({ color: '#ffb35a', glow: 1.6 }, () => { for (let q = 0; q < 3; q++) f.box(.2, .42, w + .06, x + (R() - .5) * w * .6, R() * h * .8, z, .01); }); } }, R() * 6, s); } add(f).userData.noShadow = true;

  // ---- the ball that has been falling for ever -----------------------------------------------
  const joy = { value: 0 }, bg = new Geo(71); bg.paint({ color: '#e0a94e', rough: .22, vary: 0 }); bg.sphere(.26, 0, 0, 0, 28); bg.with({ color: '#8c4a2a' }, () => { bg.lathe([[.262, -.03], [.266, 0], [.262, .03]], 28); }); const ball = add(bg, inkMaterial(ws, { solid: true, grain: .2, surface: 's.metal = .75; s.emissive = s.albedo * uJoy;', common: 'uniform float uJoy;\n', uniforms: { uJoy: joy } })); let ballS = 1.6, ballV = .085, ballSpin = 0, company = 0, ballStep = 0;

  const start = { p: tc[2].clone().addScaledVector(tc[2].clone().normalize(), -3), fwd: tc[2].clone().negate().setY(0).normalize().applyAxisAngle(Y, -.14) };
  // beside the sundial, the gate: a ring of stone between two newels
  const door = { ...besides(start, [-3.25, -1.25], [-.5, .866]), r: 1.35, mid: 1.3, cover: TREADS };
  { const q = new Geo(61); q.paint({ color: PALE, collide: false }); q.at(door.at.x, 0, door.at.z, () => { roundFrame(q, door.r, door.mid, .26, .36); q.with({ color: STONE }, () => roundFrame(q, door.r + .2, door.mid, .1, .46)); for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; q.with({ color: i % 2 ? TERRA : VERD }, () => q.at(Math.cos(a) * (door.r + .13), door.mid + Math.sin(a) * (door.r + .13), 0, () => q.box(.1, .1, .4, 0, -.05, 0, .015), 0, 1, 0, a)); }
      for (const s of [-1, 1]) q.at(s * (door.r + .36), 0, 0, () => { q.box(.44, .16, .62, 0, 0, 0, .03); q.box(.34, 1.02, .5, 0, .16, 0, .02); q.box(.46, .1, .62, 0, 1.18, 0, .03); q.sphere(.17, 0, 1.45, 0, 14); }); }, facing(door.into)); add(q).userData.gate = true;
    col.at(door.at.x, 0, door.at.z, () => { for (const s of [-1, 1]) col.hull(.62, 3, .5, s * (door.r + .3), 0, 0); }, facing(door.into)); }
  const collider = new Collider(col.collision()), gate = new Gate(door, scene, collider); light.join(collider);
  // the ring of arches with the bells is nothing for the eye of who is outside it, and one smooth round wall for who is within: seen one by one its piers would push the eye in and out all the way round
  const eye = new Collider(new Float32Array(col.cpos.filter((_, i) => i < bellsAt || i >= bellsTo))); let within = false, outer = false, far = 9;
  const bellRoom = (o: Game['orbit'], w: Game['walker'], dt: number) => {
    const x = w.pos.x - ic[1].x, z = w.pos.z - ic[1].z; within = Math.hypot(x, z) < (within ? 5.5 : 5.05) && Math.abs(w.pos.y) < 3; if (!within) { outer = false; far = o.reach; return; }
    const tx = o.target.x - ic[1].x, tz = o.target.z - ic[1].z, flat = Math.cos(o.pitch), bx = -o.dir.x * flat, bz = -o.dir.z * flat, a = bx * bx + bz * bz, b = tx * bx + tz * bz, c = tx * tx + tz * tz - 5.05 ** 2, t = c < 0 && a > 1e-4 ? (-b + Math.sqrt(b * b - a * c)) / a : 0;
    outer = t < (outer ? 1.6 : 1.1) && (bx * x + bz * z) / (Math.sqrt(a) * Math.hypot(x, z) + 1e-6) > (outer ? .3 : .55); far = Math.min(far, o.dist); far += THREE.MathUtils.clamp((outer ? o.dist : Math.min(Math.max(t, 1.1), o.dist)) - far, -7 * dt, 7 * dt); o.room = () => far;   // with their back right against it the eye stands outside, and sees them between two piers
  };
  const wicks = [new Wickstilt(ws, tc[2].clone().add(new THREE.Vector3(-1, 0, -3.6)), 1, '#3b4a6e', 7), new Wickstilt(ws, tc[3].clone().add(new THREE.Vector3(2, 0, -2)), .8, '#6a3f52', 19), new Wickstilt(ws, new THREE.Vector3(-1.4, GARDEN, 5), .65, '#3d5f56', 31)], homes = wicks.map((w) => w.pos.clone()); wicks.forEach((w) => { scene.add(w.root); lamps.push(w.lamp); });
  const flock = new Foldwings(ws, 42, { center: new THREE.Vector3(0, 13, 0), radius: 21, height: 9, colors: ['#fff3dd', '#f4d9b4', '#e9a27a'] }); scene.add(flock.mesh); const footing = castGround(game);
  // birds on every rail, and something large that walks round the whole place
  const seats: THREE.Vector3[] = [], along3 = (w: Way, z: number, step: number) => { const f = new THREE.Matrix4().makeRotationY(w.ry).setPosition(w.m); for (let x = -w.len / 2 + 1; x < w.len / 2 - 1; x += step) seats.push(new THREE.Vector3(x, .96, z).applyMatrix4(f)); };
  for (const w of ways) for (const z of [-1.3, 1.3]) along3(w, z, 1.45); tc.forEach((A, e) => { const B = tc[(e + 1) % 4], d = B.clone().sub(A), w = { m: A.clone().add(B).multiplyScalar(.5), ry: Math.atan2(-d.z, d.x), len: d.length() - pad * 2 }; for (const z of [-1.4, 1.4]) along3(w, z, 2.3); });
  ic.forEach((c) => { const n = Math.atan2(-c.z, -c.x); for (let i = 0; i < 38; i++) { const a = (i + .5) / 38 * 6.2832; if (Math.abs(Math.atan2(Math.sin(a - n), Math.cos(a - n))) > .25) seats.push(new THREE.Vector3(c.x + Math.cos(a) * (ir - .06), .96, c.z + Math.sin(a) * (ir - .06))); } });
  const sitters = new Sitters(ws, seats, 116, ['#fff6e6', '#f4d9b4', '#ffffff', '#e9a27a', '#cfe0ee']); scene.add(sitters.mesh); const giant = new Houseback(ws, leaf, { center: new THREE.Vector3(), radius: 114, height: 2.5, floor: -60, start: Math.atan2(tc[2].z, tc[2].x) - .75 }); scene.add(giant.root); giant.root.traverse((m) => { m.userData.noShadow = true; });
  const galleries: Way[] = tc.map((A, e) => { const B = tc[(e + 1) % 4], d = B.clone().sub(A); return { m: A.clone().add(B).multiplyScalar(.5), ry: Math.atan2(-d.z, d.x), len: d.length() - pad * 2 - .5 }; }), pavement = new Pavement(ws, galleries); scene.add(pavement.mesh);
  const paper = new PaperLamps(ws, [0, 3].flatMap((e) => Array.from({ length: 26 }, (_, i) => (i + .5) / 26 * 6.2832).filter((a, i) => i % 2 && [Math.atan2(-tc[e].z, -tc[e].x), Math.atan2(tc[e].z, tc[e].x), ...[1, 3].map((q) => Math.atan2(tc[(e + q) % 4].z - tc[e].z, tc[(e + q) % 4].x - tc[e].x))].every((q) => Math.abs(Math.atan2(Math.sin(a - q), Math.cos(a - q))) > .33)).map((a) => new THREE.Vector3(tc[e].x + Math.cos(a) * (pad - .06), .95, tc[e].z + Math.sin(a) * (pad - .06))))); scene.add(paper.lamps, paper.threads);
  // ---- where the walker is ----------------------------------------------------------------------
  type Place = { on: 'flight'; s: number; v: number } | { on: 'landing'; base: number; q: THREE.Vector3 } | { on: 'bridge'; e: number; t: number; v: number } | { on: 'helix'; e: number } | { on: 'tower' } | { on: 'ground' };
  let place = { on: 'ground' } as Place, anchor = 0, turned = 0, lastAng = 0, rising = 0, swing = 0, hop = 0, hopV = 0, /** How long somebody has been pushing at the top of a garden stair. */ knock = 0, /** How long they have been on this landing. Who crosses it from one flight to the next is climbing, and not on their way down to the garden. */ stood = 0, /** And how long of that they have been heading straight for its winding stair. */ meant = 0;
  /** Flights climbed, over the covering line of the stair, and the lowest and highest of them so far. */
  let lap = 0, low = 0, high = 0, lastS = null as number | null;
  /** Terraces that were reached from one another over the stair, and along the level. */
  const byStair = new Set<number>(), byLevel = new Set<number>(), pair = (a: number, b: number) => Math.min(a, b) * 4 + Math.max(a, b); let cameFrom = -1, walked: number[] = [];
  const side = (e: number) => { const n = CORNER[e].clone().normalize(); return new THREE.Vector3(-n.z, 0, n.x); }, clamp = (x: number, m: number) => Math.max(-m, Math.min(m, x));
  const enterLanding = (e: number, q: THREE.Vector3) => { place = { on: 'landing', base: e, q: q.clone().setY(0) }; anchor = cameFrom = e; walked = []; };
  // ---- the tape along what was walked: all four flights, or the stair and the level path between the same two terraces ----------------
  const tapes = [new Laid(scene, ws), new Laid(scene, ws)]; let ways2: (() => Lay[])[] = [];
  const tape = (pts: THREE.Vector3[], half = .5): Lay[] => { let m = 0; return pts.map((p, i) => { const d = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).setY(0).normalize(); if (i) m += p.distanceTo(pts[i - 1]); return { p, side: new THREE.Vector3(d.z * half, 0, -d.x * half), m }; }); };
  const upTo = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => { const s = a + (b - a) * i / n; return ringP(s, 0).add(new THREE.Vector3(0, .09, 0)); });
  const put = (gm: Game, want: number, pitch: number, dir: THREE.Vector3 | null, ...w: (() => Lay[])[]) => { ways2 = w; w.forEach((f, i) => tapes[i].lay(f(), 1, 7.5)); gm.orbit.show(want, pitch, { dir }); };
  /** All of it, from above: up, up, up and up, and shut. */
  const wholeLap = () => tape(rounded(upTo(ring.seam - 3.999, ring.seam - .001, 144)), .62), showLap = (gm: Game) => put(gm, 58, .98, null, wholeLap);
  /** The stair that climbs from one terrace to the next, and the level path between the same two. */
  const showLevel = (gm: Game, p: number) => {
    const a = p >> 2, b = p & 3, n = mod(b - a + 2, 4) - 2, k = Math.sign(n), es = Array.from({ length: Math.abs(n) + 1 }, (_, i) => mod(a + i * k, 4)), flat = es.map((e) => tc[e].clone().setY(.1)), over = (e: number, back: boolean) => Array.from({ length: 13 }, (_, i) => bridgeP(e, back ? i / 12 : 1 - i / 12, 0).add(new THREE.Vector3(0, .12, 0)));
    put(gm, 44, .5, flat[0].clone().add(flat[flat.length - 1]).setY(0).normalize().negate(), () => { const s = nearCover(a); return tape([flat[0], ...over(a, false), ...upTo(s, s + n, 36 * Math.abs(n)), ...over(b, true), flat[flat.length - 1]], .55); }, () => tape(flat, .55));
  };
  const joined = (gm: Game) => { for (const p of byStair) if (byLevel.has(p) && !gm.got('level')) { showLevel(gm, p); gm.wonder('level'); } };
  const rims = [...tc.map((c) => [c, pad - .06] as const), ...ic.map((c) => [c, ir - .06] as const)];
  const bridgeA = tc.map((c) => c.clone().addScaledVector(c.clone().normalize(), -pad + .1)), cornerOut = (e: number, out = new THREE.Vector3()) => { const c = ring.at(nearCover(e)); return out.copy(c).addScaledVector(CORNER[e].clone().normalize(), W * .5 * ring.size(nearCover(e))); };
  /** The lift of corner e that is currently drawn. */
  /** Which way somebody was going along the stair or a bridge, for when they lean on the railing. */
  let bound = 1;
  /** So many treads of either flight have no balustrade beside the mouth of a winding stair. */
  const SHORT = 1.38;
  /** Whether somebody at q, from the middle of the landing of corner e, is heading for the mouth of its winding stair: between the ends of the balustrades, wherever they come from. */
  const heads = (e: number, q: THREE.Vector3, wish: THREE.Vector3) => { const n = CORNER[e].clone().normalize(), sd = side(e), on = -wish.dot(n), left = 2.9 + q.dot(n); return e !== LEAVES && on > .4 && left > 0 && Math.abs(q.dot(sd) + wish.dot(sd) * left / on) < 1.2; };
  /** Seconds somebody on the first steps of a flight has been heading for it. */
  let turning = 0;
  /** Somebody who has come down or up a whole flight goes on to the next one, round the corner and past the mouth, unless they stop there. */
  let passing = false;
  /** The way somebody was pushing when they were taken to be heading for it. That holds for as long as they go on pushing that way, also when they have been led a little to one side. */
  let bent: THREE.Vector3 | null = null;
  /** How fast the way they push is turning, in radians a second. Who is still turning has not chosen yet, and is led nowhere. */
  let spin = 0; const pushed = new THREE.Vector3();
  /** Speed along a way between two railings. Who pushes against one of them goes on along it, slower. */
  const along2 = (k: Walker, wish: THREE.Vector3, d: THREE.Vector3, o: THREE.Vector3, v: number, lim: number) => { const w = wish.dot(d), sp = Math.hypot(k.vel.x, k.vel.z); if (Math.abs(w) > .15) bound = Math.sign(w); const leans = Math.abs(v) > lim - .03 && wish.dot(o) * v > .1; return leans && Math.abs(w) < .45 ? bound * .45 * sp : k.vel.dot(d); };
  /** Between two railings. Who comes in right beside one of them is not moved over at once. */
  const between = (v: number, by: number, lim: number, dt: number) => { const to = v + by, most = Math.max(lim, Math.abs(v) - .9 * dt); return Math.max(-most, Math.min(most, to)); };
  const nearCover = (e: number) => { const lo = ring.seam - 4; return lo + mod(e - lo, 4); };
  const bridgeP = (e: number, t: number, v: number, out = new THREE.Vector3(), up = 0) => { const A = cornerOut(e), B = bridgeA[e], n = CORNER[e].clone().normalize(), sd = new THREE.Vector3(-n.z, 0, n.x); return out.lerpVectors(A, B, t).addScaledVector(sd, v).setY((A.y + up) * (1 - t) * (1 - t) - Math.sin(t * Math.PI) * .55); };
  /** A point on a flight, on top of the tread that is there. */
  const ringP = (s: number, v: number, out = new THREE.Vector3()) => { const f = Math.floor(s), u = (s - f) * SIDE; ring.at(s, out); out.addScaledVector(OUT[mod(f, 4)], v * ring.size(s)); if (u > W / 2 && u < SIDE - W / 2) { const c = climbed(s), fr = c - Math.floor(c); out.y += (THREE.MathUtils.smoothstep(fr, 0, .2) - fr) * ring.rise + (fr < .2 ? .8 * THREE.MathUtils.smoothstep(fr, 0, .2) - .5 : .5 - fr) * ring.leans; } return out; };

  const wonders = [
    { id: 'up', line: 'Four flights, and the first step is waiting.' },
    { id: 'tower', line: 'Thirty-six steps down, and out at the top.' },
    { id: 'turn', line: 'Turn it how you like. It closes.' },
    { id: 'level', line: 'The level path and the climbing stair share a door.' },
    { id: 'ball', line: 'The ball has been falling since before the stair was built.' },
    { id: 'leaves', line: 'Here the leaves go home.' },
  ];
  const at = (e: number, u: number) => ring.rest(e + u).clone();
  ring.solve(0, new THREE.Vector3(-20, 8, -20));
  const inward = (e: number, r: number) => ic[e].clone().addScaledVector(ic[e].clone().normalize(), -r), sideOf = (e: number, r: number) => { const n = ic[e].clone().normalize(); return ic[e].clone().add(new THREE.Vector3(-n.z * r, 0, n.x * r)); };
  const tesserae = [at(0, .5), at(1, .5), at(2, .5), at(3, .5), inward(0, -1.2), inward(1, 0), sideOf(2, 6.4), ic[3].clone().setY(3.6), new THREE.Vector3(5, GARDEN, 0.2), new THREE.Vector3(-1, GARDEN, -5.8), light.helix.out(0).applyAxisAngle(Y, 2.3).multiplyScalar(4.25).add(tc[1]).setY(TOP), tc[3].clone().add(tc[0]).multiplyScalar(.5)].map((p) => ({ p }));
  const M = new THREE.Matrix4(), TURN = new THREE.Matrix4(), X = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), Z = new THREE.Vector3(), U = new THREE.Vector3();

  /** Lay every moving block where the solver wants it. */
  /** How high every piece was last, and how far it still is from where it belongs. The loose ends of the stair lie four flights apart: a piece that goes from the one to the other glides there. */
  const last = new Float32Array(80).fill(NaN), lag = new Float32Array(80), from = new Float32Array(80), gone = new Float32Array(80); let settled = true; const GLIDE = 2.4;
  const glide = (i: number, y: number, dt: number) => { const d = y - last[i]; last[i] = y; if (settled || Number.isNaN(d)) from[i] = 0; else if (Math.abs(d) > ring.high / 2) { from[i] = lag[i] - d; gone[i] = 0; } gone[i] += dt; lag[i] = from[i] * (1 - THREE.MathUtils.smootherstep(gone[i], 0, GLIDE)) * (1 - ring.closure); return lag[i]; };
  const lay = (dt = 0) => {
    const lo = ring.seam - 4; let ti = 0, ri = 0, bi = 0;
    for (let e = 0; e < 4; e++) for (let i = 0; i < N; i++) {
      let s0 = stepS(e, i); s0 += Math.ceil((lo - s0 - TREAD / SIDE * .5) / 4) * 4; const s1 = s0 + TREAD / SIDE, k = ring.size(s0 + .5 * TREAD / SIDE); ring.at(s0 + 1e-6, p0); ring.at(s1 - 1e-6, p1); const len = Math.hypot(p1.x - p0.x, p1.z - p0.z), up = glide(e * N + i, p0.y, dt); p0.y += up; p1.y += up;
      X.copy(DIR[e]).multiplyScalar(len).setY(-ring.leans); Z.copy(OUT[e]).multiplyScalar(-k); U.set(0, k, 0); M.makeBasis(X, U, Z).setPosition(p0.x, p0.y + ring.rise + ring.leans / 2, p0.z); treads.setMatrixAt(ti++, M);
      X.y = p1.y - p0.y; const cutA = i < SHORT && e !== LEAVES, cutB = N - 1 - i < SHORT && (e + 1) % 4 !== LEAVES; for (const v of [1, -1]) { if (v < 0 && (cutA || cutB)) { const part = Math.max(0, 1 - Math.max(0, SHORT - (cutA ? i : N - 1 - i))); if (cutA) p0.addScaledVector(X, 1 - part); X.multiplyScalar(part); if (!part) { M.makeScale(0, 0, 0); rails.setMatrixAt(ri++, M); continue; } } M.makeBasis(X, U, Z).setPosition(p0.x + OUT[e].x * v * (W / 2 - .16) * k, p0.y + ring.rise * .6, p0.z + OUT[e].z * v * (W / 2 - .16) * k); rails.setMatrixAt(ri++, M); }
    }
    for (let e = 0; e < 4; e++) for (let i = 0; i < BAY; i++) { const a = stepS(e, i * N / BAY), ds = N * TREAD / BAY / SIDE, s0 = a + Math.ceil((lo - a - ds * .5) / 4) * 4, k = ring.size(s0 + ds / 2); ring.at(s0 + 1e-6, p0); ring.at(s0 + ds - 1e-6, p1); { const up = glide(4 * N + e * BAY + i, p0.y, dt); p0.y += up; p1.y += up; } X.copy(DIR[e]).multiplyScalar(Math.hypot(p1.x - p0.x, p1.z - p0.z) / bw); X.y = (p1.y - p0.y) / bw; Z.copy(OUT[e]).multiplyScalar(-k); U.set(0, k, 0); M.makeBasis(X, U, Z).setPosition(p0.x, p0.y + .02, p0.z); bays.setMatrixAt(bi++, M); }
    const ups = [0, 1, 2, 3].map((e) => glide(4 * N + 4 * BAY + e, ring.at(nearCover(e), p0).y, dt));   // a corner tower, with the winding stair that hangs from it and the bridge that leads to it
    for (let e = 0; e < 4; e++) { const s = nearCover(e), k = ring.size(s); ring.at(s, p0); p0.y += ups[e]; M.makeScale(k, k, k).setPosition(p0); posts.setMatrixAt(e, M); }
    for (let i = 0; i < 3; i++) { const e = WINDS[i]; ring.at(nearCover(e), p0).sub(CORNER[e]); p0.y += ups[e]; const D = -GARDEN; M.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(p0.x / D, 1 + p0.y / D, p0.z / D), new THREE.Vector3(0, 0, 1)).setPosition(p0.add(hc[e])); winds.setMatrixAt(i, M.multiply(TURN.makeRotationY(-e * Math.PI / 2))); }
    let pi = 0, qi = 0; for (let e = 0; e < 4; e++) for (let i = 0; i < PL; i++) { const t = (i + .5) / PL; bridgeP(e, t, 0, p0, ups[e]); bridgeP(e, t + .02, 0, p1, ups[e]); Z.copy(p1).sub(p0).normalize(); X.crossVectors(Y, Z).normalize(); U.crossVectors(Z, X); M.makeBasis(X, U, Z).setPosition(p0); planks.setMatrixAt(pi++, M); bridgeP(e, i / PL, 0, p0, ups[e]); Z.copy(bridgeP(e, (i + 1) / PL, 0, p1, ups[e])).sub(p0); p0.lerp(p1, .5); for (const v of [-.8, .8]) { M.makeBasis(X, Y, Z).setPosition(p0.x + X.x * v, p0.y, p0.z + X.z * v); ropes.setMatrixAt(qi++, M); } }   // from the end of one length to the end of the next, however steep it hangs
    for (const m of [treads, rails, bays, posts, planks, ropes, winds]) m.instanceMatrix.needsUpdate = true; settled = false;
  };

  // ---- a walk past everything, for tools/play.mjs -------------------------------------------------
  const onRing = () => place.on === 'flight' ? place.s : place.on === 'landing' ? place.base : null;
  /** Up (1) or down (-1) the stair, keeping to the middle of it. */
  const along = (dir: 1 | -1) => { if (place.on === 'flight') { const e = mod(Math.floor(place.s), 4); return DIR[e].clone().multiplyScalar(dir).addScaledVector(OUT[e], -place.v * .4).normalize(); } const b = place.on === 'landing' ? place : { base: 0, q: new THREE.Vector3() }, e = mod(b.base - (dir < 0 ? 1 : 0), 4); return DIR[e].clone().multiplyScalar(dir).addScaledVector(OUT[e], -b.q.dot(OUT[e]) * 1.5).normalize(); };
  const flights = (dir: 1 | -1, n: number): Leg => { let from: number | null = null; return () => { const s = onRing(); if (s === null) return null; from ??= s; return Math.abs(s - from) >= n ? null : { wish: along(dir) }; }; };
  const toCorner = (e: number, dir: 1 | -1): Leg => () => { if (place.on === 'landing' && mod(place.base, 4) === e) return place.q.length() < .3 ? null : { wish: place.q.clone().negate().normalize() }; return { wish: along(dir) }; };
  const cross = (e: number, out: 1 | -1, done: Place['on']): Leg => () => { if (place.on === done) return null; const n = CORNER[e].clone().normalize(), sd = side(e), v = place.on === 'bridge' ? place.v : place.on === 'landing' ? place.q.dot(sd) : 0; return { wish: n.multiplyScalar(out).addScaledVector(sd, -v).normalize() }; };
  const windDown = (e: number): Leg => () => place.on === 'ground' ? null : { wish: place.on === 'helix' ? helixAt(e).along() : CORNER[e].clone().setY(0).negate().normalize() };
  /** Through one door of the lighthouse and out of the other. */
  const through = (dir: 1 | -1): Leg => { let was = false; return (gm) => { const h = light.helix, k = gm.walker.pos, out = h.out(0); if (place.on !== 'tower') { if (was) return null; const d = tc[1].clone().addScaledVector(out, 3).sub(k).setY(0); return { wish: d.normalize() }; } was = true; const end = dir > 0 ? h.s.end - h.phi : h.phi; return { wish: end < .3 ? out : h.along().multiplyScalar(dir) }; }; };
  const withBall: Leg = (gm) => { if (gm.got('ball')) return null; const s = onRing(); if (s === null) return null; const d = mod(ballS - s + 2, 4) - 2; return Math.abs(d) * SIDE < 2.2 ? {} : { wish: along(d > 0 ? 1 : -1) }; };
  const turnIt: Leg = (gm, dt) => gm.got('turn') ? null : gm.orbit.overview < .95 || gm.orbit.pitch < .75 ? { zoom: dt * 1.2, pitch: dt * .4 } : { yaw: dt * .8 };
  const garden = (x: number, z: number) => new THREE.Vector3(x, GARDEN, z), bridge = (e: number) => bridgeA[e].clone().addScaledVector(CORNER[e].clone().normalize(), .5);
  /** Points round the middle of terrace e from one bearing to another, clear of whatever stands there. */
  const round = (e: number, from: THREE.Vector3, to: THREE.Vector3, r = [4.35, 4.5, 3.1, 2.3][e]): THREE.Vector3[] => { const c = tc[e], a = Math.atan2(from.z - c.z, from.x - c.x), d = Math.atan2(to.z - c.z, to.x - c.x), w = Math.atan2(Math.sin(d - a), Math.cos(d - a)), k = Math.max(1, Math.ceil(Math.abs(w) / .5)); return Array.from({ length: k + 1 }, (_, i) => { const q = a + w * i / k; return new THREE.Vector3(c.x + Math.cos(q) * r, 0, c.z + Math.sin(q) * r); }); };
  const mouth = (e: number) => tc[e].clone().addScaledVector(tc[e].clone().normalize(), pad + 1), O = new THREE.Vector3();
  const isle = (e: number, from: THREE.Vector3, to: THREE.Vector3, stops: Leg[]): Leg[] => [...round(e, from, mouth(e)), mouth(e), inward(e, ir + .5), ...stops, inward(e, ir + .5), mouth(e), ...round(e, mouth(e), to)];
  const route: Leg[] = [
    bridge(2), cross(2, -1, 'landing'), flights(1, 4.3), withBall, toCorner(1, -1), cross(1, 1, 'ground'),
    ...round(1, O, tc[1].clone().add(light.helix.out(0))), through(1), ...[.4, .9, 1.4, 1.9, 2.3, 1.9, 1.4, .9, .4, 0].map((a) => light.helix.out(0).applyAxisAngle(Y, a).multiplyScalar(4.3).add(tc[1]).setY(TOP)), through(-1), ...isle(1, tc[2], tc[2], [tesserae[5].p]), galleries[1].m,
    ...isle(2, tc[1], O, [...[Math.PI, 2.2, 1.57].map((a) => { const n = ic[2].clone().normalize(), r = 6.4; return ic[2].clone().add(new THREE.Vector3(n.x * Math.cos(a) * r - n.z * Math.sin(a) * r, 0, n.z * Math.cos(a) * r + n.x * Math.sin(a) * r)); }), inward(2, 6.4)]),
    bridge(2), cross(2, -1, 'landing'), toCorner(1, -1), toCorner(0, -1), cross(0, 1, 'ground'),
    ...isle(0, O, tc[3], [tesserae[4].p]), tesserae[11].p, ...isle(3, tc[0], O, [inward(3, 5.2), tesserae[7].p, inward(3, 5.2)]), bridge(3), cross(3, -1, 'landing'), toCorner(0, 1), toCorner(0, 1), cross(0, -1, 'helix'), windDown(0),
    garden(-3.4, -.8), garden(-2.45, -2.45), garden(-1.2, -3.6), tesserae[9].p, garden(1.4, -4.2), garden(3.6, -1.4), tesserae[8].p, garden(4.5, 1.6), (gm) => place.on === 'landing' && !rising ? null : place.on === 'ground' && !rising ? { wish: lift.clone().sub(gm.walker.pos).setY(0).normalize() } : {}, turnIt,
  ];

  /** Speed along the stair, upwards. */
  const k0 = (gm: Game) => place.on === 'flight' ? gm.walker.vel.dot(DIR[mod(Math.floor(place.s), 4)]) : place.on === 'landing' ? Math.max(...[0, 3].map((i) => Math.abs(gm.walker.vel.dot(DIR[mod((place as { base: number }).base + i, 4)])))) * Math.sign(gm.walker.vel.dot(DIR[mod(place.base, 4)]) + gm.walker.vel.dot(DIR[mod(place.base + 3, 4)])) : 0;
  /** Counts flights over the covering line. Coming back onto the stair elsewhere it goes on from the nearest place it could be, so a side bridge, a rest or a few steps back cost nothing, and flights nobody walked are not counted. */
  const laps = (gm: Game) => {
    const s = onRing(); if (s === null) { lastS = null; return; } const step = lastS === null ? mod(s - lap + 2, 4) - 2 : s - lastS; lap += step; if (lastS === null) { const by = Math.max(0, lap - high) + Math.min(0, lap - low); low += by; high += by; } lastS = s; low = Math.min(low, lap); high = Math.max(high, lap);
    const from = cameFrom < 0 ? 0 : mod(s - cameFrom + 2, 4) - 2, next = mod(cameFrom + Math.sign(from), 4); if (from && byLevel.has(pair(cameFrom, next))) gm.measure('level', .4 + .6 * Math.min(1, Math.abs(from)));   // up or down to where the level led as well
    const part = (high - low) / 4; if (part > .15 && (high - lap < .7 || lap - low < .7)) gm.measure('up', part); if (part > .985) { if (!gm.got('up')) showLap(gm); gm.wonder('up'); low = high = lap; }
  };
  /** A jump on the parts that carry the walker themselves. */
  const leap = (gm: Game, jump: boolean, dt: number) => { const k = gm.walker; k.up.copy(Y); if (jump && !hop) { hopV = k.jumpSpeed; hop = 1e-4; } if (hop) { hopV -= k.gravity * dt; hop = Math.max(0, hop + hopV * dt); } k.grounded = !hop; k.vy = hop ? hopV : 0; };
  /** Up with the leaves: round and round, slowly at first, over the rail and onto the landing. */
  const ride = (gm: Game, dt: number) => {
    const k = gm.walker, was = rising, top = GARDEN + 12.5; if (was < 1e-5) swing = Math.atan2(k.pos.z - lift.z, k.pos.x - lift.x); rising += dt / 4.2; const t = Math.min(1, rising), y0 = k.pos.y, e = THREE.MathUtils.smoothstep(t, .66, .96), r = Math.max(.55, Math.hypot(k.pos.x - lift.x, k.pos.z - lift.z) - dt * .8); swing += dt * 2.3 * (1 - e);
    const h = GARDEN + (top - GARDEN) * t * t * (3 - 2 * t) - 2 * THREE.MathUtils.smoothstep(t, .86, 1), end = CORNER[LEAVES], x = lift.x + Math.cos(swing) * r, z = lift.z + Math.sin(swing) * r, was2 = k.pos.clone(); k.pos.set(x + (end.x * .96 - x) * e, Math.max(k.pos.y, Math.min(h, k.pos.y + 6 * dt)), z + (end.z * .96 - z) * e); if (t > .86) k.pos.y = Math.min(k.pos.y, h);
    k.vel.copy(k.pos).sub(was2).divideScalar(Math.max(dt, 1e-4)).setY(0); k.vy = (k.pos.y - y0) / Math.max(dt, 1e-4); k.grounded = false; k.speed = 0; k.up.copy(Y); if (k.vel.lengthSq() > .1) k.fwd.lerp(k.vel.clone().normalize(), 1 - Math.exp(-dt * 4)).setY(0).normalize();
    if (Math.floor(was * 9) !== Math.floor(t * 9)) gm.emit('chime', { note: Math.floor(t * 9), far: false, level: .35 }); if (t > .55) gm.wonder('leaves'); anchor += (mod(LEAVES - anchor + 2, 4) - 2) * Math.min(1, dt * 6);
    if (t >= 1) { rising = 0; k.grounded = true; k.vy = 0; enterLanding(LEAVES, k.pos.clone().sub(end)); }
  };

  anchor = ring.nearest(start.p);   // or it would still be on its way there while the eye comes down
  const world: World = {
    key: 'stair', slides: () => place.on !== 'ground', name: 'The Stair That Never Arrives', shader: ws, scene, collider, eye, footing: { mode: 'fixed', edge: 'hold' }, wonders, tesserae, lamps, route,
    look: { ...LOOK, sunDir: [-.62, .4, .42], sunColor: '#ffbe7a', sunPower: 2.7, skyAmb: '#7f9be0', midAmb: '#b08aa0', lowAmb: '#a8654c', ambPower: .46, zenith: '#1f5aa6', horizon: '#ffb67a', nadir: '#e9a98c', skyPower: 1.05, cloud: [.52, .22, 1, 1.05], cloudTint: '#ffd9bd', fogColor: '#f3bd9a', fog: [.0032, .012, -10, .16], mist: [.14, -36, .16, .0062], mistColor: '#ffe6d6', shafts: .55, exposure: .86, contrast: 1.06, saturation: 1.1, shadowTint: '#dfe0fb', highTint: '#fff4e4', bloom: .3, hatch: .62, outline: .5, vignette: .42, aoTint: '#3a1f33', aoRadius: 1.8 },
    cam: { ...CAM, start: 7.5, max: 105, focus: new THREE.Vector3(0, -2, 0), focusFrom: 14, focusTo: 52, minPitch: -.35 },
    spawn: start, gate,
    tile: [[-1, -.5], [-.35, -.62], [0, -1], [.35, -.62], [1, -.5], [.72, 0], [1, .5], [.35, .38], [0, 0.02], [-.35, .38], [-1, .5], [-.72, 0]], tileColor: '#e2703a',

    leads: (gm) => ({ tower: light.at.clone().addScaledVector(light.helix.out(0), 4.1), leaves: gm.walker.pos.y < GARDEN / 2 ? lift : null }),
    again(gm: Game) { if (hop) hopV = gm.walker.jumpSpeed; else gm.walker.vy = gm.walker.jumpSpeed; },
    move(gm: Game, wish, run, jump, dt) {
      const k = gm.walker, eye = gm.orbit.cam.position; gm.orbit.about = null; k.vel.lerp(wish.clone().multiplyScalar(run ? k.runSpeed : k.walkSpeed), 1 - Math.exp(-dt * 11));
      if (rising) { ride(gm, dt); return; }
      if (place.on === 'ground') {
        hop = 0; k.step(collider, wish, run, jump, dt);
        if (k.grounded && Math.abs(k.pos.y - 1.35) < .12) for (const [c, q] of rims) { const d = Math.hypot(k.pos.x - c.x, k.pos.z - c.z); if (Math.abs(d - q) < .45) { k.pos.x += (c.x - k.pos.x) / d * dt * 4; k.pos.z += (c.z - k.pos.z) / d * dt * 4; } }   // nobody stays standing on a railing: they slide off it, inwards
        if (k.pos.y > -3) for (let e = 0; e < 4; e++) {
          const n = CORNER[e].clone().normalize(), sd = side(e), rel = k.pos.clone().sub(bridgeA[e]), l = k.pos.clone().sub(CORNER[e]);
          if (rel.dot(n) < .2 && rel.dot(n) > -1.2 && Math.abs(rel.dot(sd)) < .95 && wish.dot(n) < 0) { anchor = e; place = { on: 'bridge', e, t: .985, v: rel.dot(sd) }; break; }
          if (Math.max(Math.abs(l.x), Math.abs(l.z)) < W / 2 - .1 && k.pos.y > -.5) { enterLanding(e, l); break; }
        }
        if (place.on !== 'ground') return;
        if (k.pos.y < -2 && Math.hypot(k.pos.x - lift.x, k.pos.z - lift.z) < LIFT - .15) { rising = 1e-6; gm.emit('flutter', { count: 3 }); return; }
        const i = helices.findIndex((h) => h.catches(k.pos, wish)); if (i >= 0) place = { on: 'helix', e: WINDS[i] }; else if (light.enters(k.pos, wish)) place = { on: 'tower' };
        const t = Math.abs(k.pos.y) < .5 ? tc.findIndex((c) => Math.hypot(k.pos.x - c.x, k.pos.z - c.z) < pad + .2) : -1; if (t >= 0 && walked[walked.length - 1] !== t) { for (const w of walked) if (w !== t) byLevel.add(pair(w, t)); walked.push(t); joined(gm); }
        if (Math.abs(k.pos.y) < .5) for (const p of byStair) for (const [a, b] of [[p >> 2, p & 3], [p & 3, p >> 2]]) if (!byLevel.has(p) && walked.includes(a)) { const L = tc[a].distanceTo(tc[b]), part = 1 - (Math.hypot(k.pos.x - tc[b].x, k.pos.z - tc[b].z) - pad) / (L - 2 * pad); if (part > .06) gm.measure('level', .4 + .6 * Math.min(1, part)); }   // back on the level to where the stair was entered
        return;
      }
      if (wish.lengthSq() > .01) k.fwd.lerp(wish, 1 - Math.exp(-dt * 12)).setY(0).normalize();
      leap(gm, jump, dt);
      if (place.on === 'tower') { const out = light.walk(gm, wish, dt); if (out) { place = { on: 'ground' }; if (out.across) gm.wonder('tower'); } k.pos.y += hop; return; }
      if (place.on === 'helix') { const h = helixAt(place.e), out = h.walk(k, wish, dt); h.at(h.phi, h.r, k.pos); if (h.r > HR) { const c = CORNER[place.e], a = (k.pos.x - c.x) * DIR[place.e].x + (k.pos.z - c.z) * DIR[place.e].z, b = -(k.pos.x - c.x) * OUT[place.e].x - (k.pos.z - c.z) * OUT[place.e].z, ss = THREE.MathUtils.smoothstep; k.pos.y += ring.rise * ss(a, W / 2 - .1, W / 2 + .1) * (1 - ss(b, W / 2 - .1, W / 2 + .1)); } anchor += (mod(place.e - anchor + 2, 4) - 2) * Math.min(1, dt * 6); if (out === 'top') enterLanding(place.e, k.pos.clone().sub(CORNER[place.e])); else if (out) place = { on: 'ground' }; else k.pos.y += hop; return; }
      spin += ((wish.lengthSq() > .1 && pushed.lengthSq() > .1 ? Math.atan2(pushed.x * wish.z - pushed.z * wish.x, pushed.dot(wish)) / dt : 0) - spin) * (1 - Math.exp(-dt * 12)); pushed.copy(wish);
      stood = place.on === 'landing' ? stood + dt : place.on === 'flight' ? 0 : 9; if (place.on !== 'landing') meant = 0; const lim = W / 2 - .42; if (place.on !== 'landing') knock = 0; if (stood > 1.3) passing = false; if (bent && (wish.dot(bent) < .8 || place.on === 'bridge' || place.on === 'landing' && wish.dot(bent) < .96 && !heads(mod(place.base, 4), place.q, wish))) bent = null;   // whoever turns away from it is let go at once
      if (place.on === 'flight') {
        const f = Math.floor(place.s), e = mod(f, 4); place.s += along2(k, wish, DIR[e], OUT[e], place.v, lim) * dt / SIDE * ring.pace(e); place.v = between(place.v, k.vel.dot(OUT[e]) * dt, lim, dt); const u = (place.s - f) * SIDE;
        // beside the mouth of a winding stair there is no balustrade: whoever turns to it from the first steps is led round the corner to it
        const c = u < SIDE / 2 ? f : f + 1, off = u < SIDE / 2 ? u : u - SIDE, by = Math.abs(off) - W / 2; if (by > 3) passing = true; else if (k.speed < .2 && wish.lengthSq() < .01) passing = false; turning = !passing && by < SHORT * TREAD + .2 && (!!bent || wish.dot(OUT[e]) < -.6 && heads(mod(c, 4), DIR[e].clone().multiplyScalar(off).addScaledVector(OUT[e], place.v), wish)) ? turning + dt : 0;
        if (turning > .15) { bent ??= wish.clone(); place.s -= Math.sign(off) * Math.max(0, Math.hypot(k.vel.x, k.vel.z) + k.vel.dot(DIR[e]) * Math.sign(off)) * dt / SIDE; if (by < .04) { stood = 9; place = { on: 'landing', base: c, q: DIR[e].clone().multiplyScalar(Math.sign(off) * (W / 2 - .01)).addScaledVector(OUT[e], place.v) }; } }
        else if (u < W / 2) place = { on: 'landing', base: f, q: DIR[e].clone().multiplyScalar(u).addScaledVector(OUT[e], place.v) };
        else if (u > SIDE - W / 2) place = { on: 'landing', base: f + 1, q: DIR[e].clone().multiplyScalar(u - SIDE).addScaledVector(OUT[e], place.v) };
      } else if (place.on === 'landing') {
        const e = mod(place.base, 4), pe = mod(e + 3, 4), n = CORNER[e].clone().normalize(), sd = side(e), before = place.q.clone(), sp = Math.hypot(k.vel.x, k.vel.z);
        // whoever means the winding stair is led into the middle of its mouth
        const aim = -wish.dot(n); meant = aim > .94 ? meant + dt : aim > .82 ? meant : 0; const still = Math.abs(spin) < .5; if (!bent && still && stood > 1.3 && heads(e, place.q, wish)) bent = wish.clone(); const down = still && (!!bent || aim > .82 && heads(e, place.q, wish) && (stood > 1.5 || meant > .3)); if (!down) knock = 0; if (down && place.q.dot(n) < -.5) { const s = place.q.dot(sd); place.q.addScaledVector(sd, -Math.sign(s) * Math.min(Math.abs(s), sp * .8 * dt)); }
        const q = place.q.addScaledVector(k.vel, dt), an = q.dot(DIR[e]), ap = -q.dot(DIR[pe]);
        if (q.dot(n) > W * .5 - .1 && Math.abs(q.dot(sd)) < .85) place = { on: 'bridge', e, t: .015, v: q.dot(sd) };
        else if (down && q.dot(n) < -W * .47 && Math.abs(q.dot(sd)) < .7 && (knock += dt) > .15) {   // only who means it: cutting the corner on the way up is not going down to the garden
            knock = 0; bent = null; place = { on: 'helix', e }; anchor = e; ring.solve(anchor, eye); k.pos.copy(CORNER[e]).add(q).setY(0); helixAt(e).board(k.pos, 0); return; }
        else if (!down && an > W / 2 && Math.abs(q.dot(OUT[e])) < lim + .25) place = { on: 'flight', s: place.base + (an + 1e-3) / SIDE, v: q.dot(OUT[e]) };
        else if (!down && ap > W / 2 && Math.abs(q.dot(OUT[pe])) < lim + .25) place = { on: 'flight', s: place.base - (ap + 1e-3) / SIDE, v: q.dot(OUT[pe]) };
        else { const m = W / 2 - .3, wide = lim + .25, inner = e === LEAVES ? wide : lim + .1, open = (across: number) => across < inner && across > -wide ? W / 2 + .1 : m;   // rails close every side that no flight leaves from. A flight is as wide as the landing, or somebody right on the outer edge stands before the end of a railing for good. In the inner corner a winding stair begins between the two flights
          const mouth = e !== LEAVES ? 0 : before.dot(DIR[e]) > m ? 1 : -before.dot(DIR[pe]) > m ? -1 : 0;   // who is already between the ends of two railings does not drift out of there again
          const within = () => { let a = q.dot(DIR[e]), b = -q.dot(DIR[pe]); if (mouth > 0) b = Math.min(b, inner - .01); if (mouth < 0) a = Math.min(a, inner - .01); const to = open(b), on = open(a); a = Math.max(-m, Math.min(to, a)); b = Math.max(-m, Math.min(on, b)); q.set(0, 0, 0).addScaledVector(DIR[e], a).addScaledVector(DIR[pe], -b); }; within();
          // between two railings somebody is led to the way out that lies closest to where they are pushing
          if (wish.lengthSq() > .1 && q.distanceTo(before) < .3 * sp * dt && sp > .3) { const outs = [DIR[e].clone().multiplyScalar(W / 2 + .3), DIR[pe].clone().multiplyScalar(-W / 2 - .3), n.clone().multiplyScalar(W / 2 + .2), ...(down && wish.dot(n) < -.93 ? [n.clone().multiplyScalar(-W / 2 - .2)] : [])], to = outs.sort((a, b) => b.clone().normalize().dot(wish) - a.clone().normalize().dot(wish))[0].sub(q); if (to.lengthSq() > .01) { q.addScaledVector(to.normalize(), .5 * sp * dt); within(); } } }
      } else if (place.on === 'bridge') {
        const n = CORNER[place.e].clone().normalize(), L = bridgeA[place.e].distanceTo(cornerOut(place.e)); place.t += along2(k, wish, n, side(place.e), place.v, .6) * dt / L; place.v = between(place.v, k.vel.dot(side(place.e)) * dt, .6, dt);
        if (place.t > .995) { const e = place.e, v = place.v; place = { on: 'ground' }; anchor = e; ring.solve(anchor, eye); k.pos.copy(bridgeA[e]).addScaledVector(n, .25).addScaledVector(side(e), v).setY(.02); if (cameFrom >= 0 && cameFrom !== e) byStair.add(pair(cameFrom, e)); walked = [e]; joined(gm); return; }
        if (place.t < .005) { const e = place.e; enterLanding(e, n.clone().multiplyScalar(W * .5 - .3).addScaledVector(side(e), place.v)); }
      }
      // the ring slides and sinks under the walker; feet and cloth ride along with it
      const next = place.on === 'flight' ? place.s : place.on === 'landing' ? place.base : place.on === 'bridge' ? place.e : anchor, refS = next + Math.round((anchor - next) / 4) * 4; ring.at(refS, p0); const was = p0.clone();
      if (Math.abs(next - anchor) < 2) { anchor = next; ring.solve(anchor, eye); ring.at(next, p1); } else { anchor = next; ring.solve(anchor, eye); p1.copy(was); }
      const carry = p1.sub(was); if (carry.lengthSq() > 1e-12 && carry.length() < 1) gm.avatar.transform(new THREE.Matrix4().makeTranslation(carry.x, carry.y, carry.z));
      if (place.on === 'flight') ringP(place.s, place.v, k.pos); else if (place.on === 'landing') k.pos.copy(ring.at(place.base)).addScaledVector(place.q, ring.size(place.base)); else if (place.on === 'bridge') bridgeP(place.e, place.t, place.v, k.pos);
      // the ring may shift a long way under them, in one step even where its ends meet, and nobody sees it as long as the eye does not go along
      { const on = place.on === 'bridge' ? 1 - place.t : 1; gm.orbit.about = k.pos.clone().addScaledVector(ring.rest(anchor, p0).sub(ring.at(anchor, p1)), on); }
      k.pos.y += hop;
      k.speed = Math.hypot(k.vel.x, k.vel.z); if (wish.lengthSq() < .01 && k.speed < .15) k.speed = 0; k.travelled += k.speed * dt;
    },

    placed(gm: Game) { settled = true; place = { on: 'ground' }; rising = hop = hopV = 0; light.leave(); lastS = null; cameFrom = -1; walked = []; anchor = ring.nearest(gm.walker.pos); },

    sound(gm: Game) { const p = gm.walker.pos, low = THREE.MathUtils.smoothstep(-p.y, 1.5, 8), pool = 1 - THREE.MathUtils.smoothstep(Math.hypot(p.x - ic[2].x, p.z - ic[2].z), 4, 15); return { wind: 1 - .7 * low, leaves: .35 + .65 * low, birds: .45 + .55 * low, bells: 1 - .5 * low, water: pool }; },
    step: (gm: Game) => pond.holds(gm.walker) ? 'wet' : gm.walker.pos.y < GARDEN + .3 ? 'grass' : 'stone',
    update(gm: Game, dt) {
      uniforms.uFog.value.x = .0032 * (1 - .72 * gm.orbit.overview);   // the whole place stays crisp from far off
      const eye = gm.orbit.cam.position; if (place.on === 'ground') { const want = ring.nearest(gm.walker.pos); let d = mod(want - anchor + 2, 4) - 2; anchor += d * Math.min(1, dt * 5); }
      ring.free += ((place.on === 'helix' || place.on === 'tower' || rising ? 0 : 1) - ring.free) * (1 - Math.exp(-dt * 3)); ring.solve(anchor, eye); lay(dt); wicks.forEach((w, i) => w.update(gm, footing, homes[i], 3.6, dt)); flock.update(gm, dt); sitters.update(gm, dt); giant.update(gm, dt); arches.update(gm, dt); const seen = gm.finished('stair'); pond.update(gm.walker, dt); light.update(gm, dt, seen); pavement.update(gm, dt, seen); paper.update(gm, dt); laps(gm); tapes.forEach((q, i) => { if (q.lies) { q.move(ways2[i]()); q.update(dt); } });
      // overview: a full orbit while the picture stays closed
      const ang = Math.atan2(eye.x, eye.z), da = Math.atan2(Math.sin(ang - lastAng), Math.cos(ang - lastAng)); lastAng = ang;
      if (gm.orbit.overview > .4 && ring.closure > .7) { turned += da; const part = Math.abs(turned) / (Math.PI * 1.75); if (part > .1) gm.measure('turn', part); if (part >= 1 && !gm.got('turn')) { ways2 = [wholeLap]; tapes[0].lay(wholeLap(), 1, 11); gm.wonder('turn', new THREE.Vector3(0, 0, 0)); } }   // it waits where it was left
      // the ball always rolls down, whichever way that is
      const mine = onRing(), ahead = mine === null ? 9 : (mod(mine - ballS + 2, 4) - 2) * SIDE, pace = mine === null ? 0 : -k0(gm), near = mine !== null && Math.abs(ahead) < 6.5;   // metres the ball is further down than the walker
      const want = !near ? .085 : (pace > .4 ? THREE.MathUtils.clamp(pace + (1.7 - ahead) * 1.4, .5, 7.4) : pace < -.4 ? .7 : Math.abs(ahead) < 3 ? .12 : 1.1) / SIDE; ballV += (want - ballV) * (1 - Math.exp(-dt * 3)); ballS -= dt * ballV * (1 + .25 * Math.sin(gm.time * 3)); const lo = ring.seam - 4; const bs = lo + mod(ballS - lo, 4); ring.at(bs, p0); const e = mod(Math.floor(bs), 4), c = climbed(bs), u = (bs - Math.floor(bs)) * SIDE, onStep = u > W / 2 && u < SIDE - W / 2, fr = c - Math.floor(c);
      const kz = ring.size(bs); p0.addScaledVector(OUT[e], -.62 * kz); const drop = onStep ? (1 - fr) * ring.rise : 0, hop = onStep ? Math.abs(Math.sin(fr * Math.PI)) * (.05 + .13 * Math.min(1, joy.value)) : 0; ball.position.set(p0.x, p0.y + drop + hop + .26 * kz, p0.z); ballSpin += dt * ballV * SIDE / .26; ball.quaternion.setFromAxisAngle(new THREE.Vector3().crossVectors(Y, DIR[e]).negate(), ballSpin); ball.scale.setScalar(kz);
      const far = ball.position.distanceTo(gm.walker.pos); if (near && gm.sees(ball.position)) { company = Math.min(5, company + dt); gm.measure('ball', company / 5); if (company >= 5) gm.wonder('ball', ball.position); }
      joy.value += ((near ? .35 + company * .28 : 0) - joy.value) * (1 - Math.exp(-dt * 2)); if (Math.floor(c) !== ballStep) { ballStep = Math.floor(c); if (far < 16 && onStep) endlessNote(gm, ballStep, (near ? .3 : .16) * Math.exp(-far / 9)); }
      for (let i = 0; i < 4; i++) { tesserae[i].p.copy(ringP(nearestDrawn(i + .5), 0)); }
      (world as any).debug = { ring, wicks, pond, light, helices, lift, company, lap: [low, lap, high], byStair, byLevel, giant, sitters, isles: ic, place, anchor, seam: ring.seam, gap: ring.gap(eye), closure: ring.closure, ball: ball.position };
    },
    camera(gm, dt) { const c = gm.orbit;
      if (gm.walker.pos.y < -3 && !rising && c.dist > 8 && c.overview < .5 && c.idle > .3) { const t = c.target, w = Math.min(...[[t.x, -c.dir.x], [t.z, -c.dir.z]].map(([p, d]) => (well - .3 - p * Math.sign(d)) / Math.max(1e-3, Math.abs(d)))), min = Math.min(1.35, Math.atan2(1.4 - t.y, Math.max(1, w))); if (Math.cos(c.pitch) * c.dist > w && c.pitch < min) c.pitch += (min - c.pitch) * (1 - Math.exp(-dt * 3)); }   // somebody in the garden is seen from over the wall, not through the house
      if (place.on === 'helix') helixAt(place.e).view(c, dt); else { light.view(gm, dt); bellRoom(c, gm.walker, dt); } if (c.overview > .2) { const min = .72 * c.overview; if (c.pitch < min) c.pitch += (min - c.pitch) * (1 - Math.exp(-dt * 4)); } },
  };
  const nearestDrawn = (s: number) => { const lo = ring.seam - 4; return lo + mod(s - lo, 4); };
  lay();
  return world;
}
