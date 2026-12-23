import * as THREE from 'three';
import { Foldwings, Wickstilt, type Ground } from '../../creatures/creatures';
import type { Game } from '../../engine/game';
import { Geo } from '../../engine/geo';
import { inkMaterial, type InkMaterial, type InkOptions, type WorldShader } from '../../engine/material';
import { LAYER } from '../../engine/pipeline';
import type { Lamp } from '../../engine/world';
import { cupling, CUPLING } from '../canal/life';
import { brollyGeo } from '../city/build';
import { medusa } from '../gyroid/landmarks';
import { scrollSnail, SNAIL } from '../paper/life';
import { Ink, solidPrint } from '../paper/print';
import { crab, CRAB } from '../town/life';
import { moth, MOTH } from '../w03-house';
import { dandle } from '../w05-meadow';
import { VEIL, veilbell } from '../w07-disc';
import { along, frame, locate, point, rise, SHEETS } from './tape';

const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z), Y = V(0, 1, 0), PI = Math.PI, ease = (k: number, dt: number) => 1 - Math.exp(-k * dt), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** One animal in the train: where it is on the tape, which way it looks (0 is up the numbers), how fast it goes. */
interface Beast { world: number; fly: boolean; long: number; side: number; s: number; v: number; y: number; yaw: number; go: number; step: number; joined: boolean; show: (b: Beast, g: Game, dt: number) => void }
const HERD: InkOptions = { side: THREE.DoubleSide, solid: true, grain: .2, hatch: .3, translucency: .5, vertex: '{ float br = sin(uTime * 2. + vSeed * 20.) * .012; vec3 c = vec3(0., .66, 0.); if (aMat.z > 0.) p = c + (p - c) * (1. + br * 2.) + vec3(sin(uTime * 2.4 + p.y * 9. + vSeed * 40.), 0., cos(uTime * 2.1 + p.x * 9.)) * .012; }' };
const VEILS: InkOptions = { side: THREE.DoubleSide, solid: true, castShadow: false, hatch: 0, grain: 0, vertex: '{ float beat = sin(uTime * 1.3 + vSeed * 60.); p.xz *= 1. + .1 * beat * (1. - aMat.z); p.x += aMat.z * sin(uTime * 1.2 + p.y * 2.2 + vSeed * 9.) * .22; p.z += aMat.z * cos(uTime * .9 + p.y * 1.9) * .22; p.y *= 1. - .06 * beat; }', surface: 'float fr = pow(1. - sat(abs(dot(s.N, normalize(uEye - vW)))), 1.6); s.emissive = s.albedo * (.2 + fr * 1.3) + s.albedo * vMat.y; s.albedo *= .25;' };

/** These animals move, so their seed comes from their number and not from where they stand. */
const own = (o: InkOptions): InkOptions => ({ ...o, solid: true, vertex: `vSeed = hash11(float(gl_InstanceID) + .5); ${o.vertex ?? ''}` });

/** Whoever lives in a world waits beside the road behind its sheet, and falls in behind the walker when they have come by. */
export class Parade {
  readonly lamps: Lamp[] = []; private all: Beast[] = []; private line: Beast[] = []; private walked = 0; private last: number | null = null; private face = 1; private back = 0; private pal: Beast | null = null; private wait = 14; private still = 0; private cast: THREE.Mesh[] = [];
  constructor(private scene: THREE.Scene, private ws: WorldShader, paper: WorldShader, order: string[], private spot: (k: number) => number) { order.forEach((key, k) => (this as unknown as Record<string, (k: number, p: WorldShader) => void>)[key](k, paper)); }
  /** How much of the train has gathered, 0 to 1. */
  get gathered() { return new Set(this.line.map((b) => b.world)).size / SHEETS; }

  private add(world: number, n: number, o: { fly?: boolean; long?: number }, show: (i: number) => Beast['show']) { for (let i = 0; i < n; i++) { const j = this.all.filter((b) => b.world === world).length, side = (world + j) % 2 ? 1 : -1; this.all.push({ world, fly: o.fly ?? false, long: o.long ?? 1, side, s: this.spot(world) + 11 + j * 1.9, v: side * (o.fly ? 3.4 : 1.7), y: o.fly ? 1.9 + (j % 3) * .7 : 0, yaw: PI - side * .6, go: 0, step: j, joined: false, show: show(i) }); } }
  private many(world: number, n: number, geo: THREE.BufferGeometry, mat: THREE.Material, o: { fly?: boolean; long?: number; size: number; turn?: number; tints?: string[] }, extra?: (b: Beast, i: number, dt: number) => number) {
    const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; this.scene.add(m); if ((m.material as InkMaterial).shadowTwin) this.cast.push(m); for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(o.tints?.[i % o.tints.length] ?? '#ffffff'));
    this.add(world, n, o, (i) => (b, _g, dt) => { const hop = extra?.(b, i, dt) ?? 0, k = o.size * (1 + .12 * ((i * .618) % 1)); m.setMatrixAt(i, this.stand(b, hop, o.turn ?? 0, k)); m.instanceMatrix.needsUpdate = true; }); return m;
  }
  private stand(b: Beast, hop: number, turn: number, k: number) { const f = frame(b.s); return new THREE.Matrix4().makeBasis(f.a, f.n, f.t).setPosition(f.p).multiply(new THREE.Matrix4().compose(V(b.v, b.y + hop + (b.fly ? 0 : rise(b.v)), 0), new THREE.Quaternion().setFromAxisAngle(Y, b.yaw + turn), V(k, k, k))); }
  private attr(m: THREE.InstancedMesh, name: string, size: number) { const a = new THREE.InstancedBufferAttribute(new Float32Array(m.count * size), size); a.setUsage(THREE.DynamicDrawUsage); m.geometry.setAttribute(name, a); return a; }
  private geo(f: (g: Geo) => void) { const g = new Geo(5); g.paint({ collide: false }); f(g); return g.build(); }

  private stair(k: number) {
    const ground: Ground = (p) => { const q = locate(p, near), v = Math.max(-2.3, Math.min(2.3, q.v)), f = frame(q.s); return { p: f.p.addScaledVector(f.a, v).addScaledVector(f.n, rise(v)), up: f.n }; }; let near = 0;
    this.add(k, 2, { long: 1.3 }, (i) => { const w = new Wickstilt(this.ws, point(this.spot(k) + 11, 1.7), [.86, .72][i], ['#5a2f2a', '#2b4a63'][i], 7 + i * 12); w.root.children.slice(1).forEach((o) => { o.userData.noShadow = true; }); this.scene.add(w.root); this.lamps.push(w.lamp); return (b, g, dt) => { w.root.visible = g.orbit.overview < .95; near = b.s; const f = frame(b.s), fwd = f.t.clone().multiplyScalar(Math.cos(b.yaw)).addScaledVector(f.a, Math.sin(b.yaw)); w.lead(g.time, { p: f.p.addScaledVector(f.a, b.v).addScaledVector(f.n, rise(b.v)), up: f.n, fwd }, Math.abs(b.go), this.still > 2.5 && b === this.line[0] ? .8 : 0, ground, dt); }; });
  }
  private canal(k: number) { let a: THREE.InstancedBufferAttribute; const m = this.many(k, 3, this.geo(cupling), inkMaterial(this.ws, own(CUPLING)), { size: 1.7, long: .8, turn: -PI / 2 }, (b, i) => { a.setXYZW(i, b.step * 5, Math.min(1, Math.abs(b.go)), 1, .16 * Math.sin(b.step * 2.5) * Math.min(1, Math.abs(b.go))); a.needsUpdate = true; return 0; }); a = this.attr(m, 'aCup', 4); }
  private house(k: number) { this.many(k, 4, this.geo(moth), inkMaterial(this.ws, own(MOTH)), { fly: true, size: 1.7 }); }
  private city(k: number) { this.many(k, 3, brollyGeo(), inkMaterial(this.ws, { side: THREE.DoubleSide, solid: true, grain: .1, translucency: .9, vertex: 'vSeed = 0.;', surface: 'if (vMat.y < .1 && vP.y > -.15) s.emissive += vCol * .5 * (1. - smoothstep(0., .5, length(vP.xz)));' }), { fly: true, size: 1.5, tints: ['#ff8a8a', '#ffd07a', '#8fe8d0'] }); }
  private meadow(k: number) { this.many(k, 2, this.geo(dandle), inkMaterial(this.ws, own(HERD)), { size: 1.15, long: 1.2 }, (b) => Math.abs(Math.sin(b.step * 2.4)) * .1 * Math.min(1, Math.abs(b.go))); }
  private town(k: number) { let p: THREE.InstancedBufferAttribute; const up = [0, 0, 0], m = this.many(k, 3, this.geo(crab), inkMaterial(this.ws, own(CRAB)), { size: 1, long: 1.3, turn: PI / 2 }, (b, i, dt) => { up[i] += ((b.joined && (Math.abs(b.go) > .1 || this.still < 3) ? 1 : 0) - up[i]) * ease(6, dt); p.setXYZ(i, up[i], b.step * 4.5, Math.min(1, Math.abs(b.go))); p.needsUpdate = true; return 0; }); p = this.attr(m, 'aPh', 3); const kind = this.attr(m, 'aKind', 1); for (let i = 0; i < 3; i++) kind.setX(i, i); }
  private disc(k: number) { this.many(k, 3, this.geo((g) => g.with({ color: '#ffffff', rough: .3, vary: 0 }, () => veilbell(g))), inkMaterial(this.ws, own(VEILS)), { fly: true, size: .85, tints: VEIL }); }
  private paper(k: number, paper: WorldShader) { const g = new Ink(9); scrollSnail(g); this.many(k, 1, g.build(), solidPrint(paper, SNAIL), { size: .95, long: 2.6, turn: -PI / 2 }); }
  private gyroid(k: number) { this.many(k, 3, this.geo(medusa), inkMaterial(this.ws, own({ ...VEILS, surface: 's.emissive += s.albedo * .25;' })), { fly: true, size: 1.25 }); }
  private tower(k: number) {
    const o = new THREE.Group(), flock = new Foldwings(this.ws, 11, { center: V(0, 0, 0), radius: 4.6, height: 2, colors: ['#ffffff', '#ffd9c4', '#cfe0ff', '#f6e3a8'], size: .85 }), inv = new THREE.Matrix4(), me = { pos: V(), up: Y }; o.matrixAutoUpdate = false; o.add(flock.mesh); this.scene.add(o);
    this.add(k, 1, { fly: true }, () => (b, g, dt) => { const f = frame(b.s); o.matrix.makeBasis(f.a, f.n, f.t).setPosition(f.p.addScaledVector(f.n, 6.4)); me.pos.copy(g.walker.pos).applyMatrix4(inv.copy(o.matrix).invert()); flock.update({ time: g.time, walker: me }, dt); });
  }

  update(g: Game, here: number, dt: number) {
    const step = this.last === null ? 0 : along(here, this.last), speed = g.walker.speed; this.last = here; if (Math.abs(step) < 3) this.walked += Math.abs(step); this.back = step * this.face < 0 ? this.back - step * this.face : Math.max(0, this.back - Math.abs(step)); if (this.back > 3) { this.face = -this.face; this.back = 0; } this.still = speed > .4 ? 0 : this.still + dt;
    for (const b of this.all) if (!b.joined && Math.abs(along(here, b.s)) < 2.6) { b.joined = true; this.line.unshift(b); }
    if (speed > 1 && (this.wait -= dt) < 0) { const some = this.line.filter((b) => !b.fly && b.long < 2); this.pal = this.pal ? null : some[Math.floor(this.walked) % Math.max(1, some.length)] ?? null; this.wait = this.pal ? 9 : 16; }
    // nobody walks where the lens is: the train is open there, and what goes before it keeps to the sides
    const lens = locate(g.orbit.cam.position, here), low = lens.y < 4.5 && Math.abs(lens.v) < 5, gap = low ? -this.face * along(lens.s, here) : -9;
    let slot = 1.9, wing = 0; const top = Math.max(4.6, speed * 1.35);
    for (const b of this.line) {
      const by = b === this.pal, off = along(b.s, here); let want: number, v: number, y = 0;
      if (b.fly) { const n = wing++; want = -this.face * (.5 + (n >> 1) * 1.5); v = b.side * (3.2 + (n % 3) * .55 + .3 * Math.sin(g.time * .7 + n)); const aside = b.v - lens.v, room = 3.2 - Math.hypot(along(b.s, lens.s), aside); if (low && room > 0) v += Math.sign(aside) * room; y = 1.7 + (n * .618 % 1) * 1.7 + .3 * Math.sin(g.time * 1.1 + n * 2); }
      else { if (!by) { if (slot + b.long > gap - 2.4 && slot < gap + 1.4) slot = gap + 1.4; slot += b.long / 2; want = -this.face * slot; slot += b.long / 2 + .3; } else want = this.face * .5; const past = Math.abs(off) < 1.7 || off * want < 0; v = b.side * (by || past ? 1.75 : -want * this.face < gap ? 1.5 : .5 + .25 * Math.sin(g.time * .3 + b.world)); }
      const d = want - off, lazy = Math.abs(d) < .3 && speed < .4 ? 0 : Math.max(-top, Math.min(top, d * 1.7 + (speed > .4 ? Math.sign(step) * speed * .85 : 0))), was = b.v; b.go += (lazy - b.go) * ease(5, dt); b.s += b.go * dt; b.v += Math.max(-2.2 * dt, Math.min(2.2 * dt, (v - b.v) * ease(2.2, dt))); b.y += (y - b.y) * ease(1.4, dt); b.step += Math.abs(b.go) * dt;
      const eye = Math.atan2(-b.v, -off) + Math.sin(g.time * .55 + b.world * 2.1 + b.side) * .8, aim = Math.abs(b.go) > .35 ? Math.atan2((b.v - was) / Math.max(dt, 1e-3), b.go) : eye; b.yaw += wrap(aim - b.yaw) * ease(Math.abs(b.go) > .35 ? 5 : 1.8, dt);
    }
    const far = g.orbit.overview > .9; for (const m of this.cast) if (far) m.layers.disable(LAYER.shadow); else m.layers.enable(LAYER.shadow); // from there nobody sees whose shadow it is
    for (const b of this.all) { if (!b.joined) { const off = along(b.s, here); if (Math.abs(off) < 16) b.yaw += wrap(Math.atan2(-b.v, -off) - b.yaw) * ease(2, dt); } b.show(b, g, dt); }
  }
}
