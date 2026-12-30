import * as THREE from 'three';
import type { Body, Collider } from './collider';
import { MOON, NONE, type Cover } from './covers';
import { Geo } from './geo';
import { keyOf, type Game } from './game';
import { COMMON } from './glsl';
import { beside, BEGIN, LANE, OVER } from './page';
import { LAYER } from './pipeline';
import { U } from './uniforms';
import { FOLIO, ORDER, PLATES } from './world';

/*
 * A round gate in one place through which another one is seen, and walked into.
 *
 * What is behind it is not there: tools/gates.mjs has kept the light all round the spot where that place begins, and how far off everything is. For every point of the
 * opening the line of sight goes on into that until it meets something, so what is near moves before what is far, from either side of the frame. Its front leads to the next
 * place that is not finished, and its back, with nothing in the way, always to the folio. Something is in the way in the front (covers.ts). It goes a little further with every thing that is found, and once WANTED are, it is gone.
 */
/** A place on the ground, the way ahead from there, and up. */
export interface Spot { at: THREE.Vector3; into: THREE.Vector3; up: THREE.Vector3 }
export interface GateSpec { /** The middle of the opening, on the ground. */ at: THREE.Vector3; /** The way somebody goes in from the side it faces. */ into: THREE.Vector3; r: number; /** How high the middle of the opening is. */ mid: number; /** What is in the way in it. */ cover?: Cover; /** How bright another place is seen here. */ gain?: number; /** It is printed on paper, until one is in it. */ paper?: boolean; /** Nothing has to be found first. */ free?: boolean; /** Only the front is ever seen. */ one?: boolean; /** From where the place is seen in other gates, where that is not the middle of this one. */ seen?: Spot;
  /** It goes through a wall of this thickness that one walks on, `into` at right angles to it: whoever steps over the rim, from whatever side, falls in, and stands upright on the other side. */ lies?: number; /** Where somebody is put down who wants to go on, for one that lies in a wall. */ door?: { p: THREE.Vector3; fwd: THREE.Vector3; up: THREE.Vector3 };
  /** Which way is up there. */ up?: THREE.Vector3; /** What it is built of, for a place that is seen more than once or moves under the walker. Elsewhere it is part of the place. */ frame?: [THREE.BufferGeometry, THREE.Material];
  /** Where it is seen now, as what carries it there from where it was built, and the one that is nearest to the walker first. No more than `many`, and none where it is too far off. */ copies?: (g: Game) => THREE.Matrix4[]; many?: number }
/** So many things found open it. */
export const WANTED = 4;
/** The point that was kept lies so high over the ground. Light and distance are written as in tools/gates.mjs. */
const MEAN = .3, HIGH = 1.35, TOP = 6, NEAR = .3, FAR = 400;
/** How far behind them the eye goes through after somebody, how far they walk on the other side before it is that place, and how fast. */
const CLOSE = 2.3, ON = 2.55, PACE = 2.3, /** Whoever has stepped back further than this is fetched to so near first, at such a pace: from far out the eye looks at the whole place and not at them, and would never go through. */ AFAR = 8, FETCH = 5, /** So far before it somebody is put down who wants to go on. */ AWAIT = 3.2;
const AWAY = new THREE.Matrix4().makeTranslation(0, -1e4, 0), ID = new THREE.Matrix4(), PLUG = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0);
/** From further off than this nobody makes out what is in it, and its pictures are not fetched. */
const SEES = 60, /** From so near to one in a wall somebody walks round it. */ ROUND = 7, /** How wide a frame is, more or less. */ RIM = .5, /** Half as wide as what the frame stands on, and half as wide as somebody. */ POST = .16, BODY = .32, /** Who stands on the other side of the ground, or on a wall beside it, is not at the gate, however near. */ UPRIGHT = .5;
/** Seconds in which what was seen through the gate becomes the place itself. */
const MELT = 1.1;

const SEEN = /* glsl */ `
uniform sampler2D tLight, tDeep; uniform vec4 uOff; uniform mat3 uIn; uniform vec3 uAt; uniform vec4 uGate; uniform vec2 uPix; uniform vec4 uOpen;
vec2 onMap(vec3 h){ return vec2(atan(h.x, h.z) / 6.2831853 + .5, .5 + asin(clamp(h.y, -1., 1.)) / 3.14159265); }
// evenly from point to point, but not from a rim to what lies behind it
float deep(vec3 h){ vec2 q = onMap(h); ivec2 z = textureSize(tDeep, 0); float a = texelFetch(tDeep, clamp(ivec2(q * vec2(z)), ivec2(0), z - 1), 0).r, b = textureLod(tDeep, q, 0.).r; return abs(a - b) > .05 * a ? a : b; }
vec3 light(vec3 h, float wide){ vec3 c = textureLod(tLight, onMap(h), log2(max(1., wide * float(textureSize(tLight, 0).x) / 6.2831853))).rgb; return pow(c, vec3(2.2)) * ${TOP.toFixed(1)} * uPix.y; }
// from p, seen from the point that was kept, along d. Whatever lies further in front of the line than it can be thick is passed behind.
vec3 seen(vec3 p, vec3 d, float from){
  if (uOff.w > 0.) { p += uOff.xyz; float t = (uOff.w - p.z) / max(d.z, .02); vec3 q = p + d * t; return light(normalize(q), uPix.x * (from + t) / max(.2, length(q))); }
  float t = 0., was = 0., step = .06; vec3 h = normalize(p + d * ${FAR.toFixed(0)}.); bool hit = false;
  for (int i = 0; i < 72; i++) { vec3 q = p + d * t; float r = length(q), D = deep(q / max(r, 1e-4)), over = r - D; if (over > 0. && over < .05 + .05 * D + step * 1.3) { hit = true; break; } was = t; t += step; step *= 1.095; if (t > ${FAR.toFixed(0)}.) break; }
  if (hit) { float a = was, b = t; for (int i = 0; i < 7; i++) { float m = (a + b) * .5; vec3 q = p + d * m; float r = length(q); if (r > deep(q / max(r, 1e-4))) b = m; else a = m; } t = b; h = normalize(p + d * b); } else t = ${FAR.toFixed(0)}.;
  return light(h, uPix.x * (from + t) / max(.2, length(p + d * t)));
}
`;
/*
 * A paper theatre: the other place printed on flat cards that stand one behind the other. What lies up to so far away is on the first card, what lies further on the next. From a few
 * steps before the middle of the gate they make up one picture, and from anywhere else they shift against each other. Where nobody can see what a nearer thing hides the card is bare.
 */
const THEATRE = /* glsl */ `
const int CARDS = 5; const vec3 INK = vec3(.02, .028, .075);
float ends(int i){ return i == 0 ? 3.4 : i == 1 ? 6.5 : i == 2 ? 13. : i == 3 ? 30. : 1e4; }
float stands(int i){ return i == 0 ? .22 : i == 1 ? .55 : i == 2 ? .95 : i == 3 ? 1.45 : 2.1; }
vec3 toward(vec2 P, float z, float s){ vec3 h = vec3((P - vec2(0., .35)) * 1.45, (z + 3.4) * s); return normalize(uOff.w > 0. && h.z > 0. ? h * (uOff.w / h.z) + uOff.xyz : h); }
bool on(int i, vec2 P, float s){ return i == CARDS - 1 || deep(toward(P, stands(i), s)) < ends(i); }
vec3 cards(vec3 p, vec3 d, float from){
  float s = d.z < 0. ? -1. : 1.; for (int i = 0; i < CARDS; i++) { float z = stands(i), t = (z * s - p.z) / d.z; vec2 P = (p + d * t).xy; if (!on(i, P, s)) continue;
    vec3 h = toward(P, z, s); float D = deep(h), wide = uPix.x * (from + t) * 1.45 / (z + 3.4) * float(textureSize(tLight, 0).x) / 6.2831853; bool bare = i > 0 && D < ends(i - 1);
    // flat colours of a wash, and the dark in lines that run along the card
    vec3 c = pow(textureLod(tLight, onMap(h), log2(max(1., wide * 1.4))).rgb, vec3(2.2)) * ${TOP.toFixed(1)} * uPix.y; c = c / (c + .42); float l = dot(c, vec3(.3, .6, .1)), tone = floor(sqrt(l) * 4. + .5) / 4.; vec3 hue = clamp(mix(vec3(l), c, 1.9) / max(l, .03), 0., 2.6);
    vec3 wash = mix(vec3(.8, .68, .46), hue * .42, .72) * mix(.32, 1.15, tone); float n = 34. - 3. * float(i), row = fract(P.y * n + .08 * sin(P.x * 7. + float(i))), dark = clamp(1.25 - 1.7 * sqrt(l), .06, .9), w = min(.5, fwidth(P.y * n));
    vec3 col = mix(wash, INK, smoothstep(-w, w, dark * .5 - abs(row - .5)) * (1. - .6 * smoothstep(.3, .5, w))); if (bare) col = vec3(.8, .7, .5);
    // the cut: a white edge, and the shadow of the card before it
    if (i < CARDS - 1) { float e = .013 + .4 * uPix.x * (from + t); int edge = 0; for (int k = 0; k < 4; k++) { vec2 o = k == 0 ? vec2(e, 0.) : k == 1 ? vec2(-e, 0.) : k == 2 ? vec2(0., e) : vec2(0., -e); if (!on(i, P + o, s)) edge = 2; else if (edge == 0 && !on(i, P + o * 2.1, s)) edge = 1; } if (edge == 2) col = vec3(.95, .87, .7); else if (edge == 1) col = INK; }
    if (i > 0 && (on(i - 1, P + vec2(-.05, .06), s) || i > 1 && on(i - 2, P + vec2(-.09, .11), s))) col *= .55;
    return col * (uSkyAmb * .5 + uSunColor * .16 + .16); }
  return vec3(0.); }
`;
/** A picture of all round, once it is there. Everything that takes long is done beside the game or in parts, a frame apart, or it would stand still whenever somebody comes near a gate. */
async function maps(gl: THREE.WebGLRenderer, key: string, small: boolean) {
  const image = async (src: string, o: ImageBitmapOptions = {}) => { const r = await fetch(src); if (!r.ok) throw new Error(src); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...o }); }, rest = () => new Promise((f) => setTimeout(f, 17));
  const [light, deep] = await Promise.all([image(`gates/${key}.webp`, small ? { resizeWidth: 2048, resizeHeight: 1024 } : {}), image(`gates/${key}.png`)]);
  // twelve bits, evenly in the logarithm of the distance
  const w = deep.width, h = deep.height, c = Object.assign(document.createElement('canvas'), { width: w, height: h / SLICES }), x = c.getContext('2d', { willReadFrequently: true })!, far = new Uint16Array(w * h), span = Math.log(FAR / NEAR) / 65535, code = Uint16Array.from({ length: 4096 }, (_, i) => THREE.DataUtils.toHalfFloat(NEAR * Math.exp((i << 4) * span)));
  for (let k = 0; k < SLICES; k++) { const at = k * h / SLICES; x.drawImage(deep, 0, -at); const px = x.getImageData(0, 0, w, h / SLICES).data; for (let i = 0, n = w * h / SLICES; i < n; i++) far[at * w + i] = code[px[i * 4] << 4 | px[i * 4 + 1] >> 4]; await rest(); }
  // how light it is there on the whole: a dark room is seen a little brighter from here, and a bright one a little less
  const s = Object.assign(document.createElement('canvas'), { width: 32, height: 16 }), y = s.getContext('2d', { willReadFrequently: true })!; y.drawImage(light, 0, 0, 32, 16); const q = y.getImageData(0, 0, 32, 16).data; let sum = 0; for (let i = 0; i < q.length; i += 4) sum += Math.log(1e-3 + ((q[i] * .3 + q[i + 1] * .6 + q[i + 2] * .1) / 255) ** 2.2 * TOP);
  const bright = key === 'folio' ? 1 /* a white page in a dark room: any more is glare */ : Math.min(2.4, Math.max(.55, (MEAN / Math.exp(sum / 512)) ** .5));
  const td = new THREE.DataTexture(far, w, h, THREE.RedFormat, THREE.HalfFloatType); td.wrapS = THREE.RepeatWrapping; td.minFilter = td.magFilter = THREE.LinearFilter; td.needsUpdate = true; gl.initTexture(td); await rest();
  const tl = new THREE.Texture(light); tl.flipY = false; tl.wrapS = THREE.RepeatWrapping; tl.generateMipmaps = true; tl.minFilter = THREE.LinearMipmapLinearFilter; tl.needsUpdate = true; gl.initTexture(tl); await rest(); return { tl, td, bright };
}
/** In so many parts the distances are read. */
const SLICES = 8;

/** One side of a gate: which place is seen through it, and the picture of that. `way` is 1 for who goes in from the front, and -1 for who goes in from behind. */
class Side {
  readonly u = { tLight: { value: null as THREE.Texture | null }, tDeep: { value: null as THREE.Texture | null }, /** The page of the folio is flat and lies this far (w) ahead of the point that was kept. Every gate shows the part of it where one comes out, so much beside that point. */ uOff: { value: new THREE.Vector4() }, uIn: { value: new THREE.Matrix3() }, uAt: { value: new THREE.Vector3() }, uGate: { value: new THREE.Vector4() }, uPix: { value: new THREE.Vector2(.001, 1) }, /** How far it is open, whether the picture is there, and how strongly the edge of what is in the way shines. */ uOpen: { value: new THREE.Vector4(1) }, /** How much of it is still a print. */ uPrint: { value: 0 } };
  readonly disc: THREE.InstancedMesh; readonly veil: THREE.Mesh; /** Which place is behind it, or nowhere. */ to = -1; private asked = -1; private again = -1; /** The picture is there. */ here = false;
  constructor(private spec: GateSpec, readonly way: 1 | -1, side: THREE.Vector3, up: THREE.Vector3, scene: THREE.Object3D) {
    const { into, r, mid } = spec, at = spec.at.clone().addScaledVector(into, -way * (spec.lies ?? 0) / 2), u = this.u, cover = way > 0 ? spec.cover ?? MOON : NONE; u.uIn.value.set(side.x, side.y, side.z, up.x, up.y, up.z, into.x, into.y, into.z); u.uAt.value.copy(at); u.uGate.value.set(r, mid, 0, 0);
    u.uPrint.value = spec.paper ? 1 : 0; const print = spec.paper ? `uniform float uPrint;${THEATRE} vec3 there(vec3 p, vec3 d, float from){ if (uPrint >= 1.) return cards(p, d, from); vec3 c = seen(p, d, from); return uPrint > 0. ? mix(c, cards(p, d, from), uPrint) : c; }` : 'vec3 there(vec3 p, vec3 d, float from){ return seen(p, d, from); }';
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: way > 0 ? THREE.FrontSide : THREE.BackSide, uniforms: { ...U, ...u }, vertexShader: 'uniform vec3 uEye; out vec3 vAt; flat out vec3 vE; void main(){ vAt = position; vE = (inverse(instanceMatrix) * vec4(uEye, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: `${COMMON}${SEEN}${print}${cover.glsl} in vec3 vAt; flat in vec3 vE; layout(location=0) out vec4 o; void main(){ vec3 e = vE - vAt, p = uIn * (vAt - uAt), d = uIn * normalize(-e); float from = length(e); vec2 q = vec2(p.x, p.y - uGate.y) / uGate.x;
        vec3 own; float s = cover(q, uOpen.x, own), w = min(fwidth(s), .03) + 1e-4, lit = smoothstep(-w, w, s);
        vec3 through = mix(vec3(.02, .05, .09), there(vec3(p.x, p.y - ${HIGH.toFixed(2)}, p.z), d, from), uOpen.y);
        vec3 c = mix(through, own * (uSkyAmb * 1.1 + uSunColor * .22 + ${(cover.light ?? .12).toFixed(2)}), lit); c += vec3(1., .82, .5) * exp(-abs(s) * 34.) * uOpen.z * step(.004, uOpen.x); o = vec4(mix(uFogColor, c, exp(-max(0., from - 15.) * uFog.x)), 1.); }` });
    this.disc = new THREE.InstancedMesh(new THREE.CircleGeometry(r, 64).translate(0, mid, 0).applyMatrix4(new THREE.Matrix4().makeBasis(side, up, into.clone().negate()).setPosition(at)), mat, spec.many ?? 1); this.disc.frustumCulled = false; this.disc.setMatrixAt(0, ID); scene.add(this.disc);
    // once the eye has gone through there is nothing else to see
    const all = new THREE.BufferGeometry(); all.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.veil = new THREE.Mesh(all, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...u, uBack: { value: new THREE.Matrix4() }, uNear: { value: new THREE.Matrix4() } }, vertexShader: `uniform mat4 uBack; out vec3 vD; void main(){ vec4 q = uBack * vec4(position.xy, 1., 1.); vD = q.xyz / q.w - cameraPosition; gl_Position = vec4(position.xy, ${(VEIL * 2 - 1).toFixed(3)}, 1.); }`,
      fragmentShader: `${COMMON}${SEEN} in vec3 vD; uniform mat4 uNear; layout(location=0) out vec4 o; void main(){ vec3 p = uIn * ((uNear * vec4(uEye, 1.)).xyz - uAt); o = vec4(seen(vec3(p.x, p.y - ${HIGH.toFixed(2)}, p.z), uIn * normalize(mat3(uNear) * vD), 0.), 1.); }` }));
    this.veil.frustumCulled = false; this.veil.visible = false; this.veil.renderOrder = 999; scene.add(this.veil); for (const m of [this.disc, this.veil]) { m.layers.set(LAYER.clear); m.userData.noShadow = m.userData.gate = true; }
  }
  /** What lies behind it is seen the other way round: a page has one side only, and one always comes to it from before. */
  turned(on: boolean) { const e = this.u.uIn.value.elements; if (on !== this.about) { this.about = on; for (const i of [0, 2, 3, 5, 6, 8]) e[i] = -e[i]; } }
  private about = false;
  /** Nothing is in the way, and it is known where it leads. */
  get open() { return this.u.uOpen.value.x >= 1 && this.here && this.to >= 0; }
  /** Fetches the picture of where it leads, once somebody is where they can see it. On a small machine there is only one at a time. */
  look(g: Game, seen: boolean, small: boolean, dt: number) {
    const u = this.u; u.uPix.value.x = 2 * Math.tan(g.orbit.cam.fov * Math.PI / 360) / g.pipe.internalSize[1];
    if (small && !seen && this.asked >= 0) { this.drop(); this.asked = -1; }
    if (seen && this.to >= 0 && this.asked !== this.to && g.time > this.again) { const i = this.asked = this.to; this.here = false; if (i === FOLIO) { const [x, up] = beside(g.index); u.uOff.value.set(x - LANE, up - BEGIN, 0, OVER); } else u.uOff.value.set(0, 0, 0, 0); u.uOpen.value.y = 0;
      maps(g.pipe.gl, keyOf(i), small).then(({ tl, td, bright }) => { if (this.asked !== i) { tl.dispose(); td.dispose(); return; } this.drop(); u.tLight.value = tl; u.tDeep.value = td; u.uPix.value.y = bright * (this.spec.gain ?? 1); this.here = true; }, () => { if (this.asked === i) { this.asked = -1; this.again = g.time + 4; } }); }
    if (this.here) u.uOpen.value.y = Math.min(1, u.uOpen.value.y + dt * 1.2);
  }
  private drop() { const u = this.u; u.tLight.value?.dispose(); u.tDeep.value?.dispose(); u.tLight.value = u.tDeep.value = null; u.uOpen.value.y = 0; this.here = false; }
}

export class Gate {
  /** What leads on, and what leads to the folio, from every place. */ readonly front: Side; readonly back: Side; private plugs: Body[]; private shut: THREE.Matrix4; private was = 9;
  /** The nearest one, as it stands now, and how big it is. */ private at = new THREE.Vector3(); private up = new THREE.Vector3(); private into = new THREE.Vector3(); private side = new THREE.Vector3(); private s = 1; private C = new THREE.Matrix4(); private frame: THREE.InstancedMesh | null = null; /** How near the eye has come for the gate, or Infinity while it is left alone. */ private far = Infinity;
  /** Which side they went in from, how far they are, and whether they are there. */ private via: Side | null = null; private on = 0; private done = false;
  /** 0 while the way on is shut, 1 once nothing is in the way. */ part = -1; private opened = false; private told = -1;
  constructor(readonly spec: GateSpec, scene: THREE.Object3D, ...walls: Collider[]) {
    const { at, into, r, mid, up = Y, frame } = spec, side = into.clone().cross(up); this.shut = new THREE.Matrix4().makeBasis(side.clone().negate(), up, into.clone().negate()).setPosition(at);
    this.front = new Side(spec, 1, side, up, scene); this.back = new Side(spec, -1, side, up, scene); if (frame) { this.frame = new THREE.InstancedMesh(...frame, spec.many ?? 1); this.frame.frustumCulled = false; this.frame.userData.gate = true; this.frame.setMatrixAt(0, ID); scene.add(this.frame); }
    const hull = new Geo(1); if (spec.lies) hull.at(0, mid, 0, () => hull.extrude(Array.from({ length: 24 }, (_, i): [number, number] => [Math.cos(i * Math.PI / 12) * (r + .02), Math.sin(i * Math.PI / 12) * (r + .02)]), spec.lies!, { collide: true })); else hull.hull(r * 1.9, mid + r, .12, 0, 0, 0); this.plugs = walls.map((c) => c.add(hull.collision(), this.shut)); if (spec.copies && !spec.lies) { const post = new Geo(1); for (const q of [-1, 1]) post.hull(POST * 2, mid + r, .36, q * (r + POST), 0, 0); this.posts = walls.map((c) => c.add(post.collision(), this.shut)); } this.stands(ID);
  }
  /** Where the nearest one is from now on. */
  private stands(C: THREE.Matrix4) { const { at, into, up = Y } = this.spec; this.C.copy(C); this.at.copy(at).applyMatrix4(C); this.into.copy(into).transformDirection(C); this.up.copy(up).transformDirection(C); this.side.crossVectors(this.into, this.up); this.s = C.getMaxScaleOnAxis(); }
  private posts: Body[] = [];
  /** Keeps p out of the frame, and out of the opening from the side where it is shut, for a place that has walls of its own kind. */
  holds(g: Game, p: THREE.Vector3) {
    this.find(g); const [x, y, z] = this.where(p), r = this.spec.r, wide = Math.abs(x), way = Math.sign(z) || 1; if (y > this.spec.mid * 2 || wide > r + POST * 2 + BODY || Math.abs(z) > .18 + BODY) return;
    if (wide > r - BODY) { const out = r + POST * 2 + BODY - wide, back = .18 + BODY - Math.abs(z), inner = wide - (r - BODY); if (inner < back && inner < out) p.addScaledVector(this.side, -Math.sign(x) * inner * this.s); else if (out < back) p.addScaledVector(this.side, Math.sign(x) * out * this.s); else p.addScaledVector(this.into, way * back * this.s); }
    else if (g.watch.on || this.detour || !this.fits(g.walker.scale) || !(way < 0 ? this.front : this.back).open) p.addScaledVector(this.into, way * Math.max(0, .06 + BODY - Math.abs(z)) * this.s);
  }
  /** It is so far off that there is nothing left of it to see. */ private gone = false;
  /** Looks where they all are. */
  private find(g: Game, draw = false) {
    const all = this.spec.copies?.(g); if (!all) return; if (this.spec.lies) for (const M of all) M.multiply(this.rolled); this.gone = !all.length; if (all[0]) this.stands(all[0]); if (!draw) return; for (const q of this.posts) q.jump(PLUG.multiplyMatrices(this.C, this.shut));
    for (const m of [this.front.disc, this.back.disc, this.frame]) if (m) { m.count = Math.min(all.length, m.instanceMatrix.count); for (let i = 0; i < m.count; i++) m.setMatrixAt(i, all[i]); m.instanceMatrix.needsUpdate = true; }
  }
  /** How far what is seen in one that lies in a wall has turned with whoever walks round it, about its middle, so that the ground in it is always under their feet. */ private roll = 0; private rolled = new THREE.Matrix4();
  private turn(g: Game, dt: number) {
    const { lies, at, into, up = Y, mid, r } = this.spec, k = g.walker; if (!lies || this.via) return; const c = at.clone().addScaledVector(up, mid), C = this.C.clone().multiply(this.rolled.clone().invert()), d = k.pos.clone().applyMatrix4(C.invert()).sub(c), along = d.dot(into), flat = d.addScaledVector(into, -along), far = flat.length(), on = (this.part >= 1 || k.up.dot(this.into) > 0) && far > .2 && far < ROUND && Math.abs(along) < lies / 2 + 1.5 && Math.abs(k.up.dot(this.into)) > .7;
    const want = on ? Math.atan2(-up.clone().cross(flat).dot(into), -up.dot(flat)) : 0, by = Math.atan2(Math.sin(want - this.roll), Math.cos(want - this.roll)); this.roll += by * (1 - Math.exp(-dt * (on ? 4 + 20 * THREE.MathUtils.smoothstep(r + 2 - far, 0, 1.5) : 3)));
    const m = new THREE.Matrix4().makeTranslation(c); this.rolled.copy(m).multiply(new THREE.Matrix4().makeRotationAxis(into, this.roll)).multiply(m.invert());
  }
  /** Which place the way on leads to. */ get to() { return this.front.to; }
  /** Whether somebody is on their way through. */
  get goes() { return !!this.via; }
  /** Where something is: beside the middle, over the ground, and how far beyond the gate for who comes in from the front. */
  private where(p: THREE.Vector3) { if (this.gone) return [1e4, 0, 1e4] as const; const d = p.clone().sub(this.at).divideScalar(this.s); return [d.dot(this.side), d.dot(this.up), d.dot(this.into)] as const; }
  /** How far something is beyond the face that `q` is seen in, for who goes in there. */
  private beyond(z: number, way: 1 | -1) { return z * way + (this.spec.lies ?? 0) / 2; }
  /** How far it is from p along d to the gate, frame and all. For the eye that is a wall. */
  private wall = (p: THREE.Vector3, d: THREE.Vector3) => { if (this.gone) return 99; const [x, y, z] = this.where(p), half = (this.spec.lies ?? 0) / 2, t = -(Math.abs(z) > half ? z - Math.sign(z) * half : 0) / d.dot(this.into); return t > 0 && Math.hypot(x + d.dot(this.side) * t, y + d.dot(this.up) * t - this.spec.mid) < this.spec.r + RIM ? t * this.s : 99; };
  /** The middle of the nearest one, on the ground, and how it stands. */
  stance(g: Game) { this.find(g); return { p: this.at.clone(), fwd: this.into.clone(), up: this.up.clone(), s: this.s }; }
  /** Where somebody comes in who has gone through a gate elsewhere, as it is seen there. */
  arrives(g: Game) { const q = this.spec.lies ? this.spec.seen : null; if (!q) return this.stance(g); this.find(g); const C = this.C.clone().multiply(this.rolled.clone().invert()); return { p: q.at.clone().applyMatrix4(C), fwd: q.into.clone().transformDirection(C), up: q.up.clone().transformDirection(C), s: this.s }; }
  /** Whether somebody is on the side of it that one goes on from. One in a wall has another way through on its other face, and that leads to the folio. */
  faces(up: THREE.Vector3) { return !this.spec.lies || up.dot(this.into) < -UPRIGHT; }
  /** What leads somebody to it: the ground under it, or the middle of the face that one goes in by. */
  goal(g: Game) { const { p, up, fwd } = this.stance(g), { lies, mid } = this.spec; return lies ? p.addScaledVector(up, mid * this.s).addScaledVector(fwd, -lies / 2 * this.s) : p; }
  /** Where somebody stands who is about to go on through it. */
  before(g: Game) { this.find(g); const { door } = this.spec; if (door) { const C = this.C.clone().multiply(this.rolled.clone().invert()); return { p: door.p.clone().applyMatrix4(C), fwd: door.fwd.clone().transformDirection(C), up: door.up.clone().transformDirection(C) }; } return { p: this.at.clone().addScaledVector(this.into, -AWAIT * this.s), fwd: this.into.clone(), up: this.up.clone() }; }
  /** Takes over the walker once they are through. Says whether it did. */
  takes(g: Game, dt: number) {
    this.find(g); const k = g.walker, { r } = this.spec, { into } = this, [x, y, z] = this.where(k.pos), was = this.was; this.was = z;
    const half = (this.spec.lies ?? 0) / 2;
    if (!this.via && half) { const f = k.up.dot(into), s = f < -.5 ? this.front : f > .5 ? this.back : z < 0 ? this.front : this.back; if (!s.open || g.watch.on || this.detour || g.leaving || !this.fits(k.scale) || Math.hypot(x, y - this.spec.mid) > r || Math.abs(z) > half + .45) return false; this.on = Math.max(0, this.beyond(z, s.way)); this.via = s; }
    else if (!this.via) { const s = z > was ? this.front : this.back; if (!s.open || g.watch.on || this.detour || g.leaving || Math.abs(y) > 1 || Math.abs(x) > r * .92 || Math.abs(z) > 1 || Math.abs(was) > 1 || was * z > 0 || was === z || !this.fits(k.scale) || k.up.dot(this.up) < UPRIGHT) return false; this.on = 0; this.via = s; }
    this.on = Math.min(ON, this.on + PACE * dt); const go = into.clone().multiplyScalar(this.via.way), pace = PACE * this.s; k.vel.copy(go).multiplyScalar(pace); k.fwd.lerp(go, 1 - Math.exp(-dt * 8)).normalize(); k.pos.copy(this.at).addScaledVector(this.side, x * Math.exp(-dt * 2.5) * this.s).addScaledVector(this.up, y * Math.exp(-dt * 2.5) * this.s).addScaledVector(go, (this.on - half) * this.s); k.up.copy(this.up); k.grounded = true; k.vy = 0; k.speed = pace; k.travelled += pace * dt; k.went.copy(k.vel); return true;
  }
  /** Lets somebody through who does not walk at it, for they stand on what it lies on. Says whether it did. */
  sinks() { if (this.via || !this.front.open) return false; this.via = this.front; this.on = 0; return true; }
  /** Whether this walk goes past it: somebody is being shown round, or a check walks a route. It is shut for them, and they go by on the outside. */
  detour = false;
  past(g: Game, wish: THREE.Vector3) { if (this.detour || g.watch.on) this.round(g.walker.pos, g.walker.up, wish); }
  /** Turns a way that would lead through it, for somebody at p, round the outside. */
  round(p: THREE.Vector3, up: THREE.Vector3, wish: THREE.Vector3) {
    if (this.spec.lies) { // along the rim, on the side that is nearer
      const l = wish.length(), [x, y0, z] = this.where(p), y = y0 - this.spec.mid, d = Math.hypot(x, y), a = wish.dot(this.side) / l, b = wish.dot(this.up) / l, { r } = this.spec, off = x * b - y * a; if (l < .05 || Math.abs(up.dot(this.into)) < UPRIGHT || Math.abs(z) > this.spec.lies / 2 + 1.5 || d > r + 3 || d < .1 || a * x + b * y > -.05 * d || Math.abs(off) > r + .55) return;
      const way = off < 0 ? -1 : 1, out = THREE.MathUtils.clamp(r + .9 - d, -.5, 1); wish.copy(this.side).multiplyScalar(-y / d * way + x / d * out).addScaledVector(this.up, x / d * way + y / d * out).setLength(l); return; }
    const l = wish.length(); if (l < .05 || up.dot(this.up) < UPRIGHT) return; const [x, y, z] = this.where(p), on = -Math.sign(z) * wish.dot(this.into) / l, by = wish.dot(this.side) / l, wide = this.spec.r + POST * 2 + BODY * 2; if (Math.abs(y) > 2 || Math.abs(z) > 3 || on < .05) return;
    const at = x + by * Math.abs(z) / on; if (Math.abs(at) > wide || Math.abs(x) > wide && x * by > 0) return; const way = Math.sign(Math.abs(x) > .3 ? x : at) || 1, near = Math.abs(x) >= wide - .05; wish.copy(this.side).multiplyScalar(near ? 0 : way * l).addScaledVector(this.into, -Math.sign(z) * l * (near ? 1 : Math.abs(z) < BODY + .5 ? 0 : .5)).setLength(l);
  }
  /** Somebody of that size can walk through it. */
  private fits(scale: number) { return Math.abs(Math.log(scale / this.s)) < .4; }
  update(g: Game, dt: number) {
    this.find(g); this.turn(g, dt); this.find(g, true); const n = g.save.found[g.world.key]?.length ?? 0, to = this.spec.free || g.finished(g.world.key) ? 1 : Math.min(1, n / WANTED), first = this.part < 0, was = this.part, { front, back } = this, k = g.walker, o = g.orbit, { r } = this.spec, { into, s } = this, [x, y, z] = this.where(k.pos), eyeZ = this.where(o.cam.position)[2], small = g.input.touch;
    if (first) this.part = to; else this.part += Math.sign(to - this.part) * Math.min(Math.abs(to - this.part), dt * .11); if (!first && was < 1 && this.part >= 1) this.opened = true;
    if (front.open && this.told !== front.to && (this.opened || front.to === PLATES)) { this.told = front.to; this.opened = false; g.emit('chime', { note: 4, far: true }); g.emit('gate', { index: front.to }); }   // that it leads to the end is said to everybody
    const open = front.u.uOpen.value, edge = this.spec.cover?.edge ?? 1; open.x = this.part; open.z += ((this.part >= 1 ? 0 : this.part !== to ? 1.4 * edge : .55 * edge) - open.z) * (1 - Math.exp(-dt * 2));
    if (!this.via) { const i = g.next, page = g.index === FOLIO; front.to = page ? g.came : i < 0 ? ORDER[ORDER.indexOf(g.index) + 1] ?? FOLIO : i; back.to = page ? ORDER[PLATES - 1] : FOLIO; front.turned(page && g.cameBy > 0); back.turned(back.to >= PLATES); }
    for (const q of this.spec.one ? [front] : [front, back]) q.look(g, q === this.via || !this.via && Math.hypot(x, z) < SEES && (q.way * eyeZ < 0 || !small && Math.hypot(x, z) < 7), small, dt);
    // only from the side where it is shut is anything in the way
    const shut = g.watch.on || this.detour || !this.fits(k.scale) || !(z < 0 ? front : back).open; for (const q of this.plugs) q.jump(shut ? this.spec.copies ? PLUG.multiplyMatrices(this.C, this.shut) : this.shut : AWAY); o.pane = this.via ? null : this.wall;
    // the eye comes nearer as they come up to it, and goes through behind them
    const via = this.via, wish = k.vel, meant = !shut && !this.spec.lies && Math.abs(y) < 1 && Math.abs(x) < r && Math.abs(z) < 3.4 && wish.dot(into) * -Math.sign(z || 1) > .55 * Math.max(.6 * s, wish.length()); if (via) o.fetch(AFAR, FETCH);
    if (via || meant || this.far < Infinity) {
      const at = via ? this.on : -Math.abs(z), want = via || meant ? THREE.MathUtils.lerp(o.want, CLOSE, THREE.MathUtils.smoothstep(at, -3.2, 1.6)) : 99; this.far = Math.min(this.far, o.dist); this.far += THREE.MathUtils.clamp(want - this.far, (via ? -11 : -6) * dt, 6 * dt); if (this.far >= o.dist - .02 && !via) { this.far = Infinity; o.room = null; } else o.room = (d) => via ? this.far : Math.min(this.far, this.wall(o.target, d) / s - .3); }
    front.disc.visible = back.disc.visible = true; if (!via) return;
    const go = into.clone().multiplyScalar(via.way), a = Math.atan2(o.dir.clone().cross(go).dot(this.up), o.dir.dot(go)); o.dir.applyAxisAngle(this.up, THREE.MathUtils.clamp(a * 5, -2.6, 2.6) * dt); o.pitch += (.2 - o.pitch) * (1 - Math.exp(-dt * 4));
    const cam = o.cam, beyond = this.beyond(this.where(cam.position)[2], via.way) > -.34 /* from so near by the opening fills the page, and a little nearer it is too near to be drawn */; via.veil.visible = beyond; front.disc.visible = back.disc.visible = !beyond; if (beyond) { const { uBack, uNear } = (via.veil.material as THREE.ShaderMaterial).uniforms; uBack.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); uNear.value.copy(this.C).invert(); }
    if (this.spec.paper) via.u.uPrint.value = 1 - THREE.MathUtils.smoothstep(this.on, .15, 1.7);
    this.over(g, beyond);
    if (this.on >= ON && beyond && !this.done) { this.done = true; const turn = (v: THREE.Vector3) => new THREE.Vector3(v.dot(this.side), v.dot(this.up), v.dot(into)); g.through(via.to, { p: turn(k.pos.clone().sub(this.at).divideScalar(s)).add(new THREE.Vector3(0, 0, via.way * (this.spec.lies ?? 0) / 2)), fwd: turn(k.fwd), dir: turn(o.dir), pitch: o.pitch, dist: o.dist * Math.min(1, this.far / o.dist) }); }
  }
  /** They are behind the opening, where nothing is, and would be hidden by it: they are drawn as if they were right before it. */
  private over(g: Game, beyond: boolean) {
    const cam = g.orbit.cam, z = g.walker.pos.clone().addScaledVector(this.up, .9).sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())), eye = Math.abs(this.via ? this.beyond(this.where(cam.position)[2], this.via.way) : this.where(cam.position)[2]), by = beyond ? .24 : Math.min(.24, Math.max(0, cam.near * (1 / Math.max(.3, eye - .25) - 1 / (z + 1.2))));
    for (const q of Object.values(g.avatar) as unknown[]) for (const m of [q].flat(2)) (m as THREE.Object3D)?.isObject3D && (m as THREE.Object3D).traverse((c) => { for (const t of [(c as THREE.Mesh).material].flat() as THREE.Material[]) if (t) { t.polygonOffset = by > 0; t.polygonOffsetUnits = -by * 2 ** 24; } });
  }
}
/** How deep in the picture what is seen beyond the gate lies, once the eye is through. */
const VEIL = .86;

/** The last picture of one place stays before the page until the next one is there, and melts into it. */
export class Melt {
  private c: HTMLCanvasElement | null = null; private t = 0;
  hold(from: HTMLCanvasElement) { this.c?.remove(); const c = this.c = document.createElement('canvas'), r = from.getBoundingClientRect(); c.width = from.width; c.height = from.height; c.getContext('2d')!.drawImage(from, 0, 0); c.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;pointer-events:none`; from.after(c); this.t = 0; }
  step(dt: number) { if (!this.c) return; this.t += Math.min(dt, 1 / 30); const a = 1 - THREE.MathUtils.smoothstep(this.t, .12, MELT); this.c.style.opacity = String(a); if (a <= 0) { this.c.remove(); this.c = null; } }
}

/** A round frame about an opening of radius r whose middle is `mid` high: so wide, and so deep along the way through. */
export function roundFrame(g: Geo, r: number, mid: number, wide: number, deep: number) { const c = (q: number): [number, number][] => Array.from({ length: 64 }, (_, i) => { const a = i / 64 * Math.PI * 2; return [Math.cos(a) * q, mid + Math.sin(a) * q]; }); g.extrude(c(r + wide), deep, { holes: [c(r)], collide: false }); }

/** Where a gate stands and which way it leads in, measured from the beginning of a place: x to the right of it and z ahead. */
export function besides(spawn: { p: THREE.Vector3; fwd: THREE.Vector3; up?: THREE.Vector3 }, at: [number, number], into: [number, number]) { const up = spawn.up ?? new THREE.Vector3(0, 1, 0), right = spawn.fwd.clone().cross(up), v = ([x, z]: [number, number]) => right.clone().multiplyScalar(x).addScaledVector(spawn.fwd, z); return { at: v(at).add(spawn.p), into: v(into).normalize() }; }
/** Stands what is built along x with its front towards -z where a gate stands, also on ground that leans. */
export const upright = (at: THREE.Vector3, into: THREE.Vector3, up: THREE.Vector3) => new THREE.Matrix4().makeBasis(up.clone().cross(into), up, into).setPosition(at);
export function leaning(g: Geo, at: THREE.Vector3, into: THREE.Vector3, up: THREE.Vector3, f: () => void) { const keep = g.m.clone(); g.m.multiply(upright(at, into, up)); f(); g.m.copy(keep); }
/** The turn that puts what is built along x, with its front towards -z, in the way of `into`. */
export const facing = (into: THREE.Vector3) => Math.atan2(into.x, into.z);
