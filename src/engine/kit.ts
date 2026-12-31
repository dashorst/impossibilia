import { seat } from './seat';
import * as THREE from 'three';
import { Geo, arc } from './geo';
import { rng } from './noise';

/** Architectural pieces shared by the worlds. Every piece stands on y = 0 at the current matrix of the Geo. */

export interface ArchOpts { w: number; h: number; d: number; pier?: number; spring?: number; pointed?: number; trim?: THREE.ColorRepresentation; collide?: boolean }

/** One bay: a wall of width w and height h pierced by an arch, with a raised archivolt and imposts. */
export function archBay(g: Geo, o: ArchOpts) {
  const pier = o.pier ?? o.w * .16, r = (o.w - pier * 2) / 2, spring = o.spring ?? o.h * .5, hw = o.w / 2;
  const top = o.pointed ? [...arc(r * o.pointed, spring, r * (1 + o.pointed), Math.PI, Math.PI - Math.acos(o.pointed / (1 + o.pointed)), 7), ...arc(-r * o.pointed, spring, r * (1 + o.pointed), Math.acos(o.pointed / (1 + o.pointed)), 0, 7).slice(1)] : arc(0, spring, r, Math.PI, 0, 14);
  g.extrude([[-hw, 0], [-r, 0], ...top, [r, 0], [hw, 0], [hw, o.h], [-hw, o.h]], o.d, { collide: false });
  if (o.collide !== false) { g.hull(pier, o.h, o.d, -hw + pier / 2); g.hull(pier, o.h, o.d, hw - pier / 2); g.hull(o.w, o.h - spring - r, o.d, 0, spring + r); }
  const tw = Math.min(.16, r * .14);
  const outer = top.map(([x, y]) => { const dx = x, dy = y - spring, l = Math.hypot(dx, dy) || 1; return [x + dx / l * tw * 1.6, y + dy / l * tw * 1.6] as [number, number]; });
  g.with({ color: o.trim ?? '#e8dcc4', collide: false }, () => {
    g.extrude([...top, ...outer.reverse()], o.d + .1, { collide: false });
    for (const s of [-1, 1]) g.box(pier + .08, .12, o.d + .14, s * (hw - pier / 2), spring - .12, 0, .03, false);
  });
}

export function column(g: Geo, h: number, r = .22, o: { seg?: number; capital?: THREE.ColorRepresentation; twist?: boolean } = {}) {
  const seg = o.seg ?? 16;
  g.with({ collide: false, color: o.capital ?? '#e8dcc4' }, () => {
    g.box(r * 3, .12, r * 3, 0, 0, 0, .03, false);
    g.lathe([[r * 1.45, .12], [r * 1.5, .17], [r * 1.45, .22], [r * 1.2, .25], [r * 1.28, .3], [r * 1.1, .34]], seg);
    const y = h - .42;
    g.lathe([[r * .92, y], [r * 1.05, y + .03], [r * .95, y + .06], [r * 1.05, y + .14], [r * 1.5, y + .28], [r * 1.55, y + .3]], seg);
    g.box(r * 3.3, .12, r * 3.3, 0, h - .12, 0, .03, false);
  });
  g.with({ collide: false }, () => g.lathe([[r * 1.08, .34], [r * 1.06, h * .33], [r * .92, h - .4]], seg));
  g.hullCyl(r * 1.15, h, 0, 6);
}

/** Straight flight climbing toward +z. Origin at the bottom front edge. */
export function flight(g: Geo, n: number, w: number, rise: number, run: number, o: { solid?: boolean; nosing?: THREE.ColorRepresentation } = {}) {
  for (let i = 0; i < n; i++) {
    const y = i * rise, z = i * run;
    g.box(w, o.solid ? y + rise : rise * 1.9, run + .02, 0, o.solid ? 0 : y - rise * .9, z + run / 2, .025, false);
    g.with({ color: o.nosing ?? '#efe3cb', collide: false }, () => g.box(w + .05, .06, run + .05, 0, y + rise - .06, z + run / 2 - .02, .02, false));
  }
  const H = n * rise, L = n * run, hw = w / 2;
  g.hullQuad([-hw, rise * .2, -run * .35], [-hw, H, L - run * .6], [hw, H, L - run * .6], [hw, rise * .2, -run * .35]);
  g.hullQuad([-hw, H, L - run * .6], [-hw, H, L], [hw, H, L], [hw, H, L - run * .6]);
  g.hullQuad([-hw, 0, 0], [-hw, H, L], [-hw, 0, L], [-hw, 0, 0]); g.hullQuad([hw, 0, 0], [hw, 0, L], [hw, H, L], [hw, 0, 0]);
}

export function baluster(g: Geo, h = .72) {
  g.with({ collide: false }, () => g.lathe([[.055, 0], [.04, .1], [.075, .26], [.03, .5], [.052, .58], [.055, h]], 7));
}
/** Balustrade along +x, centred. */
export function railing(g: Geo, len: number, o: { h?: number; step?: number; posts?: boolean } = {}) {
  const h = o.h ?? .95, n = Math.max(1, Math.round(len / (o.step ?? .34)));
  g.box(len, .1, .22, 0, 0, 0, .03, false); g.box(len + .04, .11, .26, 0, h - .11, 0, .035, false);
  for (let i = 0; i < n; i++) g.at((i + .5) / n * len - len / 2, .1, 0, () => baluster(g, h - .21));
  if (o.posts !== false) for (const s of [-1, 1]) { g.box(.3, h + .08, .3, s * len / 2, 0, 0, .04, false); g.sphere(.14, s * len / 2, h + .2, 0, 10); }
  g.hull(len, h + .4, .2);
}

export function dome(g: Geo, r: number, o: { ribs?: number; color?: THREE.ColorRepresentation; rib?: THREE.ColorRepresentation; k?: number; finial?: THREE.ColorRepresentation } = {}) {
  const k = o.k ?? 1.12, pr: [number, number][] = Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r * k]; });
  g.with({ color: o.color ?? '#6f8f8a', rough: .55 }, () => g.lathe(pr, 40));
  const n = o.ribs ?? 12;
  g.with({ color: o.rib ?? '#d9b36a', rough: .4, collide: false }, () => {
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.tube(pr.map(([x, y]) => new THREE.Vector3(Math.cos(a) * x * 1.005, y * 1.005, Math.sin(a) * x * 1.005)), .035 + r * .008, 5); }
    g.at(0, r * k, 0, () => g.lathe([[r * .12, -.05], [r * .12, .1], [r * .05, .2], [r * .09, .42], [r * .03, .6], [.015, 1.1], [0, 1.12]], 12));
  });
}

export function cornice(g: Geo, w: number, d: number, y: number, s = 1, color: THREE.ColorRepresentation = '#efe3cb') {
  g.with({ color, collide: false }, () => { g.box(w + .1 * s, .1 * s, d + .1 * s, 0, y, 0, .02, false); g.box(w + .24 * s, .12 * s, d + .24 * s, 0, y + .1 * s, 0, .03, false); g.box(w + .4 * s, .1 * s, d + .4 * s, 0, y + .22 * s, 0, .03, false); });
}

/** Recessed window with a warm pane. Faces +z, sits on the wall plane z = 0. */
export function windowBay(g: Geo, w: number, h: number, o: { glow?: number; pane?: THREE.ColorRepresentation; frame?: THREE.ColorRepresentation; arched?: boolean; shutters?: THREE.ColorRepresentation } = {}) {
  const hw = w / 2, sp = h - hw, out: [number, number][] = o.arched === false ? [[-hw, 0], [hw, 0], [hw, h], [-hw, h]] : [[-hw, 0], [hw, 0], ...arc(0, sp, hw, 0, Math.PI, 10)];
  const f = .1, big: [number, number][] = o.arched === false ? [[-hw - f, -f], [hw + f, -f], [hw + f, h + f], [-hw - f, h + f]] : [[-hw - f, -f], [hw + f, -f], ...arc(0, sp, hw + f, 0, Math.PI, 10)];
  g.with({ collide: false }, () => {
    g.with({ color: o.pane ?? '#2b3340', glow: o.glow ?? 0, rough: .18, vary: .2 }, () => g.extrude(out, .06));
    g.with({ color: o.frame ?? '#efe3cb' }, () => { g.at(0, 0, .04, () => g.extrude(big, .14, { holes: [out] })); g.box(w + .36, .09, .26, 0, -.18, .08, .02, false); g.box(.045, h - .05, .05, 0, 0, .05, .01, false); g.box(w, .045, .05, 0, h * .5, .05, .01, false); });
    if (o.shutters) g.with({ color: o.shutters }, () => { for (const s of [-1, 1]) g.box(hw * .95, sp + hw * .3, .05, s * (hw * 1.5 + f), 0, .07, .015, false); });
  });
}

export function lantern(g: Geo, o: { post?: number; color?: THREE.ColorRepresentation; glow?: number; metal?: THREE.ColorRepresentation; s?: number } = {}) {
  const s = o.s ?? 1, y = o.post ?? 0;
  g.with({ color: o.metal ?? '#2d2a2e', rough: .5, collide: false }, () => {
    if (y) g.lathe([[.12, 0], [.12, .08], [.06, .16], [.035, .3], [.03, y - .1], [.06, y - .04], [.03, y]], 8);
    g.at(0, y, 0, () => { g.box(.2 * s, .03 * s, .2 * s, 0, 0, 0, .008, false); g.lathe([[.17 * s, .34 * s], [.12 * s, .42 * s], [.03 * s, .5 * s], [.02 * s, .58 * s], [0, .58 * s]], 4); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.box(.015 * s, .32 * s, .015 * s, a * .09 * s, .03 * s, b * .09 * s, .003, false); });
  });
  g.with({ color: o.color ?? '#ffb45a', glow: o.glow ?? 9, vary: 0, collide: false }, () => g.at(0, y, 0, () => g.lathe([[0, .05 * s], [.055 * s, .07 * s], [.075 * s, .18 * s], [.05 * s, .29 * s], [0, .31 * s]], 8)));
  if (y) g.hullCyl(.1, y, 0, 5);
}

export interface TreeOpts { /** Moves a point of a bough out of the way of something, seen from the foot of the tree. */ around?: (p: THREE.Vector3) => void; h?: number; r?: number; seed?: number; bark?: THREE.ColorRepresentation; leaf?: THREE.ColorRepresentation[]; density?: number; spread?: number; leafSize?: number; gnarl?: number; droop?: number; depth?: number; /** Two-triangle leaves and no twigs, for trees that stand in numbers. */ lite?: boolean; /** One bough goes on upwards from the trunk to this height, as thick at its foot as `r`. */ leader?: { top: number; r: number } }
/** Branching tree. Wood goes to `wood`, leaf clusters go to `leaves` (use a double-sided, translucent material). Gives back the middle of the trunk and its leader, upwards. */
export function tree(wood: Geo, leaves: Geo, o: TreeOpts = {}): THREE.Vector3[] {
  const R = rng(o.seed ?? 5), H = o.h ?? 6, spread = o.spread ?? .62, gn = o.gnarl ?? .28, maxD = o.depth ?? 4, stem: THREE.Vector3[] = [], tips: { p: THREE.Vector3; d: THREE.Vector3 }[] = [];
  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, r: number, k: number) => {
    const n = 5, pts = [p.clone()], q = p.clone(), dir = d.clone();
    for (let i = 0; i < n; i++) { dir.add(new THREE.Vector3(R() - .5, (R() - .42) * .8 - (o.droop ?? 0) * k * .16, R() - .5).multiplyScalar(gn)).normalize(); q.addScaledVector(dir, len / n); o.around?.(q); pts.push(q.clone()); if (k >= maxD - 1 && i > 1) tips.push({ p: q.clone(), d: dir.clone() }); }
    const r1 = r * .62; if (!o.lite || k < maxD) wood.tube(o.lite && k ? [pts[0], pts[2], pts[n]] : pts, (t) => r + (r1 - r) * t + (k === 0 ? r * .75 * Math.pow(1 - t, 5) : 0), o.lite ? (k ? 4 : 7) : k < 2 ? 10 : 6);
    if (!k) { stem.push(...pts); if (o.leader) { const { top, r: thick } = o.leader, L = [q.clone()], m = 9; for (let i = 1; i <= m; i++) { const t = i / m; L.push(new THREE.Vector3(q.x * (1 - t) + Math.sin(t * 5.5) * .22 * t, q.y + (top - q.y) * t, q.z * (1 - t) + Math.cos(t * 4.3 + 1) * .2 * t)); } wood.tube(L, (t) => thick * (1 - .38 * t), 10); stem.push(...L.slice(1)); } }
    if (k >= maxD) { tips.push({ p: q, d: dir }); return; }
    const c = k === 0 ? 4 : R() < .5 ? 3 : 2, a0 = R() * 6.28;
    for (let i = 0; i < c; i++) { const a = a0 + i / c * 6.283 + R() * .6, s = spread * (.75 + R() * .5); const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); const nd = dir.clone().multiplyScalar(Math.cos(s)).addScaledVector(side, Math.sin(s)).normalize(); grow(q, nd, len * (.62 + R() * .2), r1 * (.62 + R() * .16), k + 1); }
  };
  wood.with({ color: o.bark ?? '#5b4636', rough: .95, flex: 1e-4, collide: false, vary: .04 }, () => { grow(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), H * .34, o.r ?? H * .045, 0);
    if (o.leader) for (let i = 0; i < 11; i++) { const p = stem[Math.min(stem.length - 1, stem.length - 6 + Math.floor(i / 2))], a = i * 2.4; grow(p.clone(), new THREE.Vector3(Math.cos(a), .75, Math.sin(a)).normalize(), 1.25, .07, maxD); } });
  wood.hullCyl((o.r ?? H * .045) * 1.5, H * .4, 0, 7);
  const pal = o.leaf ?? ['#7a8f45', '#93a24d', '#5f7a3c'], ls = o.leafSize ?? .34, per = Math.round((o.density ?? 1) * 9), cc = new THREE.Vector3(); tips.forEach((t) => cc.add(t.p)); cc.multiplyScalar(1 / Math.max(1, tips.length));
  for (const t of tips) for (let i = 0; i < per; i++) (o.lite ? leafFold : leafCard)(leaves, R, t.p.clone().add(new THREE.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(ls * 4.2)), cc, ls * (.7 + R() * .7), R.pick(pal));
  return stem;
}
/** Pointed oval leaf made of 4 triangles; its normal leans away from the crown centre so the crown shades as a volume. */
export function leafCard(g: Geo, R: () => number, p: THREE.Vector3, centre: THREE.Vector3, s: number, color: THREE.ColorRepresentation, flex = 1) {
  const out = p.clone().sub(centre).normalize(), a = new THREE.Vector3(R() - .5, R() - .5, R() - .5).normalize(), b = new THREE.Vector3().crossVectors(a, new THREE.Vector3(R() - .5, R() - .5, R() - .5)).normalize(), n = new THREE.Vector3().crossVectors(a, b).multiplyScalar(.35).add(out).normalize();
  // a midrib of five points with a curved blade either side: reads as a leaf at arm's length, costs 12 triangles
  const P: number[] = [], N: number[] = [], I: number[] = [], prof = [0, .26, .34, .22, 0], curl = .1 + R() * .16;
  const put = (u: number, v: number, k: number, tilt: number) => { P.push(p.x + a.x * u + b.x * v + n.x * k, p.y + a.y * u + b.y * v + n.y * k, p.z + a.z * u + b.z * v + n.z * k); const m = n.clone().addScaledVector(b, tilt).normalize(); N.push(m.x, m.y, m.z); };
  prof.forEach((h, i) => { const t = i / 4, u = (t - .5) * s, k = -s * curl * (2 * t - 1) ** 2; put(u, 0, k, 0); put(u, h * s, k + h * s * .28, -.45); put(u, -h * s, k + h * s * .28, .45); });
  for (let i = 0; i < 4; i++) { const q = i * 3, r = q + 3; I.push(q, r, q + 1, q + 1, r, r + 1, q, q + 2, r, q + 2, r + 2, r); }
  g.with({ color, rough: .7, flex, vary: .16, collide: false }, () => g.mesh(P, N, I));
}

/** The cheapest leaf that still catches light on two sides: one sheet folded along its midrib. */
export function leafFold(g: Geo, R: () => number, p: THREE.Vector3, centre: THREE.Vector3, s: number, color: THREE.ColorRepresentation, flex = 1) {
  const out = p.clone().sub(centre).normalize(), a = new THREE.Vector3(R() - .5, R() - .5, R() - .5).normalize(), b = new THREE.Vector3().crossVectors(a, new THREE.Vector3(R() - .5, R() - .5, R() - .5)).normalize(), n = new THREE.Vector3().crossVectors(a, b), m = n.clone().multiplyScalar(.35).add(out).normalize(), P: number[] = [], N: number[] = [];
  for (const [u, v, k, t] of [[-.55, 0, 0, 0], [.55, 0, 0, 0], [-.04, .36, .13, -.5], [-.04, -.36, .13, .5]]) { P.push(p.x + (a.x * u + b.x * v + n.x * k) * s, p.y + (a.y * u + b.y * v + n.y * k) * s, p.z + (a.z * u + b.z * v + n.z * k) * s); const q = m.clone().addScaledVector(b, t).normalize(); N.push(q.x, q.y, q.z); }
  g.with({ color, rough: .7, flex, vary: .16, collide: false }, () => g.mesh(P, N, [0, 1, 2, 0, 3, 1]));
}

export function cypress(g: Geo, h = 5, color: THREE.ColorRepresentation = '#3f5a3a', seed = 1) {
  const R = rng(seed), pr: [number, number][] = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pr.push([Math.max(0, h * .11 * Math.pow(Math.sin(Math.PI * Math.min(1, t * .92 + .08)), .7) * (1 - t * .35) * (.9 + R() * .22)), h * .06 + t * h * .94]); } pr[0][0] = .05; pr[14][0] = 0;
  g.with({ color, rough: .95, flex: .35, vary: .14, collide: false }, () => g.lathe(pr, 12, { flute: .22, flex: true }));
  g.with({ color: '#5b4636', collide: false }, () => g.cyl(.07, h * .1)); g.hullCyl(h * .06, h * .5, 0, 5);
}

export function pot(g: Geo, r = .3, color: THREE.ColorRepresentation = '#b8674a') {
  g.with({ color }, () => g.lathe([[r * .55, 0], [r * .62, .04], [r * .95, r * 1.1], [r * .98, r * 1.35], [r * 1.12, r * 1.4], [r * 1.12, r * 1.6], [r * .95, r * 1.6], [r * .9, r * 1.4], [0, r * 1.38]], 16));
}
export function bench(g: Geo, w = 1.6) { seat(g, w, .52, .5); g.box(w, .1, .5, 0, .42, 0, .03); for (const s of [-1, 1]) g.box(.18, .42, .42, s * (w / 2 - .25), 0, 0, .03, false); }

export function rock(g: Geo, r: number, seed = 1, sy = .8, detail = 3) {
  const ico = new THREE.IcosahedronGeometry(r, detail), a = ico.attributes.position, R = rng(seed), k = Array.from({ length: 9 }, () => new THREE.Vector4(R() - .5, R() - .5, R() - .5, .55 + R() * .35)); k.forEach((q) => { const l = Math.hypot(q.x, q.y, q.z); q.x /= l; q.y /= l; q.z /= l; });
  const v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); let d = 1; for (const q of k) { const h = (v.x * q.x + v.y * q.y + v.z * q.z) / r; if (h > q.w) d = Math.min(d, q.w / h); } v.multiplyScalar(d); a.setXYZ(i, v.x, v.y * sy, v.z); }
  ico.computeVertexNormals(); g.buffer(ico);
}
