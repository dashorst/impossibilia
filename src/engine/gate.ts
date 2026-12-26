import * as THREE from 'three';
import type { Body, Collider } from './collider';
import { Geo } from './geo';
import type { Game } from './game';
import { COMMON } from './glsl';
import { LAYER } from './pipeline';
import { U } from './uniforms';

/*
 * A round gate in one place through which another one is seen, and walked into.
 *
 * What is behind it is not there: tools/gates.mjs has kept the light all round the spot where that place begins, and how far off everything is. For every point of the
 * opening the line of sight goes on into that until it meets something, so what is near moves before what is far, from either side of the frame. A moon hangs in the
 * opening. It is eclipsed a little further with every thing that is found, and once WANTED are, it is gone.
 */
export interface GateSpec { /** The middle of the opening, on the ground. */ at: THREE.Vector3; /** The way somebody goes in from the side it faces. */ into: THREE.Vector3; r: number; /** How high the middle of the opening is. */ mid: number; /** Which place it leads to, and what that is called in the save. */ to: number; key: string; /** How much more light it gives here than it does there. */ gain?: number }
/** So many things found open it. */
export const WANTED = 4;
/** The point that was kept lies so high over the ground. Light and distance are written as in tools/gates.mjs. */
const HIGH = 1.35, TOP = 6, NEAR = .3, FAR = 400;
/** How far behind them the eye goes through after somebody, how far they walk on the other side before it is that place, and how fast. */
const CLOSE = 2.3, ON = 2.55, PACE = 2.3;
/** Seconds in which what was seen through the gate becomes the place itself. */
const MELT = 1.1;

const SEEN = /* glsl */ `
uniform sampler2D tLight, tDeep; uniform mat3 uIn; uniform vec3 uAt; uniform vec4 uGate; uniform vec2 uPix; uniform vec4 uOpen;
vec2 onMap(vec3 h){ return vec2(atan(h.x, h.z) / 6.2831853 + .5, .5 + asin(clamp(h.y, -1., 1.)) / 3.14159265); }
// evenly from point to point, but not from a rim to what lies behind it
float deep(vec3 h){ vec2 q = onMap(h); ivec2 z = textureSize(tDeep, 0); float a = texelFetch(tDeep, clamp(ivec2(q * vec2(z)), ivec2(0), z - 1), 0).r, b = textureLod(tDeep, q, 0.).r; return abs(a - b) > .05 * a ? a : b; }
// from p, seen from the point that was kept, along d. Whatever lies further in front of the line than it can be thick is passed behind.
vec3 seen(vec3 p, vec3 d, float from){
  float t = 0., was = 0., step = .06; vec3 h = normalize(p + d * ${FAR.toFixed(0)}.); bool hit = false;
  for (int i = 0; i < 72; i++) { vec3 q = p + d * t; float r = length(q), D = deep(q / max(r, 1e-4)), over = r - D; if (over > 0. && over < .05 + .05 * D + step * 1.3) { hit = true; break; } was = t; t += step; step *= 1.095; if (t > ${FAR.toFixed(0)}.) break; }
  if (hit) { float a = was, b = t; for (int i = 0; i < 7; i++) { float m = (a + b) * .5; vec3 q = p + d * m; float r = length(q); if (r > deep(q / max(r, 1e-4))) b = m; else a = m; } t = b; h = normalize(p + d * b); } else t = ${FAR.toFixed(0)}.;
  float wide = uPix.x * (from + t) / max(.2, length(p + d * t)) * 4096. / 6.2831853; vec3 c = textureLod(tLight, onMap(h), log2(max(1., wide))).rgb; return pow(c, vec3(2.2)) * ${TOP.toFixed(1)} * uPix.y;
}
`;
/** A picture of all round, once it is there. */
async function maps(key: string) {
  const image = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }), [light, deep] = await Promise.all([image(`gates/${key}.webp`), image(`gates/${key}.png`)]);
  const tl = new THREE.Texture(light); tl.wrapS = THREE.RepeatWrapping; tl.generateMipmaps = true; tl.minFilter = THREE.LinearMipmapLinearFilter; tl.needsUpdate = true;
  const w = deep.width, h = deep.height, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(deep, 0, 0); const px = x.getImageData(0, 0, w, h).data, far = new Uint16Array(w * h), span = Math.log(FAR / NEAR) / 65535;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = (j * w + i) * 4; far[(h - 1 - j) * w + i] = THREE.DataUtils.toHalfFloat(NEAR * Math.exp((px[p] * 256 + px[p + 1]) * span)); }
  const td = new THREE.DataTexture(far, w, h, THREE.RedFormat, THREE.HalfFloatType); td.wrapS = THREE.RepeatWrapping; td.minFilter = td.magFilter = THREE.LinearFilter; td.needsUpdate = true; return { tl, td };
}

export class Gate {
  private u = { tLight: { value: null as THREE.Texture | null }, tDeep: { value: null as THREE.Texture | null }, uIn: { value: new THREE.Matrix3() }, uAt: { value: new THREE.Vector3() }, uGate: { value: new THREE.Vector4() }, uPix: { value: new THREE.Vector2(.001, 1) }, /** How far the shadow is from the middle of the moon, in radii, whether the picture is there, and how strongly its edge shines. */ uOpen: { value: new THREE.Vector4(2.1, 0, 0, 0) } };
  private disc: THREE.Mesh; private veil: THREE.Mesh; private plug: Body; private up = new THREE.Vector3(0, 1, 0); private side = new THREE.Vector3(); private asked = false; private was = 0; private far = 9;
  /** How far they are in, once they have gone through, and which way: 1 from the front. */ private on = -1; private way = 1; private done = false;
  /** 0 while the moon is whole, 1 once it is gone. */ part = -1;
  constructor(readonly spec: GateSpec, scene: THREE.Scene, collider: Collider) {
    const { at, into, r, mid } = spec, u = this.u; this.side.crossVectors(into, this.up); u.uIn.value.set(this.side.x, this.side.y, this.side.z, 0, 1, 0, into.x, into.y, into.z); u.uAt.value.copy(at); u.uGate.value.set(r, mid, 0, 0); u.uPix.value.y = spec.gain ?? 1;
    const face = new THREE.Matrix4().makeBasis(this.side.clone().negate(), this.up, into.clone().negate()).setPosition(at);
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, ...u }, vertexShader: 'out vec3 vAt; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${COMMON}${SEEN} in vec3 vAt; layout(location=0) out vec4 o; void main(){ vec3 e = uEye - vAt, p = uIn * (vAt - uAt), d = uIn * normalize(-e); float from = length(e); vec2 q = vec2(p.x, p.y - uGate.y) / uGate.x;
        // the moon, and the shadow that goes over it
        float s = length(q - vec2(uOpen.x, -.12 * uOpen.x)) - 1.02, w = fwidth(s) + 1e-4, lit = smoothstep(-w, w, s), z = sqrt(max(0., 1. - dot(q, q)));
        vec3 through = mix(vec3(.02, .05, .09), seen(vec3(p.x, p.y - ${HIGH.toFixed(2)}, p.z), d, from), uOpen.y);
        float sea = texture(uNoise, vec3(q * .23 + .31, .2)).r * .6 + texture(uNoise, vec3(q * .61, .7)).r * .4; vec3 moon = mix(vec3(.62, .66, .7), vec3(1., .96, .86), smoothstep(.34, .62, sea)) * (.35 + .65 * z) * (uSkyAmb * 1.1 + uSunColor * .22 + .12);
        vec3 c = mix(through, moon, lit); c += vec3(1., .82, .5) * exp(-abs(s) * 34.) * uOpen.z * step(uOpen.x, 2.02); o = vec4(c, 1.); }` });
    const g = new THREE.CircleGeometry(r, 64).translate(0, mid, 0); this.disc = new THREE.Mesh(g, mat); this.disc.matrixAutoUpdate = false; this.disc.matrix.copy(face); this.disc.layers.set(LAYER.clear); this.disc.userData.noShadow = true; scene.add(this.disc);
    // once the eye has gone through there is nothing else to see
    const all = new THREE.BufferGeometry(); all.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.veil = new THREE.Mesh(all, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...u, uBack: { value: new THREE.Matrix4() } }, vertexShader: `uniform mat4 uBack; out vec3 vD; void main(){ vec4 q = uBack * vec4(position.xy, 1., 1.); vD = q.xyz / q.w - cameraPosition; gl_Position = vec4(position.xy, ${(VEIL * 2 - 1).toFixed(3)}, 1.); }`,
      fragmentShader: `${COMMON}${SEEN} in vec3 vD; layout(location=0) out vec4 o; void main(){ vec3 p = uIn * (uEye - uAt); o = vec4(seen(vec3(p.x, p.y - ${HIGH.toFixed(2)}, p.z), uIn * normalize(vD), 0.), 1.); }` }));
    this.veil.frustumCulled = false; this.veil.visible = false; this.veil.renderOrder = 999; this.veil.layers.set(LAYER.clear); this.veil.userData.noShadow = true; scene.add(this.veil);
    const hull = new Geo(1); hull.hull(r * 1.9, mid + r, .12, 0, 0, 0); this.plug = collider.add(hull.collision(), face); this.shut = face;
  }
  private shut: THREE.Matrix4;
  /** Whether somebody is on their way through. */
  get goes() { return this.on >= 0; }
  /** Where the walker is: beside the middle, over the ground, and how far beyond the gate for who comes in from the front. */
  private where(p: THREE.Vector3) { const d = p.clone().sub(this.spec.at); return [d.dot(this.side), d.y, d.dot(this.spec.into)] as const; }
  /** Takes over the walker once they are through. Says whether it did. */
  takes(g: Game, dt: number) {
    const k = g.walker, { into, r } = this.spec, [x, y, z] = this.where(k.pos), was = this.was; this.was = z;
    if (this.on < 0) { if (this.part < 1 || !this.u.uOpen.value.y || g.watch.on || g.leaving || Math.abs(y) > 1 || Math.abs(x) > r * .92 || Math.abs(z) > 1 || was * z > 0 || was === z) return false; this.on = 0; this.way = Math.sign(z - was) || 1; }
    this.on = Math.min(ON, this.on + PACE * dt); const go = into.clone().multiplyScalar(this.way); k.vel.copy(go).multiplyScalar(PACE); k.fwd.lerp(go, 1 - Math.exp(-dt * 8)).normalize(); k.pos.copy(this.spec.at).addScaledVector(this.side, x * Math.exp(-dt * 2.5)).addScaledVector(go, this.on); k.grounded = true; k.speed = PACE; k.travelled += PACE * dt; k.went.copy(k.vel); return true;
  }
  update(g: Game, dt: number) {
    const n = g.save.found[g.world.key]?.length ?? 0, to = Math.min(1, n / WANTED), first = this.part < 0, was = this.part, u = this.u, k = g.walker, o = g.orbit, { at, into, r } = this.spec, [x, y, z] = this.where(k.pos);
    if (first) this.part = to; else this.part += Math.sign(to - this.part) * Math.min(Math.abs(to - this.part), dt * .11); if (!first && was < 1 && this.part >= 1) g.emit('gate', { index: this.spec.to });
    // the shadow goes on evenly from one find to the next
    u.uOpen.value.x = 2.08 * (1 - this.part) ** 1.15; u.uOpen.value.z += ((this.part >= 1 ? 0 : this.part !== to ? 1.4 : .55) - u.uOpen.value.z) * (1 - Math.exp(-dt * 2)); u.uPix.value.x = 2 * Math.tan(o.cam.fov * Math.PI / 360) / g.pipe.internalSize[1];
    if (!this.asked) { this.asked = true; maps(this.spec.key).then(({ tl, td }) => { u.tLight.value = tl; u.tDeep.value = td; this.here = true; }, () => { this.asked = false; }); } if (this.here) u.uOpen.value.y = Math.min(1, u.uOpen.value.y + dt * 1.2);
    this.plug.jump(this.part >= 1 && this.here ? AWAY : this.shut);
    // the eye comes nearer as they come up to it, and goes through behind them
    const wish = k.vel, meant = this.part >= 1 && Math.abs(y) < 1 && Math.abs(x) < r && Math.abs(z) < 3.4 && wish.dot(into) * -Math.sign(z || 1) > .55 * Math.max(.6, wish.length()); if (this.goes || meant || this.far < 8) {
      const in_ = this.goes ? this.on : -Math.abs(z), want = this.goes || meant ? THREE.MathUtils.lerp(o.want, CLOSE, THREE.MathUtils.smoothstep(in_, -3.2, 1.6)) : 99; this.far = Math.min(this.far, o.dist); this.far += THREE.MathUtils.clamp(want - this.far, -6 * dt, 6 * dt); if (this.far >= o.dist - .02 && !this.goes) { this.far = 9; o.room = null; } else o.room = () => this.far; } 
    if (this.goes) { const go = into.clone().multiplyScalar(this.way), a = Math.atan2(o.dir.clone().cross(go).dot(this.up), o.dir.dot(go)); o.dir.applyAxisAngle(this.up, THREE.MathUtils.clamp(a * 5, -2.6, 2.6) * dt); o.pitch += (.2 - o.pitch) * (1 - Math.exp(-dt * 4)); }
    const cam = o.cam, eye = this.where(cam.position), beyond = this.goes && eye[2] * this.way > -.02; this.veil.visible = beyond; this.disc.visible = !beyond; if (beyond) (this.veil.material as THREE.ShaderMaterial).uniforms.uBack.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse);
    if (this.goes) this.before(g, beyond);
    if (this.goes && this.on >= ON && beyond && !this.done) { this.done = true; const turn = (v: THREE.Vector3) => new THREE.Vector3(v.dot(this.side), v.y, v.dot(into)); g.through(this.spec.to, { p: turn(k.pos.clone().sub(at)), fwd: turn(k.fwd), dir: turn(o.dir), pitch: o.pitch, dist: o.dist * Math.min(1, this.far / o.dist) }); }
  }
  private here = false;
  /** They are behind the opening, where nothing is, and would be hidden by it: they are drawn as if they were right before it. */
  private before(g: Game, beyond: boolean) {
    const cam = g.orbit.cam, z = g.walker.pos.clone().addScaledVector(this.up, .9).sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())), eye = Math.abs(this.where(cam.position)[2]), by = beyond ? .24 : Math.min(.24, Math.max(0, cam.near * (1 / Math.max(.3, eye - .25) - 1 / (z + 1.2))));
    for (const q of Object.values(g.avatar) as unknown[]) for (const m of [q].flat(2)) (m as THREE.Object3D)?.isObject3D && (m as THREE.Object3D).traverse((c) => { for (const t of [(c as THREE.Mesh).material].flat() as THREE.Material[]) if (t) { t.polygonOffset = by > 0; t.polygonOffsetUnits = -by * 2 ** 24; } });
  }
}
/** How deep in the picture what is seen beyond the gate lies, once the eye is through. */
const VEIL = .86;
const AWAY = new THREE.Matrix4().makeTranslation(0, -1e4, 0);

/** The last picture of one place stays before the page until the next one is there, and melts into it. */
export class Melt {
  private c: HTMLCanvasElement | null = null; private t = 0;
  hold(from: HTMLCanvasElement) { this.c?.remove(); const c = this.c = document.createElement('canvas'), r = from.getBoundingClientRect(); c.width = from.width; c.height = from.height; c.getContext('2d')!.drawImage(from, 0, 0); c.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;pointer-events:none`; from.after(c); this.t = 0; }
  step(dt: number) { if (!this.c) return; this.t += Math.min(dt, 1 / 30); const a = 1 - THREE.MathUtils.smoothstep(this.t, .12, MELT); this.c.style.opacity = String(a); if (a <= 0) { this.c.remove(); this.c = null; } }
}
