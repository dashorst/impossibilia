// The shots of the trailer. `init` puts everybody in their places, `step` is asked before every step of the game and `cam` after it. t is 0 at the first picture and negative before that.
window.SHOTS = {};
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const flat = (k, q) => q.addScaledVector(k.up, -q.dot(k.up));
/** Walks legs of a route, one after the other, and answers with what to push. */
const walkOn = (g, legs, run = () => false) => { let i = 0; const V = g.walker.pos.constructor; return (gm, dt) => { for (let n = 0; n < 8 && i < legs.length; n++) { const L = legs[i], k = gm.walker; let p; if (typeof L === 'function') p = L(gm, dt); else { const q = flat(k, L.clone().sub(k.pos)); p = q.length() < .45 ? null : { wish: q }; } if (!p) { i++; continue; } const wish = flat(k, p.wish?.clone() ?? new V()); if (wish.length() > 1) wish.normalize(); return { wish, run: run(), jump: !!p.jump }; } return { wish: new V() }; }; };
/** Lets the game go on by itself, without a picture. */
const pass = (g, secs, until) => { for (let i = 0; i < secs * 60 && !until?.(); i++) g.update(1 / 60); };
/** Nothing to pick up, no mark round whoever is far off, and an eye that goes where it is told. */
const film = (g) => { const o = g.orbit; o.intro = 0; o.follow = false; g.world.mark = false; g.tileState.forEach((s) => { s.got = true; s.t = 1; }); g.quiet = g.stuck = -1e6; o.show = () => {}; };
/** Turns the eye to look along d, by part k of what is left. */
const turn = (o, d, k = 1) => { const q = d.clone().addScaledVector(o.up, -d.dot(o.up)).normalize(), a = Math.atan2(o.dir.clone().cross(q).dot(o.up), o.dir.dot(q)); o.dir.applyAxisAngle(o.up, a * k); };
const eye = (g, dist, pitch) => { const o = g.orbit; o.want = o.dist = dist; o.pitch = pitch; o.follow = false; if (dist < 14) o.room = () => 99; };

/** Tells a wickstilt where to stand or go and where to look: `says` answers with { p, look, speed, bow }, and it turns there at its leisure. */
const stilt = (w, says) => { let fwd = null; w.first = true; w.update = (g, ground, home, range, dt) => { const V = w.pos.constructor, q = says(g, dt), h = g.world.collider.cast(q.p.clone().addScaledVector(w.up, 1.2), w.up.clone().negate(), 4), p = h ? h.p : q.p, to = q.look.clone().sub(p); to.addScaledVector(w.up, -to.dot(w.up)).normalize(); fwd = fwd ? fwd.lerp(to, 1 - Math.exp(-dt * 2.2)).normalize() : to; w.lead(g.time, { p, up: w.up.clone(), fwd: new V().copy(fwd) }, q.speed ?? 0, q.bow ?? 0, ground, dt); }; };

// Close behind them up the first flight, and then back until all four are in the picture: they have been round, and only ever went up.
// The building is joined anew at every half flight, which is not to be seen from afar: at a walk they are not there yet when it ends.
SHOTS.stair = { w: 1, secs: 8, pre: 3, sings: true, log: [],
  // what there is to find here has been found, or the tape would be laid along the whole round just then
  init(g) { film(g); g.save.found.stair = g.world.wonders.map((w) => w.id); const V = this.V = g.walker.pos.constructor, D = [new V(1, 0, 0), new V(0, 0, 1), new V(-1, 0, 0), new V(0, 0, -1)], leg = g.world.route[2];
    // on and on: straight up a flight, and to the right on every landing
    const round = (gm) => { const p = g.world.debug.place, e = (((p.on === 'flight' ? Math.floor(p.s) : p.base) % 4) + 4) % 4, out = D[(e + 3) % 4]; return { wish: D[e].clone().addScaledVector(out, p.on === 'flight' ? -p.v * .4 : -p.q.dot(out) * 1.5).normalize() }; };
    let on = false; g.script = walkOn(g, [g.world.route[0], g.world.route[1], (gm, dt) => (on ||= !leg(gm, dt)) ? round(gm) : leg(gm, dt)]);
    pass(g, 90, () => (g.world.debug?.place?.s ?? 0) >= 5.3); g.orbit.dir.copy(D[1]);
    // somebody with a lamp stands on the landing, out of the way
    const k = g.walker.pos, stand = k.clone().addScaledVector(D[1], 12).addScaledVector(D[0], 1.35), h = g.world.collider.cast(stand.clone().add(new V(0, 9, 0)), new V(0, -1, 0), 14); this.log.push(['stand', h ? +(h.p.y - k.y).toFixed(1) : null]); if (h) stand.copy(h.p); stilt(g.world.debug.wicks[0], (gm) => ({ p: stand, look: gm.walker.pos, bow: gm.walker.pos.distanceTo(stand) < 3.6 ? .8 : 0 })); },
  step(g, t, dt) { const V = this.V, o = g.orbit, a = Math.PI / 2 * (smooth(.2, 2.4, t) + smooth(1.8, 4.8, t)), k = smooth(1.4, 7.4, t); eye(g, 4.4 * (44 / 4.4) ** k, .2 + .06 * k + .52 * smooth(3.6, 7.3, t)); turn(o, new V(-Math.sin(a), 0, Math.cos(a)), 1 - Math.exp(-dt * 7)); if (Math.abs(t % 1) < dt) this.log.push([+t.toFixed(1), g.world.debug.place.on, g.world.debug.place.s?.toFixed(2)]); } };

// Through the gate, and up over the water that runs down all the way round to its own source.
// In the game a gate shows a picture that was kept of the next place, which melts into that place once they are in. Here the next place is there all along: a second game beside this one, where somebody stands and
// looks wherever this one does, both seen from the gate. What it draws is laid in the opening, and once the eye is through there is nothing else.
SHOTS.canal = { w: 1, secs: 7, pre: 2, log: [],
  async init(g) { film(g); const T = g.world.gate; g.save.found.stair = g.world.wonders.slice(0, 4).map((w) => w.id); T.part = 1; const t = T.stance(g); g.put(t.p.clone().addScaledVector(t.fwd, -8.6), t.fwd, t.up); const h = g.world.collider.cast(g.walker.pos.clone().addScaledVector(t.up, 1.2), t.up.clone().negate(), 4); if (h) g.walker.pos.copy(h.p); g.script = () => ({ wish: t.fwd.clone() }); g.orbit.want = g.orbit.dist = 4.6; { const W = g.world, was = W.camera?.bind(W); W.camera = (gm, dt) => { was?.(gm, dt); this.lead(gm, dt); }; }
    const f = document.createElement('iframe'); f.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;border:0;z-index:-1`; f.src = location.href.replace(/([?&]w=)1\b/, '$12'); document.body.append(f); while (!f.contentWindow.game?.ready) await new Promise((r) => setTimeout(r, 50));
    const b = this.b = f.contentWindow.game, w = b.world, was = w.camera?.bind(w); film(b); b.update(1 / 60); this.r = T.spec.r; this.mid = T.spec.mid; this.rim = []; w.scene.traverse((m) => { if (m.userData.gate && m !== w.gate.front.disc && m !== w.gate.back.disc && m !== w.gate.front.veil && m !== w.gate.back.veil) this.rim.push(m); }); /* one of those who live there has seen them coming, and stands beside the way */ const G = w.gate.stance(b), side = G.fwd.clone().cross(G.up), D = w.debug, stand = G.p.clone().addScaledVector(side, -2.2).addScaledVector(G.fwd, 3.7); stilt(D.wicks[0], (gm) => { const d = gm.walker.pos.distanceTo(stand); return { p: stand, look: gm.walker.pos, bow: d < 3.4 ? .8 : 0 }; });
   
    this.lead(g, 1 / 60); w.gate.takes = () => false; w.move = () => this.pose(g, b); w.camera = (gm, dt) => { was?.(gm, dt); this.look(g, b); }; for (let i = 0; i < 4; i++) { this.beside(g, 1 / 60); b.draw(); } },
  /** The eye goes after them in one movement, for all of the way. It is worked out from the gate, which stands in both places, so that it knows nothing of the one place ending and the other beginning. */
  lead(g, dt) { const G = g.world.gate.stance(g), V = G.p.constructor, side = G.fwd.clone().cross(G.up), d = g.walker.pos.clone().sub(G.p), q = [d.dot(side), d.dot(G.up) + 1.35, d.dot(G.fwd)], s = this.eye ??= { p: q.slice(), v: [0, 0, 0] }, w = 8; for (let i = 0; i < 3; i++) { s.v[i] += (w * w * (q[i] - s.p[i]) - 2 * w * s.v[i]) * dt; s.p[i] += s.v[i] * dt; }
    const near = smooth(-4.2, 1.4, q[2]), t = this.t ?? -9, on = this.at === undefined ? 0 : t - this.at, out = smooth(.5, 4.6, on), D = this.D = (4 - 2.2 * near) * (44 / 1.8) ** out, pitch = .4 - .2 * near + .36 * out; this.yaw = (this.yaw ?? 0) + dt * .34 * out; const at = (x, y, z) => G.p.clone().addScaledVector(side, x).addScaledVector(G.up, y).addScaledVector(G.fwd, z), C = g.world.cam, whole = smooth(C.focusFrom, C.focusTo, D), /* from afar it is the place that is looked at, and not them */ look = at(...s.p).lerp(C.focus, whole), c = g.orbit.cam, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), h = Math.cos(pitch) * D;
    c.position.copy(look).addScaledVector(side, sin * h).addScaledVector(G.up, Math.sin(pitch) * D).addScaledVector(G.fwd, -cos * h); c.up.copy(G.up); c.lookAt(look); c.fov = 47 + 7 * near * (1 - smooth(1.8, 9, D)); c.near = .08; c.updateProjectionMatrix(); c.updateMatrixWorld(); g.orbit.target.copy(look); },
  cam(g, t, dt) { if (g.index === 1) this.lead(g, dt); },
  /** From this place to the other one, for a point or for a direction. */
  over_(g, b) { const B = b.world.gate.stance(b), V = B.p.constructor; if (g.index === 1) return (v) => new V(v.x, v.y, v.z); const A = g.world.gate.stance(g), side = (S) => S.fwd.clone().cross(S.up), a = side(A), c = side(B); return (v, point) => { const q = point ? v.clone().sub(A.p) : v; return c.clone().multiplyScalar(q.dot(a)).addScaledVector(B.up, q.dot(A.up)).addScaledVector(B.fwd, q.dot(A.fwd)).add(point ? B.p : new V()); }; },
  pose(g, b) { const to = this.over_(g, b), k = g.walker, q = b.walker; q.pos.copy(to(k.pos, true)); for (const n of ['fwd', 'up', 'vel', 'went']) q[n].copy(to(k[n])); for (const n of ['speed', 'grounded', 'vy', 'travelled', 'airTime']) q[n] = k[n]; },
  look(g, b) { const to = this.over_(g, b), V = b.walker.pos.constructor, a = g.orbit.cam, c = b.orbit.cam, col = (i) => new V().setFromMatrixColumn(a.matrixWorld, i), at = to(new V().setFromMatrixPosition(a.matrixWorld), true); c.position.copy(at); c.up.copy(to(col(1))); c.lookAt(at.clone().sub(to(col(2)))); c.fov = a.fov; c.near = this.near; c.updateProjectionMatrix(); c.updateMatrixWorld(); b.orbit.target.copy(to(g.orbit.target, true)); },
  /** The same step in the other place. Nothing that stands there before the gate is in the way of the eye. */
  beside(g, dt) { const b = this.b, G = g.world.gate.stance(g), o = g.orbit, q = b.orbit, d = o.cam.position.clone().sub(G.p), z = this.z = d.dot(G.fwd); this.on = g.walker.pos.clone().sub(G.p).dot(G.fwd); this.through ||= g.index === 1 || z > -.34; this.past ||= z > .4; const e = o.cam.matrixWorld.elements, side = G.fwd.clone().cross(G.up); let near = 99;
    for (let i = 0; i < 48; i++) { const p = G.p.clone().addScaledVector(side, Math.cos(i * Math.PI / 24) * this.r).addScaledVector(G.up, this.mid + Math.sin(i * Math.PI / 24) * this.r).sub(o.cam.position); near = Math.min(near, -(p.x * e[8] + p.y * e[9] + p.z * e[10])); } this.near = this.through ? .08 : Math.max(.08, near);
    q.want = q.dist = this.D; q.pitch = o.pitch; q.follow = false; q.room = () => 99; const to = this.over_(g, b); q.up.copy(to(o.up)); q.dir.copy(to(o.dir)); for (const m of this.rim) if (this.past) m.layers.enable(0); else m.layers.disable(0); b.update(dt); if (!this.past) for (const s of [b.world.gate.front, b.world.gate.back]) s.disc.visible = false; },
  after(g, t, dt) { this.beside(g, dt); if (this.through) g.draw = () => {}; },
  /** Where the opening is in the picture that was drawn last. It is drawn once more without them: `k` is how much of who they are in this light still stands before it. */
  mask(g, k) { const p = g.pipe, gl = p.gl, [w, h] = p.internalSize, RT = p.lit.constructor, SM = p.m.light.constructor, G = g.world.gate.stance(g), cam = g.orbit.cam, V = G.p.constructor, was = this.was ??= new RT(w, h, { type: 1015, depthBuffer: false }), rt = this.rt ??= new RT(w, h, { depthBuffer: false });
    const make = (uniforms, main) => new SM({ glslVersion: '300 es', depthTest: false, depthWrite: false, vertexShader: p.m.light.vertexShader, uniforms, fragmentShader: `precision highp float; uniform sampler2D tD, tWas; uniform mat4 back; uniform vec3 at, into, up, ring; layout(location=0) out vec4 o; void main(){ ivec2 p = ivec2(gl_FragCoord.xy); float d = texelFetch(tD, p, 0).r; ${main} }` }), put = (m, to) => { const keep = p.tri.material; p.tri.material = m; gl.setRenderTarget(to); gl.render(p.fsScene, p.fsCam); gl.setRenderTarget(null); p.tri.material = keep; };
    this.copy ??= make({ tD: { value: null } }, 'o = vec4(d);'); this.m ??= make({ tD: { value: null }, tWas: { value: null }, back: { value: cam.matrixWorld.clone() }, at: { value: null }, into: { value: null }, up: { value: null }, ring: { value: null } }, `vec4 v = back * vec4((vec2(p) + .5) / vec2(textureSize(tD, 0)) * 2. - 1., d * 2. - 1., 1.); vec3 q = v.xyz / v.w - at; float z = dot(q, into), y = dot(q, up) - ring.y, x = dot(q, cross(into, up)); bool open = abs(z) < .03 && x * x + y * y < ring.x * ring.x * 1.002, them = abs(texelFetch(tWas, p, 0).r - d) > 1e-7; o = vec4(1., 1., 1., open ? them ? 1. - ring.z : 1. : 0.);`);
    this.copy.uniforms.tD.value = p.lit.depthTexture; put(this.copy, was); const r = g.avatar.root, v = r.visible; r.visible = false; g.draw(); r.visible = v;
    const u = this.m.uniforms; u.tD.value = p.lit.depthTexture; u.tWas.value = was.texture; u.back.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); u.at.value = G.p; u.into.value = G.fwd; u.up.value = G.up; u.ring.value = new V(this.r, this.mid, k); put(this.m, rt); const a = new Uint8Array(w * h * 4); gl.readRenderTargetPixels(rt, 0, 0, w, h, a);
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), im = new ImageData(w, h); for (let y = 0; y < h; y++) im.data.set(a.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); c.getContext('2d').putImageData(im, 0, 0); return c; },
  over(x, W, H, t, g) { const b = this.b; b.draw(); if (this.through) { x.drawImage(b.canvas, 0, 0, W, H); return; }
    // in the opening they turn from who they are in the one light into who they are in the other
    const c = this.c ??= Object.assign(document.createElement('canvas'), { width: W, height: H }), y = c.getContext('2d'); y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, W, H); y.filter = `blur(${(H / 1440).toFixed(2)}px)`; y.drawImage(this.mask(g, 1 - smooth(0, .9, this.on)), 0, 0, W, H); y.filter = 'none'; y.globalCompositeOperation = 'source-in'; y.drawImage(b.canvas, 0, 0, W, H); x.drawImage(c, 0, 0); },
  step(g, t, dt) { const o = g.orbit; this.t = t; if (g.index !== 1) { this.went = g.walker.vel.length(); return; } if (this.at === undefined) { film(g); this.at = t; const R = g.world.route, f = g.walker.fwd.clone(); g.script = walkOn(g, [...R.slice(2, 5), () => ({ wish: f.clone() })]); g.walker.vel.copy(f).multiplyScalar(this.went); this.log.push(['in', +t.toFixed(2)]); }
    eye(g, this.D, .3); } };

// Into the page, and on along it with no thickness left.
SHOTS.paper = { w: 8, secs: 5, pre: 2, log: [],
  init(g) { film(g); const V = this.V = g.walker.pos.constructor; g.put(new V(16.4, 0, 37.4), new V(-.2, 0, 1).normalize()); const R = g.world.route, i = R.findIndex((q) => q.x === 14 && q.z === 47); g.script = walkOn(g, R.slice(i, i + 3)); this.dir = new V(-.93, 0, .36); this.was = g.walker.pos.clone(); const s = this.snail = g.world.debug?.snails?.[0]; if (s) { s.pos.set(7.6, 0, 50.4); s.home.copy(s.pos); s.a = -1.2; s.pts.forEach((p, i) => p.set(7.6 - .1 * i, 0, 50.4 - .28 * i)); } },
  step(g, t, dt) { const V = this.V, k = g.walker, o = g.orbit, go = k.pos.clone().sub(this.was).setY(0); this.was.copy(k.pos);
    // before the sheet they walk on, a little ahead of them, on the side they came from
    if (g.world.whole && go.length() > .2 * dt) { go.normalize(); const n = new V(go.z, 0, -go.x); this.side ??= Math.sign(n.dot(this.dir)) || 1; this.dir.lerp(n.multiplyScalar(this.side).addScaledVector(go, .45).normalize(), 1 - Math.exp(-dt * 2.6)).normalize(); }
    eye(g, 6.4, .1); turn(o, this.dir, 1 - Math.exp(-dt * 6)); if (Math.abs(t % .5) < dt) this.log.push([+t.toFixed(1), !!g.world.whole, k.pos.x.toFixed(1), k.pos.z.toFixed(1)]); } };

// Round the strip from its noon to its midnight.
SHOTS.meadow = { w: 5, secs: 5, pre: 2, log: [],
  init(g) { film(g); const { at } = g.world; g.script = (gm) => { const { u } = at.locate(gm.walker.pos, gm.walker.up), q = at.point(u + .06, at.lane(u + .06)); return { wish: flat(gm.walker, q.sub(gm.walker.pos)).normalize() }; }; pass(g, 1.6); { const { u } = at.locate(g.walker.pos, g.walker.up), q = at.point(u + .19, at.lane(u + .19) - 2.3), w = g.world.debug.wicks[0]; g.world.debug.nests[0].copy(q); w.pos.copy(q); w.up.copy(g.walker.up); w.first = true; w.met = 0; } },
  step(g, t, dt) { const k = smooth(.6, 4, t), o = g.orbit; eye(g, 6 * (80 / 6) ** k, .12 + .3 * k); if (t < .8) turn(o, g.walker.fwd, 1 - Math.exp(-dt * 3)); else o.dir.applyAxisAngle(o.up, -dt * .78 * smooth(1.2, 2.6, t) * (1 - .7 * smooth(4, 5, t))); if (Math.abs(t % .5) < dt) { const q = g.world.at.locate(g.walker.pos, g.walker.up); this.log.push([+t.toFixed(1), +q.u.toFixed(2), +q.v.toFixed(1), +(q.v - g.world.at.lane(q.u)).toFixed(1), +(q.v - g.world.at.brook(q.u)).toFixed(1)]); } } };

// Somebody kicks a ball out of the town. The eye goes with it, ever faster, comes round until it looks back at it, and lands with it in the next town: there they stand as they stood, as large in the picture, and the ball that comes down behind them is four times as large.
// It is one flight from a place to the same place under G(-1). Half way everything is multiplied by G, so that the eye arrives at the walker themselves and not at one of their copies: nobody can see that, for the world is the same.
SHOTS.town = { w: 6, secs: 5, pre: 1, log: [], KICK: .5, AIR: 3, ARC: 4.5, BACK: 5.6, OUT: 1.5,
  init(g) { film(g); g.wonder = () => {}; /* its ring would run over them */ g.update(1 / 60); const V = this.V = g.walker.pos.constructor, { ball, at, street, G } = g.world.debug, spot = (x, z) => at(x, z, street(x)), up = this.up = new V(0, 1, 0); this.ball = ball; ball.watch = () => {}; ball.flight = this.AIR; ball.high = this.ARC; ball.choose = () => ({ x: 100.4, z: 1.35 });
    /* and the gate is where the eye goes by */ { const gate = g.world.gate.spec, was = gate.copies; gate.copies = (gm) => was(gm).map((m) => m.clone().setPosition(0, -1e5, 0)); }
    const me = ball.place, p = spot(97.3, 3.1), to = me.clone().sub(p).setY(0).normalize(); g.put(p, to, up.clone()); const s = this.s = g.walker.scale;
    /* the cat has come to watch */ g.world.debug.cat.x = 99.6; g.world.debug.cat.dir = -1;
    this.away = me.clone().applyMatrix4(G(1)).sub(me).setY(0).normalize(); this.stand = me.clone().addScaledVector(to, -.5 * s).addScaledVector(up, 1.05 * s); this.G = G; g.orbit.dir.copy(this.away);
    const u = this.u = {}; g.world.scene.traverse((o) => { const q = o.material?.uniforms; for (const n of ['uUnit', 'uSunDir', 'uW']) u[n] ??= q?.[n]; if (o.material?.blendAlpha === .74) o.visible = false; /* the water that leaps from town to town would cross the picture right before the ball */ });
    const was = g.world.camera.bind(g.world); g.world.camera = (gm, dt) => { was(gm, dt); this.look(gm); }; },
  /** The time of the flight: 0 when the ball is kicked and 1 when it has come down. */
  at() { return ((this.t ?? -1) - this.KICK) / this.AIR; },
  /** How far the ball is by then. It is slow at first, for the eye to come along, and slow at the end, for to those who see it come it is four times as fast. */
  way(T) { const [a, b] = [.6, .45]; return T + T * (1 - T) * ((a - 1) * (1 - T) - (b - 1) * T); },
  look(g) { const { up, s, ball } = this, c = g.orbit.cam, T = this.at(), k = 4 ** -smooth(.08, 1.03, T), out = Math.sin(Math.PI * smooth(-.04, 1.03, T)), dir = this.away.clone().applyAxisAngle(up, -Math.PI / 2 * smooth(.02, .85, T)), there = this.stand.clone().applyMatrix4(this.G(-1)), D = this.BACK * k * (1 + this.OUT * out), H = D * (.2 + .16 * out);
    // it looks at them, then at the ball, and at them again
    const e = this.stand.clone().lerp(there, smooth(.3, .6, T)), w = smooth(-.07, .2, T) * (1 - smooth(.76, 1, T)); if (!ball.size) e.lerp(ball.middle, w);
    const p = e.clone().addScaledVector(dir, -D).addScaledVector(up, H); let unit = s * k; this.past = T > .5; if (this.past) { const m = this.G(1); p.applyMatrix4(m); e.applyMatrix4(m); unit *= 4; } p.addScaledVector(up, ball.shake > .02 ? Math.sin(g.time * 55) * ball.shake * .045 : 0);
    c.position.copy(p); c.up.copy(up); c.lookAt(e.addScaledVector(up, D * (this.past ? 4 : 1) * .13 * smooth(.72, .9, T) * (1 - smooth(.9, 1.06, T)))) /* a little up while the ball comes down */; c.fov = 46 + 10 * out; const q = unit / this.u.uUnit.value; this.u.uUnit.value = unit; c.near *= q; c.far *= q; c.updateProjectionMatrix(); c.updateMatrixWorld(); },
  // G is a quarter turn as well, and the sun has to go along with it for the last picture to be the first
  cam() { const a = Math.PI / 2 * ((this.past ? 1 : 0) - smooth(.1, .8, this.at())); this.u.uSunDir.value.applyAxisAngle(this.up, a); this.u.uW.value.set(Math.cos(a), Math.sin(a), 0, 0); },
  step(g, t, dt) { this.t = t; const b = this.ball, k = g.walker, d = b.place.sub(k.pos).setY(0), kicked = b.flying || b.size > 0, V = this.V; if (kicked && this.t0 === undefined) { this.t0 = t; this.log.push(['kick', +t.toFixed(2)]); } if (b.size && this.t1 === undefined) { this.t1 = t; this.log.push(['lands', +t.toFixed(2)]); }
    if (b.flying) b.flight = dt / Math.max(1e-6, this.way(this.at()) - b.t); const left = this.KICK - .1 - t, far = (d.length() - .6 * k.scale) / k.scale; g.script = () => ({ wish: kicked || far / 3.1 < left ? new V() : d.clone().normalize() }); if (kicked) k.vel.multiplyScalar(Math.exp(-dt * 12)); /* they look round */ if (b.size) k.fwd.applyAxisAngle(this.up, -1.9 * (smooth(.35, 1.05, t - this.t1) - smooth(.35, 1.05, t - dt - this.t1)));
    if (Math.abs(t % .25) < dt && t > 0) { const q = b.middle, c = g.orbit.cam; if (this.past && b.flying) q.applyMatrix4(this.G(1)); const l = q.distanceTo(c.position), r = (this.past ? 4 : 1) * .355 / l; q.project(c); this.log.push([+t.toFixed(2), +q.x.toFixed(2), +q.y.toFixed(2), +r.toFixed(3), ...(t < .8 || t > 4.7 ? k.pos.clone().addScaledVector(this.up, 1.2 * k.scale).sub(this.stand).toArray().map((v) => +v.toFixed(2)) : [])].join(' ')); }
    eye(g, 5, .3); } };

// Along a street, up a tower without a halt, and out on the street that was the ceiling, in one go. The eye stays with them: upright at first, while they walk up a wall, and then it comes round until the wall is the ground, and once more at the top.
SHOTS.city = { w: 4, secs: 8, pre: 2, log: [], TOWER: 10, SIDE: 1, SWING: 1,
  init(g) { film(g); const V = this.V = g.walker.pos.constructor, D = g.world.debug, T = D.towers[this.TOWER], M = D.F[T.r][T.k], col = (i) => new V().setFromMatrixColumn(M, i); this.ahead = col(0).multiplyScalar(this.SIDE); this.up = col(1); this.out = col(2).multiplyScalar(this.SWING); this.foot = new V(T.x - this.SIDE * 1.1, 0, 3.75).applyMatrix4(M); this.eye = null;
    g.put(new V(T.x - this.SIDE * 14.1, .1, 3.75).applyMatrix4(M), this.ahead.clone(), this.up.clone());
    // one tile is left. It lies on the street overhead, where they are going
    { const q = g.world.tesserae[0]; q.p.copy(this.foot).addScaledVector(this.up, 10).addScaledVector(this.ahead, -4.4).addScaledVector(this.out, .75); q.up = this.up.clone().negate(); g.tileState[0].got = false; g.tileState[0].t = 0; }
    // straight on: against the tower, up it, and a few steps on the street overhead
    g.script = () => { const on = g.walker.up.dot(this.up); return { wish: on > .7 ? this.ahead.clone().multiplyScalar(.93) : on > -.7 && this.t2 === undefined ? this.up.clone() : this.t - (this.t2 ?? this.t) < 1.2 ? this.ahead.clone().negate() : new V() }; };
    const was = g.world.camera?.bind(g.world); g.world.camera = (gm, dt) => { was?.(gm, dt); this.look(gm, dt); }; },
  look(g, dt) { const V = this.V, k = g.walker, L = 40, near = (q, p) => { for (const a of ['x', 'y', 'z']) q[a] += L * Math.round((p[a] - q[a]) / L); return q; }, chest = k.pos.clone().addScaledVector(k.up, 1.1), foot = near(this.foot.clone(), k.pos), high = k.pos.clone().sub(foot).dot(this.up), n = this.ahead.clone().negate(), { up, out } = this, t = this.t ?? -2, end = this.t2 === undefined ? 0 : t - this.t2;
    // how far it has come round with them: a quarter by the time they are half way up, for right behind somebody who begins to climb is under the street; and the other quarter once they step off
    const wall = k.up.dot(up) > .7 ? 0 : Math.PI / 2 * smooth(-1, 5.6, high), over = this.t3 === undefined ? 0 : smooth(0, 1.7, t - this.t3), turn = wall + Math.PI / 2 * over, c = Math.cos(wall), s = Math.sin(wall), D = 3.9 + .8 * (this.t2 === undefined ? smooth(3, 6, high) : 1), off = n.clone().multiplyScalar(c * D + s * 1.3).addScaledVector(up, c * 1 - s * D).addScaledVector(out, .9 + 2 * smooth(1, 5, high)) /* a little beside them, or they would stand before what they are going to */, last = up.clone().multiplyScalar(-1.7).addScaledVector(out, 5 + 2.4 * smooth(1.3, 2.8, end)).addScaledVector(n, 1.8); off.lerp(last, over);
    const e = this.eye ??= { at: chest.clone(), v: new V(), off: off.clone(), turn }; near(e.at, chest); if (high > 8 && k.up.dot(up) < .7) this.t3 ??= t; { const w = 8; e.v.addScaledVector(chest.clone().sub(e.at), w * w * dt).multiplyScalar(1 / (1 + 2 * w * dt)); e.at.addScaledVector(e.v, dt); } const q = 1 - Math.exp(-dt * 5); e.off.lerp(off, q); e.turn += (turn - e.turn) * q;
    const o = g.orbit, cam = o.cam, crown = up.clone().multiplyScalar(Math.cos(e.turn)).addScaledVector(n, Math.sin(e.turn)); cam.position.copy(e.at).add(e.off); cam.up.copy(crown); cam.lookAt(e.at.clone().addScaledVector(crown, .25 + 1.1 * smooth(.8, 2.4, end))); cam.fov = 50 + 8 * smooth(.3, 2, end); cam.near = .08; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); o.target.copy(e.at); o.up.copy(crown); },
  step(g, t, dt) { this.t = t; const on = g.walker.up.dot(this.up), now = on > .7 ? 0 : on > -.7 ? 1 : 2; if (now !== this.was) { this.was = now; this.log.push([['street', 'tower', 'overhead'][now], +t.toFixed(2)]); if (now === 2) this.t2 ??= t; } if (g.tileState[0].got && !this.has) { this.has = true; this.log.push(['tile', +t.toFixed(2), +g.walker.pos.clone().sub(this.foot).dot(this.ahead).toFixed(1)]); } eye(g, 5.4, .2); if (t > 7.35) g.print = 'ink'; } };

// The City is one of ten prints on a page, and the walker a drawing between them. At the end into another one.
SHOTS.folio = { w: 12, secs: 8.2, pre: 2, log: [],
  init(g) { const V = g.walker.pos.constructor, keys = ['stair', 'canal', 'house', 'city', 'meadow', 'town', 'disc', 'paper', 'gyroid', 'tower']; g.save.plates = keys.map((k) => [k, '#888888']); for (const k of keys) g.save.found[k] = Array(6).fill('x'); const open = g.open.bind(g); g.open = (i) => i !== 10 && open(i); g.load(11); film(g); this.V = V;
    g.world.scene.traverse((o) => { const u = o.material?.uniforms; if (u?.uAt && u.uInk) { const { x, y } = u.uAt.value, at = (a, b) => Math.abs(x - a) < .1 && Math.abs(y + b) < .1; if (at(9.6, 3.3)) o.visible = false; if (at(6, 8.7)) this.city = u.uInk.value; if (at(-6, 14)) this.canal = u.uInk.value; } if (u?.tPage) this.page = u.tPage.value; if (o.geometry?.parameters?.height === .045) o.position.y = -9; });
    // from under the City, up between two prints and along the row to the Canal
    let t0 = -9, at = 0; const way = [[3, 5.75], [3, 10.75], [-6, 10.75], [-6, 13.6]]; g.drop = () => {}; g.put(new V(6.6, 0, -5.75), new V(-1, 0, 0), new V(0, 0, -1)); g.script = () => { if (t0 < 1.1) return { wish: new V() }; const k = g.walker.pos, w = way[Math.min(at, way.length - 1)], d = new V(w[0] - k.x, -(w[1] + k.z), 0) /* ahead is into the page there */; if (d.length() < .15 && at < way.length - 1) at++; return { wish: d.normalize() }; }; this.tell = (t) => { t0 = t; }; this.paint(0); },
  /** What there is to do is written on the page itself. */
  paint(t) { const c = this.page.image, x = c.getContext('2d'), P = 96, F = '"Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif', at = (u, up) => [(u + 16) * P, (18 - up) * P]; x.fillStyle = '#f1e6cf'; const [a, b] = at(-1.2, 4.75); x.fillRect(a, b, 16.4 * P, 4.1 * P);
    x.textAlign = 'left'; const line = (s, u, up, size, k, font = '') => { x.globalAlpha = k; x.fillStyle = '#2a2320'; x.font = `${font} ${size * P}px ${F}`; x.fillText(s, ...at(u, up)); x.globalAlpha = 1; };
    line('Ten worlds. Sixty-one impossibilities.', -.9, 2.95, .84, smooth(3.1, 3.7, t)); line('Sixty are yours to discover.', -.9, 1.75, .84, smooth(4, 4.6, t), 'italic'); this.page.needsUpdate = true; },
  step(g, t, dt) { this.tell(t); eye(g, 24, .2); if (t > 3 && t < 4.8) this.paint(t); },
  cam(g, t) { const V = this.V, c = g.orbit.cam, k = smooth(.5, 3.9, t), into = smooth(6.3, 8.1, t), end = smooth(3.8, 7, t); this.city.x = smooth(.7, 2, t); this.city.z = 1 - smooth(.4, 2.2, t); this.canal.z = smooth(7, 8, t);
    const a = new V(6, 2.99, -8.7), b = new V(0, 22.4 - 1.6 * end, -4 + .9 * end), at = new V(0, 0, -8.8 + 1.8 * end), z = new V(-6, 2.99, -14), l = new V(6, 0, -8.7).lerp(at, k), p = c.position; p.lerpVectors(a, b, k); p.y = a.y * (b.y / a.y) ** k; if (into > 0) { const y = p.y * (z.y / p.y) ** into; p.lerp(z, into ** .8); p.y = y; l.lerp(new V(-6, 0, -14), into ** .6); }
    c.up.set(0, 0, -1); c.lookAt(l); c.fov = 46; c.near = .06; c.updateProjectionMatrix(); c.updateMatrixWorld(); } };

// Somebody sits down under the lanterns, and there is nothing left to do but look.
SHOTS.bench = { w: 2, secs: 18.4, pre: 3, log: [],
  init(g) { film(g); g.script = null; const V = this.V = g.walker.pos.constructor, R = g.rest, s = this.s = R.places[4], side = this.side = s.front ?? 1; this.z = new V().setFromMatrixColumn(s.m, 2).normalize().multiplyScalar(side); this.x = new V().setFromMatrixColumn(s.m, 0).normalize(); g.put(new V(-2.4, 0, side * (s.d / 2 + 1.1)).applyMatrix4(s.m), this.x.clone(), new V(0, 1, 0)); this.sat = false;
    // somebody comes along with a lamp, bows, and stays to look at the moon as well
    const L = (x, z) => new V(x, 0, side * z).applyMatrix4(s.m), D = g.world.debug ?? (g.update(1 / 60), g.world.debug), path = [L(5.2, 6), L(3.2, 3.4), L(.7, 2.5)], moon = L(20, -12); let i = 0; const p = path[0].clone(); stilt(D.wicks[0], (gm, dt) => { const t = this.t ?? -3; if (t > .2 && i < path.length - 1) { const d = path[i + 1].clone().sub(p); if (d.length() < .1) i++; else p.addScaledVector(d.normalize(), Math.min(.8, .4 + t) * dt); return { p, look: path[Math.min(i + 1, path.length - 1)].clone().addScaledVector(d, 2), speed: .75 }; } this.there ??= t; const was = t - this.there; return { p, look: i ? was < 5 ? gm.walker.pos : moon : path[1], bow: i && was > .5 && was < 3.6 ? .85 : 0 }; });
    /* and somebody much larger stands in the lake behind the tree */ D.wader.u = 9 / 160; D.wader.first = true; },
  step(g, t, dt) { this.t = t; const V = this.V, k = g.walker, s = this.s, R = g.rest, at = new V(0, 0, this.side * (s.d / 2 + .5)).applyMatrix4(s.m), to = at.clone().sub(k.pos).setY(0);
    if (!this.sat) { if (t < -.6) g.script = () => ({ wish: new V() }); else if (to.length() > .2) g.script = () => ({ wish: to.clone().normalize().multiplyScalar(.75) }); else { this.sat = true; g.script = null; R.on = s; R.side = this.side; R.t = 0; R.rising = R.free = false; R.from.copy(k.pos); R.to.set(0, 0, this.side * (s.d / 2 - .2)).applyMatrix4(s.m); this.log.push(['sat', +t.toFixed(2)]); } }
    const o = g.orbit, e = smooth(-3, 14, t); eye(g, 5.6 + 3.4 * e, .12 - .125 * e); turn(o, this.z.clone().applyAxisAngle(new V(0, 1, 0), -.7 + 2.4 * e), 1 - Math.exp(-dt * 8));   // until the moon is there as well
    } };

/** What stands over it, after what the game says about itself: from, to, and the line. Times are those of the whole film. */
window.TITLES = [[.5, 3.3, 'What would you give to walk through impossible worlds?'], [3.8, 7.6, 'To climb a staircase that never ends.'], [10.4, 14.7, 'To follow a canal downhill, back to where it began.'], [15.4, 19.7, 'To step into a drawing.'],
  [20.5, 24.7, 'To cross a meadow that has only one side.'], [25.5, 29.7, 'To leave a town, and find it inside itself.'], [31, 37, 'To discover that down is merely a matter of perspective.'],
  [46.3, 48.5, 'Give in to the vibes.'], [48.8, 51, 'Embrace the exponentials.'], [51.3, 53.5, 'Enjoy the scenery.'], [54.6, 57.4, 'And relax.']];
/** And how it ends. */
window.ENDS_WITH = [58.3, 'Impossibilia', 'Free, in your browser:  dashorst.github.io/impossibilia', 'Directed by Martijn Dashorst. Made by Claude, an AI.'];
/** Six impossibilities, one in every place, as there are six in every place of the game. This is when each of them happens. */
window.FINDS = [5.6, 13.6, 17.5, 23.3, 28.5, 35.5];
/** When a tile is picked up. */
window.TILE = 36.45;

/*
 * The score: one tune in quavers from the first picture to the last. A phrase, its answer, its slower self below, its mirror above and chords over it, in A, by way of D and E back to A an
 * octave higher. Up the tower the bass is gone and everything else goes up; with the ground it is there again. On the bench the same tune takes its time.
 */
window.SCORE = (a, c) => a.on('score', () => {
  const hz = (m) => 440 * 2 ** ((m - 69) / 12), scale = [0, 2, 4, 7, 9], at = (root, d) => root + scale[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5), M = [0, 2, 4, 3, 5, 4, 2, 1], N = [2, 4, 5, 7, 5, 4, 3, 2], L = .5, UP = 32.5, DOWN = 35.5, REST = 45.5, END = 58.5;
  const glass = (m, t, len, vol, pan = 0) => a.tone(hz(m), t, len, vol, { fm: [3.01, .5], pan, wet: .8, dry: .35 }), pluck = (m, t, len, vol, pan = 0) => { a.tone(hz(m), t, len, vol, { type: 'triangle', pan, wet: .5, dry: .5 }); a.tone(hz(m) * 2.001, t, len * .4, vol * .3, { pan, wet: .4 }); }, reed = (m, t, len, vol, pan = 0, attack = .5) => { a.tone(hz(m), t, len, vol, { type: 'triangle', attack, pan, wet: .8, dry: .3 }); a.tone(hz(m) * 1.003, t, len, vol * .7, { attack: attack * 1.2, pan: -pan, wet: .8, dry: .3 }); };
  // from, to, the root, and what sings: the tune, its slower self, its mirror, the high one, the bass, the chords
  const parts = [[0, 4, 45, 'tune'], [4, 8, 45, 'tune slow bass'], [8, 15, 45, 'tune slow mirror bass high'], [15, 20, 50, 'tune slow mirror bass high'], [20, 25, 52, 'tune slow mirror bass high chords'], [25, UP, 57, 'tune slow mirror bass high chords'], [UP, DOWN, 57, 'tune slow mirror high chords lift'], [DOWN, REST, 57, 'tune slow mirror bass high chords'], [REST, END, 57, 'calm slow']];
  let b = 0; for (const [from, to, root, all] of parts) { const has = (w) => all.includes(w), up = root + 12, first = b, n = Math.round((to - from) / L), low = root > 52 ? root - 12 : root; if (has('bass')) reed(low - (low > 45 ? 12 : 0), from, to - from + .5, .06, 0, .06);
    for (let i = 0; i < n; i++, b++) { const t = from + i * L, bar = b >> 3, T = bar % 4 === 2 ? N : M, d = T[b % 8], k = Math.max(0, (t - 20) / 16);
      if (has('calm')) { if (b % 2 === 0) glass(at(up, T[(b >> 1) % 8]), t, L * 8, .06, -.3); if (b % 8 === 0) { reed(at(low - 12, [0, 3, 1, 4][bar % 4]), t, 4.4, .05, 0, .5); for (const q of [0, 2, 4]) glass(at(up, T[(b >> 1) % 8] + q), t + .02, L * 10, .02, (q - 2) * .3); } }
      else pluck(at(up, d), t, L * 3, .08 * (root < 50 ? 1.1 : 1), -.3);
      if (has('slow') && b % 2 === 0) glass(at(root < 50 ? up : root, M[(b >> 1) % 8]), t, L * 5, .055, .3);
      if (has('mirror') && b % 2 === 1) pluck(at(up, 7 - M[(b >> 1) % 8]), t, L * 3, .032, .5);
      if (has('high')) glass(at(up, M[(b + 5) % 8] + 5), t, L * 2, root < 50 ? .014 : .019, -.6);
      if (has('bass') && b % 2 === 0) reed(at(low - (low > 45 ? 12 : 0), (b >> 1) % 5), t, L * 3, .042, 0, .02);
      if (has('chords') && b % 4 === 0) for (const q of [0, 2, 4]) glass(at(up, d + q), t, L * 6, .026 * (1 + Math.min(.6, k * .6)), (q - 2) * .3);
      if (has('lift')) { glass(at(up + 12, d), t + L / 2, L * 3, .03, .4); if (b % 4 === 2) for (const q of [0, 2, 4]) glass(at(up + 12, d + q), t, L * 6, .014, (2 - q) * .3); } } }
  for (let i = 0; i < 10; i++) glass(at(69, i), DOWN + i * .0625, 5, .022, (i % 2 ? 1 : -1) * .4); reed(33, DOWN, 6, .1, 0, .02);   // and there is the ground
  for (const [i, m] of [33, 45, 57, 64, 69, 73, 76, 81].entries()) glass(m, END + i * .05, 6, .045, (i - 3.5) * .15); reed(33, END, 5, .09, 0, .02);
  // the tile, light and quick
  [0, 2, 4, 7].forEach((d, i) => glass(at(81, d), TILE + i * .06, 2.4, .034, .2 - i * .15));
  // and every find rings, a step higher each time
  FINDS.forEach((t, i) => { glass(at(69, i), t, 5, .055, .1); glass(at(69, i) + 12, t + .09, 4, .03, -.2); glass(at(69, i + 2), t + .18, 4, .026, .3); });
  const g = a.out.gain; g.cancelScheduledValues(0); g.setValueAtTime(.8, 0);
});
