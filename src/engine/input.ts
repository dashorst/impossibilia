/** Keyboard, mouse and trackpad, reduced to intents. */
export class Input {
  private down = new Set<string>();
  yaw = 0; pitch = 0; zoom = 0;
  jump = false;
  private pressed: string[] = [];
  private drag = false;
  /** Called for every press of a key or a button. A browser only lets sound start, or start again, from inside one. */
  readonly onPress: (() => void)[] = [];
  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) { this.clear(); return; }   // macOS sends no keyup for a key let go while Cmd is down
      this.press(); if (!e.repeat) { this.pressed.push(e.code); if (e.code === 'Space') this.jump = true; } this.down.add(e.code);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
    el.addEventListener('pointerdown', (e) => { this.press(); el.focus(); this.drag = true; if (e.pointerType === 'mouse') this.lock(); });
    addEventListener('pointerup', () => { this.drag = false; });
    addEventListener('pointermove', (e) => { if (!this.drag && document.pointerLockElement !== el) return; this.yaw -= e.movementX * .0028; this.pitch += e.movementY * .0024; });
    addEventListener('wheel', (e) => {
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
  get move(): [number, number] {
    const x = (this.held('KeyD', 'ArrowRight') ? 1 : 0) - (this.held('KeyA', 'ArrowLeft') ? 1 : 0), y = (this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0);
    const l = Math.hypot(x, y) || 1; return [x / l, y / l];
  }
  get run() { return this.held('ShiftLeft', 'ShiftRight'); }
}
