import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export interface Hit { p: THREE.Vector3; n: THREE.Vector3; dist: number; body: Body | null; /** The ray goes out of something here, not into it. */ out: boolean }
/** A moving solid. Set `matrix` each frame; the walker is carried when standing on it. */
export class Body {
  readonly matrix = new THREE.Matrix4(); readonly prev = new THREE.Matrix4(); private inv = new THREE.Matrix4();
  constructor(readonly bvh: MeshBVH, m?: THREE.Matrix4) { if (m) { this.matrix.copy(m); this.prev.copy(m); } this.sync(); }
  sync() { this.inv.copy(this.matrix).invert(); }
  move(m: THREE.Matrix4) { this.prev.copy(this.matrix); this.matrix.copy(m); this.sync(); }
  /** Teleport without carrying anyone along. */
  jump(m: THREE.Matrix4) { this.matrix.copy(m); this.prev.copy(m); this.sync(); }
  get inverse() { return this.inv; }
}
export const makeBvh = (tris: Float32Array) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(tris, 3)); return new MeshBVH(g); };

const ray = new THREE.Ray(), MC = new THREE.Matrix4();
export class Collider {
  private bvh: MeshBVH | null = null;
  readonly bodies: Body[] = [];
  constructor(tris?: Float32Array) { if (tris && tris.length) this.bvh = makeBvh(tris); }
  add(tris: Float32Array, m?: THREE.Matrix4) { const b = new Body(makeBvh(tris), m); this.bodies.push(b); return b; }
  /** Take a point along with a body, through the body's last move. */
  carry(b: Body, p: THREE.Vector3) { return p.applyMatrix4(MC.copy(b.prev).invert().premultiply(b.matrix)); }
  /** First surface along d (unit). The normal always faces the ray origin. `fast` leaves out what moves. */
  cast(o: THREE.Vector3, d: THREE.Vector3, far: number, fast = false): Hit | null {
    let best: Hit | null = null;
    if (this.bvh) { ray.origin.copy(o); ray.direction.copy(d); const h = this.bvh.raycastFirst(ray, THREE.DoubleSide, 0, far); if (h) best = { p: h.point.clone(), n: h.face!.normal.clone(), dist: h.distance, body: null, out: false }; }
    if (!fast) for (const b of this.bodies) {
      ray.origin.copy(o).applyMatrix4(b.inverse); ray.direction.copy(d).transformDirection(b.inverse);
      const h = b.bvh.raycastFirst(ray, THREE.DoubleSide, 0, best ? best.dist : far);
      if (h) { const p = h.point.clone().applyMatrix4(b.matrix), dist = p.distanceTo(o); if (!best || dist < best.dist) best = { p, n: h.face!.normal.clone().transformDirection(b.matrix), dist, body: b, out: false }; }
    }
    if (best && best.n.dot(d) > 0) { best.n.negate(); best.out = true; }
    return best;
  }
}
