/** Keyboard, mouse and trackpad, reduced to intents. */
export class Input {
  private down = new Set<string>();
  yaw = 0; pitch = 0; zoom = 0;
  jump = false;
  touched = false;
  private pressed: string[] = [];
  private drag = false;
  onFirst: (() => void)[] = [];
  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      this.first(); if (!e.repeat) { this.pressed.push(e.code); if (e.code === 'Space') this.jump = true; } this.down.add(e.code);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => { this.down.clear(); this.drag = false; });
    el.addEventListener('pointerdown', (e) => { this.first(); el.focus(); this.drag = true; if (e.pointerType === 'mouse' && document.pointerLockElement !== el) { try { (el.requestPointerLock as any)()?.catch?.(() => {}); } catch { /* the drag still works */ } } });
    addEventListener('pointerup', () => { this.drag = false; });
    addEventListener('pointermove', (e) => { if (!this.drag && document.pointerLockElement !== el) return; this.yaw -= e.movementX * .0028; this.pitch += e.movementY * .0024; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.first(); const u = e.deltaMode === 1 ? 16 : 1; this.zoom += Math.max(-120, Math.min(120, e.deltaY * u)) * (e.ctrlKey ? .012 : .0016); if (!e.ctrlKey) this.yaw -= e.deltaX * u * .0022; }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  private first() { if (!this.touched) { this.touched = true; this.onFirst.forEach((f) => f()); } }
  held(...c: string[]) { return c.some((k) => this.down.has(k)); }
  /** Key codes pressed since the last call. */
  take() { const p = this.pressed; this.pressed = []; return p; }
  get move(): [number, number] {
    const x = (this.held('KeyD', 'ArrowRight') ? 1 : 0) - (this.held('KeyA', 'ArrowLeft') ? 1 : 0), y = (this.held('KeyW', 'ArrowUp') ? 1 : 0) - (this.held('KeyS', 'ArrowDown') ? 1 : 0);
    const l = Math.hypot(x, y) || 1; return [x / l, y / l];
  }
  get run() { return this.held('ShiftLeft', 'ShiftRight'); }
}
