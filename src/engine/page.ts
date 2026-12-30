import { ORDER, PLATES } from './world';

/** How the page of the folio is laid out, in metres from the middle of its foot: to the right, and up. A print is so wide and so high, and there are five in a row. */
export const W = 4.8, H = 2.7;
export const spot = (at: number): [x: number, up: number] => at < PLATES ? [(at % 5 - 2) * 6, at < 5 ? 14 : 8.7] : [9.6, 3.3];
/** Whoever walks straight on up the page from the glass comes between two of the prints, and into none of them. The middle of the glass lies so far up, and what the gates show of the page was kept from over a point a little further up. */
export const LANE = -3, GLASS = 1.85, BEGIN = 6.1, /** So high over the page that point is. */ OVER = 6.8;
/** Where somebody stands who has come out of place i: on the bare strip under its row, as far under it as BEGIN is, and at its corner on the side of the middle, where the way up the page leads into no print either. */
export function beside(i: number): [x: number, up: number] { const n = i === PLATES ? i : ORDER.indexOf(i); if (n < 0) return [LANE, BEGIN]; const [x, up] = spot(n); return [n === PLATES ? x - W / 2 - .6 : x > 0 ? x - 3 : x < -3 ? x + 3 : LANE, n === PLATES ? up - H * .33 : up - 2.6]; }
