import * as THREE from 'three';
import { Avatar } from '../../engine/avatar';
import type { Game } from '../../engine/game';
import type { WorldShader } from '../../engine/material';
import { Walker } from '../../engine/walker';
import type { Lamp } from '../../engine/world';

/*
 * The walker at other times.
 *
 * The year is a loop of four turns round the tower, and whoever stands somewhere in it stays there. So the path holds the walker
 * more than once. One self is a year older and always a little way ahead: they lead through the first year, wait where something
 * can be done, and stop in the gate where they stood at the beginning. The other is younger. Everything the walker does is
 * written down, and whoever turns back, or comes round to where they began, meets it being done.
 */
type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2, UP = V(0, 1, 0), sm = THREE.MathUtils.smoothstep;
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Turns between two times of the year, the short way, -2 to 2. */
const apart = (a: number, b: number) => mod(a - b + 2, 4) - 2;

/** What the walker did, fifteen times a second. Standing about for longer than a moment is left out. */
class Diary {
  static readonly RATE = 15; private static readonly WIDE = 9; private static readonly ROOM = 36000;
  private d = new Float32Array(Diary.ROOM * Diary.WIDE); private due = 0; private still = 0; n = 0;
  /** Whether the first page is still in it. */ whole = true;
  clear() { this.n = this.due = this.still = 0; this.whole = true; }
  write(k: Walker, L: number, dt: number) {
    this.still = k.speed < .15 && k.grounded ? this.still + dt : 0; if (this.still > 1.2 || (this.due += dt) < 1 / Diary.RATE) return; this.due = Math.min(this.due - 1 / Diary.RATE, 1 / Diary.RATE);
    if (this.n === Diary.ROOM) { const cut = Diary.ROOM / 4; this.d.copyWithin(0, cut * Diary.WIDE); this.n -= cut; this.whole = false; }
    this.d.set([k.pos.x, k.pos.y, k.pos.z, k.fwd.x, k.fwd.z, L, k.speed, k.grounded ? 1 : 0, k.vy], this.n++ * Diary.WIDE);
  }
  L(i: number) { return this.d[i * Diary.WIDE + 5]; }
  /** Which way round the walker was going, or 0. */
  way(i: number) { const a = this.L(Math.max(0, i - 6)), b = this.L(Math.min(this.n - 1, i + 6)); return Math.abs(b - a) < .004 ? 0 : Math.sign(b - a); }
  read(at: number, k: Walker) {
    const W = Diary.WIDE, i = Math.min(this.n - 1, Math.floor(at)), j = Math.min(this.n - 1, i + 1), f = at - i, d = this.d, mix = (c: number) => d[i * W + c] + (d[j * W + c] - d[i * W + c]) * f;
    k.pos.set(mix(0), mix(1), mix(2)); k.fwd.set(mix(3), 0, mix(4)); if (k.fwd.lengthSq() < 1e-4) k.fwd.set(d[i * W + 3], 0, d[i * W + 4]); k.fwd.normalize(); k.speed = mix(6); k.grounded = d[i * W + 7] > .5; k.vy = mix(8); return mix(5);
  }
}

/** A second surveyor, with a lamp of their own. */
class Self {
  readonly k = new Walker(); readonly avatar: Avatar; readonly lamp: Lamp = { p: V(0, -900, 0), r: 6, c: new THREE.Color(0, 0, 0) };
  on = false; /** In the picture now. */ seen = false; L = 0; private was = V();
  constructor(ws: WorldShader, scene: THREE.Scene) { this.avatar = new Avatar(ws); this.avatar.visible = false; this.avatar.root.visible = false; scene.add(this.avatar.root); const { children } = this.avatar.root; children.forEach((c, i) => { c.userData.noShadow = i > 1 && i !== children.length - 2; }); }   // legs, feet, lamp and tape: the cloak covers their shadows
  /** Call once a frame after the walker was moved. `there` says whether this place shows the time they are in. */
  show(gm: Game, there: boolean, dt: number) {
    const far = sm(gm.orbit.overview, .02, .2), now = this.on && there && far < 1; if (now && !this.seen) { this.avatar.snap(); this.was.copy(this.k.pos); } this.seen = now; this.avatar.root.visible = this.avatar.visible = now;
    if (!now) { this.lamp.p.set(0, -900, 0); return; }
    this.k.scale = 1 - far; this.k.vel.copy(this.k.pos).sub(this.was).divideScalar(Math.max(dt, 1e-4)); this.was.copy(this.k.pos); this.avatar.update(this.k, gm.world.collider, gm.time + 40, dt); this.lamp.p.copy(this.avatar.lampPos); this.lamp.c.set('#ffb765').multiplyScalar(1 - far);
  }
}

export interface SelvesPlan {
  /** Radius of the path. */ path: number;
  /** Lift where the walker begins. */ start: number;
  /** Turns after the start at which the older self waits, how far from the path, and what they look at there. */ stops: { at: number; out: number; look: () => V3 | null }[];
  /** Somebody trod here. */ tread: (p: V3, fwd: V3) => void;
  /** The walker has met themself. */ met: (at: V3) => void;
}

/** How near is a meeting, how long one looks at the other, and how long they wait to be seen. */
const NEAR = 2.7, LOOK = 2.4, WAIT = 9;

export class Selves {
  readonly older: Self; readonly younger: Self; readonly lamps: Lamp[]; private diary = new Diary(); private way = 0; private lastL: number; private start: number;
  // the younger one: where in the diary, and what they make of the walker
  private at = 0; private greet = 0; private known = false; private shared = 0; private aside = 0; private cool = 0; private frozen = false; private dawned = false; private lonely = 0;
  // the older one: seconds stood, the next stop, on the move, joined with the walker
  private stood = 0; private stop = 0; private going = false; private hop = 0; private joined = 0; private trod = V();

  constructor(ws: WorldShader, scene: THREE.Scene, private o: SelvesPlan) { this.older = new Self(ws, scene); this.younger = new Self(ws, scene); this.lamps = [this.older.lamp, this.younger.lamp]; this.start = this.lastL = o.start; this.reset(o.start); }
  /** The walker was put somewhere from outside. */
  reset(L: number) { this.diary.clear(); this.lastL = L; this.way = 0; this.younger.on = this.dawned = this.frozen = false; this.cool = 0; this.start = L; this.older.on = true; this.older.L = L + this.o.stops[0].at; this.stop = this.stood = this.joined = 0; this.going = false; this.stand(0); }
  /** Turns the older one still has before them. */
  private get end() { return this.start + this.o.stops[0].at + 4; }

  update(gm: Game, L: number, shown: (a: number) => number, inside: boolean, dt: number) {
    const k = gm.walker, turn = (L - this.lastL) / Math.max(dt, 1e-4); this.lastL = L; this.way += (THREE.MathUtils.clamp(turn, -.2, .2) - this.way) * (1 - Math.exp(-dt * 2.2)); this.diary.write(k, L, dt);
    const there = (s: Self) => Math.abs(apart(shown(Math.atan2(s.k.pos.z, s.k.pos.x)), s.L)) < .5;
    this.lead(gm, L, inside, dt); this.follow(gm, L, inside, dt); this.older.show(gm, there(this.older), dt); this.younger.show(gm, there(this.younger), dt);
    const near = [this.older, this.younger].filter((s) => s.seen && s.k.pos.distanceTo(k.pos) < 7).sort((a, b) => a.k.pos.distanceToSquared(k.pos) - b.k.pos.distanceToSquared(k.pos))[0]; gm.avatar.gaze = near ? near.avatar.tip : null;
  }
  private inView(gm: Game, p: V3) { const c = gm.orbit.cam, q = p.clone().addScaledVector(UP, 1), n = q.clone().project(c); if (Math.abs(n.x) > .96 || Math.abs(n.y) > .96 || n.z > 1) return false; const d = q.sub(c.position), l = d.length(); return !gm.world.collider.cast(c.position, d.divideScalar(l), l - .5); }

  /** The older self keeps ahead by as much as the walker leaves them, and waits for whoever dawdles. */
  private lead(gm: Game, L: number, inside: boolean, dt: number) {
    const s = this.older, w = gm.walker, k = s.k, round = TAU * this.o.path; if (!s.on) return;
    if (L > this.end + .4 || (this.joined && this.joined > .55)) { s.on = false; s.avatar.gaze = null; return; }
    if (L > s.L + .02 && s.L < this.end - .01) { s.L = Math.min(this.end, L + .3); while (this.stop < this.o.stops.length && this.o.stops[this.stop].at + this.start < s.L) this.stop++; this.going = false; }   // the walker found a shorter way through the year
    s.L = Math.min(s.L, Math.max(this.start + this.o.stops[0].at, L + .46));
    const gap = (s.L - L) * round, stop = this.o.stops[this.stop], held = stop && s.L >= this.start + stop.at - 1e-4, last = s.L >= this.end - 1e-4;
    if (last && !this.joined && !inside && k.pos.distanceTo(w.pos) < 1.8) { this.joined = 1e-3; gm.emit('chime', { note: 2, far: false }); gm.emit('flutter', { count: 4 }); this.o.met(k.pos.clone()); }
    if (this.joined) { this.joined += dt; const e = sm(this.joined, 0, .5); k.pos.lerp(w.pos, e); k.fwd.lerp(w.fwd, e).normalize(); k.speed = w.speed; return; }   // and then there is only one of them
    if (held) { this.stood += dt; if (gap < 6.5 || (this.stop && this.stood > 16)) { this.stop++; this.stood = 0; this.going = true; } }
    if (last) this.going = false; else if (!held) this.going = gap < (this.going ? 15 : 11);
    if (this.going) {
      const v = gap < 7 ? Math.max(6.6, w.speed * 1.05) : Math.max(3.1, Math.min(6.4, w.speed)), next = this.o.stops[this.stop], until = Math.min(this.end, next ? this.start + next.at : 1e9), was = k.pos.clone(); s.L = Math.min(until, s.L + v * dt / (TAU * this.radius(s.L))); this.stand(0, gm);
      const d = k.pos.clone().sub(was).setY(0); if (d.lengthSq() > 1e-8) k.fwd.lerp(d.normalize(), 1 - Math.exp(-dt * 9)).normalize(); k.speed = v; k.grounded = true; this.hop = 0; s.avatar.gaze = null; if (k.pos.distanceTo(this.trod) > .52) { this.trod.copy(k.pos); this.o.tread(k.pos, k.fwd); }
    } else {
      const at = held && this.stop ? stop.look() : null, to = (at ?? w.pos).clone().sub(k.pos).setY(0); k.speed = 0; if (to.lengthSq() > .01) { to.normalize(); if (to.dot(k.fwd) < -.95) to.addScaledVector(V(-k.fwd.z, 0, k.fwd.x), .4); k.fwd.lerp(to, 1 - Math.exp(-dt * 5)).normalize(); }
      s.avatar.gaze = at ?? gm.avatar.tip; this.hop = gap < 30 ? (this.hop + dt) % 5 : 0; const t = this.hop - 4.3, y = t > 0 ? Math.max(0, 2.9 * t - 6.5 * t * t) : 0; k.grounded = y <= 0; this.stand(y, gm);   // come on
    }
  }
  private radius(L: number) { let r = this.o.path; for (const q of this.o.stops) r += q.out * (1 - sm(Math.abs(L - this.start - q.at), .006, .05)); return r; }
  private stand(y: number, gm?: Game) { const L = this.older.L, a = L * TAU, r = this.radius(L), p = this.older.k.pos.set(Math.cos(a) * r, 0, Math.sin(a) * r), h = gm?.world.collider.cast(p.clone().setY(1.6), UP.clone().negate(), 3); p.y = (h ? h.p.y : 0) + y; }

  /** The younger self does again what the walker did. They come from behind the tower, so nobody sees them begin. */
  private follow(gm: Game, L: number, inside: boolean, dt: number) {
    const s = this.younger, w = gm.walker, k = s.k, log = this.diary, dir = Math.abs(this.way) > .012 ? Math.sign(this.way) : 0; this.cool -= dt;
    if (!s.on) {
      if (inside || gm.orbit.overview > .1 || log.n < Diary.RATE * 3) return;
      // a year on, whoever arrived then is still standing where they arrived
      if (log.whole && !this.dawned && Math.abs(L - this.start) > 3.45 && Math.abs(L - this.start) < 4.6 && Math.abs(apart(L, this.start)) > .3) { this.dawned = this.frozen = true; this.begin(0); return; }
      if (this.cool > 0 || !dir) return;
      for (let i = log.n - Diary.RATE * 4; i >= 4; i -= 3) { const d = apart(log.L(i), L) * dir; if (d > .27 && d < .4 && log.way(i) === -dir) { this.begin(i); return; } }
      if (this.dawned) for (let i = 4; i < log.n - Diary.RATE * 20; i += 5) { const d = apart(L, log.L(i)) * dir; if (Math.abs(L - log.L(i)) > 2 && d > .1 && d < .3 && log.way(i) === dir) { log.read(i, k); if (!this.inView(gm, k.pos)) { this.begin(i); return; } } }
      return;
    }
    const dist = k.pos.distanceTo(w.pos), near = s.seen && !inside && dist < (this.greet ? NEAR + 1.2 : NEAR); s.avatar.gaze = s.seen && dist < 8 ? gm.avatar.tip : null;
    if (near && !this.known) { if (!this.greet) gm.emit('chime', { note: 4, far: false, level: .6 }); this.greet += dt; if (this.inView(gm, k.pos)) this.shared += dt; if (this.shared > .35) this.o.met(k.pos.clone()); if ((this.greet > LOOK && this.shared > .8) || this.greet > WAIT) { this.known = true; this.frozen = false; } }
    else if (this.greet && !this.known && dist > NEAR + 1.2) { this.known = this.shared > .35; this.greet = 0; this.frozen = false; }
    if (Math.abs(L - this.start) > 4.6) this.frozen = false; const halt = this.frozen || (near && !this.known);
    if (halt) {   // they stop, turn round and look up
      k.speed = 0; if (this.greet) { const to = w.pos.clone().sub(k.pos).setY(0).normalize(); if (to.dot(k.fwd) < -.95) to.addScaledVector(V(-k.fwd.z, 0, k.fwd.x), .4); k.fwd.lerp(to, 1 - Math.exp(-dt * 6)).normalize(); const t = this.greet - .7, y = t > 0 ? Math.max(0, 2.9 * t - 6.5 * t * t) : 0; k.pos.y = this.floor + y; k.grounded = y <= 0; }
      return;
    }
    if (this.at < log.n - 2) this.at = Math.min(log.n - 2, this.at + dt * Diary.RATE); const f = k.fwd.clone(); s.L = log.read(this.at, k); if (this.at >= log.n - 2) k.speed = 0; this.floor = k.pos.y; k.fwd.lerp(f, Math.exp(-dt * 9)).normalize();
    const side = V(-k.fwd.z, 0, k.fwd.x), off = k.pos.clone().sub(w.pos).setY(0), room = off.length() < 2.4 ? .95 * (off.dot(side) < 0 ? -1 : 1) : 0; this.aside += (room - this.aside) * (1 - Math.exp(-dt * 4)); if (Math.abs(this.aside) > .01) k.pos.addScaledVector(side, this.aside);
    // gone once nobody sees them any more
    this.lonely = dist > 22 || !s.seen ? this.lonely + dt : 0; if (this.lonely > (this.known ? 1.5 : 14) && !this.inView(gm, k.pos)) { s.on = false; s.avatar.gaze = null; this.cool = 6; }
  }
  private floor = 0;
  private begin(i: number) { const s = this.younger; this.at = i; s.L = this.diary.read(i, s.k); if (this.frozen) s.k.speed = 0; this.floor = s.k.pos.y; s.on = true; this.greet = this.shared = this.aside = this.lonely = 0; this.known = false; }
  get debug() { return { older: { on: this.older.on, seen: this.older.seen, L: this.older.L, p: this.older.k.pos.toArray(), going: this.going, stop: this.stop }, younger: { on: this.younger.on, seen: this.younger.seen, L: this.younger.L, p: this.younger.k.pos.toArray(), at: this.at, frozen: this.frozen, greet: this.greet, known: this.known }, diary: this.diary.n }; }
}
