import * as THREE from 'three';
import { bush, drift, strand } from '../../engine/flora';
import { Geo } from '../../engine/geo';
import { lantern, leafFold, pot } from '../../engine/kit';
import { inkMaterial, type WorldShader } from '../../engine/material';
import { rng } from '../../engine/noise';
import { clear, waterMaterial } from '../../engine/water';
import type { Game } from '../../engine/game';

/**
 * The four causeways of the stair, each with a character of its own: a pergola, flags, a rill with lights, and strings of lamps.
 * `o` takes the masonry, `l` everything that moves in the wind. In a causeway's frame x runs outwards from the terrace.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PALE = '#e2d0ae', TERRA = '#bf5f3d', VERD = '#5b9187', GOLD = '#d9b36a', WOOD = '#8a6244', CREAM = '#f3ead6';
const ONE = V(1, 1, 1);
export interface Way { m: THREE.Vector3; ry: number; len: number }

function pergola(o: Geo, l: Geo, len: number) {
  const R = rng(5), a = -len / 2 + 3, b = len / 2 - 3, h = 3.05, n = Math.round((b - a) / 3.2); o.with({ color: WOOD, rough: .9, vary: .1, collide: false }, () => {
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const x = a + (b - a) * i / n; o.box(.2, h, .2, x, 0, s * 1.12, .03); o.box(.34, .14, .34, x, 0, s * 1.12, .02); for (const q of [-1, 1]) if ((i || q > 0) && (i < n || q < 0)) o.at(x + q * .28, h - .55, s * 1.12, () => o.box(.09, .82, .09, 0, 0, 0, .015), 0, 1, 0, -q * .75); }
    for (const s of [-1, 1]) o.box(b - a + .9, .2, .14, (a + b) / 2, h, s * 1.12, .02); for (let x = a - .3; x <= b + .31; x += .62) o.box(.09, .16, 3.3, x, h + .2, 0, .015);
  });
  const green = ['#7f9440', '#9aa84c', '#5f7d39', '#b3a64a'], bloom = ['#cbb2ea', '#b596dc', '#e7d6f6', '#a583cf'];
  for (let i = 0; i < 1150; i++) { const x = a - .5 + R() * (b - a + 1), z = (R() - .5) * 3.5, y = h + .36 + R() * .22 - Math.abs(z) * .05; if (Math.sin(x * .9) * .5 + Math.sin(x * .37 + z) * .5 > .72) continue; leafFold(l, R, V(x, y, z), V(x, y - 1, z), .17 + R() * .12, R.pick(green), .8); }
  for (let i = 0; i < 120; i++) { const x = a + R() * (b - a), z = (R() - .5) * 2.9; strand(l, R, V(x, h + .2, z), Math.abs(z) > .8 ? .6 + R() * .9 : .35 + R() * .45, V(0, 0, Math.sign(z) * .25), R() < .68 ? bloom : green, .15, .11); }
  for (let i = 0; i < n; i++) o.at(a + (b - a) * (i + .5) / n, h - .5, 0, () => { o.with({ color: '#2d2a2e', collide: false }, () => o.box(.015, .55, .015, 0, .05, 0, 0)); lantern(o, { s: .8, glow: 8 }); });
}

function flags(o: Geo, l: Geo, len: number) {
  const R = rng(6), cols = [TERRA, CREAM, VERD, GOLD, '#8c4a5e', '#7f9bd0'], n = 9; for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const x = -len / 2 + 2.6 + (len - 5.2) * i / (n - 1) + s * .7, h = 4.3 + (i % 3) * .45 + (s > 0 ? .25 : 0);
    o.at(x, 0, s * 1.3, () => { o.with({ color: WOOD, rough: .8, collide: false }, () => { o.lathe([[.055, .92], [.04, h], [0, h]], 7); }); o.with({ color: GOLD, rough: .35, collide: false }, () => { o.sphere(.075, 0, h + .05, 0, 8); o.at(0, h + .1, 0, () => o.lathe([[.03, 0], [0, .22]], 6)); }); });
    const c = cols[(i * 2 + (s > 0 ? 3 : 0)) % cols.length], c2 = cols[(i * 2 + (s > 0 ? 3 : 0) + 1) % cols.length], L = 2.1 + R() * .8, w = .72, k = 12, P: number[] = [], N: number[] = [], F: number[] = [], C: number[] = [], I: number[] = [], A = new THREE.Color(c), B = new THREE.Color(c2);
    for (let j = 0; j <= k; j++) for (const e of [0, .33, .67, 1]) { const t = j / k, half = w * (1 - t * .35) * .5, y = h - .12 - w * .5 + (e - .5) * 2 * half - t * t * .5, col = (j >> 1) % 3 === 1 ? B : A; P.push(x + t * L * (e === 0 || e === 1 ? 1 : .93), y, s * 1.3 + Math.sin(t * 5 + i) * .1 * t); N.push(0, 0, 1); F.push(t * 7); C.push(col.r, col.g, col.b); }
    for (let j = 0; j < k; j++) for (let e = 0; e < 3; e++) { const q = j * 4 + e; I.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); } l.with({ rough: .95, vary: .03, collide: false }, () => l.mesh(P, N, I, { flex: F, colors: C }));
  }
}

function rill(o: Geo, len: number) {
  const R = rng(8), L = len - 1.2, k = Math.round(L / .3); for (let i = 0; i < k; i++) for (const s of [-1, 1]) { const x = -L / 2 + (i + .5) * L / k; o.with({ color: R.pick(['#2f7f86', '#3f97a0', '#256a78', '#d9b36a', '#4aa3a0']), vary: .12, rough: .35, collide: false }, () => o.box(L / k - .015, .012, .27, x, 0, s * .14, 0)); }
  const n = Math.round(L / 1.1); for (let i = 0; i < n; i++) for (const s of [-1, 1]) o.with({ color: PALE, vary: .07, collide: false }, () => o.box(L / n - .02, .075, .13, -L / 2 + (i + .5) * L / n, 0, s * .35, .02));
}

function strings(o: Geo, len: number) {
  const n = 6, xs = Array.from({ length: n + 1 }, (_, i) => -len / 2 + 2 + (len - 4) * i / n), h = 3.3; xs.forEach((x, i) => { const s = i % 2 ? 1 : -1; o.at(x, 0, s * 1.3, () => o.with({ color: '#3a3436', rough: .5, collide: false }, () => { o.lathe([[.07, .9], [.045, 1.1], [.035, h], [.06, h + .05], [0, h + .16]], 7); })); });
  const cable = (a: THREE.Vector3, b: THREE.Vector3, sag: number, k: number) => { const at = (t: number) => a.clone().lerp(b, t).add(V(0, -Math.sin(t * Math.PI) * sag, 0)); o.with({ color: '#3a3436', collide: false }, () => o.tube(Array.from({ length: 11 }, (_, i) => at(i / 10)), .012, 4)); for (let i = 1; i < k; i++) { const p = at(i / k); o.with({ color: ['#ffc26a', '#ffd9a0', '#ff9d5a'][i % 3], glow: 7, vary: 0, collide: false }, () => o.at(p.x, p.y - .1, p.z, () => o.lathe([[0, -.075], [.05, -.03], [.055, .02], [.025, .07], [0, .08]], 8))); } };
  for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; cable(V(xs[i], h, s * 1.3), V(xs[i + 1], h, -s * 1.3), .55, 11); if (i < n - 1) cable(V(xs[i], h, s * 1.3), V(xs[i + 2], h, s * 1.3), .8, 15); }
}

/** Plants in the pots along the galleries. */
export function potted(o: Geo, l: Geo, R: () => number) { pot(o, .24, TERRA); l.with({ collide: false }, () => { const q = [['#e6603f', '#f3b9a4'], ['#fbd66a', '#fff3dd'], ['#c45a86', '#f3c9dc'], ['#e98a2f', '#ffd9a0']][R() * 4 | 0]; l.at(0, .3, 0, () => bush(l, R, .27, .34, .27, ['#6f8436', '#8a9a3e', '#55702f'], q, .42)); }); }

export function dress(o: Geo, l: Geo, ways: Way[]) {
  const make = [pergola, flags, (a: Geo, _: Geo, n: number) => rill(a, n), (a: Geo, _: Geo, n: number) => strings(a, n)];
  ways.forEach((w, e) => o.at(w.m.x, 0, w.m.z, () => l.at(w.m.x, 0, w.m.z, () => make[e](o, l, w.len), w.ry), w.ry));
}

/** The water of the rill and the little lights that float along it into the basin. */
export function rillWater(ws: WorldShader, game: Game, w: Way, basin: THREE.Vector3): THREE.Object3D[] {
  const L = w.len - 1.2, n = 40, g = new THREE.PlaneGeometry(L, .56, n, 1).rotateX(-Math.PI / 2), u = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getY(i) - .5) * .56, u.getX(i) * L);
  const m = clear(new THREE.Mesh(g, waterMaterial(ws, game.pipe, { deep: '#12405a', shallow: '#7cc6c4', clarity: 2.2, ripple: .12, foam: .1, speed: 1.4 }))); m.position.set(w.m.x, .055, w.m.z); m.rotation.y = w.ry;
  const d = V(1, 0, 0).applyAxisAngle(V(0, 1, 0), w.ry), s = V(0, 0, 1).applyAxisAngle(V(0, 1, 0), w.ry), A = w.m.clone().addScaledVector(d, -L / 2), f = (x: number) => x.toFixed(3);
  const boats = drift(ws, 26, { colors: ['#ffc26a', '#ffd9a0', '#ff9d5a'], size: .045, period: 34, glow: 5, shape: 'mote', path: `pos = vec3(${f(A.x)}, .1, ${f(A.z)}) + vec3(${f(d.x)}, 0., ${f(d.z)}) * t * ${f(L)} + vec3(${f(s.x)}, 0., ${f(s.z)}) * (rnd.y - .5) * .34 * (1. + .3 * sin(t * 40.)); pos.y += .015 * sin(uTime * 2. + rnd.z * 9.);` });
  const pool = drift(ws, 22, { colors: ['#ffc26a', '#ffd9a0', '#ff9d5a'], size: .06, period: 40, glow: 5, shape: 'mote', path: `float a = rnd.x * 6.283 + t * 1.5, r = .7 + rnd.y * 3.2; pos = vec3(${f(basin.x)}, .3, ${f(basin.z)}) + vec3(cos(a) * r, .02 * sin(uTime * 1.6 + rnd.z * 9.), sin(a) * r);` });
  return [m, boats, pool];
}

/** Bells in the ring of arches: whoever walks under one sets it swinging. */
export class ArchBells {
  readonly mesh: THREE.InstancedMesh; private s: { swing: number; v: number; near: boolean }[];
  constructor(ws: WorldShader, private at: { p: THREE.Vector3; ry: number }[]) {
    const g = new Geo(12); g.paint({ color: GOLD, rough: .3, vary: 0, collide: false }); g.lathe([[0, -.62], [.05, -.62], [.13, -.66], [.17, -.86], [.2, -1.05], [.27, -1.16], [.25, -1.17], [.17, -1.04], [0, -.95]], 22); g.with({ color: '#8d7a5c' }, () => { g.box(.02, .66, .02, 0, -.64, 0, 0); g.sphere(.045, 0, -1.17, 0, 8); }); g.with({ color: TERRA }, () => g.lathe([[.186, -.93], [.196, -.94], [.2, -.99], [.192, -1]], 22));
    this.mesh = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { surface: 's.metal = .6;', side: THREE.DoubleSide }), at.length); this.mesh.frustumCulled = false; this.s = at.map(() => ({ swing: 0, v: 0, near: false }));
  }
  update(g: Game, dt: number) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'); this.at.forEach((a, i) => {
      const s = this.s[i], d = Math.hypot(g.walker.pos.x - a.p.x, g.walker.pos.z - a.p.z), near = d < 1.15; if (near && !s.near && g.walker.speed > .3) { s.v += 2.6; g.emit('chime', { note: i, far: false, level: .8 }); } s.near = near;
      s.v += (-9 * s.swing - .5 * s.v) * dt; s.swing += s.v * dt; e.set(s.swing * .5 + Math.sin(g.time * .9 + i) * .02, a.ry, 0); this.mesh.setMatrixAt(i, M.compose(a.p, q.setFromEuler(e), ONE)); }); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
