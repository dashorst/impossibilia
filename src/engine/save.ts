/** What the game remembers between visits. */
export interface Save { found: Record<string, string[]>; tiles: Record<string, number[]>; seconds: number; last: number; /** From which place they came onto the folio, for whoever is there. */ back: number | null; /** Wonders the folio has spoken plainly about. It never goes back to hinting. */ plain: Record<string, string[]>; /** They have walked by themselves, and need not be shown how. */ walks: boolean; /** What has been explained to them, by name. Nothing is explained twice. */ told: string[]; /** Whether A and D step aside, once somebody has said so. */ aside: boolean | null; /** Finished worlds and the colour of their tile, in the order they were finished. */ plates: [string, string][] }
/** All there is to explain. Whoever finished a place before the save kept this has heard it. */
export const EXPLAINED = ['tile', 'reeled', 'step', 'twelve', 'dozen', 'sit', 'folio', 'more', 'led', 'tile way', 'across', 'print', 'prints'] as const;
export type Explained = typeof EXPLAINED[number];
const KEY = 'impossibilia.v1', PRINT = `${KEY}.print.`, /** Where the game before this one is put away. */ BEFORE = 'impossibilia.before';

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const lists = <T>(x: unknown, ok: (v: unknown) => v is T) => Object.fromEntries(Object.entries(isRecord(x) ? x : {}).filter((e): e is [string, unknown[]] => Array.isArray(e[1])).map(([k, v]) => [k, [...new Set(v.filter(ok))]]));
const isText = (v: unknown): v is string => typeof v === 'string', isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isPlate = (v: unknown): v is [string, string] => Array.isArray(v) && v.length === 2 && v.every(isText);

/** Whatever storage holds, a usable save comes out: a field that is missing or damaged starts empty and the others are kept. */
export function parseSave(text: string | null): Save {
  let raw: unknown = null; try { raw = JSON.parse(text ?? 'null'); } catch { /* damaged: start again */ }
  const s = isRecord(raw) ? raw : {};
  return { found: lists(s.found, isText), tiles: lists(s.tiles, isCount), seconds: isCount(s.seconds) ? s.seconds : 0, last: isCount(s.last) ? Math.floor(s.last) : 0, back: isCount(s.back) ? Math.floor(s.back) : null, plain: lists(s.plain, isText), told: Array.isArray(s.told) ? [...new Set(s.told.filter(isText))] : Array.isArray(s.plates) && s.plates.length ? [...EXPLAINED] : [], walks: s.walks === true || isRecord(s.found) && Object.keys(s.found).length > 0 && s.walks !== false, aside: typeof s.aside === 'boolean' ? s.aside : null, plates: Array.isArray(s.plates) ? [...new Map(s.plates.filter(isPlate)).entries()].slice(0, 10) : [] };
}
// a private window may refuse storage altogether: the game then plays without memory
export function readSave(): Save { try { const text = localStorage.getItem(KEY); movePrints(text); return parseSave(text); } catch { return parseSave(null); } }
/** A second tab that knows less than what lies there already does not write over it. */
export function writeSave(s: Save) { try { if (much(parseSave(localStorage.getItem(KEY))) <= much(s)) localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* see readSave */ } }

/** Everything this game ever put away here, and nothing of anybody else's. */
export function forget() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k); } catch { /* there was nothing then */ } }

const much = (s: Save) => s.plates.length * 100 + Object.values(s.found).flat().length + Object.values(s.tiles).flat().length;
const under = (root: string) => Object.keys(localStorage).filter((k) => k === root || k.startsWith(`${root}.`));
const move = (from: string, to: string) => { for (const k of under(from)) { const v = localStorage.getItem(k)!; localStorage.removeItem(k); try { localStorage.setItem(to + k.slice(from.length), v); } catch { /* a full disk costs a picture, never the progress: that goes first */ } } };
/** Nobody loses what they found by beginning again: it is put away, pictures and all, unless more than that lies there already. */
export function putAway() { try { const now = parseSave(localStorage.getItem(KEY)), old = before(); if (!much(now) || old && much(old) > much(now)) return; for (const k of under(BEFORE)) localStorage.removeItem(k); move(KEY, BEFORE); } catch { /* see readSave */ } }
/** The game that was put away, if there is one. */
export function before(): Save | null { try { const s = parseSave(localStorage.getItem(BEFORE)); return much(s) ? s : null; } catch { return null; } }
/** The game that was put away and this one change places. */
export function bringBack() { try { const held = 'impossibilia.held'; move(KEY, held); move(BEFORE, KEY); move(held, BEFORE); } catch { /* see readSave */ } }
/** For whoever lost their game: these places count as finished, with everything found in them. Tiles only where the frame of twelve is still among the pictures. */
export function grant(places: { key: string; color: string; finds: string[] }[], last: number) {
  const s = readSave(); for (const { key, color, finds } of places) { s.found[key] = [...finds]; if (!s.plates.some((p) => p[0] === key)) s.plates.push([key, color]); try { if (localStorage.getItem(`${PRINT}${key}.frame`)) s.tiles[key] = Array.from({ length: 12 }, (_, i) => i); } catch { /* see readSave */ } }
  s.plates.sort((a, b) => { const at = (k: string) => { const i = places.findIndex((p) => p.key === k); return i < 0 ? 99 : i; }; return at(a[0]) - at(b[0]); }); s.walks = true; s.last = last; writeSave(s);
}

/** Saves from before 23 December 2026 hold the pictures as well. */
function movePrints(text: string | null) { if (!text?.includes('"prints"')) return; const old = (JSON.parse(text) as { prints?: unknown }).prints; if (isRecord(old)) for (const [k, v] of Object.entries(old)) if (isText(v)) try { localStorage.setItem(PRINT + k, v); } catch { /* a full disk costs a picture, never the progress */ } }

/** The latest find in each world as a small picture. Kept apart, so that a full disk costs a picture and never the progress. */
export class Prints {
  private held = new Map<string, string>();
  constructor(private stored: boolean) {}
  get(world: string) { if (!this.held.has(world) && this.stored) try { const p = localStorage.getItem(PRINT + world); if (p) this.held.set(world, p); } catch { /* see readSave */ } return this.held.get(world); }
  set(world: string, url: string) { this.held.set(world, url); try { localStorage.setItem(PRINT + world, url); } catch { /* kept until the page closes */ } }
}
