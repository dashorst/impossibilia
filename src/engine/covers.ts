/*
 * What is in the way in a gate, and how it goes: a little more with every thing that is found. One for every place.
 *
 * Each says for a point q of the opening, in radii from its middle, how far that lies within what is still there (`s`, above nought is covered) and what is seen there (`c`,
 * its own colour, before any light falls on it). `k` runs from nought, all of it there, to one, all of it gone. Where s goes through nought is the edge, which shines a little.
 */
const HASH = 'float h1(float n){ return fract(sin(n * 91.345) * 47453.5453); }';
export interface Cover { /** float cover(vec2 q, float k, out vec3 c) */ glsl: string; /** How much light there is on it besides the sky and the sun of the place. */ light?: number; /** How strongly its edge shines. */ edge?: number }
/** Nothing at all. */
export const NONE: Cover = { glsl: 'float cover(vec2 q, float k, out vec3 c){ c = vec3(0.); return -1.; }' };
/** A moon that is eclipsed. */
export const MOON: Cover = { glsl: `float cover(vec2 q, float k, out vec3 c){ float x = 2.08 * pow(1. - k, 1.15), sea = texture(uNoise, vec3(q * .23 + .31, .2)).r * .6 + texture(uNoise, vec3(q * .61, .7)).r * .4;
  c = mix(vec3(.62, .66, .7), vec3(1., .96, .86), smoothstep(.34, .62, sea)) * (.35 + .65 * sqrt(max(0., 1. - dot(q, q)))); return length(q - vec2(x, -.12 * x)) - 1.02; }` };
/** The treads of a winding stair, seen from above. They go one by one, all the way round. */
export const TREADS: Cover = { light: .02, glsl: `${HASH} float cover(vec2 q, float k, out vec3 c){ const float N = 20.; float a = fract(atan(q.x, q.y) / 6.2831853 + 1.), i = floor(a * N), f = fract(a * N), r = length(q), gone = k * N, g = clamp(gone - i, 0., 1.);
  c = mix(vec3(.52, .34, .15), vec3(.66, .46, .21), h1(i + 3.)) * (.62 + .42 * f) * (1. - .28 * (i / N)); c *= 1. - .5 * smoothstep(.93, .985, r); c = mix(c, vec3(.42, .13, .06), smoothstep(.012, .0, abs(r - .8) - .035) * .8);
  float edge = (f - g) * 6.2831853 / N * max(r, .06); if (r < .17) { c = vec3(.62, .43, .2) * (.7 + 1.6 * r); return k < .999 ? .17 - r + .001 : -1.; } return i + 1. <= gone ? -1. : edge; }` };
/** A case of books. Every find empties a shelf, and between them one sees through already. */
export const BOOKS: Cover = { light: .05, glsl: `${HASH} float cover(vec2 q, float k, out vec3 c){ float y = (1. - q.y) * 2., j = floor(y), v = 1. - fract(y), x = (q.x + 1.) * 12. + h1(j + 5.) * .7, i = floor(x), u = fract(x), id = i + j * 37.;
  float gone = k * 4. - j, high = .56 + .3 * h1(id), wide = .5 - .06 * h1(id + 9.); bool there = gone < .12 + .5 * i / 24. + .36 * h1(id + 2.);
  float book = min(wide - abs(u - .5), 0.) + min((high - v) * 3., .4) , board = .055 - v; bool shelf = k * 4. < j + 1.02;
  float n = h1(id + 21.); c = n < .24 ? vec3(.49, .15, .12) : n < .44 ? vec3(.16, .33, .24) : n < .64 ? vec3(.13, .24, .4) : n < .8 ? vec3(.56, .36, .16) : n < .93 ? vec3(.72, .6, .4) : vec3(.24, .14, .2);
  c *= .5 + .5 * sqrt(max(0., 1. - pow(abs(u - .5) / .5, 2.))); if (abs(v - high * .82) < .022 || abs(v - high * .3) < .022) c = mix(c, vec3(.85, .62, .28), .8);
  c *= vec3(1.75, 1.08, .62); float s = -1.; if (there && abs(u - .5) < wide && v < high) s = .05; if (shelf && v < .055) { s = .05; c = vec3(.34, .19, .11) * (.7 + 6. * v); } return s; }` };
/** A sheet that tears open from the middle. */
export const TEAR: Cover = { light: .12, edge: 0, glsl: `float cover(vec2 q, float k, out vec3 c){ float r = length(q); vec2 d = q / max(r, 1e-3); float n = texture(uNoise, vec3(d * .37 + .5, k * .11)).r - .5, m = texture(uNoise, vec3(d * 1.9, .3 + k * .23)).r - .5, t = k <= 0. ? -.2 : mix(.06, 1.32, pow(k, .85)) * (1. + .75 * n + .22 * m), s = r - t;
  c = vec3(.93, .87, .74); float ring = abs(fract(r * 4.) - .5); c *= 1. - .55 * step(ring, .035) * step(.35, fract(atan(q.x, q.y) * 6.2)); float w = .035 + .03 * m; c = mix(c, vec3(1., .985, .94), smoothstep(w + .012, w, s)); c *= 1. - .32 * smoothstep(.012, .0, abs(s - w) - .004); return s; }` };
/** Blossom that has blown into it. It goes petal by petal. */
export const PETALS: Cover = { light: .3, glsl: `${HASH} float leaf(vec2 q, float id, out vec2 f){ f = fract(q) - .5; float a = h1(id) * 6.28, c = cos(a), s = sin(a); f = mat2(c, s, -s, c) * (f + .16 * (vec2(h1(id + 3.), h1(id + 5.)) - .5)); return .56 - length(vec2(f.x * 1.25, f.y)) - .1 * smoothstep(.1, .0, abs(f.x)) * smoothstep(.2, .5, f.y); }
  float cover(vec2 q, float k, out vec3 c){ float s = -1.; c = vec3(1.); for (int j = 0; j < 4; j++) { vec2 g = q * 4.6 + vec2(.5 * float(j & 1), .5 * float(j >> 1)) + float(j) * 3.17, i = floor(g), f; float id = i.x * 7.1 + i.y * 31.7 + float(j) * 113., l = leaf(g, id, f); if (h1(id + 9.) * .96 < k || l < s) continue; if (l > 0. || s < 0.) { s = min(l, .3); float n = h1(id + 21.); c = mix(n < .35 ? vec3(1., .97, .95) : n < .8 ? vec3(.98, .72, .8) : vec3(.93, .5, .64), vec3(.9, .34, .48), smoothstep(.15, -.5, f.y) * .5); c *= .74 + .5 * smoothstep(-.02, .22, l) - .1 * h1(id + 2.); } } return s * .6; }` };
/** Louvres. With every find some of the slats turn on their edge, from the bottom up. */
export const LOUVRES: Cover = { light: .22, edge: .4, glsl: `float cover(vec2 q, float k, out vec3 c){ const float N = 16.; float y = (q.y + 1.) * .5 * N, i = floor(y), f = fract(y), up = clamp(k * N * 1.02 - i, 0., 1.), half0 = .5 - .5 * up, m = abs(f - .5), stile = .035 - abs(q.x); c = vec3(.08, .27, .62) * (.62 + .55 * (1. - f)); c *= 1. - .5 * smoothstep(.34, .5, m) * (1. - up); float s = (half0 - m) * 2. / N * 2.; if (up >= 1.) s = -1.; if (k < .995 && stile > 0.) { s = max(s, stile); c = vec3(.1, .32, .7) * (.7 + 9. * stile); } return s; }` };
/** The two mazes, one drawn in the other. Its cells go one after the other. */
export const CELLS: Cover = { light: .24, glsl: `${HASH} float cover(vec2 q, float k, out vec3 c){ vec2 p = q * 5.2, r = vec2(1., 1.7320508), h = r * .5, a = mod(p, r) - h, b = mod(p - h, r) - h, g = dot(a, a) < dot(b, b) ? a : b, id = p - g; float n = h1(id.x * 3.3 + id.y * 17.9 + 4.), e = .5 - max(abs(g.x), dot(abs(g), vec2(.5, .8660254))); if (n * .97 < k) return -max(.02, .1 * e);
  float w = sin(p.x * 2.1 + 1.3 * sin(p.y * 1.7)) + cos(p.y * 2.3 + sin(p.x)), l = abs(fract(w * 2.6) - .5); c = mix(vec3(.86, .56, .6), vec3(.98, .86, .66), smoothstep(.06, .02, l)); c = mix(vec3(.62, .3, .16), c, smoothstep(.05, .085, e)); return e * .19 + .002; }` };
/** The pavement of the disc, five sides and four to a corner. It goes from the rim inwards, where the most of it is, and the middle last. */
export const PAVING: Cover = { light: .16, glsl: `float cover(vec2 q, float k, out vec3 c){ const float O = 1.7989074, R = 1.4953488; vec2 z = q * .985; if (dot(z, z) > .995) z *= .997 / length(z); float n = 0.; for (int i = 0; i < 28; i++) { float a = atan(z.y, z.x), s = floor(a / 1.2566371 + .5) * 1.2566371; vec2 m = O * vec2(cos(s), sin(s)), d = z - m; float l = dot(d, d); if (l >= R * R) break; z = m + d * R * R / l; n += 1.; }
  float a = atan(z.y, z.x), s = floor(a / 1.2566371 + .5) * 1.2566371, e = length(z - O * vec2(cos(s), sin(s))) - R, t = mod(n, 3.); c = t < .5 ? vec3(.05, .16, .46) : t < 1.5 ? vec3(.12, .5, .62) : vec3(.86, .82, .66); c = mix(vec3(.93, .7, .3), c, smoothstep(.012, .03, e)); c *= .7 + .3 * smoothstep(0., .4, e); float last = (1. - k) * 5.2; return k <= 0. ? .5 : k >= 1. ? -1. : clamp((last - n) * .2, -.2, .2); }` };
/** A roller shutter. */
export const SHUTTER: Cover = { light: .2, glsl: `${HASH} float cover(vec2 q, float k, out vec3 c){ float low = mix(-1.08, 1.12, k), y = (q.y - low) * 13., f = fract(y), s = q.y - low; c = mix(vec3(.13, .12, .2), vec3(.34, .31, .44), sin(f * 3.14159)) * (.7 + .3 * h1(floor(y))); if (y < 1.) c = vec3(.42, .36, .34) * (.6 + .5 * f);
  // painted on it, by whoever was waiting
  vec2 p = vec2(q.x, (q.y - low) - 1.05); float r = length(p), ring = abs(r - .52), ray = abs(p.y + .3 * p.x) ; float paint = max(smoothstep(.075, .06, ring), smoothstep(.05, .035, ray) * step(r, .8)); c = mix(c, vec3(1.15, .16, .3) * (.55 + .5 * sin(f * 3.14159)), paint * .85); return s; }` };
/** Frost on the inside of a pane. It thaws from the middle, and its last ferns go at the rim. */
export const FROST: Cover = { light: .26, glsl: `float cover(vec2 q, float k, out vec3 c){ float r = length(q), a = atan(q.y, q.x), n = texture(uNoise, vec3(q * .33 + .2, .4)).r, m = texture(uNoise, vec3(q * 1.1, .7)).r, fern = abs(sin(a * 9. + 5. * n + r * 4.)) * .5 + abs(sin(r * 26. + 7. * m + 3. * sin(a * 18.))) * .3; float s = r * .9 + .42 * (n - .5) + .3 * (fern - .45) + .16 - k * 1.62; if (k <= 0.) s = .4; c = mix(vec3(.62, .78, .92), vec3(.98, 1., 1.), smoothstep(.2, .75, fern + .3 * m)); return s * .7; }` };
