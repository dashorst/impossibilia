import * as THREE from 'three';
import { Geo } from '../engine/geo';
import { dome, flight, lantern, railing, tree, windowBay } from '../engine/kit';
import { strand } from '../engine/flora';
import { glowMaterial, inkMaterial, type WorldShader } from '../engine/material';
import { rng } from '../engine/noise';
import type { Game } from '../engine/game';

const K = 1.55, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
interface Leg { hip: THREE.Vector3; out: number; reach: number; at: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; t: number }

/**
 * Houseback: a giant relative of the wickstilts. Six stilts go down into the cloud, a village rides on its shoulders.
 * It walks one round for ever, slows down where somebody stands at the edge, and lowers its lamp to have a look.
 */
export class Houseback {
  readonly root = new THREE.Group(); private body = new THREE.Group(); private head = new THREE.Group(); private bones: THREE.InstancedMesh; private knees: THREE.InstancedMesh; private legs: Leg[] = []; private a: number; private speed = 2; private look = 0; private nod = 0; private first = true; readonly pos = V();
  constructor(ws: WorldShader, leaf: THREE.Material, private o: { center: THREE.Vector3; radius: number; height: number; floor: number; start?: number }) {
    this.a = o.start ?? 0; const R = rng(77), g = new Geo(77), l = new Geo(78), SLATE = '#3c4a70', CREAM = '#eadbb9', TERRA = '#bf5f3d', VERD = '#5b9187', GOLD = '#d9a94e';
    const m = inkMaterial(ws, { solid: true, castShadow: false, grain: .8 }), long = new THREE.Matrix4().makeScale(1, 1, 1.62);
    // ---- the shell: one hull, banded like a painted boat
    const prof: [number, number][] = Array.from({ length: 17 }, (_, i) => { const t = i / 16; return [5.1 * Math.pow(Math.sin(Math.min(1, t * 1.08) * Math.PI * .5), .62), -4.6 + 5.6 * t * t * .45 + 5.6 * t * .55]; }); prof[0][0] = 0;
    const band = (a: number, b: number, color: string, k = 1, flute = 0) => g.with({ color, vary: .02, rough: .7, collide: false }, () => g.lathe(prof.slice(a, b + 1).map(([r, y]) => [r * k, y] as [number, number]), 56, { flute }));
    g.mat4(long, () => { band(0, 9, SLATE, 1, .05); band(9, 11, TERRA, 1.012); band(11, 12, CREAM, 1.03); band(12, 15, SLATE, 1); band(15, 16, GOLD, 1.03); g.with({ color: CREAM, collide: false }, () => g.lathe([[5.24, 1], [5.4, 1.06], [5.4, 1.24], [5.2, 1.3], [0, 1.3]], 56)); });
    for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283, x = Math.cos(a) * 5.02, z = Math.sin(a) * 5.02 * 1.62; g.with({ color: i % 2 ? GOLD : CREAM, collide: false }, () => g.at(x, -.55, z, () => g.box(.5, .5, .1, 0, -.25, 0, .02), Math.PI / 2 - a, 1, 0, Math.PI / 4)); g.with({ color: i % 3 ? TERRA : VERD, collide: false }, () => g.at(x * 1.02, .3, z * 1.02, () => g.lathe([[0, -1.35], [.09, -1.25], [.04, -.95], [.03, 0], [0, 0]], 6))); }
    // ---- the village on its back
    const deck = 1.3; g.paint({ color: '#dcc39a', collide: false });
    for (let i = 0; i < 26; i++) { const a = (i + .5) / 26 * 6.283; if (Math.abs(Math.cos(a)) < .22 && Math.sin(a) > 0) continue; const p = V(Math.cos(a) * 5.05, 0, Math.sin(a) * 5.05 * 1.62), t = V(-Math.sin(a), 0, Math.cos(a) * 1.62), len = t.length() * 5.05 * 6.283 / 26; g.with({ color: CREAM }, () => g.at(p.x, deck, p.z, () => railing(g, len, { h: .8, step: .55, posts: i % 2 === 0 }), Math.atan2(-t.z, t.x))); }
    const house = (x: number, z: number, w: number, d: number, h: number, ry: number, wall: string, roof: string, y = deck) => g.at(x, y, z, () => {
      g.with({ color: wall }, () => { g.box(w, h, d, 0, 0, 0, .06); for (const s of [-1, 1]) g.at(0, h, s * (d / 2 - .08), () => g.extrude([[-w / 2, 0], [w / 2, 0], [0, w * .56]], .16)); });
      g.with({ color: roof, rough: .9 }, () => { for (const s of [-1, 1]) g.at(s * w * .27, h + w * .27, 0, () => g.box(w * .78, .14, d + .5, 0, -.02, 0, .03), 0, 1, 0, -s * .842); });
      const rows = Math.max(1, Math.round(h / 1.7)); for (let k = 0; k < rows; k++) for (const s of [-1, 1]) { const y = .55 + k * 1.6; for (const u of w > 2 ? [-.27, .27] : [0]) g.at(u * w, y, s * (d / 2), () => windowBay(g, .46, .82, { glow: R() < .75 ? 1.9 : 0, pane: '#f0a24c', frame: CREAM, shutters: R() < .5 ? VERD : undefined }), s < 0 ? Math.PI : 0); g.at(s * w / 2, y, 0, () => windowBay(g, .5, .85, { glow: R() < .7 ? 1.9 : 0, pane: '#f0a24c', frame: CREAM }), s * Math.PI / 2); }
      g.with({ color: '#a4705a' }, () => { g.box(.36, 1.1, .36, w * .22, h + w * .25, d * .2, .03); g.box(.46, .12, .46, w * .22, h + w * .25 + 1.1, d * .2, .02); });
    }, ry);
    house(-2.1, -4.6, 2.5, 2.9, 3.1, .12, '#e6cfa4', TERRA); house(1.9, -5, 2.1, 2.4, 4.3, -.2, '#dcb98c', '#4f6f7e'); house(-2.7, -.4, 2, 2.6, 2.2, 1.5, '#e9d9b8', '#4f6f7e'); house(2.7, -1.4, 1.9, 2.3, 2.9, .05, '#e2c7a0', TERRA); house(2.5, 2.4, 2.2, 2, 2, 1.45, '#ecdcc0', '#a34f35');
    g.at(-2.3, deck, 3.5, () => { g.with({ color: '#e0c79c' }, () => { g.cyl(1.05, 5, 0, 0, 0, 22); g.lathe([[1.05, 4.8], [1.35, 5], [1.35, 5.2], [1.1, 5.25]], 22); }); g.at(0, 5.2, 0, () => dome(g, 1.05, { color: VERD, ribs: 10 })); for (let k = 0; k < 4; k++) g.at(Math.cos(k * 1.9) * 1.02, .8 + k * 1, Math.sin(k * 1.9) * 1.02, () => windowBay(g, .42, .8, { glow: 1.9, pane: '#f0a24c', frame: CREAM }), Math.PI / 2 - k * 1.9); });
    g.at(0, deck, -7, () => flight(g, 5, 1.6, .17, .26)); for (const [x, z] of [[0, 5.6], [-.2, 1.4], [.4, -2.6], [-3.4, 1.7]]) g.at(x, deck, z, () => lantern(g, { post: 1.7, s: 1.5, glow: 9 }));
    const wood = new Geo(79); wood.at(.5, deck, .3, () => l.at(.5, deck, .3, () => tree(wood, l, { h: 6, r: .3, seed: 5, depth: 4, spread: .75, gnarl: .4, bark: '#6a4a38', leaf: ['#e8a32c', '#f2c14a', '#d9732a', '#c9562c'], density: 1.2, leafSize: .4 })));
    for (let i = 0; i < 46; i++) { const a = R() * 6.283, x = Math.cos(a) * 5.2, z = Math.sin(a) * 5.2 * 1.62; strand(l, R, V(x, deck, z), .8 + R() * 2.2, V(Math.cos(a), 0, Math.sin(a)), ['#8a9a3e', '#a9ab4a', '#6f8436', '#d98a3a'], .34, .24); }
    // lamps under the belly, washing between two houses
    for (let i = 0; i < 9; i++) { const z = (i / 8 - .5) * 10, x = Math.sin(i * 2.3) * 2.2, y = -3.4 + Math.abs(z) * .16, d = 1.4 + R() * 2.6; g.with({ color: '#8d7a5c' }, () => g.tube([V(x, y, z), V(x, y - d, z)], .025, 4)); g.at(x, y - d - .75, z, () => lantern(g, { s: 1.4, glow: 10 })); }
    { const A = V(-1.7, 4.6, -3.3), B = V(2.4, 5, -3.6), P = Array.from({ length: 9 }, (_, i) => A.clone().lerp(B, i / 8).add(V(0, -Math.sin(i / 8 * Math.PI) * .5, 0))); g.with({ color: CREAM }, () => g.tube(P, .015, 4)); for (let i = 1; i < 8; i++) { const p = P[i], w = .34, h = .6 + R() * .3; l.with({ color: R.pick(['#f3ead6', TERRA, VERD, GOLD, '#8fa4c8']), rough: .9, collide: false }, () => l.mesh([p.x - w / 2, p.y, p.z, p.x + w / 2, p.y, p.z, p.x + w / 2, p.y - h, p.z, p.x - w / 2, p.y - h, p.z], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3], { flex: [0, 0, 3, 3] })); } }
    g.with({ color: SLATE, rough: .7 }, () => g.tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return V(Math.sin(t * 3) * .3, -.6 + t * 1.2 + Math.max(0, t - .5) * 5, -7.6 - Math.sin(t * 2.2) * 3.4); }), (t) => .7 * (1 - t) + .1, 12)); g.with({ color: '#ffd08a', glow: 6 }, () => g.sphere(.24, .06, 3.3, -10.4, 10));
    const add = (x: Geo, mat: THREE.Material, to: THREE.Group) => { const q = new THREE.Mesh(x.build(), mat); q.frustumCulled = false; to.add(q); return q; }; add(g, m, this.body); add(wood, m, this.body); add(l, leaf, this.body);
    // ---- neck, face and lamp
    const HEAD: [number, number][] = Array.from({ length: 15 }, (_, i) => { const t = i / 14; return [1.18 * Math.pow(Math.sin(Math.PI * Math.pow(t, .82)), .72), -1.7 + 3.8 * t]; }); HEAD[14][0] = 0;
    const n = new Geo(80), NECK = [V(0, -.8, -.8), V(0, .6, 1.4), V(0, 2.8, 3), V(0, 5, 3.6), V(0, 6.6, 4.3)]; n.paint({ color: SLATE, rough: .65, vary: .02, collide: false }); const cv = new THREE.CatmullRomCurve3(NECK).getPoints(30);
    n.tube(cv, (t) => 1.25 - t * .8, 18); for (let i = 4; i < 30; i += 3) { const p = cv[i], t = cv[Math.min(30, i + 1)].clone().sub(cv[i - 1]).normalize(), q = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(Y, t), V(1, 1, 1)), r = 1.25 - i / 30 * .8; n.with({ color: i % 2 ? TERRA : GOLD }, () => n.mat4(q, () => n.lathe([[r, -.09], [r + .07, -.04], [r + .07, .04], [r, .09]], 20))); }
    n.at(0, 7, 5, () => { n.with({ color: SLATE }, () => n.at(0, 0, 0, () => n.lathe(HEAD, 36), 0, 1, .15)); n.with({ color: '#f0e4c8' }, () => n.at(0, .1, 1, () => n.lathe([[.72, -.4], [.76, -.04], [.72, .08], [.55, .23], [.3, .33], [0, .36]], 36), 0, 1, Math.PI / 2)); n.with({ color: '#15121a', rough: .08 }, () => n.sphere(.36, 0, .14, 1.16, 20)); for (const s of [-1, 1]) n.with({ color: GOLD }, () => n.at(s * 1.05, .1, .1, () => n.lathe([[.2, -.1], [.26, 0], [.2, .1], [0, .14]], 14), 0, 1, 0, -s * Math.PI / 2)); n.with({ color: '#8d7a5c' }, () => n.tube(new THREE.CatmullRomCurve3([V(0, 1.8, .25), V(0, 2.8, .35), V(0, 3.7, 1.1), V(0, 3.9, 2.2), V(0, 3.3, 2.9)]).getPoints(24), (t) => .1 - t * .06, 8)); });
    add(n, m, this.head); const w = new Geo(81); w.paint({ color: '#ffd08a', vary: 0, collide: false }); w.sphere(.42, 0, 9.82, 7.92, 18, 1.25); add(w, glowMaterial(ws, '#ffc777', 7), this.head); this.head.position.set(0, .2, 7.2); this.body.add(this.head);
    // ---- stilts: thigh and shin share one tapered shape
    const s = new Geo(82); s.paint({ color: '#56618a', rough: .8, vary: 0, collide: false }); s.lathe([[0, 0], [1, .004], [.86, .25], [.74, .6], [.7, .96], [.95, .99], [0, 1]], 12); for (let i = 1; i < 6; i++) s.with({ color: i % 2 ? GOLD : CREAM }, () => s.lathe([[.88 - i * .03, i / 6], [1.02 - i * .03, i / 6 + .003], [1.02 - i * .03, i / 6 + .012], [.88 - i * .03, i / 6 + .015]], 12));
    this.bones = new THREE.InstancedMesh(s.build(), m, 12); this.bones.frustumCulled = false; for (const z of [5, 0, -5]) for (const q of [-1, 1]) this.legs.push({ hip: V(q * (4.4 - Math.abs(z) * .1), -.7, z * 1.1), out: q, reach: 9 + Math.abs(z) * .3, at: V(), from: V(), to: V(), t: 1 });
    const kn = new Geo(83); kn.paint({ color: GOLD, rough: .4, vary: 0, collide: false }); kn.sphere(1, 0, 0, 0, 14); kn.with({ color: SLATE }, () => kn.lathe([[1.005, -.16], [1.05, 0], [1.005, .16]], 14)); this.knees = new THREE.InstancedMesh(kn.build(), m, 6); this.knees.frustumCulled = false;
    this.body.scale.setScalar(K); this.head.scale.setScalar(1.3); this.root.add(this.body, this.bones, this.knees);
  }
  /** Take it up and set it down elsewhere on its round. */
  put(a: number) { this.a = a; this.first = true; for (const k of this.legs) k.t = 1; }
  update(g: Pick<Game, 'time' | 'emit'> & { walker: { pos: THREE.Vector3 } }, dt: number) {
    const { center: c, radius: r, height: h, floor } = this.o, me = g.walker.pos, close = 1 - THREE.MathUtils.smoothstep(this.pos.distanceTo(me), 40, 70); this.speed += ((2.4 - 2 * close) - this.speed) * Math.min(1, dt * .5); this.a += this.speed / r * dt;
    const fwd = V(-Math.sin(this.a), 0, Math.cos(this.a)), side = V().crossVectors(Y, fwd), t = g.time; this.pos.set(c.x + Math.cos(this.a) * r, h + Math.sin(t * .55) * .5, c.z + Math.sin(this.a) * r);
    this.body.position.copy(this.pos); this.body.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, Y, fwd)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(t * .43) * .018, 0, Math.sin(t * .31) * .025))); this.body.updateMatrixWorld();
    const to = me.clone().sub(this.pos).normalize(), yaw = Math.max(-1.15, Math.min(1.15, Math.atan2(to.dot(side), to.dot(fwd)))) * close + Math.sin(t * .13) * .35 * (1 - close); this.look += (yaw - this.look) * Math.min(1, dt * .6); this.nod += ((close * .52 + Math.sin(t * .5) * .03) - this.nod) * Math.min(1, dt * .7); this.head.rotation.set(this.nod, this.look, 0, 'YXZ');
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), S = V(), bone = (i: number, a: THREE.Vector3, b: THREE.Vector3, w: number) => { const d = b.clone().sub(a), l = d.length(); this.bones.setMatrixAt(i, M.compose(a, q.setFromUnitVectors(Y, d.normalize()), S.set(w, l, w))); };
    this.legs.forEach((k, i) => {
      const rest = this.pos.clone().addScaledVector(side, k.out * (k.reach + 5) * K).addScaledVector(fwd, k.hip.z * 2.1).setY(floor), group = (i >> 1) + (i & 1) & 1; if (this.first) { k.at.copy(rest).addScaledVector(fwd, (group ? 1 : -1) * 2.5); }
      const busy = this.legs.some((o, j) => ((j >> 1) + (j & 1) & 1) !== group && o.t < .9); if (k.t >= 1 && k.at.distanceTo(rest) > 6.2 && !busy) { k.from.copy(k.at); k.to.copy(rest).addScaledVector(fwd, 5.4); k.t = 0; }
      if (k.t < 1) { k.t = Math.min(1, k.t + dt / 2.6); const e = k.t * k.t * (3 - 2 * k.t); k.at.lerpVectors(k.from, k.to, e); k.at.y += Math.sin(Math.PI * e) * 7; if (k.t === 1 && close > .15) g.emit('chime', { note: -12 - i % 3, far: true, level: .7 * close }); }
      const hip = this.body.localToWorld(k.hip.clone()), knee = hip.clone().addScaledVector(side, k.out * k.reach * .85 * K).lerp(V(k.at.x, hip.y, k.at.z), .35); knee.y = hip.y + 13 + (k.at.y - floor) * .45; bone(i * 2, hip, knee, .46); bone(i * 2 + 1, knee, k.at, .4); this.knees.setMatrixAt(i, M.compose(knee, q.identity(), S.setScalar(.62)));
    }); this.first = false; this.bones.instanceMatrix.needsUpdate = this.knees.instanceMatrix.needsUpdate = true;
  }
}
