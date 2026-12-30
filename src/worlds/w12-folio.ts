import * as THREE from 'three';
import { Collider } from '../engine/collider';
import { NONE } from '../engine/covers';
import type { Game } from '../engine/game';
import { Gate, leaning, roundFrame } from '../engine/gate';
import { Geo } from '../engine/geo';
import { inkMaterial, type WorldShader } from '../engine/material';
import { face } from '../engine/walker';
import { CAM } from '../engine/orbit';
import { LAYER, LOOK } from '../engine/pipeline';
import { U } from '../engine/uniforms';
import { COMMON } from '../engine/glsl';
import { beside, BEGIN, GLASS, H, LANE, OVER, spot, W } from '../engine/page';
import { ORDER, plateOf, PLATES, type World } from '../engine/world';
import { KEYS } from '../engine/game';
import { lang, LANGS, nameOf, onSpeak, speak, words, type Lang } from '../lang';
import { Drawn } from './paper/life';
import { printUniforms } from './paper/print';

/*
 * The folio, as a place: one page on a table, with a print of every other place let into it.
 *
 * It lies behind the gate of the first place, and before that of the last one. Somebody is a drawing here from the moment they come in, and the page lies straight before the eye: up is up
 * the page, aside is aside, and nothing turns it. They stay on the page, for that is what they are drawn on. Every print is a paper theatre, four cards one behind the other under a hole in
 * the page. Whoever steps on it goes in, and comes down in the place itself, and whoever leaves a place by its gate climbs out of its print. A glass lies at the foot of the page, and what is seen in it is where they came from.
 */
const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z), smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
/** The page lies with its foot along z = 0 and its head towards -z. What is where on it: page.ts. */
const PW = 32, PH = 18, PX = 96;
/** Whoever stands still for so many seconds on the name of a language at the foot of the page reads on in that one. Who walks over it does not. */
const STAND = 1, TONGUES = (Object.keys(LANGS) as Lang[]).map((l, i) => ({ l, x: -.4 + i * 2.5, up: 2.2, wide: 2 }));
/** Up for a drawing, and the way it looks at the page. */
const UP = V(0, 0, -1), INTO = V(0, -1, 0), SIDE = V(1, 0, 0);
/** Half as wide as the glass. */
const ROUND = 1.35;
/** So near the edge of the page their feet and their head come. */
const RIM = .7, TALL = 2;
/** How far the eye is off the page, and off a screen that stands upright, and how much of the table is seen beside it. */
const AWAY = 10.5, TALLER = 14, OUT = 1.2, /** It looks at it from a little above, in radians. */ LEAN = .2;
/** How long a dash of the line behind them is, how much paper there is between two, and how many there are before the oldest goes. */
const DASH = .26, BARE = .2, DASHES = 900;
/** Seconds it takes to go into a print, and how far within its edge that begins. */
const FALL = 1.15, EDGE = .22;
/** Seconds that somebody who comes from a place is still seen in the print of it, and that it takes them to climb out. */
const THERE = .5, CLIMB = 1.2;

const SKY = /* glsl */ `
vec3 skyBase(vec3 d){ return mix(vec3(.030, .020, .016), vec3(.010, .010, .016), sat(d.y * 1.4 + .3)); }
vec3 skyColor(vec3 d){ return skyBase(d); }
`;
/** How far under the page the cards lie, and from where they make up one picture: straight over a print, a little above its middle, where the eye of somebody who stands on it is. */
const DEEP = [.16, .55, 1.05, 1.7], EYE = [0, 1.5, 10] as const;
const WINDOW = /* glsl */ `
uniform sampler2D tPlate, tCut; uniform vec4 uAt; uniform vec3 uInk; in vec3 vAt; layout(location=0) out vec4 o; uniform mat4 projectionMatrix;
const vec2 S = vec2(${W.toFixed(2)}, ${H.toFixed(2)}); const vec2 R = S * .5 - .035; const vec3 E0 = vec3(${EYE.map((v) => v.toFixed(2)).join(', ')});
float cut(int i, vec2 q){ if (i > 2) return 1.; vec3 m = texture(tCut, q).rgb; return i == 0 ? m.r : i == 1 ? m.g : m.b; }
void main(){
  vec3 e = uEye - vAt, d = normalize(vec3(-e.x, e.z, -e.y)); vec2 p = vec2(vAt.x - uAt.x, uAt.y - vAt.z); vec3 col = vec3(0.); float far = 0.;
  vec3 E = mix(E0, vec3(uEye.x - uAt.x, uAt.y - uEye.z, uEye.y), uInk.z);   // whoever goes in sees the whole of it, up to its edges
  for (int i = 3; i >= 0; i--) { float z = i == 0 ? ${DEEP[0]} : i == 1 ? ${DEEP[1]} : i == 2 ? ${DEEP[2]} : ${DEEP[3]}; float t = -z / min(d.z, -.02); vec2 h = p + d.xy * t, q = (E.xy + (h - E.xy) * E.z / (E.z + z)) / S + .5; float m = cut(i, q), w = max(fwidth(m), .02), on = smoothstep(.5 - w, .5 + w, m); q = clamp(q, .002, .998);
    vec3 c = pow(texture(tPlate, q).rgb, vec3(2.2)); if (i > 0) { float over = cut(i - 1, q); c = mix(c, pow(textureLod(tPlate, q, 5.).rgb, vec3(2.2)) * .5, smoothstep(.42, .58, over)); c *= 1. - .45 * smoothstep(.3, .62, cut(i - 1, clamp(q + vec2(-.012, .02), 0., 1.))); }
    float l = dot(c, vec3(.3, .6, .1)); c = mix(vec3(.86, .70, .48) * (.02 + 1.05 * pow(l, .8)), c, uInk.x);
    if (i < 3) c = mix(c, vec3(.9, .82, .66), .5 * (1. - uInk.z) * (1. - smoothstep(.54, .62, m)));
    // past the edge of the hole there is the side of it
    vec2 past = abs(h) - R; float side = max(past.x, past.y), at = t; if (side > 0.) { vec2 k = max((R * sign(d.xy) - p) / d.xy, 0.); float s = min(k.x, k.y) * -d.z; if (s < z) at = min(k.x, k.y); c = mix(vec3(.62, .54, .42) * (1. - .42 * clamp(s, 0., 1.7)) * (k.x < k.y ? .62 : .85), c, uInk.z); on = s < z ? mix(1., on, uInk.z) : on; }
    col = mix(col, c, on); if (on > .5) far = at; }
  vec2 rim = S * .5 - abs(p); float in0 = smoothstep(.03, .04, min(rim.x, rim.y)); col = mix(vec3(.05, .035, .03), col, in0); if (min(rim.x, rim.y) < .036) far = 0.; col = mix(col, vec3(1., .9, .7) * (.1 + dot(col, vec3(.4))), uInk.y);
  vec4 c = projectionMatrix * viewMatrix * vec4(vAt + vec3(d.x, d.z, -d.y) * far, 1.); gl_FragDepth = clamp(c.z / c.w * .5 + .5, 0., 1.); o = vec4(col, 1.);
}`;

/** Where the prints and the glass are nothing is over them: no page, no board and no table. */
const HOLES = (last: boolean) => { const at = (n: number) => spot(n).map((v) => v.toFixed(2)); return `bool hole(vec3 w){ if (w.y < -1.) return false; if (distance(w.xz, vec2(${LANE.toFixed(2)}, ${(-GLASS).toFixed(2)})) < ${ROUND.toFixed(2)}) return true; vec2 h = vec2(${(W / 2 - .03).toFixed(3)}, ${(H / 2 - .03).toFixed(3)}), p = vec2(w.x - 6. * clamp(floor(w.x / 6. + .5), -2., 2.), -w.z); return abs(p.x) < h.x && min(abs(p.y - ${at(0)[1]}), abs(p.y - ${at(5)[1]})) < h.y${last ? ` || all(lessThan(abs(vec2(w.x, p.y) - vec2(${at(PLATES).join(', ')})), h))` : ''}; }`; };

/** The eleventh, for as long as it cannot be gone to: drawn over in pencil, and inked as far as the ten are finished. */
const PENCIL = /* glsl */ `
uniform sampler2D tPlate; uniform vec4 uAt; uniform vec3 uInk; in vec3 vAt; layout(location=0) out vec4 o;
float lum(vec2 q){ return dot(textureLod(tPlate, q, 1.).rgb, vec3(.3, .6, .1)); }
void main(){
  vec2 p = vec2(vAt.x - uAt.x, uAt.y - vAt.z) / vec2(${W.toFixed(2)}, ${H.toFixed(2)}) + .5, e = vec2(1. / 480., 0.); float gx = lum(p + e) - lum(p - e), gy = lum(p + e.yx * 1.78) - lum(p - e.yx * 1.78), g = length(vec2(gx, gy)), l = lum(p);
  float r = fract((p.x * 1.78 + p.y) * 46.), line = smoothstep(.02, .09, g) + .55 * step(r, .32) * (1. - smoothstep(.2, .5, l)); vec3 paper = vec3(.86, .78, .6), c = mix(paper, vec3(.2, .19, .2), clamp(line, 0., 1.) * .62);
  vec3 full = pow(texture(tPlate, p).rgb, vec3(2.2)); c = mix(c, full, smoothstep(.02, -.02, p.x - uInk.x)); vec2 rim = min(p, 1. - p) * vec2(${W.toFixed(2)}, ${H.toFixed(2)}); float edge = min(rim.x, rim.y); c = mix(c, vec3(.3, .28, .28), (1. - smoothstep(.0, .022, abs(edge - .03))) * step(.3, fract((vAt.x + vAt.z) * 3.)));
  o = vec4(c * (uSkyAmb * .5 + uSunColor * .16 + .16), 1.);
}`;

/** Everything that is written on the page: the names, what was found, and what it is. */
function writing(g: Game) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = PW * PX; c.height = PH * PX; const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
  const FACE = '"Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif', INK = '#2a2320', at = (u: number, up: number): [number, number] => [(u + PW / 2) * PX, (PH - up) * PX];
  const draw = () => {
    x.fillStyle = '#f1e6cf'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#2a232055'; x.lineWidth = 3; x.strokeRect(.45 * PX, .45 * PX, c.width - .9 * PX, c.height - .9 * PX); x.lineWidth = 1.5; x.strokeRect(.56 * PX, .56 * PX, c.width - 1.12 * PX, c.height - 1.12 * PX);
    x.textBaseline = 'alphabetic'; x.lineJoin = x.lineCap = 'round';
    ORDER.forEach((i, n) => {
      const [u, v] = spot(n), [X, Y] = at(u - W / 2, v - H / 2), f = g.save.found[KEYS[i]]?.length ?? 0; let size = .4; const name = nameOf(i), no = String((n + 1) % 10); x.textAlign = 'left'; x.fillStyle = '#a5482c'; x.font = `italic ${.46 * PX}px ${FACE}`; x.fillText(no, X, Y + .56 * PX);
      do x.font = `${size * PX}px ${FACE}`; while (x.measureText(name).width > (W - .5) * PX && (size -= .01) > .2); x.fillStyle = INK; x.fillText(name, X + .44 * PX, Y + .54 * PX);
      for (let k = 0; k < 6; k++) { x.beginPath(); x.arc(X + (.52 + k * .24) * PX, Y + .86 * PX, .065 * PX, 0, 7); if (k < f) x.fill(); else { x.strokeStyle = '#2a232088'; x.lineWidth = 2; x.stroke(); } }
    });
    const [X, Y] = at(-14.4, 3.1); x.fillStyle = INK; x.font = `${1.75 * PX}px ${FACE}`; x.fillText('Impossibilia', X, Y); x.strokeStyle = '#a5482c'; x.lineWidth = 4; x.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60; x.lineTo(X + a * 8.6 * PX, Y + (.52 + .05 * Math.sin(a * 21) + .03 * Math.sin(a * 47)) * PX); } x.stroke();
    x.fillStyle = INK; for (const q of TONGUES) { let size = .42; const name = LANGS[q.l].language, [a, b] = at(q.x, q.up); do x.font = `italic ${size * PX}px ${FACE}`; while (x.measureText(name).width > q.wide * PX && (size -= .01) > .2); x.fillText(name, a, b); }
    const open = g.open(PLATES), left = KEYS.filter((k) => !g.finished(k)).length, w = words(), [a, b] = at(spot(PLATES)[0] - W / 2, spot(PLATES)[1] - H / 2); x.fillStyle = open ? INK : '#2a2320aa'; let size = .36; const text = open ? w.last : left === PLATES ? w.eleventh.pencil : w.eleventh.left(left); do x.font = `${open ? '' : 'italic '}${size * PX}px ${FACE}`; while (x.measureText(text).width > (W + 2.4) * PX && (size -= .01) > .18); x.fillText(text, a, b + .5 * PX); t.needsUpdate = true;
  };
  draw(); return { t, draw };
}

export function folioWorld(game: Game): World {
  const uniforms = printUniforms(), ws: WorldShader = { sky: SKY, uniforms, common: HOLES(game.open(PLATES)) }, scene = new THREE.Scene(), page = writing(game), add = (q: Geo, m: THREE.Material) => { const o = new THREE.Mesh(q.build(), m); o.frustumCulled = false; scene.add(o); return o; };
  const solid = inkMaterial(ws), cloth = inkMaterial(ws, { surface: 'if (hole(vW)) discard; { vec2 q = vW.xz * 9.; float f = max(fwidth(q.x), fwidth(q.y)); s.albedo *= 1. + .22 * (step(.5, fract(q.x + q.y)) - .5) * (1. - smoothstep(.3, .8, f)); s.rough = .95; }' }), wood = inkMaterial(ws, { surface: 'if (hole(vW)) discard; { float b = floor(vW.x / 5.5), n = texture(uNoise, vec3(vW.x * .11 + b * .37, vW.z * .011 + b * .7, .3)).r, m = texture(uNoise, vec3(vW.x * .9, vW.z * .035, .6)).r; s.albedo *= (.72 + .5 * n + .3 * m) * (.9 + .2 * fract(b * .618)); s.albedo *= 1. - .6 * smoothstep(.03, .0, abs(fract(vW.x / 5.5 + .5) - .5) * 5.5); s.rough = .5; }' });

  // ---- the table, the board the page lies on, and what was left lying there ---------------------------------------------------------
  const col = new Geo(1); 
  { const q = new Geo(2); q.paint({ color: '#5a3a26', vary: 0, collide: false }); q.box(160, 1, 130, 0, -1.16, -8, 0); add(q, wood); }
  { const q = new Geo(3); q.paint({ color: '#274a40', vary: 0, collide: false }); q.box(40, .16, 30, 0, -.16, -6.4, .05); for (const [x, z] of [[-19.2, 7.8], [19.2, 7.8], [-19.2, -20.6], [19.2, -20.6]]) q.with({ color: '#7c2a20' }, () => q.at(x, .0, z, () => q.box(3.4, .012, 3.4, 0, 0, 0, 0), Math.PI / 4)); add(q, cloth); }
  { // the ribbons that hold it shut
    const q = new Geo(4); q.paint({ color: '#7c2a20', vary: .04, collide: false }); for (const s of [-1, 1]) for (const z of [-13, .4]) for (const n of [0, 1]) { const pts = Array.from({ length: 9 }, (_, i) => V(s * (20 + i * .62), i ? -.11 : 0, z + Math.sin(i * .8 + n * 2 + z) * (.12 + i * .07) + n * .3 * i * .3)); pts.slice(1).forEach((b, i) => { const a = pts[i], d = b.clone().sub(a).normalize(), w = V(-d.z, 0, d.x).multiplyScalar(.19); q.mesh([a.x - w.x, a.y + .012, a.z - w.z, a.x + w.x, a.y + .012, a.z + w.z, b.x + w.x, b.y + .012, b.z + w.z, b.x - w.x, b.y + .012, b.z - w.z], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], s * 1 > 0 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2, 0, 2, 3]); }); } const m = add(q, inkMaterial(ws, { side: THREE.DoubleSide, rough: .4 })); m.renderOrder = 1; }
  const [px, pu] = spot(PLATES);
  { // the pencil lies beside what it has not finished
    const q = new Geo(5), long = 13; q.paint({ vary: 0, collide: false, rough: .35 }); q.at(px + 3.5, .42, -pu + .2, () => q.at(0, 0, 0, () => { q.with({ color: '#2c2a2e' }, () => q.lathe([[0, -.02], [.045, .12], [.09, .3]], 12)); q.with({ color: '#d9b98a', rough: .8 }, () => q.lathe([[.09, .3], [.4, 1.5]], 12)); q.with({ color: '#b8432e' }, () => q.lathe([[.4, 1.5], [.42, 1.56], [.42, long - 1.1]], 6)); q.with({ color: '#c9a25a', rough: .3 }, () => q.lathe([[.42, long - 1.1], [.45, long - 1.05], [.45, long - .5], [.42, long - .45]], 18)); q.with({ color: '#d8a59a', rough: .9 }, () => q.lathe([[.42, long - .45], [.42, long - .06], [.34, long], [0, long]], 18)); }, 0, 1, 0, -Math.PI / 2 - .012), -.42); add(q, solid);
    col.at(px + 3.5, 0, -pu + .2, () => col.hull(long - .5, .84, .8, long / 2 + .2, 0, 0), -.42); }
  { // a bottle of ink, and a pen in it
    const q = new Geo(6); q.paint({ color: '#1f2b45', vary: 0, collide: false, rough: .15 }); q.at(-24.5, -.16, -13, () => { q.lathe([[0, 0], [2.3, 0], [2.5, .25], [2.5, 2.5], [2.2, 3], [1.1, 3.3], [1.1, 4], [1.35, 4.05], [1.35, 4.4], [.95, 4.4], [.95, 3.2]], 28); q.with({ color: '#e9dcc0', rough: .8 }, () => q.lathe([[2.52, .7], [2.53, .7], [2.53, 2.1], [2.52, 2.1]], 28)); q.with({ color: '#3a2219', rough: .4 }, () => q.at(0, 3, 0, () => q.lathe([[.12, 0], [.2, 3], [.26, 7], [.1, 10.5], [0, 10.6]], 12), .6, 1, 0, -.42)); }); add(q, solid); }

  // ---- the page and its prints -------------------------------------------------------------------------------------------------------
  { const g = new THREE.PlaneGeometry(PW, PH).rotateX(-Math.PI / 2).translate(0, .012, -PH / 2), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 === 3 ? -1 : i % 4 ? 0 : .9), 4));
    const m = new THREE.Mesh(g, inkMaterial(ws, { solid: true, grain: .35, hatch: 0, uniforms: { tPage: { value: page.t } }, common: 'uniform sampler2D tPage;', surface: `if (hole(vW)) discard; { vec3 q = texture(tPage, vec2(vW.x / ${PW.toFixed(1)} + .5, -vW.z / ${PH.toFixed(1)})).rgb; s.albedo = q * q; s.rough = .95; s.hatch = 0.; }` })); scene.add(m); }
  const loader = new THREE.TextureLoader(), textures: THREE.Texture[] = [page.t], load = (src: string) => { const t = loader.load(src); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; textures.push(t); return t; };
  const prints = [...ORDER, PLATES].map((i, n) => {
    const [x, up] = spot(n), last = i === PLATES, shut = last && !game.open(i), done = last ? 0 : game.finished(KEYS[i]) ? 1 : Math.min(1, (game.save.found[KEYS[i]]?.length ?? 0) / 6), ink = { value: new THREE.Vector3(shut ? KEYS.filter((k) => game.finished(k)).length / PLATES : last ? 1 : .7 + .3 * done, 0, 0) };
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, tPlate: { value: load(plateOf(i)) }, ...(shut ? {} : { tCut: { value: load(`plates/${i + 1}.webp`) } }), uAt: { value: new THREE.Vector4(x, -up, 0, 0) }, uInk: ink }, vertexShader: 'out vec3 vAt; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `${COMMON}${shut ? PENCIL : WINDOW}` });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2).translate(x, .03, -up), m); o.layers.set(LAYER.clear); o.userData.noShadow = true; scene.add(o); return { i, x, up, shut, ink };
  });

  // a stroke under the language it is written in, and one that grows under whoever stands on another
  const under = TONGUES.map((q) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, .045).rotateX(-Math.PI / 2).translate(.5, 0, 0), inkMaterial(ws, { color: '#a5482c', grain: 0, hatch: 0, solid: true })); const n = 4; o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); o.geometry.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 === 3 ? -1 : i % 4 ? 0 : .9), 4)); o.position.set(q.x, .02, -q.up + .16); o.userData.noShadow = true; scene.add(o); return { q, o, t: 0 }; });

  // where they have walked since they came in: a dotted line in red ink, as on a map. The next time the page is clean again
  const trace = (() => { const g = new THREE.PlaneGeometry(DASH, .08).rotateX(-Math.PI / 2), n = 4; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 === 3 ? -1 : i % 4 ? 0 : .9), 4)); const o = new THREE.InstancedMesh(g, inkMaterial(ws, { color: '#b5381f', grain: 0, hatch: 0, solid: true, finish: 's.ink = 0.;' }), DASHES); o.name = 'trace'; o.count = 0; o.frustumCulled = false; o.userData.noShadow = true; scene.add(o); return { o, n: 0, last: V(NaN) }; })();
  const mark = (at: THREE.Vector3) => { const t = trace, step = DASH + BARE, d = at.clone().sub(t.last).setY(0); let l = d.length(); if (!(l < 3)) { t.last.copy(at).setY(0); return; } d.divideScalar(l || 1); while (l > step) { l -= step; const p = t.last.clone().addScaledVector(d, DASH / 2); t.last.addScaledVector(d, step); if (printAt(p, -.15) || Math.hypot(p.x - LANE, -p.z - GLASS) < ROUND + .2) continue; t.o.setMatrixAt(t.n % DASHES, new THREE.Matrix4().makeRotationY(Math.atan2(-d.z, d.x)).setPosition(p.x, .018, p.z)); t.n++; t.o.count = Math.min(t.n, DASHES); t.o.instanceMatrix.needsUpdate = true; } };

  // ---- the glass for looking at prints, which lies on the page ----------------------------------------------------------------------
  const spec = { at: V(LANE, .05, -(GLASS - 1.34)), into: INTO.clone(), up: UP.clone(), r: ROUND, mid: 1.34, cover: NONE, free: true, one: true, seen: { at: V(LANE, OVER, -BEGIN), into: INTO.clone(), up: UP.clone() } };
  { const q = new Geo(7); q.paint({ color: '#c79a4a', vary: 0, collide: false, rough: .28 }); leaning(q, spec.at, INTO, UP, () => { roundFrame(q, spec.r, spec.mid, .17, .16); q.with({ color: '#7d5a26' }, () => { roundFrame(q, spec.r - .012, spec.mid, .045, .2); roundFrame(q, spec.r + .13, spec.mid, .05, .2); });
      q.at(0, spec.mid, 0, () => { q.box(.26, .5, .16, 0, spec.r + .1, 0, .03); q.with({ color: '#3a2219', rough: .4 }, () => q.at(0, spec.r + .56, 0, () => q.lathe([[0, 0], [.13, .02], [.17, .2], [.16, 1.5], [.21, 2.1], [.15, 2.3], [0, 2.34]], 16))); }, 0, 1, 0, 2.5); }); add(q, solid).userData.gate = true; }
  const collider = new Collider(col.collision()), gate = new Gate(spec, scene);

  // ---- being drawn -------------------------------------------------------------------------------------------------------------------
  uniforms.uPgN.value.set(0, 1, 0); uniforms.uPgY.value.copy(UP);
  const figure = new Drawn(ws, scene);
  /** How flat they are, how high they have jumped and how fast that goes, and the print they are on their way into. */
  let press = 1, hop = 0, rise = 0, into: { p: (typeof prints)[number]; t: number; from: THREE.Vector3 } | null = null, /** And the one they are on their way out of. */ out: { p: (typeof prints)[number]; t: number } | null = null; const eye0 = V(), look0 = new THREE.Quaternion(), M = new THREE.Matrix4();
  const printAt = (p: THREE.Vector3, m: number) => prints.find((q) => !q.shut && Math.abs(p.x - q.x) < W / 2 - m && Math.abs(-p.z - q.up) < H / 2 - m), came = prints.find((q) => q.i === game.came && !q.shut), [bx, bu] = came ? beside(came.i) : [LANE, BEGIN], begin = { p: V(bx, 0, -bu), fwd: INTO.clone(), up: UP.clone() };   // beside the place they come from
  /** Up to the hole, then aside over its edge and onto the paper. */
  const climb = (k: Game['walker'], dt = 0) => { const f = clamp((out!.t - THERE) / CLIMB, 0, 1), y = 1 - smooth(f, 0, .55), x = smooth(f, .3, 1), was = k.pos.clone(); const from = -out!.p.up + H * .33; k.pos.set(out!.p.x + (begin.p.x - out!.p.x) * x, -3.2 * y * y, from + (begin.p.z - from) * x); k.fwd.lerp(f > .2 ? V(Math.sign(begin.p.x - out!.p.x), .7, 0) : INTO, 1 - Math.exp(-dt * 9)).setZ(0).normalize(); k.up.copy(UP); k.vel.copy(k.pos).sub(was).divideScalar(Math.max(dt, 1e-4)); k.speed = Math.hypot(k.vel.x, k.vel.z); k.grounded = true; k.vy = 0; };
  const walk = (g: Game, wish: THREE.Vector3, run: boolean, jump: boolean, dt: number) => {
    const k = g.walker, w = V(wish.dot(SIDE), wish.dot(INTO)), go = w.length() > .1, speed = go ? run ? k.runSpeed : k.walkSpeed * 1.3 : 0; if (go) w.normalize(); k.speed += (speed - k.speed) * (1 - Math.exp(-dt * 11));
    // round the pencil, which lies on the page as well
    const to = V(w.x, 0, -w.y).multiplyScalar(k.speed * dt); if (go && collider.cast(k.pos.clone().setY(.4), to.clone().normalize(), .55)) { to.x = 0; if (collider.cast(k.pos.clone().setY(.4), V(0, 0, -Math.sign(w.y) || 1), .55)) to.set(0, 0, 0); }
    if (go) face(k.fwd, V(w.x, -w.y, 0), UP, 1 - Math.exp(-dt * 12), V(k.fwd.y, Math.abs(k.fwd.x), 0));   // round by the front
    if (jump && !rise && !hop) { rise = 5; g.emit('jump', {}); } if (rise || hop) { hop += rise * dt; rise -= 14 * dt; if (hop <= 0) hop = rise = 0; }
    k.pos.add(to); k.pos.set(clamp(k.pos.x, RIM - PW / 2, PW / 2 - RIM), 0, clamp(k.pos.z, TALL - PH, -RIM)); k.vel.copy(to).divideScalar(Math.max(dt, 1e-4)); k.travelled += to.length(); k.up.copy(UP); k.grounded = true; k.vy = 0; if (hop) return;
    const p = printAt(k.pos, EDGE); if (p) { into = { p, t: 0, from: k.pos.clone() }; g.emit('flutter', { count: 1 }); } else if (Math.hypot(k.pos.x - LANE, -k.pos.z - GLASS) < spec.r - EDGE * 2 && gate.sinks()) g.emit('flutter', { count: 1 });
  };

  const world: World = {
    key: 'folio', name: 'The Folio', shader: ws, scene, collider, gate, footing: { mode: 'fixed', edge: 'hold' }, mark: false, sheet: { side: SIDE.clone(), ahead: INTO.clone() },
    look: { ...LOOK, sunDir: [-.34, 1, -.42], sunColor: '#ffd9a0', sunPower: 1.5, skyAmb: '#8a8a9c', midAmb: '#8a7a70', lowAmb: '#5a4236', ambPower: .42, skyPower: 1, cloud: [0, .2, 1, 1], fogColor: '#0c0908', fog: [.006, .01, 0, 0], mist: [0, 0, .1, .02], shafts: 0, exposure: 1, contrast: 1.04, saturation: 1.05, bloom: .2, hatch: .35, outline: .5, vignette: .5, aoTint: '#2a1c14', aoRadius: 1.4 },
    cam: { ...CAM, start: game.orbit.cam.aspect < .8 ? TALLER : AWAY, pitch: LEAN, minPitch: LEAN, maxPitch: LEAN, max: 34, focus: V(0, 0, -PH / 2 - .4), focusFrom: 15, focusTo: 25, fov: 46, from: 30, turn: 0 },
    spawn: begin, wonders: [], tile: [[-1, -1], [1, -1], [1, 1], [-1, 1]], tileColor: '#c79a4a', tesserae: [], route: [],
    /** Whoever is put here without lying on the page begins at its foot. */
    placed(g) { const k = g.walker; into = out = null; press = 1; hop = rise = 0; if (k.up.z > -.5 || Math.abs(k.pos.y) > .5 || Math.abs(k.pos.x) > PW / 2 || k.pos.z > 0 || k.pos.z < -PH) k.place(begin.p, INTO, UP); },
    /** Whoever comes through a gate is in the print of the place they leave, and climbs out of it. */
    comes(g) { const k = g.walker; k.place(begin.p, INTO, UP); this.placed!(g); if (came) { out = { p: came, t: 0 }; press = 0; climb(k); } return true; },
    move(g, wish, run, jump, dt) {
      if (out) { out.t += dt; climb(g.walker, dt); if (out.t >= THERE + CLIMB) { out = null; g.emit('flutter', { count: 1 }); } return; }
      if (!into) { walk(g, wish, run, jump, dt); return; } const k = g.walker, f = smooth(into.t, 0, FALL), at = V(into.p.x, 0, -into.p.up + H * .33); k.pos.lerpVectors(into.from, at, Math.min(1, f * 1.4)); k.pos.y = -3.2 * f * f; face(k.fwd, INTO, UP, 1 - Math.exp(-dt * 6)); k.vel.set(0, -2, 0); k.speed = 0; k.grounded = false; k.vy = 0;
    },
    update(g, dt) {
      const k = g.walker, a = g.avatar, to = into || gate.goes || out && k.pos.y < -.05 ? 0 : 1; press += clamp(to - press, -dt * 3.2, dt * 3.2); if (Math.abs(to - press) < 1e-3) press = to; if (into) { into.t += dt; into.p.ink.value.z = smooth(into.t, .1, FALL * .85); if (into.t >= FALL) g.drop(into.p.i); } if (came) came.ink.value.z = Math.max(into?.p === came ? came.ink.value.z : 0, out ? 1 - smooth(out.t, THERE, THERE + CLIMB * .8) : 0);
      const sq = 1 - press * .985; a.root.matrixAutoUpdate = false; a.root.matrix.copy(M.makeScale(1, sq, 1)).setPosition(0, .07 * press, -hop); a.root.matrixWorldNeedsUpdate = true; uniforms.uSq.value = sq;
      figure.wear(a, press > .5);
      g.orbit.follow = false; if (!gate.goes) { g.orbit.room = () => 99; g.orbit.dir.copy(INTO); g.orbit.pitch = LEAN; } world.look.lamp = .5 - .46 * press;   // on the page their lamp would be right against the paper, and so would the wall behind them
      if (!into && !out && !gate.goes && press > .5) mark(k.pos);
      for (const u of under) { const on = !into && !out && !gate.goes && k.speed < .3 && Math.abs(k.pos.x - u.q.x - u.q.wide / 2) < u.q.wide / 2 + .15 && Math.abs(-k.pos.z - u.q.up - .1) < .45, mine = u.q.l === lang(); u.t = on && !mine ? u.t + dt : mine ? 0 : Math.max(0, u.t - dt * 3); if (u.t > STAND) speak(u.q.l); const s = mine || u.t > STAND ? 1 : u.t / STAND; u.o.visible = s > 0; u.o.scale.x = Math.max(.001, s * u.q.wide); }
      const near = printAt(k.pos, -.5); for (const p of prints) p.ink.value.y += ((p === near ? .12 : 0) - p.ink.value.y) * (1 - Math.exp(-dt * 6)); uniforms.uPx.value = Math.max(4.6, g.pipe.internalSize[1] / 900 * 5.6);
    },
    camera(g) {
      const o = g.orbit, c = o.cam; if (gate.goes) return;
      // the eye goes along with them, but stays over the page: beside it there is only the table
      if (!into) { const half = o.dist * Math.tan(c.fov * Math.PI / 360), hold = (at: number, a: number, b: number, h: number) => { const lo = a - OUT + h, hi = b + OUT - h; return (lo > hi ? (a + b) / 2 : clamp(at, lo, hi)) - at; }; c.position.x += hold(o.target.x, -PW / 2, PW / 2, half * c.aspect); c.position.z += hold(o.target.z, -PH, 0, half); c.updateMatrixWorld(); }
      if (!into && !out) { eye0.copy(c.position); look0.copy(c.quaternion); return; }
      // straight over the print, so near that there is nothing else: that is where the eye goes with whoever goes in, and where it comes from with whoever comes out
      const { p: at } = (into ?? out)!, f = into ? smooth(into.t, .12, FALL - .05) : 1 - smooth(out!.t, THERE, THERE + CLIMB); if (out) { eye0.copy(c.position); look0.copy(c.quaternion); } const high = Math.min(H / 2, W / 2 / c.aspect) / Math.tan(c.fov * Math.PI / 360) * .94, goal = V(at.x, high, -at.up), q = new THREE.Quaternion().setFromRotationMatrix(M.lookAt(goal, V(goal.x, 0, goal.z), UP)); c.position.lerpVectors(eye0, goal, f); c.quaternion.slerpQuaternions(look0, q, f); c.near = .06; c.updateProjectionMatrix(); c.updateMatrixWorld();
    },
    sound: () => ({ paper: 1, clock: 1 }), step: () => 'paper', canon: () => 1,
    dispose() { stop(); textures.forEach((t) => t.dispose()); },
  };
  const stop = onSpeak(page.draw);
  return world;
}
