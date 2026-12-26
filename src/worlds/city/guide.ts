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
  /** The street someone stands on, back walls included, or null on a front or a tower. */
  const under = (w: Walker) => streets.find((s) => { if (w.up.dot(s.u) < .9) return false; const d = off(s.o, w.pos); const z = d.dot(s.z); return Math.abs(d.dot(s.u)) < .5 && z > -5.2 && z < 13.7; }) ?? null;
  const paths = (to: Street) => { const back = new Map<Street, Hop & { left: number }>(), queue = [to]; while (queue.length) { const q = queue.shift()!; for (const s of streets) for (const n of s.next) if (n.to === q && s !== to && !back.has(s)) { back.set(s, { ...n, left: (back.get(q)?.left ?? 0) + 1 }); queue.push(s); } } return back; }, first = (from: Street, to: Street): Hop => paths(to).get(from)!;
  /** Down the tower someone hangs on, at the end that is nearer to where they are going. */
  const down = (w: Walker, to: Street) => { const back = paths(to), left = (s: Street) => s === to ? 0 : back.get(s)!.left, on = ends.filter((e) => { const d = off(e.mid, w.pos); return Math.abs(d.dot(e.s.a)) < 1.6 && Math.abs(d.dot(e.s.z)) < 1.6 && Math.abs(d.dot(e.s.u)) < gap / 2 + .1; }).sort((a, b) => left(a.s) - left(b.s))[0]; return on ? on.s.u.clone().negate() : null; };

  /** From a roof or a front down to the street before it: over the edge, and down. */
  const descend = (w: Walker) => { const on = streets.map((s) => { const d = off(s.o, w.pos); return { s, h: d.dot(s.u), z: d.dot(s.z) }; }).filter(({ h, z }) => h > -1 && h < 10 && z > -5.2 && z < 13.7).sort((a, b) => a.h - b.h)[0]?.s; return on ? w.up.dot(on.u) > .5 ? on.z.clone() : on.u.clone().negate() : w.fwd.clone(); };

  /** The next step towards p along a street, past the near side of the tower that stands on it. */
  const past = (s: Street, from: V3, p: V3) => { const d = p.clone().sub(from), x1 = d.dot(s.a), z0 = off(s.o, from).dot(s.z), z1 = z0 + d.dot(s.z); for (const e of ends) if (e.s === s) { const x = off(from, e.foot).dot(s.a), at = z0 + (z1 - z0) * x / (x1 || 1), dir = Math.sign(x1); if (x * dir > -1.7 && x * dir < x1 * dir + 1.4 && (at > 2 || z0 > 2) && Math.abs(x1) > .5) return from.clone().addScaledVector(s.a, x * dir > 1.8 ? x - 1.7 * dir : 1.5 * dir).addScaledVector(s.z, 1.7 - z0); } return p; };
  /** Walk to a spot on a street, from wherever the walker is. */
  const to = (r: number, k: number, x: number, z: number, near = .6): Leg => {
    const goal = streets[r * 4 + k], spot = at(goal, x, z); let here: Street | null = null, hop: Hop | null = null, climbing = false, home = false;
    return toward((g) => {
      const w = g.walker, s = under(w); if (s === goal) { home = true; const p = fold(spot, w.pos, L); return p.distanceTo(w.pos) < near ? null : past(goal, w.pos, p); }
      if (!s && home && off(goal.o, w.pos).dot(goal.u) < 4 && w.up.dot(goal.u) < .5) return w.pos.clone().addScaledVector(goal.u, -3); if (!s && home) return fold(spot, w.pos, L); if (s) home = false; // walked up something that stands in the way
      if (s && s !== here) { here = s; hop = first(s, goal); climbing = false; } if (!hop || !here) return w.pos.clone().add((down(w, goal) ?? descend(w)).multiplyScalar(3));
      if (!hop.foot && Math.abs(w.up.dot(here.a)) > .9) return w.pos.clone().addScaledVector(hop.to.u, 3); // on the side of a house, in an alley
      if (!hop.foot) for (const e of ends) if (e.s === here) { // a tower between them and the edge: beside it and past, or they would be up it again
        const d = off(e.foot, w.pos), x = d.dot(here.a), y = d.dot(hop.to.u); if (s && Math.abs(x) < 1.7 && y < 0 && y > -4) return w.pos.clone().addScaledVector(here.a, x < 0 ? -3 : 3);
        if (!s && Math.abs(x) < 1.6 && Math.abs(y) < 1.6 && w.up.dot(hop.to.u) < -.5) return w.pos.clone().addScaledVector(here.u, -3); }
      if (!hop.foot) return w.pos.clone().addScaledVector(here.a.clone().cross(w.up), 3 * Math.sign(here.a.clone().cross(here.u).dot(hop.to.u)));
      const base = fold(hop.foot, w.pos, L), door = base.clone().addScaledVector(here.z, -2.4); if (s && !climbing) { if (door.distanceTo(w.pos) > .6) return past(here, w.pos, door); climbing = true; }
      { const d = off(hop.foot, w.pos); if (!s && (Math.abs(d.dot(here.a)) > 1.9 || Math.abs(d.dot(here.z)) > 1.9)) { climbing = false; return w.up.dot(here.u) > .5 ? door : w.pos.clone().addScaledVector(here.u, -3); } }   // on a front or a roof instead of on the tower: back down to the street
      return w.up.dot(here.u) > .5 ? base : w.pos.clone().addScaledVector(here.u, 3);
    }, 0);
  };
  /** Which street a point lies on, and where along and across it. Null for what hangs on a wall or drives about. */
  const spot = (p: V3) => { for (const s of streets) { const d = off(s.o, p), z = d.dot(s.z); if (Math.abs(d.dot(s.u)) < .6 && z > -5.2 && z < 13.7) return { r: s.r, k: s.k, x: d.dot(s.a), z }; } return null; };
  /** How many times one has to change streets between two of them. */
  const hops = (from: Street, r: number, k: number) => from === streets[r * 4 + k] ? 0 : first(from, streets[r * 4 + k]) ? paths(streets[r * 4 + k]).get(from)!.left : 9;
  return { to, under, spot, hops, at: (r: number, k: number, x: number, z: number) => at(streets[r * 4 + k], x, z) };
}
