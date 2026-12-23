import * as THREE from 'three';
import { Avatar } from './avatar';
import { Geo } from './geo';
import { Input } from './input';
import { glowMaterial, inkMaterial } from './material';
import { Orbit } from './orbit';
import { Pipeline } from './pipeline';
import { MAX_LAMPS, U } from './uniforms';
import { Walker } from './walker';
import type { Lamp, World, WorldFactory } from './world';

/** Things the game tells the outside (sound, captions, folio, tests). */
export interface GameEvents { wonder: { world: World; id: string; line: string; fresh: boolean }; tessera: { world: World; index: number; count: number; total: number }; complete: { world: World; count: number }; enter: { world: World; index: number }; step: { speed: number }; land: { speed: number }; jump: object; chime: { note: number; far: boolean; level?: number }; /** Small wings taking off. */ flutter: { count: number } }

export interface Save { found: Record<string, string[]>; tiles: Record<string, number[]>; seconds: number; last: number; /** Finished worlds and the colour of their tile, in the order they were finished. */ plates: [string, string][]; /** A small print of the latest find in each world. */ prints: Record<string, string> }
const KEY = 'impossibilia.v1';

export class Game {
  readonly pipe: Pipeline; readonly input: Input; readonly walker = new Walker(); readonly orbit = new Orbit();
  world!: World; index = -1; avatar!: Avatar; time = 0; paused = false;
  readonly save: Save; readonly lampBus: Lamp[] = [];
  private handlers: { [K in keyof GameEvents]?: ((e: GameEvents[K]) => void)[] } = {};
  tiles!: THREE.InstancedMesh; tileCore!: THREE.InstancedMesh; private tileState: { got: boolean; t: number }[] = [];
  private pending: number | null = null; private fadeT = 0; private quiet = 0; private look = 0; private inked = 0; private proof = false;
  /** Shows a finished world as a bare print, black on paper. */
  print = false;
  private ringSpeed = 34;
  /** Tests and captures drive input through here. */
  script: ((g: Game, dt: number) => { wish?: THREE.Vector3; run?: boolean; jump?: boolean } | null) | null = null;

  constructor(readonly canvas: HTMLCanvasElement, readonly factories: WorldFactory[], o: { fresh?: boolean } = {}) {
    this.pipe = new Pipeline(canvas); this.input = new Input(canvas);
    let s: Save | null = null; if (!o.fresh) try { s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* private window: play without memory */ }
    this.save = { found: {}, tiles: {}, seconds: 0, last: 0, plates: [], prints: {}, ...s };
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize(w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2)) { this.pipe.resize(w, h, dpr); this.orbit.cam.aspect = w / h; this.orbit.cam.updateProjectionMatrix(); }
  on<K extends keyof GameEvents>(k: K, f: (e: GameEvents[K]) => void) { ((this.handlers[k] ??= []) as any[]).push(f); }
  emit<K extends keyof GameEvents>(k: K, e: GameEvents[K]) { this.handlers[k]?.forEach((f) => f(e)); }
  persist() { try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch { /* see constructor */ } }

  /** Cross-fade through paper to another world. */
  go(i: number) { if (i === this.index || !this.factories[i] || this.pending !== null) return; this.pending = i; }
  load(i: number) {
    this.world?.dispose?.(); if (this.world) disposeScene(this.world.scene);
    this.index = i; this.lampBus.length = 0; this.script = null;
    U.uW.value.set(0, 0, 0, 0); U.uW2.value.set(0, 0, 0, 0); U.uUnit.value = 1;
    const w = this.world = this.factories[i](this);
    this.pipe.setWorld(w.look, w.shader); this.pipe.ring.w = -1; this.pipe.inkBase = 0;
    this.walker.scale = 1; this.walker.footing = w.footing; this.walker.place(w.spawn.p, w.spawn.fwd, w.spawn.up);
    this.orbit.reset(this.walker, w.cam);
    this.avatar = new Avatar(w.shader); w.scene.add(this.avatar.root); this.avatar.bands(this.save.plates.map((p) => p[1])); this.makeTiles(w); this.quiet = 0; this.print = false; this.checkComplete();
    this.pipe.collect(w.scene); this.orbit.arrive(w.cam.from ?? Math.min(w.cam.focusTo * 1.25, w.cam.max)); this.save.last = i; this.persist(); this.emit('enter', { world: w, index: i });
  }
  /** Put the walker somewhere, camera and cloth included. */
  put(p: THREE.Vector3, fwd: THREE.Vector3, up?: THREE.Vector3) { this.walker.place(p, fwd, up); this.world.placed?.(this); this.avatar.snap(); this.orbit.reset(this.walker, this.world.cam); }
  /** Compile every shader of the world up front, so the first look around does not hitch. */
  warm() { this.world.update?.(this, 0); this.draw(); }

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
    if (this.got(id)) return; (this.save.found[w.key] ??= []).push(id); this.persist(); this.proof = true;
    this.ripple(at ?? this.walker.pos); this.emit('wonder', { world: w, id, line: def.line, fresh: true }); this.checkComplete();
  }
  ripple(at: THREE.Vector3) { this.pipe.ring.set(at.x, at.y, at.z, .01); this.pipe.ringWidth = 11; }
  finished(key: string) { return this.save.plates.some((p) => p[0] === key); }
  private checkComplete() {
    const w = this.world; this.quiet = 0; if (this.finished(w.key) || w.wonders.some((x) => !this.got(x.id)) || (this.save.tiles[w.key]?.length ?? 0) < w.tesserae.length) return;
    this.save.plates.push([w.key, '#' + new THREE.Color(w.tileColor).getHexString()]); this.persist(); this.emit('complete', { world: w, count: this.save.plates.length });
  }
  /** Whoever has found nothing for a while sees their lamp drift towards the nearest tile they do not have. */
  private showWay(dt: number) {
    this.quiet += dt; if (this.quiet < QUIET) { this.avatar.lure = null; return; } if ((this.look -= dt) > 0) return; this.look = .4;
    const w = this.world, p = this.walker.pos, got = this.save.tiles[w.key] ?? []; let best: THREE.Vector3 | null = null, d = Infinity;
    w.tesserae.forEach((t, i) => { if (!got.includes(i)) for (const C of w.copies ?? [ID]) { const q = t.p.clone().applyMatrix4(C), l = q.distanceTo(p); if (l < d) { d = l; best = q; } } });
    this.avatar.lure = best && d > 2.5 * this.walker.scale ? (best as THREE.Vector3).sub(p).normalize() : null;
  }

  update(dt: number) {
    dt = Math.min(dt, .05); this.time += dt; this.save.seconds += dt; U.uTime.value = this.time;
    if (this.pending !== null) { this.fadeT = Math.min(1, this.fadeT + dt * 2.6); if (this.fadeT >= 1) { const i = this.pending; this.pending = null; this.load(i); } }
    else if (this.fadeT > 0) { this.fadeT = Math.max(0, this.fadeT - dt * .62);  }
    this.inked += ((this.print ? 1 : 0) - this.inked) * (1 - Math.exp(-dt * 3)); this.pipe.inkBase = Math.max(Math.min(1, this.fadeT * (this.pending !== null ? 1.6 : 1.9)), this.inked < .004 ? 0 : this.inked);
    this.pipe.fade = Math.max(0, (this.fadeT - .55) / .45); 
    const w = this.world, k = this.walker, o = this.orbit, inp = this.input, sc = this.script?.(this, dt);
    let wish: THREE.Vector3;
    if (sc?.wish) wish = sc.wish; else { const [x, y] = inp.move, f = o.dir.clone().addScaledVector(k.up, -o.dir.dot(k.up)).normalize(), r = new THREE.Vector3().crossVectors(f, k.up); wish = f.multiplyScalar(y).addScaledVector(r, x); }
    const run = sc?.run ?? inp.run, jump = sc?.jump ?? inp.jump; inp.jump = false; const wasG = k.grounded, vy = k.vy;
    if (w.move) w.move(this, wish, run, jump, dt); else k.step(w.collider, wish, run, jump, dt);
    if (wasG && !k.grounded && jump) this.emit('jump', {}); if (!wasG && k.grounded) this.emit('land', { speed: -vy });
    const M = w.wrap?.(this); if (M) { k.transform(M); o.transform(M); this.avatar.transform(M); this.moveRing(M); }
    this.avatar.update(k, w.collider, this.time, dt);
    o.update(k, inp, w.collider, dt); w.camera?.(this, dt); w.update?.(this, dt);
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
    const p = this.pipe, ink = p.inkBase, r = p.ring.w, c = document.createElement('canvas'), W = c.width = 400, H = c.height = 225, from = this.canvas; p.inkBase = 1; p.ring.w = -1; this.draw(); p.inkBase = ink; p.ring.w = r;
    const k = Math.max(W / from.width, H / from.height), x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(from, (W - from.width * k) / 2, (H - from.height * k) / 2, from.width * k, from.height * k); this.save.prints[this.world.key] = c.toDataURL('image/jpeg', .72); this.persist();
  }
  draw() { if (this.proof) { this.proof = false; this.pull(); } const w = this.world, o = this.orbit; const c = this.walker.pos.clone().lerp(w.cam.focus, o.overview).addScaledVector(o.dir, Math.min(9, o.dist * .5) * this.walker.scale); this.pipe.render(w.scene, o.cam, c, w.draw ? (gl, cam) => w.draw!(gl, cam, this) : undefined); }
}
/** Seconds without a find before the lamp starts to help. */
const QUIET = 70;
const Y = new THREE.Vector3(0, 1, 0), ID = new THREE.Matrix4(); const LAMP = new THREE.Color('#ffb765').multiplyScalar(1.5);
function disposeScene(s: THREE.Scene) { s.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const k = m.material as THREE.ShaderMaterial & { shadowTwin?: THREE.ShaderMaterial }; k.shadowTwin?.dispose(); k.dispose(); (m as unknown as THREE.InstancedMesh).dispose?.(); } }); }
