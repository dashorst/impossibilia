import { Fingers } from './fingers';

/** The question mark, wherever it is on this keyboard, also for whoever forgets the Shift. */
const HELP = ['?', '/'];
/** Whether something is meant for a page that lies over the picture, which scrolls by itself where it does not fit. */
const onPage = (e: Event) => e.target instanceof Element && !!e.target.closest('#folio');
/** Keyboard, mouse, trackpad and fingers, reduced to intents. */
export class Input {
  private down = new Set<string>();
  yaw = 0; pitch = 0; zoom = 0; /** How much of the yaw is a finger that looks round. The one that walks steers, so this one need not. */ glance = 0;
  jump = false; /** Seconds that the walker still goes ahead without a key being held. */ ahead = 0;
  /** The walker goes by itself. Whoever watches can drag and scroll to look round, and keeps their pointer. */ quiet = false;
  private pressed: string[] = [];
  private drag = false;
  /** Called for every press of a key or a button. A browser only lets sound start, or start again, from inside one. */
  readonly onPress: (() => void)[] = [];
  readonly fingers = new Fingers({ look: (x, y) => { this.yaw -= x * .0056; this.glance -= x * .0056; this.pitch += y * .0046; }, zoom: (z) => { this.zoom += z; }, tap: () => { this.jump = true; }, quiet: () => this.quiet, sheet: () => this.sheet });
  /** What is walked on lies before the eye like a sheet of paper. Aside goes aside, with a thumb and with every key, and nothing turns the view. */ sheet = false;
  /** Whether this is played with fingers on glass. It follows what was used last, for some machines have both. */
  touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; onTouch: (() => void) | null = null;
  private by(touch: boolean) { if (touch !== this.touch) { this.touch = touch; this.onTouch?.(); } }
  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) { this.clear(); return; }   // macOS sends no keyup for a key let go while Cmd is down
      // an Enter that chooses a line of the folio is for that line, and for nothing after it
      this.press(); if (!e.repeat && !(e.code === 'Enter' && e.target instanceof HTMLButtonElement)) { this.pressed.push(HELP.includes(e.key) ? '?' : e.code); if (e.code === 'Space') this.jump = true; } this.down.add(e.code); this.by(false);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(e.code) || HELP.includes(e.key)) if (!(onPage(e) && /Up$|Down$/.test(e.code))) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
    // a finger lets sound start when it goes up again, and not before. Events that a tool makes up are a drag like any other
    const finger = (e: PointerEvent) => e.pointerType === 'touch' && e.isTrusted;
    el.addEventListener('pointerdown', (e) => { if (!finger(e)) return; e.preventDefault(); this.by(true); el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId); this.fingers.down(e); });
    el.addEventListener('pointermove', (e) => { if (finger(e)) this.fingers.move(e); }); for (const t of ['pointerup', 'pointercancel'] as const) el.addEventListener(t, (e) => { if (!finger(e)) return; if (t === 'pointerup') this.press(); this.fingers.up(e, t === 'pointerup'); });
    el.addEventListener('pointerdown', (e) => { if (finger(e)) return; this.press(); el.focus(); this.drag = true; if (e.pointerType === 'mouse' && !this.quiet) this.lock(); });
    addEventListener('pointerup', () => { this.drag = false; });
    addEventListener('pointermove', (e) => { if (finger(e)) return; if (!this.drag && document.pointerLockElement !== el) return; if (!this.quiet) this.looked += Math.abs(e.movementX) * .0028; this.yaw -= e.movementX * .0028; this.pitch += e.movementY * .0024; });
    addEventListener('wheel', (e) => {
      if (onPage(e) && !e.ctrlKey) return;
      e.preventDefault(); const u = e.deltaMode === 1 ? 16 : 1; this.zoom += Math.max(-120, Math.min(120, e.deltaY * u)) * (e.ctrlKey ? .012 : .0016);
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.yaw -= e.deltaX * u * .0022;   // sideways only when meant: a trackpad never scrolls quite straight
    }, { passive: false });
    let pinch = 1; const pinched = (e: Event) => { e.preventDefault(); if (this.touch) return; const s = (e as Event & { scale: number }).scale; if (e.type === 'gesturechange') this.zoom -= Math.log(s / pinch) * 1.2; pinch = s; };   // Safari's own event for a pinch on a trackpad. A phone sends it too, for any two fingers, also when one of them walks and the other looks round
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) el.addEventListener(t, pinched);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  get locked() { return document.pointerLockElement === this.el; }
  lock() { if (this.locked) return; try { (this.el.requestPointerLock as any)()?.catch?.(() => {}); } catch { /* a drag still works */ } }
  press() { this.onPress.forEach((f) => f()); }
  /** Let go of everything. */
  clear() { this.down.clear(); this.fingers.clear(); this.rest(); }
  /** A button on the glass that does what a key does. */
  tap(code: string) { this.press(); this.pressed.push(code); }
  /** Whether somebody means to walk, with whatever they have. */
  get walks() { return this.held('ArrowUp', 'ArrowDown', 'KeyW', 'KeyS', 'KeyA', 'KeyD') || Math.hypot(...this.fingers.push) > .2; }
  /** Forget what was asked, but not which keys are held: whoever opens the folio with W down and closes it again walks on. */
  rest() { this.drag = this.jump = false; this.ahead = this.yaw = this.pitch = this.zoom = this.glance = 0; }
  held(...c: string[]) { return c.some((k) => this.down.has(k) || k === 'ArrowUp' && this.ahead > 0); }
  /** Key codes pressed since the last call. */
  take() { const p = this.pressed; this.pressed = []; return p; }
  /** What A and D do: step aside, or turn. Unsaid they turn until somebody has looked round with the mouse, for with the keyboard alone there is no other way to. */
  aside: boolean | null = null; private looked = 0;
  get steps() { return this.aside ?? this.looked > .6; }
  private rate = 0;
  /** How far the walker and the view behind them turn together in dt seconds: with the arrow keys always, as if the eye were on a pole. */
  turn(dt: number) { if (this.sheet) return this.rate = 0; const s = this.steps, [side, ahead] = this.fingers.push, by = ahead > -.5 ? Math.sign(side) * Math.max(0, Math.abs(side) - .28) / .72 : 0, to = by ? by * .8 : (this.held('ArrowRight') || !s && this.held('KeyD') ? 1 : 0) - (this.held('ArrowLeft') || !s && this.held('KeyA') ? 1 : 0); this.rate += (to * 1.9 - this.rate) * (1 - Math.exp(-dt * (to ? 7 : 14))); if (!to && Math.abs(this.rate) < .02) this.rate = 0; return this.rate * dt; }
  get move(): [number, number] {
    const [side, ahead] = this.fingers.push; if (side || ahead) return [side * (ahead > -.5 && !this.sheet ? .6 : 1), ahead];   // a thumb pushed aside turns the view as well, or one would need two hands to go round a corner
    const s = this.steps || this.sheet, x = (s && this.held('KeyD') || this.sheet && this.held('ArrowRight') ? 1 : 0) - (s && this.held('KeyA') || this.sheet && this.held('ArrowLeft') ? 1 : 0), y = (this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0);
    const l = Math.hypot(x, y) || 1; return [x / l, y / l];
  }
  get run() { return this.held('ShiftLeft', 'ShiftRight') || this.fingers.runs; }
}
