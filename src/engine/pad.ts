import type { Game } from './game';
import { REACH } from './fingers';
import { onSpeak, words } from '../lang';

const CSS = `
#pad{display:none;position:fixed;inset:0;pointer-events:none;z-index:4;transition:opacity .4s}#pad.on{display:block}body.print #pad{opacity:0}
#pad button{all:unset;box-sizing:border-box;position:absolute;top:calc(10px + env(safe-area-inset-top));width:46px;height:46px;display:grid;place-items:center;pointer-events:auto;border-radius:50%;background:#1a10204d;color:#fff8ea;touch-action:manipulation;-webkit-tap-highlight-color:#0000;transition:background .2s,color .2s}#pad button:active{background:#1a1020a0}#pad button:focus-visible{outline:2px solid #fff8ea}
#pad svg{width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linejoin:round;filter:drop-shadow(0 0 3px #1a1020)}#pad .folio{right:calc(12px + env(safe-area-inset-right))}#pad .lamp{right:calc(66px + env(safe-area-inset-right))}#pad .lamp path{fill:#e0a02c66}#pad .lamp.lit path{fill:#ffd27a}
#pad.open .folio{background:#1f1a17;color:#efe6d2}#pad.open .lamp,#pad.open .ring{display:none}#pad .folio .x,#pad.open .folio .o{display:none}#pad.open .folio .x{display:block}
#pad .ring{position:absolute;left:0;top:0;width:${REACH * 2}px;height:${REACH * 2}px;margin:${-REACH}px;border-radius:50%;border:1.5px solid #fff8eab0;background:#1a102038;box-shadow:0 0 8px #1a102066;opacity:0;transition:opacity .25s,border-color .2s}#pad .ring.on{opacity:1}#pad .ring.runs{border-color:#ffc861}
#pad .ring i{position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px;border-radius:50%;background:#fff8eac0;box-shadow:0 1px 6px #1a102080}
#pad .over{top:auto;left:50%;transform:translateX(-50%);bottom:calc(18px + env(safe-area-inset-bottom));width:auto;padding:0 1.4em;border-radius:24px;font:italic 17px/1 "Hoefler Text","Iowan Old Style",Palatino,Georgia,serif;white-space:nowrap}#pad:not(.watch) .over{display:none}`;
/** The walker's lamp, and a folio with a sheet in it. */
const LAMP = '<svg viewBox="0 0 24 24"><path d="M12 4 20.5 18.5h-17z"/><path d="M12 4v9.5M12 13.5l8.5 5M12 13.5l-8.5 5" style="fill:none"/></svg>', FOLIO = '<svg viewBox="0 0 24 24"><g class="o"><rect x="3.5" y="6.5" width="13" height="13"/><path d="M7 6.5V3.5h13.5v13h-4"/></g><path class="x" d="M5.5 5.5l13 13M18.5 5.5l-13 13"/></svg>';
export const lampIcon = LAMP, folioIcon = FOLIO;

/** What lies on the glass for somebody without keys: where the thumb pushes, and two buttons, for the lamp and for the folio. */
export class Pad {
  private el = Object.assign(document.createElement('div'), { id: 'pad' }); private ring = document.createElement('div'); private knob = document.createElement('i'); private lamp: HTMLButtonElement; private folio: HTMLButtonElement; private over: HTMLButtonElement;
  constructor(private g: Game, private ui: { readonly open: boolean; toggle(): void }) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); const mk = (c: string, inner: string, f: () => void) => { const b = Object.assign(document.createElement('button'), { className: c, innerHTML: inner }); b.onclick = f; return b; };
    this.lamp = mk('lamp', LAMP, () => g.input.tap('KeyG')); this.folio = mk('folio', FOLIO, () => { g.input.press(); ui.toggle(); }); this.over = mk('over', '', () => { g.input.press(); g.watch.end(); }); this.ring.className = 'ring'; this.ring.append(this.knob);
    this.el.append(this.ring, this.lamp, this.folio, this.over); document.body.append(this.el); const name = () => { const w = words(); this.lamp.setAttribute('aria-label', w.hands.lamp); this.folio.setAttribute('aria-label', w.hands.folio); this.over.textContent = w.again.walk; }; name(); onSpeak(name);
  }
  update() {
    const g = this.g, c = this.el.classList, s = g.input.fingers.stick, on = g.input.touch && g.ready; c.toggle('on', on); if (!on) return; c.toggle('open', this.ui.open); c.toggle('watch', g.watch.on && !this.ui.open); this.lamp.classList.toggle('lit', !!g.asked);
    this.ring.classList.toggle('on', !!s && !g.watch.on); if (!s) return; const x = s.x - s.x0, y = s.y - s.y0, k = Math.min(1, REACH / Math.max(1, Math.hypot(x, y))); this.ring.style.transform = `translate(${s.x0}px,${s.y0}px)`; this.knob.style.transform = `translate(${x * k}px,${y * k}px)`; this.ring.classList.toggle('runs', g.input.fingers.runs);
  }
}
