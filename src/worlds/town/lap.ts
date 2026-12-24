import * as THREE from 'three';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import type { Orbit } from '../../engine/orbit';
import type { Walker } from '../../engine/walker';

/*
 * Once round, the town is three times as large or as small as it was and looks the same, so nobody sees that anything has happened. Then
 * the eye goes up over the roofs, and the way they went lies there in light: a round that does not close, three times as wide at one end.
 */
interface Step { p: THREE.Vector3; s: number }
/** Half the width of the line and how high it lies, in the metres of whoever walked there. */
const HALF = 1.25, LIFT = .12;
/** Seconds: up, up and looking, back down again, and when the line is gone. */
const UP = 2.4, STAY = 7, DOWN = 9.4, GONE = 12;
const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
export class Lap {
  private out: Step[] = []; private in: Step[] = []; private mesh: THREE.Mesh | null = null; private t = GONE; private view: { from: number; pitch: number; far: number; last: number } | null = null; private laid = { value: new THREE.Vector2() };
  constructor(private scene: THREE.Scene, private ws: WorldShader) {}
  /** Whether the eye is up there by itself. */
  get touring() { return this.view !== null; }
  /** Whoever is further out, or further in, than before leaves a step there. */
  note(k: Walker, out: boolean) { const l = out ? this.out : this.in, q = l[l.length - 1]; if (!q || q.p.distanceTo(k.pos) > .8 * k.scale) l.push({ p: k.pos.clone(), s: k.scale }); }
  transform(M: THREE.Matrix4) { const r = M.getMaxScaleOnAxis(); for (const q of [...this.out, ...this.in]) { q.p.applyMatrix4(M); q.s *= r; } this.mesh?.applyMatrix4(M); }
  forget() { this.out = []; this.in = []; }
  /** The round is walked: lay the line from where it began to where the walker is, and go and look. */
  lay(o: Orbit, out: boolean) {
    const way = out ? [...this.in.reverse(), ...this.out] : [...this.out.reverse(), ...this.in], n = way.length; this.forget(); if (n < 3) return;
    const P: number[] = [], N: number[] = [], C: number[] = [], I: number[] = []; way.forEach(({ p, s }, i) => { const d = way[Math.min(n - 1, i + 1)].p.clone().sub(way[Math.max(0, i - 1)].p).setY(0).normalize(); for (const m of [HALF, -HALF]) { P.push(p.x - d.z * m * s, p.y + LIFT * s, p.z + d.x * m * s); N.push(0, 1, 0); C.push(i / (n - 1), m > 0 ? 1 : 0, 0); } if (i) { const k = i * 2; I.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
    this.drop(); this.mesh = new THREE.Mesh(new Geo().mesh(P, N, I, { colors: C }).build(), inkMaterial(this.ws, { solid: true, side: THREE.DoubleSide, castShadow: false, grain: 0, hatch: 0, common: 'uniform vec2 uLaid;', uniforms: { uLaid: this.laid }, finish: 'if (vCol.r > uLaid.x || vCol.r < uLaid.y) discard; float over = abs(vCol.g - .5) * 2.; col = mix(vec3(1., .3, .015) * (1.5 + 8. * exp(-60. * (uLaid.x - vCol.r)) + .5 * sin(vCol.r * 160. - uTime * 6.)), vec3(.03, .012, .02), smoothstep(.72, .8, over));' }));
    this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.t = 0; this.view = o.dist < 40 ? { from: o.want, pitch: o.pitch, far: out ? 150 : 238, last: o.want } : null;
  }
  private drop() { if (!this.mesh) return; this.scene.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh = null; }
  /** Whoever turns the view or zooms has it back at once. */
  update(o: Orbit, dt: number) {
    if (!this.mesh) return; this.t += dt; const { t, view: v } = this; this.laid.value.set(1.02 * ease((t - .6) / 3.4), ease((t - DOWN) / (GONE - DOWN))); if (t > GONE) this.drop(); if (!v) return;
    if (o.idle === 0 || Math.abs(o.want / v.last - 1) > .004) { if (o.idle === 0) o.want = v.from; this.view = null; return; }
    const k = t < STAY ? ease(t / UP) : 1 - ease((t - STAY) / (DOWN - STAY)); o.want = v.last = v.from * (v.far / v.from) ** k; o.pitch += ((t < STAY ? .95 : v.pitch) - o.pitch) * (1 - Math.exp(-dt * 2)); if (t > DOWN) this.view = null;
  }
}
