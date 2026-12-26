import { LANGS } from '../lang';
import type { Game } from './game';
import { FOLIO, PLATES } from './world';

/** Where the counts are kept, and the one address where the game keeps any: a copy of it somewhere else counts nothing. */
const TO = 'https://dashorst.goatcounter.com/count', HOME = 'dashorst.github.io';
/** Minutes that are counted once somebody has played for so long. */
const MINUTES = [1, 2, 5, 10, 20, 40, 80, 160];
/** Seconds without a step or a look round after which nobody is taken to be playing. */
const AWAY = 120;
/** Metres after which somebody walks. */
const WALKS = 6;
/** Milliseconds between two messages. The other side takes four in a second. */
const APART = 500;

/** Whether this is the public page with somebody at it, and not a check or a copy. */
export const counts = () => location.hostname === HOME && !navigator.webdriver && !new URLSearchParams(location.search).has('manual');

/**
 * How often the game is opened, how far people come in it and for how long they play, in numbers only. A message says that something was reached,
 * each at most once for every time the page is opened, and never by whom: `ns` asks the other side not to tell visitors apart, no
 * cookie goes along, and nothing is put away in the browser for it. So everything is a step that was reached and not where somebody stopped.
 */
export class Count {
  private said = new Set<string>(); private queue: string[] = []; private next = 0; private away = 0; private went = 0;
  /** Seconds spent on each thing, and the places somebody began with nothing found since the page was opened: only of those it is known how long they took. */
  private spent = new Map<string, number>(); private whole = new Set<string>();
  constructor(private g: Game) {
    const isNew = !g.save.seconds; this.say('/', 'Opened the page', document.referrer); this.post();   // before the first place is loaded, for not everybody waits for that
    g.on('enter', ({ world: { key }, index }) => {
      this.say('start', 'Stands in a place'); if (g.watch.on) return; if (isNew) this.say('start/new', 'Stands in a place for the first time'); if (g.input.touch) this.say('start/touch', 'Plays with thumbs');
      this.say(`${key}/in`, `${name(index)}: came in`); if (!g.save.found[key]?.length) this.whole.add(key);
    });
    g.on('wonder', ({ world: { key, wonders }, id, fresh }) => {
      if (g.watch.on || !fresh) return; if (g.index >= PLATES) { this.say('end', 'Reached the end'); return; }
      this.say(`${key}/found ${g.save.found[key].length}`, `${name(g.index)}: ${g.save.found[key].length} of ${wonders.length} found`); this.say(`${key}/which/${id}`, `${name(g.index)}: ${wonders.find((w) => w.id === id)?.line}`);
    });
    g.on('tessera', ({ world: { key }, count, total }) => { if (!g.watch.on && count % 4 === 0) this.say(`${key}/tiles ${count}`, `${name(g.index)}: ${count} of ${total} tiles`); });
    g.on('complete', ({ world: { key }, count }) => { if (g.watch.on) return; this.say(`places/${count}`, `Finished ${count} of ${PLATES} places`); if (this.whole.has(key)) { const t = took(this.spent.get(`${key}/stay`) ?? 0); this.say(`${key}/took ${t}`, `${name(g.index)}: finished in ${t}`); } });
    addEventListener('pagehide', () => { for (const m of this.queue.splice(0)) send(m); });
  }
  /** `dt`: seconds since the last picture, for as long as the page is looked at. */
  update(dt: number) {
    this.post(); const { g } = this; if (!g.ready) return;
    if (g.watch.on) { this.say('watch', 'Sat back to watch'); this.spend('watch', 'Watched', dt); return; }
    const k = g.walker; this.away = k.speed > .1 || g.orbit.idle < 1 ? 0 : this.away + dt; if ((this.went += k.speed * dt) > WALKS) this.say('walk', 'Walks'); if (this.away > AWAY) return;
    this.spend('play', 'Played', dt); if (g.index !== FOLIO) this.spend(`${g.world.key}/stay`, `${name(g.index)}: stayed`, dt);
  }
  private post() { const now = performance.now(); if (!this.queue.length || now < this.next) return; send(this.queue.shift()!); this.next = now + APART; }
  private spend(on: string, what: string, dt: number) { const was = this.spent.get(on) ?? 0, now = was + dt; this.spent.set(on, now); for (const m of MINUTES) if (was < m * 60 && now >= m * 60) this.say(`${on} ${m} min`, `${what} for ${m} min`); }
  /** The one path that begins with a stroke is a page to the other side, the others are events. `from`: the page that led here. */
  private say(path: string, title: string, from = '') {
    if (this.said.has(path)) return; this.said.add(path);
    this.queue.push(`${TO}?${new URLSearchParams({ p: path, t: title, ns: '1', ...(path === '/' ? {} : { e: '1' }), ...(from ? { r: from } : {}), rnd: Math.random().toString(36).slice(2, 7) })}`);
  }
}

const name = (i: number) => LANGS.en.names[i] ?? (i === FOLIO ? LANGS.en.page : LANGS.en.last);
const took = (s: number) => { const i = MINUTES.findIndex((m) => s < m * 60); return i < 0 ? `over ${MINUTES.at(-1)} min` : i ? `${MINUTES[i - 1]}-${MINUTES[i]} min` : `under ${MINUTES[0]} min`; };
/** Whoever blocks it, or has no line, plays on and is not counted. */
const send = (url: string) => { fetch(url, { method: 'POST', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }).catch(() => { /* one count less */ }); };
