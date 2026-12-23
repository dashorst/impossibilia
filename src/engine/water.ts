import * as THREE from 'three';
import { COMMON, LIGHTING, SKY_DEFAULT } from './glsl';
import type { WorldShader } from './material';
import { LAYER, type Pipeline } from './pipeline';
import { U } from './uniforms';

export interface WaterOptions { deep?: THREE.ColorRepresentation; shallow?: THREE.ColorRepresentation; clarity?: number; ripple?: number; foam?: number; speed?: number }
/** Clear-stage water. Geometry needs position, normal and uv; the current runs along +v, in metres. */
export function waterMaterial(ws: WorldShader, pipe: Pipeline, o: WaterOptions = {}) {
  const pu = pipe.passUniforms;
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthWrite: true,
    uniforms: { ...U, ...(ws.uniforms ?? {}), tColor: pu.tColor, tDepth: pu.tDepth, uInvProj: pu.uInvProj, uProj: pu.uProj, uNearFar: pu.uNearFar, uDeep: { value: new THREE.Color(o.deep ?? '#0d4a4c') }, uShallow: { value: new THREE.Color(o.shallow ?? '#6fc4ae') }, uWp: { value: new THREE.Vector4(o.clarity ?? 1.4, o.ripple ?? .5, o.foam ?? .5, o.speed ?? 1) } },
    vertexShader: `${COMMON}${ws.common ?? ''}${ws.warp ?? 'vec3 warp(vec3 p){ return p; }'}
      out vec3 vW; out vec3 vN; out vec2 vF; void main(){ mat4 M = modelMatrix;
      #ifdef USE_INSTANCING
        M = M * instanceMatrix;
      #endif
      vec3 w = warp((M * vec4(position, 1.)).xyz); vW = w; vN = normalize(mat3(M) * normal); vF = uv; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `${COMMON}${ws.common ?? ''}${ws.sky ?? SKY_DEFAULT}${LIGHTING}
      in vec3 vW; in vec3 vN; in vec2 vF; layout(location=0) out vec4 o; uniform sampler2D tColor, tDepth; uniform mat4 uInvProj, uProj; uniform vec2 uNearFar; uniform vec3 uDeep, uShallow; uniform vec4 uWp;
      float lz(float d){ float z = d * 2. - 1.; return 2. * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
      float hgt(vec2 p){ float t = uTime * uWp.w; return texture(uNoise, vec3(p.x * .16, p.y * .09 - t * .11, t * .02)).r * .6 + texture(uNoise, vec3(p.x * .41 + .3, p.y * .23 - t * .2, t * .05)).r * .3 + texture(uNoise, vec3(p.x * 1.1, p.y * .7 - t * .42, t * .09)).b * .1; }
      void main(){
        vec3 V = uEye - vW; float dist = length(V); V /= dist; vec3 G = normalize(vN); if (dot(G, V) < 0.) G = -G;
        float e = .05 + dist * .002, h = hgt(vF), hx = hgt(vF + vec2(e, 0.)) - h, hy = hgt(vF + vec2(0., e)) - h;
        vec3 T = normalize(dFdx(vW) * dFdy(vF.y) - dFdy(vW) * dFdx(vF.y) + 1e-6), B = cross(G, T);
        vec3 N = normalize(G - (T * hx + B * hy) / e * uWp.y * .42);
        vec2 px = gl_FragCoord.xy / vec2(textureSize(tColor, 0)); float zW = lz(gl_FragCoord.z), z0 = lz(texture(tDepth, px).r); if (z0 < zW - .02) discard;
        vec3 nv = (viewMatrix * vec4(N - G, 0.)).xyz; vec2 rp = px + nv.xy * .09 * min(1., (z0 - zW)) / max(1., dist * .09); float z1 = lz(texture(tDepth, rp).r); if (z1 < zW) { rp = px; z1 = z0; }
        float thick = max(z1 - zW, 0.); vec3 bed = texture(tColor, rp).rgb; vec3 ab = exp(-thick * uWp.x * (1.1 - uShallow));
        vec3 body = uDeep * (uSkyAmb + uSunColor * .16); vec3 col = mix(body, bed * mix(vec3(1.), uShallow, .35), ab);
        // reflection: march the picture first, fall back to the sky
        vec3 R = reflect(-V, N); vec3 refl = skyColor(normalize(vec3(R.x, abs(R.y) + .02, R.z))); vec3 rv = (viewMatrix * vec4(R, 0.)).xyz, vp = (viewMatrix * vec4(vW, 1.)).xyz; float st = .25 + dist * .02, j = ign(gl_FragCoord.xy); vec3 q = vp + rv * st * j;
        for (int i = 0; i < 20; i++) { q += rv * st; st *= 1.18; vec4 c = uProj * vec4(q, 1.); vec2 s = c.xy / c.w * .5 + .5; if (c.w < 0. || any(lessThan(s, vec2(0.))) || any(greaterThan(s, vec2(1.)))) break; float sd = lz(texture(tDepth, s).r), dz = -q.z - sd; if (dz > 0. && dz < st * 1.6 && sd < uNearFar.y * .5) { vec2 ed = smoothstep(vec2(0.), vec2(.12), s) * smoothstep(vec2(1.), vec2(.88), s); refl = mix(refl, texture(tColor, s).rgb, ed.x * ed.y); break; } }
        float fr = .025 + .975 * pow(1. - max(dot(N, V), 0.), 5.); col = mix(col, refl, fr);
        vec3 H = normalize(V + uSunDir); col += uSunColor * pow(max(dot(N, H), 0.), 420.) * 5.;
        float edge = 1. - smoothstep(0., .32, thick); float fo = smoothstep(.62 - edge * .3, .72, texture(uNoise, vec3(vF.x * .9, vF.y * .55 - uTime * uWp.w * .35, uTime * .04)).g * (.6 + edge * .5 + (1. - G.y) * .55)); col = mix(col, (uSkyAmb + uSunColor * .35) * .95, fo * uWp.z);
        o = vec4(applyFog(col, vW), 1.); }`,
  });
}
/** Ribbon of water along a centre line. */
export function waterRibbon(pts: THREE.Vector3[], width: number | ((t: number) => number), mat: THREE.Material, up = new THREE.Vector3(0, 1, 0)) {
  const n = pts.length, W = typeof width === 'number' ? () => width : width, P: number[] = [], N: number[] = [], T: number[] = [], I: number[] = []; let l = 0;
  for (let i = 0; i < n; i++) { const d = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), s = new THREE.Vector3().crossVectors(d, up).normalize(), nn = new THREE.Vector3().crossVectors(s, d), w = W(i / (n - 1)) / 2; if (i) l += pts[i].distanceTo(pts[i - 1]); for (const k of [-1, 1]) { P.push(pts[i].x + s.x * w * k, pts[i].y + s.y * w * k, pts[i].z + s.z * w * k); N.push(nn.x, nn.y, nn.z); T.push(w * k, l); } if (i < n - 1) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2)); g.setIndex(I); return clear(new THREE.Mesh(g, mat));
}
export function waterPlane(w: number, d: number, mat: THREE.Material) { const g = new THREE.PlaneGeometry(w, d, 1, 1).rotateX(-Math.PI / 2), u = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w, u.getY(i) * d); return clear(new THREE.Mesh(g, mat)); }
/** Round pool of radius r. */
export function waterDisc(r: number, mat: THREE.Material) { const g = new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), u = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) - .5) * r * 2, (u.getY(i) - .5) * r * 2); return clear(new THREE.Mesh(g, mat)); }
/** Move a mesh to the clear stage, after ambient occlusion and mist. */
export function clear<T extends THREE.Mesh>(m: T): T { m.layers.set(LAYER.clear); return m; }
