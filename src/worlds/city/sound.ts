import * as THREE from 'three';
import type { Ambience, Step } from '../../audio/audio';
import { type Emitter, fold, type TorusCollider } from '../../engine/endless';
import type { Game } from '../../engine/game';
import type { Walker } from '../../engine/walker';
import { type Name, SPOTS } from './pieces';

type V3 = THREE.Vector3;
/** What can be heard and what is underfoot, by place. */
export function hearing(L: number, F: THREE.Matrix4[][], o: { col: TorusCollider; lights: Emitter[]; trams: { v: number; body: { matrix: THREE.Matrix4 } }[]; towers: { r: number; k: number; x: number }[]; live: Record<string, number>; aboard: (p: V3) => boolean; mirrored: { r: number; k: number; x: number; z: number } | null }) {
  const T = new THREE.Vector3(), Q = new THREE.Vector3(), far = (p: V3, q: V3) => fold(q, p, L, T).distanceTo(p), fall = (d: number, r: number) => 1 / (1 + (d / r) ** 2);
  const at = (r: number, k: number, x: number, z: number) => new THREE.Vector3(x, 1, z).applyMatrix4(F[r][k]), spot = (n: Name) => at(SPOTS[n].r, SPOTS[n].k, SPOTS[n].x, SPOTS[n].z);
  const talk = (['wavers', 'theatre', 'dancers', 'sleeper', 'grump', 'parade', 'bather'] as const).map((n) => ({ n, p: spot(n) })), fair = (['carousel', 'theatre'] as const).map(spot), basin = [spot('fountain'), spot('bather'), ...(o.mirrored ? [at(o.mirrored.r, o.mirrored.k, o.mirrored.x, o.mirrored.z)] : [])], tank = SPOTS.shoal;
  const neon = o.lights.filter((e) => { const c = [e.c.r, e.c.g, e.c.b]; return Math.min(...c) < Math.max(...c) * .22; }).map((e) => e.p); let roof = 0, tick = 0;
  /** The walker in the frame of the street it stands on. */
  const local = (w: Walker, r: number, k: number) => { Q.setFromMatrixPosition(F[r][k]); const z = T.setFromMatrixColumn(F[r][k], 2).clone(), a = T.setFromMatrixColumn(F[r][k], 0).clone(), d = fold(w.pos, Q, L, T).sub(Q); return { x: d.dot(a), z: d.dot(z) }; };
  return {
    sound(g: Game): Partial<Record<keyof Ambience, number>> {
      const w = g.walker, p = w.pos, wide = g.orbit.overview, near = 1 - wide * .8, inside = o.aboard(p) ? 1 : 0; if (tick++ % 12 === 0) roof = o.col.cast(p.clone().addScaledVector(w.up, 1.7), w.up, 5) ? 1 : 0;
      let tram = 0, buzz = 0, speech = 0, bells = 0, water = 0; for (const t of o.trams) tram = Math.max(tram, fall(far(p, Q.setFromMatrixPosition(t.body.matrix)), 4) * (.3 + .7 * Math.min(1, t.v / 6))); for (const q of neon) { const d = far(p, q); if (d < 9) buzz = Math.max(buzz, fall(d, 2)); }
      for (const q of talk) speech = Math.max(speech, fall(far(p, q.p), 4) * (.6 + .4 * (o.live[q.n] ?? 0))); for (const q of fair) bells = Math.max(bells, fall(far(p, q), 5)); for (const q of basin) water = Math.max(water, fall(far(p, q), 2.6)); { const s = local(w, tank.r, tank.k), h = Math.abs(fold(p, Q.setFromMatrixPosition(F[tank.r][tank.k]), L, T).sub(Q).dot(T.clone().setFromMatrixColumn(F[tank.r][tank.k], 1))); if (h < 3) water = Math.max(water, .5 * fall(s.z - tank.z, 2.4)); }
      return { city: .55 + .45 * wide, deep: .35 + .65 * wide, rain: near * (1 - .55 * roof - .2 * inside), tram: tram * near, neon: buzz * near, voices: (.10 + .9 * speech) * near, bells: bells * near, water: water * near };
    },
    step(g: Game): Step {
      const w = g.walker, p = w.pos; if (o.aboard(p)) return 'wood';
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { const M = F[r][k], up = T.setFromMatrixColumn(M, 1).dot(w.up), h = Math.abs(fold(p, Q.setFromMatrixPosition(M), L, T).sub(Q).dot(T.clone().setFromMatrixColumn(M, 1))); if (up < .9 || h > .6) continue; const { x, z } = local(w, r, k), is = (n: Name, dx: number, dz: number) => SPOTS[n].r === r && SPOTS[n].k === k && Math.abs(fold1(x - SPOTS[n].x, L)) < dx && Math.abs(z - SPOTS[n].z) < dz;
        return z > 5.4 ? 'glass' : is('organ', 5, 2.2) ? 'metal' : is('scarf', 6, 1.4) ? 'soft' : is('hothouse', 5, 1.8) ? 'grass' : z < -1.4 ? 'metal' : 'stone'; }
      return 'metal'; // fronts, towers and rungs
    },
  };
}
const fold1 = (x: number, L: number) => x - L * Math.round(x / L);
