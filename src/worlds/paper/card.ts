import * as THREE from 'three';
import type { Game } from '../../engine/game';
import { U } from '../../engine/uniforms';

/**
 * The sheet with forty-six metres of street in it.
 *
 * In front there is a window onto the street, at the back a gate out of its far end, and between the two lies the thickness of the
 * paper. The street is built where it is seen from the front, so the front needs no carrying across. At its far end everything is
 * moved by the depth of the street: the walker when they pass, and the camera for what is seen through the gate, which is drawn first
 * and into the same depth buffer. What stands in front of the gate then covers it by itself, and what lies behind it leaves the hole open.
 */
export const CARD = { x: -62, z: 64, w: 15, h: 13, open: 6.6, top: 12, deep: 46 };
/** The gate at the far end, and in the back of the sheet. */
export const ARCH = { half: 2.5, spring: 3.4 };
const FAR = CARD.x - CARD.deep, WALL = 4.5, ROOF = 21, /** How far from the middle somebody can walk before the houses stop them. */ ROOM = 4.2;
/** Beyond this distance the eye no longer walks along through the street but looks at the table. */
const LOOSE = [18, 26] as const;

export const cardUniforms = () => ({ uGateIn: { value: 0 }, uWay: { value: new THREE.Vector4(0, 0, 0, 0) }, uKept: { value: new THREE.Vector3() } });
type Uniforms = ReturnType<typeof cardUniforms>;

const n = (x: number) => x.toFixed(2);
/** uWay.x: 0 plain, 1 seen from the front or from inside, 2 the table beyond the gate, 3 seen from behind, 4 the street beyond the gate. uWay.y: the walker is in the street. */
export const CARD_COMMON = /* glsl */ `
uniform float uGateIn; uniform vec4 uWay; uniform vec3 uKept;
vec3 crossing(vec3 e, vec3 w, float x){ float t = (x - e.x) / (w.x - e.x); return t > 0. && t < 1. ? e + (w - e) * t : vec3(0., -9., 0.); }
bool inArch(vec2 zy){ float z = abs(zy.x - ${n(CARD.z)}); return z < ${n(ARCH.half)} && zy.y > -.5 && zy.y < ${n(ARCH.spring)} + sqrt(${n(ARCH.half ** 2)} - z * z); }
bool inFront(vec3 h){ return abs(h.z - ${n(CARD.z)}) < ${n(CARD.open)} && h.y > -.1 && h.y < ${n(CARD.top)}; }
bool viaArch(vec3 e, vec3 w, float x){ vec3 h = crossing(e, w, x); return h.y > -8. && inArch(h.zy); }
bool viaFront(vec3 e, vec3 w){ return uGateIn > .5 || (e.x > ${n(CARD.x)} && inFront(crossing(e, w, ${n(CARD.x)}))); }
`;
/** Decides for every point of every material whether it can be seen in this pass. */
export const CARD_AIR = /* glsl */ `{
  int way = int(uWay.x + .5); float gx = ${n(CARD.x)}, far = ${n(FAR)}, wn = distance(vW, uFocus);
  #ifdef STREET
    if (way == 4 ? !viaArch(uEye, vW, far) : !viaFront(uEye, vW)) discard;
  #else
    bool box = vW.x < gx && vW.x > far - 3. && abs(vW.z - ${n(CARD.z)}) < 6.6 && vW.y > .03 && vW.y < 22., me = wn < 3.4;
    #ifdef TILE
      bool street = box && distance(vW, uKept) < 2.2;   // the tile that lies in the street belongs to it
    #else
      bool street = box && uWay.y > .5 && me;   // and so does the walker who is in there. Everything else in that place is on the table, and so are they when they walk behind the sheet
    #endif
    if (way < 2) { if (street) { if (!viaFront(uEye, vW)) discard; } else if (vW.x < gx - .3 && viaFront(uEye, vW) && ((box && vW.x > far) || (way == 1 && vW.x < far && viaArch(uEye, vW, far)))) discard; }
    else if (way == 2) { if (street) discard; if (!(uWay.y < .5 && me) && (vW.x > gx - .02 || !viaArch(uEye, vW, gx))) discard; if (uEye.x > gx + ${n(CARD.deep)} && !inFront(crossing(uEye, vW, gx + ${n(CARD.deep)}))) discard; }
    else if (way == 3) { if (street) discard; if (vW.x > gx + .02 && !(uWay.y < .5 && me) && viaArch(uEye, vW, gx)) discard; }
    else { if (!street && vW.x < gx) discard; if (!(uWay.y > .5 && me) && !viaArch(uEye, vW, far)) discard; }
  #endif
}`;
/** Whatever is printed on the back of the sheet has a hole in it, and is not there for who looks out from the inside. */
export const BACK = `if (uGateIn > .5 || uEye.x > ${n(CARD.x)} || inArch(vW.zy)) discard;`;

const arch = (z: number, y: number, slack = 0) => { const d = Math.abs(z - CARD.z), r = ARCH.half + slack; return d < r && y > -.5 && y < ARCH.spring + Math.sqrt(r * r - d * d); };
const front = (z: number, y: number) => Math.abs(z - CARD.z) < CARD.open && y > -.1 && y < CARD.top;
const sheet = (z: number, y: number) => Math.abs(z - CARD.z) < CARD.w / 2 && y < CARD.h;
const inStreet = (p: THREE.Vector3) => p.x < CARD.x && p.x > FAR && Math.abs(p.z - CARD.z) < 6.5 && p.y < 21.9 && p.y > .1;

export class DeepCard {
  /** The walker is in the street. */
  inside = false;
  /** How deep they have been since they came in, from the front. */
  private span = [0, 0]; private cameBy = 0;
  /** Set on leaving, until the next visit: they went in on one side and came out on the other. */ through = false; /** They were deep in it and came out where they went in. */ been = false;
  /** Where the eye really is: in the street, and how far the picture has to be moved for it. */
  private eyeIn = false; private shift = 0; private tug = 1; private hits = new THREE.Vector3();
  private second = new THREE.PerspectiveCamera(); private first = new THREE.PerspectiveCamera();
  constructor(private u: Uniforms, private scene: THREE.Scene, private street: THREE.Object3D, kept: THREE.Vector3) { u.uKept.value.copy(kept).y += 1; }
  reset() { this.inside = this.through = this.been = false; this.eyeIn = false; this.shift = 0; this.tug = 1; }
  /** How far down the street they have come, 0 to 1. */
  get part() { return Math.min(1, (this.span[1] - this.span[0]) / (CARD.deep - 6)); }

  private enter(depth: number) { this.inside = true; this.through = this.been = false; this.span = [depth, depth]; this.cameBy = depth > 20 ? 1 : 0; }
  private leave(by: number) { this.inside = false; const deep = this.part > .7; this.through = deep && by !== this.cameBy; this.been = deep; }
  /** Keeps the walker on the right side of the paper after a step from `was`. Returns the metres that walker, camera and cloth have to be moved by. */
  step(was: THREE.Vector3, p: THREE.Vector3): number {
    const d0 = was.x - CARD.x, d1 = p.x - CARD.x, dz = Math.abs(p.z - CARD.z), over = dz - ROOM, mid = Math.sign(CARD.z - p.z);
    if (this.inside) {
      if (over > .2) p.z += mid * over;   // nobody walks inside the walls
      this.span[0] = Math.min(this.span[0], -d1); this.span[1] = Math.max(this.span[1], -d1);
      if (d1 > .05) this.leave(0); else if (p.x < FAR) { this.leave(1); return CARD.deep; }
      return 0;
    }
    if (dz > CARD.w / 2 + .25 || p.y > CARD.h) return 0;
    if (d0 >= 0 && d1 < .3) { if (dz > CARD.open - .35) p.x = CARD.x + .3; else if (over > 0) { p.z += mid * Math.min(over, .3 - d1); p.x = CARD.x + .3; } else if (d1 < 0) this.enter(0); }
    else if (d0 < 0 && d1 > -.35) { if (dz > ARCH.half - .3) p.x = CARD.x - .35; else if (d1 > 0) { this.enter(CARD.deep); return -CARD.deep; } }
    return 0;
  }

  /** Where the line from the walker to the eye passes x, as a part of the way, with the point in `hits`. */
  private meets(a: THREE.Vector3, b: THREE.Vector3, x: number) { const t = (x - a.x) / (b.x - a.x || 1e-9); if (!(t > 0 && t < 1)) return 0; this.hits.lerpVectors(a, b, t); return t; }
  /** Keeps the eye in the street with the walker, or lets it look in through one of the two openings. */
  seat(g: Game, dt: number) {
    const o = g.orbit, T = o.target.clone(), E = o.cam.position, near = 1 - THREE.MathUtils.smoothstep(o.dist, ...LOOSE), h = this.hits; let f = 1, room = 1e9; this.eyeIn = false; this.shift = 0;
    const wall = (from: number, to: number) => { for (const [a, b, m] of [[T.z - CARD.z, E.z - CARD.z, WALL], [CARD.z - T.z, CARD.z - E.z, WALL], [T.y, E.y, ROOF], [-T.y, -E.y, -.35]]) if (b > m) { const t = (m - a) / (b - a); if (t >= from && t <= to) f = Math.min(f, Math.max(.05, t)); } };
    // the eye follows a little late, but it always looks at the side that the walker is on
    if (this.inside) T.x = THREE.MathUtils.clamp(T.x, FAR + .01, CARD.x - .01); else if (Math.abs(T.x - CARD.x) < 1.5) T.x = g.walker.pos.x < CARD.x ? Math.min(T.x, CARD.x - .01) : Math.max(T.x, CARD.x + .01);
    if (this.inside) {
      const a = this.meets(T, E, CARD.x), via0 = a > 0 && front(h.z, h.y), b = this.meets(T, E, FAR), via1 = b > 0 && arch(h.z, h.y);
      wall(0, a || b || 1); if (a && !via0) f = Math.min(f, a * .98); if (b && !via1) f = Math.min(f, b * .97);
      if (o.dist > 10 && o.idle > .5) { const w = new THREE.Vector3(-1, 0, 0), k = 1 - Math.exp(-dt * 1.6); if (o.dir.x > .95) o.dir.z += .1; o.dir.lerp(w, k).setY(0).normalize(); }   // further back is out in front, looking in
    } else if (T.x < CARD.x && near > 0) { const a = this.meets(T, E, CARD.x); if (a && sheet(h.z, h.y)) { if (arch(h.z, h.y, .3)) { room = a; wall(a, 1); } else f = a * .97; } }
    else if (T.x > CARD.x && near > 0) { const a = this.meets(T, E, CARD.x); if (a && front(h.z, h.y)) { room = a; wall(a, 1); } }
    f = THREE.MathUtils.lerp(1, f, near); this.tug += (f - this.tug) * (1 - Math.exp(-dt * (f < this.tug ? 34 : 3))); if (this.tug < .995) { E.lerpVectors(T, E.clone(), Math.min(1, this.tug)); o.cam.updateMatrixWorld(); }
    // what the line from the walker to the eye has passed on the way tells where the eye is
    if (this.inside) { if (inStreet(E)) this.eyeIn = true; else if (this.meets(T, E, FAR) && arch(h.z, h.y)) this.shift = CARD.deep; }
    else if (room < 1 && near > 0 && this.tug > room) { const s = T.x < CARD.x ? -CARD.deep : 0, q = E.clone(); q.x += s; if (inStreet(q)) { this.eyeIn = true; this.shift = s; } else if (s && q.x > CARD.x) this.shift = s; }
  }
  /** Whether the walker can be seen from where the eye is. */
  get seen() { return !this.inside || this.eyeIn || this.shift !== 0 || this.open; }
  private open = false;

  draw(gl: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, g: Game) {
    const u = this.u, eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), cut = U.uCut.value.y, main = this.first, more = this.second, x = eye.x + this.shift, behind = !this.eyeIn && x < CARD.x, side = behind ? -1 : 1;
    const move = (c: THREE.PerspectiveCamera, by: number) => { c.copy(cam, false); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; c.matrixWorld.copy(cam.matrixWorld); c.matrixWorld.elements[12] += by; c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.layers.mask = cam.layers.mask; return c; };
    const pass = (c: THREE.PerspectiveCamera, way: number, inSide: boolean, shown: (o: THREE.Object3D) => boolean) => {
      U.uEye.value.setFromMatrixPosition(c.matrixWorld); u.uWay.value.set(way, this.inside ? 1 : 0, 0, 0); u.uGateIn.value = inSide ? 1 : 0;
      const was = this.scene.children.map((o) => o.visible); this.scene.children.forEach((o) => { o.visible = o.visible && shown(o); }); gl.render(this.scene, c); this.scene.children.forEach((o, i) => { o.visible = was[i]; });
    };
    // is the gate in the picture, and large enough to look through
    const frustum = new THREE.Frustum(), at = new THREE.Vector3(behind ? CARD.x : FAR, 3, CARD.z); move(main, this.shift); frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(main.projectionMatrix, main.matrixWorldInverse));
    const away = Math.abs(x - at.x), small = Math.hypot(away, eye.z - at.z, eye.y - at.y) > 130, through = behind || this.eyeIn || front(...this.ahead(x, eye, at)), on = !small && away > .01 && through && frustum.intersectsSphere(new THREE.Sphere(at, 4.5));
    this.open = !behind && !this.eyeIn && front(...this.ahead(x, eye, g.walker.pos));
    const split = this.shift !== 0;   // the walker is on the far side of the gate: nothing stands between them and the eye that could be cut open
    // from behind the whole street lies between: the snails out on the table are too far off to be seen
    if (on) { U.uCut.value.y = 0; const c = move(more, this.shift + side * CARD.deep), past = this.past(new THREE.Vector3().setFromMatrixPosition(c.matrixWorld), behind ? FAR : CARD.x); pass(c, behind ? 4 : 2, behind, (o) => o !== this.sky(o) && !past(o) && (behind ? !(o as THREE.Group).isGroup || this.inside && o === g.avatar.root : o !== this.street && !this.elsewhere(o))); }
    U.uCut.value.y = split ? 0 : cut; pass(main, behind ? on ? 3 : 0 : on ? 1 : 0, this.eyeIn, (o) => !behind || o !== this.street && !(on && this.inside && o === g.avatar.root));
    U.uCut.value.y = cut; U.uEye.value.copy(eye);
  }
  /** Where a straight look from the eye to a point passes the front of the sheet. */
  private ahead(x: number, eye: THREE.Vector3, p: THREE.Vector3): [number, number] { const t = (CARD.x - x) / (p.x - x || 1e-9); return t > 0 && t < 1 ? [eye.z + (p.z - eye.z) * t, eye.y + (p.y + 1 - eye.y) * t] : [1e9, 0]; }
  /** The sky fills what is left over, so once is enough. */
  private sky(o: THREE.Object3D) { return o.renderOrder >= 1e6 ? o : null; }
  private boxes = new Map<THREE.Object3D, boolean>();
  /** Nothing of this can be seen beyond the gate: it stands in front of the sheet. */
  private elsewhere(o: THREE.Object3D) {
    let far = this.boxes.get(o); if (far === undefined) { const m = o as THREE.InstancedMesh; far = !!m.isInstancedMesh && m.count > 1 || (!!m.isMesh && m.frustumCulled && new THREE.Box3().setFromObject(o).min.x > CARD.x); this.boxes.set(o, far); } return far;
  }
  /** Tells what an eye that looks through the gate at x cannot see, because it lies beside the opening. */
  private past(eye: THREE.Vector3, x: number) {
    const w = ARCH.half + .1, h = ARCH.spring + w, dx = Math.abs(x - eye.x) || .01, s = new THREE.Sphere(), lo = (CARD.z - w - eye.z) / dx, hi = (CARD.z + w - eye.z) / dx, top = (h - eye.y) / dx, to = Math.sign(x - eye.x);
    return (o: THREE.Object3D) => { const m = o as THREE.InstancedMesh; if (!m.isMesh || m.isInstancedMesh || !m.frustumCulled) return false; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); s.copy(m.geometry.boundingSphere!).applyMatrix4(m.matrixWorld);
      const a = (s.center.x - eye.x) * to, z = s.center.z - eye.z, y = s.center.y - eye.y, out = (d: number, k: number) => d > s.radius * Math.hypot(1, k); return a < -s.radius || out(lo * a - z, lo) || out(z - hi * a, hi) || out(y - top * a, top); };
  }
}
