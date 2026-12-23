import * as THREE from 'three';
import type { Look } from '../../engine/pipeline';

/*
 * The canal lies in the morning. One small island beyond a moon gate lies in the evening: uEve runs from 0 to 1 on the way through
 * the gate, and sun, sky and lanterns follow it.
 */
export const EVE = { uEve: { value: 0 }, /** place on the moon's reflection, -1 to 1 to the right and away, and whether anybody stands there */ uMoonMan: { value: new THREE.Vector3() } };
/** What the shaders of this world share: the face of the moon, for the one in the sky and the one on the water. */
export const EVE_GLSL = 'uniform float uEve; uniform vec3 uMoonMan;\n#ifndef MOON_FACE\n#define MOON_FACE\nfloat moonFace(vec2 q){ float n = texture(uNoise, vec3(q * .23 + 3.1, .37)).r * .75 + texture(uNoise, vec3(q * .8 + 1.7, .81)).r * .3; return smoothstep(.38, .62, n); }\n#endif\n';
/** What the evening changes about the light of the morning. */
export const DUSK: Partial<Look> = {
  sunDir: [-.97, .27, 0], sunColor: '#a9c4ff', sunPower: 1.15, skyAmb: '#5a6fc4', midAmb: '#8a6c9c', lowAmb: '#3a4a6c', ambPower: .5,
  zenith: '#141f56', horizon: '#e8857c', nadir: '#4a4f86', skyPower: .95, cloudTint: '#e79aa6', fogColor: '#8d7ba8', fog: [.0034, .03, -6, .1], mistColor: '#b9a7e0', shafts: .25, exposure: 1.02, saturation: 1.22, shadowTint: '#c3c8ff', highTint: '#ffeedd', bloom: .5, vignette: .42,
};
const COLORS = new Set<string>(['sunColor', 'skyAmb', 'midAmb', 'lowAmb', 'zenith', 'horizon', 'nadir', 'cloudTint', 'fogColor', 'mistColor', 'shadowTint', 'highTint', 'paper', 'ink', 'aoTint']);
export function mixLook(a: Look, b: Partial<Look>, t: number): Look {
  const o = { ...a } as Record<string, unknown>;
  for (const [k, to] of Object.entries(b)) { const from = (a as unknown as Record<string, unknown>)[k]; o[k] = COLORS.has(k) ? new THREE.Color(from as string).lerp(new THREE.Color(to as string), t) : Array.isArray(to) ? to.map((x: number, i) => (from as number[])[i] * (1 - t) + x * t) : (from as number) * (1 - t) + (to as number) * t; }
  return o as unknown as Look;
}

/** Combed morning cloud over three paper-thin ridges; stars and a large moon once it is evening. */
export const CANAL_SKY = /* glsl */ `
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uNadir; uniform vec4 uCloud; uniform vec3 uCloudTint;
vec3 skyBase(vec3 d){
  float h = d.y; vec3 c = mix(uHorizon, uZenith, 1. - exp(-max(h, 0.) * 3.4)); c = mix(c, uNadir, 1. - exp(-max(-h, 0.) * 5.));
  float s = max(dot(d, uSunDir), 0.); return c + uSunColor * (pow(s, 5.) * .07 + pow(s, 40.) * .16);
}
vec3 skyColor(vec3 d){
  vec3 c = skyBase(d); float s = max(dot(d, uSunDir), 0.), up = d.y; vec2 az = normalize(d.xz + 1e-5);
  if (up > -.03) {
    // high combed cloud, each lock lit on the side of the sun
    vec2 q = d.xz / (up + .16); float w = texture(uNoise, vec3(q * .035, uTime * .0008)).r;
    vec2 k = vec2(q.x * .8 + q.y * .6, q.y * .8 - q.x * .6) + (w - .5) * 5.; vec3 p = vec3(k.x * .022, k.y * .1, uTime * .0012);
    float n = texture(uNoise, p).r * .6 + texture(uNoise, p * vec3(2.3, 2.9, 1.)).r * .28 + texture(uNoise, p * vec3(5., 9., 1.)).r * .12, n2 = texture(uNoise, p + vec3(uSunDir.xz * .03, 0.)).r;
    float cov = smoothstep(.46, .74, n) * smoothstep(.05, .3, up), lit = sat(.5 + (n - n2) * 6.);
    c = mix(c, mix(uCloudTint * vec3(.62, .74, .78), uCloudTint * 1.12 + uSunColor * .1, lit), cov * .78);
    // a bank of heaped cloud standing on the horizon
    float bank = texture(uNoise, vec3(az * .55, .2 + uTime * .0006)).r * .7 + texture(uNoise, vec3(az * 1.7, up * 1.6 + .4)).r * .32 + texture(uNoise, vec3(az * 4.2, up * 5.)).r * .14, top = (bank - .34) * .62, e = smoothstep(top, top - .035, up);
    float rim = smoothstep(top - .05, top, up), puff = texture(uNoise, vec3(az * 2.6, up * 5. + bank)).r;
    c = mix(c, mix(uCloudTint * vec3(.74, .84, .86), uCloudTint * 1.06 + uSunColor * .16 * (1. + pow(s, 3.) * 2.), sat(rim * .75 + (puff - .45) * 1.6)), e * smoothstep(-.01, .05, up) * .85);
    // ridges behind ridges, each paler and higher than the one before it
    for (int i = 2; i >= 0; i--) { float f = float(i), r = (.012 + f * .017) + (.05 + f * .026) * pow(texture(uNoise, vec3(az * (.75 - f * .14), .13 + f * .27)).r, 1.6) + .014 * texture(uNoise, vec3(az * 3.1, f * .4)).r + .004 * texture(uNoise, vec3(az * 11., f * .3)).r;
      vec3 far = mix(uFogColor * .92, uZenith * .55 + uFogColor * .42, .62 - f * .17); float foot = smoothstep(r * .85, .0, up); c = mix(c, mix(far, uFogColor * 1.02 + uHorizon * .06, foot * .8), smoothstep(r + .0016, r - .0004, up)); }
    if (uEve > .01) { vec3 g = floor(d * 120.), o = fract(d * 120.) - .5; float h = hash12(g.xy + g.z * 17.3), tw = .6 + .4 * sin(uTime * (1. + h * 4.) + h * 90.); c += vec3(.9, .95, 1.2) * step(.99, h) * smoothstep(.4, .1, length(o)) * tw * smoothstep(.08, .4, up) * uEve * uEve * (1. - cov) * 1.5;
      vec3 R = normalize(cross(uSunDir, vec3(0., 1., 0.))), T = cross(R, uSunDir); vec2 q = vec2(dot(d, R), dot(d, T)) / .082; float r = length(q), m = s > 0. ? smoothstep(1., .975, r) : 0.;
      vec3 face = vec3(1.08, 1.06, .98) * mix(.6, 1.05, moonFace(q)); c += vec3(.5, .55, .8) * exp(-max(r - 1., 0.) * 1.6) * .22 * uEve * step(0., s);
      // whoever stands in the reflection can be seen up there, small and dark, under a folded hat
      vec2 f = q - vec2(uMoonMan.x * .8, -.46 + uMoonMan.y * .3); float t = f.y / .74, w = t < .62 ? mix(.2, .07, t / .62) : t < .72 ? .075 : mix(.2, 0., (t - .72) / .28), man = smoothstep(.014, -.014, abs(f.x) - w) * step(0., t) * step(t, 1.); face = mix(face, vec3(.1, .1, .26), man * uMoonMan.z); c = mix(c, face, m * uEve); }
  }
  return c + uSunColor * smoothstep(.99955, .9998, s) * 7. * (1. - uEve);
}
`;
