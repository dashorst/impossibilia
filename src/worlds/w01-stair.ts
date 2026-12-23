import { U as uniforms } from '../engine/uniforms';
import * as THREE from 'three';
import { castGround, Foldwings, Wickstilt } from '../creatures/creatures';
import { Houseback } from '../creatures/houseback';
import { Sitters } from '../creatures/sitters';
import { ArchBells, dress, potted, rillWater, type Way } from './stair/ways';
import { Collider } from '../engine/collider';
import { drift, grass, leafMaterial } from '../engine/flora';
import { Geo, pieces } from '../engine/geo';
import { archBay, bench, column, cornice, cypress, dome, flight, lantern, pot, railing, rock, tree, windowBay } from '../engine/kit';
import { inkMaterial, type WorldShader } from '../engine/material';
import { rng } from '../engine/noise';
import { waterDisc, waterMaterial } from '../engine/water';
import { CAM } from '../engine/orbit';
import { LOOK } from '../engine/pipeline';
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
 */
const N = 11, RISE = .2, TREAD = 1.2, W = 3.2, SIDE = N * TREAD + W, H = 4 * N * RISE, HALF = SIDE / 2, GARDEN = -10.5;
const DIR = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1)];
const OUT = [new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)];
const CORNER = [[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]].map(([x, z]) => new THREE.Vector3(x, 0, z));
const mod = (a: number, n: number) => ((a % n) + n) % n;
const Y = new THREE.Vector3(0, 1, 0);

/** Steps climbed at loop coordinate s, counted over the covering line (no wrap). */
const climbed = (s: number) => { const e = Math.floor(s), u = (s - e) * SIDE; return e * N + Math.min(N, Math.max(0, (u - W / 2) / TREAD)); };
/** s at the middle of a side offset: 0 is the centre of the landing at corner e. */
const stepS = (e: number, i: number) => e + (W / 2 + i * TREAD) / SIDE;

class Ring {
  anchor = 0; seam = 2; private k = 1; private ext = [0, 0, 0, 0]; private origin = new THREE.Vector3(); closure = 0;
  /** Static, unstretched position. */
  rest(s: number, out = new THREE.Vector3()) { const e = mod(Math.floor(s), 4), u = s - Math.floor(s); return out.copy(CORNER[e]).addScaledVector(DIR[e], u * SIDE); }
  /** Where loop coordinate s (covering line, near the anchor) is drawn. */
  at(s: number, out = new THREE.Vector3()) {
    out.copy(this.origin); let a = this.anchor; const up = s >= a;
    while (Math.abs(a - s) > 1e-9) { const e = up ? Math.floor(a + 1e-9) : Math.ceil(a - 1e-9) - 1, b = up ? Math.min(s, e + 1) : Math.max(s, e); out.addScaledVector(DIR[mod(e, 4)], (b - a) * SIDE + this.stretch(b, e) - this.stretch(a, e)); a = b; }
    out.y = (climbed(s) - climbed(this.anchor)) * RISE; return out;
  }
  /** Extra length gained along side e up to s. Landings keep their size, treads take it all. */
  private stretch(s: number, e: number) { const u = Math.min(1, Math.max(0, ((s - e) * SIDE - W / 2) / (SIDE - W))); return this.ext[mod(e, 4)] * u; }
  /** Loop travel per metre walked on side e: longer treads take longer to cross. */
  pace(e: number) { return N * TREAD / (N * TREAD + this.ext[e]); }
  size(s: number) { return Math.pow(this.k, (s - this.anchor) / 4); }
  solve(anchor: number, eye: THREE.Vector3) {
    this.anchor = anchor; this.rest(anchor, this.origin); this.ext = [0, 0, 0, 0]; this.k = 1;
    // hide the seam behind the tree as seen from the eye, but never near the walker
    const far = this.nearest(new THREE.Vector3(-eye.x, 0, -eye.z)); let d = mod(far - anchor, 4); d = Math.min(3, Math.max(1, d)); this.seam = anchor + d;
    const hi = this.seam, lo = hi - 4, yHi = (climbed(hi) - climbed(anchor)) * RISE, yLo = yHi - H, el = eye.y - yHi;
    this.closure = THREE.MathUtils.smoothstep(el, 9, 24); if (this.closure <= 0) return;
    for (let it = 0; it < 5; it++) {
      const k = (eye.y - yHi) / (eye.y - yLo), L = this.at(lo), U = this.at(hi), want = new THREE.Vector3(eye.x + k * (L.x - eye.x), 0, eye.z + k * (L.z - eye.z)), ex = (want.x - U.x) * this.closure, ez = (want.z - U.z) * this.closure;
      this.k = 1 + (k - 1) * this.closure; const lim = N * TREAD * .46, c = (v: number) => Math.max(-lim, Math.min(lim, v)); 
      this.ext[0] = c(this.ext[0] + ex / 2); this.ext[2] = c(this.ext[2] - ex / 2); this.ext[1] = c(this.ext[1] + ez / 2); this.ext[3] = c(this.ext[3] - ez / 2);
    }
  }
  /** Remaining distance on screen between the loose ends, in radians. Zero means the picture is closed. */
  gap(eye: THREE.Vector3) { const a = this.at(this.seam).sub(eye).normalize(), b = this.at(this.seam - 4).sub(eye).normalize(); return a.angleTo(b); }
  nearest(p: THREE.Vector3) { let best = 0, bd = 1e9; for (let e = 0; e < 4; e++) { const u = Math.min(SIDE, Math.max(0, (p.x - CORNER[e].x) * DIR[e].x + (p.z - CORNER[e].z) * DIR[e].z)), q = CORNER[e].clone().addScaledVector(DIR[e], u), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = e + Math.min(.9999, u / SIDE); } } return best; }
}

export function stairWorld(game: Game): World {
  const ws: WorldShader = {}, scene = new THREE.Scene(), R = rng(11), ring = new Ring();
  const STONE = '#cdb48c', PALE = '#e2d0ae', TERRA = '#bf5f3d', VERD = '#5b9187', DEEP = '#a98a68';
  const stone = inkMaterial(ws), leaf = leafMaterial(ws), foliage = inkMaterial(ws, { side: THREE.DoubleSide, translucency: .25 });
  const add = (g: Geo, m: THREE.Material = stone) => { const o = new THREE.Mesh(g.build(), m); scene.add(o); return o; };
  const spread = (g: Geo, m: THREE.Material = stone) => { for (const q of pieces(g.build(), 34)) scene.add(new THREE.Mesh(q, m)); };
  const inst = (g: Geo, n: number, m: THREE.Material = stone) => { const o = new THREE.InstancedMesh(g.build(), m, n); o.frustumCulled = false; scene.add(o); return o; };
  const col = new Geo(1);                                   // static collision
  const lamps: Lamp[] = []; const warm = (x: number, y: number, z: number, r = 7, k = 2.2) => lamps.push({ p: new THREE.Vector3(x, y, z), r, c: new THREE.Color('#ff9d4a').multiplyScalar(k), flicker: .18 });

  // ---- moving parts of the ring -------------------------------------------------------------
  const tread = new Geo(21); tread.paint({ color: STONE, vary: .05 }); tread.box(1.02, .5, W, .5, -.5, 0, .02); tread.with({ color: PALE }, () => tread.box(1.05, .06, W + .06, .48, -.06, 0, .02));
  tread.with({ vary: .16 }, () => { for (let i = 0; i < 7; i++) tread.with({ color: i % 2 ? '#2f7f86' : '#b9502f' }, () => tread.box(.03, RISE - .06, W / 7 - .02, -.012, -RISE, (i - 3) * W / 7, .004)); for (let i = 0; i < 5; i++) tread.with({ color: i % 2 ? '#d3bd97' : '#dcc9a6' }, () => tread.box(.86, .012, W / 5 - .05, .52, -.004, (i - 2) * W / 5, .004)); });
  const treads = inst(tread, 4 * N);
  const rail = new Geo(22); rail.paint({ color: PALE, vary: .03 });
  rail.box(1.02, .1, .24, .5, .0, 0, .02); rail.box(1.02, .12, .28, .5, .84, 0, .03); for (let i = 0; i < 3; i++) rail.at((i + .5) / 3, .1, 0, () => rail.lathe([[.06, 0], [.06, .05], [.035, .1], [.078, .26], [.06, .38], [.03, .5], [.05, .58], [.03, .62], [.06, .7], [.06, .74]], 8));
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

  // ---- the well: garden, tree, four spiral stairs -------------------------------------------
  const well = HALF - W / 2, g = new Geo(31); g.paint({ color: '#8f9a55', rough: 1, vary: .02 }); g.box(SIDE + 3, 1.2, SIDE + 3, 0, GARDEN - 1.2, 0, .02);
  col.at(0, 0, 0, () => { for (let e = 0; e < 4; e++) { const o = OUT[e]; col.hull(Math.abs(o.x) ? .4 : SIDE, 7.4, Math.abs(o.z) ? .4 : SIDE, o.x * (well + .1), GARDEN, o.z * (well + .1)); } });
  for (let a = 0; a < 26; a++) { const t = a / 26 * Math.PI * 2, r = 3.55 + (a % 2) * .04; g.with({ color: a % 2 ? '#d9c39a' : '#c98b62', vary: .1 }, () => g.at(Math.cos(t) * r, GARDEN, Math.sin(t) * r, () => g.box(.74, .07, .8, 0, 0, 0, .03), -t)); }
  g.with({ color: PALE }, () => { g.at(0, GARDEN, 0, () => g.lathe([[2.5, 0], [2.55, .5], [2.75, .55], [2.75, .7], [2.3, .7], [2.3, .42], [0, .4]], 40)); });
  const SP = 30, spR = 1.55, spC = CORNER.map((c) => new THREE.Vector3(Math.sign(c.x) * (well - spR - .12), 0, Math.sign(c.z) * (well - spR - .12)));
  spC.forEach((c, e) => { // spiral from the garden up to the inner corner of each landing
    const a1 = Math.atan2(CORNER[e].z - c.z, CORNER[e].x - c.x), turns = 1.5 * Math.PI * 2; g.with({ color: PALE }, () => g.cyl(.2, -GARDEN + 1.1, c.x, GARDEN, c.z, 12)); g.sphere(.27, c.x, 1.3, c.z, 12);
    for (let i = 0; i < SP; i++) { const y = GARDEN + (i + 1) * (-GARDEN / SP), a = a1 - (SP - 1 - i) / SP * turns, da = turns / SP * .56; const o: [number, number][] = [[.12, -.1], [spR, -Math.tan(da) * spR], [spR, Math.tan(da) * spR], [.12, .1]];
      g.at(c.x, y, c.z, () => g.at(0, -.06, 0, () => g.extrude(o, .12, { collide: true }), 0, 1, Math.PI / 2), -a); if (i < SP - 1) g.with({ color: '#3a3436', collide: false }, () => g.at(c.x + Math.cos(a) * (spR - .06), y, c.z + Math.sin(a) * (spR - .06), () => { g.box(.03, .95, .03, 0, 0, 0, .005); })); }
    g.with({ color: '#3a3436' }, () => g.tube(Array.from({ length: 60 }, (_, i) => { const t = i / 59, a = a1 - (1 - t) * (SP - 1) / SP * turns; return new THREE.Vector3(c.x + Math.cos(a) * (spR - .06), GARDEN + -GARDEN / SP + t * (-GARDEN - -GARDEN / SP) + .95, c.z + Math.sin(a) * (spR - .06)); }).slice(0, 56), .03, 6));
    // little sill joining the last tread to the landing
    const m = c.clone().lerp(CORNER[e], .5); g.at(m.x, -.12, m.z, () => g.box(1.3, .11, 1.9, 0, 0, 0, .02), Math.atan2(CORNER[e].x - c.x, CORNER[e].z - c.z));
  });
  for (const [x, z, r] of [[0, 5.2, 0], [0, -5.2, Math.PI], [5.2, 0, Math.PI / 2], [-5.2, 0, -Math.PI / 2]]) g.at(x, GARDEN, z, () => { g.with({ color: PALE }, () => bench(g, 1.7)); }, r + Math.PI);
  for (let i = 0; i < 14; i++) { const a = R() * 6.28, r = 4.6 + R() * 2.6; g.at(Math.cos(a) * r, GARDEN, Math.sin(a) * r, () => g.with({ color: '#9b8f80' }, () => rock(g, .16 + R() * .3, i, .7, 1))); }
  add(g); col.cpos.push(...g.cpos);
  const wood = new Geo(41), leaves = new Geo(42);
  wood.at(0, GARDEN + .3, 0, () => leaves.at(0, GARDEN + .3, 0, () => tree(wood, leaves, { h: 19, r: .92, seed: 23, depth: 5, spread: .62, gnarl: .34, density: 1.45, leafSize: .44, bark: '#6a4a38', leaf: ['#e8a32c', '#f2c14a', '#d9732a', '#e98a2f', '#c9562c'] })));
  add(wood, inkMaterial(ws, { grain: 1.6 })); add(leaves, leaf); col.at(0, GARDEN, 0, () => col.hullCyl(2.6, 1.6, 0, 12));
  const spots = []; for (let i = 0; i < 15000; i++) { const x = (R() - .5) * well * 2, z = (R() - .5) * well * 2, r = Math.hypot(x, z); if (r < 2.9 || (r > 3.05 && r < 4.1)) continue; spots.push({ p: new THREE.Vector3(x, GARDEN, z), h: .16 + .2 * R() * (r > 6 ? 1.7 : 1) }); }
  scene.add(grass(ws, spots, { color: '#4d6a2c', tip: '#d3c45c' }));
  const fl = new Geo(43); for (let i = 0; i < 420; i++) { const x = (R() - .5) * well * 1.94, z = (R() - .5) * well * 1.94, r = Math.hypot(x, z); if (r < 4.4) continue; const h = .22 + R() * .3; fl.at(x, GARDEN, z, () => { fl.with({ color: R.pick(['#fff3dd', '#f3b9a4', '#e6603f', '#fbd66a']), flex: .9, vary: .1 }, () => { const k = 5, a0 = R() * 6; for (let j = 0; j < k; j++) { const a = a0 + j / k * 6.283, c = Math.cos(a) * .05, s = Math.sin(a) * .05; fl.mesh([0, h, 0, c * 1.1 - s * .5, h + .018, s * 1.1 + c * .5, c * 1.9, h + .01, s * 1.9, c * 1.1 + s * .5, h + .018, s * 1.1 - c * .5], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3]); } }); }); } add(fl, leaf);
  scene.add(drift(ws, 260, { colors: ['#f2b13c', '#e98a2f', '#f7d06a', '#d9602c'], size: .13, period: 13, path: `float a = rnd.x * 6.283 + t * 1.6; float r = 1. + rnd.y * 8.5; pos = vec3(cos(a) * r, mix(7., ${GARDEN.toFixed(1)}, t), sin(a) * r) + vec3(sin(uTime + rnd.z * 9.), 0., cos(uTime * .8 + rnd.w * 9.)) * .5;` }));
  // the place where leaves fall upward
  const lift = new THREE.Vector3(-5.1, GARDEN, 5.1).multiply(new THREE.Vector3(.86, 1, .86));
  scene.add(drift(ws, 90, { colors: ['#fff0b8', '#ffd877'], size: .1, period: 5.5, glow: 1.6, path: `float a = rnd.x * 6.283 + t * 5.; float r = .25 + rnd.y * .85; pos = vec3(${lift.x.toFixed(2)}, 0., ${lift.z.toFixed(2)}) + vec3(cos(a) * r, mix(${GARDEN.toFixed(1)}, 3.5, t), sin(a) * r);` }));

  // ---- the level way round: four terraces joined by galleries, all at height 0 --------------
  const o = new Geo(51); o.paint({ color: STONE }); const TR = HALF + 16.5, tc = CORNER.map((c) => new THREE.Vector3(Math.sign(c.x) * TR * .86, 0, Math.sign(c.z) * TR * .86)), pad = 5.6;
  const under = (r: number) => { o.with({ color: DEEP }, () => o.lathe([[r * .68, -96], [r * .56, -24], [r * .6, -13], [r * .66, -9.4], [r * .74, -9.2], [r * .74, -8.6], [r * .68, -8.4], [r * .74, -5.4], [r * .9, -2.6], [r, -1.4], [r, -.5]], 28, { collide: false })); };
  tc.forEach((c, e) => o.at(c.x, 0, c.z, () => {
    under(pad); o.with({ color: PALE }, () => o.lathe([[pad, -.75], [pad + .3, -.6], [pad + .32, -.3], [pad + .12, -.2], [pad + .12, 0], [0, 0]], 48, { collide: false })); o.hullCyl(pad + .1, .6, -.6, 24);
    for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832; o.with({ color: i % 2 ? '#c98b62' : '#ead9b8', collide: false }, () => o.at(Math.cos(a) * (pad - .8), 0, Math.sin(a) * (pad - .8), () => o.box(.8, .025, .72, 0, 0, 0, .01), -a)); }
    const gates = [Math.atan2(c.z, c.x), Math.atan2(-c.z, -c.x), Math.atan2(tc[(e + 1) % 4].z - c.z, tc[(e + 1) % 4].x - c.x), Math.atan2(tc[(e + 3) % 4].z - c.z, tc[(e + 3) % 4].x - c.x)], seg = 26;
    for (let i = 0; i < seg; i++) { const a = (i + .5) / seg * 6.2832; if (gates.some((q) => Math.abs(Math.atan2(Math.sin(a - q), Math.cos(a - q))) < .27)) continue; const l = 2 * Math.PI * pad / seg; o.with({ color: PALE }, () => o.at(Math.cos(a) * (pad - .06), 0, Math.sin(a) * (pad - .06), () => railing(o, l, { posts: i % 2 === 0 }), -a + Math.PI / 2)); }
  }));
  const iLeaf = new Geo(54), R2 = rng(29);
  // galleries: level arcaded bridges between terraces
  for (let e = 0; e < 4; e++) { const A = tc[e], B = tc[(e + 1) % 4], d = B.clone().sub(A), L = d.length() - pad * 2 + .6, m = A.clone().add(B).multiplyScalar(.5); o.at(m.x, 0, m.z, () => {
      const n = Math.round(L / 4), bwL = L / n; o.box(L, .5, 3, 0, -.5, 0, .02); o.with({ color: PALE }, () => { o.box(L, .14, 3.3, 0, -.42, 0, .04, false); for (const z of [-1, 1]) o.at(0, 0, z * 1.4, () => railing(o, L - .4, { posts: false, step: .42 })); });
      for (let i = 0; i < n; i++) o.at((i + .5) * bwL - L / 2, -5.8, 0, () => { archBay(o, { w: bwL, h: 5.3, d: 1.5, pier: .5, spring: 2.6, pointed: .25, trim: PALE, collide: false }); });
      for (let i = 1; i < n; i++) o.at(i * bwL - L / 2, -5.8, 0, () => o.with({ color: DEEP, collide: false }, () => { o.box(1.0, 84, 1.5, 0, -84, 0, .05); o.with({ color: PALE }, () => { o.box(1.25, .22, 1.75, 0, -.22, 0, .04); o.box(1.2, .2, 1.7, 0, -9, 0, .04); }); }));
      for (let i = 0; i < n; i += 1) for (const z of [-1, 1]) o.with({ color: STONE }, () => o.at((i + .5) * bwL - L / 2, 0, z * 1.4, () => { if (i % 2) lantern(o, { post: 1.9, s: 1.15 }); else o.at(0, 1, 0, () => iLeaf.mat4(o.m, () => potted(o, iLeaf, R2))); }));
    }, Math.atan2(-d.z, d.x)); }
  // ---- four outer isles, each at the end of a long level causeway ---------------------------
  const ISLE = 46, ir = 8.4, ic = tc.map((c) => c.clone().addScaledVector(c.clone().normalize(), ISLE)), iWood = new Geo(53), ways: Way[] = [];
  ic.forEach((c, e) => {
    const n = c.clone().normalize(), back = Math.atan2(-n.z, -n.x), L = ISLE - pad - ir + .7, m = c.clone().addScaledVector(n, -(ir + L / 2 - .35)); ways.push({ m, ry: Math.atan2(-n.z, n.x), len: L });
    o.at(m.x, 0, m.z, () => { const k = Math.round(L / 4.2), w = L / k; o.box(L, .5, 2.8, 0, -.5, 0, .02); o.with({ color: PALE }, () => { o.box(L, .14, 3.1, 0, -.42, 0, .04, false); for (const z of [-1, 1]) o.at(0, 0, z * 1.3, () => railing(o, L - .5, { posts: false, step: .42 })); });
      for (let i = 0; i < k; i++) o.at((i + .5) * w - L / 2, -5.8, 0, () => archBay(o, { w, h: 5.3, d: 1.4, pier: .5, spring: 2.5, pointed: .25, trim: PALE, collide: false }));
      for (let i = 1; i < k; i++) { o.at(i * w - L / 2, -5.8, 0, () => o.with({ color: DEEP, collide: false }, () => o.box(.95, 84, 1.35, 0, -84, 0, .05))); if (i % 2) o.at(i * w - L / 2, 0, i % 4 === 1 ? 1.3 : -1.3, () => lantern(o, { post: 1.9, s: 1.15 })); }
    }, Math.atan2(-n.z, n.x));
    o.at(c.x, 0, c.z, () => { under(ir); o.with({ color: PALE }, () => o.lathe([[ir, -.75], [ir + .3, -.6], [ir + .32, -.3], [ir + .12, -.2], [ir + .12, 0], [0, 0]], 56, { collide: false })); o.hullCyl(ir + .1, .6, -.6, 28);
      const seg = 38; for (let i = 0; i < seg; i++) { const a = (i + .5) / seg * 6.2832; if (Math.abs(Math.atan2(Math.sin(a - back), Math.cos(a - back))) < .2) continue; o.with({ color: PALE }, () => o.at(Math.cos(a) * (ir - .06), 0, Math.sin(a) * (ir - .06), () => railing(o, 2 * Math.PI * ir / seg, { posts: i % 2 === 0 }), -a + Math.PI / 2)); }
      if (e === 0) for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832 + .3, x = Math.cos(a) * 5.4, z = Math.sin(a) * 5.4; o.at(x, 0, z, () => o.with({ color: PALE }, () => o.lathe([[1, 0], [1.05, .32], [1.14, .36], [1.14, .46], [.86, .46], [.86, .36], [0, .36]], 20))); iWood.at(c.x + x, .3, c.z + z, () => iLeaf.at(c.x + x, .3, c.z + z, () => tree(iWood, iLeaf, { h: 4.6, seed: 60 + i, depth: 3, density: .8, leafSize: .32, leaf: ['#8a9a3e', '#a9ab4a', '#e0a23a'], bark: '#6a4a38' }))); }
      if (e === 1) for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832; o.at(Math.cos(a) * 5.6, 0, Math.sin(a) * 5.6, () => archBay(o, { w: 3.5, h: 4.4 + (i % 3) * .7, d: .55, pier: .5, spring: 2.5, trim: PALE }), -a + Math.PI / 2); }
      if (e === 2) o.with({ color: PALE }, () => { o.lathe([[4.7, 0], [4.7, .34], [4.3, .34], [4.3, .05], [0, .05]], 48, { collide: false }); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; o.at(Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5, () => o.hull(.4, .9, 1.25), -a); } o.hullCyl(4.4, .3, -.02, 20); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.2832; o.at(Math.cos(a) * 6.6, 0, Math.sin(a) * 6.6, () => bench(o, 1.7), -a - Math.PI / 2); } });
      if (e === 3) o.at(0, 0, 0, () => { for (let i = 0; i < 3; i++) { const w = 7.6 - i * 2.2; o.box(w, 1.2, w, 0, i * 1.2, 0, .05); o.with({ color: PALE, collide: false }, () => { o.box(w + .12, .12, w + .12, 0, i * 1.2 + 1.09, 0, .03); o.box(w + .16, .14, w + .16, 0, i * 1.2, 0, .03); }); for (let s = 0; s < 4; s++) o.at(0, i * 1.2, 0, () => { const k = Math.round(w / .8); for (let j = 0; j < k; j++) { const x = (j + .5) * w / k - w / 2; if (s === 2 && Math.abs(x) < .95) continue; o.with({ color: (i + j) % 2 ? '#2f7f86' : '#b9502f', vary: .12, collide: false }, () => o.box(w / k - .12, .16, .05, x, .84, w / 2, .01)); if (j % 2 === (i & 1)) o.at(x, .26, w / 2 + .01, () => windowBay(o, .3, .44, { glow: 1.8, pane: '#e89a45', frame: PALE })); } }, s * Math.PI / 2); } for (let i = 0; i < 3; i++) o.at(0, i * 1.2, -(3.8 - i * 1.1) - 1.1 + .02, () => flight(o, 6, 1.5, .2, .1834)); o.at(1.1, 3.6, 1.1, () => lantern(o, { post: 2.4, s: 1.8 })); }, Math.atan2(n.x, n.z));
    });
    warm(c.x, 2.8, c.z, 11, 2.4);
  });
  dress(o, iLeaf, ways); rillWater(ws, game, ways[2], ic[2]).forEach((m) => scene.add(m));
  const arches = new ArchBells(ws, Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.2832; return { p: new THREE.Vector3(ic[1].x + Math.cos(a) * 5.6, 3.55, ic[1].z + Math.sin(a) * 5.6), ry: -a + Math.PI / 2 }; })); scene.add(arches.mesh);
  add(iWood, inkMaterial(ws, { grain: 1.6 })); spread(iLeaf, leaf); col.cpos.push(...iWood.cpos);
  { const pool = waterDisc(4.28, waterMaterial(ws, game.pipe, { deep: '#12405a', shallow: '#5fb0b4', clarity: 5, ripple: .1, foam: 0, speed: .25 })); pool.position.set(ic[2].x, .24, ic[2].z); scene.add(pool); }
  // terrace 0: domed pavilion where the walk begins
  o.at(tc[0].x, 0, tc[0].z, () => { for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.2832; o.at(Math.cos(a) * 3, 0, Math.sin(a) * 3, () => column(o, 3.7, .2)); } o.with({ color: PALE, collide: false }, () => o.lathe([[2.6, 3.7], [3.5, 3.7], [3.55, 3.95], [3.75, 4.05], [3.75, 4.25], [3.4, 4.3], [2.6, 4.3], [2.6, 3.7]], 40)); o.at(0, 4.25, 0, () => o.with({ collide: false }, () => dome(o, 3.1, { color: VERD, ribs: 16 }))); });
  // terrace 1: bell tower
  o.at(tc[1].x, 0, tc[1].z, () => { o.at(0, 0, 0, () => { for (let s = 0; s < 4; s++) o.at(0, 0, 0, () => o.at(0, 0, 1.55, () => archBay(o, { w: 3.6, h: 4.4, d: .5, pier: .75, spring: 2.1, trim: PALE })), s * Math.PI / 2); o.with({ collide: false }, () => { cornice(o, 3.6, 3.6, 4.4, 1, PALE); o.box(3.3, 7, 3.3, 0, 4.7, 0, .05); for (let s = 0; s < 4; s++) o.at(0, 0, 0, () => { o.at(0, 6, 1.65, () => windowBay(o, .8, 1.9, { glow: 1.6, pane: '#e89a45', frame: PALE, shutters: VERD })); o.at(0, 9, 1.65, () => windowBay(o, .8, 1.7, { frame: PALE, shutters: VERD })); }, s * Math.PI / 2); cornice(o, 3.3, 3.3, 11.6, 1.2, PALE); for (let s = 0; s < 4; s++) o.at(0, 12, 0, () => o.at(0, 0, 1.4, () => archBay(o, { w: 3.2, h: 3.2, d: .4, pier: .55, spring: 1.7, trim: PALE, collide: false })), s * Math.PI / 2); cornice(o, 3.2, 3.2, 15.2, 1.2, PALE); o.with({ color: TERRA }, () => o.at(0, 15.6, 0, () => o.lathe([[2.5, 0], [1.3, 1.7], [.4, 4.2], [0, 5.4]], 4, {}), Math.PI / 4)); o.with({ color: '#d9b36a', rough: .35 }, () => { o.sphere(.2, 0, 21, 0, 12); o.at(0, 12.9, 0, () => o.lathe([[.75, 0], [.68, .12], [.5, .5], [.42, .95], [.2, 1.25], [0, 1.3]], 20)); }); }); }); });
  // terrace 2: sundial with two gnomons; terrace 3: cypress garden
  o.at(tc[2].x, 0, tc[2].z, () => { o.with({ color: PALE }, () => { o.lathe([[1.9, 0], [1.9, .18], [1.5, .18], [1.5, .36], [1.1, .36], [1.1, 1], [1.35, 1.1], [1.35, 1.2], [0, 1.2]], 32); }); for (const s of [1, -1]) o.with({ color: '#d9b36a', rough: .35, collide: false }, () => o.at(0, 1.2, 0, () => o.extrude([[-.05, 0], [1.05, 0], [-.05, s > 0 ? 1.5 : .9]], .06), s > 0 ? 0 : 2.2)); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; o.at(Math.cos(a) * 3.6, 0, Math.sin(a) * 3.6, () => o.with({ color: i % 3 ? '#d9b36a' : TERRA, collide: false }, () => o.box(.5, .04, .14, 0, 0, 0, .01)), -a); } });
  const cy = new Geo(52); tc.forEach((c, e) => { const n = e === 3 ? 7 : e === 0 ? 0 : 2; for (let i = 0; i < n; i++) { const a = e === 3 ? i / n * 6.2832 + .5 : Math.atan2(c.z, c.x) + (i ? .5 : -.5), r = e === 3 ? 3.6 : 4.4; cy.at(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r, () => { cypress(cy, 5 + R() * 2.4, '#46603a', i + e * 9); }); o.at(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r, () => o.with({ color: PALE }, () => o.lathe([[.62, 0], [.66, .3], [.74, .34], [.74, .42], [.5, .42], [.5, .34], [0, .34]], 18))); } });
  o.at(tc[3].x, 0, tc[3].z, () => { o.with({ color: PALE }, () => { o.lathe([[1.5, 0], [1.55, .4], [1.7, .45], [1.7, .55], [1.3, .55], [1.3, .3], [0, .3]], 32); o.lathe([[.3, .3], [.2, .5], [.16, 1.1], [.7, 1.35], [.72, 1.42], [0, 1.36]], 20, { collide: false }); }); });
  add(cy, foliage); col.cpos.push(...cy.cpos); spread(o); col.cpos.push(...o.cpos); tc.forEach((c, e) => { if (e !== 2) warm(c.x, e === 0 ? 3.3 : 2.6, c.z, 9, 2.6); }); spC.forEach((c) => warm(c.x * .8, GARDEN + 3, c.z * .8, 8, 1.8));

  // ---- far away: other houses adrift on the cloud -------------------------------------------
  const f = new Geo(61); f.paint({ color: '#d8bf9a', collide: false }); for (let i = 0; i < 15; i++) { const a = i / 15 * 6.2832 + R() * .3, r = 168 + R() * 180, y = -30 + R() * 34, s = 1.2 + R() * 2.4; f.at(Math.cos(a) * r, y, Math.sin(a) * r, () => { f.with({ color: '#a58a6d' }, () => f.lathe([[0, -20], [1.5, -14], [3.6, -5], [5.4, -1], [5.4, 0], [0, 0]], 14)); const k = 3 + (R() * 4 | 0); for (let j = 0; j < k; j++) { const x = (R() - .5) * 6, z = (R() - .5) * 6, h = 3 + R() * 9, w = 1.2 + R() * 1.6; f.box(w, h, w, x, 0, z, .05); if (R() < .5) f.at(x, h, z, () => f.with({ color: TERRA }, () => f.lathe([[w * .8, 0], [0, w * 1.5]], 4)), Math.PI / 4); else f.at(x, h, z, () => dome(f, w * .52, { ribs: 6, color: VERD })); f.with({ color: '#ffb35a', glow: 1.6 }, () => { for (let q = 0; q < 3; q++) f.box(.2, .42, w + .06, x + (R() - .5) * w * .6, R() * h * .8, z, .01); }); } }, R() * 6, s); } add(f);

  // ---- the ball that has been falling for ever -----------------------------------------------
  const bg = new Geo(71); bg.paint({ color: '#e0a94e', rough: .22, vary: 0 }); bg.sphere(.26, 0, 0, 0, 28); bg.with({ color: '#8c4a2a' }, () => { bg.lathe([[.262, -.03], [.266, 0], [.262, .03]], 28); }); const ball = add(bg, inkMaterial(ws, { grain: .2, surface: 's.metal = .75;' })); let ballS = 1.6, ballSpin = 0, ballBeside = 0;

  const collider = new Collider(col.collision());
  const wicks = [new Wickstilt(ws, tc[1].clone().add(new THREE.Vector3(3, 0, 1)), 1, '#3b4a6e', 7), new Wickstilt(ws, tc[3].clone().add(new THREE.Vector3(2, 0, -2)), .8, '#6a3f52', 19), new Wickstilt(ws, new THREE.Vector3(4.5, GARDEN, -3), .65, '#3d5f56', 31)], homes = wicks.map((w) => w.pos.clone()); wicks.forEach((w) => { scene.add(w.root); lamps.push(w.lamp); });
  const flock = new Foldwings(ws, 42, { center: new THREE.Vector3(0, 13, 0), radius: 21, height: 9, colors: ['#fff3dd', '#f4d9b4', '#e9a27a'] }); scene.add(flock.mesh); const footing = castGround(game);
  // birds on every rail, and something large that walks round the whole place
  const seats: THREE.Vector3[] = [], along3 = (w: Way, z: number, step: number) => { const f = new THREE.Matrix4().makeRotationY(w.ry).setPosition(w.m); for (let x = -w.len / 2 + 1; x < w.len / 2 - 1; x += step) seats.push(new THREE.Vector3(x, .96, z).applyMatrix4(f)); };
  for (const w of ways) for (const z of [-1.3, 1.3]) along3(w, z, 1.45); tc.forEach((A, e) => { const B = tc[(e + 1) % 4], d = B.clone().sub(A), w = { m: A.clone().add(B).multiplyScalar(.5), ry: Math.atan2(-d.z, d.x), len: d.length() - pad * 2 }; for (const z of [-1.4, 1.4]) along3(w, z, 2.3); });
  ic.forEach((c) => { const n = Math.atan2(-c.z, -c.x); for (let i = 0; i < 38; i++) { const a = (i + .5) / 38 * 6.2832; if (Math.abs(Math.atan2(Math.sin(a - n), Math.cos(a - n))) > .25) seats.push(new THREE.Vector3(c.x + Math.cos(a) * (ir - .06), .96, c.z + Math.sin(a) * (ir - .06))); } });
  const sitters = new Sitters(ws, seats, 116, ['#fff6e6', '#f4d9b4', '#ffffff', '#e9a27a', '#cfe0ee']); scene.add(sitters.mesh); const giant = new Houseback(ws, leaf, { center: new THREE.Vector3(), radius: 114, height: 2.5, floor: -60, start: Math.atan2(tc[2].z, tc[2].x) - .75 }); scene.add(giant.root);
  // ---- where the walker is ----------------------------------------------------------------------
  type Place = { on: 'flight'; s: number; v: number } | { on: 'landing'; base: number; q: THREE.Vector3 } | { on: 'bridge'; e: number; t: number; v: number } | { on: 'ground' };
  let place = { on: 'ground' } as Place, anchor = 0, turned = 0, lastAng = 0, climbedFrom = 0, levelFrom = -1, rising = false, runDir = 0, climbedSince = false;
  const side = (e: number) => { const n = CORNER[e].clone().normalize(); return new THREE.Vector3(-n.z, 0, n.x); }, clamp = (x: number, m: number) => Math.max(-m, Math.min(m, x));
  const enterLanding = (e: number, q: THREE.Vector3) => { place = { on: 'landing', base: e, q: q.clone().setY(0) }; anchor = climbedFrom = e; runDir = 0; };
  const bridgeA = tc.map((c) => c.clone().addScaledVector(c.clone().normalize(), -pad + .1)), cornerOut = (e: number, out = new THREE.Vector3()) => { const c = ring.at(nearCover(e)); return out.copy(c).addScaledVector(CORNER[e].clone().normalize(), W * .5 * ring.size(nearCover(e))); };
  /** The lift of corner e that is currently drawn. */
  const nearCover = (e: number) => { const lo = ring.seam - 4; return lo + mod(e - lo, 4); };
  const bridgeP = (e: number, t: number, v: number, out = new THREE.Vector3()) => { const A = cornerOut(e), B = bridgeA[e], n = CORNER[e].clone().normalize(), sd = new THREE.Vector3(-n.z, 0, n.x); return out.lerpVectors(A, B, t).addScaledVector(sd, v).setY(A.y * (1 - t) * (1 - t) - Math.sin(t * Math.PI) * .55); };
  /** A point on a flight, on top of the tread that is there. */
  const ringP = (s: number, v: number, out = new THREE.Vector3()) => { const f = Math.floor(s), u = (s - f) * SIDE; ring.at(s, out); out.addScaledVector(OUT[mod(f, 4)], v * ring.size(s)); if (u > W / 2 && u < SIDE - W / 2) { const c = climbed(s), fr = c - Math.floor(c); out.y += (THREE.MathUtils.smoothstep(fr, 0, .2) - fr) * RISE; } return out; };

  const wonders = [
    { id: 'up', line: 'Four flights up, and the first step is waiting.' },
    { id: 'down', line: 'Four flights down, and no height lost.' },
    { id: 'turn', line: 'Turn it how you like. It closes.' },
    { id: 'level', line: 'The level path and the climbing stair share a door.' },
    { id: 'ball', line: 'The ball has been falling since before the stair was built.' },
    { id: 'leaves', line: 'Here the leaves go home.' },
  ];
  const at = (e: number, u: number) => ring.rest(e + u).clone();
  ring.solve(0, new THREE.Vector3(-20, 8, -20));
  const inward = (e: number, r: number) => ic[e].clone().addScaledVector(ic[e].clone().normalize(), -r), sideOf = (e: number, r: number) => { const n = ic[e].clone().normalize(); return ic[e].clone().add(new THREE.Vector3(-n.z * r, 0, n.x * r)); };
  const tesserae = [at(0, .5), at(1, .5), at(2, .5), at(3, .5), inward(0, -1.2), inward(1, 0), sideOf(2, 6.4), ic[3].clone().setY(3.6), new THREE.Vector3(5, GARDEN, 0.2), new THREE.Vector3(-1, GARDEN, -5.8), tc[1].clone().add(tc[2]).multiplyScalar(.5), tc[3].clone().add(tc[0]).multiplyScalar(.5)].map((p) => ({ p }));
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), Z = new THREE.Vector3(), U = new THREE.Vector3();

  /** Lay every moving block where the solver wants it. */
  const lay = () => {
    const lo = ring.seam - 4; let ti = 0, ri = 0, bi = 0;
    for (let e = 0; e < 4; e++) for (let i = 0; i < N; i++) {
      let s0 = stepS(e, i); s0 += Math.ceil((lo - s0 - TREAD / SIDE * .5) / 4) * 4; const s1 = s0 + TREAD / SIDE, k = ring.size(s0 + .5 * TREAD / SIDE); ring.at(s0 + 1e-6, p0); ring.at(s1 - 1e-6, p1); const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
      X.copy(DIR[e]).multiplyScalar(len); Z.copy(OUT[e]).multiplyScalar(-k); U.set(0, k, 0); M.makeBasis(X, U, Z).setPosition(p0.x, p0.y + RISE, p0.z); treads.setMatrixAt(ti++, M);
      X.y = p1.y - p0.y; for (const v of [1, -1]) { M.makeBasis(X, U, Z).setPosition(p0.x + OUT[e].x * v * (W / 2 - .16) * k, p0.y + RISE * .6, p0.z + OUT[e].z * v * (W / 2 - .16) * k); rails.setMatrixAt(ri++, M); }
    }
    for (let e = 0; e < 4; e++) for (let i = 0; i < BAY; i++) { const a = stepS(e, i * N / BAY), ds = N * TREAD / BAY / SIDE, s0 = a + Math.ceil((lo - a - ds * .5) / 4) * 4, k = ring.size(s0 + ds / 2); ring.at(s0 + 1e-6, p0); ring.at(s0 + ds - 1e-6, p1); X.copy(DIR[e]).multiplyScalar(Math.hypot(p1.x - p0.x, p1.z - p0.z) / bw); X.y = (p1.y - p0.y) / bw; Z.copy(OUT[e]).multiplyScalar(-k); U.set(0, k, 0); M.makeBasis(X, U, Z).setPosition(p0.x, p0.y + .02, p0.z); bays.setMatrixAt(bi++, M); }
    for (let e = 0; e < 4; e++) { const s = nearCover(e), k = ring.size(s); ring.at(s, p0); M.makeScale(k, k, k).setPosition(p0); posts.setMatrixAt(e, M); }
    let pi = 0, qi = 0; for (let e = 0; e < 4; e++) for (let i = 0; i < PL; i++) { const t = (i + .5) / PL; bridgeP(e, t, 0, p0); bridgeP(e, t + .02, 0, p1); Z.copy(p1).sub(p0).normalize(); X.crossVectors(Y, Z).normalize(); U.crossVectors(Z, X); M.makeBasis(X, U, Z).setPosition(p0); planks.setMatrixAt(pi++, M); const gapL = bridgeA[e].distanceTo(cornerOut(e)) / PL; Z.multiplyScalar(gapL * 1.02); for (const v of [-.8, .8]) { M.makeBasis(X, U, Z).setPosition(p0.x + X.x * v, p0.y, p0.z + X.z * v); ropes.setMatrixAt(qi++, M); } }
    for (const m of [treads, rails, bays, posts, planks, ropes]) m.instanceMatrix.needsUpdate = true;
  };

  // ---- a walk past everything, for tools/play.mjs -------------------------------------------------
  const onRing = () => place.on === 'flight' ? place.s : place.on === 'landing' ? place.base : null;
  /** Up (1) or down (-1) the stair, keeping to the middle of it. */
  const along = (dir: 1 | -1) => { if (place.on === 'flight') { const e = mod(Math.floor(place.s), 4); return DIR[e].clone().multiplyScalar(dir).addScaledVector(OUT[e], -place.v * .4).normalize(); } const b = place.on === 'landing' ? place : { base: 0, q: new THREE.Vector3() }, e = mod(b.base - (dir < 0 ? 1 : 0), 4); return DIR[e].clone().multiplyScalar(dir).addScaledVector(OUT[e], -b.q.dot(OUT[e]) * 1.5).normalize(); };
  const flights = (dir: 1 | -1, n: number): Leg => { let from: number | null = null; return () => { const s = onRing(); if (s === null) return null; from ??= s; return Math.abs(s - from) >= n ? null : { wish: along(dir) }; }; };
  const toCorner = (e: number, dir: 1 | -1): Leg => () => { if (place.on === 'landing' && mod(place.base, 4) === e) return place.q.length() < .3 ? null : { wish: place.q.clone().negate().normalize() }; return { wish: along(dir) }; };
  const cross = (e: number, out: 1 | -1, done: Place['on']): Leg => () => { if (place.on === done) return null; const n = CORNER[e].clone().normalize(), sd = side(e), v = place.on === 'bridge' ? place.v : place.on === 'landing' ? place.q.dot(sd) : 0; return { wish: n.multiplyScalar(out).addScaledVector(sd, -v).normalize() }; };
  const spiralDown = (e: number): Leg => (gm) => { const c = spC[e], p = gm.walker.pos; if (p.y < GARDEN + .1) return null; const a = Math.atan2(p.z - c.z, p.x - c.x) - (p.y > -.2 ? .25 : .6); return { wish: new THREE.Vector3(c.x + Math.cos(a) * 1.02 - p.x, 0, c.z + Math.sin(a) * 1.02 - p.z).normalize() }; };
  const withBall: Leg = (gm) => { if (gm.got('ball')) return null; const s = onRing(); if (s === null) return null; const d = mod(ballS - s + 2, 4) - 2; return Math.abs(d) * SIDE < 1.6 ? {} : { wish: along(d > 0 ? 1 : -1) }; };
  const turnIt: Leg = (gm, dt) => gm.got('turn') ? null : gm.orbit.overview < .95 || gm.orbit.pitch < .75 ? { zoom: dt * 1.2, pitch: dt * .4 } : { yaw: dt * .8 };
  const garden = (x: number, z: number) => new THREE.Vector3(x, GARDEN, z), bridge = (e: number) => bridgeA[e].clone().addScaledVector(CORNER[e].clone().normalize(), .5);
  /** Points round the middle of terrace e from one bearing to another, clear of whatever stands there. */
  const round = (e: number, from: THREE.Vector3, to: THREE.Vector3, r = [4.35, 3.1, 3.1, 2.3][e]): THREE.Vector3[] => { const c = tc[e], a = Math.atan2(from.z - c.z, from.x - c.x), d = Math.atan2(to.z - c.z, to.x - c.x), w = Math.atan2(Math.sin(d - a), Math.cos(d - a)), k = Math.max(1, Math.ceil(Math.abs(w) / .5)); return Array.from({ length: k + 1 }, (_, i) => { const q = a + w * i / k; return new THREE.Vector3(c.x + Math.cos(q) * r, 0, c.z + Math.sin(q) * r); }); };
  const mouth = (e: number) => tc[e].clone().addScaledVector(tc[e].clone().normalize(), pad + 1), O = new THREE.Vector3();
  const isle = (e: number, from: THREE.Vector3, to: THREE.Vector3, stops: Leg[]): Leg[] => [...round(e, from, mouth(e)), mouth(e), inward(e, ir + .5), ...stops, inward(e, ir + .5), mouth(e), ...round(e, mouth(e), to)];
  const route: Leg[] = [
    bridge(2), cross(2, -1, 'landing'), flights(1, 4.3), flights(-1, 4.3), withBall, toCorner(2, 1), cross(2, 1, 'ground'),
    ...isle(2, O, tc[1], [...[Math.PI, 2.2, 1.57].map((a) => { const n = ic[2].clone().normalize(), r = 6.4; return ic[2].clone().add(new THREE.Vector3(n.x * Math.cos(a) * r - n.z * Math.sin(a) * r, 0, n.z * Math.cos(a) * r + n.x * Math.sin(a) * r)); }), inward(2, 6.4)]),
    tesserae[10].p, ...isle(1, tc[2], O, [tesserae[5].p]), bridge(1), cross(1, -1, 'landing'), toCorner(0, -1), cross(0, 1, 'ground'),
    ...isle(0, O, tc[3], [tesserae[4].p]), tesserae[11].p, ...isle(3, tc[0], O, [inward(3, 5.2), tesserae[7].p, inward(3, 5.2)]), bridge(3), cross(3, -1, 'landing'), toCorner(0, 1), toCorner(0, 1), cross(0, -1, 'ground'), spiralDown(0),
    garden(-3.6, -3.6), tesserae[9].p, garden(3.6, -3.6), tesserae[8].p, garden(3.6, 3.6), garden(0, 4.4), garden(lift.x + .4, lift.z), () => place.on === 'landing' ? null : { jump: true }, turnIt,
  ];

  const world: World = {
    key: 'stair', slides: () => place.on !== 'ground', name: 'The Stair That Never Arrives', shader: ws, scene, collider, footing: { mode: 'fixed', edge: 'hold' }, wonders, tesserae, lamps, route,
    look: { ...LOOK, sunDir: [-.62, .4, .42], sunColor: '#ffbe7a', sunPower: 2.7, skyAmb: '#7f9be0', midAmb: '#b08aa0', lowAmb: '#a8654c', ambPower: .46, zenith: '#1f5aa6', horizon: '#ffb67a', nadir: '#e9a98c', skyPower: 1.05, cloud: [.52, .22, 1, 1.05], cloudTint: '#ffd9bd', fogColor: '#f3bd9a', fog: [.0032, .012, -10, .16], mist: [.14, -36, .16, .0062], mistColor: '#ffe6d6', shafts: .55, exposure: .86, contrast: 1.06, saturation: 1.1, shadowTint: '#dfe0fb', highTint: '#fff4e4', bloom: .3, hatch: .62, outline: .5, vignette: .42, aoTint: '#3a1f33', aoRadius: 1.8 },
    cam: { ...CAM, start: 7.5, max: 105, focus: new THREE.Vector3(0, -2, 0), focusFrom: 14, focusTo: 52, minPitch: -.35 },
    spawn: { p: tc[2].clone().addScaledVector(tc[2].clone().normalize(), -3), fwd: tc[2].clone().negate().setY(0).normalize() },
    tile: [[-1, -.5], [-.35, -.62], [0, -1], [.35, -.62], [1, -.5], [.72, 0], [1, .5], [.35, .38], [0, 0.02], [-.35, .38], [-1, .5], [-.72, 0]], tileColor: '#e2703a',

    move(gm: Game, wish, run, jump, dt) {
      const k = gm.walker, eye = gm.orbit.cam.position; k.vel.lerp(wish.clone().multiplyScalar(run ? k.runSpeed : k.walkSpeed), 1 - Math.exp(-dt * 11));
      if (rising) { k.vel.multiplyScalar(.9); k.vy = 3.4; k.pos.y += k.vy * dt; k.grounded = false; k.speed = 0; const c = spC[3]; if (k.pos.y > -2.5) { k.pos.x += (CORNER[3].x - k.pos.x) * dt * 1.8; k.pos.z += (CORNER[3].z - k.pos.z) * dt * 1.8; } void c; if (k.pos.y > .3) { rising = false; k.vy = 0; enterLanding(3, k.pos.clone().sub(CORNER[3])); gm.wonder('leaves'); } return; }
      if (place.on === 'ground') {
        k.step(collider, wish, run, jump, dt);
        if (k.pos.y > -3) for (let e = 0; e < 4; e++) {
          const n = CORNER[e].clone().normalize(), sd = side(e), rel = k.pos.clone().sub(bridgeA[e]), l = k.pos.clone().sub(CORNER[e]);
          if (rel.dot(n) < .2 && rel.dot(n) > -1.2 && Math.abs(rel.dot(sd)) < .95 && wish.dot(n) < 0) { anchor = e; place = { on: 'bridge', e, t: .985, v: rel.dot(sd) }; break; }
          if (Math.max(Math.abs(l.x), Math.abs(l.z)) < W / 2 - .1 && k.pos.y > -.5) { enterLanding(e, l); break; }
        }
        if (k.pos.y < GARDEN + 1.5 && Math.hypot(k.pos.x - lift.x, k.pos.z - lift.z) < 1.1 && jump) rising = true; return;
      }
      if (wish.lengthSq() > .01) k.fwd.lerp(wish, 1 - Math.exp(-dt * 12)).setY(0).normalize();
      k.up.copy(Y); k.grounded = true; const lim = W / 2 - .42;
      if (place.on === 'flight') {
        const f = Math.floor(place.s), e = mod(f, 4); place.s += k.vel.dot(DIR[e]) * dt / SIDE * ring.pace(e); place.v = clamp(place.v + k.vel.dot(OUT[e]) * dt, lim); const u = (place.s - f) * SIDE;
        const dir = Math.sign(k.vel.dot(DIR[e])); if (dir && dir !== runDir && k.speed > .4) { runDir = dir; climbedFrom = place.s; }
        if (Math.abs(place.s - climbedFrom) >= 4) { gm.wonder(place.s > climbedFrom ? 'up' : 'down'); climbedFrom = place.s; }
        if (u < W / 2) place = { on: 'landing', base: f, q: DIR[e].clone().multiplyScalar(u).addScaledVector(OUT[e], place.v) };
        else if (u > SIDE - W / 2) place = { on: 'landing', base: f + 1, q: DIR[e].clone().multiplyScalar(u - SIDE).addScaledVector(OUT[e], place.v) };
      } else if (place.on === 'landing') {
        const e = mod(place.base, 4), pe = mod(e + 3, 4), q = place.q.addScaledVector(k.vel, dt), n = CORNER[e].clone().normalize(), sd = side(e), an = q.dot(DIR[e]), ap = -q.dot(DIR[pe]);
        if (q.dot(n) > W * .5 - .1 && Math.abs(q.dot(sd)) < .85) place = { on: 'bridge', e, t: .015, v: q.dot(sd) };
        else if (q.dot(n) < -W * .5 && Math.abs(q.dot(sd)) < .85) { place = { on: 'ground' }; anchor = e; ring.solve(anchor, eye); k.pos.copy(CORNER[e]).add(q).setY(.05); return; }
        else if (an > W / 2 && Math.abs(q.dot(OUT[e])) < lim + .25) place = { on: 'flight', s: place.base + (an + 1e-3) / SIDE, v: clamp(q.dot(OUT[e]), lim) };
        else if (ap > W / 2 && Math.abs(q.dot(OUT[pe])) < lim + .25) place = { on: 'flight', s: place.base - (ap + 1e-3) / SIDE, v: clamp(q.dot(OUT[pe]), lim) };
        else { const m = W / 2 - .3, open = (d: number, o: number) => Math.abs(q.dot(OUT[d])) < lim + .1 ? W / 2 + .1 : o; // rails close every side that no flight leaves from
          const x = DIR[e], y = DIR[pe]; const a = Math.max(-m, Math.min(open(e, m), an)), b = Math.max(-m, Math.min(open(pe, m), ap)); q.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, -b); }
      } else if (place.on === 'bridge') {
        const n = CORNER[place.e].clone().normalize(), L = bridgeA[place.e].distanceTo(cornerOut(place.e)); place.t += k.vel.dot(n) * dt / L; place.v = clamp(place.v + k.vel.dot(side(place.e)) * dt, .6);
        if (place.t > .995) { const e = place.e, v = place.v; place = { on: 'ground' }; anchor = e; ring.solve(anchor, eye); k.pos.copy(bridgeA[e]).addScaledVector(n, .25).addScaledVector(side(e), v).setY(.02); if (levelFrom >= 0 && levelFrom !== e && climbedSince) gm.wonder('level'); levelFrom = e; climbedSince = false; return; }
        if (place.t < .005) { const e = place.e; enterLanding(e, n.clone().multiplyScalar(W * .5 - .3).addScaledVector(side(e), place.v)); }
      }
      // the ring slides and sinks under the walker; feet and cloth ride along with it
      const next = place.on === 'flight' ? place.s : place.on === 'landing' ? place.base : place.on === 'bridge' ? place.e : anchor, refS = next + Math.round((anchor - next) / 4) * 4; ring.at(refS, p0); const was = p0.clone();
      if (Math.abs(next - anchor) < 2) { anchor = next; ring.solve(anchor, eye); ring.at(next, p1); } else { anchor = next; ring.solve(anchor, eye); p1.copy(was); }
      const carry = p1.sub(was); if (carry.lengthSq() > 1e-12 && carry.length() < 1) gm.avatar.transform(new THREE.Matrix4().makeTranslation(carry.x, carry.y, carry.z));
      if (place.on === 'flight') ringP(place.s, place.v, k.pos); else if (place.on === 'landing') k.pos.copy(ring.at(place.base)).addScaledVector(place.q, ring.size(place.base)); else if (place.on === 'bridge') bridgeP(place.e, place.t, place.v, k.pos);
      if (place.on === 'flight' && k.speed > .5) climbedSince = true;
      k.speed = Math.hypot(k.vel.x, k.vel.z); if (wish.lengthSq() < .01 && k.speed < .15) k.speed = 0; k.travelled += k.speed * dt;
    },

    placed(gm: Game) { place = { on: 'ground' }; rising = false; runDir = 0; anchor = climbedFrom = ring.nearest(gm.walker.pos); },

    sound(gm: Game) { const p = gm.walker.pos, low = THREE.MathUtils.smoothstep(-p.y, 1.5, 8), pool = 1 - THREE.MathUtils.smoothstep(Math.hypot(p.x - ic[2].x, p.z - ic[2].z), 4, 15); return { wind: 1 - .7 * low, leaves: .35 + .65 * low, birds: .45 + .55 * low, bells: 1 - .5 * low, water: pool }; },
    step: (gm: Game) => gm.walker.pos.y < GARDEN + .3 ? 'grass' : 'stone',
    update(gm: Game, dt) {
      uniforms.uFog.value.x = .0032 * (1 - .72 * gm.orbit.overview);   // the whole place stays crisp from far off
      const eye = gm.orbit.cam.position; if (place.on === 'ground') { const want = ring.nearest(gm.walker.pos); let d = mod(want - anchor + 2, 4) - 2; anchor += d * Math.min(1, dt * 5); }
      ring.solve(anchor, eye); lay(); wicks.forEach((w, i) => w.update(gm, footing, homes[i], 3.6, dt)); flock.update(gm, dt); sitters.update(gm, dt); giant.update(gm, dt); arches.update(gm, dt);
      // overview: a full orbit while the picture stays closed
      const ang = Math.atan2(eye.x, eye.z), da = Math.atan2(Math.sin(ang - lastAng), Math.cos(ang - lastAng)); lastAng = ang;
      if (gm.orbit.overview > .8 && ring.closure > .95) { turned += da; if (Math.abs(turned) > Math.PI * 1.9) gm.wonder('turn', new THREE.Vector3(0, 0, 0)); } else turned *= Math.exp(-dt * .5);
      // the ball always rolls down, whichever way that is
      ballS -= dt * .085 * (1 + .25 * Math.sin(gm.time * 3)); const lo = ring.seam - 4; const bs = lo + mod(ballS - lo, 4); ring.at(bs, p0); const e = mod(Math.floor(bs), 4), c = climbed(bs), u = (bs - Math.floor(bs)) * SIDE, onStep = u > W / 2 && u < SIDE - W / 2, fr = c - Math.floor(c);
      const kz = ring.size(bs); p0.addScaledVector(OUT[e], -.62 * kz); const drop = onStep ? (1 - fr) * RISE : 0, hop = onStep ? Math.abs(Math.sin(fr * Math.PI)) * .05 : 0; ball.position.set(p0.x, p0.y + drop + hop + .26 * kz, p0.z); ballSpin += dt * 6; ball.quaternion.setFromAxisAngle(new THREE.Vector3().crossVectors(Y, DIR[e]).negate(), ballSpin); ball.scale.setScalar(kz);
      if ((place.on === 'flight' || place.on === 'landing') && ball.position.distanceTo(gm.walker.pos) < 4.2) { ballBeside += dt; if (ballBeside > 9) gm.wonder('ball', ball.position); } else ballBeside = Math.max(0, ballBeside - dt * .4);
      for (let i = 0; i < 4; i++) { tesserae[i].p.copy(ringP(nearestDrawn(i + .5), 0)); }
      (world as any).debug = { giant, sitters, isles: ic, place, anchor, seam: ring.seam, gap: ring.gap(eye), closure: ring.closure, ball: ball.position };
    },
    camera(gm, dt) { const c = gm.orbit; if (c.overview > .2) { const min = .72 * c.overview; if (c.pitch < min) c.pitch += (min - c.pitch) * (1 - Math.exp(-dt * 4)); } },
  };
  const nearestDrawn = (s: number) => { const lo = ring.seam - 4; return lo + mod(s - lo, 4); };
  lay();
  return world;
}
