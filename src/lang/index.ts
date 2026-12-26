import { FOLIO } from '../engine/world';
import { en, type Words } from './en';
import { es } from './es';
import { nl } from './nl';
import { enTouch, esTouch, nlTouch, type Some } from './touch';

export type { Words } from './en';
export const LANGS = { en, es, nl } satisfies Record<string, Words>;
export type Lang = keyof typeof LANGS;
const KEY = 'impossibilia.lang', is = (x: string | null | undefined): x is Lang => !!x && x in LANGS;

/** The language somebody chose here before, or else the first of those their browser asks for that the game speaks. A link may ask for one with ?lang=. */
function first(): Lang {
  const asked = new URLSearchParams(location.search).get('lang'); if (is(asked)) return asked;
  try { const kept = localStorage.getItem(KEY); if (is(kept)) return kept; } catch { /* a private window: the browser says it */ }
  return (navigator.languages ?? [navigator.language]).map((l) => l.slice(0, 2).toLowerCase()).find(is) ?? 'en';
}
/** The same words with what is different for somebody without keys. */
const over = <T extends object>(a: T, b: Some<T>): T => { const o = { ...a } as Record<string, unknown>; for (const [k, v] of Object.entries(b)) { const x = o[k]; o[k] = v && x && typeof v === 'object' && typeof x === 'object' && !Array.isArray(v) ? over(x, v) : v; } return o as T; };
const TOUCH: Record<Lang, Words> = { en: over<Words>(en, enTouch), es: over<Words>(es, esTouch), nl: over<Words>(nl, nlTouch) };
let now: Lang = first(), fingers = false; const heard = new Set<() => void>();
document.documentElement.lang = now;

/** Everything the game says, in the language of the moment. Asked for each time something is said, never kept. */
export const words = (): Words => (fingers ? TOUCH : LANGS)[now];
/** Whether it speaks to somebody with fingers on glass, or with a keyboard. */
export function forFingers(on: boolean) { if (on === fingers) return; fingers = on; for (const f of heard) f(); }
export const lang = () => now;
/** From here on it speaks another language, also the next time somebody comes. */
export function speak(l: Lang) { if (l === now) return; now = l; document.documentElement.lang = l; try { localStorage.setItem(KEY, l); } catch { /* then only until the page closes */ } for (const f of heard) f(); }
/** Called when the language changes, by whoever has something written that stays. Gives back what stops that. */
export const onSpeak = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };

/** Where the walker can go, by number. */
export const nameOf = (i: number) => words().names[i] ?? (i === FOLIO ? words().page : words().last);
/** What is said about a wonder that was found. */
export const lineOf = (world: string, w: { id: string; line: string }) => (words().lines as Record<string, Record<string, string>> | null)?.[world]?.[w.id] ?? w.line;
export const clueOf = (world: string, id: string): [hint: string, plain?: string] | undefined => (words().clues as Record<string, Record<string, [string, string?]>>)[world]?.[id];
