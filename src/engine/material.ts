import * as THREE from 'three';
import { COMMON, HATCH, LIGHTING, SHADOW, SKY_DEFAULT } from './glsl';
import { U } from './uniforms';

/** GLSL a world can swap in for all of its materials. */
export interface WorldShader {
  /** Must define skyBase(vec3) and skyColor(vec3). */
  sky?: string;
  /** Must define `vec3 warp(vec3 worldPos)`. Runs on every vertex, shadow pass included. */
  warp?: string;
  /** GLSL functions visible to every stage of every material, and to the sky. */
  common?: string;
  /**
   * Must define `void worldLight(vec3 wp, vec3 N, inout vec3 sun, inout vec3 amb, inout float shadow)`. For worlds where
   * the light depends on the place: may recolour the sun, replace the ambient term and add unshadowed light to it.
   */
  light?: string;
  /** GLSL run in every material after the lamps. May add to `light` and `spec`; `s`, `N`, `V`, `nv`, `vW` are ready. */
  extraLight?: string;
  /** GLSL run in every material on `vec3 col` after fog: glowing air, haze. */
  air?: string;
  /** Up to this height above the walker's feet, what stands between eye and walker is cut away from top to bottom: for halls of columns. */
  tallCut?: number;
  /** Things in the middle of the picture give way within 5.5 m of the eye. With this set, those at its edge do so only when they are much nearer, so that a house one looks past stays shut. Leaves always give way. */
  shut?: boolean;
  /** Extra uniforms visible to every material of the world. */
  uniforms?: Record<string, THREE.IUniform>;
}

export interface InkOptions {
  /** GLSL run in the vertex stage. May change `p` (local position), `nrm`, `lead`, `wp` is computed afterwards. */
  vertex?: string;
  /** GLSL declarations for both stages (varyings go here as `VARY vec3 vFoo;`). */
  common?: string;
  /** GLSL run before lighting. May change `s` (Surf), reads `vP` local position, `vW` world position. */
  surface?: string;
  /** GLSL run after lighting on `vec3 col`. */
  finish?: string;
  uniforms?: Record<string, THREE.IUniform>;
  color?: THREE.ColorRepresentation;
  rough?: number;
  grain?: number;
  hatch?: number;
  translucency?: number;
  side?: THREE.Side;
  /** Skip the camera cut-out that keeps the walker visible behind walls. */
  solid?: boolean;
  castShadow?: boolean;
}

export type InkMaterial = THREE.ShaderMaterial & { shadowTwin: THREE.ShaderMaterial | null };

const VERT = /* glsl */ `
#define VARY out
attribute vec4 aMat;        // rough, emissive, flex, pattern (-1: ground, which the cut round the walker leaves alone)
VARY vec3 vW; VARY vec3 vN; VARY vec3 vP; VARY vec3 vPN; VARY vec4 vMat; VARY vec3 vCol; VARY float vSeed;
`;

const FRAG_HEAD = /* glsl */ `
#define VARY in
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oGeo;
VARY vec3 vW; VARY vec3 vN; VARY vec3 vP; VARY vec3 vPN; VARY vec4 vMat; VARY vec3 vCol; VARY float vSeed;
struct Surf { vec3 albedo; vec3 emissive; vec3 N; float rough; float hatch; float trans; float metal; float ao; float ink; };   // ink: own line work for the print, -1 for the standard engraving
uniform vec4 uM;            // rough bias, grain, hatch, translucency
uniform vec3 uTint;
uniform vec4 uFeet;
uniform vec4 uCut;          // walker cut-out: radius, on, how far from the eye everything gives way, 0
`;

export function inkMaterial(ws: WorldShader, o: InkOptions = {}): InkMaterial {
  const uniforms: Record<string, THREE.IUniform> = {
    ...U, ...(ws.uniforms ?? {}), ...(o.uniforms ?? {}),
    uM: { value: new THREE.Vector4(o.rough ?? 0, o.grain ?? 1, o.hatch ?? 1, o.translucency ?? 0) },
    uTint: { value: new THREE.Color(o.color ?? 0xffffff) },
  };
  const sky = ws.sky ?? SKY_DEFAULT;
  const warp = `${ws.common ?? ''}\n${ws.warp ?? 'vec3 warp(vec3 p){ return p; }'}\n`;
  const vertexBody = /* glsl */ `
    vec3 p = position; vec3 nrm = normal; float lead = 0.;   // lead: how far ahead of its true place it is in the depth buffer, for layers that lie closer together than the buffer can tell
    vMat = aMat; vSeed = 0.;
    #ifdef USE_COLOR
      vCol = color;
    #else
      vCol = vec3(1.);
    #endif
    mat4 M = modelMatrix;
    #ifdef USE_INSTANCING
      M = M * instanceMatrix;
      vSeed = hash12(instanceMatrix[3].xz + instanceMatrix[3].y * 1.7);
      #ifdef USE_INSTANCING_COLOR
        vCol *= instanceColor;
      #endif
    #endif
    vP = p; vPN = nrm;
    ${o.vertex ?? ''}
    vec3 wp = (M * vec4(p, 1.)).xyz;
    mat3 M3 = mat3(M);
    vec3 sc = vec3(dot(M3[0], M3[0]), dot(M3[1], M3[1]), dot(M3[2], M3[2]));
    vec3 wn = normalize(M3 * (nrm / sc));
  `;
  const warpBody = ws.warp ? /* glsl */ `
    { vec3 t1 = normalize(abs(wn.y) < .9 ? cross(wn, vec3(0,1,0)) : cross(wn, vec3(1,0,0))); vec3 t2 = cross(wn, t1);
      vec3 q = warp(wp); float e = .02;
      vec3 a = warp(wp + t1 * e) - q, b = warp(wp + t2 * e) - q;
      vec3 c = cross(a, b); float l = length(c); if (l > 1e-12) wn = c / l; wp = q; }
  ` : '';

  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    side: o.side ?? THREE.FrontSide,
    vertexColors: true,
    vertexShader: `${COMMON}${VERT}${warp}${o.common ?? ''}
      void main(){ ${vertexBody} ${warpBody}
        vW = wp; vN = wn;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.); gl_Position.z -= lead * gl_Position.w;
      }`,
    fragmentShader: `${COMMON}${FRAG_HEAD}${ws.common ?? ''}${o.common ?? ''}${sky}${SHADOW}${HATCH}${LIGHTING}${ws.light ?? ''}
      void main(){
        vec3 V = uEye - vW; float dist = max(length(V), 1e-4); V /= dist;
        float cutLine = 0.;   // what stands between eye and walker is cut open like a drawing: a clean edge with a line along it
        ${o.solid ? '' : `
        if (uCut.y > .5) {
          vec3 f = uFocus - uEye; float fl = length(f); f /= fl;
          float t = dot(vW - uEye, f), r = length(vW - uEye - f * t), wide = ${!ws.shut || o.side === THREE.DoubleSide ? '.82' : 'mix(.82, vMat.z > 0. ? .82 : .3, smoothstep(.22, .5, r / dist))'}${ws.tallCut ? ', near = dist' : ''};
          ${ws.tallCut ? `float hy = vW.y - uFocus.y + .9; if (hy > .04 && hy < ${ws.tallCut.toFixed(2)}) { vec2 fh = normalize(f.xz), q = vW.xz - uEye.xz; r = abs(q.x * fh.y - q.y * fh.x); near = length(q); }` : ''}
          float e = min(r - uCut.x * mix(.35, 1., sat(t / fl)) * .8, ${ws.tallCut ? 'near' : 'dist'} - uCut.z * wide), px = min(fwidth(e), dist * .012) + 1e-5;   // taken out here: inside the branch it is undefined along the edge of the branch, and draws a dotted line there
          if (t < fl - 1.4 * uUnit && vMat.w > -.5 && (dot(vW, uFeet.xyz) > uFeet.w || dot(uEye, uFeet.xyz) < uFeet.w)) {
            if (e < 0.) discard;
            cutLine = smoothstep(px * 2.6, px * 1.4, e);
          }
        }`}
        Surf s;
        s.N = normalize(vN); if (!gl_FrontFacing) s.N = -s.N;
        s.albedo = vCol * uTint; s.rough = sat(vMat.x + uM.x); s.emissive = s.albedo * vMat.y;
        s.hatch = uM.z; s.trans = uM.w; s.metal = 0.; s.ao = 1.; s.ink = -1.;
        // stone: broad stains, fine grain
        float g1 = texture(uNoise, vP * .13 + vSeed * 7.).r - .5;
        float g2 = texture(uNoise, vP * .9 + vSeed * 3.).b - .5;
        s.albedo *= 1. + (g1 * .22 + g2 * .1) * uM.y;
        s.rough = sat(s.rough + g1 * .3 * uM.y);
        ${o.surface ?? ''}
        vec3 N = s.N;
        float dith = ign(gl_FragCoord.xy);
        float ndl = dot(N, uSunDir);
        float sh = ndl > -.02 || s.trans > 0. ? sunShadow(vW, N, dith) : 0.;
        float dif = sat(ndl);
        vec3 amb = ambient(N), sunC = uSunColor;
        vec3 bounceDir = normalize(vec3(-uSunDir.x, -.35, -uSunDir.z));
        amb += uSunColor * .045 * sat(dot(N, bounceDir)) * uLowAmb * 3.;
        ${ws.light ? 'worldLight(vW, N, sunC, amb, sh);' : ''}
        vec3 light = sunC * dif * sh + amb * s.ao;
        light += sunC * s.trans * sh * (.35 * sat(-ndl) + .25 * pow(sat(dot(-V, uSunDir)), 4.));
        vec3 spec = vec3(0.);
        vec3 F0 = mix(vec3(.04), s.albedo, s.metal);
        float nv = sat(dot(N, V)) + 1e-3;
        {
          vec3 H = normalize(V + uSunDir);
          float r = max(s.rough, .08);
          float sp = ggx(sat(dot(N, H)), r) * .25 / max(nv, .25);
          spec += sunC * dif * sh * min(sp, 24.) * (F0 + (1. - F0) * pow(1. - sat(dot(V, H)), 5.));
          vec3 R = reflect(-V, N);
          float fr = pw(1. - nv, 5.);
          vec3 env = skyBase(normalize(mix(R, N, r * r))) * mix(1., .35, r);
          spec += env * (F0 + (max(vec3(1. - r), F0) - F0) * fr) * (1. - r * .75) * s.ao;
        }
        for (int i = 0; i < MAX_LAMPS; i++) {
          if (i >= uLampN) break;
          vec3 L = uLampPos[i].xyz - vW; float d2 = dot(L, L); float R = uLampPos[i].w;
          if (d2 > R * R) continue;
          float d = sqrt(d2); L /= d;
          float w = sat(1. - d2 / (R * R)); w *= w;
          float at = w / (d2 / (uUnit * uUnit) * .35 + .6);
          float nl = sat(dot(N, L) * .8 + .2);
          light += uLampCol[i] * at * nl;
          vec3 H = normalize(V + L);
          spec += uLampCol[i] * at * nl * min(ggx(sat(dot(N, H)), max(s.rough, .12)), 12.) * .06;
        }
        ${ws.extraLight ?? ''}
        vec3 col = s.albedo * light * (1. - s.metal) + spec + s.emissive;
        ${o.finish ?? ''}
        float tone = luma(light) * .5 + luma(s.albedo) * .16;
        tone = tone / (tone + .42) * 1.32;
        tone += luma(s.emissive);
        float ink = 1.;
        if (s.ink >= 0.) ink = s.ink; else if (s.hatch > 0.) ink = engrave(vP, normalize(vPN), tone);
        float fade = exp(-dist * uFog.x * .9);
        col = mix(col, vec3(.012, .009, .012), cutLine); ink = mix(ink, 0., cutLine);
        col = applyFog(col, vW);
        ${ws.air ?? ''}
        oColor = vec4(min(col, vec3(60.)), 1.);
        oGeo = vec4(octEnc(normalize((viewMatrix * vec4(N, 0.)).xyz)), ink, s.hatch * fade);
      }`,
  }) as InkMaterial;

  m.shadowTwin = o.castShadow === false ? null : new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, side: THREE.DoubleSide, vertexColors: true, colorWrite: false,
    vertexShader: `${COMMON}${VERT}${warp}${o.common ?? ''}
      void main(){ ${vertexBody} wp = warp(wp); vW = wp; vN = wn; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.); }`,
    fragmentShader: `precision highp float; void main(){}`,
  });
  return m;
}

/** Unlit glow (lanterns, tesserae cores, fireflies). Written into the opaque pass so bloom picks it up. */
export function glowMaterial(ws: WorldShader, color: THREE.ColorRepresentation, power = 4): InkMaterial {
  return inkMaterial(ws, {
    color, hatch: 0, grain: 0, castShadow: false,
    finish: `col = s.albedo * ${power.toFixed(2)} * (.75 + .5 * pow(nv, 1.5));`,
  });
}
