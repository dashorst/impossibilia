import * as THREE from 'three';
import type { Game } from '../engine/game';
import { Collider } from '../engine/collider';
import type { WorldShader } from '../engine/material';
import { CAM } from '../engine/orbit';
import { U } from '../engine/uniforms';
import type { World } from '../engine/world';
import { Air } from './coda/air';
import { Emblems } from './coda/emblems';
import { blend, EMPTY, LIGHT, mixLook, MOODS, SKY, SKY_COMMON, WHOLE, type Mood } from './coda/moods';
import { Parade } from './coda/parade';
import { Sheets } from './coda/sheets';
import { printUniforms } from './paper/print';
import { bearing, collision, EDGE, frame, L, locate, point, SHEETS, sheetAt, TAPE_UNIFORMS, tapeMeshes, upAt } from './coda/tape';

const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z), smooth = THREE.MathUtils.smoothstep;
const ORDER = ['stair', 'canal', 'house', 'city', 'meadow', 'town', 'disc', 'paper', 'gyroid', 'tower'], TILE = ['#e2703a', '#2fa58c', '#b8432e', '#ff7a5c', '#e2703a', '#2f7fd0', '#2f9aa8', '#d2452a', '#f08a7a', '#d98a3a'];

export function codaWorld(game: Game): World {
  const done = game.save.plates.map((p) => p[0]).filter((k) => MOODS[k]), order = [...done, ...ORDER.filter((k) => !done.includes(k))].slice(0, SHEETS), moods: Mood[] = order.map((k) => MOODS[k]);
  const tapeU = TAPE_UNIFORMS(), far = Array.from({ length: 11 }, (_, i) => { const s = i < SHEETS ? sheetAt(i) + 32 : 0; return point(s).multiplyScalar(1.7); }), hues = [...moods, EMPTY].map((m) => new THREE.Color(m.hue)), deep = [...moods, EMPTY].map((m) => new THREE.Color(m.look.zenith));
  const sk = { uLoc: { value: new THREE.Matrix3() }, uSky: { value: new THREE.Vector4() }, uSky2: { value: new THREE.Vector4() }, uWhole: { value: 0 }, uFar: { value: far }, uHue: { value: hues }, uHigh: { value: deep } };
  const ws: WorldShader = { common: SKY_COMMON, light: LIGHT, sky: SKY, uniforms: { ...sk, ...tapeU } }, scene = new THREE.Scene(), add = <T extends THREE.Object3D>(o: T) => { scene.add(o); return o; };
  const tape = tapeMeshes(ws); tape.meshes.forEach((m) => { m.frustumCulled = false; add(m); });

  const sheets = new Sheets(scene, ws, game, order, ORDER, order.map((k) => done.includes(k) ? game.save.plates.find((p) => p[0] === k)![1] : TILE[ORDER.indexOf(k)]));
  const print: WorldShader = { ...ws, uniforms: { ...ws.uniforms, ...printUniforms() } }, emblems = new Emblems(scene, ws, game, print, order, sheetAt), parade = new Parade(scene, ws, print, order, sheetAt), air = new Air(scene, ws, sk.uLoc.value), road = collision(), hull = new Float32Array(road.length + emblems.hull.length); hull.set(road); hull.set(emblems.hull, road.length);

  let here = 0;
  const moodAt = (s: number): Mood => { for (let k = SHEETS - 1; k >= 0; k--) { const d = s - sheetAt(k); if (d > -1) { const out = k === SHEETS - 1 ? smooth(s, L - 30, L - 12) : 0; return out ? blend(moods[k], EMPTY, out) : blend(k ? moods[k - 1] : EMPTY, moods[k], smooth(d, -1, 9)); } } return EMPTY; };
  const q = new THREE.Quaternion(), M4 = new THREE.Matrix4();
  const light = (g: Game, m: Mood) => {
    const w = g.orbit.overview, look = mixLook(m.look, WHOLE, w); g.pipe.applyLook(look); bearing(here, q); M4.makeRotationFromQuaternion(q);
    U.uSunDir.value.applyQuaternion(q); sk.uLoc.value.setFromMatrix4(M4).transpose(); sk.uWhole.value = w;
    sk.uSky.value.set(m.sky.stars, m.sky.haze, m.sky.rays, m.sky.rings); sk.uSky2.value.set(m.sky.bands, m.sky.aurora, 0, 0);
  };
  const s0 = 2.2, f0 = frame(s0);
  const world: World = {
    key: 'coda', name: 'What It Comes To', look: EMPTY.look, shader: ws, scene, collider: new Collider(hull),
    footing: { mode: 'cling', edge: 'hold', normal: (p, n) => upAt(locate(p, here).s, n), climb: () => false },
    cam: { ...CAM, start: 8, pitch: .1, minPitch: -.55, max: 150, focus: V(), focusFrom: 24, focusTo: 105, fov: 52, from: 120 },
    spawn: { p: f0.p, up: f0.n, fwd: f0.t }, wonders: [{ id: 'zero', line: 'All of it measured. It comes to nothing.' }], tile: [[-1, -.5], [1, -.5], [1, .5], [-1, .5]], tileColor: '#f3b21c', tesserae: [], lamps: [...emblems.lamps, ...parade.lamps],
    placed(g) { here = locate(g.walker.pos).s; },
    move(g, wish, run, jump, dt) {
      const k = g.walker; k.step(world.collider, wish, run, jump, dt); const at = locate(k.pos, here), over = Math.abs(at.v) - EDGE; here = at.s;
      if (over > 0) { const a = frame(here).a, out = k.vel.dot(a); k.pos.addScaledVector(a, -Math.sign(at.v) * over); if (out * at.v > 0) k.vel.addScaledVector(a, -out); }
    },
    update(g, dt) { const m = moodAt(here); light(g, m); air.update(g, here, m.air, dt); sheets.update(here, dt); emblems.update(g); parade.update(g, here, dt); },
  };
  return Object.assign(world, { at: { frame, point, locate, sheetAt, L, here: () => here, parade } });
}
