import * as THREE from 'three';
import type { Collider } from '../../engine/collider';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import { rng } from '../../engine/noise';

const EACH = 7, LANES = 2;

/**
 * Paper lanterns that hang in the air between the streets, each by the down of its own street. They rise when the plate is finished
 * and stay. A lane is a line along a street that nothing crosses, so a lantern can follow it for ever.
 */
export function lanterns(ws: WorldShader, F: THREE.Matrix4[][], col: Pick<Collider, 'cast'>, L: number) {
  const R = rng(417), at = (M: THREE.Matrix4, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(M), lanes: { M: THREE.Matrix4; y: number; z: number }[] = [];
  for (const M of F.flat()) {
    const along = new THREE.Vector3(1, 0, 0).transformDirection(M), open: { y: number; z: number }[] = [];
    for (let y = 4.1; y < 6; y += .45) for (let z = -4; z < 4.6; z += .5) if ([[0, 0], [0, .55], [0, -.55], [.55, 0], [-.55, 0]].every(([a, b]) => !col.cast(at(M, -L / 2, y + a, z + b), along, L - .1))) open.push({ y, z });
    for (let i = 0; i < LANES && open.length; i++) { const q = open.splice(Math.floor(R() * open.length), 1)[0]; lanes.push({ M, ...q }); for (let j = open.length - 1; j >= 0; j--) if (Math.hypot(open[j].y - q.y, open[j].z - q.z) < 1.5) open.splice(j, 1); }
  }
  const g = new Geo(9), lit = { value: 0 };
  g.with({ color: '#ffffff', vary: 0, collide: false }, () => g.lathe([[.15, -.3], [.24, -.16], [.27, .04], [.22, .24], [.13, .33]], 9));
  g.with({ color: '#1c1420', vary: 0, collide: false }, () => { for (const [r, y] of [[.16, -.31], [.14, .34]]) g.lathe([[0, y - .02], [r, y - .02], [r, y + .02], [0, y + .02]], 9); });
  const m = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { solid: true, grain: 0, hatch: .2, castShadow: false, uniforms: { uLit: lit }, common: 'uniform float uLit;', vertex: `{ float i = float(gl_InstanceID), n = floor(i / 8.), lane = floor(n / ${EACH}.), h = hash11(n + 3.), up = smoothstep(h * .65, h * .65 + .35, uLit), way = mod(lane, 2.) * 2. - 1.;
    vec3 c = vec3(uTime * way * (.22 + .16 * hash11(lane + 11.)), sin(uTime * .5 + h * 40.) * .22 - (1. - up) * 3.6, cos(uTime * .37 + h * 30.) * .16); float a = sin(uTime * .9 + h * 50.) * .12; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy; p *= 1.5 * smoothstep(0., .25, up);
    c = (M * vec4(c, 1.)).xyz; c -= ${(2 * L).toFixed(1)} * floor((c - uEye) / ${(2 * L).toFixed(1)} + .5); p = mat3(M) * p + c; nrm = mat3(M) * nrm; M = mat4(1.); }`, surface: 'if (vCol.b + vCol.g > .3) { float w = smoothstep(.34, -.2, vP.y); s.emissive += vCol * vCol * (.5 + 2.6 * w * w) + vec3(1., .8, .45) * pow(w, 6.) * 1.2; }' }), lanes.length * EACH * 8);
  const hues = ['#ffb45a', '#ffb45a', '#ffc987', '#ff8f7a', '#ffd9a0', '#9fe0d8'].map((c) => new THREE.Color(c)), X = new THREE.Matrix4(); let n = 0;
  lanes.forEach(({ M, y, z }) => { for (let j = 0; j < EACH; j++) { const x = (j + .2 + R() * .6) / EACH * L, c = hues[Math.floor(R() * hues.length)]; for (let q = 0; q < 8; q++) { const p = at(M, x, y, z).add(new THREE.Vector3(q & 1, q >> 1 & 1, q >> 2).multiplyScalar(L)); m.setMatrixAt(n, X.copy(M).setPosition(p)); m.setColorAt(n++, c); } } });
  m.frustumCulled = false; m.visible = false;
  return { mesh: m, lanes: lanes.length, /** 0: not yet. 1: all of them up. */ rise(to: number) { lit.value = to; m.visible = to > 0; } };
}
