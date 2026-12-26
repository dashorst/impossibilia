import * as THREE from 'three';
import type { Game } from '../../engine/game';
import { Geo } from '../../engine/geo';
import type { WorldShader } from '../../engine/material';
import { drift } from '../../engine/flora';
import { EVE } from './evening';
import { C, roof } from './garden';
import { HALF_WATER, type Ring, type RingGeo } from './ring';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, mod = (a: number, n: number) => ((a % n) + n) % n;
/** How far the water sinks where nothing comes down any more. What is left stands in the bed. */
export const EBB = .86;

/**
 * How much water there is, all the way round. The stream carries its own height along: a gate that is shut sends a dry stretch down, and
 * because this canal has no other source than its own end, that stretch comes back from above. A cupful let through grows on the way
 * round until the canal is full again.
 */
export class Flow {
  static readonly SPEED = 11; private static readonly N = 568; private static readonly CUP = .14; /** Metres of dry bed that have to come round before it counts. */ private static readonly ENOUGH = 5;
  private v = new Float32Array(Flow.N).fill(1); private ds: number; private moved = 0; private next: number; private came = 0; private sent = 0; private lead = -1; private high: boolean[];
  /** 0 open, 1 shut. */ shut = 0; /** Set for one step when the dry stretch arrives from upstream. */ arrived = false; /** The whole canal at a glance. */ mean = 1;
  readonly uLevel: { value: THREE.Vector4[] };
  constructor(private ring: Ring, readonly at: number) { this.ds = ring.L / Flow.N; this.next = Math.ceil(at / this.ds); this.high = ring.weirs.map(() => true); this.from = new Float32Array(ring.cells.length).fill(1); this.to = new Float32Array(ring.cells.length).fill(1); this.uLevel = { value: ring.cells.map((c) => new THREE.Vector4(1, 1, 1 / c.len, 0)) }; }
  /** What the surface shows at the beginning and at the end of every piece of the canal. It follows the stream a little later and over a few metres, for a step in it would drop whole pieces at once. */
  private from: Float32Array; private to: Float32Array;
  /** The same as the surface shows it: 1 where the canal is full, 0 where it has run dry. */
  level(s: number) { const i = this.ring.index(s), c = this.ring.cells[i], t = (mod(s, this.ring.L) - c.s0) / c.len; return this.from[i] * (1 - t) + this.to[i] * t; }
  /** Around s, but only on this side of the gate: there it is full on the one side and dry on the other. */
  private about(s: number, side: number) { const g = mod(s - this.at + this.ring.L / 2, this.ring.L) - this.ring.L / 2, after = Math.abs(g) < .01 ? side > 0 : g > 0; let sum = 0; for (let k = -2; k <= 2; k++) { const o = g + k * .8; sum += this.stream(this.at + (after ? Math.max(.4, o) : Math.min(-.4, o))); } return sum / 5; }
  private stream(s: number) { const x = mod(s - this.moved, this.ring.L) / this.ds, i = Math.floor(x), f = x - i; return this.v[i % Flow.N] * (1 - f) + this.v[(i + 1) % Flow.N] * f; }
  /** How far round the front of the dry stretch has come, 0 while there is none. */
  get part() { return this.lead > 0 ? Math.min(1, this.lead / this.ring.L) : 0; }
  step(dt: number, weir: (i: number, full: boolean) => void) {
    const { v, ds, ring } = this, { N, CUP } = Flow; this.arrived = false; this.moved += Flow.SPEED * dt; let sum = 0; for (let i = 0; i < N; i++) { if (v[i] > .1 && v[i] < 1) v[i] = Math.min(1, v[i] + dt * .45 * v[i] * (1.04 - v[i])); sum += v[i]; } this.mean = sum / N;
    for (const to = Math.ceil((this.at - this.moved) / ds); this.next > to;) { // everything that passed the gate in this step
      const i = mod(--this.next, N), was = v[i]; if (was < CUP * .8) { this.came += ds; if (this.came >= Flow.ENOUGH && this.came - ds < Flow.ENOUGH) this.arrived = true; } else this.came = 0;
      v[i] = this.shut > .9 ? 0 : Math.max(CUP, was * (1 - this.shut)); if (v[i] === 0) this.sent += ds;
    }
    if (this.shut > .9 && this.lead < 0) { this.lead = 0; this.sent = 0; } if (this.lead >= 0) { this.lead += Flow.SPEED * dt; if (this.lead > ring.L + 12 && this.shut < .1 || this.shut < .1 && this.sent < Flow.ENOUGH) this.lead = -1; }
    ring.weirs.forEach((w, i) => { const l = this.stream(w); if (this.high[i] ? l < .3 : l > .6) { this.high[i] = !this.high[i]; weir(i, this.high[i]); } });
    const k = 1 - Math.exp(-dt * 4); ring.cells.forEach((c, i) => { const a = this.from[i] += (this.about(c.s0, 1) - this.from[i]) * k, b = this.to[i] += (this.about(c.s0 + c.len, -1) - this.to[i]) * k; this.uLevel.value[i].set(a, b, 1 / c.len, Math.min(1, Math.max(0, a - b) * 2.4)); });
  }
}
/** Lowers the water of the ring to its level and lets it stand still where it is low. Before `onRing`. */
export const flowGlsl = (n: number) => `
#ifdef attribute
uniform vec4 uLevel[${n}]; out vec2 vLevel;
void ebb(inout vec3 p){ vec4 l = uLevel[int(aRing.x + .5)]; float t = aRing.y * l.z; vLevel = vec2(mix(l.x, l.y, t), l.w); p.y -= (1. - vLevel.x) * ${EBB.toFixed(2)}; }
#else
in vec2 vLevel;
#endif
`;

/** A gate over the stream, held up by two round stones on the towpath: it comes down when somebody stands on one of them, and goes up when they step off. */
export class Sluice {
  private leaf: THREE.Mesh; private chain: THREE.Mesh; private wheel: THREE.Mesh; private stones: THREE.InstancedMesh; private vy = 0; /** 1 up, 0 down. */ private h = 1; private sunk = [0, 0]; private splash = EVE.uSplash.value.set(0, -500, 0, 9);
  static readonly STONE = 2.74; static readonly R = .7; private static readonly UP = 2.5; private static readonly DOWN = -1.22;
  constructor(scene: THREE.Scene, ws: WorldShader, stone: THREE.Material, private ring: Ring, rg: RingGeo, readonly at: number) {
    const W = HALF_WATER, add = <T extends THREE.Object3D>(m: T) => { m.frustumCulled = false; scene.add(m); return m; };
    rg.obj(at, 0, (g) => g.with({ collide: false }, () => {
      for (const s of [-1, 1]) { g.with({ color: C.pale, vary: .06 }, () => { g.box(.62, 1.5, .4, 0, -1.3, s * (W - .02), .05); g.at(0, .2, s * (W + .02), () => g.lathe([[.24, 0], [.25, .1], [.15, .2]], 14)); });
        g.with({ color: C.coral, rough: .5, vary: .03 }, () => { g.box(.17, 4.2, .17, 0, .2, s * (W + .02), .03); g.box(.1, .1, 1.1, 0, 3.52, s * (W + .75), .02); g.tube([V(0, 2.9, s * (W + .08)), V(0, 3.3, s * (W + .5)), V(0, 3.55, s * (W + 1.1))], .045, 6); });
        // from the arm over the towpath a chain hangs down to the stone
        g.with({ color: C.gold, rough: .35 }, () => { g.tube(Array.from({ length: 64 }, (_, i) => V(0, .06 + i / 63 * 3.45, s * (Sluice.STONE + .5))), (t) => .017 + .011 * Math.abs(Math.sin(t * 100)), 5); g.sphere(.085, 0, 3.52, s * (Sluice.STONE + .5), 10); }); }
      g.with({ color: C.coral, rough: .5, vary: .03 }, () => { g.box(.24, .24, W * 2 + 1, 0, 4.18, 0, .04); g.box(.12, .12, W * 2, 0, 3.78, 0, .02); }); g.at(0, 4.45, 0, () => roof(g, 2.45, .82, .72, { lift: .34, ridge: 1.75 }), Math.PI / 2);
    }));
    // the leaf: green boards in a gilt frame, a ring cut through them
    const l = new Geo(101); l.paint({ collide: false }); { const hole = Array.from({ length: 40 }, (_, i): [number, number] => [Math.cos(i / 40 * TAU) * .4, .95 + Math.sin(i / 40 * TAU) * .4]), w = W - .14; l.at(0, 0, 0, () => { l.with({ color: C.tile, rough: .4, vary: .05 }, () => l.extrude([[-w, 0], [w, 0], [w, 1.5], [-w, 1.5]], .11, { holes: [hole] })); l.with({ color: C.gold, rough: .3 }, () => { for (const y of [0, 1.42]) l.box(w * 2 + .04, .1, .19, 0, y, 0, .02); for (const x of [-w, w]) l.box(.1, 1.5, .19, x, 0, 0, .02); l.extrude(hole.map(([x, y]): [number, number] => [x * 1.2, .95 + (y - .95) * 1.2]), .18, { holes: [hole] }); for (const s of [-1, 1]) l.box(.05, .75, .15, s * 1.0, .58, 0, .015); }); }, Math.PI / 2); }
    this.leaf = add(new THREE.Mesh(l.build(), stone)); const c = new Geo(102); c.paint({ collide: false, color: C.gold, rough: .35 }); for (const s of [-1, 1]) c.tube(Array.from({ length: 40 }, (_, i) => V(0, i / 39, s * .95)), (t) => .018 + .01 * Math.abs(Math.sin(t * 62)), 5); this.chain = add(new THREE.Mesh(c.build(), stone));
    const w = new Geo(103); w.paint({ collide: false, color: C.gold, rough: .32, vary: .03 }); w.at(0, 0, 0, () => { for (const x of [-.24, .24]) { w.tube(Array.from({ length: 41 }, (_, i) => V(x, Math.cos(i / 40 * TAU) * .62, Math.sin(i / 40 * TAU) * .62)), .045, 7); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; w.tube([V(x, 0, 0), V(x, Math.cos(a) * .8, Math.sin(a) * .8)], .026, 5); w.sphere(.05, x, Math.cos(a) * .82, Math.sin(a) * .82, 8); } w.sphere(.11, x, 0, 0, 12); } }); this.wheel = add(new THREE.Mesh(w.build(), stone));
    const p = new Geo(104); p.paint({ collide: false, color: C.pale, vary: .03 }); p.lathe([[Sluice.R, -.22], [Sluice.R, -.05], [Sluice.R - .05, 0], [0, 0]], 40); p.with({ color: C.gold, rough: .3 }, () => { for (const r of [.52, .2]) p.lathe([[r + .035, -.01], [r + .03, .012], [r - .03, .012], [r - .035, -.01]], 40); for (let i = 0; i < 3; i++) p.tube(Array.from({ length: 9 }, (_, k) => { const a = i / 3 * TAU + k / 8 * 1.3, r = .22 + k / 8 * .28; return V(Math.cos(a) * r, .004, Math.sin(a) * r); }), .018, 5); }); this.stones = add(new THREE.InstancedMesh(p.build(), stone, 2));
    add(drift(ws, 130, { colors: ['#f4fffb', '#cdf3e6'], size: .03, period: 1, shape: 'mote', glow: 1.1, path: 'float a = hash11(float(gl_InstanceID) * 3.7 + 2.) * 6.283, q = hash11(float(gl_InstanceID) * 5.1 + 4.), h = hash11(float(gl_InstanceID) * 7.7 + 8.), T1 = uSplash.w; t = .5; pos = T1 > 1.1 ? vec3(0., -500., 0.) : uSplash.xyz + uSplashK * vec3(cos(a) * (.5 + 1.5 * q) * T1, (2. + 3. * h) * T1 - 5.5 * T1 * T1, sin(a) * (.5 + 1.5 * q) * T1);' }));
  }
  /** Drops flying up from a place in the scene. */
  spray(p: THREE.Vector3, high = 1) { this.splash.set(p.x, p.y, p.z, 0); EVE.uSplashK.value = high; }
  /** How far down the gate is, 0 to 1. */
  get shut() { return 1 - this.h; }
  /** Which of the two stones somebody at (s, v) on the towpath stands on, or -1. */
  on(s: number, v: number) { const x = mod(s - this.at + this.ring.L / 2, this.ring.L) - this.ring.L / 2; return Math.hypot(x, Math.abs(v) - Sluice.STONE) < Sluice.R + .35 ? (v < 0 ? 0 : 1) : -1; }
  /** `who` is the stone that carries somebody, `clear` whether nothing floats under the gate. */
  update(gm: Game, dt: number, who: number, clear: boolean, frame: (s: number, v: number, y: number) => THREE.Matrix4) {
    const was = this.h; if (who >= 0) { this.vy -= 13 * dt; this.h += this.vy * dt / 3.7; if (!clear && this.h < .72) { this.h = .72; this.vy = 0; } if (this.h <= 0) { this.h = 0; if (this.vy < -3) { gm.emit('land', { speed: 7 }); gm.emit('chime', { note: -6, far: false, level: 1 }); this.spray(this.ring.at(this.at, 0, -.2, V())); } this.vy = this.vy < -3 ? -this.vy * .16 : 0; } } else { this.vy = 0; this.h = Math.min(1, this.h + dt * .62); if (was < 1 && this.h === 1) gm.emit('chime', { note: -1, far: false, level: .5 }); }
    this.splash.w += dt; const { UP, DOWN } = Sluice, y = DOWN + (UP - DOWN) * this.h, put = (m: THREE.Object3D, M: THREE.Matrix4) => M.decompose(m.position, m.quaternion, m.scale); put(this.leaf, frame(this.at, 0, y)); put(this.chain, frame(this.at, 0, y + 1.5)); this.chain.scale.y *= Math.max(.05, 3.85 - y - 1.5); put(this.wheel, frame(this.at, 0, 4.3)); this.wheel.rotateX(this.h * 7.5);
    for (const i of [0, 1]) { const to = who === i ? 1 : 0; if (to && this.sunk[i] < .5 && this.sunk[i] + dt * 9 >= .5) gm.emit('chime', { note: -3, far: false, level: .7 }); this.sunk[i] += Math.max(-dt * 3, Math.min(dt * 9, to - this.sunk[i])); this.stones.setMatrixAt(i, frame(this.at, (i ? 1 : -1) * Sluice.STONE, .1 - .095 * this.sunk[i])); } this.stones.instanceMatrix.needsUpdate = true;
  }
}
