import * as THREE from 'three';
import type { Game } from './game';
import { parseSave, Prints, type Save } from './save';
import { ORDER, PLATES, type Leg } from './world';

/** Seconds that somebody watching gets to look at what was found, and at a place once everything in it has been. */
const LINGER = 6;
/** Seconds after somebody has looked round themselves before the walker may turn the view again, for something that has to be seen. */
const HANDS = 2.5;
/** Seconds of standing about after which the walker is taken to be waiting for something to be seen. */
const STANDS = 3;

/**
 * The walker shows the places by itself, along the route that every world describes, for somebody who would rather look. It begins where
 * it is asked, goes on to the next place when one is finished, and ends with the last one. What it finds goes into a save of its own:
 * the one of whoever is watching is put aside, and is back untouched as soon as they touch a key.
 * Meanwhile they can look round and zoom as they like, and what they choose stays while the walker walks on. Only for something that has to be
 * looked at does it wait until they are done, and put the eye back where it was.
 */
export class Watch {
  on = false; private mine: { save: Save; prints: Prints } | null = null; private legs: Leg[] = []; private leg = 0; private t = 0; private still = 0; private best = Infinity; private from: number | null = null; private jumped = 0; private over = 0; private seen = new Set<number>(); /** Seconds since whoever watches turned the view or zoomed. */ private hands = 99; /** Where the eye was before they did: how far out, how steep, and how far round from where the walker faces. */ private eye: { want: number; pitch: number; turn: number; /** Seconds on its way back. */ t: number } | null = null; /** Whether this leg turns the view. */ private looks = false;
  constructor(private g: Game) {
    g.on('enter', () => { if (!this.on) return; this.legs = g.world.route ?? []; this.leg = this.over = 0; this.eye = null; this.hands = 99; this.seen.add(g.index); this.next(-1); g.sheet.call = () => {}; g.script = (_, dt) => this.step(dt); });   // no sheet hangs across the route
  }
  /** `now`: before the first place has been loaded, for an address that asks for it. */
  begin(now = false) {
    const g = this.g; if (this.on || !now && !g.ready) return; this.on = g.input.quiet = true; document.exitPointerLock?.(); this.seen.clear(); this.mine = { save: g.save, prints: g.prints }; g.save = { ...parseSave(null), seconds: 1e3, walks: true, last: g.index }; g.prints = new Prints(false); if (!now) g.anew(g.index);
  }
  /** Hands the walker over, at the door of the place they were in, with everything as it was before. */
  end() {
    const g = this.g; if (!this.on || !this.mine) return; this.on = g.input.quiet = false; const at = g.index; g.save = this.mine.save; g.prints = this.mine.prints; this.mine = null; g.script = null; g.anew(g.open(at) ? at : 0);
  }
  private next(by = 1) { this.leg += by > 0 ? by : 0; this.t = this.still = 0; this.best = Infinity; this.from = null; this.looks = false; }
  /** How far the eye is round from where the walker faces. */
  private turned(dir = this.g.orbit.dir) { const { walker: k, orbit: o } = this.g, f = k.fwd.clone().addScaledVector(o.up, -k.fwd.dot(o.up)); return f.lengthSq() < .01 ? 0 : Math.atan2(f.clone().cross(dir).dot(o.up), f.dot(dir)); }
  /** Brings the eye back to where it was before somebody looked round. True for as long as it is on its way. */
  private restore(dt: number) {
    const e = this.eye; if (!e) return false; const { orbit: o, input: inp } = this.g, k = 1 - Math.exp(-dt * 3.2), zoom = Math.log(e.want / o.want), pitch = e.pitch - o.pitch, d = e.turn - this.turned(), turn = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(zoom) < .04 && Math.abs(pitch) < .04 && Math.abs(turn) < .06 || (e.t += dt) > 3) { this.eye = null; return false; } inp.zoom += zoom * k; inp.pitch += pitch * k; inp.yaw += turn * k; return true;
  }
  private step(dt: number) {
    const g = this.g, k = g.walker, inp = g.input, none = { wish: new THREE.Vector3() }, flat = (v: THREE.Vector3) => v.addScaledVector(k.up, -v.dot(k.up));
    if (inp.yaw || inp.pitch || inp.zoom) { this.hands = 0; if (!this.eye) { const { want, pitch, dir } = g.orbit.own; this.eye = { want, pitch, turn: this.turned(dir), t: 0 }; } } else this.hands += dt;
    if (g.leaving || g.orbit.touring) return none;   // while something is being shown nobody walks out of the picture
    for (let q = 0; q < 8 && this.leg < this.legs.length; q++) {
      const L = this.legs[this.leg]; if (typeof L === 'function') { if (this.looks || this.still > STANDS) { if (this.hands < HANDS || this.restore(dt)) return none; } } this.t += dt; let wish: THREE.Vector3, jump = false;
      if (typeof L === 'function') {
        const p = L(g, dt); if (!p) { this.next(); continue; } if (p.yaw || p.pitch || p.zoom || this.from === null || k.travelled - this.from > 1) { this.from = k.travelled; this.still = 0; } else this.still += dt;
        if (this.still > 40 || this.t > 400) { this.next(); continue; } if (p.yaw || p.pitch || p.zoom) this.looks = true; if (this.looks && (this.hands < HANDS || this.restore(dt))) return none; inp.yaw += p.yaw ?? 0; inp.pitch += p.pitch ?? 0; inp.zoom += p.zoom ?? 0; wish = p.wish ? flat(p.wish.clone()) : none.wish; jump = !!p.jump && this.jumped <= 0;
      } else { wish = flat(L.clone().sub(k.pos)); const r = wish.length(); if (r < .45) { this.next(); continue; } if (r < this.best - .05) { this.best = r; this.still = 0; } else if ((this.still += dt) > 5) { this.next(); continue; } }
      this.jumped = jump ? .4 : this.jumped - dt; if (wish.length() > 1) wish.normalize(); return { wish, jump };
    }
    if ((this.over += dt) > LINGER) { this.over = -1e9; const at = ORDER.indexOf(g.index), to = [...ORDER.slice(at + 1), ...ORDER.slice(0, Math.max(0, at)), PLATES].find((i) => !this.seen.has(i) && g.open(i)); if (to !== undefined) g.go(to); else if (g.index >= PLATES) this.over = 0; else this.end(); }
    return none;
  }
}
