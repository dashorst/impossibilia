import * as THREE from 'three';
import type { WorldShader } from '../../engine/material';
import { U } from '../../engine/uniforms';
import type { Helix } from './helix';

/*
 * What the windows of a winding stair look out on.
 *
 * The stair is DROP metres deep, and its lower door lies higher than the one it starts at. So it rises while somebody goes down it, and whoever looks on from outside sees that.
 * From inside nobody does. There every window looks out from one of two places, always the same one: those of the first turn from where the stair hangs under the door it starts at,
 * those of the second from where it stands on the one it ends at. Each of them shows somebody going down an ordinary stair, and nothing outside moves.
 */
export interface HalvesShape { /** The middle of the shaft. */ at: THREE.Vector3; helix: Helix; /** How far out the windows are looked through: outside everything that belongs to the shaft. */ r: number; drop: number; head: number; /** Where along the stair the one half ends and the other begins: between two windows. */ split: number; /** Level of the top of the stair, for what is seen from either half. */ tops: [number, number] }
/** What is drawn: what is seen from one of the halves, or the shaft and whoever is in it. */
export type Part = 0 | 1 | 2;
const n = (x: number) => x.toFixed(4), INSIDE = 2;

export class Halves {
  readonly u = { /** The axis, 1 while the shaft has a light of its own, 1 while the eye is in it. */ uShaft: { value: new THREE.Vector4() }, /** Level of the top of the stair as it is drawn now, and which part that is. */ uHalf: { value: new THREE.Vector2() }, /** How much higher the eye is for either half. */ uAside: { value: new THREE.Vector2() } };
  private far = new THREE.PerspectiveCamera(); private fr = new THREE.Frustum(); private top = 0; /** What stands outside, and is not drawn with the shaft. */ private outside: THREE.Object3D[] = [];
  constructor(readonly s: HalvesShape, private windows: { a: number; y: number; p: number }[]) { this.u.uShaft.value.set(s.at.x, s.at.z, 0, 0); }
  /** What the materials of the world need to know. */
  dress(ws: WorldShader) {
    const { helix: { s: h }, r, drop, head, split } = this.s, end = h.end - h.flat[1], deep = `(-${n(drop)} * clamp((p - ${n(h.flat[0])}) / ${n(end - h.flat[0])}, 0., 1.))`;
    ws.uniforms = { ...ws.uniforms, ...this.u, uShadowI: U.uShadowI, uShadowMI: U.uShadowMI };
    ws.common = `${ws.common ?? ''}
uniform vec4 uShaft; uniform vec2 uHalf, uAside;
/** To which part belongs what the eye at e sees d further on: it is in the shaft, or beyond a window of either half. */
int part_(vec3 e, vec3 d){
  vec2 o = e.xz - uShaft.xy; float a = dot(d.xz, d.xz), b = dot(o, d.xz), q = b * b - a * (dot(o, o) - ${n(r * r)}); if (a < 1e-9 || q < 0.) return ${INSIDE};
  float t = (sqrt(q) - b) / a; if (t > 1. || t < 0.) return ${INSIDE}; vec3 c = e + d * t - vec3(uShaft.x, uHalf.x, uShaft.y); if (c.y > ${n(head)} || c.y < -${n(drop)}) return ${INSIDE};
  float p = ${n(split)} + mod(${h.dir > 0 ? '' : '-'}(atan(c.z, c.x) - ${n(h.a0)}) - ${n(split)} + PI, 2. * PI) - PI; return c.y > ${deep} + (p < ${n(split)} ? -.4 : 3.5) ? 0 : 1;
}
bool indoors(vec3 w){ return length(w.xz - uShaft.xy) < ${n(r)} && w.y > uHalf.x - ${n(drop + .4)} && w.y < uHalf.x + ${n(head + 1.3)}; }\n`;
    ws.first = `if (uShaft.w > .5 && part_(uEye, vW - uEye) != int(uHalf.y + .5)) discard;`;
    ws.aside = `vec3 aside(vec3 d){ int k = uShaft.w < .5 ? ${INSIDE} : part_(uEye, d); return vec3(0., k == 0 ? uAside.x : k == 1 ? uAside.y : 0., 0.); }`;
    ws.light = `void worldLight(vec3 wp, vec3 N, inout vec3 sun, inout vec3 amb, inout float shadow){ if (uShaft.z > .5 && indoors(wp)) shadow = innerShadow(wp, N, ign(gl_FragCoord.xy)); }`;
    ws.indoors = `uShaft.z > .5 && indoors(p)`;
  }
  /** Everything that is there before anybody comes, but for the shaft itself. */
  stands(outside: THREE.Object3D[]) { this.outside = outside; }
  /** How high the stair hangs now, whether it is lit, and whether the eye is in it. */
  set(top: number, lit: boolean, within: boolean) { const { tops } = this.s; this.top = top; this.u.uShaft.value.z = lit ? 1 : 0; this.u.uShaft.value.w = within ? 1 : 0; this.u.uHalf.value.set(top, INSIDE); this.u.uAside.value.set(tops[0] - top, tops[1] - top); }
  /** Whether anything of a half can be in the picture. */
  private shown(cam: THREE.PerspectiveCamera, half: 0 | 1) {
    const { at, r, split } = this.s, S = new THREE.Sphere(new THREE.Vector3(), 1.3); this.fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    return this.windows.some((w) => (w.p < split ? 0 : 1) === half && this.fr.intersectsSphere((S.center.set(at.x + Math.cos(w.a) * r, this.top + w.y, at.z + Math.sin(w.a) * r), S)));
  }
  /** Draws the shaft, and then the scene once for every half there is something to see of. `turn` is told which part comes, how much higher the eye is for it, and where the eye is. */
  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, inside: THREE.Object3D[], turn: (part: Part, up: number, eye: THREE.Vector3) => void) {
    const { tops } = this.s, eye = U.uEye.value.clone(), cut = U.uCut.value.y, h = this.u.uHalf.value, c = this.far, sky = scene.children.find((o) => o.renderOrder >= 1e6), lit = sky?.visible ?? false;
    const pass = (from: THREE.PerspectiveCamera, away: THREE.Object3D[]) => { const was = away.map((o) => o.visible); for (const o of away) o.visible = false; gl.render(scene, from); away.forEach((o, i) => { o.visible = was[i]; }); };
    turn(INSIDE, 0, eye); pass(cam, this.outside); if (sky) sky.visible = false;   // it is what one sees where nothing else is, from wherever one looks
    for (const half of [0, 1] as const) {
      if (!this.shown(cam, half)) continue; const up = tops[half] - this.top; c.copy(cam, false); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; c.matrixWorld.copy(cam.matrixWorld); c.matrixWorld.elements[13] += up; c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.layers.mask = cam.layers.mask;
      U.uEye.value.setFromMatrixPosition(c.matrixWorld); U.uCut.value.y = 0; h.set(tops[half], half); turn(half, up, U.uEye.value); pass(c, inside);
    }
    U.uEye.value.copy(eye); U.uCut.value.y = cut; h.set(this.top, INSIDE); if (sky) sky.visible = lit; turn(INSIDE, 0, eye);
  }
}
