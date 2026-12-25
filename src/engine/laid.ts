import * as THREE from 'three';
import { inkMaterial, type WorldShader } from './material';

/*
 * What was measured, laid out on the ground: the walker's tape along the way they went, with a stroke at every so many metres. It
 * unrolls when a wonder is counted, while the eye steps back to show it, and is gone a little later. Its mesh is made with the world,
 * so that nothing has to be built at the moment it is laid.
 */
/** One point of the way: where it is, half the width of the tape to its left, and how many metres it lies from the start. */
export interface Lay { p: THREE.Vector3; side: THREE.Vector3; m: number }
/** The way with its corners rounded, on the level only: a tape that turns more sharply than it is wide folds back over itself. Every point becomes the middle of its neighbours, `reach` to either side. */
export const rounded = (pts: THREE.Vector3[], reach = 3) => pts.map((p, i) => { const r = Math.min(reach, i, pts.length - 1 - i), q = new THREE.Vector3(); for (let j = i - r; j <= i + r; j++) q.add(pts[j]); return q.divideScalar(2 * r + 1).setY(p.y); });
/** Seconds: unrolling, and going at the end. */
const UNROLL = 2.2, GO = 1.6;
const ease = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
export class Laid {
  private mesh: THREE.Mesh; private t = 0; private secs = 0; private roll = 0;
  /** From where to where it is out, as parts of its length, its length in metres, and metres between two strokes. */
  private out = { value: new THREE.Vector4() };
  /** `most` is how many points of a way it can hold. A longer one is laid with fewer. */
  constructor(scene: THREE.Scene, ws: WorldShader, private most = 320) {
    const g = new THREE.BufferGeometry(), at = (size: number) => new THREE.BufferAttribute(new Float32Array(most * 2 * size), size).setUsage(THREE.DynamicDrawUsage); for (const [n, size] of [['position', 3], ['normal', 3], ['color', 3], ['aMat', 4]] as const) g.setAttribute(n, at(size));
    g.setIndex(Array.from({ length: most - 1 }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 2 + k)).flat()); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, inkMaterial(ws, { solid: true, side: THREE.DoubleSide, castShadow: false, grain: 0, hatch: 0, common: 'uniform vec4 uOut;', uniforms: { uOut: this.out },
      finish: `if (vCol.r > uOut.x || vCol.r < uOut.y) discard; float m = vCol.r * uOut.z / uOut.w, w = fwidth(m), over = abs(vCol.g - .5) * 2.;
        float stroke = (1. - smoothstep(.07, .07 + w, abs(fract(m + .5) - .5))) * (1. - smoothstep(.3, .6, w));
        col = mix(vec3(1., .3, .015) * (1.6 + 8. * exp(-60. * (uOut.x - vCol.r))), vec3(.04, .015, .02), max(stroke, smoothstep(.72, .8, over)));` }));
    this.mesh.frustumCulled = this.mesh.visible = false; scene.add(this.mesh);
  }
  get lies() { return this.mesh.visible; }
  /** Lays it down for `secs` seconds, with a stroke every `every` metres. It unrolls in `roll` seconds, at an even pace when that is given. */
  lay(way: Lay[], every: number, secs = 9, roll = 0) {
    way = this.fit(way); const n = way.length; if (n < 2) return; const g = this.mesh.geometry, whole = way[n - 1].m, up = new THREE.Vector3(), N = g.attributes.normal, C = g.attributes.color;
    way.forEach((q, i) => { up.crossVectors(way[Math.min(n - 1, i + 1)].p.clone().sub(way[Math.max(0, i - 1)].p), q.side).normalize(); for (const k of [0, 1]) { N.setXYZ(i * 2 + k, up.x, up.y, up.z); C.setXYZ(i * 2 + k, q.m / whole, 1 - k, 0); } });
    N.needsUpdate = C.needsUpdate = true; g.setDrawRange(0, (n - 1) * 6); this.mesh.position.set(0, 0, 0); this.mesh.quaternion.identity(); this.mesh.scale.setScalar(1); this.mesh.visible = true; this.move(way);
    this.t = 0; this.secs = secs; this.roll = roll; this.out.value.set(0, 0, whole, every);
  }
  /** Enough of that: it goes from here. */
  lift() { this.secs = Math.min(this.secs, this.t); }
  /** The same way somewhere else, for worlds whose ground moves under the walker. */
  move(way: Lay[]) { const a = this.mesh.geometry.attributes.position; this.fit(way).forEach((q, i) => { for (const [k, s] of [[0, 1], [1, -1]]) a.setXYZ(i * 2 + k, q.p.x + q.side.x * s, q.p.y + q.side.y * s, q.p.z + q.side.z * s); }); a.needsUpdate = true; }
  /** Goes along when the world is taken through a symmetry. */
  transform(M: THREE.Matrix4) { if (this.lies) this.mesh.applyMatrix4(M); }
  private fit(way: Lay[]) { const n = way.length, to = this.most; return n <= to ? way : Array.from({ length: to }, (_, i) => way[Math.round(i * (n - 1) / (to - 1))]); }
  update(dt: number) { if (!this.lies) return; this.t += dt; this.out.value.x = 1.001 * (this.roll ? Math.min(1, this.t / this.roll) : ease((this.t - .4) / UNROLL)); this.out.value.y = ease((this.t - this.secs) / GO); if (this.t > this.secs + GO) this.mesh.visible = false; }
}
