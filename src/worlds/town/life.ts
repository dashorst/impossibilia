import * as THREE from 'three';
import type { Game } from '../../engine/game';
import { Geo } from '../../engine/geo';
import { inkMaterial, type InkOptions, type WorldShader } from '../../engine/material';
import { rng } from '../../engine/noise';
import type { Lamp } from '../../engine/world';
import { church, house, T, windmill } from './houses';
import { COVE, moorings, onPierAt, sandAt, type Pier } from './places';
import { at, frame, G, LEN, RATIO, sigma } from './spiral';

/*
 * What moves in the town. Everything lives in the base period and is drawn in this town, in the next larger and in the next smaller
 * one, so whatever happens here can be seen happening there.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), TAU = Math.PI * 2, COPIES = [0, 1, -1], mod = (a: number, n: number) => ((a % n) + n) % n, wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const attr = (m: THREE.InstancedMesh, name: string, size: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(m.count * size), size); a.setUsage(THREE.DynamicDrawUsage); m.geometry.setAttribute(name, a); return a; };
const decl = (t: string, n: string) => `#ifdef attribute\nattribute ${t} ${n};\n#endif\n`;
/** The towns in which the place at x is near enough to the camera for its small things to be seen; `reach` is in the metres of that town. */
const inSight = (gm: Game, x: number, z: number, reach: number) => { const c = gm.orbit.cam, lens = c.fov / gm.world.cam.fov, p = at(mod(x, LEN), z); return COPIES.filter((n) => p.clone().applyMatrix4(G(n)).distanceTo(c.position) / (sigma(mod(x, LEN)) * RATIO ** n) * lens < reach); };
/** The walker in the metres of the street at x: along it, up, and away from the centre. */
export const localTo = (x: number, p: THREE.Vector3) => p.clone().applyMatrix4(frame(x).invert());

export const crab = (g: Geo) => {
  g.paint({ collide: false, vary: .02 });
  g.with({ flex: -1 }, () => g.at(0, .02, 0, () => house(g, 0, { w: 4, d: 3.8, y0: 0, y1: 3.3, z: 0, color: T.white, trim: T.blue, faces: [{ side: 1, door: true, from: .1, to: 3.2 }, { side: -1, from: .1, to: 3.2 }], roof: 'dome', seed: 41 }, rng(41)), 0, .245)); g.with({ flex: -2 }, () => g.at(0, .02, 0, () => windmill(g, 1), 0, .2)); g.with({ flex: -3 }, () => g.at(0, .02, 0, () => church(g, 1), Math.PI, .115));
  g.with({ color: '#e8743c', rough: .5, flex: 1 }, () => { g.at(0, .1, .1, () => g.sphere(.3, 0, 0, 0, 16, .42)); g.at(0, .1, .44, () => g.sphere(.17, 0, 0, 0, 12, .7)); for (const s of [-1, 1]) { g.tube([V(s * .2, .08, .42), V(s * .36, .1, .56), V(s * .3, .1, .72)], .045, 7); g.at(s * .27, .11, .8, () => { g.sphere(.1, 0, 0, 0, 10, .75); for (const q of [-1, 1]) g.at(q * .045, 0, .07, () => g.lathe([[.045, 0], [.035, .08], [0, .17]], 7), 0, 1, Math.PI / 2 - .1, 0); }, -s * .5); g.tube([V(s * .07, .16, .5), V(s * .1, .3, .56)], .018, 5); g.with({ color: '#f7f3ea' }, () => g.sphere(.05, s * .1, .33, .57, 10)); g.with({ color: '#1b2030', rough: .2 }, () => g.sphere(.03, s * .1, .335, .605, 8)); } });
  g.with({ color: '#d9602c', rough: .55 }, () => { let i = 0; for (const s of [-1, 1]) for (const z of [.22, .02, -.18]) { const k = i++; g.tube([V(s * .2, .08, z), V(s * .52, .17, z * 1.5), V(s * .7, .02, z * 1.8), V(s * .76, -.2, z * 1.9)], (t) => .042 * (1 - t * .65), 6, { flex: (t) => 2 + k + t * .9 }); } });
};
/** aPh holds how far it has risen, the phase of its walk and how wide the steps are; aKind says which building it carries. */
export const CRAB: InkOptions = { solid: true, common: decl('vec3', 'aPh') + decl('float', 'aKind'), vertex: '{ float f = aMat.z; if (f < -.5) { if (abs(-f - 1. - aKind) > .5) p = vec3(0., -.1, 0.); } else if (f > .5) { if (f > 1.5) { float i = floor(f - 2.), t = (f - 2. - i) / .9, a = aPh.y + i * 2.1; p.y += max(0., sin(a)) * t * .15 * aPh.z; p.x += cos(a) * t * .1 * aPh.z; } p = mix(vec3(0., .14, .1), p, mix(.2, 1., aPh.x)); } p.y += .2 * aPh.x + .015 * sin(aPh.y * 2.) * aPh.z; }' };
/**
 * Hermit crabs that live in houses of this town, down to the painted doors. At rest they sit in a spiral, each a little larger than the
 * one before, and look like a model of the place. They get up when somebody comes close, and sit down again when nobody is looking.
 */
export class Crabs {
  private m: THREE.InstancedMesh; private ph: THREE.InstancedBufferAttribute; private kind: THREE.InstancedBufferAttribute; private all: { hx: number; hz: number; x: number; z: number; yaw: number; home: number; s: number; rise: number; walk: number; go: number; fear: number }[] = [];
  static readonly N = 15;
  constructor(scene: THREE.Scene, ws: WorldShader) {
    const g = new Geo(71); crab(g);
    const n = Crabs.N * COPIES.length; this.m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, CRAB), n); this.m.frustumCulled = false; scene.add(this.m);
    this.ph = attr(this.m, 'aPh', 3); this.kind = attr(this.m, 'aKind', 1); const c = new THREE.Color(), R = rng(9), cols = ['#ffffff', '#fff3e6', '#ffe6da', '#e6f0fa', '#ffffff'];
    for (let i = 0; i < Crabs.N; i++) { const a = -.5 + i * .47, r = 1.05 * Math.exp(.083 * i), yaw = Math.atan2(Math.cos(a), Math.sin(a)); this.all.push({ hx: COVE.x + Math.cos(a) * r, hz: COVE.z + Math.sin(a) * r, x: COVE.x + Math.cos(a) * r, z: COVE.z + Math.sin(a) * r, yaw, home: yaw, s: .31 * r, rise: 0, walk: R() * 6, go: 0, fear: 0 }); const kind = [0, 0, 1, 0, 2, 0, 0, 1, 0, 0, 2, 0, 1, 0, 0][i], col = c.set(cols[i % cols.length]); COPIES.forEach((_, k) => { this.kind.setX(i + k * Crabs.N, kind); this.m.setColorAt(i + k * Crabs.N, col); }); }
  }
  /** How many are on their feet, for the sound of them. */
  get awake() { return this.all.filter((c) => c.rise > .3).length; }
  update(gm: Game, dt: number) {
    const w = localTo(COVE.x, gm.walker.pos), wx = COVE.x + w.x, wz = w.z, there = Math.abs(w.x) < 40, copies = inSight(gm, COVE.x, COVE.z, 75), M = new THREE.Matrix4(), q = new THREE.Quaternion(), F = frame(COVE.x);
    this.all.forEach((c, i) => {
      const dx = c.x - wx, dz = c.z - wz, d = Math.hypot(dx, dz) || 1, near = there && d < 2.1 + c.s; if (near) c.fear = 1.1; c.fear -= dt; const hx = c.hx - c.x, hz = c.hz - c.z, h = Math.hypot(hx, hz), clearHome = !there || Math.hypot(c.hx - wx, c.hz - wz) > 4.2;
      let vx = 0, vz = 0; if (c.fear > 0) { const side = i % 2 ? 1 : -1; vx = dx / d + side * -dz / d * .55; vz = dz / d + side * dx / d * .55; if (c.z > 22.2) vz = Math.min(vz, -.2); if (c.z < 16) vz = Math.max(vz, .2); if (c.x < 50) vx = Math.max(vx, .3); if (c.x > 68.5) vx = Math.min(vx, -.3); } else if (h > .06 && clearHome) { const k = Math.min(1, h * 1.5) / h; vx = hx * k; vz = hz * k; }
      for (const o of this.all) if (o !== c) { const ex = c.x - o.x, ez = c.z - o.z, e = Math.hypot(ex, ez), gap = (c.s + o.s) * .75; if (e < gap && c.go > .1 && e > .001) { vx += ex / e * (gap - e) * 2; vz += ez / e * (gap - e) * 2; } }
      const v = Math.hypot(vx, vz), want = v > .05 ? (c.fear > 0 ? 2.1 : .95) : 0; c.go += (want - c.go) * (1 - Math.exp(-dt * 8)); const up = want > 0 ? 1 : 0; c.rise += (up - c.rise) * (1 - Math.exp(-dt * (up ? 11 : 5)));
      if (v > .05 && c.rise > .45) { c.x += vx / v * Math.min(1, v) * c.go * dt; c.z += vz / v * Math.min(1, v) * c.go * dt; c.yaw += wrapA(Math.atan2(vx, vz) - Math.PI / 2 * (i % 2 ? 1 : -1) - c.yaw) * Math.min(1, dt * 5); } else if (h < .1) c.yaw += wrapA(c.home - c.yaw) * Math.min(1, dt * 3);
      c.walk += dt * (2 + c.go * 9 / Math.max(.5, c.s)); M.copy(F).multiply(new THREE.Matrix4().compose(V(c.x - COVE.x, sandAt(c.x, c.z) - .01, c.z), q.setFromAxisAngle(Y, c.yaw), V(c.s, c.s, c.s))); copies.forEach((n, k) => { const j = i + k * Crabs.N; this.m.setMatrixAt(j, G(n).multiply(M)); this.ph.setXYZ(j, c.rise, c.walk, Math.min(1, c.go)); });
    }); this.m.count = copies.length * Crabs.N; this.m.instanceMatrix.needsUpdate = this.ph.needsUpdate = true;
  }
}

/** A ginger cat that has the wall along the street to itself. It keeps a few steps ahead of whoever walks there, and waits for them. */
export class Cat {
  private m: THREE.InstancedMesh; private pose: THREE.InstancedBufferAttribute; private v = 0; private dir = 1; private sit = 1; private turn = 0; private phase = 0; private hop = 0; x: number;
  constructor(scene: THREE.Scene, ws: WorldShader, from: number, private street: (x: number) => number, private gaps: number[]) {
    this.x = from; const g = new Geo(72), c = '#e0862f', w = '#f7ead6'; g.paint({ collide: false, vary: .02, rough: .9, color: c });
    g.tube([V(-.3, .33, 0), V(-.22, .36, 0), V(-.05, .35, 0), V(.13, .35, 0), V(.24, .36, 0), V(.3, .38, 0)], (t) => [.05, .105, .1, .1, .1, .07][Math.round(t * 5)], 12); g.with({ color: w }, () => g.sphere(.075, .22, .33, 0, 10, .9));
    g.with({ flex: 5 }, () => { g.sphere(.095, .38, .47, 0, 14, .9); g.with({ color: w }, () => g.sphere(.045, .46, .44, 0, 8, .8)); g.with({ color: '#c9566a' }, () => g.sphere(.013, .505, .455, 0, 6)); for (const s of [-1, 1]) { g.at(.36, .535, s * .055, () => g.lathe([[.036, 0], [0, .075]], 5)); g.with({ color: '#2b3a2a', rough: .2 }, () => g.sphere(.015, .458, .49, s * .042, 6)); } });
    [[.2, .055], [.2, -.055], [-.22, .06], [-.22, -.06]].forEach(([x, z], i) => { g.tube([V(x, .33, z), V(x + (i > 1 ? -.03 : .01), .17, z), V(x, .02, z)], (t) => .042 * (1 - t * .4), 7, { flex: (t) => 1 + i + t * .9 }); g.with({ color: w, flex: 1.9 + i }, () => g.sphere(.034, x + .012, .022, z, 7, .7)); });
    g.tube(Array.from({ length: 10 }, (_, i) => { const t = i / 9; return V(-.29 - .2 * Math.sin(t * 1.9), .34 + .34 * t, 0); }), (t) => .032 * (1 - t * .45), 7, { flex: (t) => 6 + t * .9 }); for (let i = 0; i < 6; i++) g.with({ color: '#b45f1c' }, () => g.at(-.18 + i * .07, .345, 0, () => g.lathe([[.104, -.008], [.109, 0], [.104, .008]], 12), 0, 1, 0, Math.PI / 2));
    // aPose: stride phase, how much of a stride, sitting, looking round
    this.m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { solid: true, common: decl('vec4', 'aPose'), vertex: '{ float f = aMat.z; if (f > .9 && f < 4.95) { float i = floor(f - 1. + .001), t = (f - 1. - i) / .9, a = aPose.x + (i == 0. || i == 3. ? 0. : 3.14); p.x += sin(a) * t * .13 * aPose.y; p.y += max(0., cos(a)) * t * .07 * aPose.y; } if (f > 5.9) { float t = (f - 6.) / .9; p.z += sin(uTime * 2.1 + t * 2.) * t * t * .13; p.y -= aPose.z * t * .2; p.x -= aPose.z * t * .06; } if (f > 4.95 && f < 5.5) { float a = aPose.w, c = cos(a), s = sin(a); vec2 q = p.xz - vec2(.33, 0.); p.xz = vec2(.33, 0.) + vec2(c * q.x - s * q.y, s * q.x + c * q.y); nrm.xz = vec2(c * nrm.x - s * nrm.z, s * nrm.x + c * nrm.z); } float b = smoothstep(-.3, .3, p.x) , low = smoothstep(.12, .3, p.y); if (f < .5 || f > 4.95) { p.y += aPose.z * mix(-.2, .06, b) ; p.x += aPose.z * mix(.08, -.07, b); } else if (f > 2.95 && f < 4.95) p = mix(p, vec3(p.x + .1, min(p.y, .1), p.z * 1.35), aPose.z); p.y += .012 * sin(aPose.x * 2.) * aPose.y; }' }), COPIES.length); this.m.frustumCulled = false; scene.add(this.m); this.pose = attr(this.m, 'aPose', 4);
  }
  update(gm: Game, dt: number, sx: number, sz: number) {
    let gap = mod(this.x - sx + LEN / 2, LEN) - LEN / 2; const k = gm.walker, onStreet = Math.abs(sz) < 3.4, along = k.vel.dot(V(1, 0, 0).transformDirection(frame(mod(sx, LEN)))) / k.scale; let want = 0;
    if (onStreet && Math.abs(gap) < 9) { const way = Math.abs(along) > .6 ? Math.sign(along) : this.dir; if (gap * way < 3 && Math.abs(along) > .3) want = way * (gap * way < 1.6 ? 5.2 : 3.6); else if (Math.abs(gap) < 1.5 && Math.abs(along) <= .3) want = this.dir * 2; }
    this.v += (want - this.v) * (1 - Math.exp(-dt * 5)); if (Math.abs(this.v) > .25) this.dir = Math.sign(this.v); this.x = mod(this.x + this.v * dt, LEN); gap = Math.abs(this.v); this.phase += this.v * dt * 9 * this.dir; const idle = gap < .3; this.sit += ((idle ? 1 : 0) - this.sit) * (1 - Math.exp(-dt * 4));
    const near = this.gaps.reduce((a, q) => Math.abs(q - this.x) < Math.abs(a - this.x) ? q : a), over = near - this.x, air = Math.max(0, 1 - (over / 1.75) ** 2); this.hop += (air - this.hop) * Math.min(1, dt * 30); if (idle && air > 0) this.x = mod(near - Math.sign(over || 1) * 1.8, LEN); // never rests in the air over a lane
    const want2 = this.dir > 0 ? 0 : Math.PI; this.turn += wrapA(want2 - this.turn) * Math.min(1, dt * 7); const look = localTo(this.x, k.pos), face = clamp(wrapA(-Math.atan2(look.z + 1.95, look.x) + this.turn), -1.5, 1.5) * this.sit * (look.length() < 14 ? 1 : 0);
    const M = frame(this.x).multiply(new THREE.Matrix4().compose(V(0, this.street(this.x) + .56 + this.hop * .75, -1.95), new THREE.Quaternion().setFromAxisAngle(Y, this.turn), V(1.15, 1.15, 1.15))), copies = inSight(gm, this.x, -1.95, 60); this.m.count = copies.length; copies.forEach((n, i) => { this.m.setMatrixAt(i, G(n).multiply(M)); this.pose.setXYZW(i, this.phase, Math.min(1, gap / 2) * (1 - this.hop * .6), this.sit, -face); }); this.m.instanceMatrix.needsUpdate = this.pose.needsUpdate = true;
  }
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Where a bird sits, in the frame of the street at some x, and how large it is. */
export interface Perch { p: THREE.Vector3; s: number }
export const pierPerches = (o: Pier): Perch[] => moorings(o).flatMap((t, i) => { if (i % 2 && i % 5) return []; const q = onPierAt(o, t), s = i % 4 < 2 ? 1 : -1; return [{ p: V(s * (1.2 - (1 - q.s) * .22), q.y + .9 * q.s, q.z), s: q.s * 1.15 }]; });
/** Gulls on their perches. They leave when somebody comes too close and settle again later. */
export class Gulls {
  private m: THREE.InstancedMesh; private fly: THREE.InstancedBufferAttribute; private all: { p: THREE.Vector3; s: number; t: number; calm: number; a: number; yaw: number; w: number }[] = [];
  constructor(scene: THREE.Scene, ws: WorldShader, perches: Perch[], private x: number, private z = -30) {
    const g = new Geo(73); g.paint({ color: '#fbfaf6', collide: false, vary: .02, rough: .9 }); g.tube([V(-.34, .2, 0), V(-.2, .22, 0), V(0, .24, 0), V(.14, .28, 0), V(.2, .36, 0), V(.23, .42, 0)], (t) => [.02, .08, .115, .1, .065, .06][Math.round(t * 5)], 12); g.sphere(.075, .24, .45, 0, 12, .95); g.with({ color: T.ochre, rough: .4 }, () => { g.at(.29, .44, 0, () => g.lathe([[.028, 0], [.022, .08], [0, .13]], 8), 0, 1, 0, -Math.PI / 2 - .12); for (const s of [-1, 1]) g.tube([V(0, .16, s * .045), V(.01, .01, s * .045), V(.07, .005, s * .05)], .011, 4, { flex: () => 3 }); }); g.with({ color: '#20242c', rough: .2 }, () => { for (const s of [-1, 1]) g.sphere(.012, .285, .47, s * .055, 6); });
    for (const s of [-1, 1]) { const P: number[] = [], N: number[] = [], F: number[] = [], C: number[] = [], I: number[] = [], n = 7; for (let i = 0; i <= n; i++) for (const e of [0, .5, 1]) { const t = i / n, chord = .2 * (1 - t * .75), lead = .1 + .06 * Math.sin(t * 3) - t * t * .18; P.push(lead - e * chord, .27 + .03 * Math.sin(e * 3.1), s * (.07 + t * .62)); N.push(0, 1, 0); F.push(s * (10 + t)); const k = new THREE.Color(t > .82 ? '#2c313a' : '#b9c4d0'); C.push(k.r, k.g, k.b); } for (let i = 0; i < n; i++) for (const e of [0, 1]) { const q = i * 3 + e; s > 0 ? I.push(q, q + 1, q + 3, q + 1, q + 4, q + 3) : I.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); } g.mesh(P, N, I, { flex: F, colors: C }); }
    // folded, a wing lies along the back; open, it beats from the shoulder with the tip behind the arm
    perches.forEach(({ p, s }, i) => { this.all.push({ p, s, t: 0, calm: 0, a: i * 1.7, yaw: i * 2.3, w: .9 + (i % 3) * .15 }); });
    this.m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide, solid: true, common: decl('vec2', 'aFly'), vertex: '{ float f = abs(aMat.z); if (f > 9.5) { float s = sign(aMat.z), t = f - 10., o = aFly.x, l = abs(p.z) - .07, b = sin(aFly.y - t * .9) * .75 * o; vec3 open = vec3(p.x, p.y + l * sin(b), s * (.07 + l * cos(b))), shut = vec3(p.x * .8 - l * .52, .3 - l * .12, s * (.09 + .02 * sin(t * 3.))); p = mix(shut, open, o); } else if (f > 2.5) { p.y = mix(p.y, .18, aFly.x); p.x -= aFly.x * .16; } }' }), this.all.length * COPIES.length); this.m.frustumCulled = false; scene.add(this.m); this.fly = attr(this.m, 'aFly', 2);
  }
  /** Something has given them a start: up they all go. */
  scare(seconds = 6) { this.all.forEach((b, i) => { b.calm = seconds + (i % 5) * .7; }); return this.all.length; }
  update(gm: Game, dt: number) {
    const w = localTo(this.x, gm.walker.pos), k = gm.walker.scale / sigma(this.x), F = frame(this.x), n = this.all.length, copies = inSight(gm, this.x, this.z, 90); this.m.count = copies.length * n;
    this.all.forEach((b, i) => { const d = Math.hypot(w.x - b.p.x, w.z - b.p.z); if (d < 1.4 * b.s + 1.7 * k) b.calm = 5 + (i % 4); b.calm -= dt; const out = b.calm > 0; b.t = clamp(b.t + (out ? dt / 1.3 : -dt / 2.6), 0, 1); const e = b.t * b.t * (3 - 2 * b.t); b.a += dt * b.w * (e > 0 ? 1 : 0); const r = 3.6 * e * b.s, pos = V(b.p.x + (Math.cos(b.a) - Math.cos(0)) * r + 2.4 * e, b.p.y + (3.4 + .5 * Math.sin(b.a * 2)) * e * b.s, b.p.z + Math.sin(b.a) * r); const yaw = e > .02 ? -b.a - Math.PI / 2 : b.yaw + .7 * Math.sin(gm.time * .23 + i) * Math.round(.5 + .5 * Math.sin(gm.time * .5 + i * 2)); if (e > .02) b.yaw = yaw;
      const M = F.clone().multiply(new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(e * .4, yaw, e > .02 ? .1 * e : 0, 'YXZ')), V(b.s, b.s, b.s))); copies.forEach((c, q) => { const j = i + q * n; this.m.setMatrixAt(j, G(c).multiply(M)); this.fly.setXY(j, Math.min(1, e * 4), gm.time * 11 + i); }); }); this.m.instanceMatrix.needsUpdate = this.fly.needsUpdate = true;
  }
}

/** The three bells of the church and the rope under them. The smaller town answers at once, high; the larger one takes its time. */
export class Bells {
  private m: THREE.InstancedMesh; private since = 99; private armed = true; private due: { t: number; note: number; level: number }[] = []; rung = 0; private static at = [[-3.78, 5.25, 1], [-2.42, 5.25, 1.02], [-3.1, 7.4, .8]]; private F: THREE.Matrix4; readonly foot: THREE.Vector3;
  constructor(scene: THREE.Scene, ws: WorldShader, private x: number, private dx: number, private z: number, private y: number) {
    const g = new Geo(74); g.paint({ color: T.ochre, rough: .3, collide: false, vary: .02 }); g.lathe([[.3, -.5], [.27, -.42], [.18, -.16], [.1, -.03], [0, 0]], 16); g.lathe([[0, -.44], [.25, -.46]], 16); g.with({ color: '#5a4630' }, () => { g.sphere(.055, 0, -.52, 0, 8); g.tube([V(0, -.5, 0), V(0, -.2, 0)], .015, 5); });
    this.m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide }), 9); this.m.frustumCulled = false; scene.add(this.m); this.F = frame(x); this.foot = V(dx - 3.1, 0, z - 3.55);
  }
  /** Place of the rope's end, for whoever wants to walk there. */
  get rope() { return at(this.x + this.foot.x, this.foot.z, this.y); }
  update(gm: Game, dt: number) {
    const d = this.rope.distanceTo(gm.walker.pos) / sigma(this.x); if (d < .95 && this.armed && gm.walker.grounded) { this.armed = false; this.since = 0; this.rung++; this.due.length = 0; for (const [i, n] of [4, 2, 0, 1].entries()) { this.due.push({ t: i * .42, note: n - 5, level: 1 }, { t: .3 + i * .21, note: n + 5, level: .3 }, { t: 2 + i * .84, note: n - 15, level: 1.5 }); } this.due.sort((a, b) => a.t - b.t); } if (d > 1.8) this.armed = true;
    this.since += dt; while (this.due.length && this.due[0].t <= this.since) { const e = this.due.shift()!; gm.emit('chime', { note: e.note, far: e.level < 1, level: e.level }); }
    COPIES.forEach((n, k) => { const t = this.since - [0, 2, .3][k], rate = [1, .5, 2][k]; Bells.at.forEach(([bx, by, s], i) => { const a = t > 0 ? .75 * Math.exp(-t * rate * .42) * Math.sin(t * rate * 5.2 - i * .9) : .015 * Math.sin(gm.time + i); this.m.setMatrixAt(k * 3 + i, G(n).multiply(this.F).multiply(new THREE.Matrix4().compose(V(this.dx + bx, this.y + by + .34, this.z - 2.7), new THREE.Quaternion().setFromEuler(new THREE.Euler(a, 0, 0)), V(s, s, s)))); }); }); this.m.instanceMatrix.needsUpdate = true;
  }
}
export function bellRope(g: Geo, lod: number, b: Bells, y: number) { const { x, z } = b.foot; g.with({ color: '#d8c39a', rough: .95, collide: false }, () => g.tube([V(x, y + 5, z + .55), V(x, y + 4.7, z + .1), V(x, y + 3, z), V(x, y + 1.25, z)], .028, lod ? 4 : 7)); g.with({ color: T.red, collide: false }, () => g.at(x, y + .95, z, () => g.lathe([[0, 0], [.09, .02], [.1, .2], [.05, .28], [.06, .34], [0, .36]], lod ? 6 : 12))); if (!lod) g.with({ color: T.azure, collide: false }, () => g.at(x, y + .012, z, () => { g.lathe([[.72, 0], [.6, .012], [.6, 0]], 32); g.lathe([[.3, 0], [.22, .012], [0, .012]], 24); })); }

/** The town under a bell of glass, on a stand in the town. A spark in it shows where whoever looks at it is standing. */
export class Cloche {
  private town: THREE.InstancedMesh; private glass: THREE.InstancedMesh; private spark: THREE.InstancedMesh; readonly lamp: Lamp; private c: THREE.Vector3; private s: number; private hit = 0; private due: [number, number, number][] = []; private near = false; touched = 0;
  static readonly R = .62; private static K = .5 / 200;
  constructor(scene: THREE.Scene, ws: WorldShader, geo: THREE.BufferGeometry, private x: number, private z: number, private y: number) {
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.userData.noShadow = true; scene.add(o); return o; }, { R } = Cloche; this.s = sigma(x); this.c = at(x, z, y + .06);
    this.town = inst(geo, inkMaterial(ws, { castShadow: false, solid: true }), 3 * COPIES.length);
    const g = new Geo(75); g.paint({ color: '#ffffff', collide: false, vary: 0 }); g.lathe([[R, 0], [R, .22], [R * .97, .36], [R * .86, .52], [R * .62, .66], [R * .3, .73], [0, .75]], 48); g.with({ glow: 1 }, () => g.at(0, .74, 0, () => g.lathe([[.03, 0], [.035, .03], [.075, .07], [.075, .11], [.03, .15], [0, .155]], 18)));
    this.glass = inst(g.build(), inkMaterial(ws, { castShadow: false, solid: true, hatch: 0, grain: 0, side: THREE.DoubleSide, surface: '{ float rim = pw(1. - abs(dot(normalize(uEye - vW), normalize(vN))), 4.5), a = atan(vP.z, vP.x), st = smoothstep(.08, .03, abs(fract(a / 6.2832 + .12) - .5)) * smoothstep(.12, .2, vP.y) * smoothstep(.6, .45, vP.y); if (vMat.y < .5 && ign(gl_FragCoord.xy) > rim * 1.15 + st * .7) discard; }', finish: 'col = (mix(vec3(.75, .92, 1.05), vec3(1.25), pow(sat(dot(reflect(-V, s.N), uSunDir)), 12.)) * (uSkyAmb * .9 + uSunColor * .22));' }), COPIES.length);
    const h = new Geo(76); h.paint({ color: '#ffb54a', glow: 5, collide: false, vary: 0 }); h.sphere(1, 0, 0, 0, 10); this.spark = inst(h.build(), inkMaterial(ws, { castShadow: false, solid: true, hatch: 0, grain: 0 }), COPIES.length); this.lamp = { p: this.c.clone().add(V(0, .5 * this.s, 0)), r: 2.6 * this.s, c: new THREE.Color('#ffc870').multiplyScalar(.7), flicker: .1 };
  }
  get stand() { return this.c.clone(); }
  update(gm: Game, dt: number, sizeOf: number) {
    const k = Cloche.K * this.s, d = this.c.distanceTo(gm.walker.pos) / this.s, M = new THREE.Matrix4(), copies = inSight(gm, this.x, this.z, 30), show = copies.length; this.town.count = show * 3; this.glass.count = this.spark.count = show; for (const o of [this.town, this.glass, this.spark]) o.visible = show > 0; const close = d < 1.9; this.hit += dt; if (close && !this.near) { this.touched++; this.hit = 0; this.due = [[0, 9, .8], [.55, 4, .5], [1.3, -6, 1.2], [2.4, -11, 1.6]]; } this.near = close || (this.near && d < 3); while (this.due.length && this.due[0][0] <= this.hit) { const [, note, level] = this.due.shift()!; gm.emit('chime', { note, far: false, level }); } if (!show) return;
    copies.forEach((n, i) => { const g = G(n), put = (m: THREE.InstancedMesh, j: number, p: THREE.Vector3, s: number, q = new THREE.Quaternion()) => m.setMatrixAt(j, g.clone().multiply(M.compose(p, q, V(s, s, s)))); for (let r = 0; r < 3; r++) this.town.setMatrixAt(i * 3 + r, g.clone().multiply(M.compose(this.c, new THREE.Quaternion(), V(k, k * 1.7, k))).multiply(G(-r))); put(this.glass, i, this.c, this.s); const w = gm.walker.pos.clone().multiplyScalar(k).add(this.c); w.y += .012 * this.s; put(this.spark, i, w, (.011 + .004 * Math.sin(gm.time * 5)) * this.s * Math.max(.6, Math.min(1.6, sizeOf / 2))); });
    for (const m of [this.town, this.glass, this.spark]) m.instanceMatrix.needsUpdate = true;
  }
}
export const clocheStand = (g: Geo, lod: number) => { g.with({ color: T.white, collide: false }, () => g.lathe([[.62, 0], [.62, .1], [.42, .2], [.3, .4], [.28, .72], [.46, .86], [.8, .92], [.82, .97], [.8, 1.02], [.7, 1.02]], lod ? 12 : 40)); g.with({ color: '#2f8fd0', rough: .08, vary: 0, collide: false }, () => g.lathe([[.7, 1.03], [0, 1.03]], lod ? 12 : 40)); g.with({ color: T.ochre, rough: .35, collide: false }, () => g.at(0, 1.02, 0, () => g.lathe([[.72, 0], [.72, .05], [.63, .06], [.63, 0]], lod ? 12 : 40))); if (!lod) g.hullCyl(.8, 1.9, 0, 12); };
