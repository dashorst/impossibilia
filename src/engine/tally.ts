import type { Game } from './game';
import { words } from '../lang';
import { ORDER, PLATES } from './world';

const CSS = `
#tally{position:absolute;left:0;right:0;top:0;pointer-events:none;transition:transform .5s;display:flex;flex-direction:column;align-items:center;gap:.7em;font:italic clamp(16px,1.35vw,23px)/1.3 "Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif;color:#fff8ea;text-shadow:0 0 14px #1a1020,0 0 5px #1a1020,0 1px 3px #1a1020}
#tally p{margin:0;display:flex;align-items:center;gap:.8em;padding:.5em 2.6em;background:radial-gradient(closest-side,#1a1020a8,#1a102080 62%,#1a102000);opacity:0;transition:opacity .8s}#tally p.on{opacity:1}
#tally .c{display:flex;gap:.34em}#tally .c u{width:.78em;height:.78em;box-sizing:border-box;border-radius:50%;border:1.5px solid #fff8ea;box-shadow:0 0 5px #1a1020}#tally .c u.y{background:#e0a02c;border-color:#ffe2a0}
#tally kbd{font:inherit;font-style:normal;font-size:.9em;padding:.1em .5em;color:#1f1a17;text-shadow:none;background:#efe6d2;border:1.5px solid #1f1a17;border-radius:.3em;box-shadow:0 .14em 0 #1f1a17}
#gauge{width:min(300px,56vw);height:22px;overflow:hidden;opacity:0;transition:opacity .5s;filter:drop-shadow(0 1px 5px #1a1020a0);background:#1a102066}#gauge.on{opacity:1}#gauge>div{height:22px;transform:translateX(calc((var(--p,0) - 1)*100%))}#gauge svg{display:block;float:right;width:380px;height:22px}
body.print #tally{opacity:0}`;

/** Seconds somebody stands still before it is said how far they are, and after which the picture is theirs again. Who stands still mostly just looks: it is said to those who have found nothing for a while, and not again soon. */
const STILL = 7, ENOUGH = 15, WHILE = 60, AGAIN = 150;
/** When the tape is drawn on the screen as well, for somebody on the move: for so many seconds as it is so far out, and all along the last stretch. The one the walker trails shows it from the start. */
const MARKS = [.5, .75], STAYS = 4, NEARLY = .88;

/**
 * How far somebody is. Six circles under the walker, for a moment: when they come in, when they find something, and now and then when
 * somebody who finds nothing stands still. Under it the surveyor's tape, for
 * whoever stands and waits for something, and half way and near the end for whoever has to keep something up.
 */
export class Tally {
  readonly el = Object.assign(document.createElement('div'), { id: 'tally' }); private line = document.createElement('p'); private gauge = Object.assign(document.createElement('div'), { id: 'gauge' }); private left = 0; private still = 0; private since = AGAIN; private tiles = false; private said = ''; private shown = false; /** How many jumps in the air there were before this tile, and whether it brought one more. */ private held = 0; private more = false; /** How far the tape was out when that was last looked at, and for how long yet it counts as growing and as just past a mark. */ private out = 0; private grows = 0; private passed = 0;
  constructor(private g: Game) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); const tape = document.createElement('div'); tape.append(document.querySelector('#tape p svg')!.cloneNode(true)); this.gauge.append(tape); this.gauge.setAttribute('aria-hidden', 'true'); this.el.append(this.line, this.gauge);
    g.on('wonder', () => { this.left = 5; this.tiles = false; }); g.on('tessera', () => { if (this.left <= 0 || this.tiles) { this.more = g.treads > this.held; this.left = this.more ? 5 : 2.5; this.tiles = true; } this.held = g.treads; }); g.on('enter', () => { this.left = 5; this.still = 0; this.tiles = false; this.held = g.treads; });
  }
  /** Whether any of it is on the screen. */
  get shows() { return this.line.classList.contains('on') || this.gauge.classList.contains('on'); }
  /** `pace`: how fast the time of a line goes by. `clear`: whether nothing else is being said about keys or shown in the place of the picture. `named`: whether the name of the place is on the screen, which comes first. */
  update(dt: number, pace: number, clear: boolean, named: boolean) {
    const g = this.g, k = g.walker, here = g.index < PLATES && !g.leaving && !g.print && !named; this.still = k.speed < .1 && g.orbit.idle > .3 && g.orbit.overview < .2 && !g.orbit.touring ? this.still + dt : 0; if (named) this.still = 0; else if (this.left > 0) this.left -= dt * pace; else this.tiles = false;
    const idle = clear && !g.watch.on && this.still > STILL && this.still < ENOUGH && g.stuck > WHILE && !g.asked && this.since >= AGAIN; if (idle) this.shown = true; else if (this.shown) { this.shown = false; this.since = 0; } this.since += dt; const on = here && (this.left > 0 || idle); if (on) this.write(idle || !this.tiles); this.line.classList.toggle('on', on);
    const part = here ? g.out : 0; if (part > this.out + .02) { this.grows = STAYS; if (MARKS.some((q) => this.out < q && part >= q)) this.passed = STAYS; this.out = part; } else if (part < this.out - .05) this.out = part; this.grows -= dt; this.passed -= dt;
    this.gauge.classList.toggle('on', part > .05 && this.grows > 0 && (k.speed < .3 || this.passed > 0 || part > NEARLY)); if (part > .02) this.gauge.style.setProperty('--p', part.toFixed(4));
  }
  private write(wonders: boolean) {
    const g = this.g, key = g.world.key, n = g.save.found[key]?.length ?? 0, t = g.save.tiles[key]?.length ?? 0, all = g.world.wonders.length, hint = !g.watch.on && !g.save.told.includes('folio'), said = `${key} ${n} ${t} ${wonders} ${hint} ${g.sheet.shown}`; if (said === this.said) return; this.said = said;
    const c = document.createElement('span'), tab = document.createElement('kbd'); c.className = 'c'; for (let i = 0; i < all; i++) { const u = document.createElement('u'); if (i < n) u.className = 'y'; c.append(u); } tab.textContent = words().caps.tab; const w = words().tally;
    this.line.replaceChildren(c, ...(!wonders ? [w.tiles(t, g.world.tesserae.length, this.more ? g.treads : null)] : n < all ? [n ? w.found(n, all) : w.none(all), ...(hint ? [tab, n ? w.rest : w.hints] : [])] : [g.world.gate ? w.gate : g.sheet.shown ? w.sheet : this.on()]));
  }
  private on() { const i = this.g.next; return i < 0 || i >= PLATES ? words().tally.any : words().tally.press((ORDER.indexOf(i) + 1) % 10); }
  /** In another language it says the same again. */
  rewrite() { this.said = ''; if (this.shows) this.write(!this.tiles); }
}
