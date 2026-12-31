import * as THREE from 'three';
import type { WorldShader } from '../../engine/material';
import { U } from '../../engine/uniforms';
import type { Helix } from './helix';

/*
 * What the windows of a winding stair look out on.
 *
 * The stair is DROP metres deep, and its lower door lies UP metres above where the stair can reach from the upper one. So it stands in two places: hung from the door it starts at,
 * and put down on the one it ends at. Everything seen past the shaft is drawn from both, and every window shows one of them, always the same, wherever one looks at it from:
 * those of the first turn the first, those of the second the other. Each of them shows somebody going down an ordinary stair. Nothing outside moves.
 */
export interface HalvesShape { /** The middle of the shaft. */ at: THREE.Vector3; helix: Helix; /** How far out the windows are looked through: outside everything that belongs to the shaft. */ r: number; drop: number; head: number; /** Where along the stair the one half ends and the other begins: between two windows. */ split: number; /** Level of the top of the stair in either half. */ tops: [number, number] }
const n = (x: number) => x.toFixed(4);

export class Halves {
  readonly u = { /** The axis, 1 while the shaft has a light of its own, 1 while the eye is in it. */ uShaft: { value: new THREE.Vector4() }, /** Level of the top of the stair as it is drawn now, which half is drawn now, and in which one the walker is. */ uHalf: { value: new THREE.Vector4() }, /** How much higher the eye is for either half. */ uAside: { value: new THREE.Vector2() } };
  private far = new THREE.PerspectiveCamera(); private fr = new THREE.Frustum(); own: 0 | 1 = 0;
  constructor(readonly s: HalvesShape, private windows: { a: number; y: number; p: number }[]) { this.u.uShaft.value.set(s.at.x, s.at.z, 0, 0); }
  /** What the materials of the world need to know. */
  dress(ws: WorldShader) {
    const { helix: { s: h }, r, drop, head, split } = this.s, end = h.end - h.flat[1], deep = `(-${n(drop)} * clamp((p - ${n(h.flat[0])}) / ${n(end - h.flat[0])}, 0., 1.))`;
    ws.uniforms = { ...ws.uniforms, ...this.u, uShadowI: U.uShadowI, uShadowMI: U.uShadowMI };
    ws.common = `${ws.common ?? ''}
uniform vec4 uShaft, uHalf; uniform vec2 uAside;
/** Through which half of the shaft the eye at e sees what lies d further on. */
int half_(vec3 e, vec3 d){
  int own = int(uHalf.z + .5); vec2 o = e.xz - uShaft.xy; float a = dot(d.xz, d.xz), b = dot(o, d.xz), q = b * b - a * (dot(o, o) - ${n(r * r)}); if (a < 1e-9 || q < 0.) return own;
  float t = (sqrt(q) - b) / a; if (t > 1. || t < 0.) return own; vec3 c = e + d * t - vec3(uShaft.x, uHalf.x, uShaft.y); if (c.y > ${n(head)} || c.y < -${n(drop)}) return own;
  float p = ${n(split)} + mod(${h.dir > 0 ? '' : '-'}(atan(c.z, c.x) - ${n(h.a0)}) - ${n(split)} + PI, 2. * PI) - PI; return c.y > ${deep} + (p < ${n(split)} ? -.4 : 3.5) ? 0 : 1;
}
bool indoors(vec3 w){ return length(w.xz - uShaft.xy) < ${n(r)} && w.y > uHalf.x - ${n(drop + .4)} && w.y < uHalf.x + ${n(head + 1.3)}; }\n`;
    ws.first = `if (uShaft.w > .5 && half_(uEye, vW - uEye) != int(uHalf.y + .5)) discard;`;
    ws.aside = `vec3 aside(vec3 d){ return uShaft.w < .5 ? vec3(0.) : vec3(0., half_(uEye, d) == 0 ? uAside.x : uAside.y, 0.); }`;
    ws.light = `void worldLight(vec3 wp, vec3 N, inout vec3 sun, inout vec3 amb, inout float shadow){ if (uShaft.z > .5 && indoors(wp)) shadow = innerShadow(wp, N, ign(gl_FragCoord.xy)); }`;
    ws.indoors = `uShaft.z > .5 && indoors(p)`;
  }
  /** Where the walker is, and whether the eye is in there with them. */
  set(own: 0 | 1, lit: boolean, within: boolean) { const { tops } = this.s; this.own = own; this.u.uShaft.value.z = lit ? 1 : 0; this.u.uShaft.value.w = within ? 1 : 0; this.u.uHalf.value.set(tops[own], own, own, 0); this.u.uAside.value.set(tops[0] - tops[own], tops[1] - tops[own]); }
  get within() { return this.u.uShaft.value.w > .5; }
  /** Whether anything of a half can be in the picture. */
  private shown(cam: THREE.PerspectiveCamera, half: 0 | 1) {
    const { at, tops, r, split } = this.s, S = new THREE.Sphere(new THREE.Vector3(), 1.3); this.fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    return this.windows.some((w) => (w.p < split ? 0 : 1) === half && this.fr.intersectsSphere((S.center.set(at.x + Math.cos(w.a) * r, tops[this.own] + w.y, at.z + Math.sin(w.a) * r), S)));
  }
  /** Draws the scene once for every half there is something to see of. `turn` is told which one comes, how much higher the eye is for it, and where the eye is. */
  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, turn: (half: 0 | 1, up: number, eye: THREE.Vector3) => void) {
    const { tops } = this.s, own = this.own, eye = U.uEye.value.clone(), cut = U.uCut.value.y, sky = scene.children.find((o) => o.renderOrder >= 1e6), lit = sky?.visible ?? false, other = (1 - own) as 0 | 1, both = this.shown(cam, other), h = this.u.uHalf.value;
    if (sky) sky.visible = lit && !both; gl.render(scene, cam); if (!both) return;
    const up = tops[other] - tops[own], c = this.far; c.copy(cam, false); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; c.matrixWorld.copy(cam.matrixWorld); c.matrixWorld.elements[13] += up; c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.layers.mask = cam.layers.mask;
    U.uEye.value.setFromMatrixPosition(c.matrixWorld); U.uCut.value.y = 0; h.x = tops[other]; h.y = other; if (sky) sky.visible = lit; turn(other, up, U.uEye.value);
    gl.render(scene, c); U.uEye.value.copy(eye); U.uCut.value.y = cut; h.x = tops[own]; h.y = own; turn(own, 0, eye);
  }
}
