import * as THREE from 'three';
import type { Game } from './game';
import type { Leg, Press } from './world';

// Pieces of a route for tools/play.mjs. A route is walked once, so each piece keeps its own state.

/** Walk to where `aim` is now, stepping aside when something stands in the way. Progress is read from the way travelled, since some
 * worlds move under a walker who stays where they are. Null from `aim`, or arriving, ends the leg. */
export const toward = (aim: (g: Game) => THREE.Vector3 | null, near = .7): Leg => {
  let was = -1e9, clock = 0, turn = 0, side = 1, tries = 0;
  return (g, dt) => {
    const k = g.walker, to = aim(g); if (!to) return null;
    const d = to.clone().sub(k.pos); d.addScaledVector(k.up, -d.dot(k.up)); if (d.length() < near) return null;
    clock += dt; turn -= dt; if (clock > .3) { clock = 0; if (turn <= 0 && k.travelled - was < .35) { side = -side; turn = .5 + (tries++ % 4) * .4; } was = k.travelled; }
    d.normalize(); return { wish: turn > 0 ? d.applyAxisAngle(k.up, side * 1.25) : d };
  };
};
/** Pick up tessera i, wherever the world shows it now. */
export const tessera = (i: number): Leg => toward((g) => (g.save.tiles[g.world.key] ?? []).includes(i) ? null : g.world.tesserae[i].p, .05);
/** The same leg, seen by a player who keeps the camera behind the walker. */
export const trailed = (leg: Leg, rate = 1.3): Leg => (g, dt) => {
  const p: Press | null = typeof leg === 'function' ? leg(g, dt) : (leg.clone().sub(g.walker.pos).setY(0).length() < .45 ? null : { wish: leg.clone().sub(g.walker.pos) }); if (!p || p.yaw || !p.wish) return p;
  const o = g.orbit, f = g.walker.fwd, a = Math.atan2(o.up.dot(new THREE.Vector3().crossVectors(o.dir, f)), o.dir.dot(f)); return { ...p, yaw: Math.abs(a) < .08 ? 0 : Math.max(-1, Math.min(1, a)) * rate * dt, pitch: o.overview > .02 ? 0 : (g.world.cam.pitch - o.pitch) * dt * .6 };
};
export const wait = (seconds: number, until: (g: Game) => boolean = () => false): Leg => { let t = 0; return (g, dt) => (t += dt) > seconds || until(g) ? null : {}; };
/** Step back into the air until the whole world is in the picture and wait there for a wonder; `down` tilts the view. */
export const survey = (id: string, down = false, turn = 0): Leg => { let t = 0; return (g, dt) => (t += dt) > 25 || g.got(id) ? null : { zoom: dt * 1.2, pitch: down ? dt * .4 : 0, yaw: g.orbit.overview > .9 ? dt * turn : 0 }; };
export const comeBack: Leg = (g, dt) => g.orbit.overview < .02 ? null : { zoom: -dt * 1.6 };
/** The same leg, with the camera turned to where the walker goes, as a player would hold it. */
export const watching = (leg: Leg): Leg => { const f = new THREE.Vector3(); return (g, dt) => {
  const p = typeof leg === 'function' ? leg(g, dt) : null; if (!p?.wish || p.yaw || p.wish.lengthSq() < .1) return p; const o = g.orbit; f.copy(p.wish).addScaledVector(o.up, -p.wish.dot(o.up)); if (f.lengthSq() < .1) return p;
  const a = Math.atan2(o.dir.clone().cross(f).dot(o.up), f.dot(o.dir)), k = 1 - Math.exp(-dt * 2.2); return { ...p, yaw: a * k, pitch: p.pitch || (o.spec.pitch - o.pitch) * k };
}; };
