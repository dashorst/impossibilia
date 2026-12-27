import * as THREE from 'three';
import type { Input } from './input';
import type { Walker } from './walker';
import type { Collider, Hit } from './collider';

export interface CamSpec { /** How far the opening comes round, in radians, and which way: .5 unless something stands in the way there. */ turn?: number; min: number; max: number; start: number; pitch: number; minPitch: number; maxPitch: number; focus: THREE.Vector3; focusFrom: number; focusTo: number; /** From how far off the focus is in the middle, and no longer the walker: from as far as one can go, unless said otherwise. */ whole?: number; fov: number; /** Up to which distance walls hold the eye back, 14 unless there is a room one should not look into from outside. */ near?: number; /** Where the opening starts, for worlds that have no outside to start from. */ from?: number; /** How far above the walker's feet the eye stays, in metres, where nothing solid keeps it there: over water, or on ground that is only drawn. */ sill?: number; /** The buildings are empty inside, so also from further away the eye stays out of them. */ hollow?: boolean; /** The world moves the eye away from walls beside the walker itself. */ aside?: boolean }
export const CAM: CamSpec = { min: 2.4, max: 90, start: 8, pitch: .42, minPitch: -.5, maxPitch: 1.45, focus: new THREE.Vector3(), focusFrom: 16, focusTo: 60, fov: 46 };

const FAR = 2400;
/** Up to this distance the eye stays on the walker's side of every wall. Further out it looks at the structure and passes through. */
const NEAR = 14;
/** Closer than this the eye is with the walker, and further off it looks at the place. */
const WITH = 13;
/** With less than ROOM metres between eye and walker the eye climbs as well, in these steps, but never beyond HIGH by itself: from straight above nobody knows which way is on. A step has to give COST metres for every radian. */
const RAISES = [0, .2, .4, .6, .8], ROOM = 4.2, HIGH = 1, COST = 2.4;
/** It also comes round to the side where there is more room, by looking this far to both sides, in radians. */
const SIDES = [.45, -.45, .95, -.95, 1.5, -1.5];
/** A wall that is not in the way yet, but this many radians beside it, already holds the eye to this many metres behind it. So it comes in smoothly. */
const SOON: [number, number][] = [[.14, .9], [.3, 2.8]];
/** What stands beside the way back to the eye only counts when it reaches this many metres further in than where it was felt. In a row of houses every corner that stands a hand's breadth proud of the next front would pull the eye in, once a house. */
const SLIVER = .35;
/** What only comes near the way back, and is not in it yet, brings the eye in no faster than this many metres a second. */
const EASE = 5;
/** Closest the eye comes to the walker, in metres, and below which distance the walker is no longer drawn. */
const LEAST = .5; export const ALONE = .85;
/** So thick, in metres, a trunk or a post may be that the eye looks past it. */
const SLIGHT = .95;
/** With less than this for longer than CAUGHT seconds, and open air on the far side of what is behind the walker, the eye goes and stands there. It comes back when there is at least FREE again. */
const PINNED = 1.7, CAUGHT = .5, FREE = 3, /** How far to either side of the walker it has to be open for that, in metres. */ ROUND = 2;
/** The eye goes back out once there has been room for so many seconds, slowly at first. Where one obstacle follows another it stays in instead of going to and fro. */
const WAIT = [.35, 1.3] as const;
/** Nobody has steered for this many seconds: the eye comes round behind whoever walks on. Quickly where a wall leads them another way than they push, in radians per second, and slowly where they push aside themselves. */
const PATIENCE = 1.1, LED = .9, ASIDE = .35, /** And back to what is ahead, once a thumb has let go of a look aside. */ BACK = 1.1;
/** A wall right beside the walker would fill half of the picture. The view turns this far away from it, in radians, once the other side is open for WIDE metres. */
const LEAN = .2, WIDE = 2.4;
/** Showing something: seconds on the way there and back, seconds there, and by how much the view may be turned meanwhile, in radians. */
const UP = 1.7, STAY = 3.2, HAND = .3;
/** How fast a key tips the view up or down, in radians a second. */
const TILT = .9;
/** A push that has turned by this much, in radians, is another push. */
const ANEW = .7;
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** How long the way down from the whole structure takes, in seconds. */
const DESCENT = 5.4;
/** On a screen that stands upright the picture is higher, or there would be next to nothing to see on either side of the walker. */
const tall = (fov: number, aspect: number) => { const k = Math.min(1.5, Math.max(1, .9 / aspect) ** .6); return k === 1 ? fov : 2 * Math.atan(Math.tan(fov * Math.PI / 360) * k) * 180 / Math.PI; };
/** The middle and the corners of the picture. */
const LENS = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];

/** Third-person orbit whose idea of "up" follows the walker without ever snapping. */
export class Orbit {
  /** How much somebody asked to turn the view just now, in radians, whether or not it can go any further. */ turns = 0;
  readonly cam = new THREE.PerspectiveCamera(46, 1, .08, FAR);
  readonly dir = new THREE.Vector3(0, 0, 1); readonly up = new THREE.Vector3(0, 1, 0); readonly target = new THREE.Vector3();
  pitch = .4; dist = 8; want = 8; spec: CamSpec = CAM; private pull = 1; idle = 0; upRate = 4.5; private intro = 0; private wasFar = false; private raise = 0; private come = 0; private swing = 0; private caught = 0; /** Seconds since something last pushed the eye in. */ private open = 9; private past = false; private lens = 46; private lean = 0;
  /** Set by a world while the walker is somewhere it knows better than walls can tell: how many metres the eye may go back along a direction. It neither climbs nor comes round then. */
  room: ((back: THREE.Vector3) => number) | null = null;
  /** How far off something is, from a point along a direction, that the eye cannot see through and that holds nobody up: what is seen in a gate. */
  pane: ((from: THREE.Vector3, d: THREE.Vector3) => number) | null = null;
  /** Whether the eye comes round behind the walker by itself. A world puts it off where its own ground decides where the eye has to be. */
  follow = true;
  /** What the eye is showing by itself: how far out and how steep, from which side if that matters, for how long, and how much somebody has turned the view meanwhile. */
  private tour: { want: number; pitch: number; dir: THREE.Vector3 | null; at: THREE.Vector3 | null; k: number; up: number; stay: number; from: number; was: number; side: THREE.Vector3; t: number; hand: number; calm: boolean } | null = null;
  /** Steps back to show something and returns, to where it looked before or to where `to` points. With `at` it looks at something else than the walker meanwhile. Whoever really turns the view or zooms has it back at once; a hand that rests on the mouse does not count. With `calm` it only comes round once they stand still: somebody who walks on, over one edge after another, would not know where they are. */
  show(want: number, pitch: number, { dir = null as THREE.Vector3 | null, to = null as THREE.Vector3 | null, at = null as THREE.Vector3 | null, up = UP, stay = STAY, calm = false } = {}) { if (this.dist > 40) return; this.intro = 0; this.tour = { want, pitch, dir, at, up, stay, k: 0, from: this.tour?.from ?? this.want, was: this.tour?.was ?? this.pitch, side: (to ?? this.tour?.side ?? this.dir).clone(), t: 0, hand: 0, calm }; }
  /** Enough of that: back to the walker from here. */
  /** Somebody comes in through a gate: the eye is where it was, close behind them, and goes back to its own distance at its leisure. */
  enter(dir: THREE.Vector3, pitch: number, dist: number) { this.intro = 0; this.room = null; this.dir.copy(dir).addScaledVector(this.up, -dir.dot(this.up)).normalize(); this.pitch = pitch; this.dist = dist; this.quick = .9; }
  private quick = 7;
  /** Comes in from further out than that, no faster than at such a pace. */
  fetch(to: number, pace: number) { this.want = Math.min(this.want, to); if (this.dist > to) this.quick = Math.min(this.quick, pace); }
  back() { const v = this.tour; if (v && v.t < v.up + v.stay) v.t = v.up + v.stay; }
  get touring() { return this.tour !== null; }
  /** The way itself goes round by this much, and the view of whoever goes along it does too, also the one that a showing comes back to. */
  bend(a: number) { this.dir.applyAxisAngle(this.up, a); this.tour?.side.applyAxisAngle(this.up, a); }
  /** The way goes round by this much under somebody who holds one key, and they go along it. Close by the view goes round with them. From far off it stays as it is, and only what is ahead for them turns. */
  lead(a: number) { if (this.dist <= NEAR) this.dir.applyAxisAngle(this.up, a); else if (this.pushes) this.strayed -= a; }
  /** How far out and how steep the eye is and where it looks when it is not showing something. */
  get own() { return { want: this.tour?.from ?? this.want, pitch: this.tour?.was ?? this.pitch, dir: this.tour?.side ?? this.dir }; }
  private tread(turned: number, zoomed: boolean, dt: number) {
    const v = this.tour; if (!v) return; v.t += dt; v.hand = v.hand * Math.exp(-dt * 1.5) + turned; if (zoomed || v.hand > HAND) { if (!zoomed) this.want = v.from; this.tour = null; return; }
    const back = v.up + v.stay, going = v.t < back, k = going ? smooth(v.t / v.up) : 1 - smooth((v.t - back) / v.up); v.k = k; this.want = v.from * (v.want / v.from) ** k; this.pitch += ((going ? v.pitch : v.was) - this.pitch) * (1 - Math.exp(-dt * 2.4));
    if (v.dir && !(v.calm && this.pushes)) { const to = (going ? v.dir : v.side).clone().addScaledVector(this.up, -(going ? v.dir : v.side).dot(this.up)); if (to.lengthSq() > 1e-4) { to.normalize(); this.roam(Math.atan2(this.dir.clone().cross(to).dot(this.up), this.dir.dot(to)) * (1 - Math.exp(-dt * 2.4))); } }
    if (v.t > back + v.up) this.tour = null;
  }
  reset(w: Walker, spec: CamSpec) {
    this.tour = null; this.strayed = 0; this.spec = spec; this.follow = true; this.close = 0; this.homing = false; this.come = this.swing = this.caught = this.lean = 0; this.past = false; this.up.copy(w.up); this.dir.copy(w.fwd); this.pitch = spec.pitch; this.want = this.dist = spec.start; this.pull = 1; this.raise = this.high = 0; this.room = this.pane = this.about = null;
    this.target.copy(w.pos).addScaledVector(w.up, 1.35 * w.scale); this.lens = spec.fov; this.cam.fov = tall(this.lens, this.cam.aspect); this.cam.far = FAR; this.cam.updateProjectionMatrix();
  }
  /** Start wide on the whole structure, stay there for a moment, and come down from above behind the walker: steep for most of the way, so that nothing in between is flown through. It comes round as well, and ends where the walker faces. Somebody who sets off is caught up with sooner, and any look or zoom input ends it at once. */
  arrive(from: number, hold = 2.4) { this.intro = 1; this.dist = from; this.pitch = Math.max(this.pitch, .62); this.fly = { from, steep: this.pitch, hold, t: 0, round: (this.spec.turn ?? .5) * (hold + DESCENT) / (2.4 + DESCENT), come: 0 }; this.dir.applyAxisAngle(this.up, -this.fly.round); }
  private fly = { from: 0, steep: 0, hold: 0, t: 0, round: 0, come: 0 };
  private descend(w: Walker, dt: number) {
    const f = this.fly, off = w.vel.length() > .5 * w.scale; f.t = off ? Math.max(f.t + dt * 2, f.hold) : f.t + dt; const k = smooth((f.t - f.hold) / DESCENT);
    this.dist = f.from * (this.want / f.from) ** k; this.pitch = f.steep + (this.spec.pitch - f.steep) * smooth((k - .55) / .45); const come = f.round * Math.sin(Math.PI / 2 * Math.min(1, f.t / (f.hold + DESCENT))); this.dir.applyAxisAngle(this.up, come - f.come); f.come = come; if (k >= 1) this.intro = 0;
  }
  /** How far off somebody last had the eye while they were with the walker, and whether it is on its way back there. */ private close = 0; private homing = false;
  /** Whoever walks on after stepping back is brought to the walker again. For somebody with fingers on glass, who has no key for it. */
  nearer(dt: number) { if (this.tour) return; if (this.want > WITH) this.homing = true; if (!this.homing) return; const to = this.close || this.spec.start; this.want = Math.max(to, this.want * Math.exp(-dt * 1.8)); if (this.want <= to) this.homing = false; }
  /** How far the eye really is from the walker, walls included. */
  get reach() { return this.dist * this.pull; }
  /** 0 beside the walker, 1 looking at the whole structure. */
  get overview() { const t = Math.min(1, Math.max(0, (this.dist - this.spec.focusFrom) / (this.spec.focusTo - this.spec.focusFrom))); return t * t * (3 - 2 * t); }
  /**
   * How far the eye looks away from the walker and towards the focus, 0 to 1. Where they are in the picture is how far that is, seen from where the eye is. So it goes up with the
   * distance itself: then they move out from the middle once while one steps back, and do not run to the edge and return.
   */
  centre() { const { focusFrom: a, max, whole = max } = this.spec, k = Math.min(1, Math.max(0, Math.log(this.dist / a) / Math.log(whole / a))); return Math.min(1, this.dist / whole) * k * k * (3 - 2 * k); }
  /** Where the walker is for the eye, in a world that shifts under them without anybody seeing it. */
  about: THREE.Vector3 | null = null;
  update(w: Walker, inp: Input, col: Collider | null, dt: number) {
    inp.pitch += ((inp.held('KeyX', 'PageDown') ? 1 : 0) - (inp.held('KeyZ', 'PageUp') ? 1 : 0)) * dt * TILT;
    const s = this.spec, tilt = inp.pitch, yaw = inp.yaw + ((inp.held('KeyQ') ? 1 : 0) - (inp.held('KeyE') ? 1 : 0)) * dt * 1.7;
    const zk = ((inp.held('KeyF', 'Minus') ? 1 : 0) - (inp.held('KeyR', 'Equal') ? 1 : 0)) * dt * 1.6;
    this.turns = Math.abs(yaw) + Math.abs(inp.pitch); this.idle = this.turns ? 0 : this.idle + dt;
    if (yaw || inp.pitch || inp.zoom || zk) this.intro = 0;
    // whoever walks up a wall has the floor they came from close behind them: the eye stays where it was and tips over as they get away from it
    const near = (1 - Math.exp(-dt * this.upRate)) * (this.crowded(w, col) ? .12 : 1), q = new THREE.Quaternion();
    // between two opposite ups there is no halfway: the eye tips over forwards until there is one, or it would hang upside down for good
    if (this.up.dot(w.up) < -.98) q.setFromAxisAngle(this.up.clone().cross(this.dir).normalize(), (w.up.dot(this.dir) < 0 ? -2 : 2) * near); else q.setFromUnitVectors(this.up, this.up.clone().lerp(w.up, near).normalize());
    this.up.applyQuaternion(q).normalize(); this.dir.applyQuaternion(q); this.tour?.side.applyQuaternion(q); { const own = inp.touch && this.pushes ? inp.glance : 0; if (own) this.looks = true; this.strayed = this.strayed * Math.exp(-Math.abs(yaw - own) * 5) + own; if (Math.abs(this.strayed) > Math.PI) this.strayed -= Math.sign(this.strayed) * 2 * Math.PI; if (!this.pushes || Math.abs(this.strayed) < .01 && !own) this.looks = false; }
    this.dir.applyAxisAngle(this.up, yaw).addScaledVector(this.up, -this.dir.dot(this.up)).normalize();
    this.trail(w, dt);
    this.tread(Math.abs(yaw) + Math.abs(inp.pitch), !!(inp.zoom || zk), dt);
    this.pitch = Math.min(s.maxPitch, Math.max(s.minPitch, this.pitch + inp.pitch));
    this.want = Math.min(s.max, Math.max(s.min, this.want * Math.exp(inp.zoom + zk))); if (inp.zoom) this.homing = false; if (!this.homing && this.want < WITH && !this.tour) this.close = this.want; inp.yaw = inp.pitch = inp.zoom = inp.glance = 0;
    if (this.intro > 0) this.descend(w, dt); else { this.quick = Math.min(7, this.quick + dt * (inp.zoom || zk ? 40 : 1.6)); this.dist += (this.want - this.dist) * (1 - Math.exp(-dt * this.quick)); }
    // a far view may look from below; coming back in from it, the eye returns above the walker's floor
    if (this.overview > .8) this.wasFar = true; if (this.wasFar && this.overview < .7) { if (this.pitch > .15 || tilt) this.wasFar = false; else this.pitch += (.18 - this.pitch) * (1 - Math.exp(-dt * 5)); }
    const t = (this.about ?? w.pos).clone().addScaledVector(w.up, 1.35 * w.scale).lerp(s.focus, this.centre()); if (this.tour?.at) t.lerp(this.tour.at, this.tour.k);
    this.target.lerp(t, 1 - Math.exp(-dt * (this.overview > .01 ? 7 : 14)));
    // a wall behind the walker holds the eye back. It climbs a little and comes round to where there is more room, and otherwise it is simply close by
    const D = this.dist * w.scale, before = this.past, held = s.near ?? NEAR, still = this.dist < held && !!col; let v = this.view(this.pitch + this.raise), far = this.dist, soon = Infinity, turn = 0, lean = 0;
    if (this.room && this.dist < held) { this.raise *= Math.exp(-dt * 8); v = this.view(this.pitch + this.raise); far = this.room(v.clone().negate()); }
    else if (still) {
      const need = Math.min(this.dist, ROOM); let up = 0, best = -9, room = 0;
      for (const q of RAISES) { const r = Math.max(0, Math.min(q, HIGH - this.pitch)), f = this.free(w, col, this.view(this.pitch + r), D), worth = Math.min(f, need) - r * COST + (Math.abs(r - this.raise) < .15 ? .25 : 0); if (!q) room = f; if (worth > best) { best = worth; up = r; } if (r < q || !q && f >= need) break; }
      this.raise += (up - this.raise) * (1 - Math.exp(-dt * (up > this.raise ? 5 : 1.6))); v = this.view(this.pitch + this.raise); far = this.free(w, col, v, D);
      // right up against the walker nobody sees them any more: then it goes round at once, also for whoever is turning the view, and on in the way they turn it
      const shut = this.reach < ALONE + .3;
      if (room < need && (shut ? yaw || this.idle > .3 : this.idle > .5 && w.vel.length() > .6 * w.scale)) { let most = room + .6; for (const a of SIDES) { if (yaw * a < 0) continue; const f = Math.min(need, this.look(w, col, v.clone().multiplyScalar(-D).applyAxisAngle(this.up, a))) - Math.abs(a) * .5 + (a * this.swing > .1 ? .6 : 0); if (f > most) { most = f; turn = Math.sign(a) * (shut ? 3 : 1.5) * (1 - room / need); } } }
      this.barred = Math.abs(this.strayed) > .05 && (turn !== 0 || this.look(w, col, v.clone().multiplyScalar(-D).applyAxisAngle(this.up, -this.strayed)) < need * .95);
      if (!s.aside && this.up.dot(w.up) > .9) { const side = this.up.clone().cross(v).normalize(), [l, r] = [1, -1].map((m) => Math.min(WIDE, this.look(w, col, side.clone().multiplyScalar(m * WIDE * w.scale)))); if (Math.max(l, r) >= WIDE) lean = (l > r ? 1 : -1) * LEAN * (1 - THREE.MathUtils.smoothstep(Math.min(l, r), .5, 1.7)); }
      for (const [a, more] of SOON) for (const q of [a, -a]) soon = Math.min(soon, this.look(w, col, v.clone().multiplyScalar(-D).applyAxisAngle(this.up, q), .45) + more);
      this.caught = Math.min(far, soon) < PINNED ? this.caught + dt : 0; this.past = this.dist > FREE && Math.min(far, soon) < FREE && (this.past || this.caught > CAUGHT) && this.beyond(w, col, v, D); if (this.past) far = soon = this.dist;
    } else { this.barred = this.past = false; this.raise *= Math.exp(-dt * 3); if (s.hollow && col && this.overview < .35) far = this.dist * this.outside(col, v, D); }
    this.swing += (turn - this.swing) * (1 - Math.exp(-dt * 4)); this.roam(this.swing * dt);
    if (s.sill !== undefined && this.overview < .02) far = Math.min(far, (1.35 - s.sill) / Math.max(1e-3, -Math.sin(this.pitch + this.raise)));
    const least = still ? LEAST / this.dist : 0, firm = Math.min(1, Math.max(least, far / this.dist)), pull = Math.min(firm, Math.max(least, soon / this.dist)); this.open = pull < this.pull - .02 ? 0 : this.open + dt;
    if (pull < this.pull) { this.pull -= Math.min((this.pull - pull) * (1 - Math.exp(-dt * 6)), EASE * dt / this.dist); if (firm < this.pull) this.pull += (firm - this.pull) * (1 - Math.exp(-dt * 40)); }
    else this.pull += (pull - this.pull) * (1 - Math.exp(-dt * (this.past || before ? 16 : this.room ? 9 : 2.6 * THREE.MathUtils.smoothstep(this.open, ...WAIT))));
    this.cam.position.copy(this.target).addScaledVector(v, -D * this.pull); this.cam.up.copy(this.up); this.cam.lookAt(this.target);
    this.lean += (lean - this.lean) * (1 - Math.exp(-dt * 1.8)); if (Math.abs(this.lean) > 1e-4) this.cam.rotateOnWorldAxis(this.up, this.lean);
    this.dip += (this.low - this.dip) * (1 - Math.exp(-dt * 5)); if (Math.abs(this.dip - this.high) > 1e-4) this.cam.rotateX(this.high - this.dip);
    // close by the lens is wider, so that there is still something to see beside the walker
    this.lens += (s.fov + 15 * (1 - THREE.MathUtils.smoothstep(this.reach, 1.2, 3.6)) - this.lens) * (1 - Math.exp(-dt * 5)); this.cam.fov = tall(this.lens, this.cam.aspect);
    // nothing is drawn closer than the eye keeps away from walls: the further out that plane, the finer the depth of everything behind it
    this.front = Math.max(.08 + .16 * THREE.MathUtils.smoothstep(this.reach, 3.5, 7), this.dist > 30 ? this.dist * .0107 : 0); this.cam.near = Math.max(.03, this.front * w.scale); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }
  /** How far the eye should look down past what it looks at, in radians, when something covers the lower part of the picture. */
  low = 0; /** And how far up, when a world has something in the sky to show over what it looks at. */ high = 0; private dip = 0;
  /** How close to the eye something is still drawn, for a walker of size 1. */
  front = .08;
  /** Comes round behind whoever walks on. Whoever walks towards the eye wants to be seen from the front and is left alone. */
  private trail(w: Walker, dt: number) {
    const way = w.went.clone().addScaledVector(this.up, -w.went.dot(this.up)), fast = way.length(), on = this.follow && !this.tour && this.idle > PATIENCE && this.intro <= 0 && this.dist < NEAR && fast > 1.2 && fast < 20 && way.dot(this.dir) > -.4 * fast;
    this.come += ((on ? 1 : 0) - this.come) * (1 - Math.exp(-dt * (on ? 2 : 10))); if (!on) return;
    // whoever walks on after looking down or up sees where they are going again
    const level = THREE.MathUtils.clamp(this.pitch, this.spec.pitch - .3, this.spec.pitch + .3); this.pitch += (level - this.pitch) * (1 - Math.exp(-dt * .5 * this.come));
    way.divideScalar(fast); const push = w.vel.clone().normalize(), to = (a: THREE.Vector3) => a.clone().cross(way).dot(this.up);
    const by = (this.looks ? BACK * to(this.dir) : LED * to(push) + ASIDE * to(this.dir)) * this.come * Math.min(1, fast / 3) * dt, home = by * this.strayed < 0; if (home && this.barred) return; this.dir.applyAxisAngle(this.up, by);
    if (home) this.strayed += Math.sign(by) * Math.min(Math.abs(by), Math.abs(this.strayed));   // coming back behind them turns nobody
  }
  /** Whether the eye would have less room than it needs once its up has caught up with the walker's, and less than it has now. */
  private crowded(w: Walker, col: Collider | null) {
    if (!col || this.room || this.dist >= (this.spec.near ?? NEAR) || this.up.dot(w.up) > .97 || this.up.dot(w.up) < -.5) return false;
    const q = new THREE.Quaternion().setFromUnitVectors(this.up, w.up), D = this.dist * w.scale, p = this.pitch + this.raise, back = this.view(p).multiplyScalar(-D), now = this.look(w, col, back), then = this.look(w, col, back.clone().applyQuaternion(q)); return then < Math.min(this.dist, ROOM) && then < now - .3;
  }
  /** Which way is ahead for somebody whose up is `up`. Who steps onto a wall or over an edge has turned at once, and the eye follows. Until it is there the way it looks is taken along through the same turn: what is left of it on the new ground would be next to nothing, and mostly sideways. */
  ahead(up: THREE.Vector3) { const f = this.dir.clone().applyAxisAngle(this.up, -this.strayed); if (this.up.dot(up) > -.98) f.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(this.up, up)); return f.addScaledVector(up, -f.dot(up)).normalize(); }
  /** By how much the eye has turned of its own accord, to show something or to find room, under somebody who was pushing all the while. A push that is held keeps its way: ahead is still what it was when they began. Letting go, pushing another way or turning the view oneself makes it what one sees again. */
  private strayed = 0; /** Somebody walks on with one thumb and looks aside with the other. */ private looks = false; /** There is no room yet where the eye has strayed from. */ private barred = false; private pushes = false; private pushed = 0;
  holds(x: number, y: number) { const a = Math.atan2(x, y); this.pushes = Math.hypot(x, y) > .1; if (!this.pushes || !this.looks && Math.abs(Math.atan2(Math.sin(a - this.pushed), Math.cos(a - this.pushed))) > ANEW) { this.strayed = 0; this.pushed = a; } }
  /** The eye turns by itself. */
  private roam(a: number) { this.dir.applyAxisAngle(this.up, a); if (this.pushes) this.strayed += a; }
  private view(pitch: number) { return this.dir.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(this.up, -Math.sin(pitch)); }
  /** How many metres from the walker back to the eye are open. The eye is as wide as its picture: a wall may not cut off a corner of it either. */
  private free(w: Walker, col: Collider, v: THREE.Vector3, D: number) {
    const side = this.up.clone().cross(v).normalize(), rise = v.clone().cross(side).normalize(), m = .2 * w.scale; let f = 99;
    for (const [x, y] of LENS) f = Math.min(f, this.look(w, col, v.clone().multiplyScalar(-D).addScaledVector(side, x * m).addScaledVector(rise, y * m)));
    return f;
  }
  /** Whether the eye would stand in the open on the far side of what is behind the walker: something one can walk round on both sides, like a pillar, no house wall, no floor, and nothing it would be inside of. */
  private beyond(w: Walker, col: Collider, v: THREE.Vector3, D: number) {
    const near = col.cast(this.target, v.clone().negate(), D, true); if (near && near.n.dot(this.up) > .55) return false;
    const side = this.up.clone().cross(v).normalize(); for (const m of [ROUND, -ROUND]) if (this.look(w, col, side.clone().multiplyScalar(m * w.scale)) < 99 || col.cast(this.target.clone().addScaledVector(side, m * w.scale), v.clone().negate(), D, true)) return false;
    const h = col.cast(this.target.clone().addScaledVector(v, -D), v, D, true); return !!h && !h.out && h.dist > 1.2 * w.scale && h.n.dot(this.up) > -.3;
  }
  /** The same along one line, `back` from the walker. What moves does not count: it is gone again before the eye has got out of its way. With `across` only what stands that much across the line counts, not a wall that runs along it. */
  private look(w: Walker, col: Collider, back: THREE.Vector3, across = 0) {
    const d = back.clone(), far = d.length(); d.divideScalar(far); const pane = this.pane?.(this.target, d) ?? 99; if (pane < far + .3 * w.scale) return Math.max(0, Math.min(this.solid(w, col, d, far, across), pane / w.scale - .3)); return this.solid(w, col, d, far, across);
  }
  private solid(w: Walker, col: Collider, d: THREE.Vector3, far: number, across: number) {
    const h = col.cast(this.target, d, far + .3 * w.scale, true);
    if (h && across) { const v = this.view(this.pitch + this.raise).negate(), inward = v.addScaledVector(d, -v.dot(d)).normalize(); if (!col.cast(h.p.clone().addScaledVector(inward, SLIVER * w.scale).addScaledVector(d, -.4 * w.scale), d, .9 * w.scale, true)) return 99; }
    return !h || Math.abs(h.n.dot(d)) < across || Math.abs(h.n.dot(this.up)) <= .55 && this.slight(w, col, d, far, h.dist) ? 99 : Math.max(0, h.dist / w.scale - .3);
  }
  /** Which part of the way back to the eye there is when it may not end inside something: it stays before the wall it would be behind. */
  private outside(col: Collider, v: THREE.Vector3, D: number) {
    let d = D; const p = new THREE.Vector3(), within = (up: THREE.Vector3) => { const q = p.clone(); let n = 0; for (; n < 24; n++) { const h = col.cast(q, up, 60); if (!h) break; q.copy(h.p).addScaledVector(up, .002); } return n % 2 === 1; }, side = v.clone().cross(this.up).normalize();
    for (let i = 0; i < 4 && d > D * .3; i++) {
      p.copy(this.target).addScaledVector(v, -d); if (![.3, -.4].every((k) => within(this.up.clone().addScaledVector(side, k).normalize()))) break;
      const h = col.cast(p, v, d); if (!h) break; d -= h.dist + .5;
    }
    return Math.max(.3, d / D);
  }
  /** Railings, posts and trees between eye and walker are seen past, and fade where they cover them; only walls, floors and ceilings push the camera in. Each of them is looked at by itself: along an avenue there may be many in a row. */
  private slight(w: Walker, col: Collider, back: THREE.Vector3, D: number, near: number) {
    const s = w.scale, side = back.clone().cross(this.up).normalize(), on = (at: number) => this.target.clone().addScaledVector(back, at); let at = near;
    for (let n = 0; n < 12; n++) {
      // how thick it is. A guard is a sheet without any thickness, and what one comes to next is another thing
      const out = col.cast(on(at + .01 * s), back, D - at, true), thick = out?.out ? out.dist + .01 * s : 0; if (thick > SLIGHT * s) return false;
      const free = (o: THREE.Vector3, m: number) => !col.cast(on(at - .4 * s).addScaledVector(o, m * s), back, thick + .8 * s, true); if (!free(this.up, .9) && !(free(side, 1) && free(side, -1))) return false;
      at += thick + .02 * s; const h = at < D ? col.cast(on(at), back, D - at, true) : null; if (!h) return true; if (Math.abs(h.n.dot(this.up)) > .55) return false; at += h.dist;
    }
    return false;
  }
  transform(M: THREE.Matrix4) { this.dir.transformDirection(M); this.up.transformDirection(M); this.target.applyMatrix4(M); this.cam.applyMatrix4(M); this.cam.scale.set(1, 1, 1); this.cam.updateMatrixWorld(); }
}
