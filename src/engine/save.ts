/** What the game remembers between visits. */
export interface Save { found: Record<string, string[]>; tiles: Record<string, number[]>; seconds: number; last: number; /** Wonders the folio has spoken plainly about. It never goes back to hinting. */ plain: Record<string, string[]>; /** They have walked by themselves, and need not be shown how. */ walks: boolean; /** Whether A and D step aside, once somebody has said so. */ aside: boolean | null; /** Finished worlds and the colour of their tile, in the order they were finished. */ plates: [string, string][] }
const KEY = 'impossibilia.v1', PRINT = `${KEY}.print.`;

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const lists = <T>(x: unknown, ok: (v: unknown) => v is T) => Object.fromEntries(Object.entries(isRecord(x) ? x : {}).filter((e): e is [string, unknown[]] => Array.isArray(e[1])).map(([k, v]) => [k, [...new Set(v.filter(ok))]]));
const isText = (v: unknown): v is string => typeof v === 'string', isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isPlate = (v: unknown): v is [string, string] => Array.isArray(v) && v.length === 2 && v.every(isText);

/** Whatever storage holds, a usable save comes out: a field that is missing or damaged starts empty and the others are kept. */
export function parseSave(text: string | null): Save {
  let raw: unknown = null; try { raw = JSON.parse(text ?? 'null'); } catch { /* damaged: start again */ }
  const s = isRecord(raw) ? raw : {};
  return { found: lists(s.found, isText), tiles: lists(s.tiles, isCount), seconds: isCount(s.seconds) ? s.seconds : 0, last: isCount(s.last) ? Math.floor(s.last) : 0, plain: lists(s.plain, isText), walks: s.walks === true || isRecord(s.found) && Object.keys(s.found).length > 0 && s.walks !== false, aside: typeof s.aside === 'boolean' ? s.aside : null, plates: Array.isArray(s.plates) ? [...new Map(s.plates.filter(isPlate)).entries()].slice(0, 10) : [] };
}
// a private window may refuse storage altogether: the game then plays without memory
export function readSave(): Save { try { const text = localStorage.getItem(KEY); movePrints(text); return parseSave(text); } catch { return parseSave(null); } }
export function writeSave(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* see readSave */ } }

/** Everything this game ever put away here, and nothing of anybody else's. */
export function forget() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k); } catch { /* there was nothing then */ } }

/** Saves from before 23 December 2026 hold the pictures as well. */
function movePrints(text: string | null) { if (!text?.includes('"prints"')) return; const old = (JSON.parse(text) as { prints?: unknown }).prints; if (isRecord(old)) for (const [k, v] of Object.entries(old)) if (isText(v)) try { localStorage.setItem(PRINT + k, v); } catch { /* a full disk costs a picture, never the progress */ } }

/** The latest find in each world as a small picture. Kept apart, so that a full disk costs a picture and never the progress. */
export class Prints {
  private held = new Map<string, string>();
  constructor(private stored: boolean) {}
  get(world: string) { if (!this.held.has(world) && this.stored) try { const p = localStorage.getItem(PRINT + world); if (p) this.held.set(world, p); } catch { /* see readSave */ } return this.held.get(world); }
  set(world: string, url: string) { this.held.set(world, url); try { localStorage.setItem(PRINT + world, url); } catch { /* kept until the page closes */ } }
}
