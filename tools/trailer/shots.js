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

// Close behind them up the first flight, and then back until all four are in the picture: they have been round, and only ever went up.
// The building is joined anew at every half flight, which is not to be seen from afar: at a walk they are not there yet when it ends.
SHOTS.stair = { w: 1, secs: 8, pre: 3, sings: true, log: [],
  init(g) { film(g); const V = this.V = g.walker.pos.constructor, D = [new V(1, 0, 0), new V(0, 0, 1), new V(-1, 0, 0), new V(0, 0, -1)], leg = g.world.route[2];
    // on and on: straight up a flight, and to the right on every landing
    const round = (gm) => { const p = g.world.debug.place, e = (((p.on === 'flight' ? Math.floor(p.s) : p.base) % 4) + 4) % 4, out = D[(e + 3) % 4]; return { wish: D[e].clone().addScaledVector(out, p.on === 'flight' ? -p.v * .4 : -p.q.dot(out) * 1.5).normalize() }; };
    let on = false; g.script = walkOn(g, [g.world.route[0], g.world.route[1], (gm, dt) => (on ||= !leg(gm, dt)) ? round(gm) : leg(gm, dt)]);
    pass(g, 90, () => (g.world.debug?.place?.s ?? 0) >= 5.3); g.orbit.dir.copy(D[1]); },
  step(g, t, dt) { const V = this.V, o = g.orbit, a = Math.PI / 2 * (smooth(.2, 2.4, t) + smooth(1.8, 4.8, t)), k = smooth(1.4, 7.4, t); eye(g, 4.4 * (44 / 4.4) ** k, .2 + .06 * k + .52 * smooth(3.6, 7.3, t)); turn(o, new V(-Math.sin(a), 0, Math.cos(a)), 1 - Math.exp(-dt * 7)); if (Math.abs(t % 1) < dt) this.log.push([+t.toFixed(1), g.world.debug.place.on, g.world.debug.place.s?.toFixed(2)]); } };

// Through the gate, and up over the water that runs down all the way round to its own source.
SHOTS.canal = { w: 1, secs: 7, pre: 2, log: [],
  init(g) { film(g); const T = g.world.gate; g.save.found.stair = g.world.wonders.slice(0, 4).map((w) => w.id); T.part = 1; const t = T.stance(g); g.put(t.p.clone().addScaledVector(t.fwd, -8.6), t.fwd, t.up); const h = g.world.collider.cast(g.walker.pos.clone().addScaledVector(t.up, 1.2), t.up.clone().negate(), 4); if (h) g.walker.pos.copy(h.p); g.script = () => ({ wish: t.fwd.clone() }); g.orbit.want = g.orbit.dist = 4.6; },
  step(g, t, dt) { const o = g.orbit; if (g.index !== 1) return; if (this.at === undefined) { film(g); this.at = t; const R = g.world.route, f = g.walker.fwd.clone(); g.script = walkOn(g, [...R.slice(2, 5), () => ({ wish: f.clone() })]); this.d0 = o.dist; this.log.push(['in', +t.toFixed(2), o.dir.toArray().map((v) => +v.toFixed(2))]); }
    const k = smooth(.5, 4.6, t - this.at); eye(g, this.d0 * (44 / this.d0) ** k, o.pitch + (.2 + .36 * k - o.pitch) * (1 - Math.exp(-dt * 3))); o.dir.applyAxisAngle(o.up, dt * .34 * k); } };

// Into the page, and on along it with no thickness left.
SHOTS.paper = { w: 8, secs: 5, pre: 2, log: [],
  init(g) { film(g); const V = this.V = g.walker.pos.constructor; g.put(new V(16.4, 0, 37.4), new V(-.2, 0, 1).normalize()); const R = g.world.route, i = R.findIndex((q) => q.x === 14 && q.z === 47); g.script = walkOn(g, R.slice(i, i + 3)); this.dir = new V(-.93, 0, .36); this.was = g.walker.pos.clone(); },
  step(g, t, dt) { const V = this.V, k = g.walker, o = g.orbit, go = k.pos.clone().sub(this.was).setY(0); this.was.copy(k.pos);
    // before the sheet they walk on, a little ahead of them, on the side they came from
    if (g.world.whole && go.length() > .2 * dt) { go.normalize(); const n = new V(go.z, 0, -go.x); this.side ??= Math.sign(n.dot(this.dir)) || 1; this.dir.lerp(n.multiplyScalar(this.side).addScaledVector(go, .45).normalize(), 1 - Math.exp(-dt * 2.6)).normalize(); }
    eye(g, 6.4, .1); turn(o, this.dir, 1 - Math.exp(-dt * 6)); if (Math.abs(t % .5) < dt) this.log.push([+t.toFixed(1), !!g.world.whole, k.pos.x.toFixed(1), k.pos.z.toFixed(1)]); } };

// Round the strip from its noon to its midnight.
SHOTS.meadow = { w: 5, secs: 5, pre: 2, log: [],
  init(g) { film(g); g.script = walkOn(g, g.world.route); pass(g, 3); },
  step(g, t, dt) { const k = smooth(.5, 4, t), o = g.orbit; eye(g, 6 * (80 / 6) ** k, .12 + .3 * k); if (t < .6) turn(o, g.walker.fwd, 1 - Math.exp(-dt * 3)); else o.dir.applyAxisAngle(o.up, -dt * .78 * smooth(1.2, 2.6, t) * (1 - .7 * smooth(4, 5, t))); } };

// Out of the town and past the same town, larger.
SHOTS.town = { w: 6, secs: 5, pre: 2, log: [],
  init(g) { film(g); g.script = walkOn(g, g.world.route); pass(g, 1); },
  // from where the eye is now, for the place takes a whole town off that whenever it is far enough out
  step(g, t, dt) { const o = g.orbit, go = smooth(.3, 1.7, t); eye(g, (t < 0 ? 5.5 : o.dist) * Math.exp(1.12 * go * dt), .16 + .5 * smooth(.4, 2, t)); turn(o, g.walker.fwd, (1 - smooth(.1, 1, t)) * (1 - Math.exp(-dt * 3))); o.dir.applyAxisAngle(o.up, dt * .25 * smooth(.3, 1.3, t)); } };

// Off the board, down the whole street, and onto the same board.
SHOTS.city = { w: 4, secs: 8, pre: 3, log: [],
  init(g) { film(g); const V = g.walker.pos.constructor, p = g.world.leads(g).fall, z = new V(0, 0, 1), up = g.walker.up.clone(); let best = null; for (const d of [new V(1, 0, 0), new V(-1, 0, 0), new V(0, 1, 0), new V(0, -1, 0), z, z.clone().negate()]) if (Math.abs(d.dot(up)) < .1) { const h = [.5, 1, 1.5, 2].every((q) => g.world.collider.cast(p.clone().addScaledVector(d, q).addScaledVector(up, .6), up.clone().negate(), 1)); if (h && !g.world.collider.cast(p.clone().addScaledVector(d, 2.8).addScaledVector(up, .6), up.clone().negate(), 3)) best = d; }
    this.d = best; this.log.push(p.toArray().map((v) => +v.toFixed(1)), up.toArray(), best?.toArray()); g.put(p.clone().addScaledVector(best, -1.2).addScaledVector(up, .2), best, up); g.script = () => ({ wish: new V() }); this.p = p; this.up = up; this.jumped = false; },
  pace(t) { return this.air ? .605 : 1; },
  // in the air there is nothing but the rain
  after(g, t, dt) { this.hush = (this.hush ?? 1) + ((this.air ? 0 : 1) - (this.hush ?? 1)) * (1 - Math.exp(-dt * (this.air ? 14 : 5))); for (const [k, b] of Object.entries(audio.buses)) b.gain.value *= k === 'rain' ? .45 + .55 * this.hush : this.hush; },
  step(g, t, dt) { const V = g.walker.pos.constructor, k = g.walker, o = g.orbit, far = k.pos.clone().sub(this.p).dot(this.d); if (t > .2 && !this.jumped) g.script = () => { const go = far > 1.7; if (go) this.jumped = true; return { wish: this.d.clone(), jump: go }; }; else if (this.jumped) g.script = () => ({ wish: k.grounded || k.airTime > .35 ? new V() : this.d.clone() });
    if (this.jumped && !k.grounded && !this.air) { this.air = true; this.t0 = t; this.log.push(['off', +t.toFixed(2)]); } if (this.air && k.grounded) { this.air = false; this.t1 = t; this.log.push(['down', +t.toFixed(2)]); }
    const dive = this.t0 === undefined ? 0 : smooth(this.t0 + .1, this.t0 + 1.1, t) * (this.t1 === undefined ? 1 : 1 - smooth(this.t1, this.t1 + 1.6, t)); const down = this.t1 === undefined ? 0 : smooth(this.t1, this.t1 + 1.6, t); eye(g, 5 + 1.6 * dive - 1.2 * down, .24 + .86 * dive + .56 * down); if (this.t1 !== undefined && t > 6.9) g.print = 'ink'; turn(o, this.d, 1 - Math.exp(-dt * 4)); } };

// The City is one of ten prints on a page, and the walker a drawing between them.
SHOTS.folio = { w: 12, secs: 10.6, pre: 2, log: [],
  init(g) { const V = g.walker.pos.constructor, keys = ['stair', 'canal', 'house', 'city', 'meadow', 'town', 'disc', 'paper', 'gyroid', 'tower']; g.save.plates = keys.map((k) => [k, '#888888']); for (const k of keys) g.save.found[k] = Array(6).fill('x'); const open = g.open.bind(g); g.open = (i) => i !== 10 && open(i); g.load(11); film(g); this.V = V;
    g.world.scene.traverse((o) => { const u = o.material?.uniforms; if (u?.uAt && u.uInk) { if (Math.abs(u.uAt.value.x - 9.6) < .1) o.visible = false; if (u.uAt.value.x === 6 && Math.abs(u.uAt.value.y + 8.7) < .1) this.city = u.uInk.value; } if (u?.tPage) this.page = u.tPage.value; if (o.geometry?.parameters?.height === .045) o.position.y = -9; });
    g.put(new V(-13.5, 0, -4.5), new V(1, 0, 0), new V(0, 0, -1)); g.script = () => ({ wish: new V(t0 > 1.9 && t0 < 8.4 ? 1 : 0, 0, 0) }); let t0 = -9; this.tell = (t) => { t0 = t; }; this.paint(0); },
  /** What the page says at the end is written on the page itself. */
  paint(t) { const c = this.page.image, x = c.getContext('2d'), P = 96, F = '"Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif', at = (u, up) => [(u + 16) * P, (18 - up) * P]; if (!this.clean) { this.clean = true; } x.fillStyle = '#f1e6cf'; const [a, b] = at(-1.2, 4.75); x.fillRect(a, b, 16.4 * P, 4.1 * P);
    x.textAlign = 'left'; const line = (s, u, up, size, k, font = '') => { x.globalAlpha = k; x.fillStyle = '#2a2320'; x.font = `${font} ${size * P}px ${F}`; x.fillText(s, ...at(u, up)); x.globalAlpha = 1; };
    line('Ten places that cannot exist.', -.9, 3.25, 1.08, smooth(4.4, 5.1, t), 'italic'); line('Free, in your browser:  dashorst.github.io/impossibilia', -.9, 2.12, .64, smooth(5.2, 5.8, t)); line('Made by Claude, an AI. Steered and played by a human.', -.9, 1.2, .58, smooth(5.9, 6.5, t), 'italic'); this.page.needsUpdate = true; },
  step(g, t, dt) { this.tell(t); eye(g, 24, .2); if (t > 4.2 && t < 6.7) this.paint(t); },
  cam(g, t) { this.city.x = smooth(.7, 2, t); const V = this.V, c = g.orbit.cam, k = smooth(.5, 4.8, t), a = new V(6, 2.99, -8.7), end = smooth(4.4, 9, t), b = new V(0, 23.4 - 2.8 * end, -4.4 + 1.5 * end), at = new V(0, 0, -9.2 + 2.6 * end); c.position.lerpVectors(a, b, k); c.position.y = a.y * (b.y / a.y) ** k; const l = new V(6, 0, -8.7).lerp(at, k); c.up.set(0, 0, -1); c.lookAt(l); c.fov = 46; c.near = .06; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.city.z = 1 - smooth(.4, 2.4, t); } };

/*
 * The score: one tune in quavers from the first picture to the last. A phrase, its answer, its slower self below, its mirror above and chords over it, in A, by way of D and E back to A an
 * octave higher. In the fall the bass is gone and everything else goes up; with the board it is there again.
 */
window.SCORE = (a, c) => a.on('score', () => {
  const hz = (m) => 440 * 2 ** ((m - 69) / 12), scale = [0, 2, 4, 7, 9], at = (root, d) => root + scale[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5), M = [0, 2, 4, 3, 5, 4, 2, 1], N = [2, 4, 5, 7, 5, 4, 3, 2], L = .5, OFF = 31.27, DOWN = 36, END = 46;
  const glass = (m, t, len, vol, pan = 0) => a.tone(hz(m), t, len, vol, { fm: [3.01, .5], pan, wet: .8, dry: .35 }), pluck = (m, t, len, vol, pan = 0) => { a.tone(hz(m), t, len, vol, { type: 'triangle', pan, wet: .5, dry: .5 }); a.tone(hz(m) * 2.001, t, len * .4, vol * .3, { pan, wet: .4 }); }, reed = (m, t, len, vol, pan = 0, attack = .5) => { a.tone(hz(m), t, len, vol, { type: 'triangle', attack, pan, wet: .8, dry: .3 }); a.tone(hz(m) * 1.003, t, len, vol * .7, { attack: attack * 1.2, pan: -pan, wet: .8, dry: .3 }); };
  // from, to, the root, and what sings: the tune, its slower self, its mirror, the high one, the bass, the chords
  const parts = [[0, 4, 45, 'tune'], [4, 8, 45, 'tune slow bass'], [8, 15, 45, 'tune slow mirror bass high'], [15, 20, 50, 'tune slow mirror bass high'], [20, 25, 52, 'tune slow mirror bass high chords'], [25, 31, 57, 'tune slow mirror bass high chords'], [31, 36, 57, 'tune slow mirror high chords lift'], [36, END, 57, 'tune slow mirror bass high chords']];
  let b = 0; for (const [from, to, root, all] of parts) { const has = (w) => all.includes(w), up = root + 12, first = b, n = Math.round((to - from) / L), low = root > 52 ? root - 12 : root; if (has('bass')) reed(low - (low > 45 ? 12 : 0), from, to - from + .5, .06, 0, .06);
    for (let i = 0; i < n; i++, b++) { const t = from + i * L, bar = b >> 3, T = bar % 4 === 2 ? N : M, d = T[b % 8], k = Math.max(0, (t - 20) / 16);
      pluck(at(up, d), t, L * 3, .08 * (root < 50 ? 1.1 : 1), -.3);
      if (has('slow') && b % 2 === 0) glass(at(root < 50 ? up : root, M[(b >> 1) % 8]), t, L * 5, .055, .3);
      if (has('mirror') && b % 2 === 1) pluck(at(up, 7 - M[(b >> 1) % 8]), t, L * 3, .032, .5);
      if (has('high')) glass(at(up, M[(b + 5) % 8] + 5), t, L * 2, root < 50 ? .014 : .019, -.6);
      if (has('bass') && b % 2 === 0) reed(at(low - (low > 45 ? 12 : 0), (b >> 1) % 5), t, L * 3, .042, 0, .02);
      if (has('chords') && b % 4 === 0) for (const q of [0, 2, 4]) glass(at(up, d + q), t, L * 6, .026 * (1 + Math.min(.6, k * .6)), (q - 2) * .3);
      if (has('lift')) { glass(at(up + 12, d), t + L / 2, L * 3, .03, .4); if (b % 4 === 2) for (const q of [0, 2, 4]) glass(at(up + 12, d + q), t, L * 6, .014, (2 - q) * .3); } } }
  // the air goes by for as long as they fall
  { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = a.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(260, OFF); f.frequency.exponentialRampToValueAtTime(1500, DOWN); g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(.0005, OFF); g.gain.exponentialRampToValueAtTime(.08, DOWN - .1); g.gain.linearRampToValueAtTime(0, DOWN + .05); s.connect(f).connect(g).connect(c.destination); s.start(OFF); s.stop(DOWN + .1); }
  for (let i = 0; i < 10; i++) glass(at(69, i), DOWN + i * .0625, 5, .022, (i % 2 ? 1 : -1) * .4); reed(33, DOWN, 6, .1, 0, .02);   // and there is the ground
  for (const [i, m] of [33, 45, 57, 64, 69, 73, 76, 81].entries()) glass(m, END + i * .05, 6, .045, (i - 3.5) * .15); reed(33, END, 5, .09, 0, .02);
  const g = a.out.gain; g.cancelScheduledValues(0); g.setValueAtTime(.8, 0);
});
