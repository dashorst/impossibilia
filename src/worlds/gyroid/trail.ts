import * as THREE from 'three';
import { fold } from '../../engine/endless';
import type { Footways } from '../../engine/ways';
import type { Maze } from './life';

type V3 = THREE.Vector3;
/** How near to the gate one turns into it, in metres. */
const INTO = 3;

/** The ways over the sheet, for the lamp. What lies on the other side of the wall may be half a metre away and a long walk: there it leads to the gate and through it. */
export class Trail implements Footways {
  private to = new Map<number, Float32Array>(); private door: Float32Array; private p = new THREE.Vector3(); private at = 0;
  /** `side` says in which maze the walker is. The ways to `known` are measured at once, so that no frame has to wait for them. */
  constructor(private z: Maze, private side: () => number, known: V3[]) { this.door = z.paths.field(z.gate); known.forEach((q) => this.ways(q)); }
  start(p: V3) { this.p.copy(p); this.at = this.z.paths.nearest(p); return true; }
  /** Whether one has to go through the gate for it. */
  across(q: V3) { return this.z.field(q) * this.side() < 0; }
  far(q: V3) { const D = this.ways(q); return this.across(q) ? this.door[this.at] + D[this.z.paths.nearest(this.z.gate)] : D[this.at]; }
  next(q: V3, ahead: number) {
    const { paths, gate, L } = this.z, over = this.across(q), D = over ? this.door : this.ways(q);
    if (over && fold(gate, this.p, L, T).distanceTo(this.p) < INTO) return T.clone().addScaledVector(this.z.grad(gate).normalize(), -INTO * this.side());
    return !over && D[this.at] < ahead ? fold(q, this.p, L) : this.z.foot(paths.ahead(D, this.p, ahead), this.side()).p;
  }
  /** Metres to q from everywhere, on foot and not over the rim of the gate. */
  private ways(q: V3) {
    const i = this.z.paths.nearest(q); let D = this.to.get(i); if (D) return D;
    this.to.set(i, D = this.z.paths.field(q, [{ p: this.z.gate, r: 3.4 }])); return D;
  }
}
const T = new THREE.Vector3();
