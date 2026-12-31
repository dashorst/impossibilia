import * as THREE from 'three';
import { COMMON, FULLSCREEN_VERT, HATCH, LIGHTING, SHADOW, SKY_DEFAULT } from './glsl';
import { makeNoiseTexture } from './noise';
import { U } from './uniforms';
import type { InkMaterial, WorldShader } from './material';

/** Layers: what a mesh takes part in. */
export const LAYER = { opaque: 0, shadow: 1, clear: 2, indoors: 3 } as const;
/** Something with shadows of its own while the walker is in it: its middle, how far they reach, and what changes in the scene while the shadows of everything else are drawn. */
export interface Room { c: THREE.Vector3; r: number; swap(on: boolean): void }

/** Everything about the light and the print of one world. All colours are linear-light multipliers. */
export interface Look {
  sunDir: [number, number, number];
  sunColor: THREE.ColorRepresentation; sunPower: number;
  skyAmb: THREE.ColorRepresentation; midAmb: THREE.ColorRepresentation; lowAmb: THREE.ColorRepresentation; ambPower: number;
  zenith: THREE.ColorRepresentation; horizon: THREE.ColorRepresentation; nadir: THREE.ColorRepresentation; skyPower: number;
  cloud: [number, number, number, number]; cloudTint: THREE.ColorRepresentation;
  fogColor: THREE.ColorRepresentation; fog: [number, number, number, number];
  /** density, top height, falloff, noise scale */
  mist: [number, number, number, number]; mistColor: THREE.ColorRepresentation; shafts: number;
  exposure: number; contrast: number; saturation: number;
  shadowTint: THREE.ColorRepresentation; highTint: THREE.ColorRepresentation;
  bloom: number; hatch: number; outline: number; vignette: number;
  paper: THREE.ColorRepresentation; ink: THREE.ColorRepresentation;
  aoTint: THREE.ColorRepresentation; aoRadius: number; /** Strength of the walker's own lamp; less in bright worlds. */ lamp?: number;
}

export const LOOK: Look = {
  sunDir: [0.5, 0.6, 0.35], sunColor: '#ffd9a8', sunPower: 3.2,
  skyAmb: '#9db8e0', midAmb: '#c9b8a8', lowAmb: '#8a6a55', ambPower: 0.75,
  zenith: '#3f6fb5', horizon: '#f3d9b8', nadir: '#d9c8b8', skyPower: 1,
  cloud: [0.5, 0.25, 1, 1], cloudTint: '#fff2e2',
  fogColor: '#e8d5c0', fog: [0.0035, 0.02, 0, 0.12],
  mist: [0, 0, 0.1, 0.02], mistColor: '#ffffff', shafts: 0.5,
  exposure: 1, contrast: 1.04, saturation: 1.04, shadowTint: '#ffffff', highTint: '#ffffff',
  bloom: 0.5, hatch: 0.5, outline: 0.45, vignette: 0.35,
  paper: '#f2e8d2', ink: '#1a1714', aoTint: '#2a1c22', aoRadius: 1.6,
};

const V3 = new THREE.Vector3();
const lin = (c: THREE.ColorRepresentation, k = 1) => new THREE.Color(c).multiplyScalar(k);

const VOL_BLUR = /* glsl */ `
      layout(location=0) out vec4 o;
      void main(){ vec4 s = vec4(0.); float w = 0.;
        float z0 = linZ(texture(tDepth, vUv).r);
        for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
          vec2 u = vUv + vec2(x, y) * uTexel; float z = linZ(texture(tDepth, u).r);
          float k = exp(-float(x * x + y * y) * .22) * (exp(-abs(z - z0) / (z0 * .06 + .1)) + 1e-3);
          s += texture(tSrc, u) * k; w += k; }
        o = s / w; }`;

export class Pipeline {
  readonly gl: THREE.WebGLRenderer;
  scale = 1;
  maxPixels = 3.6e6;
  adaptive = true;
  gpuMs = 0;
  ring = new THREE.Vector4(0, 0, 0, -1);
  ringWidth = 14; /** How much of the colour the ring takes. */ ringInk = 1;
  inkBase = 0;
  /** White lines on black instead of ink on paper, 0 to 1. */
  negative = 0;
  /** Where the walker is in a picture too wide to find them in: their spot in the world, and how plainly it shows. */
  readonly who = new THREE.Vector4(0, 0, 0, 0);
  fade = 0;
  fadeColor = new THREE.Color('#efe6d2');
  shadowReach = 24;
  private g!: THREE.WebGLRenderTarget;
  private lit!: THREE.WebGLRenderTarget;
  private ao!: THREE.WebGLRenderTarget; private ao2!: THREE.WebGLRenderTarget;
  private vol!: THREE.WebGLRenderTarget; private vol2!: THREE.WebGLRenderTarget;
  private ldr!: THREE.WebGLRenderTarget;
  private bloom: THREE.WebGLRenderTarget[] = [];
  private sh0: THREE.WebGLRenderTarget; private sh1: THREE.WebGLRenderTarget; private shI: THREE.WebGLRenderTarget;
  private shCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 600);
  private tri: THREE.Mesh; private fsScene = new THREE.Scene(); private fsCam = new THREE.Camera();
  private m: Record<string, THREE.ShaderMaterial> = {};
  private skyMesh: THREE.Mesh;
  private look = LOOK;
  private size = new THREE.Vector2();
  private timer: { ext: any; pending: WebGLQuery[]; free: WebGLQuery[] } | null = null;
  private pu: Record<string, THREE.IUniform>;
  private frameTimes: number[] = [];
  /** For a frame that is late now and then: how many were in the last few windows, and the last step taken for it. */
  private missed = 0; private windows = 0; private still = 900; private eased: { missed: number; scale: number } | null = null;
  /** What `adapt` remembers: frames to wait, the highest scale allowed and for how long, how long the next holds last, and the step it is trying out. */
  private cool = 0; private top = 1; private hold = 0; private trial = 300; private idle = 900; private late = 0; private rose = 0; private doubt = false; private from: { mean: number; scale: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.gl.autoClear = false;
    this.gl.info.autoReset = false;
    this.gl.toneMapping = THREE.NoToneMapping;
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    U.uNoise.value = makeNoiseTexture();
    this.sh0 = this.shadowTarget(); this.sh1 = this.shadowTarget(); this.shI = this.shadowTarget(1024); U.uShadowI.value = this.shI.depthTexture;
    U.uShadow0.value = this.sh0.depthTexture; U.uShadow1.value = this.sh1.depthTexture;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new THREE.Mesh(geo); this.tri.frustumCulled = false; this.fsScene.add(this.tri);
    this.skyMesh = new THREE.Mesh(geo); this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = 1e6;
    this.pu = {
      ...U,
      tColor: { value: null }, tRaw: { value: null }, tGeo: { value: null }, tDepth: { value: null }, tAo: { value: null }, tVol: { value: null },
      tSrc: { value: null }, tBloom: { value: null }, tFront: { value: null },
      uTexel: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2() },
      uInvProj: { value: new THREE.Matrix4() }, uInvView: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() },
      uNearFar: { value: new THREE.Vector2() },
      uMist: { value: new THREE.Vector4() }, uMistColor: { value: new THREE.Color() }, uShafts: { value: 0.5 },
      uAoTint: { value: new THREE.Color() }, uAoR: { value: 1.6 },
      uGrade: { value: new THREE.Vector4() }, uShadowTint: { value: new THREE.Color() }, uHighTint: { value: new THREE.Color() },
      uPrint: { value: new THREE.Vector4() }, uPaper: { value: new THREE.Color() }, uInkC: { value: new THREE.Color() },
      uRing: { value: this.ring }, uRingW: { value: 14 }, uRingK: { value: 1 }, uInkBase: { value: 0 }, uNeg: { value: 0 }, uWho: { value: new THREE.Vector4() }, uFade: { value: new THREE.Vector4() },
      uBloomK: { value: 0.5 },
    };
    const ctx = this.gl.getContext() as WebGL2RenderingContext;
    const ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2');
    if (ext) this.timer = { ext, pending: [], free: [] };
    this.buildPasses();
  }

  private shadowTarget(size = 2048) {
    const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    return new THREE.WebGLRenderTarget(size, size, { depthTexture: d, format: THREE.RedFormat, type: THREE.UnsignedByteType });
  }

  private pass(name: string, frag: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) {
    this.m[name] = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: this.pu, vertexShader: FULLSCREEN_VERT,
      fragmentShader: `${COMMON}
        in vec2 vUv;
        uniform sampler2D tColor, tGeo, tDepth, tAo, tVol, tSrc, tBloom, tFront;
        uniform vec2 uTexel, uDir, uNearFar; uniform mat4 uInvProj, uInvView, uProj;
        vec3 viewPos(vec2 uv, float d){ vec4 q = uInvProj * vec4(vec3(uv, d) * 2. - 1., 1.); return q.xyz / q.w; }
        float linZ(float d){ float z = d * 2. - 1.; return 2. * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
        ${frag}`,
      depthTest: false, depthWrite: false, ...extra,
    });
  }

  private buildPasses() {
    this.pass('ao', /* glsl */ `
      layout(location=0) out vec4 o; uniform float uAoR;
      void main(){
        float R0 = uAoR * uUnit; float d = texture(tDepth, vUv).r; if (d >= 1.) { o = vec4(1., linZ(d), 0., 1.); return; }
        vec3 P = viewPos(vUv, d); vec3 N = octDec(texture(tGeo, vUv).rg);
        vec3 V = normalize(-P);
        float rpx = R0 * uProj[1][1] * .5 / -P.z;           // radius in uv units of height
        rpx = min(rpx, .16);
        float asp = uTexel.x / uTexel.y;
        float a0 = ign(gl_FragCoord.xy) * PI; float j = fract(ign(gl_FragCoord.yx + 17.) + .5);
        float vis = 0.;
        for (int k = 0; k < 2; k++) {
          float a = a0 + float(k) * PI / 2.; vec2 dir = vec2(cos(a) * asp, sin(a));
          vec3 dv = vec3(cos(a), sin(a), 0.);
          vec3 oDir = normalize(dv - V * dot(dv, V)); vec3 ax = cross(oDir, V);
          vec3 pn = N - ax * dot(N, ax); float pl = length(pn);
          float sg = sign(dot(oDir, pn)); float nA = sg * acos(sat(dot(pn, V) / max(pl, 1e-4)));
          float h1 = cos(nA + PI * .5), h2 = cos(nA - PI * .5);
          for (int s = 1; s <= 4; s++) {
            float t = (float(s) - 1. + j) / 4.; t = t * t * rpx + uTexel.y * 1.5;
            vec2 u1 = vUv + dir * t, u2 = vUv - dir * t;
            vec3 s1 = viewPos(u1, textureLod(tDepth, u1, 0.).r) - P, s2 = viewPos(u2, textureLod(tDepth, u2, 0.).r) - P;
            float l1 = max(length(s1), 1e-5), l2 = max(length(s2), 1e-5);
            h1 = max(h1, mix(-1., dot(s1, V) / l1, sat(1.6 - l1 / R0 * 1.4)));
            h2 = max(h2, mix(-1., dot(s2, V) / l2, sat(1.6 - l2 / R0 * 1.4)));
          }
          float b1 = acos(clamp(h1, -1., 1.)), b2 = -acos(clamp(h2, -1., 1.));
          b1 = nA + min(b1 - nA, PI * .5); b2 = nA + max(b2 - nA, -PI * .5);
          vis += pl * .25 * (-cos(2. * b1 - nA) + cos(nA) + 2. * b1 * sin(nA) - cos(2. * b2 - nA) + cos(nA) + 2. * b2 * sin(nA));
        }
        o = vec4(sat(vis / 2.), -P.z, 0., 1.);
      }`);
    this.pass('aoBlur', /* glsl */ `
      layout(location=0) out vec4 o;
      void main(){
        vec2 c = texture(tSrc, vUv).rg; float s = c.r, w = 1.;
        for (int i = -3; i <= 3; i++) { if (i == 0) continue;
          vec2 q = texture(tSrc, vUv + uDir * uTexel * float(i)).rg;
          float k = exp(-float(i * i) * .12) * exp(-abs(q.g - c.g) / (c.g * .02 + .05)); s += q.r * k; w += k; }
        o = vec4(s / w, c.g, 0., 1.);
      }`);
    this.air({});
    this.pass('volBlur', VOL_BLUR);
    this.pass('light', /* glsl */ `
      layout(location=0) out vec4 o; uniform vec3 uAoTint;
      void main(){
        float d = texture(tDepth, vUv).r; gl_FragDepth = d;
        vec3 c = texture(tColor, vUv).rgb;
        float a = texture(tAo, vUv).r, z = linZ(d); vec4 v = texture(tVol, vUv);
        // both are half as fine as the picture. Where something fades, near and far take turns from pixel to pixel, and each looks for its own among the nearest nine
        vec2 e = .5 / vec2(textureSize(tColor, 0));
        if (min(min(texture(tColor, vUv + e).a, texture(tColor, vUv - e).a), min(texture(tColor, vUv + e * vec2(1., -1.)).a, texture(tColor, vUv + e * vec2(-1., 1.)).a)) < .999) {
          ivec2 most = textureSize(tAo, 0) - 1, at = ivec2(vUv * vec2(most + 1)); float w = 0.; a = 0.; v = vec4(0.);
          for (int i = 0; i < 9; i++) { ivec2 o2 = ivec2(i % 3 - 1, i / 3 - 1), q = clamp(at + o2, ivec2(0), most); vec2 s = texelFetch(tAo, q, 0).rg; float k = exp(-.4 * float(o2.x * o2.x + o2.y * o2.y)) * (exp(-abs(s.g - z) / (z * .03 + .05 * uUnit)) + 1e-4); a += s.r * k; v += texelFetch(tVol, q, 0) * k; w += k; }
          a /= w; v /= w; }
        if (d < 1.) { a = mix(1., a, exp(-z / uUnit * .006));
          c *= mix(mix(uAoTint, vec3(1.), .25), vec3(1.), pow(a, 1.35)); }
        c = c * v.a + v.rgb;
        o = vec4(c, 1.);
      }`, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.pass('down', /* glsl */ `
      layout(location=0) out vec4 o;
      void main(){ vec2 t = uTexel;
        vec3 a = texture(tSrc, vUv + t * vec2(-1., -1.)).rgb + texture(tSrc, vUv + t * vec2(1., -1.)).rgb + texture(tSrc, vUv + t * vec2(-1., 1.)).rgb + texture(tSrc, vUv + t * vec2(1., 1.)).rgb;
        vec3 c = texture(tSrc, vUv).rgb; c = c * .5 + a * .125;
        if (uDir.x > .5) { float l = max(max(c.r, c.g), c.b); c *= smoothstep(.7, 2.2, l); c = min(c, vec3(18.)); if ((floatBitsToUint(l) & 0x7f800000u) == 0x7f800000u) c = vec3(0.); }   // one broken pixel must not bloom over the whole picture
        o = vec4(c, 1.); }`);
    this.pass('up', /* glsl */ `
      layout(location=0) out vec4 o;
      void main(){ vec2 t = uTexel; vec3 s = vec3(0.);
        s += texture(tSrc, vUv + t * vec2(-1., 0.)).rgb + texture(tSrc, vUv + t * vec2(1., 0.)).rgb + texture(tSrc, vUv + t * vec2(0., 1.)).rgb + texture(tSrc, vUv + t * vec2(0., -1.)).rgb;
        s = s * 2. + texture(tSrc, vUv + t * vec2(-1., 1.)).rgb + texture(tSrc, vUv + t).rgb + texture(tSrc, vUv - t).rgb + texture(tSrc, vUv + t * vec2(1., -1.)).rgb;
        o = vec4((s + texture(tSrc, vUv).rgb * 4.) / 16. * uDir.x, 1.); }`, { blending: THREE.AdditiveBlending, transparent: true });
    this.pass('final', /* glsl */ `uniform sampler2D tRaw;
      layout(location=0) out vec4 o;
      uniform vec4 uGrade; uniform vec3 uShadowTint, uHighTint, uPaper, uInkC; uniform vec4 uPrint; uniform vec4 uRing, uWho; uniform float uRingW, uRingK, uInkBase, uNeg, uBloomK; uniform vec4 uFade;
      vec3 curve(vec3 x){ return x * (2.2 * x + .1) / (x * (2.1 * x + .72) + .17); }
      void main(){
        vec3 c = texture(tColor, vUv).rgb; vec4 g = texture(tGeo, vUv); float d = texture(tDepth, vUv).r;
        // water in front: the line work of whatever lies below it must not be printed on top
        float df = texture(tFront, vUv).r; bool wet = df < d - 1e-7; if (wet) { d = df; g.a = 0.; }
        float z = linZ(d);
        // contour: normal breaks and depth creases
        vec2 t = uTexel; float e = 0.;
        if (d < 1. && !wet) {
          float dl = linZ(texture(tDepth, vUv - vec2(t.x, 0.)).r), dr = linZ(texture(tDepth, vUv + vec2(t.x, 0.)).r);
          float du = linZ(texture(tDepth, vUv + vec2(0., t.y)).r), dd = linZ(texture(tDepth, vUv - vec2(0., t.y)).r);
          float cr = max(max(dl + dr - 2. * z, du + dd - 2. * z), 0.) / z;
          vec3 n0 = octDec(g.rg);
          float nd = 0.;
          nd = max(nd, 1. - dot(n0, octDec(texture(tGeo, vUv + vec2(t.x, 0.)).rg)));
          nd = max(nd, 1. - dot(n0, octDec(texture(tGeo, vUv + vec2(0., t.y)).rg)));
          e = max(smoothstep(.02, .09, cr), smoothstep(.25, .75, nd) * .8);
        }
        // what fades is a grain in the picture and carries how much of it is left. Among the nine pixels round this one are some of it and some of what is behind it. Both are averaged over twenty-five and mixed by that number, so no grain is left, and no contour either
        ivec2 at = ivec2(gl_FragCoord.xy), most = textureSize(tRaw, 0) - 1; float a = 1.; for (int i = 0; i < 9; i++) a = min(a, texelFetch(tRaw, clamp(at + ivec2(i % 3 - 1, i / 3 - 1), ivec2(0), most), 0).a);
        if (a < .998) { float al[25], top = 0.; for (int i = 0; i < 25; i++) { al[i] = texelFetch(tRaw, clamp(at + ivec2(i % 5 - 2, i / 5 - 2), ivec2(0), most), 0).a; a = min(a, al[i]); if (al[i] < .998) top = max(top, al[i]); }
          vec3 front = vec3(0.), back = front; vec2 gf = vec2(0.), gb = gf; float wf = 0., wb = 0., near = 0., mine = 0., own = a > .5 ? 2. * a - 1. : max(0., 1. - 2. * top); own = 12. * pow(own, 6.);   // where all of it is barely there or barely gone, a pixel can speak for itself and the hatching stays sharp. How much of the thing is about is counted without that
          for (int i = 0; i < 25; i++) { ivec2 o2 = ivec2(i % 5 - 2, i / 5 - 2), q = clamp(at + o2, ivec2(0), most); vec3 s = texelFetch(tColor, q, 0).rgb; s /= 1. + luma(s); vec2 h = texelFetch(tGeo, q, 0).ba;   // weighed as they will look: a glowing point would spread over all of them
            float w = exp(-.3 * float(o2.x * o2.x + o2.y * o2.y)), f = (1. - al[i]) / (1. - a); near += w; if (al[i] < .998) mine += w; if (i == 12) w += own; f *= w; w -= f; front += s * f; gf += h * f; wf += f; back += s * w; gb += h * w; wb += w; }
          float k = wb > .01 ? a * mix(sat(2. * mine / near / mix(.14, .86, a)), 1., smoothstep(.9, .98, a)) : 1.; c = mix(back / max(wb, .01), front / wf, k); c /= 1. - luma(c); g.ba = mix(gb / max(wb, .01), gf / wf, k); if (wet) g.a = 0.; e = 0.;
          float z0 = z, z1 = z; for (int i = 0; i < 9; i++) { float q = linZ(texelFetch(tDepth, clamp(at + ivec2(i % 3 - 1, i / 3 - 1), ivec2(0), most), 0).r); z0 = min(z0, q); z1 = max(z1, q); } z = mix(z1, z0, a); }
        float far = exp(-z / uUnit * .009);
        c += texture(tBloom, vUv).rgb * uBloomK;
        c *= uGrade.x;
        // engraving lives in the shadows of the coloured image
        float lum = luma(c); float shadeK = 1. - smoothstep(.12, 1.1, lum);
        c *= mix(1., mix(.45, 1., g.b), g.a * uPrint.x * mix(.35, 1., shadeK));
        c *= 1. - e * uPrint.y * far * step(.001, g.a + .5);
        float l = luma(c);
        c *= mix(uShadowTint, uHighTint, smoothstep(.0, .9, l));
        c = mix(vec3(l), c, .9); c = curve(c); float l2 = luma(c); c = mix(vec3(l2), c, uGrade.z * 1.14);
        c = sat(c); c = pow(c, vec3(1. / 2.2));
        c = mix(c, c * c * (3. - 2. * c), (uGrade.y - 1.) * 3.);
        vec2 q = vUv - .5; c *= 1. - dot(q, q) * uPrint.z * 1.3;
        float gr = hash12(gl_FragCoord.xy + .5) * .6 + texture(uNoise, vec3(gl_FragCoord.xy / 97., .3)).b * .4;
        c *= 1. + (gr - .5) * .045;
        // pure print
        float k = uInkBase;
        if (uRing.w > 0.) { vec3 wp = (uInvView * vec4(viewPos(vUv, min(d, .99999)), 1.)).xyz; float r = min(distance(wp, uRing.xyz), 400.);
          k = max(k, uRingK * smoothstep(uRing.w - uRingW, uRing.w - uRingW * .35, r) * (1. - smoothstep(uRing.w - .25, uRing.w, r))); }
        if (k > 0.) {
          float ln = wet ? smoothstep(.02, .35, l) * .6 + .4 : g.b; ln *= 1. - e; float fd = exp(-z / uUnit * .004); ln = mix(1., ln, d < 1. ? mix(.45, 1., fd) : .8);
          vec3 pr = mix(uInkC, uPaper, mix(ln, 1. - ln, uNeg)) * (1. + (gr - .5) * .1);
          c = mix(c, pr, k);
        }
        // a lamp's glow and a thin ring, both of one size however far the eye is
        if (uWho.w > 0.) { float r = length((vUv - uWho.xy) / uTexel) / uWho.z, a = fwidth(r) * .8;
          c += vec3(1., .74, .4) * (exp(-r * r * 5.) * .75 + exp(-r * 1.6) * .16) * uWho.w * (1. - k); c = mix(c, mix(vec3(1., .93, .78), uInkC, k), (1. - smoothstep(.045, .045 + a, abs(r - 1.))) * uWho.w * .6); }
        c = mix(c, uFade.rgb, uFade.a);
        o = vec4(c + (ign(gl_FragCoord.xy) - .5) / 255., 1.);
      }`);
    this.pass('fxaa', /* glsl */ `
      layout(location=0) out vec4 o;
      float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
      void main(){ vec2 t = uTexel; vec3 m = texture(tSrc, vUv).rgb;
        float lM = L(m), a = L(texture(tSrc, vUv + t * vec2(-.5, -.5)).rgb), b = L(texture(tSrc, vUv + t * vec2(.5, -.5)).rgb), c = L(texture(tSrc, vUv + t * vec2(-.5, .5)).rgb), d = L(texture(tSrc, vUv + t * vec2(.5, .5)).rgb);
        float mn = min(lM, min(min(a, b), min(c, d))), mx = max(lM, max(max(a, b), max(c, d)));
        vec3 r = m;
        if (mx - mn > max(.05, mx * .11)) {
          vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
          float rd = max((a + b + c + d) * .03, 1. / 128.); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + rd), -6., 6.) * t;
          vec3 A = .5 * (texture(tSrc, vUv - dir / 6.).rgb + texture(tSrc, vUv + dir / 6.).rgb);
          vec3 B = A * .5 + .25 * (texture(tSrc, vUv - dir * .5).rgb + texture(tSrc, vUv + dir * .5).rgb);
          float lB = L(B); r = lB < mn || lB > mx ? A : B;
        }
        o = vec4(r, 1.); }`);
  }

  /** The air of a world: shafts of light and rolling mist. */
  private airOf = '';
  private air(ws: WorldShader) {
    const own = ws.aside ?? ''; if (this.m.vol && own === this.airOf) return; this.airOf = own; this.m.vol?.dispose();
    this.pass('vol', /* glsl */ `
      layout(location=0) out vec4 o; uniform vec4 uMist; uniform vec3 uMistColor; uniform float uShafts;
      ${SHADOW}${own ? ws.common ?? '' : ''}${ws.aside ?? 'vec3 aside(vec3 d){ return vec3(0.); }'}
      float billow(vec3 q){ vec4 a = texture(uNoise, q * vec3(1., 1.5, 1.)); vec4 b = texture(uNoise, q * 2.63 + .37); return a.r * .42 + a.g * a.g * .5 + b.g * .2 + (texture(uNoise, q * 7.1).g - .5) * .07 - .08; }
      float sh1(vec3 p, vec3 by){
        ${own && ws.indoors ? `if (${ws.indoors}) { vec3 q = (uShadowMI * vec4(p, 1.)).xyz * .5 + .5; return texture(uShadowI, q); }` : ''}
        p += by;
        vec3 a = (uShadowM0 * vec4(p, 1.)).xyz * .5 + .5;
        if (all(lessThan(abs(a - .5), vec3(.49)))) return texture(uShadow0, a);
        vec3 b = (uShadowM1 * vec4(p, 1.)).xyz * .5 + .5;
        if (any(greaterThan(abs(b - .5), vec3(.49)))) return 1.;
        return texture(uShadow1, b);
      }
      void main(){
        float d = texture(tDepth, vUv).r;
        vec3 vp = viewPos(vUv, d); vec3 wp = (uInvView * vec4(vp, 1.)).xyz;
        vec3 rd = wp - uEye, by = aside(rd), E = uEye + by; float tE = length(rd); rd /= tE;
        float s = max(dot(rd, uSunDir), 0.);
        float ph = .22 + .5 * pow(s, 4.) + 1.4 * pow(s, 24.);
        float j = ign(gl_FragCoord.xy);
        vec3 L = vec3(0.); float T = 1.;
        // sun shafts through clear air, near field
        if (uShafts > 0.) {
          float tm = min(tE, 70. * uUnit); float sum = 0.;
          for (int i = 0; i < 14; i++) { float t = (float(i) + j) / 14.; t = t * t * tm; sum += sh1(uEye + rd * t, by) * (2. * (float(i) + j) / 14.) ; }
          L += uSunColor * ph * (sum / 14.) * (1. - exp(-tm / uUnit * .012)) * uShafts;
        }
        // rolling mist with a top surface
        if (uMist.x > 0.) {
          float top = uMist.y + 14.; float t0 = 0., t1 = min(tE, 420.);
          if (abs(rd.y) > 1e-4) { float h = (top - E.y) / rd.y; if (E.y > top) { t0 = rd.y < 0. ? h : 1e9; } else if (rd.y > 0.) t1 = min(t1, h); }
          if (t0 < t1) {
            float len = min(t1 - t0, 260.);
            for (int i = 0; i < 26; i++) {
              float a = float(i) / 26., b = float(i + 1) / 26.; float ta = t0 + a * a * len, tb = t0 + b * b * len; float dt = tb - ta;
              vec3 p = E + rd * mix(ta, tb, j);
              vec3 q = p * uMist.w + vec3(uTime * .004, 0., uTime * .0026);
              float n = billow(q);
              float h = (uMist.y + (n - .5) * 26. - p.y) * uMist.z;
              float den = uMist.x * smoothstep(0., 1., h) * (1. + max(h - 1., 0.) * .4);
              if (den < 1e-4) continue;
              vec3 q2 = (p + uSunDir * 7.) * uMist.w + vec3(uTime * .004, 0., uTime * .0026);
              float n2 = billow(q2);
              float lit = sat(.34 + (n - n2) * 3.6 + (p.y - uMist.y) * .022);
              vec3 c = uMistColor * (mix(uSkyAmb * .75, uMidAmb, sat(lit * 1.2)) + uSunColor * (.05 + .16 * lit + ph * .4 * lit) * mix(.35, 1., sh1(p, vec3(0.))));
              float a1 = 1. - exp(-den * dt);
              L += T * a1 * c; T *= 1. - a1; if (T < .01) break;
            }
          }
        }
        o = vec4(L, T);
      }`, { uniforms: { ...this.pu, ...(own ? ws.uniforms : {}) } });
  }

  /** Swap in the sky of a world and its look. */
  /** The sky hangs in the scene of the world but belongs to the engine. */
  clearSky() { this.skyMesh.removeFromParent(); }
  setWorld(look: Look, ws: WorldShader) {
    this.cool = this.hold = this.late = this.rose = 0; this.top = 1; this.trial = 300; this.idle = 900; this.doubt = false; this.from = null; this.frameTimes.length = this.missed = this.windows = 0; this.still = 900; this.eased = null;   // another place, another load
    this.air(ws); this.look = look; this.clearSky(); (this.skyMesh.material as THREE.Material).dispose();
    this.skyMesh.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...this.pu, ...(ws.uniforms ?? {}) }, depthTest: true, depthWrite: false, depthFunc: THREE.LessEqualDepth,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: `${COMMON}${ws.common ?? ''}${ws.sky ?? SKY_DEFAULT}${HATCH}
        in vec2 vUv; uniform mat4 uInvProj, uInvView;
        layout(location=0) out vec4 oColor; layout(location=1) out vec4 oGeo;
        void main(){ vec4 q = uInvProj * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize((uInvView * vec4(q.xyz / q.w, 0.)).xyz);
          vec3 c = skyColor(d); oColor = vec4(min(c, vec3(60.)), 1.);
          float l = luma(c); float tone = l / (l + .35) * 1.15;
          float w = (texture(uNoise, d * .8 + uTime * .001).r - .5) * .16;
          float ln = hatchLines((d.y + w) * 40., sat(.95 - tone) * .8, 0.);
          oGeo = vec4(.5, .5, ln, 0.); }`,
    });
    this.applyLook(look);
  }

  applyLook(l: Look) {
    this.look = l;
    U.uSunDir.value.set(...l.sunDir).normalize();
    U.uSunColor.value.copy(lin(l.sunColor, l.sunPower));
    U.uSkyAmb.value.copy(lin(l.skyAmb, l.ambPower)); U.uMidAmb.value.copy(lin(l.midAmb, l.ambPower)); U.uLowAmb.value.copy(lin(l.lowAmb, l.ambPower));
    U.uZenith.value.copy(lin(l.zenith, l.skyPower)); U.uHorizon.value.copy(lin(l.horizon, l.skyPower)); U.uNadir.value.copy(lin(l.nadir, l.skyPower));
    U.uCloud.value.set(...l.cloud); U.uCloudTint.value.copy(lin(l.cloudTint, l.skyPower));
    U.uFogColor.value.copy(lin(l.fogColor, l.skyPower)); U.uFog.value.set(...l.fog);
    const p = this.pu;
    p.uMist.value.set(...l.mist); p.uMistColor.value.copy(lin(l.mistColor)); p.uShafts.value = l.shafts;
    p.uAoTint.value.copy(lin(l.aoTint)); p.uAoR.value = l.aoRadius;
    p.uGrade.value.set(l.exposure, l.contrast, l.saturation, 0);
    p.uShadowTint.value.copy(lin(l.shadowTint)); p.uHighTint.value.copy(lin(l.highTint));
    p.uPrint.value.set(l.hatch, l.outline, l.vignette, 0);
    // print colours are applied after the display curve
    p.uPaper.value.set(l.paper).convertLinearToSRGB(); p.uInkC.value.set(l.ink).convertLinearToSRGB();
    p.uBloomK.value = l.bloom;
  }

  resize(w: number, h: number, dpr: number) {
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    this.gl.setPixelRatio(1); this.gl.setSize(cw, ch, false);
    const cap = Math.min(1, Math.sqrt(this.maxPixels / (cw * ch)));
    this.allocate(Math.max(320, Math.round(cw * cap * this.scale)), Math.max(180, Math.round(ch * cap * this.scale)));
    this.outSize = [w, h, dpr];
  }
  private outSize: [number, number, number] = [1, 1, 1];

  private allocate(w: number, h: number) {
    if (this.size.x === w && this.size.y === h) return;
    this.size.set(w, h);
    for (const t of [this.g, this.lit, this.ao, this.ao2, this.vol, this.vol2, this.ldr, ...this.bloom]) t?.dispose();
    const HF = THREE.HalfFloatType, L = THREE.LinearFilter, N = THREE.NearestFilter;
    const depth = () => { const d = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = N; return d; };
    this.g = new THREE.WebGLRenderTarget(w, h, { count: 2, samples: 4, type: HF, minFilter: L, magFilter: L, depthTexture: depth() });
    this.g.textures[1].type = THREE.UnsignedByteType; this.g.textures[1].minFilter = this.g.textures[1].magFilter = N;
    this.lit = new THREE.WebGLRenderTarget(w, h, { type: HF, minFilter: L, magFilter: L, depthTexture: depth() });
    const hw = w >> 1, hh = h >> 1;
    const half = (type: THREE.TextureDataType, ww = hw, hhh = hh) => new THREE.WebGLRenderTarget(ww, hhh, { type, minFilter: L, magFilter: L, depthBuffer: false });
    this.ao = half(HF); this.ao2 = half(HF); this.vol = half(HF); this.vol2 = half(HF);
    this.ldr = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, minFilter: L, magFilter: L, depthBuffer: false });
    this.bloom = [];
    for (let i = 0, a = hw, b = hh; i < 6; i++, a >>= 1, b >>= 1) this.bloom.push(half(HF, Math.max(2, a), Math.max(2, b)));
    U.uHatchPx.value = Math.max(3.2, h / 1080 * 4.6);
  }

  get internalSize() { return [this.size.x, this.size.y] as const; }

  private run(name: string, target: THREE.WebGLRenderTarget | null) {
    this.tri.material = this.m[name];
    this.gl.setRenderTarget(target);
    this.gl.render(this.fsScene, this.fsCam);
  }

  private shadow(scene: THREE.Scene, target: THREE.WebGLRenderTarget, center: THREE.Vector3, reach: number, M: THREE.Matrix4, casters: THREE.Mesh[], layer: number = LAYER.shadow) {
    const c = this.shCam, D = 260 * U.uUnit.value;
    c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = D * 2;
    c.up.set(0, 1, 0); if (Math.abs(U.uSunDir.value.y) > .98) c.up.set(0, 0, 1);
    c.position.copy(center).addScaledVector(U.uSunDir.value, D); c.lookAt(center); c.updateMatrixWorld(); c.updateProjectionMatrix();
    // snap to texels so edges do not crawl. A room carries its shadows with it when it moves, and nothing else is in them
    const p = center.clone().applyMatrix4(c.matrixWorldInverse), px = reach * 2 / target.width;
    const right = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1);
    const o = new THREE.Vector3(0, 0, 0).applyMatrix4(c.matrixWorldInverse);
    if (layer === LAYER.shadow) c.position.addScaledVector(right, (((o.x - p.x) % px) + px) % px * -1).addScaledVector(up, (((o.y - p.y) % px) + px) % px * -1);
    c.updateMatrixWorld();
    M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    c.layers.set(layer);
    this.gl.setRenderTarget(target); this.gl.clear(false, true, false);
    for (const k of casters) { k.userData.main = k.material; k.material = (k.material as InkMaterial).shadowTwin!; }
    this.gl.render(scene, c);
    for (const k of casters) k.material = k.userData.main;
  }

  /** Where a world is no larger than this, its far shadows cover all of it and stay where they are. Else they go along with the walker. */
  ground: { c: THREE.Vector3; r: number } | null = null;
  private casters: THREE.Mesh[] = [];
  collect(scene: THREE.Scene) {
    this.casters = [];
    scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.noShadow && (m.material as InkMaterial).shadowTwin) { m.layers.enable(LAYER.shadow); this.casters.push(m); } });
  }

  /** Draws everything there is in a scene once, seen or not, so that no program is built and no picture sent while someone walks. In pieces it says after each one how much of it the card has finished, below nought for "ask again next frame". */
  *warm(scene: THREE.Scene, draw: (own: boolean) => void, pieces = 0): Generator<number> {
    const undo: (() => void)[] = [], all: THREE.InstancedMesh[] = []; scene.traverse((o) => { const m = o as THREE.InstancedMesh, { visible, frustumCulled, count, layers: { mask } } = m; all.push(m); undo.push(() => { m.visible = visible; m.frustumCulled = frustumCulled; m.layers.mask = mask; if (m.isInstancedMesh) m.count = count; }); });
    const show = () => { for (const m of all) { m.visible = true; m.frustumCulled = false; if (m.isInstancedMesh && !m.count) m.count = 1; } for (const m of this.casters) m.layers.enable(LAYER.shadow); };
    if (pieces) {
      const masks = all.map((m) => m.layers.mask), size = Math.ceil(all.length / pieces), waiting: (() => boolean)[] = []; let done = 0; const settled = () => { while (waiting.length && waiting[0]()) { waiting.shift(); done++; } return done / pieces; };
      for (let at = 0; at < all.length; at += size) { show(); all.forEach((m, k) => { m.layers.mask = k >= at && k < at + size ? masks[k] : 0; }); draw(false); waiting.push(this.drawn()); for (let part = settled(); ; part = settled()) { if (waiting.length < 3) { yield part || -0; break; } yield -part; } }
      while (waiting.length) yield -settled(); all.forEach((m, k) => { m.layers.mask = masks[k]; });
    }
    for (const own of [true, false]) { show(); draw(own); }   // a world's own way of drawing hides things again
    undo.forEach((f) => f());
  }
  /** Where the driver compiles beside the game it is handed the programs a scene needs beforehand, a few at a time: all at once it would let no picture through until the last was done. Elsewhere there is nothing to be gained by that, and each is built when it is first drawn with. */
  *programs(scene: THREE.Scene, cam: THREE.Camera): Generator<number> {
    const gl = this.gl, ctx = gl.getContext() as WebGL2RenderingContext, beside = ctx.getExtension('KHR_parallel_shader_compile'); if (!beside) return;
    const known = new Set<unknown>(), busy = new Set<WebGLProgram>(), first = new Set<THREE.Material>(), jobs: (() => void)[] = [];
    for (const name in this.m) jobs.push(() => { this.tri.material = this.m[name]; gl.setRenderTarget(name === 'fxaa' ? null : this.ldr); gl.compile(this.fsScene, this.fsCam); });
    const one = (m: THREE.Mesh, as: THREE.Material, target: THREE.WebGLRenderTarget, c: THREE.Camera) => { if (first.has(as)) return; first.add(as); jobs.push(() => { const own = m.material; m.material = as; gl.setRenderTarget(target); gl.compile(m, c, scene); m.material = own; }); };
    scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !Array.isArray(m.material)) one(m, m.material, this.g, cam); }); for (const k of this.casters) one(k, (k.material as InkMaterial).shadowTwin!, this.sh0, this.shCam);
    for (let n = 0; n < jobs.length;) {
      for (const p of busy) if (ctx.isContextLost() || ctx.getProgramParameter(p, beside.COMPLETION_STATUS_KHR)) busy.delete(p); if (busy.size >= 6) { yield -n / jobs.length; continue; }
      jobs[n++](); for (const p of gl.info.programs ?? []) if (!known.has(p)) { known.add(p); busy.add((p as unknown as { program: WebGLProgram }).program); } gl.setRenderTarget(null); yield n / jobs.length;
    }
    while (busy.size) { for (const p of busy) if (ctx.isContextLost() || ctx.getProgramParameter(p, beside.COMPLETION_STATUS_KHR)) busy.delete(p); if (busy.size) yield -1; }
  }
  /** Whether the card has drawn everything it was given up to now. */
  drawn() { const ctx = this.gl.getContext() as WebGL2RenderingContext, s = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0); ctx.flush(); return () => { if (!s) return true; const q = ctx.clientWaitSync(s, 0, 0); if (q === ctx.TIMEOUT_EXPIRED) return false; ctx.deleteSync(s); return true; }; }

  /** `drawOpaque` lets a world add stencil portals; default draws the scene once. */
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, shadowCenter: THREE.Vector3, drawOpaque?: (gl: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) => void, room?: Room | null, drawClear = drawOpaque && room ? drawOpaque : undefined) {
    const gl = this.gl, p = this.pu;
    gl.info.reset();
    this.beginTimer();
    if (this.skyMesh.parent !== scene) scene.add(this.skyMesh);
    U.uEye.value.setFromMatrixPosition(cam.matrixWorld);
    p.uInvProj.value.copy(cam.projectionMatrixInverse); p.uProj.value.copy(cam.projectionMatrix); p.uInvView.value.copy(cam.matrixWorld);
    p.uNearFar.value.set(cam.near, cam.far);

    this.skyMesh.visible = false;
    const r0 = this.shadowReach * U.uUnit.value, r1 = this.ground?.r ?? Math.max(r0 * 4.2, 110 * U.uUnit.value);
    U.uShadowP.value.set(r0 * 2 / 2048, r1 * 2 / 2048, 2.4, 1);
    room?.swap(true);
    this.shadow(scene, this.sh0, shadowCenter, r0, U.uShadowM0.value, this.casters);
    this.shadow(scene, this.sh1, this.ground?.c ?? shadowCenter, r1, U.uShadowM1.value, this.casters);
    if (room) { room.swap(false); this.shadow(scene, this.shI, room.c, room.r, U.uShadowMI.value, this.casters, LAYER.indoors); }
    this.skyMesh.visible = true;

    gl.setRenderTarget(this.g); gl.setClearColor(0, 1); gl.clear(true, true, true);
    cam.layers.set(LAYER.opaque);
    if (drawOpaque) drawOpaque(gl, cam); else gl.render(scene, cam);

    p.tColor.value = p.tRaw.value = this.g.textures[0]; p.tGeo.value = this.g.textures[1]; p.tDepth.value = this.g.depthTexture;
    p.uTexel.value.set(1 / this.ao.width, 1 / this.ao.height);
    this.run('ao', this.ao);
    p.tSrc.value = this.ao.texture; p.uDir.value.set(1, 0); this.run('aoBlur', this.ao2);
    p.tSrc.value = this.ao2.texture; p.uDir.value.set(0, 1); this.run('aoBlur', this.ao);
    p.tAo.value = this.ao.texture;
    this.run('vol', this.vol); p.tSrc.value = this.vol.texture; this.run('volBlur', this.vol2); p.tVol.value = this.vol2.texture;
    this.run('light', this.lit);

    cam.layers.set(LAYER.clear);
    this.skyMesh.visible = false; if (drawClear) drawClear(gl, cam); else gl.render(scene, cam); this.skyMesh.visible = true;
    cam.layers.set(LAYER.opaque);

    let src: THREE.Texture = this.lit.texture, sw = this.size.x, sh = this.size.y;
    this.bloom.forEach((b, i) => { p.tSrc.value = src; p.uTexel.value.set(1 / sw, 1 / sh); p.uDir.value.set(i ? 0 : 1, 0); this.run('down', b); src = b.texture; sw = b.width; sh = b.height; });
    for (let i = this.bloom.length - 1; i > 0; i--) { const b = this.bloom[i]; p.tSrc.value = b.texture; p.uTexel.value.set(1 / b.width, 1 / b.height); p.uDir.value.set(.85, 0); this.run('up', this.bloom[i - 1]); }
    p.tBloom.value = this.bloom[0].texture;

    p.tColor.value = this.lit.texture; p.tFront.value = this.lit.depthTexture; p.uTexel.value.set(1 / this.size.x, 1 / this.size.y);
    p.uRingW.value = this.ringWidth; p.uRingK.value = this.ringInk; p.uInkBase.value = this.inkBase; p.uNeg.value = this.negative;
    { const at = V3.set(this.who.x, this.who.y, this.who.z).project(cam); p.uWho.value.set(at.x * .5 + .5, at.y * .5 + .5, this.size.y / 62, at.z < 1 ? this.who.w : 0); }
    p.uFade.value.set(this.fadeColor.r, this.fadeColor.g, this.fadeColor.b, this.fade);
    const fc = this.fadeColor.clone().convertLinearToSRGB(); p.uFade.value.set(fc.r, fc.g, fc.b, this.fade);
    this.run('final', this.ldr);
    p.tSrc.value = this.ldr.texture; this.run('fxaa', null);
    this.endTimer();
  }

  /** Textures the transparent stage (water, glass) may sample. */
  get sceneTextures() { return { color: () => this.g.textures[0], depth: () => this.g.depthTexture! }; }
  get passUniforms() { return this.pu; }

  private active: WebGLQuery | null = null;
  private beginTimer() {
    const t = this.timer; if (!t || t.pending.length > 4) return;
    const ctx = this.gl.getContext() as WebGL2RenderingContext;
    this.active = t.free.pop() ?? ctx.createQuery()!; ctx.beginQuery(t.ext.TIME_ELAPSED_EXT, this.active);
  }
  private endTimer() {
    const t = this.timer; if (!t) return;
    const ctx = this.gl.getContext() as WebGL2RenderingContext;
    if (this.active) { ctx.endQuery(t.ext.TIME_ELAPSED_EXT); t.pending.push(this.active); this.active = null; }
    while (t.pending.length && ctx.getQueryParameter(t.pending[0], ctx.QUERY_RESULT_AVAILABLE)) {
      const q = t.pending.shift()!; if (!ctx.getParameter(t.ext.GPU_DISJOINT_EXT)) { const ms = ctx.getQueryParameter(q, ctx.QUERY_RESULT) / 1e6; this.gpuMs = this.gpuMs ? this.gpuMs * .9 + ms * .1 : ms; }
      t.free.push(q);
    }
  }

  /** Resolution gives way before frame rate does. Call once per real frame with the raw rAF interval. */
  adapt(intervalMs: number) {
    if (!this.adaptive || intervalMs > 200) return;
    this.frameTimes.push(intervalMs); if (this.cool > 0) this.cool--; if (this.hold > 0 && !--this.hold) { this.top = 1; this.eased = null; }
    if (this.frameTimes.length < 45) return;
    const s = [...this.frameTimes].sort((a, b) => a - b), p90 = s[(s.length * .9) | 0], mean = s.reduce((a, b) => a + b) / s.length; this.frameTimes.length = 0;
    if (this.cool > 0) return;
    // Safari and Firefox round their clocks to whole milliseconds, so an even 60 fps reads as 16, 17 and now and then 18
    const slow = mean > 19, even = p90 < 18.5, k = this.scale;
    // Only late frames count. A GPU timer is no help: Safari has none, and on Metal it was seen to read more than a whole frame takes.
    // So trying has to tell. A step down halves the pixels, so if they are what is late the frames come at least a fifth sooner; if not, the machine is slow for a reason of its own and all of them come back.
    // Up in small steps; the first one that costs frames is taken back, and the next try waits twice as long. Nothing is decided on a single bad moment.
    if (slow) { this.missed = this.windows = 0; this.eased = null;
      if (++this.late < 2) return; this.late = 0; const from = this.from, rose = this.rose; this.from = null; this.rose = 0;
      if (rose) { this.top = rose; this.hold = this.trial = Math.min(this.trial * 2, 28800); this.doubt = true; this.rescale(rose, 20); }
      else if (this.doubt) { this.doubt = false; this.top = 1; this.hold = 0; this.trial = 300; }
      else if (from && mean > from.mean * .8) this.rescale(from.scale, this.idle = Math.min(this.idle * 2, 7200));
      else if (k > .5) { this.from = { mean, scale: from?.scale ?? k }; this.rescale(k * .7, 20); }
    } else if (!this.ease(s.filter((x) => x > 25).length)) {
      this.late = 0; this.from = null; this.doubt = false; if (this.rose) { this.rose = 0; if (this.top < 1) this.cool = 150; else { this.cool = 45; this.trial = 300; } return; }
      if (even && k < this.top - .015) { this.rose = k; this.rescale(Math.min(this.top, k * 1.06), 20); }
    }
  }
  /**
   * The mean is good and yet one frame in thirty comes late: a picture that only just does not fit. One or two small steps down are enough.
   * They are held for a while and taken back if as many come late as before. Says whether the resolution should be left alone for now.
   */
  private ease(missed: number) {
    this.missed += missed; if (++this.windows < 4) return this.eased !== null;
    const n = this.missed, was = this.eased, k = this.scale, from = was?.scale ?? k; this.missed = this.windows = 0;
    if (n < 6) return false;
    this.rose = 0;
    if (was && n > was.missed * .67) { this.eased = null; this.top = 1; this.hold = 0; this.rescale(from, this.idle = Math.min(this.idle * 2, 7200)); return true; }
    if (k <= Math.max(.5, from * .85)) return false;
    this.eased = { missed: n, scale: from }; this.top = k * .9; this.hold = this.still = Math.min(this.still * 2, 14400); this.rescale(this.top, 20); return true;
  }
  private rescale(k: number, cool: number) {
    k = Math.max(.45, Math.min(1, k)); if (Math.abs(k - this.scale) <= .015) return;
    this.scale = k; this.cool = cool; this.resize(...this.outSize);
  }
}
