import * as THREE from 'three';
import { fold, Swarm } from '../../engine/endless';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import { rng } from '../../engine/noise';
import type { Game } from '../../engine/game';
import type { Maze } from './life';

/*
 * What grows in one maze from the steps taken in the other.
 *
 * A step on one face of the sheet shines through it, and on the other face a bud comes up at the same place. It waits there, closed,
 * until the one who planted it walks by on that side.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sat = (t: number) => Math.min(1, Math.max(0, t)), ease = (t: number) => t * t * (3 - 2 * t);
interface Plant { /** Where it is rooted, on the face it stands on. */ p: V3; n: V3; side: number; /** The same place on the face it was planted from. */ back: V3; turn: THREE.Quaternion; s: number; kind: number; ph: number; /** Seconds until it comes up. */ wait: number; grown: number; open: number; woken: boolean; /** Seconds since it opened. */ since: number; /** Planted by a step, and not by the end of it all. */ own: boolean }
/** How many of their own flowers somebody has to walk past. */
export const NEED = 100;
const OWN = 460, SEE = 34, NEAR = 14, PETAL = 5, STEM = 6, HEART = 7;
const TUNE = [0, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 4, 5, 3];

/** Petals are kept as (across, along, ring) with the way they point in the normal; the shader folds them. */
const flower = (g: Geo, lod: boolean, o: { h: number; rings: [n: number, len: number, wide: number, lean: number][]; hearts: number }) => {
  const put = (part: number, glow: number, P: number[], N: number[], I: number[], c = '#ffffff') => g.with({ color: c, pattern: part, glow, flex: o.h, vary: 0, rough: .45 }, () => g.mesh(P, N, I));
  o.rings.forEach(([n, len, wide, lean], ring) => { if (lod && ring) return; const a = lod ? 2 : 7, b = lod ? 1 : 2; for (let q = 0; q < n; q++) { const w = (q + ring * .5) / n * Math.PI * 2, P: number[] = [], N: number[] = [], I: number[] = []; for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) { const t = i / a, u = j / b * 2 - 1; P.push(u * wide * (.16 + Math.sin(Math.PI * Math.pow(t, .8) * .93) * .84) * (i === a ? .25 : 1), t * len, lean); N.push(Math.cos(w), Math.sin(w), 0); } for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const k = i * (b + 1) + j; I.push(k, k + 1, k + b + 1, k + 1, k + b + 2, k + b + 1); } put(PETAL, len, P, N, I); } });
  { const P: number[] = [], N: number[] = [], I: number[] = [], a = lod ? 2 : 6, b = lod ? 3 : 5; for (let i = 0; i <= a; i++) for (let j = 0; j < b; j++) { const t = i / a, w = j / b * Math.PI * 2, r = (.034 - t * .014) * (lod ? 1.5 : 1); P.push(Math.cos(w) * r, t, Math.sin(w) * r); N.push(Math.cos(w), 0, Math.sin(w)); } for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const k = i * b + j, l = i * b + (j + 1) % b; I.push(k, k + b, l, l, k + b, l + b); } put(STEM, 0, P, N, I); }
  if (!lod) for (const w of [.4, 2.5, 4.6]) { const P: number[] = [], N: number[] = [], I: number[] = [], c = Math.cos(w), s = Math.sin(w); for (let i = 0; i <= 4; i++) for (const u of [-1, 0, 1]) { const t = i / 4, r = .04 + t * .42, y = (.12 + .34 * t - .42 * t * t) / o.h, wd = Math.sin(Math.PI * Math.pow(t, .7) * .97) * .085 + .004; P.push(c * r - s * u * wd, y + Math.abs(u) * .03, s * r + c * u * wd); N.push(-c * .3 - s * u * .3, 1, -s * .3 + c * u * .3); } for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const k = i * 3 + j; I.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); } put(STEM, 0, P, N, I); }
  const ball = (r: number, x: number, y: number, z: number, seg: number) => g.with({ color: '#ffffff', pattern: HEART, glow: 1, flex: o.h, vary: 0 }, () => g.sphere(r, x, y, z, seg)); if (lod) ball(.11, 0, .1, 0, 4); else { ball(.075, 0, .06, 0, 7); for (let q = 0; q < o.hearts; q++) { const w = q * 2.39996, r = .05 + .1 * Math.sqrt(q / o.hearts); ball(.024, Math.cos(w) * r, .22 - r * .5, Math.sin(w) * r, 4); } }
};
const KINDS: Parameters<typeof flower>[2][] = [
  { h: .82, rings: [[7, .5, .17, 0], [6, .34, .14, .45]], hearts: 7 },
  { h: 1.22, rings: [[11, .52, .075, .1], [5, .24, .08, .6]], hearts: 5 },
  { h: .5, rings: [[5, .42, .2, -.15], [5, .3, .15, .3]], hearts: 6 },
];

/** Every flower there is of one kind, drawn at each image of it that can be seen. */
class Bed {
  readonly mesh: THREE.InstancedMesh; private life: THREE.InstancedBufferAttribute; n = 0;
  constructor(g: THREE.BufferGeometry, mat: THREE.Material, private max: number, scene: THREE.Scene) { this.life = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('aLife', this.life); this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.frustumCulled = false; scene.add(this.mesh); }
  add(M: THREE.Matrix4, grown: number, open: number, hue: number, ph: number) { if (this.n >= this.max) return; this.mesh.setMatrixAt(this.n, M); this.life.setXYZW(this.n++, grown, open, hue, ph); }
  end() { const m = this.mesh, n = m.count = this.n; this.n = 0; if (!n) return; for (const [a, k] of [[m.instanceMatrix, 16], [this.life, 4]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true; } }
}

const VARYING = 'VARY vec4 vLife; VARY vec3 vQ;', DECLARE = 'attribute vec4 aLife; uniform vec3 uTread; void main(){';
const bloom = (L: number) => `vLife = aLife; { float g = aLife.x, op = aLife.y, H = aMat.z * (.15 + .85 * g), sway = sin(uTime * 1.3 + aLife.w * 9.) * .05; vQ = vec3(position.x, position.y, aMat.w); vMat.y = 0.; vMat.z = 0.;
  if (aMat.w < ${PETAL}.5) { float len = aMat.y, t = position.y, k0 = mix(.95, .62 - position.z, op), k1 = mix(-1.15, 1.95 - position.z * 1.1 + .12 * sin(aLife.w * 40. + normal.x * 3.), op), k = (k1 - k0) / len; if (abs(k) < .02) k = .02; float a = k0 + k * t, sz = smoothstep(.35, 1., g); vec3 o = vec3(normal.x, 0., normal.y), s = vec3(-normal.y, 0., normal.x); vQ.y = t / len;
    p = o * (.03 + (cos(k0) - cos(a)) / k * sz) + vec3(0., H + (sin(a) - sin(k0)) / k * sz, 0.) + s * position.x * mix(.72, 1.15, op) * sz; p.y += position.x * position.x * 2.2 * op; nrm = normalize(vec3(0., sin(a), 0.) - o * cos(a) - s * position.x * 3.); }
  else if (aMat.w < ${STEM}.5) { p = vec3(position.x * (.4 + .6 * g), position.y * H, position.z * (.4 + .6 * g)); }
  else { p = position * smoothstep(.4, 1., g) * mix(.75, 1.25, op) + vec3(0., H + .1 * (1. - op), 0.); }
  float hgt = p.y; p.xz += vec2(.16 * sin(aLife.w * 6.), .16 * cos(aLife.w * 6.)) * hgt * hgt + vec2(sway, sway * .7) * hgt;
  vec3 d = M[3].xyz - uTread; d -= ${L.toFixed(1)} * floor(d / ${L.toFixed(1)} + .5); vec3 l = (transpose(mat3(M)) * d) / dot(M[0].xyz, M[0].xyz); l.y = 0.; float r = length(l) + 1e-3; p += l / r * hgt * .55 * exp(-r * r * 1.6); p.y -= hgt * .16 * exp(-r * r * 1.6); vP = p; }`;
const look = (clip: string) => `${clip} { float op = vLife.y, ph = vLife.w * 6.283, warm = step(.5, vLife.z), fr = fract(vLife.w * 7.3); vec3 deep = mix(mix(vec3(.02, .34, .52), vec3(.10, .22, .66), fr), mix(vec3(.92, .16, .20), vec3(.86, .12, .42), fr), warm), tip = mix(mix(vec3(.30, .92, .86), vec3(.42, .66, 1.), fr), mix(vec3(1., .52, .30), vec3(1., .46, .56), fr), warm), heart = mix(vec3(.75, 1., .95), vec3(1., .72, .26), warm); float beat = .5 + .5 * sin(uTime * 2.1 + ph);
  if (vQ.z < ${PETAL}.5) { float t = vQ.y, vein = smoothstep(.25, .0, abs(fract(vQ.x * 34.) - .5) - .12) * .16; s.albedo = mix(deep, tip, smoothstep(.05, .95, t)) * (1. - vein); float inner = gl_FrontFacing ? 1. : .55; s.emissive = s.albedo * (.14 + .22 * op) + mix(deep, heart, .55) * exp(-t * 3.4) * (.5 + 1.5 * op) * inner + tip * (1. - op) * (.10 + .34 * beat) * smoothstep(.35, 1., t); s.trans = .8; s.hatch *= .35; }
  else if (vQ.z < ${STEM}.5) { s.albedo = mix(vec3(.05, .30, .34), vec3(.42, .30, .20), warm) * (.7 + .6 * vQ.y); s.emissive = s.albedo * .25; }
  else { s.albedo = heart; s.emissive = heart * (1. + 3.4 * op + 1.2 * (1. - op) * beat); s.hatch = 0.; } }`;

export class Garden {
  readonly plants: Plant[] = []; /** How many of their own the walker has seen open. */ woken = 0; /** Seconds since the last one did. */ fresh = 99;
  private beds: { near: Bed; far: Bed }[]; private marks: Swarm; private motes: Swarm; private R = rng(777); private last = V(NaN); private left = 1; private bell = 0;
  constructor(private z: Maze, ws: WorldShader, scene: THREE.Scene, clip: string, tread: V3) {
    const mat = inkMaterial(ws, { side: THREE.DoubleSide, castShadow: false, grain: .15, hatch: .5, common: VARYING, vertex: bloom(z.L), surface: look(clip), uniforms: { uTread: { value: tread } } }); mat.vertexShader = mat.vertexShader.replace('void main(){', DECLARE);
    this.beds = KINDS.map((k) => { const make = (lod: boolean) => { const g = new Geo(61); g.paint({ collide: false }); flower(g, lod, k); return g.build(); }; return { near: new Bed(make(false), mat, 260, scene), far: new Bed(make(true), mat, 1500, scene) }; });
    const plain = inkMaterial(ws, { side: THREE.DoubleSide, castShadow: false, solid: true, grain: 0, hatch: 0, surface: clip }), one = (f: (g: Geo) => void) => { const g = new Geo(62); g.paint({ color: '#ffffff', glow: 1, vary: 0, collide: false }); f(g); return g.build(); };
    const through = inkMaterial(ws, { side: THREE.DoubleSide, castShadow: false, solid: true, grain: 0, hatch: 0, surface: `${clip} { float r = length(vP.xz) / .42; s.albedo *= .5; s.emissive = vCol * mix(1.7, .22, smoothstep(.1, .95, r)) + vec3(.5) * smoothstep(.3, .0, r); }` });
    this.marks = new Swarm(one((g) => { for (let q = 0; q < 7; q++) { const w = q / 7 * 6.283, a = .19, at = (r: number, d: number) => [Math.cos(w + d) * r, 0, Math.sin(w + d) * r]; g.mesh([...at(.1, 0), ...at(.27, a), ...at(.42, 0), ...at(.27, -a)], Array(4).fill([0, 1, 0]).flat(), [0, 1, 2, 0, 2, 3]); } g.lathe([[.055, 0], [0, .001]], 7); }), through, 700, z.L, scene);
    this.motes = new Swarm(one((g) => g.sphere(1, 0, 0, 0, 4)), plain, 400, z.L, scene);
  }
  /** A bud beside p, on the face that looks to `side`. False where something stands already. */
  plant(p: V3, side: number, own: boolean, wait: number) {
    const { z } = this, f = z.foot(p, side, -.02); if (!z.room(f.p, side, .34)) return false; if (this.plants.some((q) => q.side === side && fold(q.p, f.p, z.L, T).distanceToSquared(f.p) < .55)) return false;
    if (own) { const mine = this.plants.filter((q) => q.own); if (mine.length >= OWN) this.plants.splice(this.plants.indexOf(mine.find((q) => q.woken) ?? mine[0]), 1); }
    const R = this.R; this.plants.push({ p: f.p, n: f.n, side, back: z.foot(p, -side, .045).p, turn: new THREE.Quaternion().setFromUnitVectors(UP, f.n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, R() * 6.283)), s: R.range(.85, 1.35), kind: Math.min(2, Math.floor(R() * 2.6)), ph: R(), wait, grown: 0, open: 0, woken: false, since: 0, own }); return true;
  }
  /** How much there is to open on this side. */
  waiting(side: number) { return this.plants.filter((q) => q.own && !q.woken && q.side === side && q.wait <= 0); }
  /** Everything that waits opens, the near ones first, and more comes up: along `lines` on both faces. */
  burst(from: V3, lines: { p: V3 }[][], at: boolean) { const { z } = this, far = (p: V3) => fold(p, from, z.L, T).distanceTo(from); for (const q of this.plants) if (!q.woken) { q.woken = true; q.since = at ? 9 : -far(q.p) * .16; } for (const line of lines) for (let k = 0; k < line.length; k += 6) for (const side of [1, -1]) { const p = line[k].p.clone().add(V(this.R() - .5, this.R() - .5, this.R() - .5).multiplyScalar(4)); if (this.plant(p, side, false, 0)) { const q = this.plants[this.plants.length - 1]; q.woken = true; if (at) { q.grown = q.open = 1; q.since = 9; } else { q.wait = far(q.p) * .13; q.since = -q.wait - 1.1; } } } }
  /** `keep` says what a cut-away view shows. */
  update(g: Game, dt: number, side: number, clear: boolean, cam: THREE.PerspectiveCamera, keep: ((p: V3) => boolean) | null) {
    const { z } = this, L = z.L, w = g.walker, eye = cam.position; this.fresh += dt; this.bell -= dt;
    if (w.grounded && clear && w.speed > .5) { if (Number.isNaN(this.last.x) || fold(this.last, w.pos, L, T).distanceTo(w.pos) > .66) { this.last.copy(w.pos); const x = V().crossVectors(w.up, w.fwd); for (const r of [.78, -.78, 1.2, -1.2]) if (this.plant(w.pos.clone().addScaledVector(x, r * this.left * (.85 + this.R() * .3)), -side, true, .35)) break; this.left = -this.left; } }
    this.marks.begin(eye, 22, keep); this.motes.begin(eye, 26, keep); const view = V().setFromMatrixColumn(cam.matrixWorld, 2).negate(), i = V();
    for (const q of this.plants) {
      if (q.wait > 0) q.wait -= dt; else q.grown = Math.min(1, q.grown + dt / 1.3);
      if (!q.woken && q.side === side && q.grown > .5 && w.grounded && fold(q.p, w.pos, L, T).distanceTo(w.pos) < 1.75) { q.woken = true; if (q.own) { this.woken++; this.fresh = 0; if (this.bell <= 0) { this.bell = .13; g.emit('chime', { note: TUNE[this.woken % TUNE.length] + 7 * (Math.floor(this.woken / TUNE.length) % 2), far: false, level: .5 }); } } }
      if (q.woken) { q.since += dt; if (q.since > 0) q.open = Math.min(1, q.open + dt / .85); }
      const e = q.open >= 1 ? 1 + .22 * Math.exp(-Math.max(0, q.since - .85) * 4) * Math.cos((q.since - .85) * 9) * (q.since < 4 ? 1 : 0) : ease(q.open), gr = ease(sat(q.grown)), hue = q.side < 0 ? 1 : 0, bed = this.beds[q.kind], r = SEE > L / 2 ? 1 : 0; fold(q.p, eye, L, T);
      if (gr > 0) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { i.set(T.x + a * L, T.y + b * L, T.z + c * L); let d = 0, k = 1; if (keep) { if (!keep(i)) continue; d = NEAR + 1; k = 1.5; } else { d = i.distanceTo(eye); if (d > SEE || (q.side !== side && d > 24)) continue; if (d > 3 && T2.copy(i).sub(eye).dot(view) < -1.5) continue; k = 1 - THREE.MathUtils.smoothstep(d, q.side === side ? 28 : 19, q.side === side ? SEE : 24); } (d < NEAR ? bed.near : bed.far).add(M.compose(i, q.turn, S.setScalar(q.s * k)), gr, .16 * sat(q.grown * 2 - 1) + .84 * e, hue, q.ph); }
      if (q.own && side !== q.side) { const age = Math.min(1, q.grown * 1.3), k = age < 1 ? .5 + .7 * Math.sin(age * 2.2) : 1; Q.setFromUnitVectors(UP, T2.copy(q.n).negate()); this.marks.add(M.compose(q.back, Q, S.setScalar(k * .62 * q.s * (q.wait > 0 ? .01 : 1))), C.set(side > 0 ? '#6ff0dc' : '#ff9d7a').multiplyScalar(side > 0 ? .75 + 2.6 * (1 - age) : .5 + 1.8 * (1 - age))); }
      if (q.woken && q.since > .15 && q.since < 1.9 && q.own) for (let a = 0; a < 6; a++) { const t = (q.since - .15) / 1.75, x = a * 1.047 + q.ph * 9; T2.set(Math.cos(x) * (.15 + .5 * t), (KINDS[q.kind].h + .1 + t * 1.5) * 1, Math.sin(x) * (.15 + .5 * t)).applyQuaternion(q.turn).add(q.p); this.motes.add(M.compose(T2, Q.identity(), S.setScalar(.04 * Math.sin(Math.PI * Math.min(1, t * 1.05 + .02)))), C.set(hue ? '#ffc070' : '#9ffbe6').multiplyScalar(4)); }
    }
    for (const b of this.beds) { b.near.end(); b.far.end(); } this.marks.end(); this.motes.end();
  }
}
const T = V(), T2 = V(), S = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color(), UP = V(0, 1, 0);
