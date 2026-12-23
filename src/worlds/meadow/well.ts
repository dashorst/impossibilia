import * as THREE from 'three';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import { U } from '../../engine/uniforms';
import type { Game } from '../../engine/game';

const V3 = THREE.Vector3, { sin, cos, PI, min, max, exp, abs } = Math, TAU = PI * 2;
const step = (x: number, a: number, b: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Radius of the shaft. */
export const BORE = 1;
/** The rim: inside, outside, and how high it stands over the grass. */
const LIP = [BORE + .14, BORE + .62, .86] as const;
/** Where the body has left the stones, how far out the light carries it, and how fast it goes through the middle. All in metres along the shaft, from the middle of the band. */
const OUT = 1.75, TOP = 7, FAST = 4.3;
/** From the feet to the middle of the body, which is what it turns about. */
const HEART = .85;
/** The way down again on the far side is soft. */
const SOFT = 4.2;
/** From further away than this the eye does not come along into the shaft. */
const ALONG = 18;

/** One of the two tops of the well. `base` stands in the middle of the rim on the grass, y up, z towards the side to which the shaft leans. `steps` turns the stairs away from z. */
export interface Mouth { base: THREE.Matrix4; steps: number }
interface Plunge { side: number; t: number; s: number; from: number; v0: number; off: THREE.Vector3; up: THREE.Vector3; ahead: THREE.Vector3; fwd: THREE.Vector3; axle: THREE.Vector3; eye: { q: THREE.Quaternion; dist: number } | null; swing: number; rung: number; out: boolean; carried: boolean }

/**
 * The well goes right through the band, so it has two tops and no bottom. Whoever goes in at noon falls, turns over where
 * down changes its mind, and rises out of the other top at midnight, as far as the light that comes along will carry them.
 */
export class Well {
  private fall: Plunge | null = null; /** The light makes way for whoever rides on it. */ private dim = { value: 1 }; private buckets: { m: THREE.Mesh; a: number; w: number; at: THREE.Matrix4 }[] = [];
  /** Called when the walker hangs over the other side, with the top they came out of. */
  through: (gm: Game, mouth: THREE.Vector3) => void = () => {};
  constructor(scene: THREE.Scene, ws: WorldShader, readonly centre: THREE.Vector3, readonly axis: THREE.Vector3, readonly mouths: [Mouth, Mouth], solid: THREE.Material, leaf: THREE.Material, tDepth: THREE.IUniform) {
    const add = (g: Geo, m: THREE.Material) => { const o = new THREE.Mesh(g.build(), m); o.frustumCulled = false; scene.add(o); return o; };
    const along = new THREE.Matrix4().compose(centre, new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), axis), new V3(1, 1, 1)), g = new Geo(33), green = new Geo(34);
    for (const { base, steps } of mouths) g.mat4(base, () => {
      const stone = () => g.rnd.pick(['#b8ab9a', '#a4978a', '#c9bda6', '#94897f']);
      for (let k = 0; k < 3; k++) for (let i = 0; i < 17; i++) g.with({ color: stone(), vary: .08, collide: false }, () => g.at(0, -.52 + k * .42, 0, () => g.box(.4, .41, .55, BORE + .36, 0, 0, .06), (i + k * .5) / 17 * TAU));
      g.with({ color: '#b5a88f', collide: false }, () => g.lathe([[LIP[0], .72], [LIP[1] - .04, .72], [LIP[1], .78], [LIP[1] - .04, LIP[2]], [LIP[0], LIP[2]], [LIP[0], .72]], 34));
      // two steps up to the rim: whoever walks at them walks in
      g.at(0, 0, 0, () => { for (const [y, z, d] of [[.3, 2.02, .9], [.58, 1.78, .5]]) for (const x of [-1, 0, 1]) g.with({ color: stone(), vary: .06, collide: false }, () => g.box(.56, y + .4, d, x * .57, -.4, z, .05)); g.hull(1.72, .7, 1, 0, -.4, 2.0); g.hull(1.72, .98, .6, 0, -.4, 1.76); }, steps);
      // the frame stands on the side away from the lean, so that whatever comes up along the shaft has the sky to itself
      g.with({ color: '#6d4d34', collide: false }, () => {
        for (const s of [-1, 1]) { g.box(.17, 3.1, .17, s * .82, -.4, -1.85, .02); g.at(s * .82, 1.75, -1.85, () => g.box(.1, .1, 1.05, 0, 0, .5, .015), 0, 1, -.72); }
        g.at(0, 1.2, -1.85, () => g.lathe([[.09, -1.02], [.09, 1.02]], 10), 0, 1, 0, PI / 2); g.at(0, 2.42, -1.2, () => g.box(.16, .16, 1.75, 0, 0, 0, .02), 0, 1, -.1); g.box(1.9, .15, .16, 0, 2.38, -1.85, .02);
        for (let i = 0; i < 9; i++) g.with({ color: '#c9a878' }, () => g.at((i - 4) * .062, 1.2, -1.85, () => g.lathe([[.115, -.03], [.13, 0], [.115, .03]], 10), 0, 1, 0, PI / 2));
        g.with({ color: '#c9a878' }, () => g.tube([new V3(0, 1.3, -1.82), new V3(0, 2.55, -.47)], .017, 5)); g.box(.05, .05, .3, 1.08, 1.17, -1.72, .01); g.box(.2, .05, .05, 1.16, 1.17, -1.58, .01);
      });
      g.with({ color: '#a8492f', collide: false }, () => { for (const s of [-1, 1]) g.at(0, 2.86, -1.85 + s * .3, () => g.box(2.35, .06, .72, 0, 0, 0, .02), 0, 1, s * .62); g.at(0, 2.6, -.4, () => g.lathe([[.0, -.05], [.15, -.05], [.12, 0], [.15, .05], [0, .05]], 14), 0, 1, 0, PI / 2); });
      for (let i = 0; i < 15; i++) { const a = i / 15 * TAU + g.rnd() * .25, d = LIP[1] + .02; if (abs(Math.atan2(sin(a - steps), cos(a - steps))) < .66) continue; green.mat4(base, () => this.frond(green, new V3(sin(a) * d, -.06, cos(a) * d), new V3(sin(a) * .55, .85, cos(a) * .55), .5 + g.rnd() * .3)); }
    });
    add(g, solid);
    // the shaft, with ferns that grow towards whichever sky is nearer
    const w = new Geo(35); w.paint({ color: '#7f756c', vary: .1, collide: false });
    w.mat4(along, () => { for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++) w.with({ color: w.rnd.pick(['#8b8177', '#776d66', '#968b7e', '#6d6a58']), vary: .12 }, () => w.at(0, -1.52 + i * .38, 0, () => w.box(.3, .37, .4, BORE + .15, 0, 0, .05), (j + (i % 2) * .5) / 16 * TAU)); });
    green.mat4(along, () => { for (const s of [-1, 1]) for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + green.rnd() * .2, y = s * (.12 + green.rnd() * .85); this.frond(green, new V3(cos(a) * BORE, y, sin(a) * BORE), new V3(-cos(a) * .5, s * .85, -sin(a) * .5), .3 + green.rnd() * .24); } });
    add(w, inkMaterial(ws, { solid: true, surface: `float wh; bup(vW, wh); if (abs(wh) > 1.34) discard; float along = dot(vW - vec3(${centre.toArray().map((x) => x.toFixed(3))}), uSunD); s.emissive += s.albedo * mix(vec3(.05, .09, .26), vec3(.95, .62, .28), smoothstep(-1.3, 1.3, along));` })); add(green, leaf);

    // sunlight stands on the well at midnight; at noon it is the night that comes out, with a few of its stars
    for (const s of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, BORE - .03, 24, 40, 1, true).translate(0, 12.5, 0), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: s < 0 ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { ...U, tDepth, uDim: this.dim },
        vertexShader: 'out vec3 vW; out vec3 vN; out vec3 q; void main(){ q = vec3(position.x, (position.y - .5) / 24., position.z); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * vec3(position.x, 0., position.z); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `precision highp float; precision highp sampler3D; in vec3 vW; in vec3 vN; in vec3 q; uniform vec3 uEye; uniform float uTime; uniform sampler3D uNoise; uniform sampler2D tDepth; uniform float uDim; const vec3 AX = vec3(${axis.toArray().map((v) => v.toFixed(5))}); layout(location = 0) out vec4 o;
          float h2(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
          void main(){ if (texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r < gl_FragCoord.z) discard; vec3 V = normalize(uEye - vW); float f = pow(abs(dot(normalize(vN), V)), 1.5), n = texture(uNoise, vW * .11 + vec3(0., uTime * .012, 0.)).r, out1 = clamp(q.y, 0., 1.);
          vec3 e = uEye - vec3(${centre.toArray().map((v) => v.toFixed(3))}); e -= AX * dot(e, AX); f *= uDim * mix(.1, 1., smoothstep(.9, 3.2, length(e)));   // from inside it is air, not a wall of light
          ${s < 0 ? 'o = vec4(vec3(1., .76, .42) * f * (.35 + n) * pow(1. - out1, 2.) * .62, 1.);' : `
          vec2 c = vec2(atan(q.z, q.x) * 3.5, q.y * 24. * 1.6 - uTime * .22), i = floor(c); float st = 0.; float r = h2(i); if (r > .52) { vec2 d = fract(c) - .5 - (vec2(h2(i + 7.), h2(i + 19.)) - .5) * .7; float l = length(d * vec2(1., .92)); st = (smoothstep(.085, 0., l) * 3. + smoothstep(.3, 0., l) * .22) * (.55 + .45 * sin(uTime * 2.2 + r * 90.)); }
          float body = f * pow(1. - out1, 1.35) * (.62 + n * .5); o = vec4(mix(vec3(.018, .022, .1), vec3(.09, .05, .22), out1) + vec3(.8, .88, 1.) * st * 1.6, min(.9, body * .86 + st * .5 * f * (1. - out1)));`} }` }));
      beam.quaternion.setFromUnitVectors(new V3(0, 1, 0), axis.clone().multiplyScalar(s)); beam.position.copy(centre); beam.layers.set(2); beam.frustumCulled = false; scene.add(beam);
    }
    // what lives on the other side comes up a little way with it: butterflies at midnight, glow-worms at noon
    { const b = new Geo(36); b.paint({ color: '#ffffff', vary: 0, collide: false, rough: .8 }); for (const s of [-1, 1]) b.mesh([0, 0, .06, s * .13, 0, .1, s * .15, 0, -.01, s * .09, 0, -.1, 0, 0, -.05], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3, 0, 3, 4]);
      const l = new Geo(37); l.paint({ color: '#ffffff', vary: 0, collide: false }); l.buffer(new THREE.OctahedronGeometry(.05, 0), false);
      for (const s of [-1, 1]) { const n = s < 0 ? 46 : 60, m = new THREE.InstancedMesh((s < 0 ? b : l).build(), inkMaterial(ws, { side: THREE.DoubleSide, solid: true, castShadow: false, hatch: 0, grain: 0, common: 'VARY float vK;', vertex: `{ float i = float(gl_InstanceID); vec4 q = vec4(hash11(i + .5), hash11(i * 1.7 + 9.), hash11(i * 2.3 + 31.), hash11(i * 3.1 + 77.)); vec3 ax = uSunD * ${s.toFixed(1)}, x = normalize(cross(ax, vec3(1., 0., .2))), z = cross(x, ax);
          float w = fract(q.x + uTime * (.03 + q.y * .03)), t = uTime * (.5 + q.z * .6) + q.w * 60., r = (.25 + .65 * q.y) * (1. + w * 1.4), kk = smoothstep(0., .06, w) * smoothstep(1., .72, w); vec3 c = vec3(${centre.toArray().map((v) => v.toFixed(3))}) + ax * (1.2 + w * 9.5) + (x * cos(t) + z * sin(t)) * r; kk *= smoothstep(1.4, 4.5, distance(c, uEye));
          ${s < 0 ? 'float fl = sin(uTime * (12. + q.z * 5.) + q.w * 9.) * .95; p.y += abs(p.x) * fl * 1.1; vec3 h = -x * sin(t) + z * cos(t), sd = cross(ax, h); p = c + (sd * p.x + ax * p.y + h * p.z) * kk * 1.15; nrm = ax; vK = q.w;' : 'vK = pow(.5 + .5 * sin(uTime * (1. + q.w * 1.6) + q.x * 40.), 2.); p = p * kk * (.5 + vK) + c;'} }`,
          finish: s < 0 ? 'vec3 bc = vK < .45 ? vec3(1., .46, .06) : vK < .7 ? vec3(1., .8, .42) : vec3(.95, .26, .1); col = bc * (.5 + .45 * abs(dot(N, V)));' : 'col = vec3(1., .82, .3) * (.6 + vK * 9.);' }), n); const id = new THREE.Matrix4(); for (let i = 0; i < n; i++) m.setMatrixAt(i, id); m.frustumCulled = false; scene.add(m); } }
    // a bucket on its rope at each top. It swings when somebody comes past
    { const q = new Geo(38); q.paint({ color: '#8a6338', collide: false }); q.with({ color: '#c9a878' }, () => { q.tube([new V3(0, 0, 0), new V3(0, -.78, 0)], .016, 5); q.tube([-.19, -.12, 0, .12, .19].map((x) => new V3(x, -.78 - (x / .19) ** 2 * .22, 0)), .013, 5); }); q.with({ vary: .1 }, () => { for (let i = 0; i < 12; i++) q.at(0, -1.36, 0, () => q.at(0, 0, .175, () => q.box(.095, .4, .03, 0, 0, 0, .008), 0, 1, .1), i / 12 * TAU); q.lathe([[0, -1.34], [.17, -1.34]], 14); }); q.with({ color: '#3b3a40', rough: .4 }, () => { for (const y of [-1.3, -1.06]) q.lathe([[.188 + (y + 1.36) * .1, y], [.2 + (y + 1.36) * .1, y], [.2 + (y + 1.36) * .1, y + .035], [.188 + (y + 1.36) * .1, y + .035]], 18); });
      const geo = q.build(); for (const { base } of mouths) { const m = new THREE.Mesh(geo, solid); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); this.buckets.push({ m, a: 0, w: 0, at: base.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.6, -.4)) }); } }
  }
  /** A fern leaf that bends over at the end. */
  private frond(g: Geo, o: THREE.Vector3, dir: THREE.Vector3, len: number) {
    const d = dir.clone().normalize(), side = new V3(-d.z, .01, d.x).normalize(), over = new V3().crossVectors(side, d).multiplyScalar(d.y > 0 ? -1 : 1), P: number[] = [], N: number[] = [], I: number[] = [], F: number[] = [], n = 9, at = (t: number) => o.clone().addScaledVector(d, t * len).addScaledVector(over, -t * t * len * .38), nn = over.clone().negate().addScaledVector(d, .4).normalize();
    const put = (p: THREE.Vector3, t: number) => { P.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z); F.push(t); return P.length / 3 - 1; };
    for (let i = 0; i < n; i++) { const t = (i + .4) / n, a = at(t), b = at(t + .75 / n), w = len * .3 * sin(PI * min(1, t * .82 + .2)); for (const s of [-1, 1]) { const tip = at(t + 1.3 / n).addScaledVector(side, s * w).addScaledVector(over, -w * .18); s > 0 ? I.push(put(a, t), put(tip, t), put(b, t)) : I.push(put(a, t), put(b, t), put(tip, t)); } }
    g.with({ color: g.rnd.pick(['#5f8a35', '#4c7a34', '#7fa044']), vary: .12, collide: false, rough: .8 }, () => g.mesh(P, N, I, { flex: F }));
  }
  /** The solid shape: a wall to walk against and a rim to stand on, open in the middle. */
  collide(col: Geo) {
    for (const { base, steps } of this.mouths) col.mat4(base, () => { const n = 14, at = (i: number, r: number, y: number) => [cos(i / n * TAU) * r, y, sin(i / n * TAU) * r]; for (let i = 0; i < n; i++) { col.hullQuad(at(i, LIP[1], -.4), at(i, LIP[1], LIP[2]), at(i + 1, LIP[1], LIP[2]), at(i + 1, LIP[1], -.4)); col.hullQuad(at(i, LIP[0], LIP[2]), at(i + 1, LIP[0], LIP[2]), at(i + 1, LIP[1], LIP[2]), at(i, LIP[1], LIP[2])); }
      col.at(0, 0, 0, () => { col.hull(1.72, .7, 1, 0, -.4, 2); col.hull(1.72, .98, .6, 0, -.4, 1.76); }, steps); col.hull(1.85, 3, .3, 0, -.4, -1.8); });
  }

  /** Whether the walker is in the well or on their way out of it. */
  get falling() { return this.fall !== null; }
  /** 1 at noon, -1 at midnight: the side the walker came from. */
  get side() { return this.fall?.side ?? 0; }
  /** How far through they are, 0..1. */
  get part() { const f = this.fall; return f ? min(1, (f.from - f.s) / (f.from + OUT)) : 0; }
  private top(side: number) { return this.centre.clone().addScaledVector(this.axis, side * OUT); }
  /** From this place the eye looks in at one top and out at the other. */
  open(eye: THREE.Vector3, side: number) {
    const n = this.axis.clone().multiplyScalar(side), near = this.centre.clone().addScaledVector(n, OUT), far = this.centre.clone().addScaledVector(n, -OUT), d = far.sub(eye), h = near.clone().sub(eye).dot(n), l = d.dot(n);
    return h < 0 && l < 0 && eye.clone().addScaledVector(d, h / l).distanceTo(near) < BORE * 1.1;
  }
  forget(gm: Game) { this.fall = null; gm.walker.gravity = 13; }

  /** Has the walker while they fall. Returns whether it does. */
  step(gm: Game, wish: THREE.Vector3, dt: number) {
    const k = gm.walker; if (!this.fall) { if (!this.catch(gm)) return false; } const f = this.fall!; f.t += dt;
    if (!f.carried) { if (k.grounded) this.forget(gm); return false; }
    // faster and faster to the middle, slower and slower beyond it
    const v = f.s > 0 ? f.v0 + (FAST - f.v0) * (1 - f.s / f.from) : FAST * Math.sqrt(max(0, 1 + f.s / TOP)); f.s -= max(.3, v) * dt;
    if (f.s > -OUT) f.off.multiplyScalar(exp(-dt * 7)); else { k.vel.lerp(wish.clone().multiplyScalar(1.5), 1 - exp(-dt * 1.6)); f.off.addScaledVector(k.vel, dt * step(-f.s, OUT, OUT + 1.5)); }
    const turn = new THREE.Quaternion().setFromAxisAngle(f.axle, PI * step(-f.s, -.95, .95)), o = gm.orbit;
    k.up.copy(f.up).applyQuaternion(turn).normalize(); k.fwd.copy(f.fwd).applyQuaternion(turn); k.pos.copy(this.centre).addScaledVector(this.axis, f.side * f.s).add(f.off).addScaledVector(k.up, -HEART); k.grounded = false; k.body = null; k.vy = 0; k.speed = 0; k.airTime += dt;
    if (f.eye) { o.up.copy(k.up); o.dir.copy(f.ahead).applyQuaternion(turn); }
    // the same notes up again as down
    const bell = [1.3, .6, 0, -.6, -1.3, -2.4]; if (f.rung < bell.length && f.s < bell[f.rung]) gm.emit('chime', { note: [4, 2, 0, 2, 4, 7][f.rung++], far: f.rung < 5, level: .55 });
    if (f.s < -OUT + .25 && !f.out) { f.out = true; const b = this.buckets[f.side > 0 ? 1 : 0]; b.w += 3.4; gm.emit('chime', { note: 7, far: false, level: .5 }); gm.emit('flutter', { count: 3 }); }
    if (f.s < -TOP * .985) { f.carried = false; this.through(gm, this.top(-f.side)); k.gravity = SOFT; k.vel.addScaledVector(k.up, -k.vel.dot(k.up)); }
    return true;
  }
  private catch(gm: Game) {
    const k = gm.walker; for (const [i, side] of [[0, 1], [1, -1]]) {
      const e = this.mouths[i].base.elements, up = new V3(e[4], e[5], e[6]); if (up.dot(k.up) < .7) continue; const d = k.pos.clone().sub(new V3(e[12], e[13], e[14])), h = d.dot(up), r = d.clone().addScaledVector(up, -h).length();
      // whoever jumps at it and comes down over the rim goes in
      if (!k.grounded && k.vy < 0 && r < LIP[1] && r > LIP[0] - .3 && h > LIP[2] - .05 && h < 2.4) k.vel.addScaledVector(d.addScaledVector(up, -h).normalize(), -.35);
      if (r > LIP[0] || h > LIP[2] - .06 || h < -.6) continue;
      const heart = k.pos.clone().addScaledVector(k.up, HEART).sub(this.centre), s = heart.dot(this.axis) * side, o = gm.orbit, ahead = o.dir.clone().addScaledVector(k.up, -o.dir.dot(k.up)).normalize(), near = o.dist < ALONG && o.overview < .05;
      this.fall = { side, t: 0, s, from: s, v0: min(FAST, max(1.5, -k.vy * .8)), off: heart.addScaledVector(this.axis, -s * side), up: k.up.clone(), ahead, fwd: k.fwd.clone(), axle: new V3().crossVectors(k.up, ahead).normalize(), eye: near ? { q: o.cam.quaternion.clone(), dist: o.cam.position.distanceTo(k.pos.clone().addScaledVector(k.up, HEART)) } : null, swing: 0, rung: 0, out: false, carried: true };
      k.vel.set(0, 0, 0); this.buckets[i].w += 2.6; return true;
    }
    return false;
  }

  /** The eye goes after the walker: over the top, down the shaft behind them and out under the other sky, where it comes up beside them. */
  camera(gm: Game, dt: number) {
    const f = this.fall, cam = gm.orbit.cam, o = gm.orbit; if (!f?.eye || f.swing >= 1) { if (cam.fov !== o.spec.fov) { cam.fov += (o.spec.fov - cam.fov) * (1 - exp(-dt * 5)); if (abs(cam.fov - o.spec.fov) < .05) cam.fov = o.spec.fov; cam.updateProjectionMatrix(); } return; }
    const k = gm.walker, view = this.axis.clone().multiplyScalar(-f.side), top = f.ahead.clone().addScaledVector(view, -f.ahead.dot(view)).normalize(), into = step(f.t, 0, .62), D = 2.5, heart = k.pos.clone().addScaledVector(k.up, HEART);
    if (f.s + D < -.5) f.swing = min(1, f.swing + dt / 2.2); const e = step(f.swing, 0, 1), reach = o.cam.position.distanceTo(o.target);
    const q = f.eye.q.clone().slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new V3(), view, top)), into).slerp(cam.quaternion, e), dist = (f.eye.dist + (D - f.eye.dist) * into) * (1 - e) + reach * e;
    cam.quaternion.copy(q); cam.position.copy(heart.lerp(o.target, e)).addScaledVector(new V3(0, 0, 1).applyQuaternion(q), dist); cam.fov = o.spec.fov + 18 * into * (1 - e); cam.near = .04; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); gm.avatar.root.visible = true;
  }
  update(dt: number) {
    this.dim.value += ((this.fall ? .5 : 1) - this.dim.value) * (1 - exp(-dt * 2.5));
    for (const b of this.buckets) { b.w += (-9 * sin(b.a) - b.w * .55) * dt; b.a += b.w * dt; b.m.matrix.copy(b.at).multiply(new THREE.Matrix4().makeRotationX(b.a)); b.m.matrixWorldNeedsUpdate = true; }
  }
}
