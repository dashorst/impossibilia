import { Game } from './engine/game';
import { worlds } from './worlds';

const q = new URLSearchParams(location.search), canvas = document.getElementById('view') as HTMLCanvasElement;
const game = new Game(canvas, worlds, { fresh: q.has('fresh') });
(window as any).game = game;
const first = q.has('w') ? (Number(q.get('w')) + 9) % 10 : game.save.last;
game.load(worlds[first] ? first : 0);
const KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
if (!q.has('manual')) {
  let last = performance.now();
  const frame = (t: number) => {
    const dt = t - last; last = t;
    for (const k of game.input.take()) { const i = KEYS.indexOf(k); if (i >= 0) game.go(i); }
    game.pipe.adapt(dt); game.update(dt / 1000); game.draw(); requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
