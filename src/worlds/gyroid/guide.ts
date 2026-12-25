import * as THREE from 'three';
import { fold, Swarm } from '../../engine/endless';
import { Geo } from '../../engine/geo';
import { inkMaterial, type WorldShader } from '../../engine/material';
import type { Game } from '../../engine/game';
import type { Foot, Maze } from './life';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Seconds without a find before it comes, between two of them, and how it runs. */
const AFTER = 90, EVERY = 6, /** Seconds from one time to the next for whoever did not ask. */ SELDOM = 50, REACH = 26, PACE = 7.5, TAIL = 26;

/** A light that sets off at the walker's feet every few seconds and runs ahead over the wall, towards something they have not found. */
export class Guide {
  private way: Foot[] = []; private at = 0; private rest = 0; private sparks: Swarm;
  constructor(private z: Maze, ws: WorldShader, scene: THREE.Scene, clip: string) { const g = new Geo(81); g.paint({ color: '#ffffff', glow: 1, vary: 0, collide: false }); g.sphere(1, 0, 0, 0, 5); this.sparks = new Swarm(g.build(), inkMaterial(ws, { castShadow: false, solid: true, grain: 0, hatch: 0, surface: clip }), 160, z.L, scene); }
  /** Sets off at once, for whoever has just done one part of something. */
  point(g: Game, p: V3, side: number) { this.set(g.walker.pos, { p }, side); this.rest = EVERY; g.emit('chime', { note: 5, far: true, level: .5 }); }
  /** `goal` says where to, or null when there is nothing left to show. */
  update(g: Game, dt: number, side: number, eye: V3, goal: () => { p: V3; avoid?: { p: V3; r: number }[] } | null) {
    const S = this.sparks, L = this.z.L; S.begin(eye, 34); this.rest -= dt;
    if (!this.way.length && this.rest <= 0 && (g.asked || g.aim !== 'rest' && g.stuck > AFTER) && g.walker.grounded && g.orbit.overview < .1) { this.rest = 1; const to = goal(); if (to && fold(to.p, g.walker.pos, L, T).distanceTo(g.walker.pos) > 1.8) { this.set(g.walker.pos, to, side); g.emit('chime', { note: 5, far: true, level: .35 }); } }
    if (this.way.length) { this.at += dt * PACE / .3; const n = this.way.length; for (let k = 0; k < TAIL; k++) { const i = Math.floor(this.at) - k * 2; if (i < 0 || i >= n) continue; const f = this.way[i], u = 1 - k / TAIL, sway = Math.sin(i * .5) * .1 * (1 - u); S.add(M.compose(T.copy(f.p).addScaledVector(f.n, .22 + sway + .1 * Math.sin(i * .35)), Q, D.setScalar((k ? .055 : .13) * u + .012)), C.set('#fff0b8').multiplyScalar(1.2 + 4 * u * u)); } if (this.at - TAIL * 2 > n) { this.way = []; this.rest = g.asked ? EVERY - 3 : SELDOM; } }
    S.end();
  }
  private set(from: V3, to: { p: V3; avoid?: { p: V3; r: number }[] }, side: number) {
    let q = this.z.paths.way(from, to.p, to.avoid); let l = 0; const e = q.findIndex((p, i) => i > 0 && (l += p.distanceTo(q[i - 1])) > REACH); if (e > 0) q = q.slice(0, e); for (let it = 0; it < 8; it++) q = q.map((p, i) => i && i < q.length - 1 ? p.clone().multiplyScalar(2).add(q[i - 1]).add(q[i + 1]).multiplyScalar(.25) : p);
    this.way = []; for (let i = 0; i + 1 < q.length; i++) { const n = Math.max(1, Math.round(q[i].distanceTo(q[i + 1]) / .3)); for (let k = 0; k < n; k++) this.way.push(this.z.foot(q[i].clone().lerp(q[i + 1], k / n), side)); } this.at = 0;
  }
}
const T = V(), D = V(), C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
