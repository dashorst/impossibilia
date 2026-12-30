import { Game } from './engine/game';
import { Count, counts } from './engine/count';
import { Audio } from './audio/audio';
import { Ui } from './engine/ui';
import { worlds } from './worlds';
import { ORDER, SITS } from './engine/world';
import { forget, grant, putAway } from './engine/save';
import { wondersOf } from './worlds/clues';
import { LANGS, words } from './lang';
import { ORDER as KEYS, TILE } from './worlds/w11-coda';

const q = new URLSearchParams(location.search), canvas = document.getElementById('view') as HTMLCanvasElement;
if (!document.createElement('canvas').getContext('webgl2')) { document.body.textContent = words().noWebgl; document.body.style.cssText = 'display:grid;place-content:center;padding:10vw;font:italic 20px Georgia,serif;background:#efe6d2;color:#1f1a17'; throw new Error('no WebGL 2'); }
// ?fresh begins again and puts away what there was. ?have=stair,canal gives back places to somebody who lost them. Neither may happen a second time when the page is opened anew
if (q.has('fresh')) { putAway(); forget(); }
const have = (q.get('have') ?? '').split(',').filter((k) => KEYS.includes(k)); if (have.length) grant(have.map((key) => ({ key, color: TILE[KEYS.indexOf(key)], finds: wondersOf(key) ?? [] })), ORDER.find((i) => !have.includes(KEYS[i])) ?? 0);
if (q.has('fresh') || q.has('have')) { const u = new URL(location.href); u.searchParams.delete('fresh'); u.searchParams.delete('have'); history.replaceState(null, '', u); }
const game = new Game(canvas, worlds, { fresh: q.has('fresh') });
const ui = new Ui(game), audio = new Audio(game), count = counts() ? new Count(game) : null;
Object.assign(window, { game, ui, audio, count, tongues: LANGS });
const sit = q.get('sit') ?? '', asked = (Number(q.get('w')) || 10) - 1, first = Object.hasOwn(SITS, sit) ? SITS[sit] : q.has('w') ? (worlds[asked] ? asked : 0) : game.open(game.save.last) ? game.save.last : 0;
// a phone takes the graphics memory of a page that nobody looks at. All that was drawn is gone then, and nothing of the game: it opens again as soon as somebody is there, but not over and over where the card itself gives up
canvas.addEventListener('webglcontextlost', () => { game.persist(); let was = 0; try { was = Number(sessionStorage.getItem('impossibilia.lost')); } catch { /* then once is all */ } if (Date.now() - was < 20000) return; const again = () => { if (document.hidden) return; try { sessionStorage.setItem('impossibilia.lost', String(Date.now())); } catch { return; } location.reload(); }; document.addEventListener('visibilitychange', again); setTimeout(again, 400); });
const DIGITS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
/** What hands the walker to somebody who is watching. Not a Shift, not a louder or a softer, and not what can be asked for while watching. */
const TAKES = /^(Key[^KMP]|Arrow|Space|Enter|Escape)/;
if (q.has('manual')) { ui.bare(); game.input.aside = true; game.load(first); if (sit) game.sitAt(sit); } else {
  let last = 0, sits = sit !== '';
  const frame = (t: number) => {
    if (sits && game.ready && !game.rest.sits) { sits = false; const u = new URL(location.href); u.searchParams.delete('sit'); history.replaceState(null, '', u); }   // once they are up, or the page would put them back there when it is opened anew
    const dt = Math.max(0, t - last); last = t;   // a frame can carry a time from before the world was loaded
    for (const k of game.input.take()) { if (game.watch.on && !ui.open && TAKES.test(k) && !(k === 'Escape' && ui.board.on)) { game.watch.end(); break; } const i = DIGITS.indexOf(k); if (i >= 0) { ui.toggle(false); game.go(ORDER[i]); } if (k === 'KeyM') audio.mute(); if (!ui.open) ui.pressed(k); if (k === 'KeyP') ui.print(); if (k === 'KeyH' && !ui.open) game.home(); if (k === 'KeyG' && !ui.open && game.ready && !game.leaving) game.turnLamp(); if (k === 'Tab') ui.toggle(); if (k === '?' || k === 'KeyK') ui.help(); if (k === 'Escape') { ui.toggle(false); ui.board.show(false); } }
    if (game.working()) { requestAnimationFrame(frame); return; }
    ui.update(Math.min(dt, 100) / 1000); audio.update(Math.min(dt, 100) / 1000); count?.update(Math.min(dt, 100) / 1000); if (!ui.open) { game.pipe.adapt(dt); game.update(dt / 1000); game.draw(); } requestAnimationFrame(frame);
  };
  // the name stands on bare paper while the first place is loaded, and in a tab that nobody looks at that goes on as well
  const next = (f: () => void) => { if (document.hidden) setTimeout(f, 16); else requestAnimationFrame(f); };
  const boot = () => { if (game.working()) return next(boot); game.input.take(); if (sit) game.sitAt(sit); game.rise(); last = performance.now(); frame(last); canvas.style.visibility = ''; };
  canvas.style.visibility = 'hidden'; game.staged = true; if (q.has('watch')) game.watch.begin(true); game.begin(first); next(boot);
}
