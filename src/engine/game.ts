import * as THREE from 'three';
import { Avatar } from './avatar';
import { Geo } from './geo';
import { Input } from './input';
import { glowMaterial, inkMaterial } from './material';
import { Orbit } from './orbit';
import { Pipeline } from './pipeline';
import { MAX_LAMPS, U } from './uniforms';
import { Prints, parseSave, readSave, writeSave, type Save } from './save';
import { Walker } from './walker';
import { PLATES, type Lamp, type World, type WorldFactory } from './world';

/** Things the game tells the outside (sound, captions, folio, tests). */
export interface GameEvents { wonder: { world: World; id: string; line: string; fresh: boolean }; tessera: { world: World; index: number; count: number; total: number }; complete: { world: World; count: number }; /** The whole of it is in the picture, and there is nothing after this. */ close: object; /** Bare paper is on the screen and the world with this index is about to be built, which holds the picture still for a second or two. */ leave: { index: number }; enter: { world: World; index: number }; step: { speed: number }; land: { speed: number }; jump: object; chime: { note: number; far: boolean; level?: number }; /** Small wings taking off. */ flutter: { count: number } }

interface Place { p: THREE.Vector3; up: THREE.Vector3; fwd: THREE.Vector3 }

export class Game {
  readonly pipe: Pipeline; readonly input: Input; readonly walker = new Walker(); readonly orbit = new Orbit();
  world!: World; index = -1; avatar!: Avatar; time = 0; paused = false;
  readonly save: Save; readonly prints: Prints; readonly lampBus: Lamp[] = [];
  private handlers: { [K in keyof GameEvents]?: ((e: GameEvents[K]) => void)[] } = {};
  tiles!: THREE.InstancedMesh; tileCore!: THREE.InstancedMesh; private tileState: { got: boolean; t: number }[] = [];
  private pending: number | null = null; /** Whose name stands on the paper. */ private named: number | null = null; private fadeT = 0; private quiet = 0; private look = 0; private inked = 0; private proof = false;
  /** Shows a finished world as a bare print, black on paper. */
  print = false;
  private ringSpeed = 34; private fallen = 0; private returning = false; /** Where the walker stood last, and where they stood a step or two before that. */ private steps: Place[] = []; private door!: Place;
  /** Tests and captures drive input through here. */
  script: ((g: Game, dt: number) => { wish?: THREE.Vector3; run?: boolean; jump?: boolean } | null) | null = null;

  constructor(readonly canvas: HTMLCanvasElement, readonly factories: WorldFactory[], o: { fresh?: boolean } = {}) {
    this.pipe = new Pipeline(canvas); this.input = new Input(canvas);
    this.save = o.fresh ? parseSave(null) : readSave(); this.prints = new Prints(!o.fresh);
    this.resize(); addEventListener('resize', () => this.resize()); addEventListener('pagehide', () => this.persist());
  }
  resize(w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2)) { if (!w || !h) return; this.pipe.resize(w, h, dpr); this.orbit.cam.aspect = w / h; this.orbit.cam.updateProjectionMatrix(); }
  on<K extends keyof GameEvents>(k: K, f: (e: GameEvents[K]) => void) { ((this.handlers[k] ??= []) as any[]).push(f); }
  emit<K extends keyof GameEvents>(k: K, e: GameEvents[K]) { this.handlers[k]?.forEach((f) => f(e)); }
  persist() { writeSave(this.save); }

  /** Whether the way to world i is open. */
  open(i: number) { return !!this.factories[i] && (i < PLATES || new Set(this.save.plates.map((p) => p[0])).size >= PLATES); }
  /** Cross-fade through paper to another world. Asking again on the way changes the destination; asking for this world cancels. */
  go(i: number) { if (!this.open(i)) return; this.pending = i === this.index ? null : i; if (this.pending === null && this.named !== null) { this.named = null; this.emit('leave', { index: i }); } }
  /** Nobody stays lost: whoever has been falling for a while drops back in from above, a step or two before the place they left. */
  private catchFall(dt: number) {
    const k = this.walker, now = () => ({ p: k.pos.clone(), up: k.up.clone(), fwd: k.fwd.clone() });
    if (k.grounded) { this.fallen = 0; this.returning = false; if (k.body) return; const [last] = this.steps, d = last ? last.p.distanceTo(k.pos) / k.scale : 1e9; if (d > 6) this.steps = [now(), now()]; else if (d > 1.5) this.steps = [now(), last]; return; }
    if (k.vy < 0) this.fallen += dt; if (this.fallen > (this.world.fall ?? 2.2) && this.pending === null) { this.pending = this.index; if (this.returning) this.steps = [this.door, this.door]; }   // where they fall twice nobody can stand
  }
  private dropIn() {
    const { p, up, fwd } = this.steps[1], s = this.walker.scale, head = 1.8 * s, over = this.world.collider?.cast(p.clone().addScaledVector(up, head), up, 7 * s);
    this.fallen = 0; this.put(p.clone().addScaledVector(up, over ? Math.max(0, over.dist - .2 * s) : 6 * s), fwd, up); this.walker.grounded = false; this.returning = true;
  }
  /** Let the picture come up out of bare paper. */
  rise() { this.fadeT = 1; }
  load(i: number) {
    this.world?.dispose?.(); this.pipe.clearSky(); if (this.world) disposeScene(this.world.scene);
    this.index = i; this.lampBus.length = 0; this.script = null;
    U.uW.value.set(0, 0, 0, 0); U.uW2.value.set(0, 0, 0, 0); U.uUnit.value = 1;
    const w = this.world = this.factories[i](this);
    this.pipe.setWorld(w.look, w.shader); this.pipe.ring.w = -1; this.pipe.inkBase = 0;
    this.walker.scale = 1; this.walker.footing = w.footing; this.walker.place(w.spawn.p, w.spawn.fwd, w.spawn.up);
    this.orbit.reset(this.walker, w.cam);
    this.avatar = new Avatar(w.shader); w.scene.add(this.avatar.root); this.avatar.bands(this.save.plates.map((p) => p[1])); this.makeTiles(w); const door = this.door = { p: w.spawn.p.clone(), up: (w.spawn.up ?? Y).clone(), fwd: w.spawn.fwd.clone() }; this.quiet = this.fallen = 0; this.returning = false; this.steps = [door, door]; this.print = false; this.checkComplete();
    this.pipe.collect(w.scene); this.orbit.arrive(w.cam.from ?? Math.min(w.cam.focusTo * 1.25, w.cam.max)); this.save.last = i; this.persist(); this.emit('enter', { world: w, index: i });
    this.update(1 / 60); this.pipe.warm(w.scene, (own) => this.draw(own));   // what a world makes in its first step is drawn along
  }
  /** Put the walker somewhere, camera and cloth included. */
  put(p: THREE.Vector3, fwd: THREE.Vector3, up?: THREE.Vector3) { this.walker.place(p, fwd, up); this.world.placed?.(this); this.avatar.snap(); this.orbit.reset(this.walker, this.world.cam); }

  private makeTiles(w: World) {
    const g = new Geo(9); g.paint({ color: w.tileColor, rough: .35, vary: 0, collide: false }); const o = w.tile.map(([x, y]) => [x * .3, y * .3] as [number, number]); g.extrude(o, .07, { smooth: .7 });
    const c = new Geo(9); c.paint({ color: '#fff0c8', vary: 0, collide: false }); c.extrude(o.map(([x, y]) => [x * .62, y * .62] as [number, number]), .085, { smooth: .7 });
    const n = w.tesserae.length * (w.copies?.length ?? 1); this.tiles = new THREE.InstancedMesh(g.build(), inkMaterial(w.shader, { rough: 0, grain: .2, surface: 's.emissive += s.albedo * .35;' }), n); this.tileCore = new THREE.InstancedMesh(c.build(), glowMaterial(w.shader, '#ffe2a0', 3.2), n);
    for (const m of [this.tiles, this.tileCore]) { m.frustumCulled = false; w.scene.add(m); }
    const got = this.save.tiles[w.key] ?? []; this.tileState = w.tesserae.map((_, i) => ({ got: got.includes(i), t: got.includes(i) ? 1 : 0 }));
  }
  private stepTiles(dt: number) {
    const w = this.world, p = this.walker.pos, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = this.walker.scale, copies = w.copies ?? [ID], heart = p.clone().addScaledVector(this.walker.up, .9 * s);
    w.tesserae.forEach((t, i) => {
      const st = this.tileState[i], up = t.up ?? Y, z = t.s ?? 1, c = t.p.clone().addScaledVector(up, (1.05 + Math.sin(this.time * 1.4 + i) * .08) * z);
      if (!st.got && copies.some((C) => c.clone().applyMatrix4(C).distanceTo(heart) < 1.35 * s)) { st.got = true; const l = this.save.tiles[w.key] ??= []; if (!l.includes(i)) l.push(i); this.persist(); this.emit('tessera', { world: w, index: i, count: l.length, total: w.tesserae.length }); this.checkComplete(); }
      if (st.got && st.t < 1) st.t = Math.min(1, st.t + dt * 1.1);
      const e = st.t; const k = e >= 1 ? 0 : (1 - e) * (1 + Math.sin(e * Math.PI) * .9) * z; if (e > 0 && e < 1 && !w.copies) c.lerp(p.clone().addScaledVector(this.walker.up, 1.3 * s), e * e);
      q.setFromUnitVectors(Y, up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, this.time * .9 + i + e * 9)); m.compose(c, q, new THREE.Vector3(k, k, k));
      copies.forEach((C, j) => { const mm = C === ID ? m : m.clone().premultiply(C), at = i * copies.length + j; this.tiles.setMatrixAt(at, mm); this.tileCore.setMatrixAt(at, mm); });
    });
    this.tiles.instanceMatrix.needsUpdate = this.tileCore.instanceMatrix.needsUpdate = true;
  }
  /** Take a running ink ring along through a symmetry. */
  moveRing(M: THREE.Matrix4) { const r = this.pipe.ring; if (r.w <= 0) return; const c = new THREE.Vector3(r.x, r.y, r.z).applyMatrix4(M); r.set(c.x, c.y, c.z, r.w * M.getMaxScaleOnAxis()); }
  got(id: string) { return this.save.found[this.world.key]?.includes(id) ?? false; }
  /** Worlds call this every time an impossibility is truly experienced. Safe to call every frame. */
  wonder(id: string, at?: THREE.Vector3) {
    const w = this.world, def = w.wonders.find((x) => x.id === id); if (!def) throw new Error(`${w.key} has no wonder ${id}`);
    if (this.got(id)) return; (this.save.found[w.key] ??= []).push(id); this.persist(); this.keep();
    this.ripple(at ?? this.walker.pos); this.emit('wonder', { world: w, id, line: def.line, fresh: true }); this.checkComplete();
  }
  /** Keep the next picture as the print of this world. */
  keep() { this.proof = true; }
  ripple(at: THREE.Vector3) { this.pipe.ring.set(at.x, at.y, at.z, .01); this.pipe.ringWidth = 11; }
  finished(key: string) { return this.save.plates.some((p) => p[0] === key); }
  /** Whether the way to another place has been taken, so that this one is fading. */
  get leaving() { return this.pending !== null; }
  /** Whether P shows this place as a print. */
  get printable() { return this.index >= PLATES || this.finished(this.world.key); }
  private checkComplete() {
    const w = this.world; this.quiet = 0; if (this.index >= PLATES || this.finished(w.key) || w.wonders.some((x) => !this.got(x.id)) || (this.save.tiles[w.key]?.length ?? 0) < w.tesserae.length) return;
    this.save.plates.push([w.key, '#' + new THREE.Color(w.tileColor).getHexString()]); this.persist(); this.emit('complete', { world: w, count: this.save.plates.length });
  }
  /** Whoever has found nothing for a while sees their lamp drift towards the nearest tile they do not have. A tile that is not there yet waits far below the world. */
  private showWay(dt: number) {
    this.quiet += dt; if (this.quiet < QUIET) { this.avatar.lure = null; return; } if ((this.look -= dt) > 0) return; this.look = .4;
    const w = this.world, p = this.walker.pos, got = this.save.tiles[w.key] ?? []; let best: THREE.Vector3 | null = null, d = Infinity;
    w.tesserae.forEach((t, i) => { if (!got.includes(i)) for (const C of w.copies ?? [ID]) { const q = t.p.clone().applyMatrix4(C), l = q.distanceTo(p); if (l < d && l < 500) { d = l; best = q; } } });
    this.avatar.lure = best && d > 2.5 * this.walker.scale ? (best as THREE.Vector3).sub(p).normalize() : null;
  }

  update(dt: number) {
    dt = Math.min(dt, .05); this.time += dt; this.save.seconds += dt; U.uTime.value = this.time;
    // the next world is built only once a frame of bare paper is on the screen
    if (this.pending !== null) {
      const i = this.pending, back = i === this.index; if (this.fadeT < 1) this.fadeT = Math.min(1, this.fadeT + dt * 2.6); else if (back || this.named === i) { this.pending = this.named = null; if (back) this.dropIn(); else this.load(i); }
      if (this.pending !== null && this.fadeT === 1 && !back && this.named !== i) { this.named = i; this.emit('leave', { index: i }); }
    }
    else if (this.fadeT > 0) { this.fadeT = Math.max(0, this.fadeT - dt * .62);  }
    this.inked += ((this.print ? 1 : 0) - this.inked) * (1 - Math.exp(-dt * 3)); this.pipe.inkBase = Math.max(Math.min(1, this.fadeT * (this.pending !== null ? 1.6 : 1.9)), this.inked < .004 ? 0 : this.inked);
    this.pipe.fade = Math.max(0, (this.fadeT - .55) / .45); 
    const w = this.world, k = this.walker, o = this.orbit, inp = this.input, sc = this.script?.(this, dt);
    let wish: THREE.Vector3;
    if (sc?.wish) wish = sc.wish; else { const [x, y] = inp.move, f = o.dir.clone().addScaledVector(k.up, -o.dir.dot(k.up)).normalize(), r = new THREE.Vector3().crossVectors(f, k.up); wish = f.multiplyScalar(y).addScaledVector(r, x); }
    if (this.returning) wish.set(0, 0, 0);
    const run = sc?.run ?? inp.run, jump = sc?.jump ?? inp.jump; inp.jump = false; const wasG = k.grounded, vy = k.vy;
    if (w.move) w.move(this, wish, run, jump, dt); else k.step(w.collider, wish, run, jump, dt);
    if (wasG && !k.grounded && jump) this.emit('jump', {}); if (!wasG && k.grounded) this.emit('land', { speed: -vy });
    const M = w.wrap?.(this); if (M) { k.transform(M); o.transform(M); this.avatar.transform(M); this.moveRing(M); }
    this.catchFall(dt);
    this.avatar.update(k, w.collider, this.time, dt);
    o.update(k, inp, w.collider, dt); if (o.reach < 1.1) this.avatar.root.visible = false; w.camera?.(this, dt); w.update?.(this, dt);
    this.stepTiles(dt); this.showWay(dt); if (this.save.plates.length) this.avatar.bands(this.save.plates.map((q) => q[1]), dt); this.stepLamps();
    if (this.pipe.ring.w > 0) { this.pipe.ring.w += dt * this.ringSpeed * (.35 + this.pipe.ring.w * .03); this.pipe.ringWidth = 11 + this.pipe.ring.w * .3; if (this.pipe.ring.w > 520) this.pipe.ring.w = -1; }
    U.uFocus.value.copy(k.pos).addScaledVector(k.up, .9 * k.scale); U.uFeet.value.set(k.up.x, k.up.y, k.up.z, k.pos.dot(k.up) + .12 * k.scale); U.uCut.value.set((.9 + Math.min(o.reach, 26) * .07) * k.scale * THREE.MathUtils.smoothstep(o.reach, 2.6, 4.4), o.reach > 2.6 && o.overview < .35 ? 1 : 0, Math.min(5.5, Math.max(.01, o.reach - 2.6)) * k.scale, 0);
    this.pipe.shadowReach = o.dist < 18 ? 20 : o.dist < 45 ? 38 : 64;
  }
  private stepLamps() {
    const all: Lamp[] = [...(this.world.lamps ?? []), ...this.lampBus]; const eye = this.walker.pos; const own: Lamp = { p: this.avatar.lampPos, r: 7 * this.walker.scale, c: LAMP.clone().multiplyScalar(this.world.look.lamp ?? 1) };
    const near = all.map((l) => ({ l, d: l.p.distanceTo(eye) - l.r })).sort((a, b) => a.d - b.d).slice(0, MAX_LAMPS - 1); const list = [{ l: own, d: 0 }, ...near];
    list.forEach(({ l }, i) => { U.uLampPos.value[i].set(l.p.x, l.p.y, l.p.z, l.r); const f = l.flicker ? 1 - l.flicker * (.5 + .5 * Math.sin(this.time * 9 + i * 7) * Math.sin(this.time * 5.3 + i * 3)) : 1; U.uLampCol.value[i].copy(l.c).multiplyScalar(f); }); U.uLampN.value = list.length;
  }
  /** Pulls a small print of what is on the screen for the folio. */
  private pull() {
    const p = this.pipe, ink = p.inkBase, fade = p.fade, r = p.ring.w, c = document.createElement('canvas'), W = c.width = 400, H = c.height = 225, from = this.canvas; p.inkBase = 1; p.fade = 0; p.ring.w = -1; this.draw(); p.inkBase = ink; p.fade = fade; p.ring.w = r;
    const k = Math.max(W / from.width, H / from.height), x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(from, (W - from.width * k) / 2, (H - from.height * k) / 2, from.width * k, from.height * k); const key = this.world.key, r2 = new FileReader(); r2.onload = () => this.prints.set(key, r2.result as string); c.toBlob((b) => { if (b) r2.readAsDataURL(b); }, 'image/jpeg', .72);   // encoded beside the game, not in the frame
  }
  /** `own` is false for a picture without the world's own way of drawing. */
  draw(own = true) { if (this.proof) { this.proof = false; this.pull(); } const w = this.world, o = this.orbit; const c = this.walker.pos.clone().lerp(w.cam.focus, o.overview).addScaledVector(o.dir, Math.min(9, o.dist * .5) * this.walker.scale); this.pipe.render(w.scene, o.cam, c, own && w.draw ? (gl, cam) => w.draw!(gl, cam, this) : undefined); }
}
/** Seconds without a find before the lamp starts to help. */
const QUIET = 70;
const Y = new THREE.Vector3(0, 1, 0), ID = new THREE.Matrix4(); const LAMP = new THREE.Color('#ffb765').multiplyScalar(1.5);
/** Frees what a world made for itself. Pictures it shares with the engine stay. */
function disposeScene(s: THREE.Scene) {
  const shared = new Set(Object.values(U).map((u) => u.value as unknown));
  s.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); (m as unknown as THREE.InstancedMesh).dispose?.();
    for (const k of [m.material].flat() as (THREE.ShaderMaterial & { shadowTwin?: THREE.ShaderMaterial })[]) { for (const u of Object.values(k.uniforms ?? {})) for (const t of [u?.value].flat()) if (t?.isTexture && !t.isRenderTargetTexture && !shared.has(t)) t.dispose(); k.shadowTwin?.dispose(); k.dispose(); }
  });
}
