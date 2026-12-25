import * as THREE from 'three';
import type { Game } from '../../engine/game';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import { rng } from '../../engine/noise';
import { nameOf, onSpeak } from '../../lang';
import { en } from '../../lang/en';
import { along, place, sheetAt, SHEETS } from './tape';

/** A sheet in metres: how wide, how far it hangs below the tape, how high it stands above it. */
const W = 15.6, LOW = 1.25, HIGH = 8.9, PX = 76, LIP = .5;
const INKED = '#141017', PAPER = '#fdf8ec';

/** The plate as it hangs: the player's own print, its name and its number. Whoever lost the print finds a rosette, wound differently for every world. */
function plate(url: string | undefined, place: number, n: number, stop: (() => void)[]) {
  const c = document.createElement('canvas'); c.width = Math.round(W * PX); c.height = Math.round((LOW + HIGH) * PX); const x = c.getContext('2d')!, X = LIP * PX, Y = LIP * PX, w = c.width - 2 * X, h = w * 9 / 16 - 12, t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  const bare = () => { x.fillStyle = PAPER; x.fillRect(0, 0, c.width, c.height); }, letter = () => { x.strokeStyle = x.fillStyle = INKED; x.lineWidth = 2.5; x.strokeRect(X - 7, Y - 7, w + 14, h + 14); x.font = 'italic 33px "Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif'; x.fillText(nameOf(place), X, Y + h + 45); const r = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n]; x.fillText(r, X + w - x.measureText(r).width, Y + h + 45); t.needsUpdate = true; };
  const rosette = () => {
    bare(); const R = rng(n * 77 + en.names[place].length * 13), k = 7 + (R() * 9 | 0), l = 3 + (R() * 5 | 0); x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = '#cfc3a8'; x.fillRect(X, Y, w, h); x.strokeStyle = INKED; x.lineWidth = 1.3; x.translate(X + w / 2, Y + h / 2);
    for (const [r0, r1, m] of [[430, 760, k + 5], [250, 420, k], [70, 240, l]]) for (let j = 0; j < 14; j++) { x.beginPath(); for (let i = 0; i <= 900; i++) { const a = i / 900 * Math.PI * 2, r = (r0 + r1) / 2 + (r1 - r0) / 2 * Math.sin(a * m + j / 14 * Math.PI * 2) * (.72 + .28 * Math.cos(a * l)); x.lineTo(Math.cos(a) * r, Math.sin(a) * r * .72); } x.stroke(); }
    x.fillStyle = PAPER; x.beginPath(); x.ellipse(0, 0, 66, 48, 0, 0, 7); x.fill(); x.stroke(); x.restore(); letter();
  };
  let draw = rosette; draw(); if (url) { const im = new Image(); im.onload = () => { draw = () => { bare(); x.imageSmoothingQuality = 'high'; x.drawImage(im, X, Y, w, h); letter(); }; draw(); }; im.src = url; } stop.push(onSpeak(() => draw())); return t;
}

/** The sheet tears from the tape upward. uOpen runs 0..1, uWay is the side the walker pushes to, uShake what is left of the shock. */
const TEAR = /* glsl */ `uniform float uOpen, uWay, uShake; VARY vec2 vS; VARY float vCurl;
float ragged(float y){ return texture(uNoise, vec3(y * .31, .2, .6)).r - .5 + (texture(uNoise, vec3(y * 1.7, .5, .1)).g - .5) * .35; }
float gap(float y){ float t = (y + ${LOW.toFixed(2)}) / (7.4 * uOpen + .001); return t < 1. ? 2.75 * uOpen * pow(1. - t * t, .42) : 0.; }`;
const BEND = /* glsl */ `{
  float sd = aMat.z, ax = abs(p.x), g = gap(p.y) * (1. + (texture(uNoise, vec3(p.y * .11, .2, .6)).r - .5) * .7), t = g - ax; vS = p.xy; vCurl = 0.;
  p.z += .05 * sin(uTime * .8 + p.x * .5 + p.y * .7) * smoothstep(7.8, 5.5, ax) + uShake * uWay * .34 * sin(length(p.xy - vec2(0., 1.2)) * 1.5 - uTime * 9.) * smoothstep(7.8, 4., ax);
  if (t > 0.) { float r = .30 + .26 * (p.y + 1.25) / 7., a = t / r; r *= 1. - min(a, 9.) * .045; p.x = sd * (g - sin(a) * r); p.z += uWay * (1. - cos(a)) * r; nrm = normalize(vec3(sd * sin(a) * uWay, 0., cos(a))) * sign(nrm.z); vCurl = a; }
}`;
const PAGE = /* glsl */ `{
  float c1 = vS.y + vS.x * .22, c2 = vS.y * .6 - vS.x * .8, f1 = spread(c1), f2 = spread(c2);
  float ax = abs(vS.x), cut = uOpen * (.10 + .16 * (ragged(vS.y * 3.) + .5)) * step(.001, gap(vS.y)); if (ax < cut) discard; float fibre = smoothstep(cut + .10, cut + .02, ax) * step(.02, uOpen);
  vec2 uv = vec2(.5 - vS.x / ${W.toFixed(2)}, (vS.y + ${LOW.toFixed(2)}) / ${(LOW + HIGH).toFixed(2)}); bool front = vPN.z * (gl_FrontFacing ? 1. : -1.) < 0.; vec3 px = texture(tPlate, uv).rgb; float t = luma(px); bool pic = abs(vS.x) < ${(W / 2 - LIP).toFixed(2)} && uv.y > ${((LOW + HIGH - LIP - (W - 2 * LIP) * 9 / 16 + .16) / (LOW + HIGH)).toFixed(4)} && uv.y < ${(1 - LIP / (LOW + HIGH)).toFixed(4)};
  float line = t; if (pic) { float w = texture(uNoise, vec3(vS * .13, .5)).r - .5, k = sat((.80 - t) * 1.5); line = hatchLines(c1, f1, k * .95, w * .8) * mix(1., hatchLines(c2, f2, sat(k - .5) * 1.5, w), step(.5, k)); line = mix(line, smoothstep(.18, .78, t), .5); }
  float g = texture(uNoise, vec3(vS * .7, .3)).b - .5; vec3 paper = vec3(.90, .84, .70) * (1. + g * .10); if (!front) line = mix(1., t, .3 + .45 * uWhole); line = mix(line, 1., fibre);
  s.albedo = mix(vec3(.018, .014, .022), paper, line) * mix(vec3(1.), vec3(1.15), fibre); s.rough = .9; s.hatch = 0.; s.ink = line; s.trans = .8 * mix(.3, 1., line); s.emissive = paper * line * uGlow;
  if (uEdge > 0.) s.emissive += paper * uEdge * exp(-max(ax - gap(vS.y), 0.) * 2.4) * line * step(.001, gap(vS.y));
}`;

interface Sheet { open: { value: number }; way: { value: number }; shake: { value: number }; edge: { value: number }; torn: boolean }
/** Ten sheets across the tape, in the order in which the plates were finished. */
export class Sheets {
  /** What keeps the names on them in the language of the moment. */ private stops: (() => void)[] = []; dispose() { for (const f of this.stops.splice(0)) f(); }
  private all: Sheet[] = []; private bits: THREE.InstancedMesh; /** What the paper gives of itself, so that a print can be read against the light. */ readonly glow = { value: .2 }; private burst = { uBurst: { value: 99 }, uPush: { value: 1 } };
  constructor(scene: THREE.Scene, ws: WorldShader, g: Game, order: string[], keys: string[], colors: string[]) {
    const nx = 28, ny = 60, P: number[] = [], N: number[] = [], C: number[] = [], A: number[] = [], I: number[] = [];
    for (const sd of [-1, 1]) { const o = P.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, x = u < .62 ? u / .62 * 3.4 : 3.4 + (u - .62) / .38 * (W / 2 - 3.4); P.push(sd * x, -LOW + j / ny * (LOW + HIGH), 0); N.push(0, 0, -1); C.push(1, 1, 1); A.push(.9, 0, sd, 0); if (i < nx && j < ny) { const a = o + j * (nx + 1) + i, b = a + nx + 1; sd > 0 ? I.push(a, b, a + 1, a + 1, b, b + 1) : I.push(a, a + 1, b, a + 1, b + 1, b); } } }
    const page = new THREE.BufferGeometry(); page.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); page.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); page.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); page.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(A), 4)); page.setIndex(I); page.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 10);
    const f = new Geo(12), box = (m: number): [number, number][] => [[-W / 2 - m, -LOW - m], [W / 2 + m, -LOW - m], [W / 2 + m, HIGH + m], [-W / 2 - m, HIGH + m]]; f.paint({ collide: false, vary: .03 });
    for (let k = 0; k < SHEETS; k++) {
      const s: Sheet = { open: { value: 0 }, way: { value: 1 }, shake: { value: 0 }, edge: { value: 0 }, torn: false }; this.all.push(s); const M = place(sheetAt(k)), at = keys.indexOf(order[k]);
      const m = new THREE.Mesh(page, inkMaterial(ws, { side: THREE.DoubleSide, solid: true, grain: 0, uniforms: { tPlate: { value: plate(g.prints.get(order[k]), at, k, this.stops) }, uOpen: s.open, uWay: s.way, uShake: s.shake, uEdge: s.edge, uGlow: this.glow }, common: `${TEAR} uniform sampler2D tPlate; uniform float uEdge, uGlow;`, vertex: BEND, surface: PAGE })); m.matrixAutoUpdate = false; m.matrix.copy(M); scene.add(m);
      f.mat4(M, () => { f.with({ color: colors[k], rough: .42 }, () => { f.extrude(box(.62), .34, { holes: [box(.12)] }); f.extrude(box(.5), .5, { holes: [box(.24)] }); }); f.with({ color: '#d9a441', rough: .28 }, () => { f.extrude(box(.15), .42, { holes: [box(-.02)] }); for (const x of [-1, 1]) for (const y of [-LOW - .37, HIGH + .37]) f.at(x * (W / 2 + .37), y, 0, () => { f.at(0, 0, -.42, () => f.lathe([[.5, 0], [.5, .1], [.34, .16], [.34, .68], [.5, .74], [.5, .84], [0, .84]], 28), 0, 1, Math.PI / 2); for (const z of [-.45, .45]) f.sphere(.2, 0, 0, z, 14); }); }); });
    }
    const fm = new THREE.Mesh(f.build(), inkMaterial(ws, { grain: .8, solid: true })); fm.frustumCulled = false; scene.add(fm);
    // what the tear throws into the air
    const b = new Geo(5); b.paint({ color: '#fff6e2', collide: false, vary: 0 }); b.mesh([-.09, -.05, 0, .1, -.07, 0, .06, .09, .03, -.05, .06, -.02], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3]);
    this.bits = new THREE.InstancedMesh(b.build(), inkMaterial(ws, { side: THREE.DoubleSide, solid: true, castShadow: false, grain: 0, translucency: .5, uniforms: this.burst, common: 'uniform float uBurst, uPush;', vertex: `{ float i = float(gl_InstanceID), h = hash11(i + .5), k = hash11(i * 1.7 + 3.), j = hash11(i * 2.9 + 7.), t = max(0., uBurst - h * .35), a = t * (3. + 5. * k) + i; vec3 r = vec3(p.x * cos(a) - p.z * sin(a), p.y, p.x * sin(a) + p.z * cos(a)); r.yz = mat2(cos(a * .7), sin(a * .7), -sin(a * .7), cos(a * .7)) * r.yz; float e = 1. - exp(-t * 2.2); p = r * (.6 + 1.3 * j) * smoothstep(7., 4.5, t) * step(.001, t) + vec3((k - .5) * (1. + 7. * e) + sin(t * 1.8 + i) * .4, h * 6. - .3 + 1.6 * e - t * t * .16 - t * .32, uPush * (j * 5.4 - .8) * e + cos(t * 1.4 + i) * .3); }` }), 110); this.bits.frustumCulled = false; for (let i = 0; i < 110; i++) this.bits.setMatrixAt(i, new THREE.Matrix4()); this.bits.matrixAutoUpdate = false; scene.add(this.bits);
  }
  /** Returns the sheet that gives way this frame, or -1. */
  update(s: number, dt: number) {
    let now = -1; this.burst.uBurst.value += dt; this.bits.visible = this.burst.uBurst.value < 7.5;
    this.all.forEach((q, k) => {
      const d = along(s, sheetAt(k)), near = Math.abs(d); if (near > 24 && !q.torn) return;
      if (near < 3.4 && !q.torn) { q.torn = true; now = k; q.way.value = d < 0 ? 1 : -1; q.shake.value = 1; this.burst.uBurst.value = 0; this.burst.uPush.value = q.way.value; this.bits.matrix.copy(place(sheetAt(k))); }
      q.shake.value *= Math.exp(-dt * 1.5); const want = q.torn ? near < 12 ? 1 : .8 : 0; q.open.value += (want - q.open.value) * (1 - Math.exp(-dt * (want > q.open.value ? 3.4 : .8))); q.edge.value = .5 * q.open.value * (1 - THREE.MathUtils.smoothstep(near, 6, 16));
    }); return now;
  }
}
