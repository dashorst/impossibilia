/** The question mark, wherever it is on this keyboard, also for whoever forgets the Shift. */
const HELP = ['?', '/'];
/** Whether something is meant for a page that lies over the picture, which scrolls by itself where it does not fit. */
const onPage = (e: Event) => e.target instanceof Element && !!e.target.closest('#folio');
/** Keyboard, mouse and trackpad, reduced to intents. */
export class Input {
  private down = new Set<string>();
  yaw = 0; pitch = 0; zoom = 0;
  jump = false;
  /** The walker goes by itself. Whoever watches can drag and scroll to look round, and keeps their pointer. */ quiet = false;
  private pressed: string[] = [];
  private drag = false;
  /** Called for every press of a key or a button. A browser only lets sound start, or start again, from inside one. */
  readonly onPress: (() => void)[] = [];
  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) { this.clear(); return; }   // macOS sends no keyup for a key let go while Cmd is down
      // an Enter that chooses a line of the folio is for that line, and for nothing after it
      this.press(); if (!e.repeat && !(e.code === 'Enter' && e.target instanceof HTMLButtonElement)) { this.pressed.push(HELP.includes(e.key) ? '?' : e.code); if (e.code === 'Space') this.jump = true; } this.down.add(e.code);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) || HELP.includes(e.key)) if (!(onPage(e) && (e.code === 'ArrowUp' || e.code === 'ArrowDown'))) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
    el.addEventListener('pointerdown', (e) => { this.press(); el.focus(); this.drag = true; if (e.pointerType === 'mouse' && !this.quiet) this.lock(); });
    addEventListener('pointerup', () => { this.drag = false; });
    addEventListener('pointermove', (e) => { if (!this.drag && document.pointerLockElement !== el) return; if (!this.quiet) this.looked += Math.abs(e.movementX) * .0028; this.yaw -= e.movementX * .0028; this.pitch += e.movementY * .0024; });
    addEventListener('wheel', (e) => {
      if (onPage(e) && !e.ctrlKey) return;
      e.preventDefault(); const u = e.deltaMode === 1 ? 16 : 1; this.zoom += Math.max(-120, Math.min(120, e.deltaY * u)) * (e.ctrlKey ? .012 : .0016);
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.yaw -= e.deltaX * u * .0022;   // sideways only when meant: a trackpad never scrolls quite straight
    }, { passive: false });
    let pinch = 1; const pinched = (e: Event) => { e.preventDefault(); const s = (e as Event & { scale: number }).scale; if (e.type === 'gesturechange') this.zoom -= Math.log(s / pinch) * 1.2; pinch = s; };   // Safari's own event for a pinch
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) el.addEventListener(t, pinched);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  get locked() { return document.pointerLockElement === this.el; }
  lock() { if (this.locked) return; try { (this.el.requestPointerLock as any)()?.catch?.(() => {}); } catch { /* a drag still works */ } }
  private press() { this.onPress.forEach((f) => f()); }
  /** Let go of everything. */
  clear() { this.down.clear(); this.rest(); }
  /** Forget what was asked, but not which keys are held: whoever opens the folio with W down and closes it again walks on. */
  rest() { this.drag = this.jump = false; this.yaw = this.pitch = this.zoom = 0; }
  held(...c: string[]) { return c.some((k) => this.down.has(k)); }
  /** Key codes pressed since the last call. */
  take() { const p = this.pressed; this.pressed = []; return p; }
  /** What A and D do: step aside, or turn. Unsaid they turn until somebody has looked round with the mouse, for with the keyboard alone there is no other way to. */
  aside: boolean | null = null; private looked = 0;
  get steps() { return this.aside ?? this.looked > .6; }
  private rate = 0;
  /** How far the walker and the view behind them turn together in dt seconds: with the arrow keys always, as if the eye were on a pole. */
  turn(dt: number) { const s = this.steps, to = (this.held('ArrowRight') || !s && this.held('KeyD') ? 1 : 0) - (this.held('ArrowLeft') || !s && this.held('KeyA') ? 1 : 0); this.rate += (to * 1.9 - this.rate) * (1 - Math.exp(-dt * (to ? 7 : 14))); if (!to && Math.abs(this.rate) < .02) this.rate = 0; return this.rate * dt; }
  get move(): [number, number] {
    const s = this.steps, x = (s && this.held('KeyD') ? 1 : 0) - (s && this.held('KeyA') ? 1 : 0), y = (this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0);
    const l = Math.hypot(x, y) || 1; return [x / l, y / l];
  }
  get run() { return this.held('ShiftLeft', 'ShiftRight'); }
}
