import * as THREE from 'three';
import { arc } from '../../engine/geo';
import type { Avatar } from '../../engine/avatar';
import type { Game } from '../../engine/game';
import { inkMaterial, type InkMaterial, type InkOptions, type WorldShader } from '../../engine/material';
import { CREAM, INK, Ink, pagePrint, RED, solidPrint, ST, type PrintUniforms } from './print';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);

/**
 * The walker as a drawing: black cloak, white hat, red tape, and a contour where the solid would have turned away. The hat is one folded sheet without anything that turns away, so white on white
 * it would be gone altogether in a print. With `line` this is what stands a little wider behind it, and is the line round it. Both are one program, so that no place takes longer to load.
 */
const figureInk = (ws: WorldShader, line = false): InkMaterial => inkMaterial(ws, {
  side: THREE.DoubleSide, grain: 0, hatch: 0, solid: true, uniforms: { uLine: { value: +line } },
  common: 'uniform vec3 uPgN, uPgY; uniform float uSq, uDark, uLine; VARY vec3 vO;', vertex: `lead = 1.2e-4; { vec3 q = mat3(M) * nrm; float h = dot(q, uPgN); vO = q + uPgN * h * (1. / max(uSq * uSq, 1e-4) - 1.) * 1.; }
    if (uLine > .5) { lead = .6e-4; vec3 d = p - vec3(0., .25, 0.); vec2 a = normalize(d.xz + 1e-4) * smoothstep(0., .1, length(d.xz)); p += .026 * vec3(a.x, clamp(d.y * 20., -1., 1.), a.y); }`,
  surface: '{ if (uLine > .5 && luma(vCol) < .35) discard; vec3 o = normalize(vO); s.N = dot(o, V) < 0. ? -o : o; }',
  finish: `{ vec3 o = normalize(vO); float face = abs(dot(o, uPgN)), l = luma(vCol), red = max(step(vCol.g * 3., vCol.r) * step(.2, vCol.r), step(vCol.b * 5., vCol.r) * step(.6, vCol.r)); vec3 paperC = vec3(1.0, .95, .84); float c = dot(vW, uPgY) * 26., f = fwidth(c), d = abs(fract(c) - .5) * 2.;
    float rim = 1. - smoothstep(.22, .42, face); float lines = 1. - smoothstep(.26 - f, .26 + f, d) ; vec3 inkC = vec3(.012, .014, .028); if (uDark > .5) { inkC = vec3(.70, .76, 1.); paperC = l > .35 ? vec3(1.35, 1.05, .62) : vec3(.04, .055, .14); }   // on a night sheet they are cut in white
    if (red > .5) col = mix(vec3(.60, .055, .02), inkC, rim * .5 * step(uDark, .5)); else if (l > .35) { col = mix(paperC, inkC, rim); } else col = mix(inkC, paperC * .55, lines * .55 * smoothstep(.45, .95, face) * (1. - smoothstep(.2, .5, f))); s.ink = luma(col) > .3 ? 1. : 0.; if (uLine > .5) { col = vec3(.012, .014, .028); s.ink = 0.; } }`,
});

/** Makes a drawing of the walker, for as long as they are on a page. */
export class Drawn {
  private flat: InkMaterial; private line: InkMaterial; private own = new Map<THREE.Mesh, THREE.Material>(); private round: THREE.Mesh | null = null;
  constructor(ws: WorldShader, scene: THREE.Scene) { this.flat = figureInk(ws); this.line = figureInk(ws, true); for (const m of [this.flat, this.line]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(.01, .01), m); o.visible = false; scene.add(o); } }   // nobody wears it yet, but it has to be ready
  wear(a: Avatar, on: boolean) {
    if (on === this.own.size > 0) return; if (!on) { this.own.forEach((m, x) => { x.material = m; }); this.own.clear(); this.round?.removeFromParent(); this.round = null; return; }
    a.root.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh) { this.own.set(x, x.material as THREE.Material); x.material = this.flat; } });
    this.round = new THREE.Mesh(a.hatted.geometry, this.line); this.round.frustumCulled = false; this.round.userData.noShadow = true; a.hatted.add(this.round);
  }
}

/** A plan of the table, taken from the table. It is baked twice, so the plan on the plan is there too. */
export class TableMap {
  private rt: THREE.WebGLRenderTarget[] = []; private baked = false; private me: THREE.InstancedMesh; private steps: THREE.InstancedMesh; private trail: { p: THREE.Vector3; a: number }[] = []; private cur = 0; private last = V(1e9); private mesh: THREE.Mesh; private phase = 0;
  /** Things that hang over the table and would cover the plan. */
  hidden: THREE.Object3D[] = [];
  constructor(private scene: THREE.Scene, ws: WorldShader, private U: PrintUniforms, private o: { x: number; z: number; w: number; d: number; tx: number; tz: number }) {
    const g = new Ink(700); g.solid = false; g.paint({ color: CREAM, vary: 0 }); const w = o.w, d = o.d; g.style(ST.map, () => g.quad(V(-w / 2, .07, d / 2), V(w / 2, .07, d / 2), V(w / 2, .07, -d / 2), V(-w / 2, .07, -d / 2)));
    this.mesh = new THREE.Mesh(g.build(), solidPrint(ws, { castShadow: false })); this.mesh.position.set(o.x, 0, o.z); scene.add(this.mesh);
    // the drawn walker: seen from the side, as on every other drawing, standing on the plan
    const f = new Ink(701); f.solid = false; f.paint({ vary: 0, collide: false }); f.style(ST.ink, () => { f.with({ color: INK }, () => f.extrude([[-.34, .16], [.34, .16], [.12, 1.12], [0, 1.2], [-.12, 1.12]], .02, { line: 0 })); f.with({ color: INK }, () => f.extrude([[-.1, 1.1], [.1, 1.1], [.12, 1.34], [-.12, 1.34]], .02, { line: 0 })); f.with({ color: '#fff6e2' }, () => f.at(0, 0, .012, () => f.extrude([[-.34, 1.45], [-.2, 1.29], [.2, 1.29], [.34, 1.45], [0, 1.72]], .02, { line: 0 }))); f.with({ color: INK }, () => { f.at(0, 0, .008, () => f.extrude([[-.4, 1.47], [-.22, 1.25], [.22, 1.25], [.4, 1.47], [0, 1.78]], .02, { line: 0 })); }); f.with({ color: RED }, () => f.at(0, 0, .02, () => f.extrude([[-.1, .66], [-.06, .76], [-.46, .52], [-.86, .06], [-.95, .14], [-.54, .58]], .02, { line: 0 }))); });
    // somebody has put a ring round it with the red pencil, a little more than once round
    f.style(ST.ink, () => f.with({ color: RED }, () => { const n = 44, p = (i: number, w: number): [number, number] => { const a = 2.2 + i / n * 7.1, r = 1.62 + w + .1 * Math.sin(a * 2 + .6) + .13 * i / n; return [Math.cos(a) * r, .86 + Math.sin(a) * r * .94]; }; for (let i = 0; i < n; i++) { const wide = .035 + .05 * Math.sin(Math.PI * Math.min(1, (i + 2) / n)); f.extrude([p(i, -wide), p(i, wide), p(i + 1.05, wide), p(i + 1.05, -wide)].reverse() as [number, number][], .01, { line: 0 }); } }));
    this.me = new THREE.InstancedMesh(f.build(), solidPrint(ws, { castShadow: false, side: THREE.DoubleSide }), 2); this.me.frustumCulled = false; scene.add(this.me);
    const s = new Ink(702); s.solid = false; s.style(ST.ink, () => s.at(0, 0, 0, () => s.extrude(arc(0, 0, .09, 0, Math.PI * 2 * 11 / 12, 11, .05), .01, { line: 0 }), 0, 1, -Math.PI / 2), { color: RED, vary: 0 }); this.steps = new THREE.InstancedMesh(s.build(), solidPrint(ws, { castShadow: false, side: THREE.DoubleSide }), 220); this.steps.frustumCulled = false; this.steps.count = 0; scene.add(this.steps);
  }
  /** Where p is on the plan, or on the plan on the plan. */
  at(p: THREE.Vector3, n = 1, o = V()) { let x = p.x, z = p.z; for (let i = 0; i < n; i++) { x = this.o.x + x / this.o.tx * (this.o.w / 2 - .5); z = this.o.z + z / this.o.tz * (this.o.d / 2 - .5); } return o.set(x, .09 + n * .004, z); }
  private bake(g: Game) {
    const gl = g.pipe.gl, c = new THREE.OrthographicCamera(-this.o.tx, this.o.tx, this.o.tz, -this.o.tz, 1, 400), hide: THREE.Object3D[] = [g.avatar.root, this.me, this.steps, ...this.hidden]; c.position.set(0, 100, 0); c.up.set(0, 0, -1); c.lookAt(0, 0, 0); c.updateMatrixWorld(); c.near = 20; c.updateProjectionMatrix(); c.layers.set(0);
    const vis = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; }); const ah = this.U.uAhead.value.clone(), px = this.U.uPx.value; this.U.uAhead.value.y = 0; this.U.uPx.value = 5.4; this.U.uBake.value = 1;
    for (let i = 0; i < 2; i++) { const t = new THREE.WebGLRenderTarget(4096, Math.round(4096 * this.o.tz / this.o.tx), { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, samples: 4 }); this.rt.push(t); const old = gl.getRenderTarget(); gl.setRenderTarget(t); gl.setClearColor(0, 1); gl.clear(true, true, false); gl.render(this.scene, c); gl.setRenderTarget(old); this.rt.length > 1 && this.rt.shift()!.dispose(); this.U.uMap.value = t.texture; this.U.uMapOn.value = 1; }
    hide.forEach((o, i) => { o.visible = vis[i]; }); this.U.uAhead.value.copy(ah); this.U.uPx.value = px; this.U.uBake.value = 0;
  }
  update(g: Game, k: Game['walker'], dt: number) {
    if (!this.baked && g.pipe.gl.info.render.calls > 0) { this.baked = true; this.bake(g); }
    this.phase += k.speed * dt; const s = [1.05, .15], m = new THREE.Matrix4(), dir = Math.sign(k.fwd.x) || 1, bob = Math.abs(Math.sin(this.phase * 2.4)) * .1, tilt = Math.sin(this.phase * 2.4) * .07; for (let i = 0; i < 2; i++) { const p = this.at(k.pos, i + 1), z = s[i]; m.makeBasis(V(z * dir), V(tilt * z, 0, -z), V(0, 1, 0)).setPosition(p.x, p.y + .02, p.z - bob * z); this.me.setMatrixAt(i, m); } this.me.instanceMatrix.needsUpdate = true;
    if (k.pos.distanceTo(this.last) > 1.7) { this.last.copy(k.pos); const i = this.cur++ % 220; void this.trail; m.makeRotationY(Math.atan2(-k.fwd.z, k.fwd.x)).setPosition(this.at(k.pos).setY(.085)); this.steps.setMatrixAt(i, m); this.steps.count = Math.min(220, this.cur); this.steps.instanceMatrix.needsUpdate = true; }
  }
  dispose() { this.rt.forEach((t) => t.dispose()); }
}

export const scrollSnail = (g: Ink) => {
  g.solid = false; g.paint({ color: '#efe1c0', vary: 0, collide: false });
  g.style(ST.stipple, () => g.sheet(20, 8, (u, v, o) => { const x = (u - .42) * 2.3, w = .3 * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 4)) * (1 - .25 * u), a = v * Math.PI; o.set(x, Math.sin(a) * w * .62 + (u > .74 ? (u - .74) ** 2 * 5 : 0), Math.cos(a) * w); }, [2.3, .8], { edge: false }), { color: '#cdbd98' });
  g.style(ST.script, () => g.sheet(70, 4, (u, v, o) => { const a = u * 3.4 * Math.PI * 2, r = .62 - u * .42; o.set(-.12 + Math.sin(a) * r, .82 - Math.cos(a) * r, (v - .5) * (.95 - u * .1)); }, [9, .95], { both: true }), { flex: .13, color: CREAM }); g.style(ST.ink, () => { for (const s of [-1, 1]) g.sheet(8, 1, (u, v, o) => o.set(-.12 + u * .1, .2 + v * .02, s * .3), [1, 1]); }); g.with({ color: RED }, () => g.box(.1, 1.28, .22, -.12, .19, 0));
  g.style(ST.ink, () => { for (const s of [-1, 1]) { g.tube([V(1.18, .42, s * .1), V(1.3, .7, s * .16), V(1.36, .95, s * .22)], .022, 6); g.at(1.36, .97, s * .22, () => g.lathe([[0, -.05], [.06, .02], [.015, .13], [0, .22]], 8)); } }, { color: INK });
};
export const SNAIL: InkOptions = { side: THREE.DoubleSide, vertex: 'p.x += .05 * sin(p.x * 5. - uTime * 3.) * step(p.y, .3);' };
/** Scrollsnail: a soft foot under a rolled-up letter. It writes its way across the table and the writing fades behind it. */
export class ScrollSnail {
  readonly root = new THREE.Group(); private body: THREE.Mesh; private ribbon: THREE.Mesh; private pts: THREE.Vector3[] = []; private pos: THREE.Vector3; private home: THREE.Vector3; private a: number; private shy = 0; private t = 0; private len = 0; private static N = 34;
  constructor(ws: WorldShader, p: THREE.Vector3, private seed: number) {
    this.pos = p.clone(); this.home = p.clone(); this.a = seed; const g = new Ink(seed); scrollSnail(g);
    this.body = new THREE.Mesh(g.build(), solidPrint(ws, SNAIL)); this.body.frustumCulled = false; this.root.add(this.body);
    const n = ScrollSnail.N, b = new THREE.BufferGeometry(), nor = new Float32Array(n * 6), c = new Float32Array(n * 6).fill(1), ma = new Float32Array(n * 8), ix: number[] = []; for (let i = 0; i < n * 2; i++) { nor[i * 3 + 1] = 1; ma.set([.9, 0, .34, ST.script], i * 4); } for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); b.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); b.setAttribute('color', new THREE.BufferAttribute(c, 3)); b.setAttribute('aMat', new THREE.BufferAttribute(ma, 4)); b.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(n * 8), 4)); b.setIndex(ix);
    this.ribbon = new THREE.Mesh(b, pagePrint(ws, { side: THREE.DoubleSide, vertex: 'lead = 0.; p = position; nrm = vec3(0., 1., 0.);', surface: 'if (script(vE.xy + vec2(3., .42), .34, vec2(0.)) < .5) discard;', finish: 'col = vec3(.02, .022, .04); s.ink = 0.;' })); this.ribbon.frustumCulled = false; this.root.add(this.ribbon); for (let i = 0; i < n; i++) this.pts.push(p.clone());
  }
  update(g: Game, dt: number) {
    const w = g.walker.pos, d = w.distanceTo(this.pos); this.shy += ((d < 2.4 ? 1 : 0) - this.shy) * Math.min(1, dt * 3); this.t += dt; const far = this.pos.distanceTo(this.home), want = far > 9 ? Math.atan2(-(this.home.z - this.pos.z), this.home.x - this.pos.x) : this.a + Math.sin(this.t * .23 + this.seed) * .6; this.a += Math.atan2(Math.sin(want - this.a), Math.cos(want - this.a)) * dt * .35;
    const f = V(Math.cos(this.a), 0, -Math.sin(this.a)), v = .42 * (1 - this.shy) * (.7 + .3 * Math.sin(this.t * 2)), q = this.pos.clone().addScaledVector(f, v * dt), h = g.world.collider.cast(q.clone().addScaledVector(f, 1.2).addScaledVector(Y, .7), V(0, -1, 0), 1.2), h2 = g.world.collider.cast(q.clone().addScaledVector(Y, .7), V(0, -1, 0), 1.2); if (h && h2 && Math.abs(h.p.y - h2.p.y) < .2) { this.pos.copy(q).setY(h2.p.y); this.len += v * dt; } else this.a += dt * 1.6;
    this.body.position.copy(this.pos); this.body.rotation.y = this.a; this.body.scale.set(1 - this.shy * .25, 1 + this.shy * .06, 1);
    if (this.pts[1].distanceTo(this.pos) > .3) { this.pts.pop(); this.pts.unshift(this.pos.clone()); } this.pts[0].copy(this.pos); const b = this.ribbon.geometry, p = b.attributes.position as THREE.BufferAttribute, e = b.attributes.aEdge as THREE.BufferAttribute; let L = this.len; const t = V(), s = V();
    this.pts.forEach((x, i) => { const y = this.pts[Math.min(this.pts.length - 1, i + 1)], z = this.pts[Math.max(0, i - 1)]; t.subVectors(z, y).setY(0); if (t.lengthSq() < 1e-6) t.copy(f); t.normalize(); s.set(-t.z, 0, t.x).multiplyScalar(.17); if (i) L -= x.distanceTo(z); p.setXYZ(i * 2, x.x - s.x, x.y + .03, x.z - s.z); p.setXYZ(i * 2 + 1, x.x + s.x, x.y + .03, x.z + s.z); e.setXYZW(i * 2, L, .34, 0, 0); e.setXYZW(i * 2 + 1, L, 0, 0, 0); }); p.needsUpdate = e.needsUpdate = true;
  }
}
