import * as THREE from 'three';
import { Foldwings, Wickstilt, type Ground } from '../creatures/creatures';
import { Cells } from '../engine/cells';
import { Collider } from '../engine/collider';
import { PETALS } from '../engine/covers';
import { leafMaterial, SWAY } from '../engine/flora';
import { Gate, leaning, roundFrame } from '../engine/gate';
import { Geo, arc } from '../engine/geo';
import { bench, cypress, lantern, leafFold, rock, tree, windowBay, type TreeOpts } from '../engine/kit';
import { Laid, type Lay } from '../engine/laid';
import { glowMaterial, inkMaterial, type WorldShader } from '../engine/material';
import { rng } from '../engine/noise';
import { CAM } from '../engine/orbit';
import { LOOK } from '../engine/pipeline';
import { U } from '../engine/uniforms';
import type { Game } from '../engine/game';
import { tessera, toward, wait } from '../engine/route';
import type { Lamp, Leg, World } from '../engine/world';
import { BORE, Well, type Mouth } from './meadow/well';

/*
 * The One-Sided Meadow.
 *
 * The ground is a thick Moebius band. A place on it is (u, v): u runs 0..4 pi along the lane, v runs across. One lap adds
 * 2 pi to u and turns the band over, so (u + 2 pi, -v) is the spot under your feet, seen from below. After 4 pi you are home.
 * Everything on the ground is addressed by u in 0..4 pi, which is why the band needs only one list of places.
 * The sun and the moon stand still, opposite each other. Day and night are only which way your ground happens to face.
 */
const R = 36, W = 10, SLAB = .55, K = .2, TAU = Math.PI * 2, LAP = TAU, ALL = LAP * 2;
const SUN = new THREE.Vector3(0, .9, .436).normalize();
const V3 = THREE.Vector3, sin = Math.sin, cos = Math.cos, mod = (a: number, n: number) => ((a % n) + n) % n;
const wrapU = (a: number) => mod(a + LAP, ALL) - LAP;                 // nearest representative, -2 pi .. 2 pi
const step = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const phi = (u: number) => u / 2 - K * sin(u), dphi = (u: number) => .5 - K * cos(u);
/** A across, n up, t along. Right-handed, and it returns turned over after one lap. */
function frame(u: number) { const p = phi(u), er = new V3(cos(u), 0, sin(u)); return { er, a: er.clone().multiplyScalar(cos(p)).add(new V3(0, sin(p), 0)), n: er.clone().multiplyScalar(-sin(p)).add(new V3(0, cos(p), 0)), t: new V3(-er.z, 0, er.x) }; }
const normalAt = (u: number, v: number) => { const f = frame(u); return f.n.multiplyScalar(R + v * cos(phi(u))).addScaledVector(f.t, -v * dphi(u)).normalize(); };
/** How high the sun stands over this place, -1..1. */
const sunAt = (u: number) => frame(u).n.dot(SUN);

// lane and stream are closed curves of the full double lap, so both meet themselves again
const brook = (u: number) => 4.2 + 1 * sin(u * 2.5 + 2.2) + .45 * sin(u * 5.5);
/** 1 on the stretches where the lane keeps to the far bank. */
const far = (u: number) => [[.5, .95], [2.36, 2.7]].reduce((m, [a, b]) => { const x = mod(u, ALL) / Math.PI; return Math.max(m, step(x, a, a + .085) * (1 - step(x, b, b + .085))); }, 0);
const lane = (u: number) => { const k = far(u); return (-1.9 + 1.1 * sin(u * 1.5 + .6) + .4 * sin(u * 4.5)) * (1 - k) + (brook(u) + 2.75) * k; };
const roll = (u: number, v: number) => (.22 * sin(u * 4.5 + v * .35) * cos(v * .42 + 1) + .16 * sin(u * 9.5 - v * .5) + .1 * sin(u * 16.5 + v * .9)) * (1 - step(Math.abs(v), W - 3, W - .6)) + .22 * step(Math.abs(v), W - 2.2, W - .7);
const BED = 1.05;
/** How fast down turns in the air, in radians per second, and so high over the ground the air holds nobody any more: the middle of the ring, where every side of it is as near, stays out of reach. */
const TIP = 1.5, TOP = 24;
/** Who stands at the well without looking in is shown it again after so many seconds. */
const PEER = 14;
const height = (u: number, v: number) => { const d = Math.abs(v - brook(u)); return SLAB + roll(u, v) * step(d, .4, 2.4) - .34 * (1 - step(d, BED * .45, BED * 1.35)); };
const point = (u: number, v: number, h = 0) => { const f = frame(u); return f.er.multiplyScalar(R).addScaledVector(f.a, v).addScaledVector(f.n, height(u, v) + h); };
/** Matrix that stands something on the meadow, y up from the ground, z along the lane. */
function stand(u: number, v: number, o: { yaw?: number; h?: number; s?: number } = {}) {
  const y = normalAt(u, v), z = frame(u).t; z.addScaledVector(y, -z.dot(y)).normalize(); const x = new V3().crossVectors(y, z), s = o.s ?? 1;
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(point(u, v, o.h ?? 0)).multiply(new THREE.Matrix4().makeRotationY(o.yaw ?? 0)).scale(new V3(s, s, s));
}
/** The place under a point. `up` decides which of the two faces is meant. */
function locate(p: THREE.Vector3, up: THREE.Vector3) {
  let u = Math.atan2(p.z, p.x); const f = frame(u), d = p.clone().addScaledVector(f.er, -R); let v = d.dot(f.a), h = d.dot(f.n);
  if (f.n.dot(up) < 0) { u += LAP; v = -v; h = -h; } return { u: mod(u, ALL), v, h: h - height(u, v) };
}

const BAND = /* glsl */ `
const float BR = ${R}., BW = ${W}., TWO_LAPS = ${ALL.toFixed(7)};
uniform sampler2D tMap; uniform vec3 uSunD; uniform vec4 uDay;   // uDay: sun leads, shadow strength, daylight where the walker is, lamps
float bphi(float u){ return u * .5 - ${K} * sin(u); }
void bframe(float u, out vec3 er, out vec3 a, out vec3 n, out vec3 t){ float p = bphi(u), c = cos(p), s = sin(p); er = vec3(cos(u), 0., sin(u)); a = er * c + vec3(0., s, 0.); n = -er * s + vec3(0., c, 0.); t = vec3(-er.z, 0., er.x); }
/** height, grass, lane, brook */
vec4 bmap(float u, float v){ return textureLod(tMap, vec2(u / TWO_LAPS, v / (2. * BW) + .5), 0.); }
vec3 bpos(float u, float v, float h){ vec3 e, a, n, t; bframe(u, e, a, n, t); return e * BR + a * v + n * (h + bmap(u, v).x); }
/** Up at a point near the band, and its signed height over the middle of the slab. */
vec3 bup(vec3 p, out float h){ float u = atan(p.z, p.x); vec3 e, a, n, t; bframe(u, e, a, n, t); h = dot(p - e * BR, n); return n; }
`;
const LIGHT = /* glsl */ `
void worldLight(vec3 wp, vec3 N, inout vec3 sun, inout vec3 amb, inout float sh){
  float h; vec3 n = bup(wp, h); float side = clamp(h * 2., -1., 1.), e = dot(n, uSunD) * side; vec3 up = n * sign(h);
  float near = 1. - smoothstep(7., 18., abs(h)), day = mix(smoothstep(-.55, .55, dot(N, uSunD)), smoothstep(-.2, .3, e), near);
  vec3 sunC = mix(vec3(1., .36, .1), vec3(1., .84, .6), smoothstep(-.02, .55, e)) * mix(2.9, 2.35, smoothstep(.3, .9, e)) * mix(1., smoothstep(-.05, .16, e), near);
  vec3 moonC = vec3(.36, .52, 1.) * .8 * mix(1., smoothstep(-.02, .2, -e), near);
  float nu = mix(dot(N, uSunD), dot(N, up), near) * .5 + .5;
  vec3 dayA = mix(vec3(.24, .22, .11), vec3(.34, .47, .72), nu), nightA = mix(vec3(.03, .045, .1), vec3(.075, .12, .3), nu);
  float dusk = exp(-e * e * 16.) * near;
  amb = mix(nightA, dayA, day) + dusk * vec3(.2, .09, .13) * nu;
  float ns = dot(N, uSunD);
  if (uDay.x > .5) { sun = sunC; amb += moonC * max(-ns, 0.); } else { sun = moonC; amb += sunC * max(ns, 0.); }
  sh = mix(1., sh, uDay.y);
}`;
const SKY = /* glsl */ `
vec3 skyBase(vec3 d){
  float e = dot(d, uSunD);
  vec3 day = mix(vec3(.98, .66, .42), vec3(.12, .35, .78), smoothstep(-.1, .42, e));
  vec3 night = mix(vec3(.17, .11, .3), vec3(.012, .022, .085), smoothstep(-.02, -.6, e));
  vec3 c = mix(night, day, smoothstep(-.34, .1, e));
  c += vec3(.55, .13, .16) * exp(-pow((e + .1) * 6.5, 2.)) * .55;
  float s = max(e, 0.), m = max(-e, 0.);
  c += vec3(1., .7, .4) * (pow(s, 7.) * .16 + pow(s, 60.) * .5) + vec3(.3, .45, .9) * (pow(m, 14.) * .09 + pow(m, 120.) * .35);
  return c;
}
float starLayer(vec3 d, float k, float rare){ vec3 q = d * k, i = floor(q), f = fract(q) - .5; float r = hash12(i.xy + i.z * 17.3); if (r < rare) return 0.; vec3 o = vec3(hash12(i.yz + 3.1), hash12(i.zx + 7.7), hash12(i.xy + 1.9)) - .5; float l = length(f - o * .5); return smoothstep(.11, .0, l) * (.4 + .6 * hash12(i.zy)) * (.75 + .25 * sin(uTime * 2.5 + r * 900.)); }
vec3 skyColor(vec3 d){
  vec3 c = skyBase(d); float e = dot(d, uSunD), nt = smoothstep(.02, -.34, e);
  if (nt > 0.) {
    float way = exp(-pow(dot(d, normalize(vec3(.75, .42, -.5))) * 3.6, 2.)); float cl = fbm3(d * .9 + .2);
    c += nt * (vec3(.2, .2, .42) * way * smoothstep(.38, .75, cl) * .55 + vec3(.9, .94, 1.) * (starLayer(d, 60., .955 - way * .03) * 1.7 + starLayer(d, 125., .93 - way * .07) * .75));
  }
  // moon: a disc with seas, exactly opposite the sun
  { float m = -e; float r = acos(clamp(m, -1., 1.)); vec3 x = normalize(cross(uSunD, vec3(1., 0., 0.))); vec2 q = vec2(dot(d, x), d.x) / .062; if (r < .062) { float g = texture(uNoise, vec3(q * .16 + .3, .4)).r; float dk = smoothstep(.42, .62, g); c = mix(vec3(1.5, 1.55, 1.7), vec3(.72, .8, 1.02), dk) * (1. - .35 * dot(q, q)) * 1.25; } }
  c += vec3(1., .86, .6) * smoothstep(.0018, .0012, 1. - e) * 9.;
  // a girdle of cloud where day meets night: gold above, slate below
  float bank = exp(-pow((e + .02) * 3.1, 2.));
  if (bank > .02) {
    vec3 q = d * vec3(1.5, 1.5, 1.5) + vec3(uTime * .0011, 0., 0.); float w = texture(uNoise, q * .35).r; float n = texture(uNoise, q * .55 + w * .16).r * .56 + texture(uNoise, q * 1.7 + .3).g * .34 + texture(uNoise, q * 4.6).r * .16;
    float cov = smoothstep(.62 - bank * .2, .74 - bank * .13, n); vec3 q2 = q + uSunD * .05; float n2 = texture(uNoise, q2 * .55 + w * .16).r * .56 + texture(uNoise, q2 * 1.7 + .3).g * .34 + texture(uNoise, q2 * 4.6).r * .16;
    float lit = sat(.5 + (n - n2) * 5.5); float dy = smoothstep(-.3, .16, e);
    vec3 hi = mix(vec3(.34, .4, .72), mix(vec3(1.35, .62, .4), vec3(1.25, 1.12, .98), smoothstep(-.02, .3, e)), dy), lo = mix(vec3(.05, .07, .2), mix(vec3(.4, .2, .42), vec3(.55, .58, .78), smoothstep(-.02, .35, e)), dy);
    c = mix(c, mix(lo, hi, lit), cov * bank * .96);
  }
  return c;
}`;

/** Paint pattern 1 is thatch, 2 is hay: combed strands that run down the slope of whatever they cover. */
export const STRAW = /* glsl */ `if (vMat.w > .5) { float a = vMat.w < 1.5 ? vP.x * 7. : atan(vP.z, vP.x) * 9., y = vP.y; float st = texture(uNoise, vec3(a * .9, y * .22, .3)).b, sm = texture(uNoise, vec3(a * 2.3, y * .5, .7)).b, br = texture(uNoise, vP * .35).r; float lay = fract(y * 1.6 + st * .35); s.albedo *= (.5 + st * .75 + sm * .4) * (.72 + .4 * smoothstep(0., .35, lay)) * (.8 + br * .4); }`;
/** Thatched cottage, door toward +z. */
export function cottage(g: Geo, glow: number, o: { wall?: string; door?: string } = {}) {
  const w = 5.4, d = 4, hw = w / 2, hd = d / 2, wall = o.wall ?? '#e6d8bb', beam = '#5d4433', pane = glow ? '#ffb35c' : '#5d7f9c';
  g.with({ color: '#9a8f86', vary: .1 }, () => g.box(w + .2, 1.25, d + .2, 0, -.85, 0, .06));
  g.with({ color: wall }, () => { g.box(w, 2.3, d, 0, .3, 0, .05); for (const s of [-1, 1]) g.at(s * (hw - .09), 2.55, 0, () => g.extrude([[-hd, 0], [hd, 0], [0, 1.95]], .18), Math.PI / 2); });
  g.with({ color: beam, collide: false }, () => { for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(.17, 2.3, .17, x * (hw - .04), .32, z * (hd - .04), .02); for (const z of [-1, 1]) { g.box(w, .16, .12, 0, 2.45, z * hd, .02); g.box(w, .12, .1, 0, 1.45, z * hd, .02); } for (const s of [-1, 1]) for (const x of [.62, 1.35]) g.at(s * x * 1.5, .4, hd, () => g.box(.1, 1.05, .08, 0, 0, 0, .01)); });
  // thatch: a thick rounded hood with a combed ridge
  const o1: [number, number][] = [], o2: [number, number][] = []; for (let i = 0; i <= 12; i++) { const t = i / 12 * 2 - 1, y = 2.42 + 2.45 * (1 - Math.pow(Math.abs(t), 1.25)); o1.push([t * (hd + .62), y + .42 * (1 - Math.abs(t) * .3)]); o2.push([t * (hd + .5), y - .02]); }
  g.with({ color: '#b28d55', rough: 1, vary: .06, pattern: 1, collide: false }, () => { g.at(0, 0, 0, () => g.extrude([...o1, ...o2.reverse()], w + 1.05, { smooth: .5 }), Math.PI / 2); g.with({ color: '#8d6a38' }, () => { g.at(0, 5.12, 0, () => g.tube([-1, -.5, 0, .5, 1].map((x) => new V3(x * (hw + .5), Math.abs(x) * .16, 0)), .2, 8)); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) g.at((i - 4) * .68, 4.98, s * .42, () => g.box(.07, .07, .85, 0, 0, 0, .01), 0, 1, s * .72); }); });
  g.with({ color: '#a4705a', vary: .12 }, () => { g.box(.75, 5.9, .7, -hw + .95, .2, -.5, .04); g.with({ color: '#7d5546' }, () => g.box(.92, .16, .86, -hw + .95, 5.85, -.5, .03)); g.with({ color: '#c98058' }, () => g.cyl(.17, .45, -hw + .95, 6, -.5, 10)); });
  g.with({ color: o.door ?? '#3f6b62', collide: false }, () => { g.at(0, .3, hd + .02, () => { g.extrude([[-.48, 0], [.48, 0], ...arc(0, 1.5, .48, 0, Math.PI, 8)], .12); g.with({ color: beam }, () => { for (let i = -1; i < 2; i++) g.box(.02, 1.6, .02, i * .24, .1, .06, .004); }); g.with({ color: '#d9b36a', rough: .3 }, () => g.sphere(.045, .3, .95, .1, 8)); }); });
  g.with({ color: '#b8ab9a' }, () => { g.box(1.5, .22, .8, 0, .02, hd + .4, .04); g.box(1.2, .2, .4, 0, .2, hd + .2, .03); });
  for (const [x, z, r] of [[-1.65, hd, 0], [1.65, hd, 0], [-1.3, -hd, Math.PI], [1.3, -hd, Math.PI], [hw, 0, Math.PI / 2], [-hw, .8, -Math.PI / 2]]) g.at(x, 1.05, z, () => { windowBay(g, .8, 1, { glow, pane, frame: '#f0e6d0', arched: false, shutters: Math.abs(z) > 1 && r === 0 ? o.door ?? '#3f6b62' : undefined }); g.with({ color: '#7b5638', collide: false }, () => g.box(.95, .2, .24, 0, -.38, .2, .02)); for (let i = 0; i < 9; i++) g.with({ color: g.rnd.pick(['#e8536a', '#f7c948', '#f2f0ea', '#8a6fd1']), collide: false, vary: .1 }, () => g.sphere(.055 + g.rnd() * .03, (i - 4) * .1, -.13 + g.rnd() * .09, .2 + (g.rnd() - .5) * .14, 6)); }, r);
}

export function windmill(g: Geo) {
  g.with({ color: '#a89c90', vary: .1 }, () => g.lathe([[2.75, -.9], [2.75, .1], [2.6, .5]], 28));
  g.with({ color: '#e9dec6' }, () => g.lathe([[2.5, .4], [2.3, 2.6], [1.75, 8.2], [1.72, 8.4]], 28));
  g.with({ color: '#7b5638', collide: false }, () => { g.lathe([[2.4, 3], [3.35, 3.05], [3.4, 3.2], [2.3, 3.2]], 28); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; g.at(cos(a) * 3.25, 3.2, sin(a) * 3.25, () => g.box(.08, .85, .08, 0, 0, 0, .01)); if (i % 2) g.tube([new V3(cos(a) * 2.42, 1.9, sin(a) * 2.42), new V3(cos(a) * 3.2, 3.05, sin(a) * 3.2)], .06, 5); } g.lathe([[3.2, 4], [3.32, 4], [3.32, 4.09], [3.2, 4.09], [3.2, 4]], 28); });
  g.with({ color: '#a8492f', collide: false, rough: .7 }, () => g.lathe([[2.05, 8.3], [2.1, 8.5], [1.95, 9.1], [1.45, 9.9], [.7, 10.45], [0, 10.6]], 28)); g.with({ color: '#d9b36a', rough: .35, collide: false }, () => g.sphere(.16, 0, 10.75, 0, 10));
  for (const [y, r, a] of [[1, 2.46, 0], [4.8, 2.08, 0], [6.6, 1.9, .9], [4.8, 2.08, 2.2], [6.6, 1.9, 3.7], [1, 2.46, 2.4], [1, 2.46, -2.4]]) g.at(sin(a) * r, y, cos(a) * r, () => windowBay(g, .62, 1.15, { glow: 0, pane: '#54748f', frame: '#7b5638' }), a, 1, -.09);
  g.with({ color: '#7b5638', collide: false }, () => g.at(0, 9.05, 1.7, () => g.lathe([[.22, 0], [.22, .9], [.32, .95], [.32, 1.15], [0, 1.2]], 12), 0, 1, Math.PI / 2));
}
/** Four lattice sails in the xy plane, turning about z. */
export function sails(g: Geo) {
  g.paint({ color: '#7b5638', collide: false });
  for (let i = 0; i < 4; i++) g.at(0, 0, 0, () => { g.box(.15, 5.9, .12, 0, .1, 0, .02); for (let j = 0; j < 12; j++) g.box(1.3, .05, .05, .55, 1.1 + j * .42, 0, .008); for (const x of [.55, 1.18]) g.box(.05, 4.85, .05, x, 1, 0, .008); g.with({ color: '#f3e8d0', flex: 0 }, () => g.box(.98, 4.4, .02, .62, 1.25, -.045, .005)); }, 0, 1, 0, i * Math.PI / 2 + .3);
}
/** Dandle: a grazing creature with a dandelion clock for a fleece. Our own animal; it lets a few seeds go when you come near. */
export function dandle(g: Geo) {
  g.paint({ color: '#6d5a4a', rough: .9, collide: false, vary: .04 }); g.sphere(.27, 0, .62, 0, 14, .85);
  for (const [x, z] of [[-.13, -.16], [.13, -.16], [-.13, .16], [.13, .16]]) g.at(x, 0, z, () => g.lathe([[.045, 0], [.05, .05], [.028, .1], [.035, .5]], 7));
  g.with({ color: '#3a2f38' }, () => { g.at(0, .6, .36, () => g.sphere(.115, 0, 0, 0, 12, 1.15), 0, 1, .5); for (const s of [-1, 1]) g.at(s * .1, .72, .33, () => g.lathe([[0, 0], [.03, .03], [.036, .12], [0, .2]], 6), 0, 1, .2, -s * 1.1); }); g.with({ color: '#fff4d8', glow: .3 }, () => { for (const s of [-1, 1]) g.sphere(.017, s * .055, .66, .455, 6); });
  g.with({ color: '#efe6d8', rough: 1, flex: .35 }, () => g.sphere(.345, 0, .66, -.03, 16));
  const n = 210, P: number[] = [], N: number[] = [], I: number[] = [], F: number[] = [], c = new V3(0, .66, -.03);
  for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 2, a = i * 2.39996, q = Math.sqrt(1 - y * y), d = new V3(cos(a) * q, y, sin(a) * q); if (d.z > .72 && d.y < .5) continue; const L = .3 + g.rnd() * .035, e = c.clone().addScaledVector(d, .2), f = c.clone().addScaledVector(d, L + .13); const s = new V3().crossVectors(d, Math.abs(d.y) > .9 ? new V3(1, 0, 0) : new V3(0, 1, 0)).normalize(), r = new V3().crossVectors(d, s);
    const put = (p: THREE.Vector3, k: number) => { P.push(p.x, p.y, p.z); N.push(d.x, d.y, d.z); F.push(k); return P.length / 3 - 1; }; const a0 = put(e.clone().addScaledVector(s, .005), 0), a1 = put(e.clone().addScaledVector(s, -.005), 0), b = put(f, 1); I.push(a0, a1, b);
    for (let k = 0; k < 6; k++) { const w = k / 6 * TAU, x = s.clone().multiplyScalar(cos(w)).addScaledVector(r, sin(w)), w2 = w + .42, x2 = s.clone().multiplyScalar(cos(w2)).addScaledVector(r, sin(w2)); I.push(b, put(f.clone().addScaledVector(x, .088).addScaledVector(d, .05), 1), put(f.clone().addScaledVector(x2, .088).addScaledVector(d, .05), 1)); } }
  g.with({ color: '#fff8ea', rough: .8, vary: .03 }, () => g.mesh(P, N, I, { flex: F }));
}

export function meadowWorld(game: Game): World {
  const pi = Math.PI, r = rng(55);
  // ---- where things stand, in laps of pi; 0 is noon, 2 pi is midnight ------------------------------------
  const WELL = { u: 0, v: 3.1 }, TWIN = { u: .13 * pi, v: -5.4 }, MILL = { u: .72 * pi, v: -5.4 };   // room to walk behind everything that stands near the fence
  const homes = [{ u: .27 * pi, v: -5.6, yaw: 1.38, glow: 0, door: '#a8492f' }, { u: 1.3 * pi, v: -5.7, yaw: 1.66, glow: 2.6, door: '#38577f' }, { u: 1.5 * pi, v: -5.6, yaw: 1.46, glow: 2.6, door: '#6b3a52' }, { u: 1.71 * pi, v: -5.7, yaw: 1.64, glow: 2.6, door: '#3f6b62' }, { u: 3.27 * pi, v: -5.7, yaw: 1.52, glow: .5, door: '#3f6b62' }];
  const clearings = [...homes.map((h) => ({ ...h, r: 3.7 })), { ...WELL, r: 2.7 }, { u: LAP, v: -WELL.v, r: 2.7 }, { ...TWIN, r: .9 }, { u: TWIN.u + LAP, v: -TWIN.v, r: .9 }, { ...MILL, r: 3 }];
  const clear = (u: number, v: number, pad = 0) => clearings.every((c) => Math.hypot(wrapU(u - c.u) * R, v - c.v) > c.r + pad) && Math.abs(v - brook(u)) > 1.7 + pad * .5 && Math.abs(v - lane(u)) > 1.1 + pad;

  // the map every shader reads: height, grass, lane, brook
  const MU = 2048, MV = 96, map = new Uint16Array(MU * MV * 4), half = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < MV; j++) for (let i = 0; i < MU; i++) { const u = (i + .5) / MU * ALL, v = ((j + .5) / MV * 2 - 1) * W, k = (j * MU + i) * 4, la = 1 - step(Math.abs(v - lane(u)), .55, 1.15), br = 1 - step(Math.abs(v - brook(u)), BED * .62, BED * 1.5); let bare = 0; for (const c of clearings) bare = Math.max(bare, 1 - step(Math.hypot(wrapU(u - c.u) * R, v - c.v), c.r * .82, c.r * 1.08)); map.set([half(height(u, v)), half((1 - la) * (1 - step(br, .15, .7)) * (1 - bare)), half(Math.max(la, bare * .55)), half(br)], k); }
  const tMap = new THREE.DataTexture(map, MU, MV, THREE.RGBAFormat, THREE.HalfFloatType); tMap.wrapS = THREE.RepeatWrapping; tMap.minFilter = tMap.magFilter = THREE.LinearFilter; tMap.needsUpdate = true;
  const uDay = { value: new THREE.Vector4(1, 1, 1, 0) }, ws: WorldShader = { common: BAND, light: LIGHT, sky: SKY, uniforms: { tMap: { value: tMap }, uSunD: { value: SUN }, uDay } };
  const scene = new THREE.Scene(), solid = inkMaterial(ws, { surface: STRAW }), leaf = leafMaterial(ws), foliage = inkMaterial(ws, { crown: true, translucency: .25, surface: 'float ang = atan(vP.z, vP.x); float fa = texture(uNoise, vec3(ang * 1.1, vP.y * .55, .2)).b, fb = texture(uNoise, vec3(ang * 2.9, vP.y * 1.5, .6)).b; s.albedo *= .35 + fa * .8 + fb * .7; s.N = normalize(s.N + (vec3(fa, fb, texture(uNoise, vP * 1.9).b) - .5) * 1.1);' });
  const barkNear = inkMaterial(ws, { castShadow: false, grain: 1.5 }), /* The leaves of a crown up close, or those for further off, which take their place over the last few metres before `swap`. The one crown grows out of the other while that one draws in, and each only comes and goes inside the other: if they faded where they stand the sky would shine through the tree. How far off is measured as Cells does it. */
    leaves = (swap: number, radius: number, c: THREE.Vector3, close: boolean) => leafMaterial(ws, { castShadow: false, common: 'VARY float vClose;\n', vertex: `${SWAY} vClose = smoothstep(${(swap + BLEND).toFixed(2)}, ${(swap - BLEND).toFixed(2)}, distance((M * vec4(${c.toArray().map((x) => x.toFixed(2))}, 1.)).xyz, uEye) - ${(radius * 1.25).toFixed(2)} * length(M[1].xyz)); { vec3 heart = vec3(${c.toArray().map((x) => x.toFixed(2))}); p = heart + (p - heart) * mix(.64, 1., ${close ? 'vClose' : '1. - vClose'}); }`, left: close ? 'min(1., vClose * 4.)' : 'min(1., 4. - vClose * 4.)' });
  const add = (g: Geo, m: THREE.Material = solid) => { const o = new THREE.Mesh(g.build(), m); o.frustumCulled = false; scene.add(o); return o; };
  const lamps: Lamp[] = [], warm = (u: number, v: number, h: number, rad = 8, k = 2.4) => lamps.push({ p: point(u, v, h), r: rad, c: new THREE.Color('#ff9440').multiplyScalar(k), flicker: .15 });
  const col = new Geo(1); const cells: Cells[] = [];
  const grown = (parts: ConstructorParameters<typeof Cells>[0], at: THREE.Matrix4[], radius: number, centre = new V3()) => { const c = new Cells(parts, at, radius, centre).addTo(scene); cells.push(c); return c; };

  /** Over so many metres to both sides of it, one crown takes the place of the other. */
  const BLEND = 2.2;
  /** Trees in three parts: every leaf when close, folded leaves further off, and only the folded ones throw shadows. */
  const crowns3 = (o: TreeOpts, at: THREE.Matrix4[], radius: number, centre: THREE.Vector3, swap: number, near: [number, number], far: [number, number], extra?: (l: Geo) => void) => {
    const w = new Geo(1), l = new Geo(2), w2 = new Geo(1), l2 = new Geo(2); tree(w, l, { ...o, density: near[0], leafSize: near[1] }); tree(w2, l2, { ...o, density: far[0], leafSize: far[1], lite: true }); extra?.(l); extra?.(l2); const lite = l2.build(), bare = w2.build();
    const c = grown([{ geometry: w.build(), material: barkNear, maxDist: swap }, { geometry: l.build(), material: leaves(swap, radius, centre, true), maxDist: swap + BLEND }, { geometry: bare, material: barkNear, minDist: swap }, { geometry: lite, material: leaves(swap, radius, centre, false), minDist: swap - BLEND }, { geometry: bare, material: solid, maxDist: 105 }, { geometry: lite, material: leaf, maxDist: 105 }], at, radius, centre); for (const m of c.meshes.slice(4)) m.layers.set(1); return { w, l };
  };
  // ---- the ground: one sheet of 4 pi, one rim of 4 pi --------------------------------------------------------
  const wellC = frame(0).er.multiplyScalar(R).addScaledVector(frame(0).a, WELL.v);
  const NU = 860, NV = 40, gp: number[] = [], gn: number[] = [], gi: number[] = [], gm: number[] = [], gc: number[] = [];
  const nrm = (u: number, v: number) => { const e = .06, a = point(u - e / R, v), b = point(u + e / R, v), c = point(u, v - e), d = point(u, v + e); return d.sub(c).cross(b.sub(a)).negate().normalize(); };
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = i / NU * ALL, v = (j / NV * 2 - 1) * W, p = point(u, v), n = nrm(u, v); if (n.dot(normalAt(u, v)) < 0) n.negate(); gp.push(p.x, p.y, p.z); gn.push(n.x, n.y, n.z); gm.push(1, 0, 0, 0); gc.push(1, 1, 1); if (i < NU && j < NV) { const a = i * (NV + 1) + j, b = a + NV + 1; gi.push(a, b, a + 1, a + 1, b, b + 1); } }
  const geoOf = (p: number[], n: number[], c: number[], m: number[], i: number[]) => { const g = new THREE.BufferGeometry(); for (const [k, d, s] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['aMat', m, 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(d), s)); g.setIndex(i); return g; };
  const HOLE = `{ vec3 q = vW - vec3(${wellC.toArray().map((x) => x.toFixed(4))}); vec3 ax = q - uSunD * dot(q, uSunD); if (dot(ax, ax) < ${(BORE * BORE).toFixed(2)} && abs(dot(q, uSunD)) < 6.) discard; }`;
  const ground = new THREE.Mesh(geoOf(gp, gn, gc, gm, gi), inkMaterial(ws, {
    solid: true, castShadow: false, side: THREE.DoubleSide, grain: 0, hatch: .5, common: 'VARY vec2 vUV;',
    // engraving and stains are glued to the lane, not to the room, so they run on through the turn
    vertex: `{ int k = gl_VertexID; float u = float(k / ${NV + 1}) / ${NU}. * TWO_LAPS, v = (float(k % ${NV + 1}) / ${NV}. * 2. - 1.) * BW; vUV = vec2(u, v); vP = vec3(v, bmap(u, v).x, u * 36.1151); vPN = vec3(0., 1., 0.); }`,
    surface: `${HOLE} vec4 m = texture(tMap, vec2(vUV.x / TWO_LAPS, vUV.y / (2. * BW) + .5)); float h; vec3 up = bup(vW, h) * sign(h); float e = dot(up, uSunD);
      float n1 = texture(uNoise, vP * .021).r, n2 = texture(uNoise, vP * .13).r, n3 = texture(uNoise, vP * 1.3).b, n4 = texture(uNoise, vP * 3.1).b;
      vec3 day = mix(vec3(.115, .2, .035), vec3(.27, .33, .07), smoothstep(.36, .66, n1 * .6 + n2 * .4)), ngt = mix(vec3(.05, .13, .12), vec3(.09, .2, .17), n2); vec3 gr = mix(ngt, day, smoothstep(-.3, .25, e)) * (.62 + n3 * .5 + n4 * .35);
      gr = mix(gr, vec3(.34, .3, .1), smoothstep(.55, .75, n2) * .35 * step(0., e));
      vec3 earth = mix(vec3(.3, .19, .1), vec3(.44, .31, .18), n2) * (.72 + n3 * .55); float peb = smoothstep(.62, .7, texture(uNoise, vP * vec3(.9, 1., .9)).g); earth = mix(earth, vec3(.46, .42, .37), peb * .5);
      float la = smoothstep(.38, .62, m.b + (n3 - .5) * .5 + (n2 - .5) * .3); earth = mix(vec3(.17, .19, .25) * (luma(earth) * 2.4 + .2), earth, smoothstep(-.35, .2, e)); s.albedo = mix(gr, earth, la); s.N = normalize(s.N + (vec3(n3, n4, texture(uNoise, vP * 1.3 + .4).b) - .5) * .5 * (1. - la * .5));
      float wet = smoothstep(.1, .8, m.a); s.albedo = mix(s.albedo, vec3(.24, .2, .14) * (.6 + peb), wet); s.rough = mix(1., .35, wet); s.hatch *= .55;`,
  })); ground.frustumCulled = false; scene.add(ground);
  { // a coarse sheet through the middle of the slab throws the shadow of the whole band
    const s = new Geo(2); for (let i = 0; i < 300; i++) for (let j = 0; j < 6; j++) { const q = [[0, 0], [1, 0], [1, 1], [0, 1]].flatMap(([a, b]) => { const u = (i + a) / 300 * LAP, f = frame(u); return f.er.multiplyScalar(R).addScaledVector(f.a, ((j + b) / 3 - 1) * W).toArray(); }); s.mesh(q, [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3]); }
    const m = add(s, inkMaterial(ws, { solid: true, surface: HOLE })); m.layers.set(1); }
  const tri: number[] = []; { const CU = 720, CV = 26, q = (i: number, j: number) => point(i / CU * ALL, (j / CV * 2 - 1) * W); let a = Array.from({ length: CV + 1 }, (_, j) => q(0, j)); for (let i = 1; i <= CU; i++) { const b = Array.from({ length: CV + 1 }, (_, j) => q(i, j)); for (let j = 0; j < CV; j++) for (const p of [a[j], b[j], a[j + 1], a[j + 1], b[j], b[j + 1]]) tri.push(p.x, p.y, p.z); a = b; } }
  { // the rim: sod, roots and rock, one strip that runs twice round
    const p: number[] = [], n: number[] = [], c: number[] = [], m: number[] = [], ix: number[] = [], S = 8, sod = new THREE.Color('#5b6b2c'), clay = new THREE.Color('#8b5f3c'), rockC = new THREE.Color('#8f8378'), q = new THREE.Color();
    for (let i = 0; i <= NU; i++) { const u = i / NU * ALL, f = frame(u), h0 = height(u, W), h1 = height(u + LAP, -W), o = f.er.clone().multiplyScalar(R).addScaledVector(f.a, W); for (let j = 0; j <= S; j++) { const t = j / S, bulge = Math.pow(sin(t * pi), .7) * (.34 + .16 * sin(u * 37.5 + t * 5) * sin(u * 11.5) + .1 * sin(u * 83.5 + t * 9)), x = o.clone().addScaledVector(f.n, h0 + (-h1 - h0) * t).addScaledVector(f.a, bulge); p.push(x.x, x.y, x.z); const nn = f.a.clone().addScaledVector(f.n, cos(t * pi) * .7).normalize(); n.push(nn.x, nn.y, nn.z); const e = Math.min(t, 1 - t) * 2; q.copy(sod).lerp(clay, step(e, .12, .3)).lerp(rockC, step(e, .55, .8)); c.push(q.r, q.g, q.b); m.push(1, 0, 0, 0); if (i < NU && j < S) { const a = i * (S + 1) + j, b = a + S + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } } }
    const g = geoOf(p, n, c, m, ix); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, inkMaterial(ws, { side: THREE.DoubleSide, solid: true, grain: 1.7, castShadow: false })));
  }

  // ---- grass: a dense patch that follows the walker, tufts everywhere else ------------------------------------
  const PATCH = ALL * R / 12, uPatch = { value: new THREE.Vector4(0, PATCH, 0, 0) };
  const blades = (rows: number, w: number, cols: number, across: number, near: boolean) => {
    const p: number[] = [], n: number[] = [], c: number[] = [], m: number[] = [], ix: number[] = [], lean = near ? [0] : [0, 1.9]; lean.forEach((a, k) => { const b = p.length / 3; for (let i = 0; i <= rows; i++) { const t = i / rows, ww = w * (1 - t * t * .96); for (const s of i < rows ? [-1, 1] : [0]) { p.push(s * ww, t, a); n.push(0, 1, 0); c.push(1, 1, 1); m.push(.75, 0, t, k); } if (i < rows - 1) ix.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2); else if (i < rows) ix.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2); } });
    const g = new THREE.InstancedBufferGeometry(); g.copy(geoOf(p, n, c, m, ix) as THREE.InstancedBufferGeometry); g.instanceCount = cols * across;
    const len = near ? 'uPatch.y' : `(TWO_LAPS * BR)`; const mesh = new THREE.Mesh(g, inkMaterial(ws, { side: THREE.DoubleSide, solid: true, castShadow: false, hatch: .12, grain: 0, translucency: .6, common: 'uniform vec4 uPatch;', uniforms: { uPatch },
      vertex: `{ float id = float(gl_InstanceID); vec2 c = vec2(mod(id, ${cols}.), floor(id / ${cols}.)); float r1 = hash12(c + .5), r2 = hash12(c + 37.7), r3 = hash12(c * 1.7 + 11.3), r4 = hash12(c * 2.3 + 71.1);
        float s = (c.x + r1) / ${cols}. * ${len}, v = ((c.y + r2) / ${across}. * 2. - 1.) * (BW - .25); float all = TWO_LAPS * BR; ${near ? 's += uPatch.y * floor((uPatch.x - s) / uPatch.y + .5);' : ''}
        float ds = abs(mod(s - uPatch.x + all * .5, all) - all * .5), u = s / BR; vec4 m = bmap(u, v); float k = smoothstep(.25, .8, m.g + (r3 - .5) * .3) * ${near ? 'smoothstep(uPatch.y * .5, uPatch.y * .36, ds)' : 'smoothstep(uPatch.y * .33, uPatch.y * .47, ds)'};
        float tall = texture(uNoise, vec3(v * .06, s * .045, .3)).r; float H = (${near ? '.13 + .26 * r3' : '.2 + .3 * r3'}) * (.45 + 1.35 * smoothstep(.3, .7, tall)) * k; vec3 e, a, n, t; bframe(u, e, a, n, t); vec3 root = e * BR + a * v + n * (m.x - .02); float by = .25 + .75 * smoothstep(1., 4.2, distance(root, uEye)); H *= by;
        float yaw = r4 * 6.283 + p.z, tt = p.y; vec3 x = a * cos(yaw) + t * sin(yaw), z = -a * sin(yaw) + t * cos(yaw);
        float gust = texture(uNoise, vec3(v * .035 + uTime * .035, s * .022 - uTime * .05, uTime * .012)).r; vec3 bend = z * (.18 + r1 * .4) + (t * .8 + a * .5) * (.14 + smoothstep(.3, .76, gust) * .46 + .08 * sin(uTime * 3.1 + r2 * 9. + s));
        vec3 fd = root - (uFocus - n * .9); float fl = length(fd); bend += (fd - n * dot(fd, n)) / max(fl, .05) * smoothstep(.75, .1, fl) * 1.9;
        p = root + x * p.x * by * (.35 + .65 * k) * step(.02, k) + n * tt * H * (1. - .28 * min(dot(bend, bend), 2.) * tt) + bend * H * tt * tt; nrm = normalize(n * .9 + bend * .25 + x * sign(position.x) * .3 + z * .2);
        float el = dot(n, uSunD); vec3 lo = mix(vec3(.04, .115, .105), vec3(.125, .215, .036), smoothstep(-.3, .25, el)), hi = mix(vec3(.12, .3, .27), mix(vec3(.36, .4, .07), vec3(.62, .52, .19), smoothstep(.45, .75, tall + r4 * .2)), smoothstep(-.3, .25, el)); vCol = mix(lo, hi, tt * tt * .85 + .08) * (.8 + r2 * .4); vP = vec3(v, tt * H, s); }`, surface: 's.N = normalize(vN);' }));
    mesh.frustumCulled = false; scene.add(mesh); return mesh;
  };
  const lawn = blades(3, .022, 370, 200, true).geometry as THREE.InstancedBufferGeometry; blades(2, .038, 860, 33, false);

  // ---- landmarks ------------------------------------------------------------------------------------------------
  const g = new Geo(31); g.paint({ color: '#cbb89a' });
  /** Stamp one shape at several places, solid included. */
  const stamp = (q: Geo, at: THREE.Matrix4[], radius: number, centre = new V3(0, radius * .6, 0)) => { grown([{ geometry: q.build(), material: solid }], at, radius, centre); const v = new V3(); for (const m of at) for (let i = 0; i < q.cpos.length; i += 3) { v.fromArray(q.cpos, i).applyMatrix4(m); col.cpos.push(v.x, v.y, v.z); } };
  for (const h of homes) { const q = new Geo(30); cottage(q, h.glow, { door: h.door }); stamp(q, [stand(h.u, h.v, { yaw: h.yaw })], 5); if (h.glow > 1) { const f = stand(h.u, h.v, { yaw: h.yaw }), p = new V3(0, 1.8, 3.4).applyMatrix4(f), q = new V3(0, 1.8, -3.2).applyMatrix4(f); for (const x of [p, q]) lamps.push({ p: x, r: 8, c: new THREE.Color('#ff9440').multiplyScalar(2.6), flicker: .1 }); } }
  g.mat4(stand(MILL.u, MILL.v, { yaw: 2.2 }), () => windmill(g)); const sg = new Geo(32); sails(sg); const sail = add(sg), hub = stand(MILL.u, MILL.v, { yaw: 2.2 }).multiply(new THREE.Matrix4().makeTranslation(0, 9.05, 2.75));
  // the shaft of the well leans at the sun, so one mouth holds the moon and the other the sun. The stairs at noon face the lane; at midnight the lane runs right up to them
  const mouth = (u: number, v: number, yaw: number, steps: number): Mouth => { const m = stand(u, v), e = m.elements, up = new V3(e[4], e[5], e[6]), out = SUN.clone().multiplyScalar(u ? -1 : 1); return { base: new THREE.Matrix4().makeTranslation(out.addScaledVector(up, -out.dot(up)).multiplyScalar(.45 / Math.abs(SUN.dot(up)))).multiply(m).multiply(new THREE.Matrix4().makeRotationY(yaw)), steps }; };
  const well = new Well(scene, ws, wellC, SUN, [mouth(WELL.u, WELL.v, 0, -pi / 2), mouth(LAP, -WELL.v, pi, 0)], solid, leaf, game.pipe.passUniforms.tDepth); well.collide(col);
  // twin tree: the roots of the day tree are the branches of the night tree
  const nightP: THREE.Vector3[] = [], dayP: THREE.Vector3[] = [];
  for (const [u, v, leafs] of [[TWIN.u, TWIN.v, ['#6f8f35', '#93a83f', '#c2b84a', '#557a30']], [TWIN.u + LAP, -TWIN.v, ['#3f6f7d', '#5b93a0', '#2f5568', '#8fc0c4']]] as const) { const m = stand(u, v, { h: -.3 }), { l } = crowns3({ h: 12.5, r: .62, seed: 23, depth: 4, spread: .72, gnarl: .36, bark: '#6a5140', leaf: [...leafs] }, [m], 9, new V3(0, 7, 0), 10, [3, .2], [2.4, .4]); col.mat4(m, () => col.hullCyl(.75, 4, 0, 8)); for (let i = 0; i < 90; i++) (u > LAP ? nightP : dayP).push(new V3().fromArray(l.pos, (r() * l.pos.length / 3 | 0) * 3).applyMatrix4(m)); }
  const fruit = (at: THREE.Vector3[]) => { const f = new Geo(44); f.paint({ color: '#ffffff', vary: 0, collide: false }); for (const p of at) f.sphere(.085 + r() * .05, p.x, p.y, p.z, 8, 1.25); const m = glowMaterial(ws, '#ffd68a', 4); add(f, m); return m.uniforms.uTint.value as THREE.Color; }; fruit(nightP); const unripe = fruit(dayP);   // by day they hang there dark, until the place is finished lamps.push({ p: point(TWIN.u + LAP, -TWIN.v, 5), r: 10, c: new THREE.Color('#ffcf80').multiplyScalar(3) });
  // two footbridges, wherever lane and brook cross
  const crossings: number[] = []; for (let i = 0; i < 4000; i++) { const a = i / 4000 * ALL, b = (i + 1) / 4000 * ALL; if ((lane(a) - brook(a)) * (lane(b) - brook(b)) < 0) crossings.push(a); }
  for (const u of crossings) { const e = .01, yaw = Math.atan2(lane(u + e) - lane(u - e), 2 * e * R); g.mat4(stand(u, lane(u), { yaw, h: SLAB - height(u, lane(u)) }), () => { const L = 7, n = 20; for (let i = 0; i < n; i++) { const t = (i + .5) / n * 2 - 1; g.with({ color: '#a37a52', vary: .14, collide: false }, () => g.at(0, .42 * (1 - t * t) + .02, t * L / 2, () => g.box(1.9, .08, L / n - .04, 0, 0, 0, .015), 0, 1, t * .24)); } const top = (x: number, z: number) => [x, .5 * (1 - (2 * z / L) ** 2) + .09, z]; for (let i = 0; i < 8; i++) { const a = i / 8 * L - L / 2, b = (i + 1) / 8 * L - L / 2; g.hullQuad(top(-.95, a), top(-.95, b), top(.95, b), top(.95, a)); } g.with({ color: '#7b5638', collide: false }, () => { for (const s of [-1, 1]) { g.tube(Array.from({ length: 9 }, (_, i) => { const z = i / 8 * L - L / 2; return new V3(s * .95, .5 * (1 - (2 * z / L) ** 2) + .85, z); }), .045, 6); for (let i = 0; i < 5; i++) { const z = (i / 4 - .5) * L * .94; g.box(.09, .95, .09, s * .95, .42 * (1 - (2 * z / L) ** 2) - .05, z, .015); } } }); }); }
  // village things: lanterns on the night lane, benches, hay
  for (let i = 0; i < 14; i++) { const u = (1.12 + i * .13) * pi, v = lane(u) + (i % 2 ? 1.5 : -1.5); if (Math.abs(v - brook(u)) < 1.5 || Math.abs(v) > W - 1.3) continue; g.mat4(stand(u, v), () => lantern(g, { post: 2.1, s: 1.25, glow: 8 })); warm(u, v, 2.3, 8, 2.2); }
  for (const [u, v, y] of [[.06, -3.6, 1.6], [.98, 0, 0], [2.04, -5.6, .4], [2.96, 1, 0]]) g.mat4(stand(u * pi, v, { yaw: y }), () => g.with({ color: '#a37a52' }, () => bench(g, 1.7)));
  { const q = new Geo(36), at: THREE.Matrix4[] = []; for (let i = 0; i < 12; i++) { const u = (.84 + r() * .32) * pi, v = (r() - .5) * 15; if (clear(u, v, .7)) at.push(stand(u, v, { yaw: r() * 6, h: -.05, s: .75 + r() * .3 })); } q.with({ color: '#cfa14e', rough: 1, vary: .02, pattern: 2 }, () => q.lathe([[1.02, 0], [1.12, .5], [.95, 1.2], [.55, 1.85], [.12, 2.2], [0, 2.22]], 26, { flute: .04 })); q.with({ color: '#8a6338', collide: false }, () => q.box(.05, .6, .05, 0, 2.1, 0, .01)); stamp(q, at, 1.6); }
  for (let i = 0; i < 46; i++) { const u = r() * ALL, v = (r() - .5) * 18.6; if (!clear(u, v, .1) || Math.abs(v - brook(u)) > 3 && r() < .5) continue; g.mat4(stand(u, v, { yaw: r() * 6, h: -.08 }), () => g.with({ color: r.pick(['#9b9088', '#8a8078', '#aca193']), collide: false }, () => rock(g, .18 + r() * .34, i, .7, 1))); }
  add(g); col.cpos.push(...g.cpos);

  // ---- orchards, hedges, avenue -----------------------------------------------------------------------------------
  const plant = (from: number, to: number, du: number, vs: number[], keep = 1) => { const o: THREE.Matrix4[] = []; for (let u = from * pi; u < to * pi; u += du / R) for (const v of vs) { const uu = u + (r() - .5) * .025, vv = v + (r() - .5) * .8; if (!clear(uu, vv, .9) || r() > keep) continue; const m = stand(uu, vv, { yaw: r() * 6.28, h: -.08, s: .85 + r() * .35 }); o.push(m); col.mat4(m, () => col.hullCyl(.24, 2, 0, 6)); } return o; };
  const orchard = (seed: number, leafs: string[], at: THREE.Matrix4[], extra?: (l: Geo) => void) => crowns3({ h: 4.6, r: .17, seed, depth: 3, spread: .85, gnarl: .4, bark: '#5f4a3c', leaf: leafs }, at, 3.4, new V3(0, 2.6, 0), 10, [2, .19], [1.5, .34], extra);
  orchard(61, ['#f7c9d2', '#fbe3e4', '#f0a9ba', '#fff3ee', '#a8b45c'], plant(3.36, 3.86, 4.4, [-7.3, -4.6, 1.2, 7.4]));
  orchard(71, ['#6d8a34', '#88a03c', '#52762e'], [...plant(.42, .66, 4.6, [7.3]), ...plant(3.0, 3.28, 5, [-7.2, 7.3], .8)], (l) => { for (let i = 0; i < 26; i++) { const k = (l.rnd() * l.pos.length / 3 | 0) * 3; l.with({ color: '#c8371f', rough: .4 }, () => l.sphere(.075, l.pos[k], l.pos[k + 1], l.pos[k + 2], 7)); } });
  orchard(81, ['#2f5f6c', '#3f7a80', '#274d61'], [...plant(2.26, 2.72, 4.7, [-7.3, -4.6, 7.4]), ...plant(1.78, 1.94, 4.4, [7.3, -7.3])]);
  const cy = new Geo(91); cypress(cy, 6.4, '#4d6a3c', 5); grown([{ geometry: cy.build(), material: foliage }], Array.from({ length: 26 }, (_, i) => ({ u: (.86 + (i >> 1) * .022) * pi, s: i % 2 ? 1 : -1 })).map(({ u, s }) => ({ u, v: lane(u) + s * 2.5 })).filter(({ u, v }) => Math.abs(v - brook(u)) > 1.4 && Math.abs(v) < W - 2.5).map(({ u, v }) => { const m = stand(u, v, { yaw: u * 90, s: .8 + r() * .3 }); col.mat4(m, () => col.hullCyl(.4, 3, 0, 6)); return m; }), 3.6, new V3(0, 3.2, 0));
  { // hedges: short rows across the meadow that always leave the lane open
    const h = new Geo(95), R2 = rng(4); h.paint({ collide: false }); for (let i = 0; i < 430; i++) { const a = R2() * TAU, y = R2(), q = Math.sqrt(R2()); leafFold(h, R2, new V3(cos(a) * .62 * (1.05 - y * .3) * Math.max(q, .7), y * 1.05, sin(a) * .5 * Math.max(q, .7)), new V3(0, .4, 0), .13 + R2() * .07, R2.pick(['#4c6b2c', '#5f7d33', '#3d5a28', '#76893b'])); }
    h.with({ color: '#2c3d1e', flex: 0 }, () => h.sphere(.5, 0, .45, 0, 10, 1)); const at: THREE.Matrix4[] = []; for (const u0 of [.2, .55, 1.27, 1.6, 2.2, 2.78, 3.28, 3.9]) for (let v = -W + 2.7; v < W - 2.6; v += .82) { const u = u0 * pi + sin(v * .5 + u0 * 9) * .012; if (!clear(u, v, .35)) continue; const m = stand(u, v, { yaw: r() < .5 ? pi / 2 : -pi / 2, h: -.05, s: .92 + r() * .25 }); at.push(m); col.mat4(m, () => col.hull(.9, 1.2, .95)); } grown([{ geometry: h.build(), material: leaf }], at, 1.2, new V3(0, .5, 0));
  }
  // ---- flowers: what is in bloom depends on the hour of the place ----------------------------------------------------
  { const kinds = [['#fffdf4', '#f7c335', 9], ['#e2412b', '#2b1a1a', 5], ['#4f74dd', '#2a3f9c', 8], ['#f6c83e', '#d08a1c', 7], ['#d77fc0', '#fbe9a0', 6]] as const, mk = (petal: string, eye: string, k: number, bell: boolean) => { const f = new Geo(7); f.paint({ collide: false, vary: .05, rough: .7 }); f.with({ color: '#4d6b2b' }, () => f.mesh([-.008, 0, 0, .008, 0, 0, 0, 1, 0], [0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2], { flex: [0, 0, 1] })); f.with({ color: petal, flex: 1, glow: bell ? 1.5 : 0 }, () => { const P: number[] = [], N: number[] = [], I: number[] = []; for (let i = 0; i < k; i++) { const a = i / k * TAU, w = pi / k * .85, q = P.length / 3, up = bell ? .16 : .035, l = bell ? .075 : .11; P.push(0, 1, 0, cos(a - w) * l * .7, 1 + up * .6, sin(a - w) * l * .7, cos(a) * l, 1 + up, sin(a) * l, cos(a + w) * l * .7, 1 + up * .6, sin(a + w) * l * .7); for (let j = 0; j < 4; j++) N.push(cos(a) * .2, .95, sin(a) * .2); I.push(q, q + 2, q + 1, q, q + 3, q + 2); } f.mesh(P, N, I); }); f.with({ color: eye, flex: 1, glow: bell ? 3 : 0 }, () => f.at(0, 1.012, 0, () => f.lathe([[.03, 0], [.022, .02], [0, .026]], 6))); return f.build(); };
    const spread = (n: number, seed: number, want: (u: number) => number) => { const o: THREE.Matrix4[] = [], q = rng(seed); for (let i = 0; i < n; i++) { const cu = q() * ALL, cv = (q() - .5) * 19; if (q() > want(cu)) continue; const m = 3 + q() * 12; for (let j = 0; j < m; j++) { const u = cu + (q() + q() - 1) * 2.1 / R, v = cv + (q() + q() - 1) * 2.1; if (Math.abs(v) > W - .3 || !clear(u, v, -.25)) continue; const h = .26 + q() * .26; o.push(stand(u, v, { yaw: q() * 6, h: -.01 }).multiply(new THREE.Matrix4().makeScale(1, h, 1))); } } return o; };
    const mat = leafMaterial(ws, { castShadow: false, solid: true, hatch: .1, vertex: `{ vec3 c0 = normalize(M[1].xyz); float hs = length(M[1].xyz); if (aMat.z > 0.) p.y = 1. + (p.y - 1.) / hs; float gu = texture(uNoise, vec3(M[3].xz * .03 + uTime * .035, uTime * .02)).r - .4; p.x += aMat.z * (gu * .5 + .05 * sin(uTime * 2.6 + vSeed * 30.)) * hs; p *= smoothstep(.5, 1.7, distance(M[3].xyz, uEye)); }` });
    const put = (geo: THREE.BufferGeometry, at: THREE.Matrix4[]) => { const m = new THREE.InstancedMesh(geo, mat, at.length); at.forEach((x, i) => m.setMatrixAt(i, x)); m.frustumCulled = false; scene.add(m); };
    kinds.forEach(([a, b, k], i) => put(mk(a, b, k, false), spread(260, 300 + i, (u) => step(sunAt(u), -.05, .3))));
    [['#a9d8ff', '#e8f6ff'], ['#c9b4ff', '#fff0ff']].forEach(([a, b], i) => put(mk(a, b, 6, true), spread(330, 400 + i, (u) => step(-sunAt(u), 0, .3)))); }

  // ---- the fence: it stands on the rim and reaches up on both faces, so one fence serves the left and the right --------------------------------------------------------------
  const uPulse = { value: new THREE.Vector4(0, -1, 0, 0) }, /** Three lights that walk the edge for good once the place is finished: where the first one is, how bright. */ uRound = { value: new THREE.Vector2(0, 0) }, POSTS = 232, /** One stretch of the edge for every post. */ BINS = POSTS, aLit = new THREE.InstancedBufferAttribute(new Float32Array(POSTS), 1), fv = W - .06;
  { const f = new Geo(51); f.paint({ color: '#efe6d3', vary: .06, collide: false }); const L = ALL * R / POSTS; const top = SLAB + 1.12; f.box(.11, top * 2, .11, 0, -top, 0, 0); f.with({ color: '#d8ccb4' }, () => { for (const y of [top, -top - .06]) f.box(.15, .06, .15, 0, y, 0, 0); }); for (const y of [.52, .88]) for (const s of [1, -1]) f.box(.05, .1, L + .05, .02, s * (SLAB + y) - .05, L / 2, 0);
    const fm = new THREE.InstancedMesh(f.build(), solid, POSTS); const top2 = SLAB + 1.2, lg = new Geo(52); lg.paint({ color: '#ffffff', vary: 0, collide: false }); for (const s of [0, pi]) lg.at(0, 0, 0, () => lg.at(0, top2, 0, () => lg.lathe([[0, 0], [.045, .015], [.07, .06], [.075, .11], [.06, .165], [.03, .205], [0, .22]], 14)), 0, 1, 0, s); const lamp = lg.build(); lamp.setAttribute('aLit', aLit); const lm = new THREE.InstancedMesh(lamp, inkMaterial(ws, { hatch: 0, grain: 0, castShadow: false, common: 'VARY float vE; VARY float vLit; uniform vec4 uPulse; uniform vec2 uRound;\n#ifdef attribute\nattribute float aLit;\n#endif\n', uniforms: { uPulse, uRound }, vertex: `vLit = aLit; vE = float(gl_InstanceID) / ${POSTS}. * TWO_LAPS; { float lag = mod(uRound.x - vE, TWO_LAPS / 3.), g = (exp(-lag * 2.6) + exp(-(TWO_LAPS / 3. - lag) * 30.)) * uRound.y, c = sign(p.y) * ${(SLAB + 1.31).toFixed(2)}; p = vec3(0., c, 0.) + (p - vec3(0., c, 0.)) * (1. + g * 2.4 + vLit * .45); }`,
      finish: `float h; vec3 up = bup(vW, h) * sign(h); float nightK = smoothstep(.12, -.2, dot(up, uSunD)); float g = nightK * 2.2 + .25 + vLit * mix(2.6, 4.2, nightK); if (uPulse.y >= 0.) { float d = abs(mod(vE - uPulse.x + TWO_LAPS * .5, TWO_LAPS) - TWO_LAPS * .5), lag = uPulse.y - d; g += (lag > 0. ? exp(-lag * 1.1) : exp(lag * 26.)) * 13. * uPulse.z; } if (uRound.y > 0.) { float lag = mod(uRound.x - vE, TWO_LAPS / 3.); g += (exp(-lag * 2.6) + exp(-(TWO_LAPS / 3. - lag) * 30.)) * 9. * uRound.y; } col = col * .8 * (1. - nightK) + mix(vec3(1., .66, .3), vec3(1., .86, .62), sat(g * .1)) * (g - .25);` }), POSTS);
    for (let i = 0; i < POSTS; i++) { const u = i / POSTS * ALL, rim = (u: number) => frame(u).er.multiplyScalar(R).addScaledVector(frame(u).a, fv), a = rim(u), b = rim(u + ALL / POSTS), y = normalAt(u, fv), z = b.sub(a).normalize(); const x = new V3().crossVectors(y, z).normalize(); y.crossVectors(z, x); const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(a); fm.setMatrixAt(i, m); lm.setMatrixAt(i, m); } fm.frustumCulled = lm.frustumCulled = false; scene.add(fm, lm); }
  /** Place along the single edge, 0..4 pi, of whichever side of the lane you are near. */
  const edgeAt = (u: number, v: number) => mod(v > 0 ? u : u + LAP, ALL);

  // ---- the brook: opaque, because its bed is painted in ----------------------------------------------------------------
  { const p: number[] = [], n: number[] = [], c: number[] = [], m: number[] = [], ix: number[] = [], N = 1100, Q = 6; for (let i = 0; i <= N; i++) { const u = i / N * ALL, f = frame(u), y = normalAt(u, brook(u)); for (let j = 0; j <= Q; j++) { const x = (j / Q * 2 - 1), v = brook(u) + x * BED * 1.12, q = f.er.clone().multiplyScalar(R).addScaledVector(f.a, v).addScaledVector(f.n, SLAB - .15); p.push(q.x, q.y, q.z); n.push(y.x, y.y, y.z); c.push(x, u * R, 0); m.push(.05, 0, 0, 0); if (i < N && j < Q) { const a = i * (Q + 1) + j, b = a + Q + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } } }
    const w = new THREE.Mesh(geoOf(p, n, c, m, ix), inkMaterial(ws, { solid: true, side: THREE.DoubleSide, grain: 0, hatch: .25, castShadow: false, vertex: 'vP = vec3(color.x, 0., color.y); vPN = vec3(0., 1., 0.); vCol = vec3(1.);',
      surface: `vec2 q = vec2(vP.x * ${BED}, vP.z); float t = uTime; float calm = 1. / (1. + distance(uEye, vW) * .07), f1 = texture(uNoise, vec3(q.x * .35, q.y * .11 - t * .12, t * .03)).r, f2 = texture(uNoise, vec3(q.x * .9, q.y * .33 - t * .3, t * .05)).r, f3 = texture(uNoise, vec3(q.x * 1.9, q.y * .8 - t * .6, .3)).b; float h1 = texture(uNoise, vec3(q.x * .35 + .03, q.y * .11 - t * .12, t * .03)).r, h2 = texture(uNoise, vec3(q.x * .9 + .05, q.y * .33 - t * .3, t * .05)).r;
        vec3 nn = s.N; vec3 tx = normalize(cross(nn, vec3(.31, .77, .55))), ty = cross(nn, tx); s.N = normalize(nn + calm * (tx * ((h1 - f1) * 1.8 + (h2 - f2) * 1.3) + ty * (f3 - .5) * .18));
        float deep = 1. - vP.x * vP.x; float peb = smoothstep(.5, .75, texture(uNoise, vec3(q.x * 1.3, .2, q.y * 1.3)).g); vec3 bed = mix(vec3(.3, .25, .16), vec3(.52, .47, .36), peb); s.albedo = mix(bed, vec3(.03, .13, .14), sat(deep * 1.15 + (f1 - .5) * .5)); s.rough = .06;
        float foam = smoothstep(.74, .84, f2 * .55 + texture(uNoise, vec3(q.x * 1.4, q.y * .7 - t * .45, .7)).g * .4 + (1. - deep) * .18); s.albedo = mix(s.albedo, vec3(.8, .86, .86), foam * .5); s.metal = 0.;`,
      finish: 'vec3 flatN = normalize(vN); flatN *= sign(dot(flatN, N)); float nightK = smoothstep(.15, -.2, dot(flatN, uSunD)); vec3 calmN = normalize(mix(N, flatN, .35 + .35 * nightK)), Rf = reflect(-V, calmN); float ff = .05 + .7 * pow(1. - sat(dot(calmN, V)), 3.5) * (1. - .5 * nightK); col = mix(col, min(skyBase(normalize(Rf)), vec3(1.2)) * mix(vec3(.8), vec3(.34, .36, .6), nightK), ff); ' })); w.frustumCulled = false; scene.add(w); }

  // ---- things in the air ------------------------------------------------------------------------------------------------------
  const cloud = new Geo(101); cloud.paint({ color: '#ffffff', rough: 1, vary: 0, collide: false }); { const q = rng(12), ico = new THREE.SphereGeometry(1, 16, 10); for (let i = 0; i < 17; i++) { const x = (q() + q() - 1) * 7.5, k = 1.5 + q() * 2.4 * (1 - Math.abs(x) / 9), b = ico.clone(), a = b.attributes.position; const z = (q() - .5) * 4.2, y = (q() - .3) * 2.2 * (1 - Math.abs(x) / 9); for (let j = 0; j < a.count; j++) { const px = a.getX(j), py = a.getY(j), pz = a.getZ(j), w = 1 + .1 * sin(px * 5 + i) * sin(py * 6 + i * 2) * sin(pz * 5.5) + .045 * sin(px * 13 + i) * sin(pz * 12 + py * 11); a.setXYZ(j, px * w * k + x, Math.max(py, -.55 - .1 * sin(px * 4)) * w * k * .8 + y, pz * w * k + z); } b.computeVertexNormals(); cloud.buffer(b, false); } }
  const cloudAt: THREE.Matrix4[] = []; { const q = rng(77); for (let i = 0; i < 15; i++) { const a = i / 15 * TAU + q() * .3, d = 82 + q() * 120, y = (q() - .5) * 74, s = 1.4 + q() * 2.2; cloudAt.push(new THREE.Matrix4().compose(new V3(cos(a) * d, y, sin(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler((q() - .5) * .5, q() * 6, (q() - .5) * .5)), new V3(s, s * .85, s))); } }
  const cm = new THREE.InstancedMesh(cloud.build(), inkMaterial(ws, { grain: 0, hatch: .15, solid: true, castShadow: false, side: THREE.DoubleSide,
    // light goes a long way into a cloud before it comes out again: no hard terminator, the thin rim brightest, and a ragged edge that the noise eats into
    surface: 'vec3 cp = vP * .16, e = vec3(.03, 0., 0.); float c0 = fbm3(cp), face = dot(s.N, normalize(uEye - vW)); vec3 cg = vec3(fbm3(cp + e.xyy), fbm3(cp + e.yxy), fbm3(cp + e.yyx)) - c0; { float edge = .16 + .75 * smoothstep(.44, .7, 1.02 - c0); left *= smoothstep(edge - .05, edge + .2, face); } s.N = normalize(s.N - cg * 1.1); float up = dot(s.N, uSunD) * .5 + .5, ed = pow(1. - sat(face), 2.); s.albedo = vec3(.05); s.emissive = (mix(vec3(.17, .2, .42), vec3(1.05, .74, .6), smoothstep(.05, .95, up + (c0 - .5) * .35)) + vec3(.3, .22, .2) * ed) * mix(.24, 1., uDay.z) * .8;' }), cloudAt.length); cloudAt.forEach((m, i) => cm.setMatrixAt(i, m)); cm.frustumCulled = false; scene.add(cm);
  const motes = (n: number, geo: Geo, night: boolean, body: string, finish: string) => { const m = new THREE.InstancedMesh(geo.build(), inkMaterial(ws, { side: THREE.DoubleSide, solid: true, castShadow: false, hatch: 0, grain: 0, common: 'VARY float vK;', vertex: `{ float i = float(gl_InstanceID); vec4 q = vec4(hash11(i + .5), hash11(i * 1.7 + 9.), hash11(i * 2.3 + 31.), hash11(i * 3.1 + 77.)); float u = ${night ? '3.4558 + q.x * 5.6549' : '-3. + q.x * 6.'}, v = (q.y * 2. - 1.) * 9.2, h; u = mod(u, TWO_LAPS); ${body} }`, finish }), n); const id = new THREE.Matrix4(); for (let i = 0; i < n; i++) m.setMatrixAt(i, id); m.frustumCulled = false; scene.add(m); };
  { const f = new Geo(3); f.paint({ color: '#ffffff', vary: 0, collide: false }); f.buffer(new THREE.OctahedronGeometry(.032, 0), false); motes(900, f, true, 'float t = uTime * (.12 + q.z * .14) + q.w * 50.; u += (sin(t * 1.3) + sin(t * 2.7 + q.x * 9.)) * .03; v += (cos(t * 1.1) + sin(t * 2.1)) * 1.1; h = .35 + q.z * 1.9 + sin(t * 3.) * .35; vK = pow(.5 + .5 * sin(uTime * (1.1 + q.w * 1.7) + q.x * 40.), 3.); p = p * (.35 + vK) + bpos(u, clamp(v, -9.4, 9.4), h);', 'col = vec3(1., .82, .28) * (.25 + vK * 11.);');
    const b = new Geo(4); b.paint({ color: '#ffffff', vary: 0, collide: false, rough: .8 }); for (const s of [-1, 1]) b.mesh([0, 0, .06, s * .13, 0, .1, s * .15, 0, -.01, s * .09, 0, -.1, 0, 0, -.05], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3, 0, 3, 4]); motes(150, b, false, 'float t = uTime * (.3 + q.z * .2) + q.w * 60.; float du = (sin(t) + .4 * sin(t * 2.3)) * .05, dv = (cos(t * .9) + .5 * sin(t * 1.9)) * 1.4; vec3 e, a, n, tt; bframe(u + du, e, a, n, tt); float fl = sin(uTime * (11. + q.z * 5.) + q.w * 9.) * .9; p.y += abs(p.x) * fl * 1.1; p.x *= .75 + .25 * cos(fl); float yaw = t * 1.7; vec3 l = p; p = bpos(u + du, clamp(v + dv, -9.4, 9.4), .55 + q.z * 1.1 + .3 * sin(t * 4.)) + (a * cos(yaw) + tt * sin(yaw)) * l.x + n * l.y + (-a * sin(yaw) + tt * cos(yaw)) * l.z; nrm = n; vK = q.w;', 'vec3 bc = vK < .33 ? vec3(.95, .55, .12) : vK < .66 ? vec3(.92, .9, .8) : vec3(.3, .5, .95); col *= bc;'); }

  // ---- creatures ----------------------------------------------------------------------------------------------------------------
  const dg = new Geo(111); dandle(dg); const DN = 16, herd = Array.from({ length: DN }, (_, i) => { const u = (i < 10 ? 2.82 + r() * .4 : .02 + r() * .3) * pi; return { u, v: (r() - .5) * 13, yaw: r() * 6, w: r() * 6, t: r() * 8, s: .85 + r() * .5, go: 0, u0: u }; });
  const herdM = new THREE.InstancedMesh(dg.build(), inkMaterial(ws, { side: THREE.DoubleSide, grain: .2, hatch: .3, translucency: .5, common: 'VARY float vF;', vertex: 'vF = aMat.z; { float br = sin(uTime * 2. + vSeed * 20.) * .012; vec3 c = vec3(0., .66, 0.); if (aMat.z > 0.) p = c + (p - c) * (1. + br * 2.) + vec3(sin(uTime * 2.4 + p.y * 9. + vSeed * 40.), 0., cos(uTime * 2.1 + p.x * 9.)) * .012; }', surface: 'float h; vec3 up = bup(vW, h) * sign(h); s.emissive += vF * s.albedo * vec3(.1, .09, .08); s.emissive += vF * vec3(.55, .72, 1.) * smoothstep(.1, -.25, dot(up, uSunD)) * .5;' }), DN); herdM.frustumCulled = false; scene.add(herdM);
  const foot: Ground = (p, up) => { const q = locate(p, up); return Math.abs(q.v) > W - 1.2 ? null : { p: point(q.u, q.v), up: normalAt(q.u, q.v) }; };
  const wicks = ([[1.45, .6, 1, '#3b4a6e', 7], [2.06, -1, .9, '#6a3f52', 19], [.5, 3, .8, '#3d5f56', 31]] as const).map(([u, v, s, c, k]) => new Wickstilt(ws, point(u * pi, v), s, c, k)), nests = wicks.map((w) => w.pos.clone()); wicks.forEach((w, i) => { w.up.copy(normalAt([1.45, 2.06, .5][i] * pi, 0)); scene.add(w.root); lamps.push(w.lamp); });
  const flock = new Foldwings(ws, 46, { center: new V3(0, 0, 0), radius: 15, height: 13, colors: ['#fff6e6', '#ffd9b0', '#bcd3ff'], size: 1.1 }); scene.add(flock.mesh);

  // a hoop of willow with blossom in it stands beside the path
  const sod = locate(new V3(7.87, -1.69, 30.62), new V3(-.176, .891, -.418)), rise = normalAt(sod.u, sod.v), onward = { at: point(sod.u, sod.v), up: rise, into: new V3(-.983, -.185, .019).addScaledVector(rise, -new V3(-.983, -.185, .019).dot(rise)).normalize(), r: 1.35, mid: 1.33, cover: PETALS };
  { const q = new Geo(112), R2 = rng(5); q.paint({ color: '#7d5534', vary: .12, collide: false }); leaning(q, onward.at, onward.into, onward.up, () => { roundFrame(q, onward.r, onward.mid, .11, .14); for (const [k, h] of [[3, .11], [4, -.09]]) q.tube(Array.from({ length: 73 }, (_, i) => { const a = i / 72 * Math.PI * 2, w = onward.r + .06 + .055 * Math.cos(a * k * 5); return new V3(Math.cos(a) * w, onward.mid + Math.sin(a) * w, h * Math.sin(a * k * 5)); }), .032, 5);
    for (let i = 0; i < 74; i++) { const a = R2() * Math.PI * 2, w = onward.r + .06 + (R2() - .3) * .16, z = (R2() - .5) * .3, big = .5 + R2() * .7; q.at(Math.cos(a) * w, onward.mid + Math.sin(a) * w, z, () => { if (R2() < .45) q.with({ color: ['#5f8a3a', '#7ba646', '#486f2f'][Math.floor(R2() * 3)] }, () => { for (let j = 0; j < 3; j++) q.at(0, 0, 0, () => q.extrude([[0, 0], [.07, .09], [.05, .2], [0, .27], [-.05, .2], [-.07, .09]], .012), 0, big, 0, j * 2.1 + a); }); else { const c = ['#fff4f0', '#f9c3d2', '#f3a4bb'][Math.floor(R2() * 3)]; q.with({ color: c }, () => { for (let j = 0; j < 5; j++) q.at(0, 0, 0, () => q.extrude([[0, .01], [.055, .07], [.06, .14], [0, .17], [-.06, .14], [-.055, .07]], .014), 0, big, 0, j * 1.257 + a); }); q.with({ color: '#f2c23e' }, () => q.sphere(.032 * big, 0, 0, z > 0 ? .02 : -.02, 6)); } }, z > 0 ? .25 : -.25); } }); add(q).userData.gate = true;
    leaning(col, onward.at, onward.into, onward.up, () => { for (const s of [-1, 1]) col.hull(.34, 2.7, .34, s * (onward.r + .16), 0, 0); }); }
  const collider = new Collider(new Float32Array([...tri, ...col.cpos])), gate = new Gate(onward, scene, collider);
  const T0 = .43 * pi, spawn = { p: point(T0, lane(T0)), up: normalAt(T0, lane(T0)), fwd: frame(T0).t };
  // ---- state ------------------------------------------------------------------------------------------------------------------------
  let here = locate(spawn.p, spawn.up), touch = 0, pulseU = 0, lookIn = 0, sunLeads = true, shade = 1, hour = sunAt(here.u), woke = game.finished('meadow') ? 1 : 0; const crowns = [0, 0]; /** The twin tree is being shown, and for how long both crowns have been in the picture. */ let twins = -1; /** Seconds somebody has stood still at the well. Below nought the eye has leant over it, and so long it does not do that again. */ let peer = 0;
  /** How far they have walked along the lane, and the furthest ends of it. After a fall through the well the lap before it is kept for the way back. */
  const laid = new Laid(scene, ws), lapWay = (a: number, b: number): Lay[] => Array.from({ length: 181 }, (_, i) => { const u = a + (b - a) * i / 180, v = lane(u), f = frame(u); return { p: point(u, v, .16), side: f.a.multiplyScalar(.5 * Math.sign(b - a)), m: Math.abs(b - a) * R * i / 180 }; }); let /** The light on its way round the fence has been shown. */ shown = false, /** What is shown is looked at from the side, along the ground. */ beside = false;
  let cover = T0, lap = { lo: T0, hi: T0 }, kept: { at: number; lap: typeof lap } | null = null;
  /** Every stretch of the edge that somebody walked along, in whatever order. `hug` is the side they keep to and where they last were at the fence. */
  const trod = new Uint8Array(BINS); let trodden = 0, hug: { side: number; x: number } | null = null;
  const tread = (a: number, b: number) => { const n = Math.ceil(Math.abs(b - a) / ALL * BINS * 2) + 1; for (let i = 0; i <= n; i++) { const k = Math.floor(mod(a + (b - a) * i / n, ALL) / ALL * BINS) % BINS; if (!trod[k]) { trod[k] = 1; trodden++; } } };
  const wellAt = (side: number) => ({ u: side > 0 ? WELL.u : LAP, v: side * WELL.v }), REACH = 4.2, /** This part of the lamps, and the others light up by themselves. */ MOST = .52, STRAY = 9.5, GAP = 45 / R; const round: Lamp = { p: point(0, 0), r: 7, c: new THREE.Color(0, 0, 0) }; lamps.push(round);
  const M = new THREE.Matrix4(); let passed = 0;
  well.through = (gm, mouth) => { gm.wonder('through', mouth); const old = kept; kept = { at: cover, lap }; lap = old && Math.abs(old.at - cover) < .6 ? old.lap : { lo: cover, hi: cover }; hug = null; };

  // ---- a walk past everything, for tools/play.mjs: two laps down the lane, then the edge from one end of itself to the other --------
  const follow = (v: (u: number) => number, stop: (gm: Game) => boolean): Leg => toward((gm) => stop(gm) ? null : point(here.u + .07, v(here.u)), 0);
  const upTo = (u: number) => follow(lane, () => cover >= u), side = (v: number) => () => v;
  const lean: Leg = (gm) => uPulse.value.y >= 0 ? null : { wish: point(.6 * pi, -13).sub(gm.walker.pos).normalize() };
  const plunge = (side: number): Leg[] => { const m = new V3().setFromMatrixPosition(well.mouths[side > 0 ? 0 : 1].base), { base, steps } = well.mouths[side > 0 ? 0 : 1], foot = (d: number) => new V3(sin(steps) * d, 0, cos(steps) * d).applyMatrix4(base); return [toward(() => foot(4.2), .5), (gm) => well.falling ? null : { wish: m.clone().sub(gm.walker.pos).normalize() }, (gm) => gm.walker.grounded ? null : {}]; };
  const near = (u: number, legs: Leg[]): [number, Leg[]] => [T0 + mod(u - T0, ALL), legs], at = (u: number, v: number) => toward(() => point(u, v), .5);
  const STOPS: [number, Leg[]][] = [...Array.from({ length: 12 }, (_, i): [number, Leg[]] => [T0 + (i + .55) / 12 * ALL - .1, [tessera(i)]]), near(TWIN.u, [at(TWIN.u, TWIN.v + 2.4)]), near(TWIN.u + LAP, [at(TWIN.u + LAP, -TWIN.v - 2.4)]), near(-.04 * pi, [at(-.03 * pi, .6), at(-.012 * pi, 1.1), wait(12, (gm) => gm.got('well') && !gm.orbit.touring), ...plunge(1), wait(1), ...plunge(-1), at(.05 * pi, .2)]), near(1.92 * pi, [at(1.93 * pi, .4), at(2.05 * pi, .4)]), near(.6 * pi, [at(.6 * pi, -8), lean, wait(12, (gm) => gm.got('fence'))])];
  const route: Leg[] = [...STOPS.sort((a, b) => a[0] - b[0]).flatMap(([u, legs]) => [upTo(u), ...legs]), upTo(T0 + ALL + .02), follow(side(W - 1.6), (gm) => gm.got('edge'))];

  const world: World = {
    key: 'meadow', name: 'The One-Sided Meadow', shader: ws, scene, collider, lamps, route,
    gate,
    footing: { mode: 'cling', edge: 'hold', normal: (p, n) => { const q = locate(p, n); return n.copy(normalAt(q.u, q.v)); }, climb: () => false, round: false },
    leads: () => { const day = here.u > .5 * LAP && here.u < 1.5 * LAP ? -1 : 1, q = wellAt(day), t = crowns[0] ? 1 : 0; return { well: new V3(0, 0, 2.6).applyMatrix4(well.mouths[day > 0 ? 0 : 1].base), through: point(q.u, q.v), fence: point(here.u, W - 1), twin: point(TWIN.u + t * LAP, t ? -TWIN.v : TWIN.v) }; },
    wonders: [
      { id: 'under', line: 'One lap, and you stand under the place you left.' },
      { id: 'well', line: 'At the bottom of the well there is another sky.' },
      { id: 'through', line: 'The well has two tops and no bottom.' },
      { id: 'fence', line: 'The fence on your left is the fence on your right.' },
      { id: 'twin', line: 'One trunk, two trees. The roots of the one are the branches of the other.' },
      { id: 'edge', line: 'You followed the only edge there is.' },
    ],
    tesserae: Array.from({ length: 12 }, (_, i) => { const u = T0 + (i + .55) / 12 * ALL, v = i % 3 === 1 ? Math.max(-7.6, Math.min(7.6, -lane(u) * .8 - 2)) : lane(u); return { p: point(u, v), up: normalAt(u, v) }; }),
    look: { ...LOOK, sunDir: SUN.toArray(), sunColor: '#ffd9a0', sunPower: 2.6, skyAmb: '#6f8fc0', midAmb: '#8a8a90', lowAmb: '#30406a', ambPower: .5, fogColor: '#c9b6c4', fog: [.0011, 0, 0, .1], mist: [0, 0, .1, .02], shafts: .28, exposure: .86, contrast: 1.07, saturation: 1.12, shadowTint: '#dfe3fb', highTint: '#fff6e6', bloom: .34, hatch: .5, outline: .42, vignette: .36, aoTint: '#1b1f33', aoRadius: 1.5 },
    cam: { ...CAM, hollow: true, turn: -.3, start: 12, max: 105, pitch: .06, focus: new V3(0, 0, 0), focusFrom: 16, focusTo: 62 },
    fall: 5, spawn, tile: [[-1, -.35], [-.5, -.62], [0, -.35], [.5, -.08], [1, -.35], [1, .35], [.5, .62], [0, .35], [-.5, .08], [-1, .35]], tileColor: '#e2703a',

    move(gm: Game, wish, run, jump, dt) {
      const k = gm.walker, from = k.pos.clone(); if (well.step(gm, wish, dt)) { here = locate(k.pos.clone().addScaledVector(k.up, .8), k.up); gm.measure('through', well.part); touch = 0; return; }
      k.step(collider, wish, run, jump, dt); let q = locate(k.pos, k.up); const lim = W - 1.02;
      if (Math.abs(q.v) > lim) { const f = frame(q.u); k.pos.addScaledVector(f.a, Math.sign(q.v) * lim - q.v); const vo = k.vel.dot(f.a); if (vo * q.v > 0) k.vel.addScaledVector(f.a, -vo); k.keepOff(collider); q = locate(k.pos, k.up); if (Math.abs(q.v) > lim + .04) { k.pos.copy(from); q = locate(k.pos, k.up); } }   // the gap between a house and the fence ends somewhere
      // the strip turns away under whoever stays in the air along the lane: down turns with it, or they would hang sideways over the ground and fall past it into the sky
      if (!k.grounded) { k.tip(normalAt(q.u, q.v), TIP * dt); k.vy = Math.min(k.vy, (TOP - q.h) * 2); }
      if (k.grounded || q.h < 0) { const g0 = collider.cast(k.pos.clone().addScaledVector(k.up, .7), k.up.clone().negate(), 1.3); if (g0 && (k.grounded || k.vy <= 0)) { k.pos.copy(g0.p); if (!k.grounded) { k.grounded = true; k.vy = 0; } } }
      // a lap counts from wherever they turned round, not only from where they came in
      const du = wrapU(q.u - here.u); if (Math.abs(du) < 1) cover += du; here = q; lap.lo = Math.min(lap.lo, cover); lap.hi = Math.max(lap.hi, cover);
      const span = (lap.hi - lap.lo) / LAP; if (Math.min(cover - lap.lo, lap.hi - cover) < .4) gm.measure('under', span); if (span >= .985) { if (!gm.got('under')) { const from = lap.hi - cover < cover - lap.lo ? cover - LAP : cover + LAP; beside = false; laid.lay(lapWay(from, cover), 10, 8.5); gm.orbit.show(66, .7, { stay: 4 }); } gm.wonder('under'); }
      // the edge: along either fence, in either direction, in as many pieces as they like. Whoever leaves the fence for a tile or a house and comes back to it has followed it all the same
      const sd = Math.sign(q.v) || 1, x = edgeAt(q.u, q.v);
      if (W - Math.abs(q.v) < REACH) { const gap = hug?.side === sd ? wrapU(x - hug.x) : 9; tread(Math.abs(gap) < GAP ? x - gap : x, x); hug = { side: sd, x }; } else if (hug && W - q.v * hug.side > STRAY) hug = null;
      if (hug && Math.abs(wrapU((hug.side > 0 ? q.u : q.u + LAP) - hug.x)) < GAP) gm.measure('edge', trodden / BINS / MOST); if (trodden >= BINS * MOST) gm.wonder('edge');
      // a hand on the rail sends a light both ways round; the two halves meet across the lane from you
      const lean = wish.dot(frame(q.u).a) * sd; if (Math.abs(q.v) > W - 1.95 && lean > .2) touch += dt; else if (Math.abs(q.v) > W - 1.45 && lean > -.2 && k.speed < .5) touch += dt * .4; else touch = 0;
      if (touch > .25 && uPulse.value.y < 0) { uPulse.value.set(x, 0, 1, 0); pulseU = q.u; touch = 0; }
    },
    /** Whoever is set down a few steps further on goes on with what they were doing. */
    placed(gm: Game) { well.forget(gm); const was = here.u; here = locate(gm.walker.pos, gm.walker.up); hour = sunAt(here.u); const du = wrapU(here.u - was); if (Math.abs(du) < .3) cover += du; else { cover = here.u; lap = { lo: cover, hi: cover }; kept = null; hug = null; } touch = 0; },

    sound() { const day = step(hour, -.25, .3), fall = well.falling ? 1 : 0, b = 1 - step(Math.abs(here.v - brook(here.u)), 1.2, 8); return { birds: day, crickets: 1 - day, leaves: .4 + .6 * day, wind: Math.max(fall, .5 + .5 * step(Math.abs(here.v), 4, 9)), water: .06 + .94 * b * b }; },
    step: () => Math.abs(here.v - lane(here.u)) < 1.1 ? 'stone' : 'grass',
    /** Seen from far off the band is neither edge-on nor a flat ring, and the eye does not stare up into the sun. */
    camera(gm: Game, dt) {
      well.camera(gm, dt); const o = gm.orbit, a = o.overview; 
      if (a < .05 || (o.touring && beside)) return; const v = o.cam.getWorldDirection(new V3()), y = v.y, lim = Math.max(.42, Math.min(y > 0 ? .62 : .8, Math.abs(y))) * (y > 0 ? 1 : -1); if (Math.abs(lim - y) < .005) return;
      const h = Math.sqrt((1 - lim * lim) / Math.max(1e-6, 1 - y * y)), want = new V3(v.x * h, lim, v.z * h); if (want.lengthSq() < .5) want.set(Math.sqrt(1 - lim * lim), lim, 0); v.lerp(want.normalize(), 1 - Math.exp(-dt * 3 * a)).normalize();
      const s = v.dot(o.up); o.pitch = Math.asin(Math.max(-1, Math.min(1, -s))); const d = v.addScaledVector(o.up, -s); if (d.lengthSq() > 1e-4) o.dir.copy(d.normalize());
    },
    update(gm: Game, dt) {
      const k = gm.walker, cam = gm.orbit.cam, t = gm.time, e = hour += Math.max(-dt * 2, Math.min(dt * 2, sunAt(here.u) - hour));   // through the well noon follows midnight within a second
      // the shadow map can serve one light only: it changes hands at dusk, while both lights are too low to throw any
      const lead = e > 0; shade += ((lead === sunLeads ? step(Math.abs(e), .02, .14) : 0) - shade) * Math.min(1, dt * 4); if (lead !== sunLeads && (shade < .06 || Math.abs(e) > .2)) sunLeads = lead;
      const day = step(e, -.25, .3); uDay.value.set(sunLeads ? 1 : 0, dt ? shade : step(Math.abs(e), .02, .14), day, 0); U.uSunDir.value.copy(SUN).multiplyScalar(sunLeads ? 1 : -1); U.uSunColor.value.setRGB(...(sunLeads ? [2.6, 1.9, 1.2] : [.3, .42, .8]) as [number, number, number]);
      const o = gm.orbit.overview, ex = (.86 + (1 - day) * .34) * (1 - o) + (.92 + (1 - day) * .4) * o; gm.pipe.passUniforms.uGrade.value.x += (ex - gm.pipe.passUniforms.uGrade.value.x) * (dt ? Math.min(1, dt * 2) : 1); U.uFogColor.value.setRGB(.5 * day + .07, .42 * day + .08, .44 * day + .2);
      gm.pipe.passUniforms.uShafts.value = .28 * (1 - o * .8) * Math.min(uDay.value.y, step(Math.abs(e), .02, .36));   // gone by the time the moon takes over from the sun
      uPatch.value.x = mod(here.u * R + gm.orbit.dir.dot(frame(here.u).t) * 5, ALL * R);
      // whoever waits at the rail sees the light go: the tape runs along the rim with it, a radian a second, away on one side and back on the other. Whoever walked on, but not far, sees it come home
      const lamp = uPulse.value.y, by = lamp >= 0 && Math.abs(wrapU(here.u - pulseU)) < .85, goes = lamp > .35 && lamp < 1 && k.speed < .4, comes = lamp > LAP - 2.4 && lamp < LAP - 1.6;
      if (!shown && by && (goes || comes) && !gm.got('fence')) {
        shown = true; beside = false; const left = Math.sign(here.v), way = gm.orbit.dir.dot(frame(pulseU).t) < 0 ? 1 : -1, u = pulseU;
        laid.lay(Array.from({ length: 241 }, (_, i): Lay => { const f = frame(u + way * LAP * i / 240); return { p: f.er.multiplyScalar(R).addScaledVector(f.a, left * (W + 1)), side: f.a.multiplyScalar(.6), m: LAP * R * i / 240 }; }), 10, LAP + 3.4, LAP); laid.update(uPulse.value.y); gm.orbit.show(64, .7, { stay: goes ? LAP : 2.6 });
      }
      if (uPulse.value.y >= 0) { uPulse.value.y += dt; if (by && uPulse.value.y < LAP + .4) gm.measure('fence', uPulse.value.y / LAP); if (uPulse.value.y > LAP && uPulse.value.y < LAP + 1.2 && by && shown) gm.wonder('fence', point(here.u, -Math.sign(here.v) * fv, .8)); uPulse.value.z = 1 - step(uPulse.value.y, LAP + 1.5, LAP + 4); if (uPulse.value.y > LAP + 5) { uPulse.value.y = -1; touch = 0; shown = false; } }
      sail.matrixAutoUpdate = false; sail.matrix.copy(hub).multiply(M.makeRotationZ(-t * .55)); sail.matrixWorldNeedsUpdate = true;
      for (const c of cells) c.cull(cam); lawn.instanceCount = gm.orbit.dist > 44 ? 0 : 70000;
      // the lamps on the fence stay lit where somebody has walked
      { const L = aLit.array as Float32Array, all = gm.got('edge'); let on = false; for (let i = 0; i < POSTS; i++) { const to = all || trod[i] ? 1 : 0; if (L[i] !== to) { L[i] = dt ? Math.min(to, L[i] + dt * 1.6) : to; on = true; } } if (on) aLit.needsUpdate = true; }
      // what stays when everything here has been found: three lights walk the edge, and the day tree bears too
      const done = gm.finished('meadow') ? 1 : 0; woke += (done - woke) * (dt ? 1 - Math.exp(-dt * .5) : 1); uRound.value.set(mod(t * .16, ALL), woke); unripe.setRGB(.05 + .95 * woke, .02 + .65 * woke, .015 + .24 * woke);
      { const x = edgeAt(here.u, here.v), n = uRound.value.x, best = [0, 1, 2].map((i) => wrapU(n + i * ALL / 3 - x)).reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a), u = mod(x + best - (here.v > 0 ? 0 : LAP), ALL); round.p.copy(point(u, Math.sign(here.v || 1) * (fv - .3), 1.2)); round.c.set('#ffb765').multiplyScalar(3.2 * woke); if (woke > .5 && passed * best < 0 && Math.abs(best) < .1) gm.emit('chime', { note: 4, far: true, level: .4 }); passed = best; }
      // the well: the eye has to look right through it. The shaft leans, so that is hard to do by hand: when somebody stands still beside it the eye leans over and looks down along the light
      const s0 = cos(here.u / 2) > 0 ? 1 : -1, brim = wellC.clone().addScaledVector(SUN, s0 * 1.5), sees = !well.falling && k.pos.distanceTo(brim) < 6 && cam.position.distanceTo(brim) < 34 && well.open(cam.position, s0) && Math.max(...brim.clone().project(cam).toArray().slice(0, 2).map(Math.abs)) < .7; lookIn = sees ? Math.min(.5, lookIn + dt) : Math.max(0, lookIn - dt * .5); if (sees) gm.measure('well', lookIn / .4); if (lookIn > .4 || gm.watch.on && peer < 0 && peer > 2.6 - PEER) gm.wonder('well', brim); well.update(dt);
      if (peer < 0) { if (peer < 8 - PEER && gm.orbit.touring && k.speed > 1) { gm.orbit.back(); peer = 8 - PEER; } peer = Math.min(0, peer + dt); }
      else if (!gm.got('well') && !gm.orbit.touring && gm.orbit.overview < .05 && !well.falling && k.grounded && k.speed < .3 && k.pos.distanceTo(new V3().setFromMatrixPosition(well.mouths[s0 > 0 ? 0 : 1].base)) < 3.1) { if ((peer += dt) > .6) { peer = -PEER; gm.orbit.show(5, Math.asin(Math.min(1, k.up.dot(SUN) * s0)), { dir: SUN.clone().multiplyScalar(-s0), at: brim, stay: 4.4 }); } } else peer = 0;
      // a tree counts when somebody has looked at it, not when they brush past, unless the walker goes by itself and whoever watches looks where they like. With the second one the eye goes out beside the strip, where one trunk is seen with a crown at either end, and then it is found
      if (!gm.got('twin')) {
        for (const i of [0, 1]) { const u = TWIN.u + i * LAP, v = i ? -TWIN.v : TWIN.v; if (crowns[i] < 1 && k.up.dot(normalAt(u, 0)) > 0 && point(u, v).distanceTo(k.pos) < 11 && (gm.watch.on || [1.4, 3, 4.6].some((h) => gm.sees(point(u, v, h), .92, 2)))) crowns[i] = Math.min(1, crowns[i] + dt / .7); }
        if (twins < 0 && crowns[0] === 1 && crowns[1] === 1 && !gm.orbit.touring) { twins = 0; beside = true; gm.orbit.show(38, 0, { dir: frame(TWIN.u).a, at: point(TWIN.u, TWIN.v, 0).addScaledVector(k.up, -2.2), stay: 5.4 }); }
        else if (twins >= 0) { if (!gm.orbit.touring) twins = 9; else if (gm.sees(point(TWIN.u, TWIN.v, 9), .97, 6) && gm.sees(point(TWIN.u + LAP, -TWIN.v, 9), .97, 6)) twins += dt; if (twins > .5) gm.wonder('twin'); }
      }
      laid.update(dt);
      herd.forEach((d, i) => { d.t -= dt; const du = wrapU(d.u - here.u) * R, dv = d.v - here.v, near = Math.hypot(du, dv); if (d.t < 0) { d.t = 2 + r() * 6; d.go = r() < .55 ? .35 : 0; d.w = d.yaw + (r() - .5) * 2.6; if (Math.abs(wrapU(d.u - d.u0)) > .22) d.w = wrapU(d.u - d.u0) > 0 ? pi : 0; } if (near < 2.2) { d.w = Math.atan2(dv, du); d.go = 1.1; d.t = 1.2; }
        const w = Math.atan2(sin(d.w - d.yaw), cos(d.w - d.yaw)); d.yaw += w * Math.min(1, dt * 2.4); const nu = d.u + cos(d.yaw) * d.go * dt / R, nv = d.v + sin(d.yaw) * d.go * dt; if (Math.abs(nv) < W - 1.6 && clear(nu, nv, -.4)) { d.u = nu; d.v = nv; } else { d.w = d.yaw + 2; d.t = 1.5; }
        const hop = d.go ? Math.abs(sin(t * (5 + d.go * 4) + i)) * .07 * Math.min(1, d.go * 1.6) : 0; herdM.setMatrixAt(i, stand(d.u, d.v, { yaw: d.yaw, h: hop, s: d.s })); }); herdM.instanceMatrix.needsUpdate = true;
      wicks.forEach((w, i) => w.update(gm, foot, nests[i], 6, dt)); flock.update(gm, dt);
      (world as any).debug = { wicks, nests, here, cover, lap, trodden, hug, e, day, touch, pulse: uPulse.value.y, lookIn, woke, well };
    },
  };
  Object.assign(world, { at: { well, wellAt, wellSun: SUN, twin: TWIN, point, normalAt, lane, brook, stand, frame, locate, W, R, pi } });
  return world;
}
