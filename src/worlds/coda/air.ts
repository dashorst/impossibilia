import * as THREE from 'three';
import type { Game } from '../../engine/game';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import type { Drift } from './moods';
import { frame } from './tape';

const BOX = [34, 22, 34], N = 620;
/** What drifts through the air: one swarm in a box round the walker that lies as the sky lies, and changes its nature with the mood. */
export class Air {
  private mesh: THREE.InstancedMesh; private last: THREE.Vector3 | null = null; private o = new THREE.Vector3();
  private u = { uAirC: { value: new THREE.Vector3() }, uAirO: { value: new THREE.Vector3() }, uAirK: { value: new THREE.Vector4() }, uAirS: { value: 0 }, uAirA: { value: new THREE.Color() }, uAirB: { value: new THREE.Color() } };
  constructor(scene: THREE.Scene, ws: WorldShader, private loc: THREE.Matrix3) {
    const g = new Geo(6); g.paint({ color: '#ffffff', vary: 0, collide: false }); g.mesh([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3]);
    this.mesh = new THREE.InstancedMesh(g.build(), inkMaterial(ws, { side: THREE.DoubleSide, solid: true, castShadow: false, hatch: 0, grain: 0, translucency: .6, uniforms: this.u, common: 'uniform vec3 uAirC, uAirO, uAirA, uAirB; uniform vec4 uAirK; uniform float uAirS; VARY vec3 vQ;', vertex: `{
      float i = float(gl_InstanceID); vec4 r = vec4(hash11(i + .5), hash11(i * 1.7 + 9.), hash11(i * 2.3 + 31.), hash11(i * 3.1 + 77.)); vec3 B = vec3(${BOX.map((b) => b.toFixed(1)).join()}), l = (fract(r.xyz + uAirO / B) - .5) * B, e = abs(l) / B * 2.;
      l += vec3(sin(uTime * (.4 + r.w) + r.x * 40.), .35 * sin(uTime * (.7 + r.y) + r.z * 30.), cos(uTime * (.5 + r.z) + r.y * 40.)) * uAirK.y; vec3 c = uAirC + l * uLoc, up = vec3(0., 1., 0.) * uLoc, f = normalize(uEye - c), x = cross(up, f); x = dot(x, x) > 1e-6 ? normalize(x) : vec3(1., 0., 0.) * uLoc; vec3 y = cross(f, x);
      float z = uAirK.z * (.6 + .8 * r.w) * step(fract(r.w * 7.3 + r.x), uAirK.w) * smoothstep(1., .8, max(e.x, max(e.y, e.z))) * smoothstep(2.4, 6., distance(c, uEye)); vQ = vec3(p.xy, r.x);
      if (uAirK.x > 2.5 && uAirK.x < 3.5) p = c + x * p.x * .007 * step(1e-4, z) + up * p.y * z; else if (uAirK.x > 1.5 && uAirK.x < 4.5) { float a = uTime * (1. + r.x * 2.) + r.y * 6.28, b = uTime * (.7 + r.z) + r.w * 6.28; vec3 h = vec3(cos(a), 0., sin(a)), v = vec3(-sin(a) * sin(b), cos(b), cos(a) * sin(b)); p = c + (h * p.x + v * p.y * (uAirK.x < 2.5 ? .55 : .72)) * z; f = cross(h, v); } else p = c + (x * p.x + y * p.y) * z;
      nrm = f; }`, surface: `{ float k = uAirK.x, d = length(vQ.xy); s.albedo = mix(uAirA, uAirB, step(.5, vQ.z)); float g = uAirS;
      if (k < 1.5) { if (d > 1.) discard; g *= pow(1. - d, 1.5) * 1.6; } else if (k < 2.5) { if (abs(vQ.y) > 1. - vQ.x * vQ.x) discard; } else if (k < 3.5) { g *= 1. - abs(vQ.y); } else if (k < 4.5) { float ln = step(.45, fract(vQ.y * 3.5 + .2)) * step(abs(vQ.x), .72 - .3 * hash11(floor(vQ.y * 3.5 + .2) + vQ.z * 9.)); s.albedo *= 1. - .6 * ln; } else if (k < 5.5) { if (d > 1.) discard; } else { if (d > 1. || d < .82 && length(vQ.xy - vec2(-.35, .4)) > .2) discard; }
      s.emissive = s.albedo * g; s.rough = .8; s.ink = 0.; }` }), N); this.mesh.frustumCulled = false; const id = new THREE.Matrix4(); for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, id); scene.add(this.mesh);
  }
  update(g: Game, s: number, d: Drift, dt: number) {
    const p = g.walker.pos, u = this.u, B = BOX; this.o.set(0, -d.fall * dt, 0); if (this.last && this.last.distanceToSquared(p) < 9) this.o.add(this.last.clone().sub(p).applyMatrix3(this.loc)); this.last = p.clone();
    const o = u.uAirO.value.add(this.o); o.set(((o.x % B[0]) + B[0]) % B[0], ((o.y % B[1]) + B[1]) % B[1], ((o.z % B[2]) + B[2]) % B[2]);
    u.uAirC.value.copy(p).addScaledVector(frame(s).n, 3); u.uAirK.value.set(d.kind, d.sway, d.size, d.share); u.uAirS.value = d.glow; u.uAirA.value.set(d.a); u.uAirB.value.set(d.b); this.mesh.visible = d.kind > 0 && d.share > .01 && g.orbit.overview < .7;
  }
}
