import { lineOf } from '../lang';
import * as THREE from 'three';
import { Avatar } from './avatar';
import { Geo } from './geo';
import { Input } from './input';
import { glowMaterial, inkMaterial } from './material';
import { ALONE, Orbit } from './orbit';
import { Pipeline } from './pipeline';
import { MAX_LAMPS, U } from './uniforms';
import { wondersOf } from '../worlds/clues';
import { Watch } from './watch';
import { bringBack, forget, Prints, parseSave, putAway, readSave, writeSave, type Save } from './save';
import { Melt } from './gate';
import { Ways, type Footways } from './ways';
import { Rest, seats, type Seat } from './seat';
import { Walker } from './walker';
import { FOLIO, ORDER, PLATES, type Lamp, type World, type WorldFactory } from './world';

/** What the lamp can look for: tiles, wonders, the gate to the next place, or nothing at all until G is pressed again. */
export type Aim = 'tiles' | 'wonders' | 'gate' | 'rest';
/** A circle of ink that runs out from the walker: how fast, how far, how wide it begins, how much wider it gets with every metre, and how much of the picture's colour it takes. */
interface Ring { speed: number; end: number; wide: number; grow: number; ink: number }
/** Things the game tells the outside (sound, captions, folio, tests). */
export interface GameEvents { /** How far the next place is, from nought to one. */ loading: { part: number }; wonder: { world: World; id: string; line: string; fresh: boolean }; /** Somebody sits down on a bench. */ sit: object; /** The lamp has led somebody to where a wonder begins. */ near: { id: string }; /** Somebody told the lamp what to look for. */ aim: { aim: Aim | ''; left: number }; tessera: { world: World; index: number; count: number; total: number }; /** Somebody jumps in the air and there is nothing left to jump from. */ short: object; /** What the eye is about to show, in a line. */ tell: { line: string }; complete: { world: World; count: number }; /** All twelve tiles of a place. */ framed: { world: World }; /** The gate to another place stands open. */ gate: { index: number }; /** The whole of it is in the picture, and there is nothing after this. */ close: object; /** Bare paper is on the screen and the world with this index is about to be built, which holds the picture still for a second or two. */ leave: { index: number }; enter: { world: World; index: number }; step: { speed: number }; land: { speed: number }; jump: object; chime: { note: number; far: boolean; level?: number }; /** Small wings taking off. */ flutter: { count: number }; /** Somebody has been trying to walk for a while and gets nowhere. */ wedged: object; /** The tape was well out for this wonder and has run back. */ reeled: { id: string; peak: number } }

/** How far along loading is once a place has been built, and once its programs are ready where those are made beforehand. The rest is drawing everything once, in this many pieces. */
const BUILT = .25, READY = .6, PIECES = 24;
interface Place { p: THREE.Vector3; up: THREE.Vector3; fwd: THREE.Vector3 }
/** A world whose shader decides what is where can tell the tiles by this. */
const TILE = '\n#define TILE\n';

export class Game {
  readonly pipe: Pipeline; readonly input: Input; readonly walker = new Walker(); readonly orbit = new Orbit();
  world!: World; index = -1; avatar!: Avatar; time = 0; paused = false;
  save: Save; prints: Prints; readonly watch: Watch; readonly lampBus: Lamp[] = [];
  private handlers: { [K in keyof GameEvents]?: ((e: GameEvents[K]) => void)[] } = {};
  tiles!: THREE.InstancedMesh; tileCore!: THREE.InstancedMesh; private tileState: { got: boolean; t: number }[] = [];
  /** The tiles somebody has just stepped on in the air, and whether the walker has a step left in this jump. */
  /** Seconds since a tile was picked up that made another step in the air: the tiles of this plate go once round whoever carries them. */ private tally = 9;
  private tread = { p: new THREE.Vector3(), q: new THREE.Quaternion(), t: 9, s: 1 }; /** Steps in the air that are left in this jump, and how high it started. */ private spare = 0; private sprung = new THREE.Vector3();
  private pending: number | null = null; private fresh = false; /** Whose name stands on the paper. */ private named: number | null = null; private fadeT = 0; private quiet = 0; private look = 0; private inked = 0; private proof = false;
  /** Shows a finished world as a bare print, black on paper, or white on black. */
  print: '' | 'ink' | 'negative' = ''; /** Seconds since the last wonder in this place. */ stuck = 0; private gauge = 0; /** How far the tape has been out for each wonder at best, by world and wonder. */ private best = new Map<string, number>(); /** What the tape is out for now: how far it has been, how far it is and for how many seconds it has been less than half of that. */ private counts = new Map<string, { peak: number; now: number; gone: number }>(); private paid = 0; private tried = 0; private from = new THREE.Vector3(); private went = 0;
  private ring: Ring = FOUND; private fallen = 0; private returning = false; private homing = false; /** Where the walker stood last, and where they stood a step or two before that. */ private steps: Place[] = []; private door!: Place;
  /** Tests and captures drive input through here. */
  script: ((g: Game, dt: number) => { wish?: THREE.Vector3; run?: boolean; jump?: boolean } | null) | null = null;

  constructor(readonly canvas: HTMLCanvasElement, readonly factories: WorldFactory[], o: { fresh?: boolean } = {}) {
    this.pipe = new Pipeline(canvas); this.input = new Input(canvas);
    this.save = o.fresh ? parseSave(null) : readSave();
    for (const k in this.save.found) { const all = wondersOf(k); if (all) this.save.found[k] = this.save.found[k].filter((id) => all.includes(id)); }   // an older save may name wonders that are no longer there
    { const { last, back } = this.save; if (last === FOLIO && back !== null && back !== FOLIO && this.open(back)) this.came = back; }
    this.prints = new Prints(!o.fresh); this.watch = new Watch(this); this.input.aside = this.save.aside;
    this.resize(); addEventListener('resize', () => this.resize()); addEventListener('pagehide', () => this.persist());
  }
  resize(w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, this.input.touch ? 1.6 : 2)) { if (!w || !h) return; this.pipe.resize(w, h, dpr); this.orbit.cam.aspect = w / h; this.orbit.cam.updateProjectionMatrix(); }
  on<K extends keyof GameEvents>(k: K, f: (e: GameEvents[K]) => void) { ((this.handlers[k] ??= []) as any[]).push(f); }
  emit<K extends keyof GameEvents>(k: K, e: GameEvents[K]) { this.handlers[k]?.forEach((f) => f(e)); }
  persist() { if (!this.watch?.on && !this.gone) writeSave(this.save); }
  /** Everything found, carried and printed goes, and the game opens again as it did the first time. The save in hand goes too, for it is written once more when the page closes. */
  startOver() { putAway(); forget(); this.again(); }
  /** Back to the game they had before they began again. That one and this one change places. */
  bringBack() { bringBack(); this.again(); }
  /** Opens the page anew. What this one still holds in its memory may not be written over what lies there now. */
  private again() { this.gone = true; history.replaceState(null, '', location.pathname); location.reload(); }
  private gone = false;

  /** Whether the way to world i is open. */
  open(i: number) { return !!this.factories[i] && (i !== PLATES || new Set(this.save.plates.map((p) => p[0])).size >= PLATES); }
  /** Opens place i from its door, also when it is the one they are in. */
  anew(i: number) { this.pending = i; this.fresh = true; }
  /** Back to the gate of this place, for whoever has had enough of where they are. */
  home() { if (this.pending !== null || !this.ready) return; this.homing = true; this.pending = this.index; }
  /** Cross-fade through paper to another world. Asking again on the way changes the destination; asking for this world cancels. */
  /** Somebody has walked through a gate. What they see there stays until that place is built, and they come in at the stride they had: where they are, and how it is looked at, from the gate they went into. */
  through(i: number, at: Stance) {
    if (this.arrival) return; const page = i === FOLIO; if (i >= PLATES && at.p.z < 0 || this.index === FOLIO && this.cameBy > 0) { const about = (v: THREE.Vector3) => new THREE.Vector3(-v.x, v.y, -v.z); at = { ...at, p: about(at.p), fwd: about(at.fwd), dir: about(at.dir) }; if (page) this.cameBy = -1; } else if (page) this.cameBy = 1;
    this.arrival = { i, at }; if (page) this.came = this.index;
  }
  /** Which way they went through the gate that brought them to the folio, 1 from its front. A page has one side, and so has the last place: one always comes to them from before, and whoever goes back turns round again. */ cameBy = -1;
  /** Somebody has gone into a picture of a place, and comes down in it from above. */
  drop(i: number) { if (!this.arrival && this.open(i)) this.arrival = { i }; }
  /** From which place they came onto the folio, whichever way that was: the glass at its foot leads back there. */
  came = ORDER[0];
  private arrival: { i: number; at?: Stance } | null = null; private melt = new Melt();
  /** From what is told of a gate, or of where a place begins, to the place itself. */
  private frameOf(s: { fwd: THREE.Vector3; up?: THREE.Vector3 }) { const up = s.up ?? Y, ahead = s.fwd.clone().addScaledVector(up, -s.fwd.dot(up)).normalize(), right = ahead.clone().cross(up); return (v: THREE.Vector3) => right.clone().multiplyScalar(v.x).addScaledVector(up, v.y).addScaledVector(ahead, v.z); }
  /** Off a page they come in by any key, down or aside as well. For as long as they hold it they walk on the way they came in, or the one that brought them down to the glass would take them straight back. */
  private onward: number | null = null;
  private comeIn(a?: Stance) {
    const [x, y] = this.input.move; this.onward = this.input.sheet && !this.world.sheet && Math.hypot(x, y) > .1 ? Math.atan2(x, y) : null;
    this.arrival = null; if (!a) { const { p, fwd, up = Y } = this.world.spawn, at = { p: p.clone(), fwd: fwd.clone(), up: up.clone() }; this.steps = [at, at]; this.dropIn(); this.orbit.enter(this.orbit.dir.clone(), this.orbit.pitch, this.orbit.dist); return; }
    const s: { p: THREE.Vector3; fwd: THREE.Vector3; up?: THREE.Vector3; s?: number } = this.world.gate?.arrives(this) ?? this.world.spawn, up = s.up ?? Y; let out = this.frameOf(s);
    const p = s.p.clone().addScaledVector(out(a.p), s.s ?? 1); if (this.world.comes?.(this, p, out(a.fwd))) { out = this.frameOf(this.world.gate!.stance(this)); this.avatar.snap(); this.orbit.reset(this.walker, this.world.cam); this.orbit.enter(out(a.dir), a.pitch, a.dist); return; } const h = this.world.collider?.cast(p.clone().addScaledVector(up, 1.2), up.clone().negate(), 3); if (h) p.copy(h.p);   // where the ground bends it is not quite where it was seen
    this.walker.place(p, out(a.fwd), up); this.world.placed?.(this); this.avatar.snap(); this.orbit.reset(this.walker, this.world.cam); this.orbit.enter(out(a.dir), a.pitch, a.dist);
  }
  go(i: number) { if (!this.open(i)) return; this.pending = i === this.index ? null : i; if (this.pending === null && this.named !== null) { this.named = null; this.emit('leave', { index: i }); } }
  /** Nobody stays lost: whoever has been falling for a while drops back in from above, a step or two before the place they left. */
  private catchFall(dt: number) {
    const k = this.walker, now = () => ({ p: k.pos.clone(), up: k.up.clone(), fwd: k.fwd.clone() });
    if (k.grounded) { this.fallen = 0; this.returning = false; if (k.body) return; const [last] = this.steps, d = last ? last.p.distanceTo(k.pos) / k.scale : 1e9; if (d > 6) this.steps = [now(), now()]; else if (d > 1.5) this.steps = [now(), last]; return; }
    if (k.vy < 0) this.fallen += dt; const long = this.world.fall ?? 2.2; if (this.fallen > long && !(this.fallen < long + LANDS && this.under()) && this.pending === null) { this.pending = this.index; if (this.returning) this.steps = [this.door, this.door]; }   // where they fall twice nobody can stand
  }
  private feelStuck(trying: boolean, dt: number) {
    const k = this.walker; if (k.body || !k.grounded || this.pending !== null || (this.world.slides?.(this) ? Math.abs(k.travelled - this.went) > 6 : k.pos.distanceTo(this.from) > 2 * k.scale)) { this.from.copy(k.pos); this.went = k.travelled; this.tried = 0; return; }
    if (trying && (this.tried += dt) > 9) { this.tried = -60; this.emit('wedged', {}); }
  }
  private dropIn() {
    if (this.homing) this.steps = [this.door, this.door]; this.homing = false; const { p, up, fwd } = this.steps[1], s = this.walker.scale, over = this.world.collider?.cast(p.clone().addScaledVector(up, .1 * s), up, 8.7 * s);   // measured from the feet: between two houses a head may well be past the wall
    this.fallen = 0; this.put(p.clone().addScaledVector(up, over ? Math.max(0, over.dist - 1.9 * s) : 6 * s), fwd, up); this.walker.grounded = false; this.returning = true;
  }
  /** Let the picture come up out of bare paper. */
  rise() { this.fadeT = 1; }
  /** Loads a place in pieces, between frames, so that the page can show how far it is. Off, everything happens in one go: the checks step the game themselves. */
  staged = false; private failed = false; private job: Generator<number> | null = null;
  /** There is a place, and it can be walked in. */
  get ready() { return !!this.world && !this.job; }
  begin(i: number) { if (this.staged) this.job = this.loading(i); else this.load(i); }
  /** Goes on with loading for some ten milliseconds. True for as long as nothing else can be done. */
  working() {
    if (!this.job) return false; const t = performance.now();
    for (;;) { let r; try { r = this.job.next(); } catch (e) { console.error(e); this.job = null; if (this.failed) throw e; this.failed = true; this.load(0); return false; }   // rather the first place in one go than bare paper for good
      if (r.done) { this.job = null; this.emit('loading', { part: 1 }); return false; } this.emit('loading', { part: Math.abs(r.value) }); if (r.value < 0 || performance.now() - t > 10) return true; }
  }
  load(i: number) { this.job = null; for (const _ of this.loading(i, false)) void _; }
  /** How far it is, from nought to one. Below nought it is as far, but the page has to be drawn first, or something has to be waited for. */
  private *loading(i: number, staged = true): Generator<number> {
    if (staged) { yield -BUILT; yield -BUILT; }   // the tape has to be on its way there before the building holds everything up
    this.world?.dispose?.(); this.pipe.clearSky(); if (this.world) disposeScene(this.world.scene);
    this.index = i; this.lampBus.length = 0; this.script = null;
    U.uW.value.set(0, 0, 0, 0); U.uW2.value.set(0, 0, 0, 0); U.uUnit.value = 1;
    const w = this.world = this.factories[i](this);
    this.pipe.setWorld(w.look, w.shader); this.pipe.ring.w = -1; this.pipe.inkBase = 0;
    this.walker.scale = 1; this.walker.footing = w.footing; this.walker.place(w.spawn.p, w.spawn.fwd, w.spawn.up);
    this.orbit.reset(this.walker, w.cam);
    this.avatar = new Avatar(w.shader); w.scene.add(this.avatar.root); this.avatar.bands(this.save.plates.map((p) => p[1])); this.makeTiles(w); const door = this.door = w.gate?.before(this) ?? { p: w.spawn.p.clone(), up: (w.spawn.up ?? Y).clone(), fwd: w.spawn.fwd.clone() }; this.quiet = this.fallen = 0; this.returning = this.homing = false; this.steps = [door, door]; this.print = ''; this.stuck = this.lingers = 0; this.counts.clear(); this.gauge = this.paid = 0; this.ways = w.ways ?? new Ways(w.key); this.rest = new Rest(seats()); this.shy.clear(); this.goal = ''; if (this.aim !== 'rest') this.aim = ''; this.leads = ''; this.mark = null; this.beams = 0; this.checkComplete();
    this.pipe.ground = w.ground ?? null; this.pipe.collect(w.scene); this.orbit.arrive(w.cam.from ?? Math.min(w.cam.focusTo * 1.25, w.cam.max), this.save.found[w.key]?.length ? .8 : undefined); if (this.arrival) this.comeIn(this.arrival.at); this.save.last = i; this.save.back = i === FOLIO ? this.came : null; this.persist();
    let far = BUILT; if (staged) for (const part of this.pipe.programs(w.scene, this.orbit.cam)) { far = BUILT + Math.abs(part) * (READY - BUILT); yield part > 0 ? far : -far; } else this.emit('enter', { world: w, index: i });
    this.update(1 / 60); for (const part of this.pipe.warm(w.scene, (own) => this.draw(own), staged ? PIECES : 0)) { const to = far + Math.abs(part) * (1 - far); yield part > 0 ? to : -to; }   // what a world makes in its first step is drawn along
    if (staged) this.emit('enter', { world: w, index: i });
  }
  /** Opens this place on one of its benches, for whoever follows an address to it. */
  sitAt(name: string) {
    const r = this.world.rests?.[name], far = (s: Seat) => new THREE.Vector3().setFromMatrixPosition(s.m).distanceTo(r!.at), s = r && [...this.rest.places].sort((a, b) => far(a) - far(b))[0]; if (!r || !s) return;
    const p = new THREE.Vector3().setFromMatrixPosition(s.m); this.put(p, r.dir); this.rest.settle(this, s); this.avatar.snap(); this.orbit.enter(r.dir, r.pitch, this.orbit.want = r.dist);
  }
  /** Put the walker somewhere, camera and cloth included. */
  put(p: THREE.Vector3, fwd: THREE.Vector3, up?: THREE.Vector3) { this.rest.leave(); this.walker.place(p, fwd, up); this.world.placed?.(this); this.avatar.snap(); this.orbit.reset(this.walker, this.world.cam); }

  private makeTiles(w: World) {
    const g = new Geo(9); g.paint({ color: w.tileColor, rough: .35, vary: 0, collide: false }); const o = w.tile.map(([x, y]) => [x * SIZE, y * SIZE] as [number, number]); g.extrude(o, .09, { smooth: .7 });
    const c = new Geo(9); c.paint({ color: '#fff0c8', vary: 0, collide: false }); c.extrude(o.map(([x, y]) => [x * .62, y * .62] as [number, number]), .11, { smooth: .7 });
    const n = w.tesserae.length * (w.copies?.length ?? 1) * (1 + CLIMB) + TREAD.length + w.tesserae.length; this.tread.t = this.tally = 9; this.spare = 0; this.tiles = new THREE.InstancedMesh(g.build(), inkMaterial(w.shader, { solid: true, rough: 0, grain: .2, common: TILE, surface: 's.emissive += s.albedo * .35;' }), n); this.tileCore = new THREE.InstancedMesh(c.build(), glowMaterial(w.shader, w.tileGlow ?? '#ffe2a0', 3.2, TILE), n);
    for (const m of [this.tiles, this.tileCore]) { m.frustumCulled = false; w.scene.add(m); }
    const got = this.save.tiles[w.key] ?? []; this.tileState = w.tesserae.map((_, i) => ({ got: got.includes(i), t: got.includes(i) ? 1 : 0 }));
  }
  private stepTiles(dt: number) {
    const w = this.world, p = this.walker.pos, m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Vector3(), s = this.walker.scale, copies = w.copies ?? [ID], heart = p.clone().addScaledVector(this.walker.up, .9 * s), eye = this.orbit.cam.position;
    w.tesserae.forEach((t, i) => {
      const st = this.tileState[i], up = t.up ?? Y, z = t.s ?? 1, c = t.p.clone().addScaledVector(up, (1.05 + Math.sin(this.time * 1.4 + i) * .08) * z);
      if (!st.got && copies.some((C) => c.clone().applyMatrix4(C).distanceTo(heart) < 1.35 * s)) { st.got = true; const l = this.save.tiles[w.key] ??= []; if (!l.includes(i)) l.push(i); this.persist(); this.emit('tessera', { world: w, index: i, count: l.length, total: w.tesserae.length }); this.quiet = 0; if (l.length % STEP === 0) this.tally = -.55; if (l.length === w.tesserae.length) { this.file(`${w.key}.frame`, frame(w.tile, w.tileColor), 'image/png'); this.emit('framed', { world: w }); } }
      if (st.got && st.t < 1) st.t = Math.min(1, st.t + dt * 1.1);
      const e = st.t; const k = e >= 1 ? 0 : (1 - e) * (1 + Math.sin(e * Math.PI) * .9) * z; if (e > 0 && e < 1 && !w.copies) c.lerp(p.clone().addScaledVector(this.walker.up, 1.3 * s), e * e);
      q.setFromUnitVectors(Y, up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, this.time * .9 + i + e * 9)); m.compose(c, q, new THREE.Vector3(k, k, k));
      copies.forEach((C, j) => { const mm = C === ID ? m.clone() : m.clone().premultiply(C), at = i * copies.length + j; if (k && !e) mm.scale(S3.setScalar(1 + .014 * Math.max(0, Math.min(70, S5.setFromMatrixPosition(mm).distanceTo(eye) - 8)))); /* from afar a little larger, so that it stays something to be seen */ this.tiles.setMatrixAt(at, mm); this.tileCore.setMatrixAt(at, mm); });
    });
    const a = this.tread, on = Math.min(1, a.t / .11), gone = Math.max(0, (a.t - .4) / .5), first = w.tesserae.length * copies.length; a.t += dt;
    TREAD.forEach(([x, z, r], i) => {
      const late = Math.max(0, Math.min(1, on * 1.6 - (i ? .3 : 0))), k = gone < 1 ? late * (1 - gone * gone) * a.s * 1.15 * .3 / SIZE : 0;
      q.setFromAxisAngle(Y, r + gone * (i % 2 ? .9 : -.9)); c.set(x, -gone * gone * 1.4, z).multiplyScalar(a.s * (1 + .12 * on)).applyQuaternion(a.q).add(a.p); m.compose(c, q.premultiply(a.q).multiply(FLAT), S3.setScalar(k));
      this.tiles.setMatrixAt(first + i, m); this.tileCore.setMatrixAt(first + i, m);
    });
    // what there is of the plate goes round with it, and stars stand where the others belong
    const t = this.tally += dt, all = w.tesserae.length, have = this.save.tiles[w.key]?.length ?? 0, last = first + TREAD.length, up = this.walker.up; q.setFromUnitVectors(Y, up); const lie = q.clone();
    for (let i = 0; i < all; i++) {
      const come = smooth(t * 3 - i * .07), go = smooth((t - TALLY) * 2.2), a0 = i / all * Math.PI * 2 + t * .7, k = t > TALLY + .6 ? 0 : come * (1 - go) * s, r = 1.3 * (1 - .8 * go) * (.7 + .3 * come); m.compose(c.set(Math.cos(a0) * r, .95 + .25 * go, -Math.sin(a0) * r).multiplyScalar(s).applyQuaternion(lie).add(p), q.copy(lie).multiply(TURN.setFromAxisAngle(Y, a0 + Math.PI / 2)), S3.setScalar(k * (i < have ? .85 * .3 / SIZE : 0))); this.tiles.setMatrixAt(last + i, m); if (i >= have) m.compose(c, q, S3.setScalar(k * .3 * .3 / SIZE)); this.tileCore.setMatrixAt(last + i, m);
    }
    // for whoever asked for tiles small ones climb out of every one that is left, up a winding stair that can be seen over a wall
    const stair = last + all, climbs = this.beams > .01; this.tiles.count = this.tileCore.count = climbs ? stair + all * copies.length * CLIMB : stair;
    if (climbs) w.tesserae.forEach((t, i) => { const v = t.up ?? Y, z = this.tileState[i].got ? 0 : t.s ?? 1; lie.setFromUnitVectors(Y, v); copies.forEach((C, j) => { const d = z ? S5.copy(t.p).applyMatrix4(C).distanceTo(eye) : 0; for (let n = 0; n < CLIMB; n++) {
      const at = stair + (i * copies.length + j) * CLIMB + n, u = (this.time * .05 + n / CLIMB + i * .37) % 1, a0 = u * 11 + i, k = z * this.beams * smooth(u * 5) * smooth((1 - u) * 3) * (.5 - .18 * u) * (1 + .03 * Math.min(60, d)); if (!k) m.copy(NONE); else m.compose(c.set(Math.cos(a0) * .34, 1.7 + u * (TALL - 1.7), Math.sin(a0) * .34).multiplyScalar(z).applyQuaternion(lie).add(t.p), q.copy(lie).multiply(TURN.setFromAxisAngle(Y, a0 * 1.3 + this.time * .5)), S3.setScalar(k)).premultiply(C); this.tiles.setMatrixAt(at, m); if (k && !w.tileGlow) m.scale(S3.setScalar(.5)); /* in a bright place it is their colour that shows, not their light */ this.tileCore.setMatrixAt(at, m); } }); });
    this.tiles.instanceMatrix.needsUpdate = this.tileCore.instanceMatrix.needsUpdate = true;
  }
  /** How many steps in the air the tiles hold in one jump: one for every four of this plate and one for every twelve of all, and the whole plate holds as many as one likes. */
  get treads() { return this.treadsWith(0); }
  /** The same with so many more tiles of this plate. */
  private treadsWith(more: number) { const n = (this.save.tiles[this.world.key]?.length ?? 0) + more; return n >= 3 * STEP ? Infinity : Math.floor(n / STEP) + Math.floor((this.carried + more) / DOZEN); }
  /** How many more tiles of this plate it takes for another step in the air, and how many steps there are then. Null when there are none left to find. */
  get nextTread() { for (let more = 1; more <= this.tilesLeft; more++) if (this.treadsWith(more) > this.treads) return { more, then: this.treadsWith(more) }; return null; }
  /** Tiles from all plates together. */
  get carried() { return KEYS.reduce((n, k) => n + (this.save.tiles[k]?.length ?? 0), 0); }
  /** Whether whoever is falling will come down on something. */
  private under() { const k = this.walker, h = this.world.collider?.cast?.(k.pos.clone().addScaledVector(k.up, .5 * k.scale), k.up.clone().negate(), 160 * k.scale); return !!h && h.n.dot(k.up) > .4; }
  /** Tiles come together under the feet of whoever jumps while in the air. */
  private stepUp() {
    const k = this.walker, a = this.tread; this.spare--; this.fallen = 0; a.p.copy(k.pos).addScaledVector(k.up, -.06 * k.scale); a.s = k.scale; a.t = 0; a.q.setFromUnitVectors(Y, k.up);
    if (this.world.again) this.world.again(this); else k.vy = k.jumpSpeed * k.scale;
    this.emit('jump', {}); [4, 7].forEach((note, i) => this.emit('chime', { note, far: i > 0, level: .5 }));
  }
  /** Take a running ink ring along through a symmetry. */
  moveRing(M: THREE.Matrix4) { this.sprung.applyMatrix4(M); this.tread.p.applyMatrix4(M); this.tread.q.premultiply(new THREE.Quaternion().setFromRotationMatrix(S4.extractRotation(M))); const r = this.pipe.ring; if (r.w <= 0) return; const c = new THREE.Vector3(r.x, r.y, r.z).applyMatrix4(M); r.set(c.x, c.y, c.z, r.w * M.getMaxScaleOnAxis()); }
  got(id: string) { return this.save.found[this.world.key]?.includes(id) ?? false; }
  /** Worlds call this every time an impossibility is truly experienced. Safe to call every frame. */
  wonder(id: string, at?: THREE.Vector3) {
    const w = this.world, def = w.wonders.find((x) => x.id === id); if (!def) throw new Error(`${w.key} has no wonder ${id}`);
    if (this.got(id)) return; this.stuck = 0; (this.save.found[w.key] ??= []).push(id); this.persist(); this.keep();
    this.ripple(at ?? this.walker.pos, this.index >= PLATES); this.emit('wonder', { world: w, id, line: lineOf(w.key, def), fresh: true }); this.checkComplete();
  }
  /** Worlds tell here how far something is that has to be kept up: a lap, a ride, standing still. The surveyor's tape pays out and glows with it, and reels in when it breaks. It stays in where it would hang before what there is to see. Safe to call every frame. */
  measure(id: string, part: number, tape = true) {
    if (this.got(id)) return; if (tape && part > this.gauge) this.gauge = part; if (part > .4) this.close(id);
    const c = this.counts.get(id) ?? { peak: 0, now: 0, gone: 0 }, k = `${this.world.key}.${id}`; c.now = Math.max(c.now, part); c.peak = Math.max(c.peak, part); this.counts.set(id, c); this.best.set(k, Math.min(1, Math.max(this.best.get(k) ?? 0, part)));
  }
  /** How far the tape has been out for a wonder of this place, 0 to 1. */
  far(id: string) { return this.best.get(`${this.world.key}.${id}`) ?? 0; }
  /** Worlds tell here that somebody has come near a wonder without getting it. From then on the folio says outright what is still to be done. */
  close(id: string) { const l = this.save.plain[this.world.key] ??= []; if (!l.includes(id)) l.push(id); }
  /** Whether the folio speaks plainly about a wonder of this place. */
  plain(id: string) { return this.save.plain[this.world.key]?.includes(id) ?? false; }
  /** Keep the next picture as the print of this world. */
  keep() { this.proof = true; }
  /** A thin circle on the ground for a find. `all`: the picture turns to ink as far as one can see, which is kept for the end of something. */
  ripple(at: THREE.Vector3, all = false) { this.pipe.ring.set(at.x, at.y, at.z, .01); this.ring = all ? FINISHED : FOUND; }
  /** Whether a point is well inside the picture with nothing before it. `edge` is how far out it may be, 1 at the frame, and `short` how many metres before it the look may end. */
  sees(p: THREE.Vector3, edge = .85, short = .5) { const c = this.orbit.cam, q = p.clone().project(c); if (Math.abs(q.x) > edge || Math.abs(q.y) > edge || q.z > 1) return false; const d = p.clone().sub(c.position), l = d.length(); return !this.world.collider.cast(c.position, d.divideScalar(l), l - short); }
  /** Whether plate i is finished. Its name in the save is only known once it has been drawn. */
  done(i: number) { return this.finished(KEYS[i]); }
  finished(key: string) { return this.save.plates.some((p) => p[0] === key); }
  /** Whether the way to another place has been taken, so that this one is fading. */
  get leaving() { return this.pending !== null; }
  /** Whether every tile of this place has been picked up. */
  get framed() { return this.world.tesserae.length > 0 && (this.save.tiles[this.world.key]?.length ?? 0) >= this.world.tesserae.length; }
  /** Whether P shows this place as a print. */
  get printable() { return this.index >= PLATES || this.finished(this.world.key); }
  private checkComplete() {
    const w = this.world, left = w.wonders.filter((x) => !this.got(x.id)).length; this.quiet = 0; if (this.index >= PLATES || this.finished(w.key)) return;
    if (left) { if (left === 1) this.close(w.wonders.find((x) => !this.got(x.id))!.id); return; }
    this.save.plates.push([w.key, '#' + new THREE.Color(w.tileColor).getHexString()]); this.persist(); this.ring = FINISHED; this.emit('complete', { world: w, count: this.save.plates.length });
  }
  /** Whoever has found nothing for a while sees their lamp drift towards the nearest tile they do not have, for a moment and then again a good while later. Only whoever asks, with G, is led all the way. A tile that is not there yet waits far below the world. */
  /** Whether the lamp is leaning towards a wonder. */
  led = false;
  /** Whether it is leaning towards anything because somebody has found nothing for a while. */
  /** How far the tape is out, 0 to 1. */
  get out() { return this.paid; }
  /** Where one goes from here: the next plate that is not finished, then the place behind the last one, and after that nowhere. */
  get next() { if (this.index >= PLATES) return -1; const at = ORDER.indexOf(this.index); for (let d = 1; d < PLATES; d++) { const i = ORDER[(at + d) % PLATES]; if (!this.done(i)) return i; } return this.open(PLATES) && !this.save.found.coda ? PLATES : -1; }
  /** The gate stands open, and one can go on. */
  get ahead() { return this.index < PLATES && (this.world.gate?.part ?? 0) >= 1; }
  private goal = ''; private ways: Footways = new Ways(''); /** What the lamp leans towards lies on the other side of a wall. */ across = false; /** Whether they sit somewhere. */ rest = new Rest([]); /** Until when the lamp leaves a wonder alone that it has led somebody to. */ private shy = new Map<string, number>();
  get lured() { return !this.asked && this.avatar.lure !== null; }
  /** Whether somebody has so many tiles here that they are after the last ones. */
  get keen() { return !this.framed && (this.save.tiles[this.world.key]?.length ?? 0) >= KEEN; }
  /** For how long they have stayed here since they could go on, with everything found. */ private lingers = 0;
  /** What somebody has told the lamp to look for here. Unsaid it decides for itself. */
  aim: Aim | '' = ''; /** What it leads to now, and the place of that. */ private leads: Aim | '' = ''; mark: THREE.Vector3 | null = null;
  /** How far the small tiles have come out that climb over every one that is left, for whoever asked for tiles. */ private beams = 0;
  /** Whether one can walk to the open gate from here. Where a place is left by a drop, only H goes back up to it. */
  private get walks() { const w = this.ways, k = this.walker; return this.ahead && (w instanceof Ways && !w.ready || w.start(k.pos, k.up) && w.far(this.world.gate!.goal(this)) !== null); }
  /** Whether somebody has told the lamp to look for something. */
  get asked() { return this.aim !== '' && this.aim !== 'rest'; }
  /** Whether somebody is looking for wonders and may be shown more than who just walks about: they have asked, or have found none for a while. */
  get searching() { return this.aim === 'wonders' || this.aim !== 'rest' && this.stuck > LOST; }
  /** Where the lamp leads, once it is settled on something and does not just lean to what is nearest: null when it is not, and no `p` when it is there. */
  get settled(): { p: THREE.Vector3 | null } | null { return this.asked || this.leads === 'gate' ? { p: this.mark } : null; }
  private get tilesLeft() { return this.world.tesserae.length - (this.save.tiles[this.world.key]?.length ?? 0); }
  /** Where the wonders begin that somebody lacks here. */
  private begins() { return Object.entries(this.world.leads?.(this) ?? {}).filter((e): e is [string, THREE.Vector3] => !!e[1] && !this.got(e[0])); }
  private get aims(): Aim[] { return this.index >= PLATES ? [] : [...(this.tilesLeft ? ['tiles' as const] : []), ...(this.begins().length ? ['wonders' as const] : []), ...(this.walks ? ['gate' as const] : [])]; }
  /** Has the lamp look for the next thing it could look for, and after the last one for nothing. */
  turnLamp() { const o = this.aims; if (o.length) o.push('rest'); this.aim = o.length ? o[(o.indexOf(this.aim || this.leads as Aim) + 1) % o.length] : ''; this.look = 0; this.emit('aim', { aim: this.aim, left: this.tilesLeft }); }
  private showWay(dt: number) {
    const w = this.world, p = this.walker.pos, away = 3 * this.walker.scale, over = this.finished(w.key) && this.walks, stays = over && (this.lingers += dt) > LINGER && this.tilesLeft > 0;   // whoever has finished here and does not go on is after the tiles
    this.quiet += dt; const { asked } = this, last = stays || this.keen, dark = () => { this.avatar.lure = this.mark = null; this.led = false; this.leads = ''; };
    this.beams += ((this.aim === 'tiles' ? 1 : 0) - this.beams) * (1 - Math.exp(-dt * 2)); if (this.aim && !asked || !asked && (this.quiet < QUIET || (this.quiet - QUIET) % AGAIN > GLANCE)) return dark(); if ((this.look -= dt) > 0) return; this.look = w.ways ? .1 : .4;   // where the way turns corners, whoever runs is past one in half a second
    if (asked && !this.aims.includes(this.aim as Aim)) this.aim = '';   // found, all of it: from here it decides for itself again
    // whoever has finished here is shown the gate that leads on
    if (this.aim ? this.aim === 'gate' : over && !stays) { const q = w.gate!.goal(this), near = q.distanceTo(p) < away && w.gate!.faces(this.walker.up); this.led = true; this.leads = 'gate'; this.leanTo(near ? null : q, this.ways.start(p, this.walker.up)); return; }
    // who looks at the whole, or keeps something up, is not looking for a way to walk. Whoever has asked is, also when the tape happens to be out
    if (this.orbit.overview > .15 || this.orbit.touring || this.paid > .12 && !asked) { if (!asked) return dark(); this.avatar.lure = null; return; }
    // to the nearest wonder first, for that is what somebody has been looking for. Tiles only where none of those begins anywhere, or for whoever is after them
    const got = this.save.tiles[w.key] ?? [], all: [string, THREE.Vector3][] = [], wonders = this.aim ? this.aim === 'wonders' : !last && this.stuck > LOST;
    if (wonders) for (const [id, q] of this.begins()) if ((this.shy.get(id) ?? 0) < this.time) { const begins = w.wonders.some((x) => x.id === id); if (q.distanceTo(p) > (begins ? away : away / 3)) all.push([id, q]); else if (this.goal === id) { this.shy.set(id, this.time + SHY); if (begins) { this.close(id); this.emit('near', { id }); } } }   // to a place on the way to one it leads all the way
    this.led = all.length > 0 || this.aim === 'wonders'; if (!this.led) w.tesserae.forEach((t, i) => { if (!got.includes(i)) (w.copies ?? [ID]).forEach((C, j) => { const q = t.p.clone().applyMatrix4(C); if (q.distanceTo(p) < 500) all.push([`${i} ${j}`, q]); }); });
    this.leads = this.led ? 'wonders' : 'tiles';
    // the nearest on foot. It stays with what it pointed at, unless something else is much nearer: between two that are equally far it would send them back and forth
    const known = this.ways.start(p, this.walker.up); let best: THREE.Vector3 | null = null, d = Infinity, goal = '', walk = 0;
    for (const [id, q] of all) { const on = known ? this.ways.far(q) : null, l = (on ?? q.distanceTo(p) + (known ? 400 : 0)) * (id === this.goal ? .6 : 1); if (l < d) { d = l; best = q; goal = id; walk = on ?? 0; } } this.goal = goal;
    if (best && !this.led && best.distanceTo(p) < 2.5 * this.walker.scale && walk < 6 * this.walker.scale) best = null;   // through a wall it may be near, and far to walk
    this.leanTo(best, known);
  }
  /** The lamp leans towards q: along the way there where one is known, and else straight at it. */
  private leanTo(q: THREE.Vector3 | null, known: boolean) { this.mark = q; this.across = !!q && known && !!this.ways.across?.(q); const to = q && known ? this.ways.next(q, 3) : q; const lure = this.avatar.lure = to ? to.clone().sub(this.walker.pos).normalize() : null; if (lure && (this.leads !== 'gate' || !this.world.gate!.faces(this.walker.up))) this.world.gate?.round(this.walker.pos, this.walker.up, lure); }

  update(dt: number) {
    dt = Math.min(dt, .05); this.time += dt; this.save.seconds += dt; U.uTime.value = this.time;
    // the next world is built only once a frame of bare paper is on the screen
    if (this.arrival) { const { i } = this.arrival; this.draw(); this.melt.hold(this.canvas); this.begin(i); if (this.job) return; }
    if (this.pending !== null) {
      const i = this.pending, back = i === this.index && !this.fresh; if (this.fadeT < 1) this.fadeT = Math.min(1, this.fadeT + dt * 2.6); else if (back || this.named === i) { this.pending = this.named = null; this.fresh = false; if (back) this.dropIn(); else { if (i === FOLIO && this.index !== FOLIO) { this.came = this.index; this.cameBy = -1; } this.begin(i); if (this.job) return; } }
      if (this.pending !== null && this.fadeT === 1 && !back && this.named !== i) { this.named = i; this.emit('leave', { index: i }); }
    }
    else if (this.fadeT > 0) { this.fadeT = Math.max(0, this.fadeT - dt * .62);  }
    this.inked += ((this.print ? 1 : 0) - this.inked) * (1 - Math.exp(-dt * 3)); this.pipe.inkBase = Math.max(Math.min(1, this.fadeT * (this.pending !== null ? 1.6 : 1.9)), this.inked < .004 ? 0 : this.inked);
    this.pipe.fade = Math.max(0, (this.fadeT - .55) / .45); this.pipe.negative += ((this.print === 'negative' && this.pending === null ? 1 : 0) - this.pipe.negative) * (1 - Math.exp(-dt * 9)); if (this.pipe.negative < .004) this.pipe.negative = 0; this.stuck += dt;
    const w = this.world, k = this.walker, o = this.orbit, inp = this.input, sc = this.script?.(this, dt);
    let wish: THREE.Vector3; if ((inp.sheet = !!w.sheet)) inp.yaw = inp.pitch = inp.glance = 0;
    if (sc?.wish) wish = sc.wish.clone(); else { let [x, y] = inp.move; if (this.onward !== null) { const a = Math.atan2(x, y); if (Math.hypot(x, y) < .1 || Math.abs(Math.atan2(Math.sin(a - this.onward), Math.cos(a - this.onward))) > .6) this.onward = null; else [x, y] = [0, 1]; } const turn = inp.turn(dt); if (turn) { inp.yaw -= turn; if (!y && k.grounded) k.fwd.lerp(o.dir, 1 - Math.exp(-dt * 9)).addScaledVector(k.up, -k.fwd.dot(k.up)).normalize(); } o.holds(x, y); const f = w.sheet?.ahead.clone() ?? o.ahead(k.up), r = w.sheet?.side.clone() ?? new THREE.Vector3().crossVectors(f, k.up); wish = f.multiplyScalar(y).addScaledVector(r, x); }
    if (this.returning) wish.set(0, 0, 0);
    if (inp.touch && !sc && !w.sheet && Math.hypot(...inp.fingers.push) > .35) o.nearer(dt);
    const run = sc?.run ?? inp.run, jump = sc?.jump ?? inp.jump; inp.jump = false; const wasG = k.grounded, vy = k.vy;
    if (jump && !k.grounded && this.spare > 0 && k.pos.distanceTo(this.sprung) < CEILING * k.scale) this.stepUp(); else if (jump && !k.grounded && !k.body && !this.spare && !this.returning && !this.rest.sits && this.world.tesserae.length) this.emit('short', {});
    w.gate?.past(this, wish);
    // a world that moves the walker itself says nothing about how fast they went: that is measured here, and whoever does not walk is not walking on
    const was = k.pos.clone(); k.went.set(0, 0, 0); k.sprang = false; const sits = this.rest.step(this, wish, jump, dt); this.avatar.sit = this.rest.part; this.avatar.seat = this.rest.high; if (sits) { /* the bench has them */ } else if (w.gate?.takes(this, dt)) { /* on their way through */ } else if (w.move) w.move(this, wish, run, jump, dt); else { w.lead?.(this, wish); k.step(w.collider, wish, run, jump, dt); }
    if (!k.went.lengthSq() && wish.lengthSq() > .01) k.went.copy(k.pos).sub(was).divideScalar(Math.max(dt, 1e-4) * k.scale);
    if (wasG && !k.grounded && (jump || k.sprang)) { this.spare = +this.treads; this.sprung.copy(k.pos); this.emit('jump', {}); } else if (k.grounded) this.spare = 0; if (!wasG && k.grounded) this.emit('land', { speed: -vy });
    const M = w.wrap?.(this); if (M) { k.transform(M); o.transform(M); this.avatar.transform(M); this.moveRing(M); this.rest.transform(M); }
    this.catchFall(dt); this.feelStuck(wish.lengthSq() > .1 && !sits, dt); if (this.rest.part === 1 && !o.touring) o.dir.applyAxisAngle(o.up, dt * (this.rest.settled ? .015 * Math.sin(this.rest.since * .1) : .04) * THREE.MathUtils.smoothstep(o.idle, 2, 5));   // whoever sits gets to see something, and whoever came for a view keeps it
    this.avatar.update(k, w.collider, this.time, dt);
    o.update(k, inp, w.eye ?? w.collider, dt); if (o.reach < ALONE) this.avatar.root.visible = false; w.camera?.(this, dt); w.update?.(this, dt); w.gate?.update(this, dt); this.melt.step(dt);
    this.stepTiles(dt); this.showWay(dt); this.stepTape(dt); if (this.save.plates.length) this.avatar.bands(this.save.plates.map((q) => q[1]), dt); this.stepLamps();
    if (this.pipe.ring.w > 0) { const r = this.pipe.ring, q = this.ring, s = q === FOUND ? k.scale : 1; r.w += dt * q.speed * (.35 * s + r.w * .03); const left = Math.max(0, 1 - r.w / (q.end * s)); this.pipe.ringWidth = (q.wide * s + r.w * q.grow) * Math.max(.02, left); this.pipe.ringInk = q.ink * Math.min(1, left * 2); if (!left) r.w = -1; }
    U.uFocus.value.copy(k.pos).addScaledVector(k.up, .9 * k.scale); U.uFeet.value.set(k.up.x, k.up.y, k.up.z, k.pos.dot(k.up) + .12 * k.scale); U.uCut.value.set(Math.min(w.uncut ? .9 : 1.5, .55 * o.reach) * k.scale, o.overview < .35 && !w.whole ? 1 : 0, 1, w.uncut ? 1 : 0);
    this.pipe.who.set(U.uFocus.value.x, U.uFocus.value.y, U.uFocus.value.z, w.mark === false || this.print ? 0 : THREE.MathUtils.smoothstep(o.dist, 24, 46));
    this.pipe.shadowReach = o.dist < 18 ? 20 : o.dist < 45 ? 38 : 64;
  }
  /** The tape follows what is being measured. It goes out with it and comes back in quickly when the count is lost. */
  private stepTape(dt: number) {
    const part = Math.min(1, this.gauge), was = this.paid; this.gauge = 0; this.paid += (part - was) * (1 - Math.exp(-dt * (part > was ? 5 : 3))); this.avatar.pay = Math.min(this.paid, Math.max(0, (this.orbit.reach - 1.6) * .4));   // close by, a long one would hang before the lens
    for (const [i, q] of [.5, .75].entries()) if (was < q && this.paid >= q) this.emit('chime', { note: i + 1, far: false, level: .25 });
    for (const [id, c] of this.counts) {
      c.gone = c.now < .5 * c.peak ? c.gone + dt : 0; c.now = 0; if (this.got(id) || c.gone > .9) this.counts.delete(id);
      if (c.gone > .9 && c.peak > .5 && !this.got(id)) { this.emit('reeled', { id, peak: c.peak }); [2, 0].forEach((note, i) => this.emit('chime', { note, far: i > 0, level: .22 })); }
    }
  }
  /** `up`: how much higher the walker is taken to be. */
  stepLamps(up = 0) {
    const all: Lamp[] = [...(this.world.lamps ?? []), ...this.lampBus]; const eye = this.walker.pos.clone(); eye.y += up; const own: Lamp = { p: this.avatar.lampPos.clone().setY(this.avatar.lampPos.y + up), r: 7 * this.walker.scale, c: LAMP.clone().multiplyScalar((this.world.look.lamp ?? 1) * (1 + .7 * this.paid)) };
    const near = all.map((l) => ({ l, d: l.p.distanceTo(eye) - l.r })).sort((a, b) => a.d - b.d).slice(0, MAX_LAMPS - 1); const list = [{ l: own, d: 0 }, ...near];
    list.forEach(({ l }, i) => { U.uLampPos.value[i].set(l.p.x, l.p.y, l.p.z, l.r); const f = l.flicker ? 1 - l.flicker * (.5 + .5 * Math.sin(this.time * 9 + i * 7) * Math.sin(this.time * 5.3 + i * 3)) : 1; U.uLampCol.value[i].copy(l.c).multiplyScalar(f); }); U.uLampN.value = list.length;
  }
  /** Pulls a small print of what is on the screen for the folio. */
  private pull() {
    const p = this.pipe, ink = p.inkBase, fade = p.fade, r = p.ring.w, c = document.createElement('canvas'), W = c.width = 400, H = c.height = 225, from = this.canvas; const neg = p.negative, who = p.who.w; p.negative = p.who.w = 0; p.inkBase = 1; p.fade = 0; p.ring.w = -1; this.draw(); p.inkBase = ink; p.fade = fade; p.ring.w = r; p.negative = neg; p.who.w = who;
    const k = Math.max(W / from.width, H / from.height), x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(from, (W - from.width * k) / 2, (H - from.height * k) / 2, from.width * k, from.height * k); const key = this.world.key;
    // a little later, when the card has long finished it and reading it back holds nobody up. A picture of a bare wall does not replace one with something on it
    setTimeout(() => { const much = develop(x, W, H); if (much < INKED && much <= (this.inks.get(key) ?? -1)) return; this.inks.set(key, much); this.file(key, c, 'image/jpeg'); }, 120);
  }
  /** How much ink there is on each print. */
  private inks = new Map<string, number>();
  /** Puts a picture away for the folio. It is encoded beside the game, not in the frame. */
  private file(key: string, c: HTMLCanvasElement, type: string) { const r = new FileReader(); r.onload = () => this.prints.set(key, r.result as string); c.toBlob((b) => { if (b) r.readAsDataURL(b); }, type, .72); }
  /** `own` is false for a picture without the world's own way of drawing. */
  draw(own = true) { if (this.proof) { this.proof = false; this.pull(); } const w = this.world, o = this.orbit; const c = this.walker.pos.clone().lerp(w.cam.focus, o.centre()).addScaledVector(o.dir, Math.min(9, o.dist * .5) * this.walker.scale); this.pipe.render(w.scene, o.cam, c, own && w.draw ? (gl, cam) => w.draw!(gl, cam, this) : undefined, w.room?.(this)); }
}
/** Who comes in through a gate: where they stand, which way they face, and from where they are seen, all measured from the gate they come out of, or from the beginning of a place that has none. x is to the right, y up and z ahead. */
interface Stance { p: THREE.Vector3; fwd: THREE.Vector3; dir: THREE.Vector3; pitch: number; dist: number }
/** What the plates are called in the save, in order. */
export const keyOf = (i: number) => KEYS[i] ?? (i === FOLIO ? 'folio' : 'coda');
export const KEYS = ['stair', 'canal', 'house', 'city', 'meadow', 'town', 'disc', 'paper', 'gyroid', 'tower'];
/** What a find makes, and what the end of a plate makes. */
const FOUND: Ring = { speed: 20, end: 26, wide: 1, grow: .1, ink: .75 }, FINISHED: Ring = { speed: 34, end: 520, wide: 55, grow: 1.5, ink: 1 };
/** Seconds without a find before the lamp starts to help, and without a wonder before it helps with those. */
const QUIET = 70, LOST = 90, /** For how long it helps whoever did not ask, and how long it is from one time to the next. */ GLANCE = 11, AGAIN = 60, /** Whoever does not go on to the next place for so long is still looking for something here. */ LINGER = 45, /** And for how long it leaves something alone once it has led them there. */ SHY = 60;
/** With this many tiles of a plate the lamp looks for the others first. */
const KEEN = 8;
/** A print with less than this part of it inked shows next to nothing. */
const INKED = .07;
/** Brings a pale print to full strength: its paper stays as it is and its darkest lines become ink. Answers with the part of it that is inked. */
const develop = (x: CanvasRenderingContext2D, w: number, h: number) => {
  const im = x.getImageData(0, 0, w, h), d = im.data, n = d.length / 4, tally = new Uint32Array(256), at = (part: number) => { let k = 0, sum = 0; while (k < 255 && (sum += tally[k]) < n * part) k++; return k; };
  for (let i = 0; i < d.length; i += 4) tally[d[i + 1]]++;
  const dark = at(.03), light = at(.9), k = Math.min(2.4, Math.max(1, (light - 40) / Math.max(1, light - dark))), paper = [0, 0, 0]; let m = 0, ink = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 1] >= light) { m++; for (const c of [0, 1, 2]) paper[c] += d[i + c]; }
  for (let i = 0; i < d.length; i += 4) { for (const c of [0, 1, 2]) { const p = paper[c] / m; d[i + c] = p + (d[i + c] - p) * k; } if (d[i + 1] < 120) ink++; }
  x.putImageData(im, 0, 0); return ink / n;
};
/** How far a tile reaches from its middle, in metres. How many small ones climb out of it for whoever looks for tiles, and how high. */
const SIZE = .42, CLIMB = 9, TALL = 9, NONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** Seconds the tiles stay round the walker. */
const TALLY = 2.3, TURN = new THREE.Quaternion(), smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** So far from where the jump began the air holds nobody any more. */
const CEILING = 60;
/** Whoever falls long, but towards something to land on, gets this many seconds more. */
const LANDS = 5;
/** So many tiles, from whatever plate, make a step in the air everywhere. */
export const DOZEN = 12;
/** So many tiles of a plate make a step in the air there: where they lie round the foot, and how each is turned. */
const STEP = 4, TREAD: [x: number, z: number, turn: number][] = [[0, 0, 0], ...[0, 1, 2, 3, 4, 5].map((i): [number, number, number] => [Math.cos(i * Math.PI / 3) * .56, Math.sin(i * Math.PI / 3) * .56, i * Math.PI / 3])], FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), S3 = new THREE.Vector3(), S5 = new THREE.Vector3(), S4 = new THREE.Matrix4();
const Y = new THREE.Vector3(0, 1, 0), ID = new THREE.Matrix4(); const LAMP = new THREE.Color('#ffb765').multiplyScalar(1.5);
/** The twelve tiles of a place, laid round where its picture goes. */
export function frame(tile: [number, number][], color: THREE.ColorRepresentation, W = 480, H = 270) {
  const e = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = new THREE.Color(color), u = H / 270, x = e.getContext('2d', { willReadFrequently: true })! /* so that encoding it does not wait for the graphics card */, m = 34 * u, s = 11 * u; x.strokeStyle = '#1f1a17'; x.fillStyle = '#efe6d2'; x.fillRect(0, 0, W, m); x.fillRect(0, H - m, W, m); x.fillRect(0, 0, m, H); x.fillRect(W - m, 0, m, H); x.lineWidth = 2 * u; x.strokeRect(m, m, W - 2 * m, H - 2 * m); x.fillStyle = `#${c.getHexString()}`; x.lineWidth = 1.6 * u; x.lineJoin = 'round';
  const at = [...[0, 1, 2, 3].flatMap((i) => [m / 2, H - m / 2].map((y) => [m / 2 + (W - m) * i / 3, y])), ...[1, 2].flatMap((i) => [m / 2, W - m / 2].map((X) => [X, m / 2 + (H - m) * i / 3]))];
  for (const [X, Yy] of at) { x.beginPath(); tile.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](X + a * s, Yy - b * s)); x.closePath(); x.fill(); x.stroke(); }
  return e;
}
/** Frees what a world made for itself. Pictures it shares with the engine stay. */
function disposeScene(s: THREE.Scene) {
  const shared = new Set(Object.values(U).map((u) => u.value as unknown));
  s.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); (m as unknown as THREE.InstancedMesh).dispose?.();
    for (const k of [m.material].flat() as (THREE.ShaderMaterial & { shadowTwin?: THREE.ShaderMaterial })[]) { for (const u of Object.values(k.uniforms ?? {})) for (const t of [u?.value].flat()) if (t?.isTexture && !t.isRenderTargetTexture && !shared.has(t)) t.dispose(); k.shadowTwin?.dispose(); k.dispose(); }
  });
}
