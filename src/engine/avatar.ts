import * as THREE from 'three';
import type { Collider } from './collider';
import { Geo } from './geo';
import { glowMaterial, inkMaterial, type WorldShader } from './material';
import type { Walker } from './walker';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SEG = 18, ROW = 9;                       // cloak grid
const TAIL = 16;                               // links of the tape
const PAY = 2;                                 // how many times its own length it pays out while something is measured

export const PLATES = 10;
const TINT = new THREE.Color(), BANDS = { uBands: { value: Array.from({ length: PLATES }, () => new THREE.Vector4()) }, uBandN: { value: 0 } };
/** Lined in red. Outside, one stitched band for every finished world, from the hem up. vMat.z runs down the cloth, vMat.w round it. */
const EMBROIDERY = /* glsl */ `if (!gl_FrontFacing) s.albedo = vec3(.52, .1, .055); else {
  float q = (.945 - vMat.z) / .058; int i = int(floor(q));
  if (q >= 0. && i < ${PLATES} && float(i) + 1. - vMat.w < uBandN) {
    float f = fract(q) - .5, a = vMat.w * 11., x = fract(a) - .5, w = fwidth(q) * .8, m; int k = i % 5;
    if (k == 0) m = .42 - abs(x) * .7 - abs(f); else if (k == 1) m = .13 - abs(abs(f) * 1.2 - .5 + abs(x) * 1.1); else if (k == 2) m = .3 - length(vec2(x * .9, f)); else if (k == 3) m = min(.3 - abs(f), .3 - abs(fract(a * 2.) - .5)); else m = .16 - abs(f - .3 * sin(a * 6.2832));
    float line = smoothstep(w, 0., abs(abs(f) - .46) - .03), on = max(smoothstep(-w, w, m), line * .8); vec3 thread = mix(uBands[i].rgb, vec3(.62, .43, .16), line);
    s.albedo = mix(s.albedo, thread * (.75 + .35 * sin(vMat.w * 520.) * smoothstep(.5, .05, w)), on * .95); s.emissive += thread * on * .05; }
}`;

/** A yellow measuring tape: marks along one edge, a longer one every fifth, and a red end. vMat.z runs along it in marks, vMat.w across it. */
const TAPE = /* glsl */ `{ float out0 = vMat.z / ${(TAIL - 1) * 4}., at = vMat.z * (1. + uPay * ${PAY}.), w = fwidth(at) * .7 + 1e-4, five = abs(fract(at / 5. + .5) - .5) * 5., one = abs(fract(at + .5) - .5), ink = max(smoothstep(.16 + w, .16 - w, one) * step(vMat.w, .34), smoothstep(.2 + w, .2 - w, five) * step(vMat.w, .72));
  s.albedo = mix(s.albedo, vec3(.05, .035, .04), ink * smoothstep(.9, .3, w)); if (vMat.z > ${(TAIL - 1) * 4 - 5}. + 3. * uPay) s.albedo = vec3(.5, .06, .03); s.emissive += s.albedo * .3 + vec3(1., .5, .07) * smoothstep(.04, .12, uPay) * smoothstep(uPay + .02, uPay - .02, out0) * (6. + 14. * exp(-20. * abs(uPay - out0)) + 3. * sin(out0 * 24. - uTime * 6.)) * (1. - .8 * ink); }`;

/** The Surveyor: a small cloaked figure in a folded paper hat, a map case on the back with a tape trailing out of it, and a lamp that floats beside them. */
export class Avatar {
  readonly root = new THREE.Group();
  readonly lampPos = V();
  visible = true;
  /** Which way the lamp should drift to show something, or null while it just keeps the walker company. */
  lure: THREE.Vector3 | null = null;
  /** A point in the world the head turns to, as far as a neck goes, or null to look about. */
  gaze: THREE.Vector3 | null = null; private look = V();
  /** The shoulder the lamp hangs at: 1 or -1. */ hand = 1;
  /** Something the surveyor holds, in the frame of the body: y up, z ahead, the feet at 0. */ carry(m: THREE.Mesh) { m.frustumCulled = false; this.body.add(m); }
  /** How far they sit, 0 to 1, and how high the seat is. */ sit = 0; seat = .5;
  /** The cloak of somebody who sits: behind them it lies on the seat, before them it goes over the knees and hangs down. */
  private drape(t: THREE.Vector3) { if (!this.sit) return t; const front = THREE.MathUtils.smoothstep(t.z, -.12, .14), low = 1 - THREE.MathUtils.smoothstep(t.y, .5, .78), lie = this.seat + .1 + .06 * t.y; t.z += this.sit * low * (front * .34 - (1 - front) * .02); t.y += this.sit * (1 - front) * Math.max(0, lie - t.y); return t; }
  private uPay = { value: 0 }; /** How much of the tape is out, 0 to 1. */ set pay(v: number) { this.uPay.value = v; }
  private body: THREE.Mesh; private head = new THREE.Group(); /** The top of the hat, in the world. */ readonly tip = V(); private hat = V(); /** The head with the hat on it. */ readonly hatted: THREE.Mesh; private legs: THREE.Mesh[] = []; private feet: THREE.Mesh[] = []; private lamp: THREE.Mesh;
  private cloak: THREE.Mesh; private cp: Float32Array; private cv: Float32Array; private rest: Float32Array;
  private tape: THREE.Mesh; private sp: THREE.Vector3[] = []; private so: THREE.Vector3[] = [];
  private foot = [0, 1].map((i) => ({ at: V(), from: V(), to: V(), t: 1, side: i ? 1 : -1 }));
  private up = V(0, 1, 0); private fwd = V(0, 0, 1); private hip = V(); private phase = 0; private lean = 0; private lampV = V(); private blink = 0; private first = true;

  constructor(ws: WorldShader) {
    const cloth = inkMaterial(ws, { side: THREE.DoubleSide, grain: .25, hatch: 1, solid: true, translucency: .12, uniforms: BANDS, common: `uniform vec4 uBands[${PLATES}]; uniform float uBandN;`, surface: EMBROIDERY });
    const skin = inkMaterial(ws, { grain: .2, solid: true });
    const mk = (g: Geo, m = skin) => { const o = new THREE.Mesh(g.build(), m); o.frustumCulled = false; this.root.add(o); return o; };
    const t = new Geo(3); t.paint({ color: '#2b3350', rough: .9, vary: .02, collide: false });
    t.lathe([[0, .62], [.13, .64], [.16, .8], [.15, 1.02], [.1, 1.14], [.05, 1.2], [0, 1.21]], 14);
    // the map case lies across the back of the cloak, on a strap over one shoulder
    { const lo = V(-.2, .62, -.315), hi = V(.15, 1.16, -.2), d = hi.clone().sub(lo), l = d.length(), m = new THREE.Matrix4().compose(lo, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1));
      t.mat4(m, () => { t.with({ color: '#8a4b2a', rough: .55 }, () => t.lathe([[0, 0], [.05, 0], [.056, .012], [.056, l - .1], [.05, l - .1]], 14)); t.with({ color: '#d9a441', rough: .35 }, () => { t.lathe([[.057, .0], [.064, .004], [.064, .04], [.057, .044]], 14); t.lathe([[.057, l - .13], [.064, l - .126], [.064, l - .012], [.052, l], [0, l + .004]], 14); }); t.with({ color: '#f2ead8' }, () => t.at(0, -.05, 0, () => t.lathe([[0, 0], [.026, 0], [.026, .06]], 10))); });
      t.with({ color: '#6b3a22', rough: .6 }, () => t.tube([V(.15, 1.13, -.18), V(.17, 1.175, -.06), V(.14, 1.12, .1), V(.05, 1, .19), V(-.09, .84, .255), V(-.23, .7, .18), V(-.3, .64, 0), V(-.27, .63, -.2), V(-.2, .66, -.31)], .016, 6)); }
    this.body = mk(t);
    const h = new Geo(4); h.paint({ color: '#f2ead8', rough: .75, vary: 0, collide: false }); h.sphere(.115, 0, .1, .015, 18, 1.12);
    h.with({ color: '#15131a', rough: .2 }, () => { for (const s of [-1, 1]) h.sphere(.016, s * .042, .115, .122, 8, 1.7); });
    h.with({ color: '#232a48', rough: .9 }, () => h.sphere(.127, 0, .098, -.026, 18, 1.1));   // a close cap under the hat
    // the hat: one sheet folded the way children fold a newspaper, worn with its points to the left and right
    const P: number[] = [], N: number[] = [], I: number[] = [], C: number[] = [], hat = new THREE.Matrix4().compose(V(0, .02, -.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.1, 0, .09)), V(1, 1, 1)), crown = new THREE.Color('#f6efdf'), brim = new THREE.Color('#e6d3a8');
    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, out: number, k: THREE.Color) => { const q = [a, b, c].map((v) => v.clone().applyMatrix4(hat)), n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(); if (n.z * out < 0) { n.negate(); q.reverse(); } const i = P.length / 3; for (const v of q) { P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); C.push(k.r, k.g, k.b); } I.push(i, i + 1, i + 2); };
    const top = V(0, .47, 0), rim = (z: number) => [V(-.325, .215, 0), V(-.16, .155, .1 * z), V(0, .135, .138 * z), V(.16, .155, .1 * z), V(.325, .215, 0)]; this.tip.copy(top).applyMatrix4(hat); this.hat = this.tip.clone();
    for (const z of [1, -1]) { const e = rim(z); for (let i = 0; i < 4; i++) { tri(top, e[i], e[i + 1], z, crown); const lift = (v: THREE.Vector3) => v.clone().multiply(V(1.03, 1, 1.16)).add(V(0, .098, .012 * z)), lo = (v: THREE.Vector3) => v.clone().multiply(V(1.02, 1, 1.05)); const [p, q, r, t] = [lo(e[i]), lo(e[i + 1]), lift(e[i]), lift(e[i + 1])]; tri(p, q, t, z, brim); tri(p, t, r, z, brim); } }
    h.with({ color: '#ffffff', rough: .9 }, () => h.mesh(P, N, I, { colors: C }));
    const hm = new THREE.Mesh(h.build(), inkMaterial(ws, { side: THREE.DoubleSide, grain: .2, solid: true, translucency: .25 })); hm.frustumCulled = false; this.head.add(hm); this.hatted = hm; this.root.add(this.head);
    for (let i = 0; i < 2; i++) {
      const l = new Geo(5); l.paint({ color: '#1f2233', rough: .9, collide: false }); l.lathe([[0, 0], [.036, .01], [.046, .5], [.05, .97], [0, 1]], 8); this.legs.push(mk(l), mk(l));
      const f = new Geo(6); f.paint({ color: '#6b3a22', rough: .6, collide: false }); f.box(.095, .075, .2, 0, 0, .045, .03, false); f.lathe([[.05, .05], [.052, .16], [.046, .17]], 8); this.feet.push(mk(f));
    }
    const lg = new Geo(7); lg.paint({ color: '#ffc36b', vary: 0, collide: false }); const tet = new THREE.TetrahedronGeometry(.075); tet.computeVertexNormals(); lg.buffer(tet, false); this.lamp = mk(lg, glowMaterial(ws, '#ffc36b', 7));

    const n = SEG * ROW; this.cp = new Float32Array(n * 3); this.cv = new Float32Array(n * 3); this.rest = new Float32Array(n * 3);
    const cg = new THREE.BufferGeometry(), idx: number[] = [], col = new Float32Array(n * 3), mat = new Float32Array(n * 4), base = new THREE.Color('#28325a'), hem = new THREE.Color('#c9a35a');
    for (let r = 0; r < ROW; r++) for (let s = 0; s < SEG; s++) {
      const i = r * SEG + s, a = s / SEG * Math.PI * 2 + Math.PI / 2, tt = r / (ROW - 1), rad = .1 + .06 * Math.sqrt(tt) + tt * .24, open = 1 - .12 * Math.max(0, Math.cos(a - Math.PI / 2)) * tt;
      this.rest.set([Math.cos(a) * rad * open, 1.16 - tt * .92 + (r === 0 ? 0 : .02 * Math.cos(a * 3)), Math.sin(a) * rad * .92 * open], i * 3);
      const c = r === ROW - 1 ? hem : base; col.set([c.r, c.g, c.b], i * 3); mat.set([.85, 0, tt, Math.abs(1 - 2 * s / SEG)], i * 4);
      if (r < ROW - 1) { const b = r * SEG + (s + 1) % SEG; idx.push(i, b, i + SEG, b, b + SEG, i + SEG); }
    }
    cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); cg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    cg.setAttribute('color', new THREE.BufferAttribute(col, 3)); cg.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); cg.setIndex(idx);
    this.cloak = new THREE.Mesh(cg, cloth); this.cloak.frustumCulled = false; this.root.add(this.cloak);

    const sg = new THREE.BufferGeometry(), sc = new Float32Array(TAIL * 6), sm = new Float32Array(TAIL * 8), si: number[] = [], yellow = new THREE.Color('#f0b93a');
    for (let i = 0; i < TAIL; i++) { for (let k = 0; k < 2; k++) { sc.set([yellow.r, yellow.g, yellow.b], (i * 2 + k) * 3); sm.set([.6, .05, i * 4, k], (i * 2 + k) * 4); } if (i < TAIL - 1) si.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); this.sp.push(V()); this.so.push(V()); }
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TAIL * 6), 3).setUsage(THREE.DynamicDrawUsage)); sg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(TAIL * 6), 3).setUsage(THREE.DynamicDrawUsage)); sg.setAttribute('color', new THREE.BufferAttribute(sc, 3)); sg.setAttribute('aMat', new THREE.BufferAttribute(sm, 4)); sg.setIndex(si);
    this.tape = new THREE.Mesh(sg, inkMaterial(ws, { side: THREE.DoubleSide, grain: .1, solid: true, translucency: .3, vertex: '{ float d = (viewMatrix * M * vec4(p, 1.)).z; lead = -projectionMatrix[3][2] / (d * d) * .03 * uUnit; }' /* paving is not as flat as the floor one walks on */, surface: TAPE, common: 'uniform float uPay;', uniforms: { uPay: this.uPay } })); this.tape.frustumCulled = false; this.root.add(this.tape);
  }

  /** The finished worlds, first one at the hem. A new band is stitched all the way round while `dt` runs. */
  bands(colors: string[], dt = 0) {
    colors.forEach((c, i) => { const v = BANDS.uBands.value[i], k = TINT.set(c); v.set(k.r, k.g, k.b, 1); });
    const n = BANDS.uBandN; n.value = dt ? Math.min(colors.length, n.value + dt * .3) : colors.length;
  }
  private frame = new THREE.Matrix4();
  /** Any symmetry applied to the walker must reach the simulated parts too, or cloth would snap across the world. */
  transform(M: THREE.Matrix4) {
    const v = V(), w = V(); const s = M.getMaxScaleOnAxis();
    for (let i = 0; i < this.cp.length; i += 3) { v.fromArray(this.cp, i).applyMatrix4(M).toArray(this.cp, i); w.fromArray(this.cv, i); const l = w.length(); if (l > 1e-9) w.transformDirection(M).multiplyScalar(l * s).toArray(this.cv, i); }
    for (const p of [...this.sp, ...this.so, this.hip, this.lampPos]) p.applyMatrix4(M);
    for (const f of this.foot) { f.at.applyMatrix4(M); f.from.applyMatrix4(M); f.to.applyMatrix4(M); }
    this.up.transformDirection(M); this.fwd.transformDirection(M); const lv = this.lampV.length(); if (lv > 1e-9) this.lampV.transformDirection(M).multiplyScalar(lv * s);
  }
  snap() { this.first = true; }

  update(w: Walker, col: Collider | null, time: number, dt: number) {
    const s = w.scale, first = this.first; this.first = false; dt = Math.max(dt, 1e-4);
    const kU = first ? 1 : 1 - Math.exp(-dt * 9), kF = first ? 1 : 1 - Math.exp(-dt * 13);
    this.up.lerp(w.up, kU).normalize(); this.fwd.lerp(w.fwd, kF).addScaledVector(this.up, -this.fwd.dot(this.up)).normalize();
    const up = this.up, f = this.fwd, r = V().crossVectors(up, f).normalize(), sp = w.speed;
    this.phase += sp * dt * 1.15; const run = Math.min(1, Math.max(0, (sp - 3.4) / 3)), mv = Math.min(1, sp / 2);
    const bob = w.grounded ? Math.abs(Math.sin(this.phase * Math.PI)) * .045 * mv * (1 + run) - .03 * mv : .03;
    const hipT = w.pos.clone().addScaledVector(up, (bob - .12 * this.sit) * s); if (first) this.hip.copy(hipT); const dh = hipT.clone().sub(this.hip); if (dh.length() > 2.5 * s) this.hip.copy(hipT); else { const vert = dh.dot(up); this.hip.addScaledVector(dh.addScaledVector(up, -vert), 1).addScaledVector(up, vert * (1 - Math.exp(-dt * 13))); }
    this.lean += ((mv * .07 + run * .16) - this.lean) * (1 - Math.exp(-dt * 6));
    const ub = up.clone().addScaledVector(f, this.lean).normalize(), fb = f.clone().addScaledVector(ub, -f.dot(ub)).normalize(), rb = V().crossVectors(ub, fb);
    const M = this.frame.makeBasis(rb, ub, fb).scale(V(s, s, s)).setPosition(this.hip);
    const put = (o: THREE.Object3D, m: THREE.Matrix4) => { m.decompose(o.position, o.quaternion, o.scale); };
    put(this.body, M);
    const idle = Math.sin(time * 1.3) * .008; const at = V(0, Math.sin(time * .37) * .25 * (1 - mv), 0);
    if (this.gaze) { const d = this.gaze.clone().sub(this.head.position), x = d.dot(rb), z = d.dot(fb), clamp = THREE.MathUtils.clamp; at.set(clamp(-Math.atan2(d.dot(ub), Math.hypot(x, z)), -.7, .5), clamp(Math.atan2(x, z), -1.15, 1.15), 0); }
    this.look.lerp(at, first ? 1 : 1 - Math.exp(-dt * 6));
    put(this.head, M.clone().multiply(new THREE.Matrix4().compose(V(Math.sin(this.phase * Math.PI) * .01 * mv, 1.17 + idle, .02), new THREE.Quaternion().setFromEuler(new THREE.Euler(this.look.x - this.lean * .8, this.look.y, 0, 'YXZ')), V(1, 1, 1)))); this.tip.copy(this.hat).applyQuaternion(this.head.quaternion).multiplyScalar(s).add(this.head.position);

    // feet: planted in the world, stepping when the body has moved on
    const stride = (.34 + run * .34) * s;
    this.foot.forEach((k, i) => {
      const home = w.pos.clone().addScaledVector(r, k.side * .085 * s).addScaledVector(f, .4 * this.sit * s);
      if (first) { k.at.copy(home); k.to.copy(home); k.t = 1; }
      const other = this.foot[1 - i];
      if (!w.grounded) { k.at.lerp(home.clone().addScaledVector(up, (i ? .16 : .04) * s).addScaledVector(f, (i ? .16 : -.12) * s), 1 - Math.exp(-dt * 14)); k.to.copy(k.at); k.t = 1; }
      else if (k.t >= 1) {
        const lead = home.clone().addScaledVector(f, sp > .2 ? stride * .55 : 0), off = k.at.distanceTo(lead);
        if ((off > stride * (sp > .2 ? 1.05 : .5) && other.t > .45) || off > stride * 2.6) {
          k.from.copy(k.at); k.to.copy(home).addScaledVector(f, sp > .2 ? stride : 0);
          const h = col?.cast(k.to.clone().addScaledVector(up, .55 * s), up.clone().negate(), 1.1 * s); if (h) k.to.copy(h.p); k.t = 0;
        }
      }
      if (k.t < 1) { k.t = Math.min(1, k.t + dt * (3.6 + sp * 1.15)); const e = k.t * k.t * (3 - 2 * k.t); if (sp > .2) k.to.addScaledVector(w.vel, dt * .35); k.at.lerpVectors(k.from, k.to, e).addScaledVector(up, Math.sin(e * Math.PI) * (.1 + run * .12) * s); }
      const pitch = k.t < 1 ? Math.sin(k.t * Math.PI) * .5 : 0, ff = f.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(up, -Math.sin(pitch)), fu = V().crossVectors(ff, r).normalize();
      this.feet[i].position.copy(k.at); this.feet[i].quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, fu, ff)); this.feet[i].scale.setScalar(s);
      // two-bone leg, knee bends forward
      const A = this.hip.clone().addScaledVector(ub, .66 * s).addScaledVector(rb, k.side * .07 * s), B = k.at.clone().addScaledVector(fu, .1 * s), D = B.clone().sub(A), L = .31 * s, l = Math.min(D.length(), L * 1.98), dn = D.normalize();
      const kn = A.clone().addScaledVector(dn, l / 2).addScaledVector(fb.clone().addScaledVector(dn, -fb.dot(dn)).normalize(), Math.sqrt(Math.max(0, L * L - l * l / 4)));
      this.bone(this.legs[i * 2], A, kn, s); this.bone(this.legs[i * 2 + 1], kn, B, s);
    });
    this.cloth(M, w, time, dt, first, s); this.tail(M, w, col, time, dt, first, s);

    const lt = this.hip.clone().addScaledVector(rb, .42 * s * this.hand).addScaledVector(ub, (1.22 + Math.sin(time * 1.9) * .05) * s).addScaledVector(fb, .22 * s);
    if (this.lure) { const beat = (time * .19) % 1, out = THREE.MathUtils.smoothstep(beat, 0, .3) * (1 - THREE.MathUtils.smoothstep(beat, .72, .95)); lt.lerp(this.hip.clone().addScaledVector(ub, 1.3 * s).addScaledVector(this.lure, 1.9 * s), out); }
    if (first) { this.lampPos.copy(lt); this.lampV.set(0, 0, 0); }
    this.lampV.addScaledVector(lt.clone().sub(this.lampPos), dt * 46).multiplyScalar(Math.exp(-dt * 8.5)); this.lampPos.addScaledVector(this.lampV, dt); if (this.lampPos.distanceTo(lt) > 2 * s) this.lampPos.copy(lt);
    this.lamp.position.copy(this.lampPos); this.lamp.rotation.set(time * .7, time * 1.1, 0); this.lamp.scale.setScalar(s * (1 + .5 * this.uPay.value));
    this.root.visible = this.visible; void this.blink;
  }
  private bone(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, s: number) { const d = b.clone().sub(a), l = d.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); m.scale.set(s, l, s); }

  private cloth(M: THREE.Matrix4, w: Walker, time: number, dt: number, first: boolean, s: number) {
    const cp = this.cp, cv = this.cv, t = V(), p = V(), v = V(), up = this.up, f = this.fwd, legs = this.foot.map((k) => k.at), n = SEG * ROW;
    const wind = V(Math.sin(time * .9) * .5 + .3, 0, Math.cos(time * .7) * .5).addScaledVector(up, 0).multiplyScalar(1.1 * s), h = Math.min(dt, 1 / 30);
    for (let i = 0; i < n; i++) {
      const r = (i / SEG) | 0, tt = r / (ROW - 1); this.drape(t.fromArray(this.rest, i * 3));
      t.applyMatrix4(M);
      if (first || r === 0) { t.toArray(cp, i * 3); cv.fill(0, i * 3, i * 3 + 3); continue; }
      p.fromArray(cp, i * 3); v.fromArray(cv, i * 3);
      const k = 190 * Math.pow(1 - tt, 1.7) + 34;                      // shape memory: stiff collar, loose hem
      const flut = Math.sin(time * 7 + i * 1.7 + r) * .5 * (.25 + w.speed * .22) * tt;
      v.addScaledVector(t.sub(p), k * h).addScaledVector(wind, h * tt * 2.2).addScaledVector(f, flut * h * 2 * s).addScaledVector(up, -2.4 * h * s * tt).multiplyScalar(Math.exp(-h * (6.5 + 3 * (1 - tt))));
      p.addScaledVector(v, h);
      const e = this.drape(t.fromArray(this.rest, i * 3)).applyMatrix4(M).sub(p), l = e.length(), lim = (.05 + tt * .3) * s; if (l > lim) p.addScaledVector(e, (l - lim) / l);
      if (r > ROW - 5) for (const q of legs) { const dx = p.clone().sub(q), hh = dx.dot(up); if (hh > -.1 * s && hh < .75 * s) { dx.addScaledVector(up, -hh); const dl = dx.length(), R = .13 * s; if (dl < R) p.addScaledVector(dx, (R - dl) / Math.max(dl, 1e-4)); } }
      p.toArray(cp, i * 3); v.toArray(cv, i * 3);
    }
    const g = this.cloak.geometry, pa = g.attributes.position as THREE.BufferAttribute, na = g.attributes.normal as THREE.BufferAttribute; (pa.array as Float32Array).set(cp); pa.needsUpdate = true;
    const a = V(), b = V();
    for (let r = 0; r < ROW; r++) for (let q = 0; q < SEG; q++) { const i = r * SEG + q, L = r * SEG + (q + SEG - 1) % SEG, R = r * SEG + (q + 1) % SEG, U = Math.max(0, r - 1) * SEG + q, D = Math.min(ROW - 1, r + 1) * SEG + q; a.fromArray(cp, R * 3).sub(t.fromArray(cp, L * 3)); b.fromArray(cp, D * 3).sub(t.fromArray(cp, U * 3)); a.cross(b).normalize().negate(); a.toArray(na.array, i * 3); }
    // keep normals pointing out of the cone whatever the grid orientation
    a.fromArray(na.array, SEG * 4 * 3); b.fromArray(cp, SEG * 4 * 3).sub(this.hip); b.addScaledVector(up, -b.dot(up)); if (a.dot(b) < 0) for (let i = 0; i < na.array.length; i++) na.array[i] *= -1; na.needsUpdate = true;
  }
  /** How high the floor is under each link of the tape, from the plane of the feet. */
  private floor = new Float32Array(TAIL); private felt = 0;
  private tail(M: THREE.Matrix4, w: Walker, col: Collider | null, time: number, dt: number, first: boolean, s: number) {
    const a = V(-.215, .6, -.32).applyMatrix4(M), L = .085 * s * (1 + this.uPay.value * PAY), up = this.up, side = V().crossVectors(up, this.fwd), h = Math.min(dt, 1 / 30);
    this.sp.forEach((p, i) => { const o = this.so[i]; if (first) { p.copy(a).addScaledVector(up, -i * L); o.copy(p); } if (!i) { p.copy(a); o.copy(a); return; }
      const v = p.clone().sub(o).multiplyScalar(Math.exp(-h * 2.4)); o.copy(p); p.add(v).addScaledVector(up, -8.5 * h * h * s).addScaledVector(side, Math.sin(time * 4.2 - i * .7) * (.6 + w.speed * .5) * h * h * s * 3).addScaledVector(this.fwd, -(.9 + Math.sin(time * 2.3 + i * .4) * .5) * h * h * s * 3); });
    // a path that a world computes for itself is not in the collider: there the floor is the plane of the feet
    const down = up.clone().negate(), under = (p: THREE.Vector3) => { const h = col?.cast(p.clone().addScaledVector(up, .45 * s), down, 1.1 * s); return h && h.n.dot(up) > .3 ? h.p.sub(this.hip).dot(up) : null; }, known = !w.grounded || under(w.pos) !== null;
    for (let n = first ? TAIL : 5; n--;) { const i = this.felt = (this.felt + 1) % TAIL; this.floor[i] = known ? under(this.sp[i]) ?? -.6 * s : 0; }
    for (let it = 0; it < 6; it++) for (let i = 1; i < TAIL; i++) { const p = this.sp[i], q = this.sp[i - 1], d = p.clone().sub(q), l = d.length() || 1e-6, k = (l - L) / l; if (i === 1) p.addScaledVector(d, -k); else {
        p.addScaledVector(d, -k * .5); q.addScaledVector(d, k * .5);
        const o = this.sp[i - 2], e = p.clone().sub(o), m = e.length(), open = 1.84 * L; if (m < open) { if (m < .1 * L) e.copy(this.fwd).negate(); const c = (open - m) * .5 / Math.max(e.length(), 1e-6); p.addScaledVector(e, c); if (i > 2) o.addScaledVector(e, -c); }   // steel: it bows, and does not fold
      }
      const g = p.clone().sub(this.hip), hh = g.dot(up); const lie = this.floor[i] + .03 * s; if (hh < lie) { p.addScaledVector(up, lie - hh); const thrown = p.clone().sub(this.so[i]).dot(up); if (thrown > 0) this.so[i].addScaledVector(up, thrown); } /* what comes up under it, like the seat of a bench, lifts it and does not throw it */ g.addScaledVector(up, -hh); const gl = g.length(), R = (.2 + .1 * Math.max(0, 1 - hh / s)) * s; if (gl < R && hh < 1.15 * s) p.addScaledVector(g, (R - gl) / Math.max(gl, 1e-4)); }
    const pa = this.tape.geometry.attributes.position as THREE.BufferAttribute, na = this.tape.geometry.attributes.normal as THREE.BufferAttribute;
    let last = side; for (let i = 0; i < TAIL; i++) {
      const p = this.sp[i], d = this.sp[Math.min(TAIL - 1, i + 1)].clone().sub(this.sp[Math.max(0, i - 1)]).normalize(), low = 1 - THREE.MathUtils.smoothstep((p.clone().sub(this.hip).dot(up) - this.floor[i]) / s, .04, .3);
      // its width goes along with it from link to link, and what lies on the floor lies flat
      const x = last.clone().addScaledVector(d, -last.dot(d)).normalize(), flat = V().crossVectors(up, d); if (flat.lengthSq() > .04) x.lerp(flat.normalize().multiplyScalar(flat.dot(x) < 0 ? -1 : 1), low).normalize(); last = x.clone();
      x.applyAxisAngle(d, Math.sin(time * 2 - i * .5) * .4 * (1 - low)); const wd = (.035 + i * .0035) * s * (1 + this.uPay.value * .5), n = V().crossVectors(d, x);
      for (const k of [0, 1]) { const q = p.clone().addScaledVector(x, (k ? 1 : -1) * wd); pa.setXYZ(i * 2 + k, q.x, q.y, q.z); na.setXYZ(i * 2 + k, n.x, n.y, n.z); }
    }
    pa.needsUpdate = na.needsUpdate = true;
  }
}
