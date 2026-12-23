import type { Game } from './game';
import { PLATES, type WorldFactory } from './world';
import { CLUES } from '../worlds/clues';

export const NAMES = ['The Stair That Never Arrives', 'The Perpetual Canal', 'The House With Three Floors', 'The City Without Down', 'The One-Sided Meadow', 'The Town Inside Itself', 'The Disc Without Edge', 'The Paper World', 'The Twin Labyrinths', 'The Tower of Turning Years'];
/** Where the ten plates lead. */
export const LAST = 'What It Comes To';
const nameOf = (i: number) => i < PLATES ? NAMES[i] : LAST;
const CSS = `
#cap,#ttl,#folio{position:fixed;pointer-events:none;font-family:"Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif;user-select:none}
#cap{left:0;right:0;bottom:8vh;text-align:center;font-size:clamp(17px,1.55vw,25px);font-style:italic;color:#fff8ea;text-shadow:0 0 14px #1a1020cc,0 1px 3px #1a1020;opacity:0;transition:opacity 1.1s}
#ttl{left:0;right:0;top:38vh;text-align:center;color:#fff8ea;text-shadow:0 0 30px #1a1020aa,0 1px 4px #1a1020;opacity:0;transition:opacity 1.6s,color .9s,text-shadow .9s}#ttl.paper{color:#1f1a17;text-shadow:none;transition:opacity .4s}
#ttl.end{top:auto;bottom:7vh}#ttl.end b{font-size:clamp(24px,2.7vw,46px)}
#ttl b{display:block;font-weight:400;font-size:clamp(34px,4.6vw,76px);letter-spacing:.01em}#ttl i{display:block;margin-top:14px;font-size:clamp(17px,1.35vw,22px)}
#folio{inset:0;background:#efe6d2;color:#1f1a17;opacity:0;transition:opacity .35s;display:grid;place-content:center;gap:3vh}
#folio.on{opacity:1;pointer-events:auto}#folio .p{display:grid;grid-template-columns:repeat(5,min(17vw,250px));gap:min(1.6vw,24px)}
#folio button{all:unset;cursor:pointer;border:1px solid #1f1a17;padding:12px 14px;height:23vh;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;font-size:clamp(14px,1.15vw,19px);line-height:1.2}
#folio button:hover,#folio button:focus-visible{background:#e2d5b8}#folio button.here{outline:2px solid #1f1a17;outline-offset:3px}#folio .im{flex:1;margin:10px 0;background:#e6dbc2 center/cover;-webkit-mask:linear-gradient(#000 var(--f,100%),#0002 calc(var(--f,100%) + 9%));mask:linear-gradient(#000 var(--f,100%),#0002 calc(var(--f,100%) + 9%))}#folio small{font-size:14px;font-style:italic}
#folio button.on{height:auto;justify-self:center;flex-direction:row;align-items:center;gap:18px;padding:8px 22px}#folio .on .im{flex:none;width:112px;height:63px;margin:0}
#folio p{margin:0;text-align:center;font-style:italic;font-size:16px}#folio .end{font-size:clamp(19px,1.7vw,27px)}
#folio ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.55em 3vw;font-size:clamp(15px,1.2vw,19px);line-height:1.3}#folio li.no{font-style:italic;color:#6d5c4a}`;

/** Two lines of fading type and one folio. There is nothing else on the screen. */
export class Ui {
  private cap: HTMLElement; private ttl: HTMLElement; private folio: HTMLElement; private t = 0; private queue: string[] = []; private busy = 0; private wet = 0; /** Seconds until the way on opens by itself after the last plate. It waits while the folio is read. */ private due = 0; private told = false;
  constructor(private g: Game, private worlds: WorldFactory[]) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const mk = (id: string) => { const e = document.createElement('div'); e.id = id; document.body.append(e); return e; };
    this.cap = mk('cap'); this.cap.setAttribute('role', 'status'); this.ttl = mk('ttl'); this.folio = mk('folio'); this.folio.setAttribute('aria-hidden', 'true');
    g.on('wonder', (e) => this.say(e.line));
    g.on('complete', (e) => { if (e.count < PLATES) this.say(e.count === 1 ? 'This plate is finished. It is on your cloak now, and P prints it.' : 'This plate is finished.'); else { this.say('That was the last plate.'); this.due = 9; } });
    g.on('close', () => { this.queue = []; this.title(`Ten plates, sixty impossibilities, ${this.spent()}.`, 'None of it can be built.', 13, true); });
    g.on('leave', (e) => { this.due = 0; this.card(nameOf(e.index)); });
    g.on('enter', (e) => this.title(nameOf(e.index), g.save.seconds < 20 ? 'W A S D to walk, Shift to run, Space to jump. Drag to look, scroll to step back and see it whole. Tab opens the folio.' : ''));
    g.on('enter', (e) => { if (g.open(PLATES) && e.index < PLATES && !g.save.found.coda && !this.due && !this.told) { this.told = true; this.say('There is a place behind the tenth plate. The folio, under Tab, leads there.'); } });
  }
  say(s: string) { this.queue.push(s); }
  /** A name in ink on bare paper, for as long as a world is being built. */
  card(name: string) { this.ttl.classList.add('paper'); this.wet = .7; this.title(name, ''); }
  private title(a: string, b: string, t = b ? 6.5 : 4, end = false) { const h = document.createElement('b'), i = document.createElement('i'); h.textContent = a; i.textContent = b; this.ttl.replaceChildren(h, i); this.ttl.style.opacity = '1'; this.ttl.classList.toggle('end', end); this.t = t; }
  private spent() { const h = this.g.save.seconds / 3600; return h < 1.95 ? `${Math.round(h * 60)} minutes` : `${h.toFixed(1)} hours`; }
  get open() { return this.folio.classList.contains('on'); }
  toggle(on = !this.open) { if (on) this.fill(); this.folio.classList.toggle('on', on); this.folio.setAttribute('aria-hidden', String(!on)); if (on) { document.exitPointerLock?.(); this.g.input.clear(); this.g.walker.speed = 0; } }
  private fill() {
    const p = document.createElement('div'); p.className = 'p'; const keys = ['stair', 'canal', 'house', 'city', 'meadow', 'town', 'disc', 'paper', 'gyroid', 'tower'];
    NAMES.forEach((n, i) => {
      const b = document.createElement('button'), f = this.g.save.found[keys[i]]?.length ?? 0, t = this.g.save.tiles[keys[i]]?.length ?? 0, s = document.createElement('span'), m = document.createElement('small'); s.textContent = n; m.textContent = this.worlds[i] ? `${f} of 6 found, ${t} of 12 tiles` : 'not drawn yet';
      // the print comes further out of the press with every wonder
      const im = document.createElement('div'), pr = this.g.prints.get(keys[i]); im.className = 'im'; if (pr && f) { im.style.backgroundImage = `url(${pr})`; im.style.setProperty('--f', `${Math.round(f / 6 * 100)}%`); }
      b.append(im); b.prepend(s); b.append(m); if (i === this.g.index) b.className = 'here';
      b.onclick = () => { this.toggle(false); this.g.go(i); }; p.append(b);
    });
    // the plate on the table: what was found here, and a word about what was not
    const W = this.g.world, l = document.createElement('ul'); for (const x of W.wonders) { const e = document.createElement('li'), got = this.g.got(x.id); e.textContent = got ? x.line : CLUES[W.key]?.[x.id] ?? ''; if (!got) e.className = 'no'; l.append(e); }
    const q = document.createElement('p'); q.textContent = `Tab closes the folio. The number keys go straight to a plate. Shift runs, Space jumps, M is silence.${this.g.printable ? ' P shows this one as a print.' : ''}`;
    const end = document.createElement('p'); end.className = 'end'; end.textContent = `Ten plates, sixty impossibilities, ${this.spent()}. None of it can be built.`;
    const on = document.createElement('button'), im = document.createElement('div'), pr = this.g.prints.get('coda'), s = document.createElement('span'); on.className = `on${this.g.index >= PLATES ? ' here' : ''}`; im.className = 'im'; if (pr) im.style.backgroundImage = `url(${pr})`; s.textContent = LAST; on.append(...(pr ? [im] : []), s); on.onclick = () => { this.toggle(false); this.g.go(PLATES); };
    this.folio.replaceChildren(p, l, ...(this.g.save.found.coda ? [end] : []), ...(this.g.open(PLATES) ? [on] : []), q);
  }
  /** Only a finished plate can be printed, and the place behind the last one. */
  print() { if (this.g.printable) this.g.print = !this.g.print; }
  update(dt: number) {
    if (this.due > 0 && !this.open && !this.g.leaving && (this.due -= dt) <= 0) this.g.go(PLATES);
    if (this.wet > 0 && (this.wet -= dt) <= 0) this.ttl.classList.remove('paper');
    if (this.t > 0 && (this.t -= dt) <= 0) this.ttl.style.opacity = '0';
    if (this.busy > 0) { this.busy -= dt; if (this.busy < 1.2) this.cap.style.opacity = '0'; } else if (this.queue.length && this.t <= 0) { this.cap.textContent = this.queue.shift()!; this.cap.style.opacity = '1'; this.busy = 6.5; }
  }
}
