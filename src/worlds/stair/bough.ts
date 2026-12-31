import * as THREE from 'three';
import { inkMaterial, type InkMaterial, type WorldShader } from '../../engine/material';

/*
 * Where the endless stair comes to an end, twice.
 *
 * Four flights that only climb have two loose ends, and one lies eight metres and eighty above the other. They are always put where the line from the eye through the tree meets the
 * stair again on the far side. There every piece is there twice, high and low, and one bough of the tree divides the picture: on one side of the middle of it one sees the high
 * end, on the other the low one. So a piece goes from the one to the other behind the bark, a hair's breadth at a time, however anybody walks or turns, and nothing is seen to move.
 */
const POINTS = 18;
export class Bough {
  readonly u = { /** The middle of the bough from its foot to its top, as the eye sees it: how far beside the tree, and how steeply up. */ uBough: { value: Array.from({ length: POINTS }, () => new THREE.Vector2()) }, uBoughE: { value: new THREE.Vector3() }, /** From the eye to the tree. */ uBoughD: { value: new THREE.Vector2(0, 1) } };
  private path: THREE.Vector3[] = []; private sides = new Map<THREE.InstancedMesh, THREE.InstancedBufferAttribute>(); private n = new Map<THREE.InstancedMesh, number>(); readonly material: InkMaterial;
  constructor(ws: WorldShader) {
    const common = /* glsl */ `
#ifdef attribute
attribute float aSide;   // 1 for the high one of two, -1 for the low one, 0 for what is there once
#endif
VARY float vSide; uniform vec2 uBough[${POINTS}]; uniform vec3 uBoughE; uniform vec2 uBoughD;
/** Whether something at w is on its own side of the bough. */
float beyond(vec3 w){
  if (abs(vSide) < .5) return 1.; vec3 d = w - uBoughE; float a = dot(d.xz, uBoughD), b = dot(d.xz, vec2(-uBoughD.y, uBoughD.x)); if (a < .1) return 1.;
  float up = d.y / length(d.xz), at = uBough[0].x; for (int i = 1; i < ${POINTS}; i++) if (up > uBough[i - 1].y) at = mix(uBough[i - 1].x, uBough[i].x, clamp((up - uBough[i - 1].y) / max(1e-4, uBough[i].y - uBough[i - 1].y), 0., 1.));
  return (atan(b, a) - at) * vSide > 0. ? 1. : 0.;
}\n`;
    this.material = inkMaterial(ws, { uniforms: this.u as unknown as Record<string, THREE.IUniform>, common, vertex: 'vSide = aSide; vSeed = hash12(instanceMatrix[3].xz);', left: 'beyond(vW)' });
    // the shadows are divided as the picture is
    this.material.shadowTwin!.fragmentShader = `precision highp float;\n#define VARY in\nVARY vec3 vW;${common}void main(){ if (beyond(vW) < .5) discard; }`;
  }
  /** The bough goes along these points, upwards. */
  along(path: THREE.Vector3[]) { this.path = path; }
  /** Makes a mesh of pieces ready to hold any of them twice. */
  twice(m: THREE.InstancedMesh) { const a = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count), 1); a.setUsage(THREE.DynamicDrawUsage); m.geometry.setAttribute('aSide', a); this.sides.set(m, a); return m; }
  /** From here the picture is divided, and the pieces are put down anew. */
  begin(eye: THREE.Vector3) {
    const l = Math.hypot(eye.x, eye.z) || 1e-3, x = -eye.x / l, z = -eye.z / l, P = this.path; this.u.uBoughE.value.copy(eye); this.u.uBoughD.value.set(x, z);
    for (let i = 0; i < POINTS; i++) { const p = P[Math.min(i, P.length - 1)], dx = p.x - eye.x, dz = p.z - eye.z; this.u.uBough.value[i].set(Math.atan2(dz * x - dx * z, dx * x + dz * z), (p.y - eye.y) / Math.hypot(dx, dz)); }
    this.n.clear();
  }
  put(m: THREE.InstancedMesh, M: THREE.Matrix4, side: number) { const i = this.n.get(m) ?? 0; m.setMatrixAt(i, M); this.sides.get(m)!.array[i] = side; this.n.set(m, i + 1); }
  end() { for (const [m, n] of this.n) { m.count = n; m.instanceMatrix.needsUpdate = this.sides.get(m)!.needsUpdate = true; } }
}
