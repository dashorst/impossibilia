/** How far a thumb goes from where it came down before the walker walks at full pace, in CSS pixels, and how far before they run. Closer than STILL it does nothing. */
export const REACH = 46; const RUN = 96, STILL = 7;
/** A finger that is up again within so many seconds and has hardly moved has tapped. */
const TAP = .5, SLIP = 12;
/** Two fingers that come down within so many milliseconds of each other belong together, wherever they land. */
const PAIR = 350;
/** What the distance between two fingers does to the eye. Out goes slowly, for one is soon far away and does not know how; back in goes fast. */
const OUT = 1, IN = 2;
interface Finger { id: number; x: number; y: number; x0: number; y0: number; at: number; far: number }

/**
 * What fingers on the glass mean. The first one on the left half is a stick, and the place where it comes down is its middle. Any other looks
 * round. Two that come down together zoom, also when one of them lands where the stick would be. A tap jumps, wherever it is.
 */
export class Fingers {
  /** The thumb on the stick, for whoever draws it. */ stick: Finger | null = null; private others: Finger[] = []; private apart = 0;
  constructor(private o: { look(dx: number, dy: number): void; zoom(by: number): void; tap(): void; /** Nobody walks now, so the whole glass is for looking. */ quiet(): boolean; /** There is nothing to look round at, so the whole glass is for walking. */ sheet(): boolean }) {}
  down(e: PointerEvent) {
    const f: Finger = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: e.timeStamp, far: 0 };
    if (this.stick && !this.others.length && e.timeStamp - this.stick.at < PAIR && this.stick.far < SLIP) { this.others = [this.stick, f]; this.stick = null; }
    else if (!this.stick && !this.others.length && !this.o.quiet() && (this.o.sheet() || e.clientX < innerWidth / 2)) this.stick = f; else if (!this.stick && this.others.length === 1 && !this.o.quiet() && e.clientX < innerWidth / 2 && e.timeStamp - this.others[0].at >= PAIR) this.stick = f; else if (this.others.length < 2) this.others.push(f);
    if (this.others.length === 2) { this.apart = this.gap(); for (const q of this.others) q.far = SLIP + 1; }   // neither of two is a tap
  }
  move(e: PointerEvent) {
    const f = this.stick?.id === e.pointerId ? this.stick : this.others.find((q) => q.id === e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.far = Math.max(f.far, Math.hypot(f.x - f.x0, f.y - f.y0));
    // the stick comes along with a thumb that goes on past the end of it, so that turning back answers at once
    if (f === this.stick) { const x = f.x - f.x0, y = f.y - f.y0, l = Math.hypot(x, y), most = RUN * 1.25; if (l > most) { f.x0 += x * (1 - most / l); f.y0 += y * (1 - most / l); } return; }
    if (this.others.length === 2) { const g = this.gap(); if (this.apart > 20 && g > 20) this.o.zoom(-Math.log(g / this.apart) * (g > this.apart ? IN : OUT)); this.apart = g; } else this.o.look(dx, dy);
  }
  up(e: PointerEvent, taps: boolean) {
    const f = this.stick?.id === e.pointerId ? this.stick : this.others.find((q) => q.id === e.pointerId); if (!f) return; if (f === this.stick) this.stick = null; else { this.others = this.others.filter((q) => q !== f); this.apart = this.gap(); for (const q of this.others) q.far = SLIP + 1; }
    if (taps && f.far < SLIP && e.timeStamp - f.at < TAP * 1000) this.o.tap();
  }
  clear() { this.stick = null; this.others = []; }
  private gap() { const [a, b] = this.others; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; }
  /** Where the stick is pushed, to the right and ahead, at most 1 long. */
  get push(): [number, number] { const s = this.stick; if (!s) return [0, 0]; const x = s.x - s.x0, y = s.y0 - s.y, l = Math.hypot(x, y); if (l < STILL) return [0, 0]; const k = Math.min(1, (l - STILL) / (REACH - STILL)) / l; return [x * k, y * k]; }
  /** Only straight ahead, more or less: a thumb that goes far to one side is steering. */
  get runs() { const s = this.stick; return !!s && Math.hypot(s.x - s.x0, s.y - s.y0) > RUN && (this.o.sheet() || s.y0 - s.y > Math.abs(s.x - s.x0) * .8); }
}
