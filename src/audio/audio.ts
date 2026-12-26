import type { Game } from '../engine/game';
import { rng } from '../engine/noise';

/** Levels 0..1 for the synthesised layers a world can ask for. */
export interface Ambience { wind?: number; water?: number; surf?: number; leaves?: number; birds?: number; crickets?: number; bells?: number; city?: number; rain?: number; clock?: number; paper?: number; choir?: number; drips?: number; deep?: number; fire?: number; frogs?: number; harbour?: number }
export interface Ambience { tram?: number; neon?: number; voices?: number }
export type Step = 'stone' | 'grass' | 'wood' | 'metal' | 'paper' | 'soft' | 'snow' | 'sand' | 'glass' | 'wet';
export interface Score { root: number; scale: number[]; tempo: number; tone: 'glass' | 'reed' | 'pluck'; }

/** Original material: ten moods for one generative canon. Root is a MIDI note. */
/** `amb` holds the loudest each layer gets; a world's `sound` hook turns them down by place and hour. */
const PLAN: Record<string, { amb: Ambience; score: Score; step: Step }> = {
  stair: { amb: { wind: .5, leaves: .6, birds: .5, bells: .5, water: .35 }, score: { root: 50, scale: [0, 2, 4, 7, 9], tempo: 50, tone: 'glass' }, step: 'stone' },
  canal: { amb: { water: .8, birds: .4, leaves: .4, crickets: .5, frogs: .6 }, score: { root: 53, scale: [0, 2, 5, 7, 10], tempo: 46, tone: 'pluck' }, step: 'stone' },
  house: { amb: { wind: .45, clock: .7, paper: .3, deep: .3, water: .5, crickets: .4, leaves: .4, fire: .5 }, score: { root: 45, scale: [0, 2, 3, 7, 8], tempo: 54, tone: 'reed' }, step: 'wood' },
  city: { amb: { city: .8, rain: .6, deep: .3, tram: .7, neon: .5, voices: .7, water: .5, bells: .5 }, score: { root: 48, scale: [0, 3, 5, 7, 10], tempo: 58, tone: 'glass' }, step: 'stone' },
  meadow: { amb: { wind: .35, leaves: .4, birds: .7, crickets: .6, water: .7 }, score: { root: 55, scale: [0, 2, 4, 6, 9], tempo: 44, tone: 'pluck' }, step: 'grass' },
  town: { amb: { surf: .7, wind: .6, birds: .3, bells: .2, water: .6, harbour: .6 }, score: { root: 52, scale: [0, 2, 4, 7, 11], tempo: 52, tone: 'glass' }, step: 'stone' },
  disc: { amb: { deep: .8, drips: .4, choir: .3 }, score: { root: 43, scale: [0, 2, 6, 7, 11], tempo: 38, tone: 'glass' }, step: 'soft' },
  paper: { amb: { paper: .8, clock: .35 }, score: { root: 57, scale: [0, 2, 3, 5, 7], tempo: 62, tone: 'pluck' }, step: 'paper' },
  gyroid: { amb: { choir: .7, drips: .6, deep: .6, water: .6, wind: .4, crickets: .4 }, score: { root: 46, scale: [0, 2, 4, 6, 8, 10], tempo: 36, tone: 'reed' }, step: 'soft' },
  tower: { amb: { wind: .6, birds: .6, crickets: .5, bells: .3, leaves: .6, water: .5, fire: .5 }, score: { root: 50, scale: [0, 2, 3, 7, 9], tempo: 48, tone: 'reed' }, step: 'stone' },
};
type Chan = 'place' | 'score' | 'self';
/** Decibels that bring each world's ambience near -27 LUFS and its score near -29. Measured with tools/record.mjs. */
const LEVEL: Record<string, [place: number, score: number]> = {
  stair: [15, 9], canal: [10, 14], house: [18, 13.5], city: [7.5, 9], meadow: [8, 13.5], town: [12, 9.5], disc: [16, 9.5], paper: [24, 13], gyroid: [19, 14], tower: [15, 15.5],
};
/** The finale passes through the other ten. It has every layer of theirs, each as loud as the loudest of them has it. */
const TEN = Object.keys(PLAN), CODA = 15;
/** At home a world's layers take turns. In the finale they sound together, so each is turned to -27 LUFS once more, without the layers that only blur it. */
const PASSING: Record<string, [db: number, ...without: (keyof Ambience)[]]> = { stair: [-5], canal: [-3], house: [.5, 'water', 'crickets', 'leaves'], city: [-1, 'water', 'bells'], meadow: [0], town: [-7], disc: [3], paper: [4], gyroid: [-9.5, 'wind', 'crickets'], tower: [-4, 'crickets', 'water'] };
const within = (key: string, k: keyof Ambience) => { const [db, ...without] = PASSING[key]; return without.includes(k) ? 0 : (PLAN[key].amb[k] ?? 0) * 10 ** ((LEVEL[key][0] + db - CODA) / 20); };
const ALL: Ambience = {}; for (const w of TEN) for (const k of Object.keys(PLAN[w].amb) as (keyof Ambience)[]) ALL[k] = Math.max(ALL[k] ?? 0, within(w, k));
PLAN.coda = { amb: ALL, score: { root: 48, scale: [0, 2, 4, 7, 9, 11], tempo: 56, tone: 'pluck' }, step: 'soft' }; LEVEL.coda = [CODA, 14.5];
PLAN.folio = { amb: { paper: .6, clock: .3 }, score: { root: 52, scale: [0, 2, 4, 7, 9], tempo: 46, tone: 'pluck' }, step: 'paper' }; LEVEL.folio = [24, 11];
/** What one of the ten worlds asks of the finale's layers. */
export const heardIn = (key: string): Partial<Record<keyof Ambience, number>> => Object.fromEntries((Object.keys(ALL) as (keyof Ambience)[]).map((k) => [k, within(key, k) / ALL[k]!]));
/** Seconds after which a chime no longer tells on the ones that follow. */
const WEAR = 30;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class Audio {
  private c: AudioContext | null = null; private out!: GainNode;
  /** Three groups with a level of their own: the place, the score, and what the walker does. `ch` is the one being played into. */
  private chans!: Record<Chan, { dry: GainNode; wet: GainNode }>; private ch!: { dry: GainNode; wet: GainNode }; private noise!: AudioBuffer;
  private layers: { g: GainNode; stop: () => void }[] = []; private timers: { at: number; every: () => number; f: (t: number) => void }[] = [];
  private live: Ambience = {}; private buses: Partial<Record<keyof Ambience, GainNode>> = {}; private kind: keyof Ambience = 'wind'; private key = 'stair'; private beat = 0; private nextBeat = 0; private R = rng(99); private motif: number[] = []; muted = false; private foot = 0; private side = 1; /** Chimes still sounding. A chord is hardly louder than one note. */ private rung = 0; private rungAt = 0; /** How much has been chiming lately. The more, the softer the next one: who walks up and down a stair that sings hears it and stops hearing it. */ private worn = 0;
  constructor(private g: Game) {
    g.input.onPress.push(() => { if (g.world) this.start(); });
    g.on('enter', (e) => { this.key = e.world.key; if (this.c) this.scene(); });
    const own = (f: () => void) => { if (this.c) this.on('self', f); };
    g.on('wonder', () => own(() => this.found())); g.on('tessera', (e) => own(() => this.tile(e.count))); g.on('land', (e) => own(() => this.step(Math.min(1, e.speed * .12 + .4)))); g.on('complete', () => own(() => this.found(12))); g.on('framed', () => own(() => this.found(5))); g.on('sheet', () => own(() => { const t = this.c!.currentTime; for (let i = 0; i < 9; i++) this.burst(t + i * .07 + Math.random() * .04, .16 + Math.random() * .1, .02 + .012 * Math.sin(i / 8 * Math.PI), 2600 + i * 260, 1.1, { wet: .3, pan: -.2 + i * .05 }); })); g.on('chime', (e) => own(() => this.chime(e.note, e.far, e.level))); g.on('flutter', (e) => own(() => this.flutter(e.count)));
  }
  private start() {
    if (this.c) { if (this.c.state !== 'running') void this.c.resume(); return; }
    const c = this.c = new AudioContext(); this.out = c.createGain(); this.out.gain.value = 0; this.out.gain.linearRampToValueAtTime(this.muted ? 0 : .8, c.currentTime + 3);
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; this.out.connect(lim).connect(c.destination);
    const n = c.sampleRate * 4; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 4.5, c.sampleRate); for (let k = 0; k < 2; k++) { const b = ir.getChannelData(k); let lp = 0; for (let i = 0; i < b.length; i++) { const t = i / b.length; lp += ((Math.random() * 2 - 1) - lp) * (.75 - t * .62); b[i] = lp * (1 - t) ** 3.2; } }
    const hall = c.createConvolver(), wet = c.createGain(); hall.buffer = ir; wet.gain.value = .9; hall.connect(wet).connect(this.out);
    const chan = () => { const o = { dry: c.createGain(), wet: c.createGain() }; o.dry.connect(this.out); o.wet.connect(hall); return o; }; this.chans = { place: chan(), score: chan(), self: chan() }; this.ch = this.chans.place; this.scene();
  }
  private on(k: Chan, f: () => void) { this.ch = this.chans[k]; f(); this.ch = this.chans.place; }
  mute() { this.muted = !this.muted; if (!this.c) return; const g = this.out.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(this.muted ? 0 : .8, t, .2); }

  /** Filtered noise bed with a slow swell. */
  private bed(level: number, type: BiquadFilterType, f: number, q: number, o: { lfo?: number; depth?: number; sweep?: number; pan?: number; wet?: number } = {}) {
    const c = this.c!, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = .8 + this.R() * .4; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(level, c.currentTime + 2.5);
    const l = c.createOscillator(), lg = c.createGain(), lf = c.createGain(); l.frequency.value = o.lfo ?? .09; lg.gain.value = level * (o.depth ?? .4); lf.gain.value = f * (o.sweep ?? .25); l.connect(lg).connect(g.gain); l.connect(lf).connect(b.frequency); const p = c.createStereoPanner(); p.pan.value = o.pan ?? 0;
    const bus = this.buses[this.kind]!; s.connect(b).connect(g).connect(p).connect(bus); if (o.wet) { const w = c.createGain(); w.gain.value = o.wet; bus.connect(w).connect(this.ch.wet); } s.start(0, this.R() * 3); l.start(); this.layers.push({ g, stop: () => { s.stop(); l.stop(); } });
  }
  /** A note that never stops, dulled by a filter: motors and transformers. */
  private drone(level: number, f: number, cut: number, o: { type?: OscillatorType; pan?: number; beat?: number; filter?: BiquadFilterType; q?: number } = {}) {
    const c = this.c!, b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), s = [f, f + (o.beat ?? .4)].map((x) => { const v = c.createOscillator(); v.type = o.type ?? 'sawtooth'; v.frequency.value = x; v.connect(b); v.start(); return v; }); b.type = o.filter ?? 'lowpass'; b.frequency.value = cut; b.Q.value = o.q ?? .7; g.gain.value = 0; g.gain.linearRampToValueAtTime(level, c.currentTime + 2.5); p.pan.value = o.pan ?? 0; b.connect(g).connect(p).connect(this.buses[this.kind]!); this.layers.push({ g, stop: () => s.forEach((v) => v.stop()) });
  }
  private tone(f: number, t: number, len: number, vol: number, o: { type?: OscillatorType; attack?: number; pan?: number; to?: number; wet?: number; dry?: number; fm?: [number, number] } = {}) {
    const c = this.c!, s = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), a = o.attack ?? .01; s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + len);
    if (o.fm) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = f * o.fm[0]; mg.gain.setValueAtTime(f * o.fm[1], t); mg.gain.exponentialRampToValueAtTime(.01, t + len * .6); m.connect(mg).connect(s.frequency); m.start(t); m.stop(t + len); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(vol * .0008, t + len); p.pan.value = o.pan ?? 0; s.connect(g).connect(p); if (o.dry !== 0) { const d = c.createGain(); d.gain.value = o.dry ?? .6; p.connect(d).connect(this.ch.dry); } const w = c.createGain(); w.gain.value = o.wet ?? .5; p.connect(w).connect(this.ch.wet); s.start(t); s.stop(t + len + .05);
  }
  private burst(t: number, len: number, vol: number, f: number, q: number, o: { type?: BiquadFilterType; pan?: number; wet?: number; to?: number } = {}) {
    const c = this.c!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.noise; b.type = o.type ?? 'bandpass'; b.frequency.setValueAtTime(f, t); if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + len); b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + len); p.pan.value = o.pan ?? 0;
    s.connect(b).connect(g).connect(p).connect(this.ch.dry); const w = c.createGain(); w.gain.value = o.wet ?? .15; p.connect(w).connect(this.ch.wet); s.start(t, Math.random() * 3.5, len + .05);
  }
  private every(f: (t: number) => void, a: number, b: number) { const e = () => a + this.R() * (b - a), kind = this.kind; this.timers.push({ at: this.c!.currentTime + e() * .6, every: e, f: (t) => { if ((this.live[kind] ?? 0) > .03) f(t); } }); }
  /** What follows belongs to this layer: its loudness follows the place. */
  private use(k: keyof Ambience) { this.kind = k; const g = this.buses[k] = this.c!.createGain(); g.connect(this.ch.dry); return this; }

  private scene() {
    const c = this.c!, p = PLAN[this.key] ?? PLAN.stair, a = this.live = { ...p.amb }, R = this.R, rp = () => R() * 1.6 - .8; const old = this.layers, gone = Object.values(this.buses); this.layers = []; this.timers = []; this.buses = {};
    const [pl, sc] = LEVEL[this.key] ?? [12, 12], db = { place: pl, score: sc, self: 13 }; for (const k of ['place', 'score', 'self'] as const) for (const g of [this.chans[k].dry, this.chans[k].wet]) g.gain.setTargetAtTime(10 ** (db[k] / 20), c.currentTime, .4);
    old.forEach((l) => { l.g.gain.cancelScheduledValues(c.currentTime); l.g.gain.setTargetAtTime(0, c.currentTime, .5); setTimeout(l.stop, 3000); }); setTimeout(() => gone.forEach((b) => b.disconnect()), 3000);
    if (a.wind) { this.use('wind'); this.bed(a.wind * .075, 'bandpass', 320, .7, { lfo: .07, depth: .7, sweep: .5, pan: -.3 }); this.bed(a.wind * .04, 'bandpass', 760, 1.6, { lfo: .11, depth: .8, sweep: .4, pan: .4 }); }
    if (a.leaves) this.use('leaves').bed(a.leaves * .028, 'highpass', 3600, .4, { lfo: .13, depth: .8, sweep: .2, pan: .2 });
    if (a.water) { this.use('water'); this.bed(a.water * .085, 'bandpass', 900, .5, { lfo: .3, depth: .2, sweep: .12, pan: -.2 }); this.bed(a.water * .045, 'bandpass', 2600, .7, { lfo: .5, depth: .25, sweep: .1, pan: .3 }); this.every((t) => this.tone(500 + R() * 900, t, .09, a.water! * .025, { to: 1100 + R() * 900, pan: rp(), wet: .2 }), .08, .5); }
    if (a.surf) { this.use('surf'); this.bed(a.surf * .1, 'lowpass', 700, .4, { lfo: .095, depth: .85, sweep: .55 }); this.bed(a.surf * .035, 'highpass', 2800, .4, { lfo: .095, depth: .95 }); this.every((t) => { const f = 1050 + R() * 250, q = rp(); for (let i = 0; i < 3; i++) this.tone(f, t + i * .34, .28, .012 * a.surf! / p.amb.surf!, { type: 'sawtooth', to: f * .62, pan: q, wet: .9, dry: .1 }); }, 9, 22); }
    if (a.rain) { this.use('rain'); this.bed(a.rain * .05, 'highpass', 2200, .3, { depth: .15 }); this.every((t) => this.burst(t, .04, a.rain! * .05, 2500 + R() * 3500, 6, { pan: rp() }), .03, .16); }
    if (a.city) { this.use('city'); this.bed(a.city * .12, 'lowpass', 190, .6, { lfo: .05, depth: .4 }); this.every((t) => { const f = 130 + R() * 60, q = rp(); this.tone(f, t, 5, .03 * a.city! / p.amb.city!, { type: 'sawtooth', attack: 2, to: f * 1.5, pan: q, wet: .8, dry: .05 }); }, 7, 15); this.every((t) => { const f = 720 + R() * 200, v = .012 * a.city! / p.amb.city!; this.tone(f, t, .9, v, { pan: rp(), wet: .9, dry: .1 }); this.tone(f, t + .3, .9, v, { pan: rp(), wet: .9, dry: .1 }); }, 8, 19); }
    if (a.birds) this.use('birds').every((t) => { const n = 2 + (R() * 5 | 0), f = 2300 + R() * 2200, q = rp(), v = a.birds! * .016; for (let i = 0; i < n; i++) { const k = f * (1 + (R() - .5) * .3); this.tone(k, t + i * (.09 + R() * .07), .1, v, { to: k * (1 + (R() - .4) * .4), pan: q, wet: .7, dry: .25 }); } }, 1.6, 6);
    if (a.crickets) { this.use('crickets'); const f = 4300; this.every((t) => { const q = rp(); for (let i = 0; i < 4; i++) this.tone(f + R() * 60, t + i * .045, .04, a.crickets! * .012, { pan: q, wet: .2 }); }, .35, .9); }
    if (a.bells) this.use('bells').every((t) => { const f = hz(p.score.root + 12 + p.score.scale[(R() * p.score.scale.length) | 0]); for (const [m, v] of [[1, 1], [2.02, .5], [2.74, .35], [5.2, .16]]) this.tone(f * m, t, 7 / m, a.bells! * .028 * v, { pan: rp() * .6, wet: 1, dry: .1 }); }, 11, 26);
    if (a.clock) { this.use('clock'); let k = 0; this.every((t) => this.burst(t, .03, a.clock! * .09, k++ % 2 ? 1500 : 2100, 9, { pan: -.4, wet: .35 }), 1, 1); this.every((t) => this.tone(92 + R() * 20, t, .5, a.clock! * .02, { type: 'triangle', to: 70, pan: rp(), wet: .6 }), 6, 17); }
    if (a.paper) this.use('paper').every((t) => { const q = rp(), n = 2 + (R() * 5 | 0); for (let i = 0; i < n; i++) this.burst(t + i * .11, .1, a.paper! * .035, 3200 + R() * 2400, 1.2, { pan: q, to: 2400 }); }, 1, 4);
    if (a.choir) this.use('choir').every((t) => { const m = p.score.root + 12 + p.score.scale[(R() * p.score.scale.length) | 0], q = rp() * .6; for (const d of [-.06, 0, .07]) this.tone(hz(m + d), t, 9, a.choir! * .012, { type: 'triangle', attack: 3.4, pan: q, wet: 1, dry: .15 }); }, 2.5, 5);
    if (a.drips) this.use('drips').every((t) => { const f = 900 + R() * 1400; this.tone(f, t, .12, a.drips! * .04, { to: f * 1.7, pan: rp(), wet: 1, dry: .15 }); }, .8, 4);
    if (a.deep) { this.use('deep'); this.bed(a.deep * .15, 'lowpass', 120, .8, { lfo: .04, depth: .5 }); this.every((t) => { const f = 70 + R() * 50; this.tone(f, t, 7, a.deep! * .04, { attack: 2, to: f * (.7 + R() * .8), pan: rp() * .5, wet: 1, dry: .1 }); }, 8, 18); }
    if (a.fire) { this.use('fire'); this.bed(a.fire * .06, 'lowpass', 260, .6, { lfo: .7, depth: .5 }); this.every((t) => this.burst(t, .02 + R() * .03, a.fire! * (.03 + R() * .08), 1200 + R() * 3000, 3, { pan: rp() * .4, wet: .1 }), .04, .32); }
    if (a.frogs) this.use('frogs').every((t) => { const f = 150 + R() * 170, q = rp(), n = 3 + (R() * 5 | 0), gap = .055 + R() * .05, v = a.frogs! * (.03 + R() * .04); for (let i = 0; i < n; i++) { this.burst(t + i * gap, .045, v, f * 5, 7, { pan: q, wet: .25 }); this.tone(f, t + i * gap, .05, v * .8, { type: 'triangle', to: f * 1.35, pan: q, wet: .3 }); } }, .5, 2.6);
    if (a.harbour) { this.use('harbour'); this.every((t) => { const f = 120 + R() * 70; this.tone(f, t, .7, a.harbour! * .03, { type: 'sawtooth', attack: .25, to: f * (.8 + R() * .5), pan: rp(), wet: .4, dry: .12 }); this.burst(t + .5, .06, a.harbour! * .07, 380, 3, { pan: rp(), wet: .2 }); }, 2.5, 7); this.every((t) => { const f = 2100 + R() * 500, q = rp(), n = 2 + (R() * 4 | 0); for (let i = 0; i < n; i++) this.tone(f, t + i * (.16 + R() * .09), .22, a.harbour! * .016, { pan: q, wet: .5, dry: .3 }); }, 3, 8); }
    if (a.tram) { this.use('tram'); this.drone(a.tram * .02, 58, 210, { beat: .7, pan: -.15 }); this.drone(a.tram * .013, 174, 520, { beat: 1.1, pan: .2 }); this.bed(a.tram * .024, 'bandpass', 420, .8, { lfo: 1.3, depth: .35, sweep: .1 }); this.every((t) => { for (const d of [0, .11]) this.burst(t + d, .05, a.tram! * .034, 640, 4, { wet: .2 }); }, .8, 1.05); }
    if (a.neon) { this.use('neon'); this.drone(a.neon * .03, 100, 1500, { beat: .15, filter: 'bandpass', q: 2.2, pan: .25 }); this.drone(a.neon * .02, 50, 300, { pan: -.2 }); this.every((t) => { const q = rp(), n = 1 + (R() * 4 | 0); for (let i = 0; i < n; i++) this.burst(t + i * (.03 + R() * .05), .02, a.neon! * .035, 4800, 5, { pan: q, wet: .1 }); }, 1.2, 5); }
    if (a.voices) { this.use('voices'); this.bed(a.voices * .03, 'bandpass', 480, 2.2, { lfo: .33, depth: .6, sweep: .2, pan: -.2 }); // talk through a wall: only the melody of it is left
      this.every((t) => { const low = R() < .55, f0 = low ? 105 + R() * 35 : 190 + R() * 60, q = rp() * .8, n = 3 + (R() * 6 | 0); let at = t, f = f0; for (let i = 0; i < n; i++) { const len = .09 + R() * .13, up = i === n - 1 ? (R() < .4 ? 1.25 : .78) : .92 + R() * .18; this.tone(f, at, len + .05, a.voices! * .023 * (.6 + R() * .5), { type: 'triangle', attack: .03, to: f * up, pan: q, wet: .35, dry: .45, fm: [2, .5] }); at += len + (R() < .15 ? .16 : .02); f = f0 * (.86 + R() * .35); } }, .7, 2.6);
      this.every((t) => { const f = 210 + R() * 130, q = rp(); for (let i = 0; i < 5; i++) this.tone(f * (1.2 - i * .06), t + i * .14, .1, a.voices! * .018, { type: 'triangle', attack: .02, pan: q, wet: .5, dry: .3, fm: [2, .7] }); }, 9, 24); }
    this.follow(1); this.beat = 0; this.nextBeat = c.currentTime + 2.5; this.motif = this.phrase();
  }
  private phrase() { const n = 8, o: number[] = []; let d = (this.R() * 4) | 0; for (let i = 0; i < n; i++) { o.push(this.R() < .26 ? -1 : d); d += [1, 1, 2, -1, -2, 1][(this.R() * 6) | 0]; } return o; }
  /** One beat of the canon: a phrase, its slower self below, its mirror above, and where more join in, the phrase again an octave up and chords under it, over a bass that rises for ever by fading in underneath. */
  private play(t: number) {
    const s = (PLAN[this.key] ?? PLAN.stair).score, n = s.scale.length, b = this.beat, note = (d: number) => s.root + s.scale[((d % n) + n) % n] + 12 * Math.floor(d / n), L = 60 / s.tempo;
    const v = (d: number, vol: number, pan: number, len: number) => { const f = hz(note(d)); if (s.tone === 'glass') this.tone(f, t, len, vol, { fm: [3.01, .5], pan, wet: .8, dry: .3 }); else if (s.tone === 'pluck') { this.tone(f, t, len * .7, vol * .9, { type: 'triangle', pan, wet: .6, dry: .4 }); this.tone(f * 2.001, t, len * .3, vol * .3, { pan, wet: .5 }); } else { this.tone(f, t, len, vol * .5, { type: 'triangle', attack: .25, pan, wet: .8, dry: .3 }); this.tone(f * 1.003, t, len, vol * .4, { attack: .3, pan: -pan, wet: .8, dry: .3 }); } };
    const m = this.motif, i = b % 8, sing = this.g.world.canon?.(this.g) ?? (b >= 16 ? 3 : b >= 8 ? 2 : 1); if (m[i] >= 0 || m[i] < -1) v(m[i] + n, .05, -.35, L * 3); if (sing >= 2 && b % 2 === 0) { const k = m[(b / 2 | 0) % 8]; if (k !== -1) v(k, .045, .3, L * 5); } if (sing >= 3 && b % 2 === 1) { const k = m[7 - ((b >> 1) % 8)]; if (k !== -1) v(n * 2 - 1 - k + n, .022, .5, L * 3); }
    if (sing >= 4) { const k = m[(b + 5) % 8]; if (k !== -1) v(k + n * 2, .018, -.6, L * 2); } if (sing >= 5 && i % 4 === 0) for (const d of [0, 2, 4]) v(Math.max(0, m[i]) + d, .024, (d - 2) * .3, L * 6);
    if (b % 8 === 0) for (let o = 0; o < 4; o++) { const step = ((b / 8) % n) + o * n, x = step / (n * 4); v(step - n * 2, .06 * Math.sin(Math.PI * Math.min(1, x + .06)) ** 2, 0, L * 10); }
    this.beat++; if (this.beat % 32 === 0) this.motif = this.phrase();
  }
  private found(k = 7) { if (!this.c) return; const t = this.c.currentTime + .02, s = (PLAN[this.key] ?? PLAN.stair).score, n = s.scale.length; for (let i = 0; i < k; i++) { const m = s.root + 12 + s.scale[i % n] + 12 * Math.floor(i / n); this.tone(hz(m), t + i * .11, 5, .026, { fm: [2, .7], pan: (i % 2 ? 1 : -1) * .4, wet: 1, dry: .4 }); } this.tone(hz(s.root - 12), t, 6, .055, { type: 'triangle', attack: .05, wet: .7 }); this.burst(t, 2.6, .05, 5200, .7, { to: 700, wet: .9 }); }
  /** A world rings something. `note` is a degree of its scale and may be negative; `far` sounds from behind a wall. */
  /** Paper wings: a run of soft claps that quickens and dies away. */
  private flutter(count: number) { const t = this.c!.currentTime + .01; for (let k = 0; k < Math.min(3, count); k++) { const pan = Math.random() * 1.4 - .7, r = .85 + Math.random() * .4; let at = t + k * .07; for (let i = 0; i < 9; i++) { this.burst(at, .045, .05 * (1 - i / 10), (1500 + i * 130) * r, 1.4, { pan: pan * (1 + i * .05), wet: .25 }); at += (.062 - i * .002) / r; } } }
  private chime(note: number, far: boolean, level = 1) { if (!this.c) return; const t = this.c.currentTime + .01; this.rung = this.rung * Math.exp((this.rungAt - t) * 2) + 1; this.worn = this.worn * Math.exp((this.rungAt - t) / WEAR) + level; this.rungAt = t; level *= .7 / Math.sqrt(this.rung) * Math.max(.4, Math.min(1, 6 / this.worn)); const s = (PLAN[this.key] ?? PLAN.stair).score, n = s.scale.length, f = hz(s.root + 24 + s.scale[((note % n) + n) % n] + 12 * Math.floor(note / n)); for (const [m, v] of [[1, 1], [2.76, .4], [5.4, .18]]) this.tone(f * m, t, 5 / m, .06 * v * level * (far ? .6 : 1), { wet: 1, dry: far ? .04 : .5 }); }
  private tile(count: number) { if (!this.c) return; const t = this.c.currentTime, s = (PLAN[this.key] ?? PLAN.stair).score, d = count - 1, m = s.root + 24 + s.scale[d % s.scale.length] + 12 * Math.floor(d / s.scale.length); for (const [k, q] of [[0, 1], [.09, 1.5]]) this.tone(hz(m) * q, t + k, 1.8, .085, { fm: [4, .4], wet: .8, dry: .7 }); }
  private step(v: number) {
    if (!this.c) return; const t = this.c.currentTime, k = this.g.world.step?.(this.g) ?? (PLAN[this.key] ?? PLAN.stair).step, p = (this.side *= -1) * .12, r = .9 + this.R() * .2;
    if (k === 'stone') { this.burst(t, .05, v * .1, 1500 * r, 2.2, { pan: p }); this.tone(130 * r, t, .07, v * .08, { to: 70, pan: p, wet: .25 }); } else if (k === 'snow') { this.burst(t, .16, v * .11, 900 * r, .9, { pan: p, to: 2100, wet: .05 }); this.burst(t + .05, .1, v * .05, 3400 * r, 1.6, { pan: p, wet: .05 }); } else if (k === 'sand') { this.burst(t, .2, v * .08, 520 * r, .7, { pan: p, to: 1500, wet: .03 }); this.burst(t + .03, .14, v * .03, 4200 * r, .9, { pan: p, wet: .03 }); } else if (k === 'grass') this.burst(t, .13, v * .06, 2700 * r, .8, { pan: p }); else if (k === 'wood') { this.tone(180 * r, t, .1, v * .13, { type: 'triangle', to: 95, pan: p, wet: .35 }); this.burst(t, .03, v * .06, 900, 3, { pan: p }); }
    else if (k === 'glass') { const f = 1500 * r; this.tone(f, t, .3, v * .022, { pan: p, wet: .7 }); this.tone(f * 2.6, t, .14, v * .012, { pan: p, wet: .7 }); this.burst(t, .025, v * .05, 3800 * r, 4, { pan: p, wet: .3 }); } else if (k === 'wet') { this.burst(t, .16, v * .09, 1100 * r, .8, { pan: p, to: 2600, wet: .2 }); for (let i = 0; i < 3; i++) this.tone((700 + i * 260) * r, t + .03 + i * .035, .07, v * .03, { to: 1500 * r, pan: p, wet: .4 }); }
    else if (k === 'metal') { this.burst(t, .05, v * .07, 2600 * r, 5, { pan: p, wet: .4 }); this.tone(410 * r, t, .22, v * .02, { pan: p, wet: .6 }); } else if (k === 'paper') this.burst(t, .07, v * .09, 3400 * r, 1.4, { pan: p }); else { this.tone(240 * r, t, .16, v * .05, { to: 150, pan: p, wet: .8 }); this.burst(t, .08, v * .025, 700, 1, { pan: p }); }
  }
  /** Every layer goes towards the level the place asks for, by `f` of what is left. */
  private follow(f: number) {
    const max = (PLAN[this.key] ?? PLAN.stair).amb, mix = this.g.world.key === this.key ? this.g.world.sound?.(this.g) ?? {} : {};
    for (const k of Object.keys(max) as (keyof Ambience)[]) { const to = max[k]! * Math.min(1, Math.max(0, mix[k] ?? 1)), v = this.live[k]! + (to - this.live[k]!) * f; this.live[k] = v; const b = this.buses[k]; if (b) b.gain.value = v / max[k]!; }
  }
  update(dt: number) {
    if (!this.c || this.c.state !== 'running') return; const now = this.c.currentTime, w = this.g.walker; this.follow(Math.min(1, dt * 1.6));
    for (const k of this.timers) { if (now - k.at > 2) k.at = now; while (k.at < now + .12) { k.f(k.at); k.at += Math.max(.02, k.every()); } }
    if (now - this.nextBeat > 2) this.nextBeat = now + .1; while (this.nextBeat < now + .15) { this.on('score', () => this.play(this.nextBeat)); this.nextBeat += 60 / (PLAN[this.key] ?? PLAN.stair).score.tempo; }
    if (w.grounded && w.speed > .4) { this.foot += dt * w.speed; const L = .82 + Math.max(0, w.speed - 3) * .16; if (this.foot > L) { this.foot = 0; this.on('self', () => this.step(.5 + Math.min(.5, w.speed * .07))); } }
  }
}
