import * as THREE from 'three';
import type { Body, Collider } from './collider';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), d = V(), e = V(); const q = new THREE.Quaternion();

/** The highest thing that can be climbed: a jump and the step up at the top of it. */
const DROP = 2.7;
/** Who has been walking in something solid for so many seconds is let out of it. Who has been trying to get down from one spot for as long, and has not got so many metres, is let down, as far as there is ground so far below. */
const PATIENT = 3, TETHER = 2.2, DEEP = 16;
/** Heights at which a wall is felt, on the ground and in the air. A walker ducks under a low beam; in a jump the head has to clear it too, or the next jump comes out behind the wall. */
const WALK = [.42, 1.15], LEAP = [.42, 1.15, 1.62];

/** How fast whoever falls long turns towards a floor, in radians per second. */
const LEAN = 3;

/** How far a step looks for the other side of a crack in the floor, in metres. */
const CRACK = [.04, .07, .1];

/** How the ground treats the walker. */
export interface Footing {
  /** 'fixed': up never changes by walking. 'cling': up follows the surface, around edges and up walls. */
  mode: 'fixed' | 'cling';
  /** What an edge does in fixed mode: 'hold' stops the walker, 'fall' lets them go. */
  edge: 'hold' | 'fall';
  /** Smooth surface normal, when the world knows it better than its triangles do. */
  normal?: (p: THREE.Vector3, n: THREE.Vector3) => THREE.Vector3;
  /** The normal always points out of the solid, so it is never turned over to agree with the walker. For closed solids. */
  sided?: boolean;
  /** Cling mode, where there are floors on every side: after this many seconds of falling the walker turns towards the nearest one, or they could fall down a shaft for good. */
  lean?: number;
  /** Walking straight at something waist-high turns the walker along it instead of stopping them. */
  skirt?: boolean;
  /** Cling mode: whether the walker goes round an edge onto the next face. Default yes. A sheet with only one face says no, or a doorstep would turn them through it. */
  round?: boolean;
  /** Cling mode: how squarely somebody has to walk at an edge to go round it, as the cosine of the angle. Who walks along it more than at it stays on it. Default 0. */
  brink?: number;
  /** Cling mode: whether a wall met head-on may be walked up. Default yes. */
  climb?: (n: THREE.Vector3, p: THREE.Vector3) => boolean;
  /** Cling mode: how squarely a wall has to be met before it is walked up, 1 head-on. Whoever meets it at a flatter angle goes along it. */
  square?: number;
  /** Whether one walks off the edge here into the air, where edges elsewhere hold or turn the walker over. */
  off?: (p: THREE.Vector3) => boolean;
}

/**
 * Turns `fwd` part of the way towards `to`, both flat on the ground. Between two opposite ways there is no halfway: whoever has walked straight on for long would keep looking that way after
 * turning back, and walk backwards, the longer the further they had gone. So then they turn by way of one side, `by`.
 */
export function face(fwd: THREE.Vector3, to: THREE.Vector3, up: THREE.Vector3, part: number, by = new THREE.Vector3().crossVectors(up, fwd)) { const b = to.clone().normalize(); if (b.dot(fwd) < -.98) b.addScaledVector(by, .2); fwd.lerp(b, part); fwd.addScaledVector(up, -fwd.dot(up)).normalize(); }

export class Walker {
  readonly pos = V(); readonly up = new THREE.Vector3(0, 1, 0); readonly fwd = new THREE.Vector3(0, 0, 1);
  readonly vel = V(); /** Where the last step really went, in metres of its own size per second: along a wall, not into it. */ readonly went = V(); vy = 0; grounded = true; airTime = 0; scale = 1; speed = 0; body: Body | null = null;
  walkSpeed = 3.1; runSpeed = 6.4; gravity = 13; jumpSpeed = 5.4;
  /** Metres walked since the world was entered. */
  travelled = 0;
  /** The last place with room for a body, to go back to from a crack. */
  private roomy = new THREE.Vector3(1e9, 0, 0);
  /** Set when the up vector changed by more than a trace this frame, so camera and avatar can follow. */
  readonly turn = new THREE.Quaternion();
  footing: Footing = { mode: 'fixed', edge: 'hold' };

  place(p: THREE.Vector3, fwd: THREE.Vector3, up = new THREE.Vector3(0, 1, 0)) {
    this.pos.copy(p); this.up.copy(up).normalize(); this.fwd.copy(fwd).addScaledVector(this.up, -fwd.dot(this.up)).normalize();
    this.vel.set(0, 0, 0); this.went.set(0, 0, 0); this.net.set(0, 0, 0); this.vy = 0; this.grounded = true; this.airTime = 0; this.body = null; this.travelled = 0;
  }
  private setUp(n: THREE.Vector3) {
    if (n.dot(this.up) > .999999) return;
    q.setFromUnitVectors(this.up, n); this.turn.premultiply(q); this.vel.applyQuaternion(q); this.fwd.applyQuaternion(q);
    this.up.copy(n); this.fwd.addScaledVector(n, -this.fwd.dot(n)).normalize();
  }
  /** Whether p lies in something solid: whichever way one looks from there, there is one wall more to come out of than to go into. Solids may overlap. */
  within(col: Collider, p: THREE.Vector3) {
    const s = this.scale, x = new THREE.Vector3(Math.abs(this.up.x) < .6 ? 1 : 0, 0, Math.abs(this.up.x) < .6 ? 0 : 1).projectOnPlane(this.up).normalize(), o = p.clone().addScaledVector(this.up, .66 * s), at = new THREE.Vector3();
    const inside = (d: THREE.Vector3) => { let n = 0, far = 0; for (let i = 0; i < 12 && n < 1; i++) { const h = col.cast(at.copy(o).addScaledVector(d, far), d, 60 * s - far, true); if (!h) break; n += h.out ? 1 : -1; far += h.dist + .004 * s; } return n > 0; };
    if (!inside(this.up)) return false; for (let i = 0; i < 8; i++) if (!inside(x.clone().applyAxisAngle(this.up, i * Math.PI / 4))) return false; return true;
  }
  /** Ground for a body near p, not in anything and not against anything, or null. */
  room(col: Collider, p: THREE.Vector3, deep = DEEP) {
    const s = this.scale, up = this.up, h = col.cast(p.clone().addScaledVector(up, .62 * s), up.clone().negate(), (.62 + deep) * s, true); if (!h || h.out || h.n.dot(up) < .6 || this.within(col, h.p)) return null;
    const x = new THREE.Vector3(Math.abs(up.x) < .6 ? 1 : 0, 0, Math.abs(up.x) < .6 ? 0 : 1).projectOnPlane(up).normalize(); for (const y of WALK) for (let i = 0; i < 8; i++) if (col.cast(h.p.clone().addScaledVector(up, y * s), x.clone().applyAxisAngle(up, i * Math.PI / 4), .34 * s, true)) return null; return h.p;
  }
  /** Where they have been for a while, for how long they have been trying to get away from there, and for how long they have been in something solid. */
  private spot = V(); private tries = 0; private shut = 0; private look = 0;
  /** Nobody is shut in or left up somewhere for good, however they got there. */
  private letOut(col: Collider, wish: THREE.Vector3, dt: number) {
    const s = this.scale, up = this.up; if (this.pos.distanceTo(this.spot) > TETHER * s) { this.spot.copy(this.pos); this.tries = 0; } if (!this.grounded || this.body || wish.lengthSq() < .3) return;
    this.tries += dt; if ((this.look += dt) < .5) return; const d = wish.clone().normalize(); this.shut = this.within(col, this.pos) ? this.shut + this.look : 0; this.look = 0; if (this.shut) { if (this.shut > PATIENT) this.free(col, d); return; }
    if (this.tries < PATIENT || WALK.some((y) => col.cast(this.pos.clone().addScaledVector(up, y * s), d, .7 * s, true))) return;
    const to = this.pos.clone().addScaledVector(d, .4 * s), h = col.cast(to.clone().addScaledVector(up, .62 * s), up.clone().negate(), (.62 + DEEP) * s, true); if (h && !h.out && h.dist > 1.16 * s && h.n.dot(up) > .5) { this.pos.copy(to); this.grounded = false; this.vy = 0; this.airTime = 0; this.tries = 0; }
  }
  /** Out of what they are in, to the nearest ground beside it, or else on top of it. */
  private free(col: Collider, d: THREE.Vector3) {
    const s = this.scale, up = this.up, o = this.pos.clone().addScaledVector(up, .66 * s); let best: THREE.Vector3 | null = null;
    for (let i = 0; i < 16; i++) { const e = d.clone().applyAxisAngle(up, i * Math.PI / 8), h = col.cast(o, e, 60 * s, true); if (!h) continue; for (const more of [.45, .9]) { const p = this.room(col, this.pos.clone().addScaledVector(e, h.dist + more * s)); if (p && (!best || p.distanceTo(this.pos) < best.distanceTo(this.pos))) best = p; } }
    if (!best) { const h = col.cast(o, up, 60 * s, true); if (h) best = h.p.clone().addScaledVector(up, .02 * s); } if (best) { this.pos.copy(best); this.vy = 0; this.shut = 0; }
  }
  /** Where they have been going lately. Who is moved to and fro on one spot is held up as well. */
  private net = V();
  /** Seconds somebody has been pushing at something without getting on, the way round it that was found for them, and on which side of it they are going. */
  private held = 0; private round: { dir: THREE.Vector3; pace: number; t: number } | null = null; private hand = 1; /** The jump of this step was not asked for: they stood before something low. */ sprang = false;
  /** Whether a body gets from p to a point `far` metres along d, and stands there. `fine` also finds what is so narrow that it fits between their middle and their shoulders. */
  private clear(col: Collider, p: THREE.Vector3, d: THREE.Vector3, far: number, fine = false) {
    const s = this.scale, up = this.up; for (const y of WALK) { const h = col.cast(p.clone().addScaledVector(up, y * s), d, (far + .36) * s); if (h && h.n.dot(up) < .55) return null; }
    const side = up.clone().cross(d).multiplyScalar(.25 * s); for (const q of fine ? [1, -1, .5, -.5] : [1, -1]) { const h = col.cast(p.clone().addScaledVector(up, .66 * s).addScaledVector(side, q), d, (far + .12) * s); if (h && h.n.dot(up) < .55) return null; }   // and their shoulders
    const g = col.cast(p.clone().addScaledVector(d, far * s).addScaledVector(up, .62 * s), up.clone().negate(), 1.3 * s); return g && g.n.dot(up) > .5 ? g.p : null;
  }
  /** Feels its way along what stands before the walker, on one side of it, until the way they want to go is open. */
  private feel(col: Collider, wish: THREE.Vector3, hand: number) {
    let p = this.pos.clone(), off = 0, first: THREE.Vector3 | null = null, free = 0, n = 0; const STEP = .32;
    for (; n < 13; n++) {
      let to = null as THREE.Vector3 | null, d = wish; for (let a = Math.max(0, off - .8); a < 2.75 && !to; a += .26) { d = wish.clone().applyAxisAngle(this.up, hand * a); to = this.clear(col, p, d, STEP, !n); if (to) off = a; }
      if (!to) break; first ??= d.clone(); p = to; free = off < .27 ? free + 1 : 0; if (free > 2) return { dir: first, len: n - 2, out: true };
    }
    return first ? { dir: first, len: n, out: false } : null;
  }
  /** Something low stands before the walker, and there is ground on top of it and behind it that is no lower than here. */
  private hurdle(col: Collider, wish: THREE.Vector3) {
    const s = this.scale, up = this.up, down = up.clone().negate(), at = (m: number) => { const h = col.cast(this.pos.clone().addScaledVector(wish, m * s).addScaledVector(up, 1.7 * s), down, 2.05 * s); return h && h.n.dot(up) > .5 ? h.p.clone().sub(this.pos).dot(up) / s : null; };
    const h = col.cast(this.pos.clone().addScaledVector(up, WALK[0] * s), wish, .8 * s); if (!h || h.n.dot(up) > .55 || col.cast(this.pos.clone().addScaledVector(up, 1.5 * s), wish, 1.6 * s)) return false;
    const top = at(h.dist / s + .16), on = at(h.dist / s + 1.1); return top !== null && top > .3 && top < 1 && on !== null && on > -.3 && on < 1.3;
  }
  /** Nobody is held up for good by a railing, a post or the rim of a basin. Who keeps pushing is led round it, slower than they walk, and over it where a jump would do. Says which way they go instead, and whether they jump. */
  private help(col: Collider, wish: THREE.Vector3, dt: number): { wish: THREE.Vector3; jump: boolean } {
    const as = { wish, jump: false }; if (!this.grounded || wish.lengthSq() < .3) { this.held = Math.max(0, this.held - dt * 3); this.round = null; return as; }
    const want = this.walkSpeed * wish.length(), d = wish.clone().normalize();
    if (!this.round) { this.held = this.speed < .3 * want || this.net.length() < .1 * want ? this.held + dt : Math.max(0, this.held - dt * 3); if (this.held < .14) return as; if (this.footing.mode === 'cling' && this.climbable(col, d)) return as; this.round = { dir: d, pace: 0, t: 0 }; }
    const r = this.round; this.held += dt; if ((r.t -= dt) <= 0) {
      r.t = .1; if (this.clear(col, this.pos, d, .55, true)) { this.round = null; this.held = 0; return as; }
      // the side they have begun on is kept, unless the other is much shorter. Without a way round to be seen they go where they slide by themselves, and from straight before a wall to either side
      const a = this.feel(col, d, this.hand), b = this.feel(col, d, -this.hand), len = (q: typeof a) => q?.out ? q.len : 99, on = (q: typeof a) => q ? q.dir.dot(d) : -1;
      const other = len(a) < 99 || len(b) < 99 ? len(b) < len(a) * .5 : on(b) > on(a) + .04 && on(b) > .12, best = other ? b : a ?? b; if (best && best === b) this.hand = -this.hand; if (best) r.dir.copy(best.dir); r.pace = !best ? 0 : best.out ? .62 : .4;
      if (this.held > .65 && !(best?.out && best.len < 4) && this.hurdle(col, d)) { this.held = 0; this.round = null; this.vel.copy(d).multiplyScalar(this.walkSpeed * this.scale); return { wish, jump: true }; }
    }
    return r.pace ? { wish: r.dir.clone().multiplyScalar(r.pace), jump: false } : as;
  }
  /** Whether what stands before the walker is something they walk up. */
  private climbable(col: Collider, d: THREE.Vector3) { const h = col.cast(this.pos.clone().addScaledVector(this.up, WALK[0] * this.scale), d, .7 * this.scale); return !!h && (this.footing.climb?.(h.n, h.p) ?? true); }
  /** wish: unit-or-zero direction in the tangent plane. */
  step(col: Collider, wish: THREE.Vector3, run: boolean, jump: boolean, dt: number) {
    this.turn.identity(); this.letOut(col, wish, dt); const led = this.help(col, wish, dt); this.sprang = led.jump && !jump; wish = led.wish; jump ||= led.jump;
    const s = this.scale;
    if (this.body) col.carry(this.body, this.pos);
    const top = (run ? this.runSpeed : this.walkSpeed) * s, k = 1 - Math.exp(-dt * (this.grounded ? 11 : 2.5));
    this.vel.lerp(a.copy(wish).multiplyScalar(top), k);
    if (wish.lengthSq() > .01) { const t = 1 - Math.exp(-dt * 12); face(this.fwd, wish, this.up, t); }
    if (jump && this.grounded) { this.vy = this.jumpSpeed * s; this.grounded = false; this.airTime = 0; this.body = null; }
    const len = this.vel.length() * dt, n = Math.max(1, Math.ceil(len / (.12 * s))), before = b.copy(this.pos).clone();
    for (let i = 0; i < n; i++) this.slide(col, this.vel.clone().multiplyScalar(dt / n), dt / n);
    if (!this.body && (this.footing.mode === 'fixed' || this.footing.climb)) {
      if (!this.squeezed(col)) this.roomy.copy(this.pos); else if (this.roomy.distanceTo(this.pos) < len + .1 * s) this.pos.copy(this.roomy);
      this.keepOff(col);
    }
    this.went.copy(this.pos).sub(before).divideScalar(Math.max(dt, 1e-4) * s); this.speed = this.went.length(); this.net.lerp(this.went, 1 - Math.exp(-dt * 14)); if (this.speed < 40) this.travelled += this.speed * dt;
  }

  /** Whether there is a wall close by on two opposite sides: a crack that a line fits into and a body does not. It asks the place only, not the way one faces, or a turn on the spot would change the answer. */
  private squeezed(col: Collider) {
    const s = this.scale, up = this.up, o = this.pos.clone().addScaledVector(up, .66 * s), x = new THREE.Vector3(Math.abs(up.x) < .6 ? 1 : 0, 0, Math.abs(up.x) < .6 ? 0 : 1).projectOnPlane(up).normalize(), y = new THREE.Vector3().crossVectors(up, x), dir = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      const t = i * Math.PI / 4; dir.copy(x).multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t));
      const h = col.cast(o, dir, .2 * s); if (!h || Math.abs(h.n.dot(up)) > .55) continue;
      const n = h.n.clone(), k = col.cast(o, dir.negate(), .3 * s - h.dist); if (k && k.n.dot(n) < -.8) return true;
    }
    return false;
  }
  /** Whoever walks nearly along a wall meets it at so flat an angle that they could creep into it. This holds them a little way off on every side, but not from a wall they can walk up. */
  keepOff(col: Collider) {
    const s = this.scale, R = .22 * s, side = c.crossVectors(this.up, this.fwd).normalize().clone();
    for (let it = 0; it < 2; it++) {
      let deep = .01 * s, off = null as THREE.Vector3 | null;
      for (const y of [.66, 1.15]) for (let i = 0; i < 8; i++) {
        const t = i * Math.PI / 4, dir = d.copy(this.fwd).multiplyScalar(Math.cos(t)).addScaledVector(side, Math.sin(t)), h = col.cast(a.copy(this.pos).addScaledVector(this.up, y * s), dir, R);
        if (!h || h.body || Math.abs(h.n.dot(this.up)) > .55 || this.footing.mode === 'cling' && this.footing.climb?.(h.n, h.p)) continue; const n = h.n.addScaledVector(this.up, -h.n.dot(this.up)).normalize(), into = R - h.dist * Math.abs(dir.dot(n)); if (into > deep) { deep = into; off = n; }
      }
      if (!off) return; off.multiplyScalar(Math.min(deep, .05 * s)); if (this.grounded && !col.cast(a.copy(this.pos).add(off).addScaledVector(this.up, .62 * s), d.copy(this.up).negate(), 1.16 * s)) return; if (this.footing.mode === 'cling' && col.cast(a.copy(this.pos).add(off).addScaledVector(this.up, .1 * s), this.up, s)) return;
      if (col.cast(a.copy(this.pos).addScaledVector(this.up, .66 * s), d.copy(off).normalize(), off.length() + .02 * s)) return; this.pos.add(off);
    }
  }

  /** Whether a surface goes on for .3 m both along t and across it, to one side at least. A post does not: it is walked round, for nobody could take a step on it. */
  private broad(col: Collider, p: THREE.Vector3, n: THREE.Vector3, t: THREE.Vector3) {
    const s = this.scale, across = new THREE.Vector3().crossVectors(t, n).normalize(), along = new THREE.Vector3().crossVectors(n, across), down = n.clone().negate();
    return [across, along].every((q) => [1, -1].some((k) => { const h = col.cast(p.clone().addScaledVector(n, .3 * s).addScaledVector(q, .3 * s * k), down, .45 * s); return !!h && h.n.dot(n) > .7; }));
  }
  private slide(col: Collider, mv: THREE.Vector3, h: number) {
    const s = this.scale, up = this.up, R = .32 * s, L = mv.length();
    if (L > 1e-6) {
      const dir = c.copy(mv).divideScalar(L);
      for (let it = 0; it < 2; it++) {
        let hit = null as ReturnType<Collider['cast']>, low = false;
        for (const y of this.grounded ? WALK : LEAP) { const o = a.copy(this.pos).addScaledVector(up, y * s); const t = col.cast(o, dir, R + L); if (t && t.n.dot(up) < .55 && (!hit || t.dist < hit.dist)) { hit = t; low = y < 1; } else if (t && hit && t.n.dot(up) < .55) low = false; }
        if (!hit) break;
        if (this.footing.mode === 'cling' && this.grounded && hit.n.dot(dir) < -(this.footing.square ?? .35) && (this.footing.climb?.(hit.n, hit.p) ?? true) && this.broad(col, hit.p, hit.n, up)) { this.pos.copy(hit.p); this.setUp(hit.n.clone().normalize()); this.snapNormal(); return; }
        const n = d.copy(hit.n).addScaledVector(up, -hit.n.dot(up)).normalize(); const into = mv.dot(n); if (into < 0) mv.addScaledVector(n, -into);
        if (this.footing.skirt && low && !it && into < 0 && mv.lengthSq() < L * L * .3) { const side = mv.dot(e.crossVectors(up, n)) < 0 ? -1 : 1; mv.copy(e).multiplyScalar(side * L * .55); }
        const off = Math.min(R - hit.dist, .06 * s) * Math.abs(dir.dot(n)); if (off > 0 && !col.cast(a.copy(this.pos).addScaledVector(up, .66 * s), n, off + .02 * s)) this.pos.addScaledVector(n, off);   // off one wall, but in a crack not through the other
        const l = mv.length(); if (l < 1e-6) { mv.set(0, 0, 0); break; } dir.copy(mv).divideScalar(l);
      }
    }
    if (!this.grounded) { this.air(col, mv, h); return; }
    if (this.ground(col, mv) || this.over(col, mv)) return;
    // what one stood on has driven away
    if (!col.cast(a.copy(this.pos).addScaledVector(up, .62 * s), b.copy(up).negate(), 1.16 * s)) { this.pos.add(mv); this.grounded = false; this.vy = 0; this.airTime = 0; this.body = null; return; }
    if (this.footing.off?.(this.pos)) { this.pos.add(mv); this.grounded = false; this.vy = 0; this.airTime = 0; this.body = null; return; }
    if (this.footing.mode === 'cling' && this.footing.round !== false) { const round = this.wrapEdge(col, mv); if (round) return; if (round === false) { mv.multiplyScalar(-.2); this.pos.add(mv); return; } }
    if (this.footing.edge === 'fall') { this.pos.add(mv); this.grounded = false; this.vy = 0; this.airTime = 0; this.body = null; return; }
    // whatever a jump gets onto, a step gets off again
    const low = col.cast(a.copy(this.pos).add(mv).addScaledVector(up, .62 * s), b.copy(up).negate(), (.62 + DROP) * s); if (low && low.n.dot(up) > .5) { this.pos.add(mv); this.grounded = false; this.vy = 0; this.airTime = 0; this.body = null; return; }
    // edge holds: try sliding along it, but not into the end of a wall that stands on it
    for (const sgn of [1, -1]) for (const ang of [.5, 1, 1.35]) {
      const m = e.copy(mv).applyAxisAngle(up, sgn * ang).multiplyScalar(Math.cos(ang)), l = m.length(), to = c.copy(m).normalize();
      if (l > 1e-6 && WALK.some((y) => { const t = col.cast(a.copy(this.pos).addScaledVector(up, y * s), to, R + l); return t && Math.abs(t.n.dot(up)) < .55 && (t.dist < .1 * s + l || Math.abs(t.n.dot(to)) > .35); })) continue;
      if (this.ground(col, m)) return;
    }
  }
  /** Where two floors meet there may be a crack of a few centimetres between them, and the side of a low step may lean out a little. A short step ends in the one and on the other. Whoever finds ground right behind it, no higher or lower than one steps, goes there. */
  private over(col: Collider, mv: THREE.Vector3) {
    const s = this.scale, L = mv.length(), up = this.up; if (L < 1e-6) return false;
    const down = (to: THREE.Vector3) => col.cast(this.pos.clone().add(to).addScaledVector(up, .62 * s), up.clone().negate(), 1.16 * s), here = down(mv);
    // along the leaning side of a step the other end of it is to one side
    for (const turn of here && here.n.dot(up) < .5 ? [0, .6, -.6, 1.2, -1.2] : [0]) for (const far of CRACK) { if (far * s <= L) continue; const to = mv.clone().applyAxisAngle(up, turn).multiplyScalar(far * s / L), h = down(to); if (h && h.dist > .32 * s && h.n.dot(up) > .9) return this.ground(col, to); }
    return false;
  }
  private ground(col: Collider, mv: THREE.Vector3): boolean {
    const s = this.scale, o = a.copy(this.pos).add(mv).addScaledVector(this.up, .62 * s), h = col.cast(o, b.copy(this.up).negate(), 1.16 * s);
    if (!h || h.n.dot(this.up) < .5) return false;
    // a step this high would have stopped them as a wall: this is something that hangs over the ground lower than the ray starts. Who came down under it already steps up onto it
    if (this.footing.mode === 'cling' && h.dist < .18 * s && !col.cast(o.copy(this.pos).addScaledVector(this.up, .62 * s), b, .18 * s)) return true;
    // before a post, half a step up, one stays where one is
    if (this.footing.mode === 'cling' && h.dist < .32 * s && !this.broad(col, h.p, h.n, this.fwd) && !this.broad(col, h.p.clone().addScaledVector(this.fwd, .3 * s), h.n, this.fwd)) return true;
    this.pos.copy(h.p); this.body = h.body;
    if (this.footing.mode === 'cling') { const n = this.footing.normal ? this.footing.normal(this.pos, d.copy(h.n)) : h.n; if (!this.footing.sided && n.dot(this.up) < 0) n.negate(); this.setUp(n.clone().normalize()); }
    return true;
  }
  private snapNormal() { if (this.footing.normal) { const n = this.footing.normal(this.pos, d.copy(this.up)); if (!this.footing.sided && n.dot(this.up) < 0) n.negate(); this.setUp(n.clone().normalize()); } }
  /** Round an edge onto the next side. Null when this is something that moves and is not for climbing: one steps off it. */
  private wrapEdge(col: Collider, mv: THREE.Vector3, last = false): boolean | null {
    const L = mv.length(); if (L < 1e-6) return true; const s = this.scale, dir = c.copy(mv).divideScalar(L), back = b.copy(dir).negate();
    const o = a.copy(this.pos).addScaledVector(dir, L + .3 * s).addScaledVector(this.up, -.3 * s), h = col.cast(o, back, .9 * s);
    if (this.body && !(this.footing.climb?.(h?.n ?? dir, h?.p ?? this.pos) ?? true)) return null; if (!h) return false;
    // where two blocks meet in a corner the ground goes on, or what lies ahead is solid: then this was looked for from inside it
    const on = col.cast(o.addScaledVector(this.up, .6 * s), d.copy(this.up).negate(), .6 * s); if (on) { if (on.n.dot(this.up) < .5) return false; this.pos.copy(on.p); return true; }
    // the side of something that stands on this floor is not a floor itself: one steps off it
    const n = h.n.clone().normalize(), to = this.footing.normal?.(h.p.clone(), n.clone()).dot(n) ?? 1; if ((this.footing.sided ? to : Math.abs(to)) < .5) return null;
    if (!last && dir.dot(n) < (this.footing.brink ?? 0)) { const by = mv.clone().addScaledVector(n, -mv.dot(n)); return this.ground(col, by) || this.wrapEdge(col, by, true) === true; }
    // and there has to be room to stand upright
    if ([.2, 0, -.2].some((w) => col.cast(o.copy(h.p).addScaledVector(this.up, w * s).addScaledVector(n, .1 * s), n, 1.1 * s))) return false;
    this.pos.copy(h.p).addScaledVector(this.up, .02 * s); this.setUp(n); this.snapNormal(); return true;
  }
  /** Turns towards a floor that lies another way than down, by so many radians at most. */
  tip(n: THREE.Vector3, most: number) {
    const w = this.up.angleTo(n); if (w < 1e-4) return; const round = new THREE.Vector3().crossVectors(this.up, n); if (round.lengthSq() < 1e-6) round.copy(this.fwd);
    this.setUp(this.up.clone().applyAxisAngle(round.normalize(), Math.min(w, most)));
  }
  private air(col: Collider, mv: THREE.Vector3, h: number) {
    const s = this.scale; this.airTime += h; if (this.footing.lean !== undefined) { const late = -this.vy / (this.gravity * s) - this.footing.lean; if (late > 0) this.tip(this.footing.normal!(this.pos, d.copy(this.up)).clone(), Math.min(LEAN, 5 * late) * h); }
    this.vy = Math.max(this.vy - this.gravity * s * h, -34 * s); this.pos.add(mv);
    const dy = this.vy * h;
    if (dy > 0) { const t = col.cast(a.copy(this.pos).addScaledVector(this.up, .5 * s), this.up, 1.2 * s + dy); if (t) this.vy = 0; else this.pos.addScaledVector(this.up, dy);
      // a slope that one rises into carries the feet up along it: no wall is felt there, and further on one would be underneath
      const f = col.cast(a.copy(this.pos).addScaledVector(this.up, .5 * s), b.copy(this.up).negate(), .5 * s); if (f && f.n.dot(this.up) > .5) this.pos.copy(f.p); return; }
    const t = col.cast(a.copy(this.pos).addScaledVector(this.up, .5 * s), b.copy(this.up).negate(), .5 * s - dy);
    // come down against the side of something that stands on the next floor, one turns towards that floor and falls on
    if (t && this.footing.mode === 'cling' && this.footing.normal) { const n = this.footing.normal(t.p.clone(), t.n.clone()).clone().normalize(); if (!this.footing.sided && n.dot(t.n) < 0) n.negate(); if (n.dot(t.n) < .5) { this.pos.copy(t.p).addScaledVector(t.n, .34 * s); this.setUp(n); this.vy = 0; return; } }
    if (t && t.n.dot(this.up) > .4) { this.pos.copy(t.p); this.grounded = true; this.vy = 0; this.body = t.body; } else this.pos.addScaledVector(this.up, dy);
  }
  /** Carry the whole state through a symmetry of the world (rotation, translation, uniform scale). */
  transform(M: THREE.Matrix4) {
    const sc = M.getMaxScaleOnAxis(); this.pos.applyMatrix4(M); this.up.transformDirection(M); this.fwd.transformDirection(M);
    const l = this.vel.length(); if (l > 1e-9) this.vel.transformDirection(M).multiplyScalar(l * sc); this.vy *= sc; this.scale *= sc;
  }
}
