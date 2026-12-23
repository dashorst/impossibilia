import * as THREE from 'three';

/** Draw the first n copies, and send only those to the graphics card: the tables are made for the worst case and mostly empty. */
export function sent(m: THREE.InstancedMesh, n: number) {
  m.count = n; if (!n) return; for (const [a, size] of [[m.instanceMatrix, 16], [m.instanceColor, 3]] as const) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * size); a.needsUpdate = true; }
}
/** Draws one mesh once per group element, nearest first, skipping copies outside the view. */
export class Cells {
  readonly meshes: THREE.InstancedMesh[]; private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sp = new THREE.Sphere(); private box = new THREE.Box3(); private at = new THREE.Box3(); private pool: { m: THREE.Matrix4; d: number }[]; private vis: { m: THREE.Matrix4; d: number }[] = [];
  constructor(parts: { geometry: THREE.BufferGeometry; material: THREE.Material; maxDist?: number; minDist?: number }[], transforms: THREE.Matrix4[], private radius: number, private center = new THREE.Vector3()) {
    this.pool = transforms.map((m) => ({ m, d: 0 }));
    for (const p of parts) { p.geometry.computeBoundingBox(); this.box.union(p.geometry.boundingBox!); }
    this.meshes = parts.map((p) => { const m = new THREE.InstancedMesh(p.geometry, p.material, transforms.length); m.frustumCulled = false; m.userData.maxDist = p.maxDist ?? Infinity; m.userData.minDist = p.minDist ?? -Infinity; return m; });
  }
  addTo(s: THREE.Object3D) { this.meshes.forEach((m) => s.add(m)); return this; }
  /** Casters just outside the view still throw shadows into it, hence the margin. `within` drops copies that a cut-away hides. */
  cull(cam: THREE.PerspectiveCamera, margin = 1.25, within: { intersectsBox(b: THREE.Box3): boolean } | null = null) {
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const eye = cam.position, vis = this.vis; vis.length = 0;
    for (const c of this.pool) { const m = c.m, s = m.getMaxScaleOnAxis(); this.sp.center.copy(this.center).applyMatrix4(m); this.sp.radius = this.radius * s * margin; if (this.fr.intersectsSphere(this.sp) && (!within || within.intersectsBox(this.at.copy(this.box).applyMatrix4(m)))) { c.d = this.sp.center.distanceTo(eye) - this.sp.radius; vis.push(c); } }
    vis.sort((a, b) => a.d - b.d); for (const mesh of this.meshes) { let n = 0; for (const v of vis) { if (v.d > mesh.userData.maxDist) break; if (v.d < mesh.userData.minDist) continue; mesh.setMatrixAt(n++, v.m); } sent(mesh, n); }
  }
}
/** Translations of a cubic lattice, (2n+1)^3 of them. */
export const lattice = (size: number, n: number) => { const o: THREE.Matrix4[] = []; for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) o.push(new THREE.Matrix4().makeTranslation(x * size, y * size, z * size)); return o; };
