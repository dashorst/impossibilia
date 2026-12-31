import * as THREE from 'three';
import { COMMON, LIGHTING, SHADOW, SKY_DEFAULT } from './glsl';
import type { WorldShader } from './material';
import { LAYER, type Pipeline } from './pipeline';
import { U } from './uniforms';
import type { Walker } from './walker';

export interface WaterOptions {
  deep?: THREE.ColorRepresentation; shallow?: THREE.ColorRepresentation; clarity?: number; ripple?: number; foam?: number; speed?: number; caustics?: number;
  /** Declarations for both stages. `#ifdef attribute` is true in the vertex stage only. */
  common?: string;
  /** Vertex stage, may change `p` (local position), `nrm` and `flow` (current coordinates, in metres). */
  vertex?: string;
  /** Fragment stage after the ripples, may change `N` (normal), `fo` (foam 0..1) and `vF`-based patterns. */
  surface?: string;
  /** Fragment stage at the end, may change `col`. `sun` is how much sunlight falls here. */
  finish?: string;
  /** Ripples that look the same at every scale about the origin. The value is GLSL for the vec2 ground coordinate. */
  endless?: string;
  /** Show only what lies below, undimmed: for pools whose reflection is built as geometry. */
  mirror?: boolean;
  uniforms?: Record<string, THREE.IUniform>;
}
/** Clear-stage water. Geometry needs position, normal and uv; the current runs along +v, in metres. */
export function waterMaterial(ws: WorldShader, pipe: Pipeline, o: WaterOptions = {}) {
  const pu = pipe.passUniforms;
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthWrite: true,
    uniforms: { ...U, ...(ws.uniforms ?? {}), ...(o.uniforms ?? {}), tColor: pu.tColor, tDepth: pu.tDepth, uInvProj: pu.uInvProj, uProj: pu.uProj, uNearFar: pu.uNearFar, uDeep: { value: new THREE.Color(o.deep ?? '#0d4a4c') }, uShallow: { value: new THREE.Color(o.shallow ?? '#6fc4ae') }, uWp: { value: new THREE.Vector4(o.clarity ?? 1.4, o.ripple ?? .5, o.foam ?? .5, o.speed ?? 1) } },
    vertexShader: `${COMMON}${ws.common ?? ''}${o.common ?? ''}${ws.warp ?? 'vec3 warp(vec3 p){ return p; }'}
      out vec3 vAt; out vec3 vN; out vec2 vF; void main(){ mat4 M = modelMatrix; vec3 p = position, nrm = normal; vec2 flow = uv;
      #ifdef USE_INSTANCING
        M = M * instanceMatrix;
      #endif
      ${o.vertex ?? ''}
      vec3 w = warp((M * vec4(p, 1.)).xyz); vAt = w; vN = normalize(mat3(M) * nrm); vF = flow; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `${COMMON}${ws.common ?? ''}${o.common ?? ''}${ws.sky ?? SKY_DEFAULT}${SHADOW}${LIGHTING}
      in vec3 vAt; in vec3 vN; in vec2 vF; vec3 vW; layout(location=0) out vec4 o; uniform sampler2D tColor, tDepth; uniform mat4 uInvProj, uProj; uniform vec2 uNearFar; uniform vec3 uDeep, uShallow; uniform vec4 uWp;
      float lz(float d){ float z = d * 2. - 1.; return 2. * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
      float hgt(vec2 p){ float t = uTime * uWp.w; return texture(uNoise, vec3(p.x * .16, p.y * .09 - t * .11, t * .02)).r * .6 + texture(uNoise, vec3(p.x * .41 + .3, p.y * .23 - t * .2, t * .05)).r * .3 + texture(uNoise, vec3(p.x * 1.1, p.y * .7 - t * .42, t * .09)).b * .1; }
      // bright net where wave crests focus the sun: the ridges between two drifting cell patterns
      float net(vec2 p, float t){ float a = texture(uNoise, vec3(p * .19, t * .05)).g, b = texture(uNoise, vec3(p.yx * .23 + .4, t * .06 + .5)).g; return pow(1. - sat(min(a, b) * 1.3), 2.); }
      // slopes summed over octaves chosen by distance; going one octave out shifts the sum by one term, so scaling the world changes nothing
      vec2 endlessSlope(vec2 p, float dist, out float lace){ float l = log2(dist * .06), j = floor(l), f = l - j, t = uTime * uWp.w; vec2 g = vec2(0.), px = dFdx(p), py = dFdy(p); lace = 0.;   // where j steps up the coordinates jump, so the slope of the picture is handed on: left to itself a chip blurs the blocks on that line
        for (int i = 0; i < 4; i++) { float w = i == 0 ? 1. - f : i == 3 ? f : 1.; float s = exp2(-j - float(i)) * .21; vec2 q = p * s, dx = px * s, dy = py * s; float e = .02; vec2 d = vec2(t * .021, t * .013);
          #define WAVE(u, k, z) textureGrad(uNoise, vec3(u, z), vec3(dx * (k), 0.), vec3(dy * (k), 0.))
          #define TWO(o) (WAVE(q + d + o, 1., t * .03).r + .5 * WAVE((q + o) * 1.7 - d, 1.7, .5 + t * .02).r)
          float a = TWO(vec2(0.)), ax = TWO(vec2(e, 0.)), ay = TWO(vec2(0., e));
          g += vec2(ax - a, ay - a) / e * w; lace += WAVE(q * 2.1 - d * 2., 2.1, t * .04).g * w; }
        lace /= 3.; return g / 3.; }
      void main(){
        vW = vAt;${o.endless ? ` { // across a triangle that reaches the horizon a position is handed on too roughly, and the waves would tremble: the line of sight knows better
          vec2 q = gl_FragCoord.xy / vec2(textureSize(tColor, 0)) * 2. - 1.; vec4 f = uInvProj * vec4(q, 1., 1.); vec3 d = f.xyz * mat3(viewMatrix); vW = uEye + d * ((vAt.y - uEye.y) / d.y); }` : ''}
        ${ws.first ?? ''}
        vec3 V = uEye - vW; float dist = max(length(V), 1e-4); V /= dist; vec3 G = normalize(vN); if (dot(G, V) < 0.) G = -G; float fo = 0., lace;
        ${o.endless ? `
        vec2 gc = ${o.endless}; vec2 sl = endlessSlope(gc, dist, lace) * uWp.y * .16 * mix(1., .35, pw(1. - max(dot(G, V), 0.), 3.)); mat2 wd = mat2(dFdx(vW.xz), dFdy(vW.xz)); mat2 un = abs(determinant(wd)) > 1e-5 * (dot(wd[0], wd[0]) + dot(wd[1], wd[1])) ? inverse(wd) : mat2(0.); mat2 J = mat2(dFdx(gc), dFdy(gc)) * un; vec2 sw = sl * J; vec3 N = normalize(vec3(-sw.x, 1., -sw.y));` : `
        float e = .05 + dist * .002, h = hgt(vF), hx = hgt(vF + vec2(e, 0.)) - h, hy = hgt(vF + vec2(0., e)) - h; lace = texture(uNoise, vec3(vF.x * .9, vF.y * .55 - uTime * uWp.w * .35, uTime * .04)).g;
        vec3 T = normalize(dFdx(vW) * dFdy(vF.y) - dFdy(vW) * dFdx(vF.y) + 1e-6), B = cross(G, T);
        vec3 N = normalize(G - (T * hx + B * hy) / e * uWp.y * .42 / (1. + dist * .012));`}
        ${o.surface ?? ''}
        vec2 px = gl_FragCoord.xy / vec2(textureSize(tColor, 0)); float zW = ${o.endless ? '-(viewMatrix * vec4(vW, 1.)).z' : 'lz(gl_FragCoord.z)'}, z0 = lz(texture(tDepth, px).r); if (z0 < zW - .02 * uUnit) discard;
        vec3 nv = (viewMatrix * vec4(N - G, 0.)).xyz; vec2 rp = px + nv.xy * .09 * min(1., (z0 - zW) / uUnit) / max(1., dist / uUnit * .09); float z1 = lz(texture(tDepth, rp).r); if (z1 < zW) { rp = px; z1 = z0; }
        float thick = max(z1 - zW, 0.) / uUnit; vec3 bed = texture(tColor, rp).rgb; vec3 ab = exp(-thick * uWp.x * (1.1 - uShallow));
        float sun = sunShadow(vW, G, ign(gl_FragCoord.xy));
        ${o.mirror ? `{ vec3 col = mix(bed * .93, skyColor(reflect(-V, N)), .06) + uSunColor * pow(max(dot(N, normalize(V + uSunDir)), 0.), 500.) * 2.; ${o.finish ?? ''} o = vec4(col, 1.); return; }` : ''}
        ${o.caustics ? `{ vec3 bw = uEye - V * dist * (z1 / zW); bed += uSunColor * net(bw.xz / uUnit, uTime) * bed * ${o.caustics.toFixed(2)} * sun * exp(-thick * .7) * smoothstep(0., .15, thick); }` : ''}
        vec3 body = uDeep * (uSkyAmb + uSunColor * (.04 + .14 * sun)); vec3 col = mix(body, bed * mix(vec3(1.), uShallow, .35), ab);
        // light that has travelled through the ripples: crests turned to the sun glow
        col += uShallow * uSunColor * sun * .05 * sat(.5 + dot(N - G, uSunDir) * 3.);
        // reflection: march the picture first, fall back to the sky
        vec3 R = reflect(-V, N); vec3 refl = skyColor(normalize(vec3(R.x, abs(R.y) + .02, R.z))); vec3 rv = (viewMatrix * vec4(R, 0.)).xyz, vp = (viewMatrix * vec4(vW, 1.)).xyz; float st = .25 * uUnit + dist * .02, j = ign(gl_FragCoord.xy); vec3 q = vp + rv * st * j;
        for (int i = 0; i < 20; i++) { q += rv * st; st *= 1.18; vec4 c = uProj * vec4(q, 1.); vec2 s = c.xy / c.w * .5 + .5; if (c.w < 0. || any(lessThan(s, vec2(0.))) || any(greaterThan(s, vec2(1.)))) break; float sd = lz(texture(tDepth, s).r), dz = -q.z - sd; if (dz > 0. && dz < st * 1.6 && sd < uNearFar.y * .5) { vec2 ed = smoothstep(vec2(0.), vec2(.12), s) * smoothstep(vec2(1.), vec2(.88), s); refl = mix(refl, texture(tColor, s).rgb, ed.x * ed.y); break; } }
        float fr = .03 + .97 * pw(1. - max(dot(N, V), 0.), 5.); col = mix(col, refl, fr);
        vec3 H = normalize(V + uSunDir); col += uSunColor * sun * (pow(max(dot(N, H), 0.), 420.) * 5. + pow(max(dot(N, H), 0.), 60.) * .12);
        float edge = 1. - smoothstep(0., .32, thick); fo = max(fo * mix(smoothstep(.3, .62, lace + fo * .3), 1., fo * fo * .8), smoothstep(.62 - edge * .3, .72, lace * (.6 + edge * .5 + (1. - G.y) * .55))); col = mix(col, (uSkyAmb + uSunColor * .35 * mix(.4, 1., sun)) * .95, sat(fo) * uWp.z);
        ${o.finish ?? ''}
        o = vec4(applyFog(col, vW), 1.); }`,
  });
}
/** Ribbon of water along a centre line. */
export function waterRibbon(pts: THREE.Vector3[], width: number | ((t: number) => number), mat: THREE.Material, up = new THREE.Vector3(0, 1, 0)) {
  const n = pts.length, W = typeof width === 'number' ? () => width : width, P: number[] = [], N: number[] = [], T: number[] = [], I: number[] = []; let l = 0;
  for (let i = 0; i < n; i++) { const d = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), s = new THREE.Vector3().crossVectors(d, up).normalize(), nn = new THREE.Vector3().crossVectors(s, d), w = W(i / (n - 1)) / 2; if (i) l += pts[i].distanceTo(pts[i - 1]); for (const k of [-1, 1]) { P.push(pts[i].x + s.x * w * k, pts[i].y + s.y * w * k, pts[i].z + s.z * w * k); N.push(nn.x, nn.y, nn.z); T.push(w * k, l); } if (i < n - 1) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2)); g.setIndex(I); return clear(new THREE.Mesh(g, mat));
}
/** A level sheet that covers at least w by d. It is a single triangle: along the seam between two that reach the horizon some chips leave gaps. */
export function waterPlane(w: number, d: number, mat: THREE.Material) { const g = new THREE.BufferGeometry(), P = [[-w, -d], [-w, 3 * d], [3 * w, -d]]; g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(([x, z]) => [x, 0, z]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.flatMap(() => [0, 1, 0]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flat(), 2)); g.setIndex([0, 1, 2]); return clear(new THREE.Mesh(g, mat)); }
/** Round pool of radius r. */
export function waterDisc(r: number, mat: THREE.Material) { const g = new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), u = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) - .5) * r * 2, (u.getY(i) - .5) * r * 2); return clear(new THREE.Mesh(g, mat)); }
/** Move a mesh to the clear stage, after ambient occlusion and mist. */
export function clear<T extends THREE.Mesh>(m: T): T { m.layers.set(LAYER.clear); return m; }

/** How many rings a pool can hold, how far one walks between two, and how long somebody stands still between two small ones. */
const RINGS = 12, STRIDE = .85, CALM = 2.2;
/** Still water that one can stand in: every step leaves a ring that widens and dies away, a jump a large one, and whoever stands there a faint one now and then. */
export class Rings {
  /** Where, when and how strong. */
  private at = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0)); private n = 0; private trod = 0; private still = 0; private was = false; private air = 0;
  /** To be spread into the options of the water of this pool. */
  readonly water = { uniforms: { uDrops: { value: this.at } }, common: `uniform vec4 uDrops[${RINGS}];\n`,
    surface: `float crest = 0.; for (int i = 0; i < ${RINGS}; i++) { vec2 q = vW.xz - uDrops[i].xy; float age = uTime - uDrops[i].z, r = length(q), x = (r - .2 - age * .95) / (.1 + age * .05); if (age > 5. || abs(x) > 3.) continue; float a = uDrops[i].w * exp(-x * x * .5 - age * .62) * smoothstep(0., .12, age); N += vec3(q.x, 0., q.y) / max(r, .05) * sin(x * 2.6) * a * .6; crest += cos(x * 2.6) * a; } N = normalize(N);`,
    finish: 'col *= 1. + clamp(crest, -.7, 1.) * .5; col += (uSkyAmb + uSunColor * sun) * uShallow * max(crest, 0.) * .13;' };
  /** c: the middle of the pool, on its floor. */
  constructor(private c: THREE.Vector3, private r: number) {}
  /** Something goes into the water. */
  drop(x: number, z: number, strength = 1) { this.at[this.n++ % RINGS].set(x, z, U.uTime.value, strength); }
  /** Whether somebody stands in it. */
  holds(k: Walker) { return k.grounded && Math.hypot(k.pos.x - this.c.x, k.pos.z - this.c.z) < this.r && Math.abs(k.pos.y - this.c.y) < .1; }
  /** Says whether they have just come down in it out of the air. */
  update(k: Walker, dt: number) {
    const wet = this.holds(k), was = this.was; this.was = wet; this.still = wet && k.speed < .2 ? this.still + dt : 0;
    const strength = wet && !was ? 1.7 : was && !wet && !k.grounded ? 1.2 : wet && k.travelled - this.trod > STRIDE ? 1 : this.still > CALM ? .65 : 0;
    if (strength) { this.drop(k.pos.x, k.pos.z, strength); this.trod = k.travelled; this.still = 0; } const fell = wet && !was && this.air > .1; this.air = k.grounded ? 0 : this.air + dt; return fell;
  }
}
