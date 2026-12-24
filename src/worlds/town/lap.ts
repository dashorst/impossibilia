import * as THREE from 'three';
import { Laid, rounded } from '../../engine/laid';
import type { WorldShader } from '../../engine/material';
import type { Orbit } from '../../engine/orbit';
import type { Walker } from '../../engine/walker';

/*
 * Once round, the town is three times as large or as small as it was and looks the same, so nobody sees that anything has happened. Then
 * the eye goes up over the roofs, and the tape lies along the way they went: a round that does not close, wider and wider, with ever
 * longer metres.
 */
interface Step { p: THREE.Vector3; s: number }
/** Half the width of the tape, how high it lies and how far apart its strokes are, in the metres of whoever walked there. */
const HALF = 1.25, LIFT = .12, EVERY = 12;
/** Seconds: until it is seen whole, and until it goes. */
const STAY = 4.6, LIES = 9.4;
export class Lap {
  private out: Step[] = []; private in: Step[] = []; private tape: Laid;
  constructor(scene: THREE.Scene, ws: WorldShader) { this.tape = new Laid(scene, ws, 900); }
  /** Whoever is further out, or further in, than before leaves a step there. */
  note(k: Walker, out: boolean) { const l = out ? this.out : this.in, q = l[l.length - 1]; if (!q || q.p.distanceTo(k.pos) > .8 * k.scale) l.push({ p: k.pos.clone(), s: k.scale }); }
  transform(M: THREE.Matrix4) { const r = M.getMaxScaleOnAxis(); for (const q of [...this.out, ...this.in]) { q.p.applyMatrix4(M); q.s *= r; } this.tape.transform(M); }
  forget() { this.out = []; this.in = []; }
  /** The round is walked: lay the tape from where it began to where the walker is, and go and look. */
  lay(o: Orbit, out: boolean) {
    const steps = out ? [...this.in.reverse(), ...this.out] : [...this.out.reverse(), ...this.in], n = steps.length; this.forget(); if (n < 3) return; let m = 0;
    const way = rounded(steps.map((q) => q.p)).map((p, i) => ({ p, s: steps[i].s }));
    this.tape.lay(way.map(({ p, s }, i) => { const d = way[Math.min(n - 1, i + 1)].p.clone().sub(way[Math.max(0, i - 1)].p).setY(0).normalize(); if (i) m += p.distanceTo(way[i - 1].p) / s; return { p: p.clone().setY(p.y + LIFT * s), side: new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(HALF * s), m }; }), EVERY, LIES);
    o.show(out ? 150 : 238, .95, { up: 2.4, stay: STAY });
  }
  update(dt: number) { this.tape.update(dt); }
}
