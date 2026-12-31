/** GLSL shared by every surface, sky and post pass. */

export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
precision highp sampler2DShadow;
#define PI 3.14159265359
#define sat(x) clamp(x, 0.0, 1.0)
uniform float uTime;
uniform float uUnit;     // world length of one felt metre
uniform vec3 uEye;
uniform vec3 uFocus;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmb;
uniform vec3 uMidAmb;
uniform vec3 uLowAmb;
uniform vec3 uFogColor;
uniform vec4 uFog;       // density, height falloff, base height, sun scatter
uniform sampler3D uNoise;
uniform vec4 uW;         // free per-world parameters
uniform vec4 uW2;

/** A power whose base may fall a hair below nought by rounding, which plain pow leaves undefined. */
float pw(float x, float e){ return pow(max(x, 0.), e); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec4 noise3(vec3 p){ return texture(uNoise, p); }
float fbm3(vec3 p){ return texture(uNoise, p).r * .6 + texture(uNoise, p * 2.7 + .31).r * .28 + texture(uNoise, p * 6.1 + .17).r * .12; }
vec2 octEnc(vec3 n){ n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 e = n.z >= 0. ? n.xy : (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return e * .5 + .5; }
vec3 octDec(vec2 e){ e = e * 2. - 1.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.); n.xy += vec2(n.x >= 0. ? -t : t, n.y >= 0. ? -t : t); return normalize(n); }
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
`;

/**
 * What covers the walker in the picture fades, in the shape of their outline, and so does what hangs right before the lens.
 * The nearer the lens something stands between eye and walker, the more of the picture it takes, so the wider it fades: a roof, an arch, a pillar. A ceiling or a wall that has both on the same side of it is not between them.
 * A rail, a rope or a post hides nobody. Those stay whole, unless one hangs so near the lens that it would.
 * Nothing is cut. Walls hold the eye on the walker's side of them, so this is for what the eye may pass: posts, railings, branches, awnings.
 * A wall beside the walker hides nothing and stays whole: the outline fits them closely.
 * uCut: how close to the lens leaves and cloth are gone, on or off, how much wider near the lens, and 1 where only what hangs right before it goes. Anything but leaves and cloth gives way only when it all but touches it.
 */
export const STAYS = /* glsl */ `
uniform vec4 uCut, uFeet;
const float THIN = 4.;
// how many metres a point in the picture is outside the walker: a hat with two points, and a cloak that widens to its hem. x and y from the middle of them, c and s how far one looks from the side and from above
float beside(float x, float y, float c, float s){
  float hat = (length(vec2(x / .36, (y - .54 * c) / (.24 * c + .16 * s))) - 1.) * .3, k = clamp((.3 * c - y) / (1.16 * c + .01), 0., 1.), w = mix(.15, .39, k), low = -.86 * c;
  float cloak = y > .55 * c ? 9. : y > low ? x - w : (length(vec2(x / .39, (y - low) / (.39 * s + .05))) - 1.) * .3;
  return min(hat, cloak);
}
float stays(vec3 w, vec3 n, bool leaf, bool thin, bool inner){
  vec3 d = w - uEye, f = uFocus - uEye; float fl = length(f); f /= fl; float t = dot(d, f), up = dot(w, uFeet.xyz) - uFeet.w;
  // where it is seen, measured beside the walker and in outlines of the walker
  vec3 o = (d - f * t) * fl / max(t, .02 * uUnit) / uUnit, u = uFeet.xyz - f * dot(uFeet.xyz, f); float c = min(length(u), 1.); u /= max(c, .2); float y = dot(o, u), x = length(o - u * y);
  float between = leaf ? 1. : smoothstep(-.3 * uUnit, .2 * uUnit, -dot(uFocus - w, n) * sign(dot(uEye - w, n)));   // the sides of a post go with its front
  float wide = thin ? 0. : uCut.z * between * (1. - smoothstep(.4, .7, t / fl)) * (fl / max(t, .15 * fl) - 1.), oval = smoothstep(.76, 1., length(vec2(x / .6, y / 1.05)) / (1. + wide));
  float a = leaf ? oval : mix(smoothstep(.0, .045, beside(x, y, c, sqrt(1. - c * c))), oval, smoothstep(0., .3, wide));   // close to them in their own outline, nearer the lens in a wider and simpler one
  if (thin) a = max(a, smoothstep(.2, .35, t / fl));
  float end = inner ? fl : fl - .16 * uUnit; a = max(a, smoothstep(end - .27 * uUnit, end, t));   // of a bush cut open the inside goes as well
  if (dot(uEye, uFeet.xyz) > uFeet.w) a = max(a, 1. - smoothstep(0., .3, up / uUnit));   // the ground they stand on
  if (!leaf) a = max(a, (1. - smoothstep(.75, 1.15, up / uUnit)) * (1. - smoothstep(-.45, -.15, y)));   // and what is low, a wall, a tread or a floor they have come down from, where it is only their legs that it hides
  return min(max(a, uCut.w), smoothstep(.45, 1., length(d) / (uCut.x * (leaf ? 1. : .17))));
}
/** A crown between eye and walker opens up round the line from the one to the other: wide near the eye, and further on no wider than it takes to see them well. A tree beside that line keeps its leaves, or every tree one walks past would lose them. From far off the tree is what one looks at, and it stays whole, but for what hangs right before the lens. */
float parts(vec3 w){
  vec3 d = w - uEye, f = uFocus - uEye; float fl = length(f); f /= fl; float t = dot(d, f), k = t / fl;
  if (uCut.w > .5) return 1.;
  float r = mix(.42, .1, smoothstep(.08, .7, k)); return max(max(smoothstep(.78, .96, k), smoothstep(r, r * 1.5 + .04, length(d - f * t) / max(t, .02 * uUnit)) * smoothstep(1.4, 3., t / uUnit)), smoothstep(19., 29., fl / uUnit) * smoothstep(9., 17., length(d) / uUnit));
}
`;

/** Default sky: gradient, sun, engraved cloud bands. Worlds replace skyColor() when they need something else. */
export const SKY_DEFAULT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uNadir;
uniform vec4 uCloud;     // cover, sharpness, scale, brightness
uniform vec3 uCloudTint;
vec3 skyBase(vec3 d){
  float h = d.y;
  vec3 c = mix(uHorizon, uZenith, 1. - exp(-max(h, 0.) * 3.2));
  c = mix(c, uNadir, 1. - exp(-max(-h, 0.) * 5.));
  float s = max(dot(d, uSunDir), 0.);
  c += uSunColor * (pow(s, 6.) * .05 + pow(s, 48.) * .14);
  return c;
}
vec3 skyColor(vec3 d){
  vec3 c = skyBase(d);
  float s = max(dot(d, uSunDir), 0.);
  float up = d.y;
  if (uCloud.x > 0. && up > -.02) {
    vec2 q = d.xz / (up + .22) * uCloud.z;
    vec3 p = vec3(q * .055, uTime * .0012);
    float w = texture(uNoise, p * .7).r;
    float n = texture(uNoise, p + vec3(w * .12, 0., 0.)).r * .62 + texture(uNoise, p * vec3(2.6, 2.1, 1.) + .4).r * .28 + texture(uNoise, p * vec3(7., 5., 1.)).r * .1;
    float cov = smoothstep(1. - uCloud.x, 1. - uCloud.x + uCloud.y, n);
    float n2 = texture(uNoise, p + vec3(uSunDir.xz * .02, 0.) + vec3(w * .12, 0., 0.)).r;
    float lit = sat(.55 + (n - n2) * 5.);
    vec3 cc = mix(uCloudTint * .55, uCloudTint * 1.15 + uSunColor * .05, lit) * uCloud.w;
    cc += uSunColor * pow(s, 10.) * .25 * (1. - cov * .6);
    c = mix(c, cc, cov * smoothstep(-.02, .16, up) * .92);
  }
  c += uSunColor * smoothstep(.99962, .99985, s) * 7.;
  return c;
}
`;

export const SHADOW = /* glsl */ `
uniform highp sampler2DShadow uShadow0;
uniform highp sampler2DShadow uShadow1;
uniform mat4 uShadowM0;
uniform mat4 uShadowM1;
uniform highp sampler2DShadow uShadowI;
uniform mat4 uShadowMI;
uniform vec4 uShadowP;   // texel world size 0/1, softness, strength
const vec2 VOGEL[10] = vec2[10](
  vec2(.2236, 0.), vec2(-.2856, .2616), vec2(.0437, -.4981), vec2(.3600, .4696), vec2(-.6608, -.1168),
  vec2(.6244, -.3989), vec2(-.2115, .7774), vec2(-.3808, -.7776), vec2(.8526, .3462), vec2(-.8957, .3772));
float shadowTap(highp sampler2DShadow m, vec3 c, float r, float a){
  float s = 0.; float ca = cos(a), sa = sin(a); mat2 R = mat2(ca, sa, -sa, ca);
  for (int i = 0; i < 10; i++) s += texture(m, vec3(c.xy + R * VOGEL[i] * r, c.z));
  return s * .1;
}
float innerShadow(vec3 wp, vec3 n, float dither){ float ndl = dot(n, uSunDir); if (ndl < -.02) return 0.; vec3 c = (uShadowMI * vec4(wp + n * .015 * (1.4 + 2.6 * (1. - sat(ndl))), 1.)).xyz * .5 + .5; return shadowTap(uShadowI, c, 2.4 / 2048., dither * 6.2831); }
float sunShadow(vec3 wp, vec3 n, float dither){
  float ndl = sat(dot(n, uSunDir));
  float off = 1.4 + 2.6 * (1. - ndl);
  vec4 a = uShadowM0 * vec4(wp + n * uShadowP.x * off, 1.);
  vec3 c0 = a.xyz * .5 + .5;
  vec2 e = abs(c0.xy - .5) * 2.;
  float edge = max(e.x, e.y);
  float ang = dither * 6.2831;
  if (edge < .97 && c0.z < 1.) {
    float s = shadowTap(uShadow0, c0, uShadowP.z / 2048., ang);
    if (edge < .86) return s;
    vec3 c1 = (uShadowM1 * vec4(wp + n * uShadowP.y * off, 1.)).xyz * .5 + .5;
    return mix(s, shadowTap(uShadow1, c1, 1.3 / 2048., ang), smoothstep(.86, .97, edge));
  }
  vec3 c1 = (uShadowM1 * vec4(wp + n * uShadowP.y * off, 1.)).xyz * .5 + .5;
  vec2 far = abs(c1.xy - .5); float rim = max(far.x, far.y); if (rim > .495 || c1.z > 1.) return 1.;
  return mix(shadowTap(uShadow1, c1, 1.3 / 2048., ang), 1., smoothstep(.41, .495, rim));   // further off nothing is known of any shadow, and that must not show as a line
}
`;

/** Engraved line work. p and n live in the space of the object, so lines stay glued to moving or bent surfaces. */
export const HATCH = /* glsl */ `
uniform float uHatchPx;
/** How much c changes from one pixel to the next. A derivative means nothing inside a branch, so it is taken before one. */
float spread(float c){ return length(vec2(dFdx(c), dFdy(c))) + 1e-6; }
float hatchLines(float c, float fw, float width, float wob){
  float o = log2(fw * uHatchPx);
  float fo = floor(o), t = o - fo;
  float s = exp2(-fo);
  float x = c * s + wob;
  // two octaves cross-fade: every second line thins out as the surface recedes
  float d = abs(fract(x) - .5) * 2.;           // 0 on the line centre
  float even = step(.5, fract(x * .5));
  float w = width * mix(1., even * 2., smoothstep(.35, 1., t));
  float aa = fw * s * 2.;
  return smoothstep(w - aa, w + aa, d);        // 1 paper, 0 ink
}
float hatchLines(float c, float width, float wob){ return hatchLines(c, spread(c), width, wob); }
float engrave(vec3 p, vec3 n, float tone){
  vec3 a = pow(abs(n), vec3(6.)); a /= a.x + a.y + a.z + 1e-5;
  float wob = (texture(uNoise, p * .11).r - .5) * .9;
  float t1 = sat((.86 - tone) * 1.05);
  float t2 = sat((.46 - tone) * 1.5);
  float t3 = sat((.2 - tone) * 2.2);
  float side = a.x + a.z;
  float r = 1.; vec3 px = dFdx(p), py = dFdy(p); bool lies = a.y > side;
  // walls carry level lines, floors carry diagonal lines; every factor is a multiple of .1, so a period of 100 units is seamless
  float wall = hatchLines(p.y, t1 * .74, wob);
  float floorL = hatchLines((p.x + p.z) * .7, t1 * .66, wob);
  r *= mix(floorL, wall, step(a.y, side));
  if (t2 > 0.) { vec3 k = lies ? vec3(.7, 0., -.7) : a.x > a.z ? vec3(0., .6, .8) : vec3(.8, .6, 0.); r *= hatchLines(dot(p, k), length(vec2(dot(px, k), dot(py, k))) + 1e-6, t2 * .72, wob); }
  if (t3 > 0.) { vec3 k = lies ? vec3(1., 0., 0.) : a.x > a.z ? vec3(0., -.6, .8) : vec3(.8, -.6, 0.); r *= hatchLines(dot(p, k), length(vec2(dot(px, k), dot(py, k))) + 1e-6, t3 * .7, wob); }
  return r;
}
`;

export const LIGHTING = /* glsl */ `
#define MAX_LAMPS 10
uniform vec4 uLampPos[MAX_LAMPS];   // xyz, radius
uniform vec3 uLampCol[MAX_LAMPS];
uniform int uLampN;
vec3 ambient(vec3 n){
  float u = n.y;
  return u > 0. ? mix(uMidAmb, uSkyAmb, u) : mix(uMidAmb, uLowAmb, -u);
}
vec3 applyFog(vec3 c, vec3 wp){
  vec3 v = wp - uEye; float d = length(v); vec3 dir = v / max(d, 1e-4);
  float k = uFog.y;
  float dy = v.y * k;
  float integ = abs(dy) > 1e-3 ? (1. - exp(-dy)) / dy : 1.;
  float od = uFog.x * d * exp(-clamp((uEye.y - uFog.z) * k, -4., 40.)) * integ;
  float f = 1. - exp(-max(od, 0.));
  float s = max(dot(dir, uSunDir), 0.);
  vec3 fc = mix(uFogColor, skyBase(dir), .55) + uSunColor * pow(s, 9.) * uFog.w;
  return mix(c, fc, sat(f));
}
float ggx(float nh, float r){ float a = r * r; a *= a; float d = nh * nh * (a - 1.) + 1.; return a / (PI * d * d); }
`;

export const FULLSCREEN_VERT = /* glsl */ `
out vec2 vUv;
void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }
`;
