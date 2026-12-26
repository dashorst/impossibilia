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
