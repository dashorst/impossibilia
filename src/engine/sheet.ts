import * as THREE from 'three';
import { inkMaterial, type WorldShader } from './material';
import type { Game } from './game';
import { nameOf } from '../lang';
import { ORDER, PLATES, type Tessera } from './world';

const W = 4.2, H = 2.36, RIM = .13;
/** Whoever walks away finds it where it hung, for this many seconds. After that it hangs near them again. */
const ALONE = 150;
/** It takes this long to walk into it, and this is how near to the paper that starts and how near they are at the end. */
const SINK = .95, SKIN = .5, DEEP = .06;
/** Room to walk past it, on one side at least. */
const PASS = .85, NONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** How far off it hangs, how big, and in which direction from where the walker goes, best first: in sight but beside the way, so that nobody runs into it by accident. */
const STEP = .65, AHEAD = [5.2, 3.9, 2.6], SIZES = [1, .72, .5], TURNS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 0].flatMap((i) => i % 10 ? [i, -i] : [i]).map((i) => i * Math.PI / 10);
/** A picture of every place, for the sheet that leads there and for the folio. */
export const plateOf = (i: number) => `plates/${i + 1}.jpg`;

/** For so many seconds the sheet waits for its picture. After that it hangs with a name on it, until the picture comes. */
const PATIENT = 7;
/** The name of a place in ink on paper. */
const written = (i: number) => {
  const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = 960; c.height = 540; x.fillStyle = '#e6dcc4'; x.fillRect(0, 0, 960, 540); x.strokeStyle = x.fillStyle = '#2a2320'; x.lineWidth = 3; x.strokeRect(28, 28, 904, 484);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '62px "Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif'; x.fillText(nameOf(i), 480, 270, 840); return new THREE.CanvasTexture(c);
};

const PAPER = /* glsl */ `{ vec2 q = vP.xy / vec2(${W.toFixed(2)}, ${H.toFixed(2)}) + .5; if (!gl_FrontFacing) q.x = 1. - q.x; vec2 rim = vec2(${(RIM / W).toFixed(4)}, ${(RIM / H).toFixed(4)}), in0 = (q - rim) / (1. - 2. * rim), w = fwidth(in0) + 1e-5;
  float on = min(smoothstep(0., w.x, min(in0.x, 1. - in0.x)), smoothstep(0., w.y, min(in0.y, 1. - in0.y))); vec3 pic = texture(tPlate, in0).rgb; pic *= pic;
  s.albedo = mix(vec3(.86, .79, .64), pic, on * uShown); s.emissive += s.albedo * mix(.16, .55, on * uShown) * (1. + 1.6 * uPush.w * exp(-dot(vP.xy - uPush.xy, vP.xy - uPush.xy) * .55)); s.rough = .9; s.hatch *= 1. - on;
  float tone = sat(pow(luma(pic) + 1e-4, .3) * 1.08), line = mix(tone, hatchLines(vP.y, (1. - tone) * .9, 0.), .5); if (on > .5) s.ink = mix(1., line, uShown); }`;   // on a print, and while everything turns to ink on the way to another place, the picture on it is drawn too, over a tint, for lines alone are too coarse for it

/** When a place is finished, or all but one thing in it is found, a sheet of paper unrolls in the air near the walker with a picture of the next one on it. Whoever keeps walking into it goes there: the paper gives way, and closes again behind whoever changes their mind. */
export class Sheet {
  readonly mesh: THREE.InstancedMesh; private u = { tPlate: { value: null as THREE.Texture | null }, uShown: { value: 0 }, uOpen: { value: 0 }, /** Whether it hangs between the eye and the walker. */ uHides: { value: 0 }, /** Where on the paper somebody leans, how far it gives and how much of the way in they are. */ uPush: { value: new THREE.Vector4() } };
  /** Where it hangs: the middle of its lower edge. */
  private at: { p: THREE.Vector3; up: THREE.Vector3; n: THREE.Vector3; s: number } | null = null; private to = -1; private wait = 0; private was = new THREE.Vector3(); private side = 0; private sunk = 0; private gone = 0;
  /** `lone`: who looks at the whole place from outside sees only one of the copies, and so only one sheet. */
  constructor(ws: WorldShader, private copies: THREE.Matrix4[] = [new THREE.Matrix4()], private lone = false) {
    const g = new THREE.PlaneGeometry(W, H, 28, 14), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n * 4).fill(0), 4));
    this.u.tPlate.value = new THREE.DataTexture(new Uint8Array([255, 250, 235, 255]), 1, 1); this.u.tPlate.value.needsUpdate = true;
    this.mesh = new THREE.InstancedMesh(g, inkMaterial(ws, { side: THREE.DoubleSide, grain: .5, solid: true, /* whoever stands before it looks at it: only for somebody behind it does it give way */ left: 'mix(1., stays(vW, normalize(vN), true, false, false), uHides)', uniforms: this.u, common: 'uniform sampler2D tPlate; uniform float uShown, uOpen, uHides; uniform vec4 uPush;',
      vertex: `{ float d = (${(H / 2).toFixed(2)} - p.y) / ${H.toFixed(2)}, hang = min(d, uOpen), over = max(d - uOpen, 0.) * 26.; p.y = ${(H / 2).toFixed(2)} - hang * ${H.toFixed(2)} - sin(min(over, 9.)) * .09; p.z += (1. - cos(min(over, 9.))) * .09 + sin(p.x * 1.1 + uTime * .9) * .07 * (.3 + hang) + sin(uTime * .53 + hang * 2.) * .1 * hang; p.z += uPush.z * exp(-dot((p.xy - uPush.xy) * vec2(1., .55), (p.xy - uPush.xy) * vec2(1., .55)) * 1.5); }`, surface: PAPER }), copies.length);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** Where it leads from place i: the next unfinished plate, then the place behind the last one, and after that nowhere. */
  static next(g: Game) { if (g.index >= PLATES) return -1; const at = ORDER.indexOf(g.index); for (let d = 1; d < PLATES; d++) { const i = ORDER[(at + d) % PLATES]; if (!g.done(i)) return i; } return g.open(PLATES) && !g.save.found.coda ? PLATES : -1; }
  /** Hang it out as soon as there is room. */
  call(seconds: number) { if (this.at) return; this.wait = seconds; this.to = -2; }
  /** Takes it down and hangs it near the walker again, for whoever has gone somewhere else at once. Does nothing where none has been called for yet. */
  bring() { if (this.at) { this.at = null; this.mesh.visible = false; this.hung = 0; this.to = -2; } if (this.to === -2) this.wait = Math.min(this.wait, .4); }
  /** Whose picture is on the paper, whose name, and who is being fetched. A line that drops for a moment must not leave the paper empty: it is asked for again until it is there. */
  private drawn = -1; private named = -1; private busy = -1; private tries = 0; private again = 0; private late = 0;
  private put(t: THREE.Texture) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; this.u.tPlate.value?.dispose(); this.u.tPlate.value = t; this.u.uShown.value = 0; }
  private fetch(to: number, dt: number) {
    if (to < 0 || this.drawn === to || this.busy === to) return; if (this.at && this.named !== to) { this.named = to; this.put(written(to)); } if ((this.again -= dt) > 0) return; this.busy = to;
    new THREE.TextureLoader().load(plateOf(to) + (this.tries ? `?${this.tries}` : ''), (t) => { if (this.busy !== to) { t.dispose(); return; } this.busy = this.named = -1; this.tries = this.late = 0; this.drawn = to; this.put(t); }, undefined, () => { if (this.busy !== to) return; this.busy = -1; this.again = Math.min(10, 1.5 * ++this.tries); });
  }
  /** From the nearest sheet to the walker, and which of the sheets that is. */
  private nearest(g: Game) { const a = this.at!; return this.copies.map((C) => ({ C, v: g.walker.pos.clone().applyMatrix4(C.clone().invert()).sub(a.p) })).reduce((x, y) => x.v.lengthSq() < y.v.lengthSq() ? x : y); }
  near(g: Game) { return this.nearest(g).v; }
  /** From the walker to the nearest one. */
  way(g: Game) { const { v, C } = this.nearest(g), l = v.length(); return v.negate().transformDirection(C).multiplyScalar(l); }
  get shown() { return this.at !== null; }
  /** For how many seconds it has hung here, all together. */
  hung = 0;

  update(g: Game, dt: number) {
    const k = g.walker, slides = g.world.slides?.(g) ?? false;
    if (this.at && slides) this.at.p.add(k.pos).sub(this.was).addScaledVector(k.vel, -dt);
    this.was.copy(k.pos);
    if (this.to === -1) return; this.fetch(this.at ? this.to : Sheet.next(g), dt);
    if (!this.at) {
      if ((this.wait -= dt) > 0) return; this.wait = 1.2; const to = Sheet.next(g); if (to < 0) { this.to = -1; return; } if (this.drawn !== to && (this.late += 1.2) < PATIENT) return;
      const p = this.room(g, slides); if (!p) return; this.to = to;
      this.at = p; this.side = this.sunk = this.gone = 0; this.u.uPush.value.set(0, 0, 0, 0); this.u.uOpen.value = 0; this.mesh.visible = true; g.emit('chime', { note: 4, far: true }); g.emit('sheet', { index: to });
    }
    this.hung += dt; const a = this.at, { v: near, C: own } = this.nearest(g);
    const away = near.length() > 30 * a.s; this.gone = away ? this.gone + dt : 0; this.u.uOpen.value += ((away || g.leaving ? 0 : 1) - this.u.uOpen.value) * (1 - Math.exp(-dt * 2.2)); if (this.drawn === this.to || this.named === this.to) this.u.uShown.value = Math.min(1, this.u.uShown.value + dt * .5);
    if (this.gone > ALONE) { this.at = null; this.mesh.visible = false; this.wait = 0; return; }
    const x = new THREE.Vector3().crossVectors(a.up, a.n), m = new THREE.Matrix4().makeBasis(x.clone().multiplyScalar(a.s), a.up.clone().multiplyScalar(a.s), a.n.clone().multiplyScalar(a.s)).setPosition(a.p.clone().addScaledVector(a.up, (H / 2 + .25 + Math.sin(g.time * .8) * .04) * a.s));
    const whole = this.lone && g.orbit.overview > .02; this.copies.forEach((C, i) => this.mesh.setMatrixAt(i, whole && C !== own ? NONE : m.clone().premultiply(C))); this.mesh.instanceMatrix.needsUpdate = true;
    const eye = g.orbit.cam.position.clone().applyMatrix4(own.clone().invert()).sub(a.p); this.u.uHides.value += ((eye.dot(a.n) * near.dot(a.n) < 0 ? 1 : 0) - this.u.uHides.value) * (1 - Math.exp(-dt * 7));
    // into it: the paper gives way to whoever keeps walking, and pushes back whoever stops
    const h = near.dot(a.up), across = near.dot(x), d = near.dot(a.n); if (!this.side) this.side = Math.sign(d) || 1;
    const on = this.u.uOpen.value > .8 && Math.abs(across) < (W / 2 + .1) * a.s && Math.abs(h) < 2 * a.s, n = a.n.clone().transformDirection(own), v = k.vel.dot(n) * -this.side, gap = d * this.side, hold = SKIN + (DEEP - SKIN) * this.sunk;
    if (on && gap < (hold + .06) * a.s && gap > -a.s && v > .6 * k.vel.length() && v > .4 * a.s) this.sunk = Math.min(1, this.sunk + dt / SINK); else this.sunk = Math.max(0, this.sunk - dt * 2.4);
    const give = Math.max(0, SKIN - (SKIN + (DEEP - SKIN) * this.sunk)); this.u.uPush.value.set(across / a.s, (h + 1) / a.s - H / 2 - .25, -this.side * (give + (this.sunk ? .12 : 0)), this.sunk);
    if (on && gap > -a.s && gap < hold * a.s) { const back = (hold * a.s - gap) * this.side; if (slides) a.p.addScaledVector(a.n, -back); else k.pos.addScaledVector(n, back); } else this.side = Math.sign(d) || 1;
    if (this.sunk >= 1 && !g.leaving) g.go(this.to);
  }
  /** An open spot a few steps off that can be walked to, preferably one that is in the picture. Where there is no room for the whole sheet, a smaller one will do. */
  private room(g: Game, slides: boolean) {
    const k = g.walker, s = k.scale, up = k.up, col = g.world.collider, down = up.clone().negate(); if (!k.grounded || k.body || g.leaving || g.orbit.overview > .3) return null;
    const need = g.finished(g.world.key) ? 1 : 2;   // whoever is still looking for the last wonder gets by on either side
    const over = (p: THREE.Vector3, h: number) => p.clone().addScaledVector(up, h * s);
    const seen = (p: THREE.Vector3, z: number) => g.sees(over(p, (H / 2 + .3) * z), .85, .4 * s);
    if (slides) { for (const sight of [true, false]) for (const far of AHEAD) for (const t of TURNS) { const d = k.fwd.clone().applyAxisAngle(up, t), p = k.pos.clone().addScaledVector(d, far * s); if (!sight || seen(p, 1)) return { p, up: up.clone(), n: d.negate(), s }; } return null; }
    // walks out in every direction over whatever floor there is, stairs too, and keeps the places it came to
    const spots: { p: THREE.Vector3; d: THREE.Vector3; side: THREE.Vector3; far: number }[] = [], foot = (p: THREE.Vector3) => { const h = col.cast(over(p, 1), down, 1.9 * s); return h && !h.body && h.n.dot(up) > .8 ? h.p : null; };
    for (const t of TURNS) { const d = k.fwd.clone().applyAxisAngle(up, t), side = new THREE.Vector3().crossVectors(up, d); let q: THREE.Vector3 | null = k.pos.clone();
      for (let i = 1; i <= AHEAD[0] / STEP + .01 && q; i++) { const from: THREE.Vector3 = q, to = from.clone().addScaledVector(d, STEP * s), walls = [-.3, .3].some((x) => [.6, 1.2].some((h) => col.cast(over(from, h).addScaledVector(side, x * s), d, STEP * 1.6 * s))); q = walls ? null : foot(to); const far = AHEAD.find((f) => Math.abs(f - i * STEP) < .01); if (q && far) spots.push({ p: q, d, side, far }); } }
    spots.sort((x, y) => y.far - x.far);
    for (const sight of [true, false]) for (const z of SIZES) for (const { p, d, side } of spots) {
      const w = W * z * s; if (sight && !seen(p, z)) continue; if ([-.42, .42].some((x) => !foot(p.clone().addScaledVector(side, x * w)))) continue;
      if ([-1, 1].some((x) => [.6, 1.6].some((h) => col.cast(over(p, h * z), side.clone().multiplyScalar(x), w * .5))) || col.cast(over(p, .3), up, (H * z + .4) * s)) continue;
      if ([-1, 1].filter((x) => { const past = side.clone().multiplyScalar(x); return foot(p.clone().addScaledVector(past, w * .5 + PASS * .6 * s)) && ![.6, 1.4].some((h) => col.cast(over(p, h), past, w * .5 + PASS * s)); }).length < need) continue;   // nobody has to go in who wants to go by
      if (g.world.tesserae.some((q: Tessera) => q.p.distanceTo(p) < 1.5 * s)) continue; return { p, up: up.clone(), n: d.clone().negate(), s: s * z };
    }
    return null;
  }
}
