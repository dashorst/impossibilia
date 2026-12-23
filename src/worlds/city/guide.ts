import * as THREE from 'three';
import { fold } from '../../engine/endless';
import { toward } from '../../engine/route';
import type { Walker } from '../../engine/walker';
import type { Leg } from '../../engine/world';

type V3 = THREE.Vector3;
/** One side of a terrace. a runs along it, u is its up, z leads away from its houses, o is the middle of its paving. */
interface Street { r: number; k: number; a: V3; u: V3; z: V3; o: V3; next: Hop[] }
/** A way from one street to another: over the edge they share, or up the tower that stands on both. */
interface Hop { to: Street; foot?: V3 }

/** Finds the way through the city for a scripted walker: round the edges of a terrace, up the towers from one terrace to another. */
export function guide(L: number, F: THREE.Matrix4[][], towers: { r: number; k: number; x: number }[], gap: number) {
  const axis = (M: THREE.Matrix4, i: number) => new THREE.Vector3().setFromMatrixColumn(M, i), off = (from: V3, to: V3) => fold(to, from, L).sub(from);
  const streets: Street[] = F.flatMap((row, r) => row.map((M, k) => ({ r, k, a: axis(M, 0), u: axis(M, 1), z: axis(M, 2), o: axis(M, 3), next: [] })));
  for (const s of streets) for (const t of streets) if (s.r === t.r && Math.abs(s.u.dot(t.u)) < .1) s.next.push({ to: t });
  const ends = towers.map((t) => { const s = streets[t.r * 4 + t.k], foot = s.o.clone().addScaledVector(s.a, t.x).addScaledVector(s.z, 3.75); return { s, foot, mid: foot.clone().addScaledVector(s.u, gap / 2) }; });
  for (const a of ends) for (const b of ends) if (a !== b && off(a.mid, b.mid).length() < .3) a.s.next.push({ to: b.s, foot: a.foot });

  const at = (s: Street, x: number, z: number) => s.o.clone().addScaledVector(s.a, x).addScaledVector(s.z, z);
  /** The street someone stands on, or null on a wall or a roof. */
  const under = (w: Walker) => streets.find((s) => { if (w.up.dot(s.u) < .9) return false; const d = off(s.o, w.pos); return Math.abs(d.dot(s.u)) < .5 && Math.abs(d.dot(s.z)) < 5.2; }) ?? null;
  const first = (from: Street, to: Street): Hop => { const back = new Map<Street, Hop>(), queue = [to]; while (queue.length) { const q = queue.shift()!; for (const s of streets) for (const n of s.next) if (n.to === q && s !== to && !back.has(s)) { back.set(s, n); queue.push(s); } } return back.get(from)!; };

  /** Walk to a spot on a street, from wherever the walker is. */
  const to = (r: number, k: number, x: number, z: number, near = .6): Leg => {
    const goal = streets[r * 4 + k], spot = at(goal, x, z); let here: Street | null = null, hop: Hop | null = null, climbing = false;
    return toward((g) => {
      const w = g.walker, s = under(w); if (s === goal) { const p = fold(spot, w.pos, L); return p.distanceTo(w.pos) < near ? null : p; }
      if (s && s !== here) { here = s; hop = first(s, goal); climbing = false; } if (!hop || !here) return w.pos.clone().add(w.fwd);
      if (!hop.foot && Math.abs(w.up.dot(here.a)) > .9) return w.pos.clone().addScaledVector(hop.to.u, 3); // on the side of a house, in an alley
      if (!hop.foot) return w.pos.clone().addScaledVector(here.a.clone().cross(w.up), 3 * Math.sign(here.a.clone().cross(here.u).dot(hop.to.u)));
      const base = fold(hop.foot, w.pos, L), door = base.clone().addScaledVector(here.z, -2.4); if (s && !climbing) { if (door.distanceTo(w.pos) > .6) return door; climbing = true; }
      return w.up.dot(here.u) > .5 ? base : w.pos.clone().addScaledVector(here.u, 3);
    }, 0);
  };
  return { to, under, at: (r: number, k: number, x: number, z: number) => at(streets[r * 4 + k], x, z) };
}
