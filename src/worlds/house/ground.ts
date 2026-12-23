import { OUTER, R, T } from './shell';

/** What the three far sides share: their light, and the ground of each. Coordinates along a far floor are called (a, b), as in shell.ts. */
const f = (x: number) => x.toFixed(3);

/** Out there the light comes from the moon and the snow; every far floor has its own idea of what is above it. */
export const OUTSIDE_LIGHT = /* glsl */ `
vec3 farUp(vec3 w){ vec3 v = max(${f(R)} - w, 0.); return v / max(length(v), 1e-3); }
void worldLight(vec3 wp, vec3 N, inout vec3 sun, inout vec3 amb, inout float shadow){
  float k = smoothstep(${f(-T * .25)}, ${f(-T * .8)}, min(wp.x, min(wp.y, wp.z))); if (k <= 0.) return;
  vec3 u = farUp(wp), q = u * u; float h = -dot(N, u);
  vec3 up = q.y * vec3(.15, .13, .3) + q.x * vec3(.09, .17, .17) + q.z * vec3(.2, .22, .42), mid = q.y * vec3(.12, .075, .15) + q.x * vec3(.09, .1, .1) + q.z * vec3(.16, .13, .24), low = q.y * vec3(.09, .06, .13) + q.x * vec3(.05, .1, .1) + q.z * vec3(.24, .2, .33);
  amb = mix(amb, h > 0. ? mix(mid, up, h) : mix(mid, low, -h), k); }
`;
/** Colour that each far floor lends to what stands on it. */
export const OUTSIDE_FILL = /* glsl */ `
  float fk = smoothstep(${f(-T * .25)}, ${f(-T * .8)}, min(vW.x, min(vW.y, vW.z))); vec3 fh = exp(-abs(min(vW, 0.) + ${f(T)}) / 4.) * step(vW, vec3(${f(-T * .5)}));
  room = mix(room, fh.y * vec3(.07, .05, .13) + fh.x * vec3(.03, .1, .1) + fh.z * vec3(.12, .1, .2), fk);`;

export const GROUND = (o: { melt: [number, number, number][]; paths: [number, number][][] }) => /* glsl */ `
{ vec3 nn = max(${f(R)} - vW, 0.); nn /= max(length(nn), 1e-3); float top = max(nn.x, max(nn.y, nn.z)), second = nn.x + nn.y + nn.z - top - min(nn.x, min(nn.y, nn.z));
#define ARC(c, r) ((c) > ${f(R)} ? (c) : ${f(R)} - ${f(OUTER)} * atan(r))
  float seam = (top - second) * ${f(OUTER * .7071)};
  if (nn.y == top) { // the yard: setts laid in slow waves, ink trodden into them
    vec2 q = vec2(ARC(vW.z, nn.z / nn.y), ARC(vW.x, nn.x / nn.y)); vec2 u = q / vec2(.42, .29); u.y += .55 * sin(u.x * .31) + .3 * sin(u.x * .13 + 1.); float r0 = floor(u.y); u.x += .5 * mod(r0, 2.) + hash11(r0) * .3; vec2 id = vec2(floor(u.x), r0), c = fract(u) - .5; float h = hash12(id), d = length(max(abs(c) - vec2(.33, .28), 0.)), st = smoothstep(.17, .1, d);
    vec3 stone = mix(vec3(.12, .115, .2), vec3(.27, .24, .36), h) * (.85 + g2 * 1.2); stone = mix(stone, vec3(.36, .3, .38), step(.9, h) * .6);
    float n = texture(uNoise, vec3(q * .045, .3)).r, n2 = texture(uNoise, vec3(q * .11, .7)).r; vec3 dye = n2 > .5 ? vec3(.42, .035, .045) : vec3(.03, .06, .36); float spill = smoothstep(.6, .64, n + g2 * .06); stone = mix(stone, dye, spill * .6);
    s.albedo = mix(vec3(.035, .03, .06), stone, st); float wet = smoothstep(.55, .66, texture(uNoise, vec3(q * .07 + 4., .1)).r); s.rough = mix(.75, .16, max(wet, spill * .7) * (.4 + .6 * st)); s.albedo *= 1. - wet * .3;
    s.N = normalize(s.N + (vec3(0., 0., 1.) * c.x + vec3(1., 0., 0.) * c.y) * st * .5 * (1. - wet * .6)); }
  else if (nn.x == top) { // the roof: glazed tiles like the scales of a carp
    vec2 q = vec2(ARC(vW.y, nn.y / nn.x), ARC(vW.z, nn.z / nn.x)); vec2 u = q.yx / vec2(.62, .4); float r0 = floor(u.y) + 1.; float x0 = fract(u.x + .5 * mod(r0, 2.)) - .5, lo = r0 - sqrt(max(.25 - x0 * x0, 0.)) * 1.5; float r = u.y > lo ? r0 : r0 - 1.;
    float ux = u.x + .5 * mod(r, 2.), x1 = fract(ux) - .5, e = u.y - (r - sqrt(max(.25 - x1 * x1, 0.)) * 1.5), h = hash12(vec2(floor(ux), r) + 7.); vec3 gl = mix(vec3(.022, .075, .062), vec3(.055, .165, .105), h); gl = mix(gl, vec3(.17, .25, .11), step(.88, h)); gl = mix(gl, vec3(.4, .11, .055), step(.955, h));
    float band = step(.5, fract(r / 14.)) * step(fract(r / 14.), .57); gl = mix(gl, vec3(.5, .34, .13), band * .7);
    s.albedo = gl * (.8 + .5 * smoothstep(.0, .9, e) + g1 * .5) * mix(.25, 1., smoothstep(.02, .1, e)) + vec3(.35, .27, .1) * smoothstep(.2, .12, e) * smoothstep(.05, .1, e) * .5; s.rough = .2 + h * .22; s.metal = band * .4;
    s.N = normalize(s.N + vec3(0., -.22, 0.) * smoothstep(.5, .0, e) + vec3(0., 0., x1 * .5) + (h - .5) * .08); }
  else { // the winter side: snow over the underside of the garden
    vec2 q = vec2(ARC(vW.x, nn.x / nn.z), ARC(vW.y, nn.y / nn.z)); float e = .12; vec3 s0 = vec3(q * .12, .2); float a0 = texture(uNoise, s0).r + texture(uNoise, s0 * 4.3).r * .22, ax = texture(uNoise, s0 + vec3(e * .12, 0., 0.)).r + texture(uNoise, (s0 + vec3(e * .12, 0., 0.)) * 4.3).r * .22, ay = texture(uNoise, s0 + vec3(0., e * .12, 0.)).r + texture(uNoise, (s0 + vec3(0., e * .12, 0.)) * 4.3).r * .22;
    float pd = 1e3; ${o.paths.map((q) => `{ vec2 P[${q.length}] = vec2[](${q.map(([a, b]) => `vec2(${f(a)}, ${f(b)})`).join(', ')}); for (int i = 0; i + 1 < ${q.length}; i++) { vec2 ab = P[i + 1] - P[i], ap = q - P[i]; pd = min(pd, length(ap - ab * sat(dot(ap, ab) / dot(ab, ab)))); } }`).join(' ')}
    float trod = smoothstep(1.15, .5, pd + (a0 - .6) * 1.2); vec3 M[${o.melt.length}] = vec3[](${o.melt.map((m) => `vec3(${m.map(f).join(', ')})`).join(', ')}); float bare = 0.; for (int i = 0; i < ${o.melt.length}; i++) bare = max(bare, smoothstep(M[i].z + .5, M[i].z - .35, length(q - M[i].xy) + (a0 - .6) * 2.2));
    vec3 snow = mix(vec3(.5, .53, .68), vec3(.62, .64, .76), smoothstep(.3, .9, a0)); snow = mix(snow, vec3(.36, .36, .5) * (.8 + g2 * 1.6), trod * .75); vec3 loam = mix(vec3(.05, .028, .024), vec3(.13, .07, .045), sat(g2 * 2. + .5)); s.albedo = mix(snow, loam, bare); s.rough = mix(.8, .95, bare);
    s.N = normalize(s.N - (vec3(ax - a0, 0., 0.) + vec3(0., ay - a0, 0.)) / e * mix(.55, .5, bare)); vec2 gc = floor(q * 26.); float gh = hash12(gc); float gt = step(.982, gh) * pow(abs(fract(gh * 71. + dot(V, vec3(3.1, 2.3, 1.7))) - .5) * 2., 6.); s.emissive += vec3(.75, .85, 1.) * gt * (1. - bare) * smoothstep(16., 4., dist) * .8; s.hatch *= .55; }
  // copper flashing where one far floor turns into the next
  float fl = smoothstep(.36, .33, seam); if (fl > 0.) { s.albedo = mix(s.albedo, mix(vec3(.12, .3, .26), vec3(.45, .2, .09), sat(g1 * 2.5 + .45)) * (.8 + g2), fl); s.metal = mix(s.metal, .55, fl); s.rough = mix(s.rough, .42, fl); s.albedo *= mix(1., .35, smoothstep(.03, .0, abs(seam - .3)) + smoothstep(.02, .0, seam)); }
}`;

/** The moon, low over the yard, high over the roof. */
export const MOON: [number, number, number] = [-.8, -.47, -.37];
export const MOON_SKY = /* glsl */ `
vec3 moon(vec3 d, vec3 c){ vec3 m = normalize(vec3(${MOON.map(f).join(', ')})); float a = acos(clamp(dot(d, m), -1., 1.)); c += vec3(.2, .2, .34) * exp(-a * 7.) + vec3(.35, .33, .4) * exp(-a * 26.);
  if (a < .115) { float k = a / .11, sh = texture(uNoise, d * 2.6 + 1.3).r, cr = texture(uNoise, d * 9. + .4).r; vec3 b = mix(vec3(.62, .58, .6), vec3(1.25, 1.16, 1.), smoothstep(.36, .62, sh * .8 + cr * .2)); b *= .55 + .45 * sqrt(max(0., 1. - k * k)); c = mix(c, b, smoothstep(.111, .109, a)); }
  return c; }
`;
