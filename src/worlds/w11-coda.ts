import * as THREE from 'three';
import { heardIn } from '../audio/audio';
import type { Game } from '../engine/game';
import { Houseback } from '../creatures/houseback';
import { leafMaterial } from '../engine/flora';
import { Collider } from '../engine/collider';
import type { WorldShader } from '../engine/material';
import { CAM } from '../engine/orbit';
import { en } from '../lang/en';
import { lineOf } from '../lang';
import { U } from '../engine/uniforms';
import type { World } from '../engine/world';
import { Air } from './coda/air';
import { Emblems } from './coda/emblems';
import { blend, EMPTY, LIGHT, mixLook, MOODS, SKY, SKY_COMMON, WHOLE, type Mood } from './coda/moods';
import { Parade } from './coda/parade';
import { Sheets } from './coda/sheets';
import { printUniforms } from './paper/print';
import { along, bearing, collision, EDGE, frame, L, locate, mod, point, SHEETS, sheetAt, TAPE_UNIFORMS, tapeMeshes, upAt } from './coda/tape';

const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new V3(x, y, z), smooth = THREE.MathUtils.smoothstep;
export const ORDER = ['stair', 'canal', 'house', 'city', 'meadow', 'town', 'disc', 'paper', 'gyroid', 'tower'], TILE = ['#e2703a', '#2fa58c', '#b8432e', '#ff7a5c', '#e2703a', '#2f7fd0', '#2f9aa8', '#d2452a', '#f08a7a', '#d98a3a'];

const SPAWN = 2.2, FAR = 178;
/** Turn a towards b about n, by k of what is left. */
const turn = (a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3, k: number) => a.applyAxisAngle(n, Math.atan2(V().crossVectors(a, b).dot(n), a.dot(b)) * Math.min(1, k)).normalize();

export function codaWorld(game: Game): World {
  const done = game.save.plates.map((p) => p[0]).filter((k) => MOODS[k]), order = [...done, ...ORDER.filter((k) => !done.includes(k))].slice(0, SHEETS), moods: Mood[] = order.map((k) => MOODS[k]);
  const q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), tapeU = TAPE_UNIFORMS(), far = Array.from({ length: 11 }, (_, i) => { const s = i < SHEETS ? sheetAt(i) + 32 : 0; return point(s).multiplyScalar(1.7); }), hues = [...moods, EMPTY].map((m) => new THREE.Color(m.hue)), deep = [...moods, EMPTY].map((m) => new THREE.Color(m.look.zenith));
  const sk = { uLoc: { value: new THREE.Matrix3() }, uSky: { value: new THREE.Vector4() }, uSky2: { value: new THREE.Vector4() }, uWhole: { value: 0 }, uFar: { value: far }, uHue: { value: hues }, uHigh: { value: deep } };
  const ws: WorldShader = { common: SKY_COMMON, light: LIGHT, sky: SKY, uniforms: { ...sk, ...tapeU } }, scene = new THREE.Scene(), add = <T extends THREE.Object3D>(o: T) => { scene.add(o); return o; };
  const tape = tapeMeshes(ws); tape.meshes.forEach((m) => { m.frustumCulled = false; add(m); });

  const sheets = new Sheets(scene, ws, game, order, ORDER, order.map((k) => done.includes(k) ? game.save.plates.find((p) => p[0] === k)![1] : TILE[ORDER.indexOf(k)]));
  const print: WorldShader = { ...ws, uniforms: { ...ws.uniforms, ...printUniforms() } }, emblems = new Emblems(scene, ws, game, print, order, sheetAt), parade = new Parade(scene, ws, print, order, sheetAt), air = new Air(scene, ws, sk.uLoc.value), road = collision(), hull = new Float32Array(road.length + emblems.hull.length); hull.set(road); hull.set(emblems.hull, road.length);

  // the giant keeps pace far off, in whatever the walker takes for level; what is low or late on it has gone into the sky
  const uGiant = { value: 0 }, haze: WorldShader = { ...ws, uniforms: { ...ws.uniforms, uGiant }, common: `${SKY_COMMON}uniform float uGiant;\n`, air: 'col = mix(skyColor(normalize(vW - uEye)), col, uGiant * smoothstep(-52., -16., dot(vW - uEye, vec3(0., 1., 0.) * uLoc)));' };
  const giant = new Houseback(haze, leafMaterial(haze, { castShadow: false }), { center: V(), radius: 96, height: 1, floor: -62 }), pace = { time: 0, walker: { pos: V() }, emit: game.emit.bind(game) }; giant.root.matrixAutoUpdate = false; giant.root.traverse((o) => { o.userData.noShadow = true; }); giant.root.visible = false; add(giant.root);
  const stride = (g: Game, m: number, dt: number) => { uGiant.value = m * (1 - smooth(g.orbit.overview, .02, .3)); const seen = uGiant.value > .01; if (seen && !giant.root.visible) { const f = frame(here + 18).t.applyQuaternion(q.clone().invert()); giant.put(Math.atan2(f.z, f.x) - .5); } if (!(giant.root.visible = seen)) return; giant.root.matrix.makeRotationFromQuaternion(q).setPosition(g.walker.pos); pace.time = g.time; giant.update(pace, dt); };

  let here = 0;
  /** Between which two stretches s lies, and how far; the one after the last is the empty one round 0. */
  const between = (s: number): [number, number, number] => { for (let k = SHEETS - 1; k >= 0; k--) { const d = s - sheetAt(k); if (d > -1) { const out = k === SHEETS - 1 ? smooth(s, L - 30, L - 12) : 0; return out ? [k, SHEETS, out] : [k ? k - 1 : SHEETS, k, smooth(d, -1, 9)]; } } return [SHEETS, SHEETS, 0]; };
  const all = [...moods, EMPTY], moodAt = (s: number): Mood => { const [a, b, f] = between(s); return blend(all[a], all[b], f); };
  const heard: Record<string, number>[] = [...order.map(heardIn), { wind: .7, choir: .7, deep: .45 }], hear = (g: Game) => { const [a, b, f] = between(here), w = g.orbit.overview, o: Record<string, number> = {}; for (const k in heard[0]) o[k] = ((heard[a][k] ?? 0) * (1 - f) + (heard[b][k] ?? 0) * f) * (1 - w) + (heard[SHEETS][k] ?? 0) * w; return o; };

  const light = (g: Game, m: Mood) => {
    const w = g.orbit.overview, look = mixLook(m.look, WHOLE, w); g.pipe.applyLook(look); bearing(here, q); M4.makeRotationFromQuaternion(q);
    U.uSunDir.value.applyQuaternion(q); sk.uLoc.value.setFromMatrix4(M4).transpose(); sk.uWhole.value = w;
    sk.uSky.value.set(m.sky.stars, m.sky.haze, m.sky.rays, m.sky.rings); sk.uSky2.value.set(m.sky.bands, m.sky.aurora, 0, 0);
  };
  // u counts on where the figures start again: 0 to L going up, 0 to -L going back down
  let u = SPAWN, last = SPAWN, off = 0, end = -1, back = false, mine = 0; /** Whether the eye still moves on its own, and whether the view of the whole is kept as a print. */ let led = false, kept = false;
  const arrive = (g: Game) => { const p = g.walker.pos, fresh = !g.got('zero'); g.wonder('zero'); if (!fresh) { g.ripple(p, true); g.emit('wonder', { world, id: 'zero', line: lineOf('coda', world.wonders[0]), fresh }); } tapeU.uZero.value.set(p.x, p.y, p.z, 0); end = 0; back = kept = false; led = true; mine = g.orbit.want; };
  const measure = (g: Game) => {
    const d = along(here, last); last = here; if (Math.abs(d) < 3 && Math.abs(off) < 4) u += d; if (here > sheetAt(1) && here < sheetAt(8)) tapeU.uBare.value = 0;
    if (u >= L || u <= -L) { u -= Math.sign(u) * L; arrive(g); } const z = tapeU.uZero.value; if (z.w >= 0) z.w = g.pipe.ring.w > 0 && z.w < 400 ? g.pipe.ring.w : 1e4;
  };
  const f0 = frame(SPAWN), away = V(0, 0, -1);
  const world: World = {
    dispose() { sheets.dispose(); },
    key: 'coda', name: en.last, uncut: true, look: EMPTY.look, shader: ws, scene, collider: new Collider(hull),
    footing: { mode: 'cling', edge: 'hold', normal: (p, n) => upAt(locate(p, here).s, n), climb: () => false, round: false },
    cam: { ...CAM, start: 8, pitch: .1, minPitch: -.55, max: 190, focus: V(0, -17, 0), focusFrom: 24, focusTo: 105, fov: 52, from: 45 },
    spawn: { p: f0.p, up: f0.n, fwd: f0.t }, wonders: [{ id: 'zero', line: 'All of it measured. It comes to nothing.' }], tile: [[-1, -.5], [1, -.5], [1, .5], [-1, .5]], tileColor: '#f3b21c', tesserae: [], lamps: [...emblems.lamps, ...parade.lamps],
    sound: hear, canon: () => 1 + Math.round(parade.gathered * 4),
    placed(g) { here = last = locate(g.walker.pos).s; off = 0; u += along(here, mod(u, L)); }, // whoever fell and was put back has the count of the place where they stand
    camera(g, dt) {
      const o = g.orbit, k = g.walker, n = o.up; if (o.idle > .8 && k.speed > 1 && o.overview < .1) { const t = frame(here).t; t.addScaledVector(n, -t.dot(n)).normalize(); const c = t.dot(o.dir); if (Math.abs(c) > .3) turn(o.dir, t.multiplyScalar(Math.sign(c)), n, 1.1 * dt); }
      if (end < 0 || g.leaving) return; const was = end; end += dt; if (Math.abs(o.want - mine) > .01) led = false; // whoever scrolls has the eye back
      if (was < 9.5 && end >= 9.5) g.emit('close', {}); if (!kept && end >= 12 && o.overview > .9) { kept = true; g.keep(); } if (!led) return;
      // the eye steps back on its own until the whole knot hangs there, and comes home when the walker walks on
      const f = smooth(end, 1.2, 11.5); if (!back) { mine = o.want = Math.exp(Math.log(mine) + (Math.log(FAR) - Math.log(mine)) * (f >= 1 ? 1 : 1 - Math.exp(-dt * 1.1 * smooth(end, 1.2, 5)))); if (end > 1.2 && f < 1) { turn(o.dir, away.clone().addScaledVector(n, -away.dot(n)).normalize(), n, 1.3 * dt * smooth(end, 1.2, 6)); o.pitch += (.1 - o.pitch) * (1 - Math.exp(-dt * 1.2)); } }
      if (!back && o.idle > 1) o.dir.applyAxisAngle(n, dt * .07 * smooth(end, 12.5, 18)).normalize(); // once kept as a print it turns, slowly, for as long as anyone looks
      if (end > 24 && k.speed > 1) back = true;
      if (back) { mine = o.want = Math.max(8, o.want * Math.exp(-dt * 1.2)); if (mine === 8) end = -1; }
    },
    move(g, wish, run, jump, dt) {
      const k = g.walker; k.step(world.collider, wish, run, jump, dt); const at = locate(k.pos, here), over = Math.abs(at.v) - EDGE; here = at.s; off = at.y; if (!k.grounded) k.tip(upAt(at.s), 1.5 * dt);   // down turns with the tape under whoever is in the air
      if (over > 0) { const a = frame(here).a, out = k.vel.dot(a); k.pos.addScaledVector(a, -Math.sign(at.v) * over); if (out * at.v > 0) k.vel.addScaledVector(a, -out); }
    },
    update(g, dt) { const m = moodAt(here); light(g, m); stride(g, m.giant, dt); air.update(g, here, m.air, dt); sheets.update(here, dt); measure(g); emblems.update(g); parade.update(g, here, dt); }, route: [(g) => g.got('zero') ? null : { wish: point(here + 3).sub(g.walker.pos) }],
  };
  return Object.assign(world, { at: { frame, point, locate, sheetAt, L, here: () => here, parade } });
}
