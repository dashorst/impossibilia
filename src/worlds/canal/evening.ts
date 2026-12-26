import * as THREE from 'three';
import { COMMON } from '../../engine/glsl';
import type { WorldShader } from '../../engine/material';
import type { Look, Pipeline } from '../../engine/pipeline';
import { U } from '../../engine/uniforms';
import { clear } from '../../engine/water';

/*
 * The canal lies in the morning. One small island beyond a moon gate lies in the evening: uEve runs from 0 to 1 on the way through
 * the gate, and sun, sky and lanterns follow it.
 */
export const EVE = { uEve: { value: 0 }, /** Place on the moon's reflection, -1 to 1 to the right and away, whether anybody stands there, and how high off the ground they are. */ uMoonMan: { value: new THREE.Vector4() },
  /** How full the canal is, which is what the spring lives on. */ uFull: { value: 1 }, /** Where drops fly up, and how long ago that was. */ uSplash: { value: new THREE.Vector4(0, -500, 0, 9) }, /** And how high, 1 for the gate of the sluice. */ uSplashK: { value: 1 }, /** Rises to 1 once everything here is found. */ uDone: { value: 0 } };
/** Half the width of the moon in the sky, in radians. */
const MOON = .115;
/** What the shaders of this world share: the face of the moon, for the one in the sky and the one on the water. */
export const EVE_GLSL = 'uniform float uEve; uniform vec4 uMoonMan, uSplash; uniform float uFull, uDone, uSplashK;\n#ifndef MOON_FACE\n#define MOON_FACE\nfloat moonFace(vec2 q){ float n = texture(uNoise, vec3(q * .23 + 3.1, .37)).r * .75 + texture(uNoise, vec3(q * .8 + 1.7, .81)).r * .3; return smoothstep(.38, .62, n); }\n#endif\n';
/** What the evening changes about the light of the morning. */
export const DUSK: Partial<Look> = {
  sunDir: [-.97, .25, 0], sunColor: '#a9c4ff', sunPower: 1.15, skyAmb: '#5a6fc4', midAmb: '#8a6c9c', lowAmb: '#3a4a6c', ambPower: .5,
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
      vec3 R = normalize(cross(uSunDir, vec3(0., 1., 0.))), T = cross(R, uSunDir); vec2 q = vec2(dot(d, R), dot(d, T)) / ${MOON}; float r = length(q), m = s > 0. ? smoothstep(1., .982, r) : 0.;
      vec3 face = vec3(1.08, 1.06, .98) * mix(.5, .9, moonFace(q)); c += vec3(.5, .55, .8) * exp(-max(r - 1., 0.) * 1.6) * .22 * uEve * step(0., s);
      // whoever stands in the reflection can be seen up there, small and dark, under a folded hat, with their shadow on the ground and their lamp beside them
      vec2 f = q - vec2(uMoonMan.x * .72, -.5 + uMoonMan.y * .26); float ground = smoothstep(.2, .06, length((f - vec2(.1, 0.)) * vec2(1., 3.2))); face *= 1. - .45 * ground * uMoonMan.z; f.y -= uMoonMan.w * .3; vec2 g2 = f / .9; float t = g2.y, x = abs(g2.x);
      float man = min(min(t - .1, .72 - t), mix(.2, .065, sat((t - .1) / .6)) - x); man = max(man, min(min(t, .12 - t), .035 - abs(x - .055))); man = max(man, .07 - length(g2 - vec2(0., .74))); man = max(man, min(min(t - .78, 1.02 - t), mix(.2, 0., sat((t - .78) / .24)) - x));
      face = mix(face, vec3(.02, .02, .09), smoothstep(-.008, .008, man) * uMoonMan.z); face += vec3(2.4, 1.2, .35) * exp(-dot(g2 - vec2(.3, .72), g2 - vec2(.3, .72)) * 420.) * uMoonMan.z; c = mix(c, face, m * uEve); }
  }
  return c + uSunColor * smoothstep(.99955, .9998, s) * 7. * (1. - uEve);
}
`;

/**
 * The opening of the gate between morning and evening. From the side of the morning it is night in there, with stars, the moon and its road;
 * from the side of the evening it is day. The change is laid over what stands behind the gate, so it holds from every angle.
 */
export function hourGate(scene: THREE.Scene, ws: WorldShader, pipe: Pipeline, at: THREE.Vector3, dir: THREE.Vector3, moon: THREE.Vector3, r: number, cy: number, lake: number) {
  const pu = pipe.passUniforms, m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    uniforms: { ...U, ...(ws.uniforms ?? {}), tColor: pu.tColor, tDepth: pu.tDepth, uNearFar: pu.uNearFar, uGate: { value: new THREE.Vector4(at.x, cy, at.z, r) }, uOut: { value: dir }, uMoonDir: { value: moon } },
    vertexShader: `${COMMON} out vec3 vW; out vec2 vQ; void main(){ vQ = uv * 2. - 1.; vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    fragmentShader: `${COMMON}${ws.common ?? ''} in vec3 vW; in vec2 vQ; layout(location=0) out vec4 o; uniform sampler2D tColor, tDepth; uniform vec2 uNearFar; uniform vec4 uGate; uniform vec3 uOut, uMoonDir;
      float lz(float d){ float z = d * 2. - 1.; return 2. * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
      void main(){
        vec2 px = gl_FragCoord.xy / vec2(textureSize(tColor, 0)); float z0 = lz(texture(tDepth, px).r), zW = lz(gl_FragCoord.z); if (z0 < zW - .02) discard;
        bool dawn = dot(uEye - uGate.xyz, uOut) > 0.; float on = dawn ? uEve : 1. - uEve; if (on < .01) discard;
        vec3 ray = vW - uEye; float far = length(ray) * z0 / zW; vec3 d = normalize(ray), c = texture(tColor, px).rgb; float l = luma(c), up = d.y;
        bool sky = z0 > 1100.; float tw = up < -1e-4 ? (${lake.toFixed(2)} - uEye.y) / up : 1e9; bool wet = tw < far;
        vec3 low = dawn ? vec3(.95, .74, .46) : vec3(.95, .42, .42), high = dawn ? vec3(.22, .66, .72) : vec3(.05, .075, .3), air = mix(low, high, 1. - exp(-max(up, 0.) * (dawn ? 3.4 : 5.2))), col;
        if (!sky && !wet) { col = dawn ? c * vec3(1.45, 1.4, 1.) + vec3(.02, .03, .02) : l * vec3(.2, .24, .62) + c * vec3(.16, .1, .14); col += (dawn ? 0. : 1.) * c * smoothstep(.12, .5, c.r - c.b) * vec3(1.5, .8, .3); col = mix(air * .55, col, exp(-far * .006)); }
        else { col = air; if (wet) { vec3 r = vec3(d.x, -d.y, d.z); float w = texture(uNoise, vec3((uEye + d * tw).xz * .06, uTime * .03)).r - .5; float side = dot(normalize(r.xz), normalize(uMoonDir.xz)); col = mix(dawn ? vec3(.12, .5, .44) : vec3(.05, .07, .24), air, .25 + .6 * pow(1. - r.y, 4.)) + w * .1; if (!dawn) col += vec3(.9, 1., 1.35) * smoothstep(.9985, 1., side + w * .0024) * smoothstep(.35, .62, w + .5 + .2 * sin(tw * .9)) * 1.6; }
          else if (!dawn) { float m = dot(d, uMoonDir), e = acos(clamp(m, -1., 1.)) / ${MOON}; col += vec3(.4, .46, .75) * exp(-max(e - 1., 0.) * 1.4) * .4; vec3 g = floor(d * 130.), q = fract(d * 130.) - .5; float h = hash12(g.xy + g.z * 17.3); col += vec3(.9, .95, 1.2) * step(.985, h) * smoothstep(.42, .1, length(q)) * smoothstep(.02, .2, up) * (.6 + .4 * sin(uTime * (1. + h * 4.) + h * 90.)) * 1.6; vec3 R = normalize(cross(uMoonDir, vec3(0., 1., 0.))), T = cross(R, uMoonDir); col = mix(col, vec3(1.25, 1.22, 1.12) * mix(.66, 1.05, moonFace(vec2(dot(d, R), dot(d, T)) / ${MOON})), smoothstep(1., .975, e)); } }
        // the edge breathes a little, like the skin on a bubble
        float rr = length(vQ), a = atan(vQ.y, vQ.x), rim = smoothstep(.9 + .02 * sin(a * 5. + uTime * .9), 1., rr); col += (dawn ? vec3(.9, .7, .35) : vec3(.45, .55, 1.2)) * rim * .8;
        o = vec4(col, on * smoothstep(1., .985, rr)); }` });
  const g = new THREE.CircleGeometry(r, 64), o = clear(new THREE.Mesh(g, m)); o.position.set(at.x, cy, at.z); o.rotation.y = Math.atan2(dir.x, dir.z); o.renderOrder = 5; o.frustumCulled = false; scene.add(o); return o;
}
