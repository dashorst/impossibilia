import * as THREE from 'three';
import type { Game } from './game';
import { parseSave, Prints, type Save } from './save';
import { ORDER, PLATES, type Leg } from './world';

/** Seconds that somebody watching gets to look at what was found, and at a place once everything in it has been. */
const LINGER = 6;

/**
 * The walker shows the places by itself, along the route that every world describes, for somebody who would rather look. It begins where
 * it is asked, goes on to the next place when one is finished, and ends with the last one. What it finds goes into a save of its own:
 * the one of whoever is watching is put aside, and is back untouched as soon as they touch a key.
 */
export class Watch {
  on = false; private mine: { save: Save; prints: Prints } | null = null; private legs: Leg[] = []; private leg = 0; private t = 0; private still = 0; private best = Infinity; private from: number | null = null; private jumped = 0; private over = 0; private seen = new Set<number>();
  constructor(private g: Game) {
    g.on('enter', () => { if (!this.on) return; this.legs = g.world.route ?? []; this.leg = this.over = 0; this.seen.add(g.index); this.next(-1); g.sheet.call = () => {}; g.script = (_, dt) => this.step(dt); });   // no sheet hangs across the route
  }
  /** `now`: before the first place has been loaded, for an address that asks for it. */
  begin(now = false) {
    const g = this.g; if (this.on || !now && !g.ready) return; this.on = g.input.quiet = true; document.exitPointerLock?.(); this.seen.clear(); this.mine = { save: g.save, prints: g.prints }; g.save = { ...parseSave(null), seconds: 1e3, walks: true, last: g.index }; g.prints = new Prints(false); if (!now) g.anew(g.index);
  }
  /** Hands the walker over, at the door of the place they were in, with everything as it was before. */
  end() {
    const g = this.g; if (!this.on || !this.mine) return; this.on = g.input.quiet = false; const at = g.index; g.save = this.mine.save; g.prints = this.mine.prints; this.mine = null; g.script = null; g.anew(g.open(at) ? at : 0);
  }
  private next(by = 1) { this.leg += by > 0 ? by : 0; this.t = this.still = 0; this.best = Infinity; this.from = null; }
  private step(dt: number) {
    const g = this.g, k = g.walker, inp = g.input, none = { wish: new THREE.Vector3() }, flat = (v: THREE.Vector3) => v.addScaledVector(k.up, -v.dot(k.up));
    if (g.leaving || g.orbit.touring) return none;   // while something is being shown nobody walks out of the picture
    for (let q = 0; q < 8 && this.leg < this.legs.length; q++) {
      const L = this.legs[this.leg]; this.t += dt; let wish: THREE.Vector3, jump = false;
      if (typeof L === 'function') {
        const p = L(g, dt); if (!p) { this.next(); continue; } if (p.yaw || p.pitch || p.zoom || this.from === null || k.travelled - this.from > 1) { this.from = k.travelled; this.still = 0; } else this.still += dt;
        if (this.still > 40 || this.t > 400) { this.next(); continue; } inp.yaw += p.yaw ?? 0; inp.pitch += p.pitch ?? 0; inp.zoom += p.zoom ?? 0; wish = p.wish ? flat(p.wish.clone()) : none.wish; jump = !!p.jump && this.jumped <= 0;
      } else { wish = flat(L.clone().sub(k.pos)); const r = wish.length(); if (r < .45) { this.next(); continue; } if (r < this.best - .05) { this.best = r; this.still = 0; } else if ((this.still += dt) > 5) { this.next(); continue; } }
      this.jumped = jump ? .4 : this.jumped - dt; if (wish.length() > 1) wish.normalize(); return { wish, jump };
    }
    if ((this.over += dt) > LINGER) { this.over = -1e9; const at = ORDER.indexOf(g.index), to = [...ORDER.slice(at + 1), ...ORDER.slice(0, Math.max(0, at)), PLATES].find((i) => !this.seen.has(i) && g.open(i)); if (to !== undefined) g.go(to); else if (g.index >= PLATES) this.over = 0; else this.end(); }
    return none;
  }
}
