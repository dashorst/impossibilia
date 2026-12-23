import type { Game } from './game';
import type { WorldFactory } from './world';

export const NAMES = ['The Stair That Never Arrives', 'The Perpetual Canal', 'The House With Three Floors', 'The City Without Down', 'The One-Sided Meadow', 'The Town Inside Itself', 'The Disc Without Edge', 'The Paper World', 'The Twin Labyrinths', 'The Tower of Turning Years'];
const CSS = `
#cap,#ttl,#folio{position:fixed;pointer-events:none;font-family:"Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif;user-select:none}
#cap{left:0;right:0;bottom:8vh;text-align:center;font-size:clamp(17px,1.55vw,25px);font-style:italic;color:#fff8ea;text-shadow:0 0 14px #1a1020cc,0 1px 3px #1a1020;opacity:0;transition:opacity 1.1s}
#ttl{left:0;right:0;top:38vh;text-align:center;color:#fff8ea;text-shadow:0 0 30px #1a1020aa,0 1px 4px #1a1020;opacity:0;transition:opacity 1.6s}
#ttl b{display:block;font-weight:400;font-size:clamp(34px,4.6vw,76px);letter-spacing:.01em}#ttl i{display:block;margin-top:14px;font-size:clamp(15px,1.25vw,20px)}
#folio{inset:0;background:#efe6d2;color:#1f1a17;opacity:0;transition:opacity .35s;display:grid;place-content:center;gap:3vh}
#folio.on{opacity:1;pointer-events:auto}#folio .p{display:grid;grid-template-columns:repeat(5,min(17vw,250px));gap:min(1.6vw,24px)}
#folio button{all:unset;cursor:pointer;border:1px solid #1f1a17;padding:14px;min-height:21vh;display:flex;flex-direction:column;justify-content:space-between;font-size:clamp(14px,1.15vw,19px);line-height:1.2}
#folio button:hover,#folio button:focus-visible{background:#e2d5b8}#folio button.here{outline:2px solid #1f1a17;outline-offset:3px}#folio svg{width:100%;height:9vh}#folio small{font-size:14px;font-style:italic}
#folio p{margin:0;text-align:center;font-style:italic;font-size:16px}`;

/** Two lines of fading type and one folio. There is nothing else on the screen. */
export class Ui {
  private cap: HTMLElement; private ttl: HTMLElement; private folio: HTMLElement; private t = 0; private queue: string[] = []; private busy = 0;
  constructor(private g: Game, private worlds: WorldFactory[]) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const mk = (id: string) => { const e = document.createElement('div'); e.id = id; document.body.append(e); return e; };
    this.cap = mk('cap'); this.cap.setAttribute('role', 'status'); this.ttl = mk('ttl'); this.folio = mk('folio'); this.folio.setAttribute('aria-hidden', 'true');
    g.on('wonder', (e) => this.say(e.line));
    g.on('complete', () => this.say('This plate is finished.'));
    g.on('enter', (e) => this.title(NAMES[e.index], g.save.seconds < 20 ? 'W A S D to walk, drag to look, scroll to step back and see it whole' : ''));
  }
  say(s: string) { this.queue.push(s); }
  private title(a: string, b: string) { const h = document.createElement('b'), i = document.createElement('i'); h.textContent = a; i.textContent = b; this.ttl.replaceChildren(h, i); this.ttl.style.opacity = '1'; this.t = b ? 6.5 : 4; }
  get open() { return this.folio.classList.contains('on'); }
  toggle(on = !this.open) { if (on) this.fill(); this.folio.classList.toggle('on', on); this.folio.setAttribute('aria-hidden', String(!on)); if (on) document.exitPointerLock?.(); }
  private fill() {
    const p = document.createElement('div'); p.className = 'p'; const keys = ['stair', 'canal', 'house', 'city', 'meadow', 'town', 'disc', 'paper', 'gyroid', 'tower'];
    NAMES.forEach((n, i) => {
      const b = document.createElement('button'), f = this.g.save.found[keys[i]]?.length ?? 0, t = this.g.save.tiles[keys[i]]?.length ?? 0, s = document.createElement('span'), m = document.createElement('small'); s.textContent = n; m.textContent = this.worlds[i] ? `${f} of 6 found, ${t} of 12 tiles` : 'not drawn yet';
      // six strokes per found wonder: the plate engraves itself as the place is understood
      let d = ''; for (let k = 0; k < f * 6; k++) { const y = 4 + k * 2.5; d += `M4 ${y.toFixed(1)}q24 ${(Math.sin(k * .7 + i) * 7).toFixed(1)} 48 0t48 0`; }
      b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 104 96" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="#1f1a17" stroke-width=".9"/></svg>`); b.prepend(s); b.append(m); if (i === this.g.index) b.className = 'here';
      b.onclick = () => { this.toggle(false); this.g.go(i); }; p.append(b);
    });
    const q = document.createElement('p'); q.textContent = 'Tab closes the folio. The number keys go straight to a plate.'; this.folio.replaceChildren(p, q);
  }
  update(dt: number) {
    if (this.t > 0 && (this.t -= dt) <= 0) this.ttl.style.opacity = '0';
    if (this.busy > 0) { this.busy -= dt; if (this.busy < 1.2) this.cap.style.opacity = '0'; } else if (this.queue.length && this.t <= 0) { this.cap.textContent = this.queue.shift()!; this.cap.style.opacity = '1'; this.busy = 6.5; }
  }
}
