import type { Game } from './game';
import { ORDER } from './world';

const CSS = `
#board{--u:min(5.7vw,9.1vh);position:fixed;left:50%;bottom:3.2vh;transform:translate(-50%,8%);box-sizing:content-box;width:calc(16.35*var(--u));padding:calc(.3*var(--u)) calc(.4*var(--u));background:#efe6d2f2;border:1.5px solid #1f1a17;border-radius:calc(.16*var(--u));box-shadow:0 .5em 2.4em #1a102090;color:#1f1a17;font:calc(.225*var(--u))/1.1 "Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif;user-select:none;cursor:pointer;opacity:0;visibility:hidden;transition:opacity .3s,transform .3s,visibility 0s .3s}
#board.on{opacity:1;visibility:visible;transform:translate(-50%,0);transition:opacity .3s,transform .3s}body.print #board{opacity:0}
#board .r{display:flex;gap:calc(.08*var(--u));margin-bottom:calc(.08*var(--u))}
#board u{flex:none;box-sizing:border-box;width:calc(var(--w,1)*var(--u) - .08*var(--u));height:calc(.74*var(--u));display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.08em;white-space:nowrap;text-align:center;text-decoration:none;border:1.5px solid #1f1a17;border-radius:calc(.1*var(--u));background:#fbf5e6;box-shadow:0 calc(.05*var(--u)) 0 #1f1a17;transition:transform .08s,box-shadow .08s,background .08s}
#board u b{font-weight:400;font-size:1.36em;line-height:1}#board u i{line-height:1}#board u.long i{font-size:.92em;letter-spacing:-.025em}#board u.w{background:#f3d59a}#board u.no{border-color:#1f1a1733;background:none;box-shadow:none}#board u.gap{visibility:hidden}
#board u.down{background:#e0a02c;transform:translateY(calc(.04*var(--u)));box-shadow:0 .01em 0 #1f1a17}
#board .side{position:absolute;right:calc(.4*var(--u));bottom:calc(.3*var(--u))}#board .r:last-of-type,#board .side .r:last-child{margin:0}#board .side .r{justify-content:center}
#board .mouse{position:absolute;right:calc(.4*var(--u));top:calc(.32*var(--u));width:calc(3.1*var(--u));display:flex;align-items:center;gap:calc(.2*var(--u));font-style:italic;font-size:1.08em;line-height:1.22}#board .mouse svg{flex:none;height:calc(1.7*var(--u))}
#board p{position:absolute;margin:0;width:calc(3.2*var(--u));left:calc(9.95*var(--u));bottom:calc(.42*var(--u));font-style:italic;font-size:1.08em;line-height:1.22}
body.board #cap{bottom:calc(4.8*min(5.7vw,9.1vh) + 3vh)}`;

/** A key: what is on it, what it does, how wide it is, and which codes light it up. */
type Key = [cap: string, does?: string, code?: string, wide?: number];
/** How far the eye looks down past the walker while the board is there, in radians, so that they stand above it. */
const LOW = .17;
const PLACE = ['Stair', 'Canal', 'House', 'City', 'Meadow', 'Town', 'Disc', 'Paper', 'Labyrinths', 'Tower'];

/** The keyboard, drawn with what every key does here. The place goes on behind it, so that a key can be tried: it lights up when it is pressed. */
export class Keyboard {
  private el = Object.assign(document.createElement('div'), { id: 'board' }); private caps: { e: HTMLElement; codes: string[] }[] = []; on = false;
  constructor(private g: Game) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); this.el.setAttribute('role', 'note'); this.el.setAttribute('aria-label', 'What the keys do'); document.body.append(this.el); this.el.onclick = () => this.show(false); g.on('leave', () => this.show(false));
  }
  show(on = !this.on) { if (on) this.draw(); this.on = on; this.el.classList.toggle('on', on); document.body.classList.toggle('board', on); this.g.orbit.low = on ? LOW : 0; }
  update() { if (this.on) for (const { e, codes } of this.caps) e.classList.toggle('down', this.g.input.held(...codes)); }
  private draw() {
    this.caps = []; const steps = this.g.input.steps, mk = (t: string, c = '', text = '') => { const e = document.createElement(t); e.className = c; e.textContent = text; return e; };
    const row = (...keys: Key[]) => { const r = mk('div', 'r'); for (const [cap, does, code, wide = 1] of keys) { const e = mk('u'); e.classList.add(...[does === undefined ? cap ? 'no' : 'gap' : /^(Key[WASD]|Arrow)/.test(code ?? '') ? 'w' : '', (does?.length ?? 0) > 9 && wide === 1 ? 'long' : ''].filter(Boolean)); e.style.setProperty('--w', String(wide)); if (does !== undefined) { e.append(mk('b', '', cap)); if (does) e.append(mk('i', '', does)); if (code) this.caps.push({ e, codes: code.split(' ') }); } r.append(e); } return r; };
    const none = (n: number): Key[] => Array.from({ length: n }, () => ['.'] as Key), key = (c: string, does: string): Key => [c, does, `Key${c}`], side = mk('div', 'side'), mouse = mk('div', 'mouse'), text = mk('span');
    side.append(row(['↑', 'forward', 'ArrowUp']), row(['←', 'turn left', 'ArrowLeft'], ['↓', 'back', 'ArrowDown'], ['→', 'turn right', 'ArrowRight']));
    mouse.innerHTML = '<svg viewBox="0 0 40 62" fill="#fbf5e6" stroke="#1f1a17" stroke-width="1.7"><rect x="2" y="2" width="36" height="58" rx="18"/><path d="M2 25h36M20 2v23" fill="none"/><rect x="16.5" y="9" width="7" height="12" rx="3.5" fill="#e0a02c"/></svg>'; text.append('Drag to look round.', mk('br'), 'Scroll to step back and see it whole.'); mouse.append(text);
    this.el.replaceChildren(
      row(['.'], ...ORDER.map((i, at): Key => [String((at + 1) % 10), PLACE[i], `Digit${(at + 1) % 10}`])),
      row(['Tab', 'places, hints', 'Tab', 1.5], key('Q', 'look left'), key('W', 'forward'), key('E', 'look right'), key('R', 'closer'), ...none(5), key('P', 'print')),
      row(['.', undefined, '', 1.75], key('A', steps ? 'step left' : 'turn left'), key('S', 'back'), key('D', steps ? 'step right' : 'turn right'), key('F', 'further'), key('G', 'the lamp'), key('H', 'the door'), ...none(1), key('K', 'this card'), ...none(1)),
      row(['Shift', 'run', 'ShiftLeft ShiftRight', 2.25], ...none(6), key('M', 'silence'), ...none(2), ['?', 'this card', 'Slash']),
      row(['', undefined, '', 3.25], ['Space', this.g.treads ? 'jump, and again in the air' : 'jump', 'Space', 6]), side, mouse, mk('p', '', 'Try them, they light up. A click on this card puts it away.'));
  }
}
