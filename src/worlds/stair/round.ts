import * as THREE from 'three';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import type { Game } from '../../engine/game';
import type { Way } from './ways';

/** What there is to do on the level way round: a pavement that plays a scale without a top, and paper lamps that want to leave. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ONE = V(1, 1, 1), Y = V(0, 1, 0);
const NOTES = 5, SLABS = 20;

/** Five notes in as many octaves as there are, loudest in the middle. Walked one way it climbs with every step, and after any number of steps it has come no higher. */
export function endlessNote(g: Game, i: number, level: number) { const n = ((i % NOTES) + NOTES) % NOTES; for (let o = -1; o <= 2; o++) { const x = (n + o * NOTES - 5) / 7.5, w = Math.exp(-x * x * 2.2); if (w > .08) g.emit('chime', { note: n + o * NOTES, far: false, level: level * w }); } }

/** Slabs across the four galleries. Each rings and lights up when somebody steps on it. */
export class Pavement {
  readonly mesh: THREE.InstancedMesh; private glow: THREE.InstancedBufferAttribute; private at: THREE.Matrix4[] = []; private heat: Float32Array; private under = -1; private wave = 0;
  constructor(ws: WorldShader, private ways: Way[], private wide = 2.3) {
    const g = new Geo(91), n = ways.length * SLABS; g.paint({ color: '#ffffff', rough: .5, vary: 0, collide: false }); g.box(1, .05, wide, 0, -.012, 0, .012); g.with({ color: '#e9d8b4' }, () => { for (const s of [-1, 1]) g.box(1.02, .044, .07, 0, -.012, s * (wide / 2 + .06), .008); });
    this.heat = new Float32Array(n); this.mesh = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { common: '#ifdef attribute\nin float aHeat;\n#endif\nVARY float vHeat;\n', vertex: 'vHeat = aHeat; p.y -= .02 * aHeat;', surface: 's.emissive += (s.albedo * s.albedo * 2.2 + vec3(.16, .09, .02)) * vHeat * (.55 + .5 * smoothstep(.5, 0., abs(vP.x)));', castShadow: false }), n);
    this.mesh.geometry.setAttribute('aHeat', this.glow = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); this.mesh.frustumCulled = false; const c = ['#b98468', '#cfae7c', '#ddcdaa', '#a9b19c', '#8197a0'].map((x) => new THREE.Color(x));
    ways.forEach((w, e) => { const step = w.len / SLABS; for (let i = 0; i < SLABS; i++) { const m = new THREE.Matrix4().makeRotationY(w.ry).setPosition(w.m).multiply(new THREE.Matrix4().makeTranslation((i + .5) * step - w.len / 2, .012, 0)).multiply(new THREE.Matrix4().makeScale(step - .1, 1, 1)); this.at.push(m); this.mesh.setMatrixAt(e * SLABS + i, m); this.mesh.setColorAt(e * SLABS + i, c[(e * SLABS + i) % NOTES]); } });
  }
  update(g: Game, dt: number, awake: boolean) {
    const p = g.walker.pos; let on = -1; if (g.walker.grounded && Math.abs(p.y) < .3) this.ways.forEach((w, e) => { const d = p.clone().sub(w.m).applyAxisAngle(Y, -w.ry); if (Math.abs(d.x) < w.len / 2 && Math.abs(d.z) < this.wide / 2 + .1) on = e * SLABS + Math.floor((d.x / w.len + .5) * SLABS); });
    if (on !== this.under) { this.under = on; if (on >= 0) { this.heat[on] = 1; endlessNote(g, on, .55); } }
    // in a finished place the light goes on climbing by itself
    if (awake) { const n = this.heat.length; this.wave = (this.wave + dt * 7) % 16; for (let i = 0; i < n; i++) { const d = ((i - this.wave) % 16 + 16) % 16, x = .55 * Math.exp(-d * d * .5) + .55 * Math.exp(-((16 - d) ** 2) * .12); if (x > this.heat[i]) this.heat[i] += (x - this.heat[i]) * Math.min(1, dt * 9); } }
    for (let i = 0; i < this.heat.length; i++) { this.heat[i] *= Math.exp(-dt * (i === on ? .5 : 1.6)); (this.glow.array as Float32Array)[i] = this.heat[i]; } this.glow.needsUpdate = true;
  }
}

interface Paper { home: THREE.Vector3; p: THREE.Vector3; v: THREE.Vector3; t: number; free: boolean; k: number }
/** Paper lamps on threads. Whoever comes close lets them go, one after another, and they sail off over the cloud; new ones are lit in their place. */
export class PaperLamps {
  readonly lamps: THREE.InstancedMesh; readonly threads: THREE.InstancedMesh; private l: Paper[];
  constructor(ws: WorldShader, homes: THREE.Vector3[]) {
    const g = new Geo(92); g.paint({ color: '#ffb765', glow: 1.7, rough: .9, vary: 0, collide: false }); g.lathe([[.13, -.2], [.21, -.1], [.245, .04], [.24, .16], [.17, .29], [.07, .34], [0, .35]], 9); g.with({ color: '#fff0c8', glow: 6 }, () => g.lathe([[0, -.13], [.05, -.09], [.04, -.02], [0, .05]], 6)); g.with({ color: '#8a5a34', glow: 0 }, () => { g.lathe([[.128, -.225], [.14, -.225], [.14, -.19], [.128, -.19]], 9); for (const y of [-.1, .16]) g.lathe([[.243 - (y < 0 ? .03 : 0), y], [.25 - (y < 0 ? .03 : 0), y + .008], [.243 - (y < 0 ? .03 : 0), y + .016]], 9); });
    this.lamps = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide, solid: true, castShadow: false, surface: 's.emissive *= .7 + .5 * smoothstep(.3, -.15, vP.y) + .12 * sin(uTime * 7. + vSeed * 40.);' }), homes.length); const c = ['#ffffff', '#ffe0c4', '#ffd0a8', '#fff2d8'].map((x) => new THREE.Color(x)); homes.forEach((_, i) => this.lamps.setColorAt(i, c[i % 4]));
    const t = new Geo(93); t.paint({ color: '#4a3a34', vary: 0, collide: false }); t.box(.012, 1, .012, 0, 0, 0, 0); this.threads = new THREE.InstancedMesh(t.build(), inkMaterial(ws, { castShadow: false, solid: true }), homes.length); this.lamps.frustumCulled = this.threads.frustumCulled = false;
    this.l = homes.map((h, i) => ({ home: h, p: h.clone().setY(h.y + 1.5), v: V(), t: i * .37, free: false, k: 1 }));
  }
  update(g: Game, dt: number) {
    const w = g.walker.pos, M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), rest = V(); let let_ = 0;
    this.l.forEach((l, i) => {
      l.t += dt; const s = i * 2.4, tall = 1.35 + (i * .618 % 1) * .95;
      if (!l.free) {
        rest.set(l.home.x + Math.sin(l.t * .8 + s) * .13, l.home.y + tall * l.k + Math.sin(l.t * 1.3 + s) * .06, l.home.z + Math.cos(l.t * .7 + s) * .13); l.v.addScaledVector(rest.clone().sub(l.p), dt * 9).multiplyScalar(Math.exp(-dt * 2.4)); l.p.addScaledVector(l.v, dt); l.k = Math.min(1, l.k + dt * .4);
        if (l.k >= 1 && l.t > .5 && Math.hypot(w.x - l.home.x, w.z - l.home.z) < 1.9 && Math.abs(w.y - l.home.y) < 2.5) { l.free = true; l.t = 0; let_++; g.emit('chime', { note: 5 + (i * 3) % 7, far: false, level: .4 }); }
      } else {
        const a = Math.atan2(l.p.z, l.p.x); l.v.x += (Math.sin(l.t * .5 + s) * .35 + Math.cos(a) * .22 - l.v.x * .5) * dt; l.v.z += (Math.cos(l.t * .43 + s) * .35 + Math.sin(a) * .22 - l.v.z * .5) * dt; l.v.y += (.85 + .2 * Math.sin(s) - l.v.y) * dt * 1.1; l.p.addScaledVector(l.v, dt);
        l.k = 1 - THREE.MathUtils.smoothstep(l.t, 52, 60); if (l.t > 60) { l.free = false; l.t = 0; l.k = 0; l.p.copy(l.home); l.v.set(0, 0, 0); }
      }
      e.set(l.v.z * .25, l.t * .2 + s, -l.v.x * .25); this.lamps.setMatrixAt(i, M.compose(l.p, q.setFromEuler(e), ONE.clone().multiplyScalar(Math.max(.001, l.k))));
      const top = l.p.clone().setY(l.p.y - .2 * l.k), foot = l.free ? top.clone().add(V(Math.sin(l.t * 2 + s) * .1, -.7 * l.k, Math.cos(l.t * 2 + s) * .1)) : l.home, d = top.clone().sub(foot), n = d.length(); this.threads.setMatrixAt(i, M.compose(foot, q.setFromUnitVectors(Y, d.normalize()), V(1, Math.max(.001, n), 1)));
    });
    if (let_) g.emit('flutter', { count: 1 }); this.lamps.instanceMatrix.needsUpdate = this.threads.instanceMatrix.needsUpdate = true;
  }
}
