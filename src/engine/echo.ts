import * as THREE from 'three';

/** Draws everything under `src` again at each of the given symmetries. Geometry and materials are shared, so cloth and gait are copied too. */
export class Echo {
  private pairs: { src: THREE.Mesh; twin: THREE.InstancedMesh }[] = []; private m = new THREE.Matrix4(); private flip: THREE.Matrix4 | null = null;
  constructor(scene: THREE.Object3D, src: THREE.Object3D, readonly copies: THREE.Matrix4[], o: { shadow?: boolean } = {}) {
    // mirrored copies turn triangles inside out, which three only notices on the mesh itself, not on its instances
    if (copies[0].determinant() < 0) this.flip = copies[0].clone().invert();
    src.traverse((x) => {
      const s = x as THREE.Mesh; if (!s.isMesh || (s as THREE.InstancedMesh).isInstancedMesh) return;
      const twin = new THREE.InstancedMesh(s.geometry, s.material, copies.length); twin.frustumCulled = false; twin.userData.noShadow = !o.shadow; twin.userData.roams = src.userData.roams; twin.matrixAutoUpdate = false; if (this.flip) twin.matrix.copy(copies[0]);
      scene.add(twin); this.pairs.push({ src: s, twin });
    });
  }
  set visible(v: boolean) { for (const p of this.pairs) p.twin.visible = v; }
  /** Call after the source has moved. */
  update() { for (const { src, twin } of this.pairs) { src.updateWorldMatrix(true, false); this.copies.forEach((c, i) => { this.m.multiplyMatrices(c, src.matrixWorld); if (this.flip) this.m.premultiply(this.flip); twin.setMatrixAt(i, this.m); }); twin.instanceMatrix.needsUpdate = true; } }
}
