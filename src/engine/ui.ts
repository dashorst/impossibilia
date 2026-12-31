import { DOZEN, frame, KEYS, type Game } from './game';
import { FOLIO, ORDER, plateOf, PLATES } from './world';
import { folioIcon, lampIcon, Pad } from './pad';
import { clueOf, forFingers, lang, LANGS, lineOf, nameOf, onSpeak, speak, words, type Lang } from '../lang';
import { before, type Explained } from './save';
import { PROMPT } from '../lang/prompt';
import { Keyboard } from './keyboard';
import { Tally } from './tally';
import { Drawing } from '../worlds/coda/drawing';
import { MOODS } from '../worlds/coda/moods';

/** Seconds without a find after which the folio speaks plainly. */
const PLAIN = 180;
const CSS = `
#word,#folio{position:fixed;pointer-events:none;font-family:"Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif;user-select:none}
#word{left:0;right:0;top:0;height:0;will-change:transform}#cap{position:absolute;left:0;right:0;top:0;text-align:center;font-size:clamp(19px,1.72vw,28px);line-height:1.32;font-style:italic;color:#fff8ea;text-shadow:0 0 14px #1a1020,0 0 5px #1a1020,0 1px 3px #1a1020;opacity:0;transition:opacity .7s}
#cap span{display:inline-block;max-width:min(33em,84vw);text-wrap:balance;padding:.75em 3em;background:radial-gradient(closest-side,#1a1020b8,#1a102080 60%,#1a102000)}
#ttl.end{top:auto;bottom:7vh}#ttl.end b{font-size:clamp(24px,2.7vw,46px)}
#folio{--u:min(1vw,1.66vh);inset:0;background:#efe6d2;color:#1f1a17;opacity:0;transition:opacity .35s;display:grid;place-content:safe center;justify-items:center;gap:calc(1.15*var(--u));overflow:auto}
#folio.on{opacity:1;pointer-events:auto}#folio .p{display:grid;grid-template-columns:repeat(5,calc(16.6*var(--u)));gap:calc(1.5*var(--u)) calc(1.7*var(--u))}
#folio button{all:unset;cursor:pointer;display:flex;flex-direction:column;gap:calc(.5*var(--u));font-size:clamp(12.5px,calc(1.24*var(--u)),24px);line-height:1.2}
#folio .im{position:relative;aspect-ratio:16/9;border:1px solid #1f1a17;box-sizing:border-box;overflow:hidden;background:#e6dbc2}#folio .im i{position:absolute;inset:0;background:center/cover}#folio .im .far{filter:grayscale(1) brightness(1.7) contrast(1.15);opacity:.36;mix-blend-mode:multiply;transition:opacity .3s,filter .3s}#folio .im .far.deep{opacity:.17}#folio .im .far.all{filter:none;opacity:1;mix-blend-mode:normal}#folio button:hover .far:not(.all),#folio button:focus-visible .far:not(.all){opacity:.8}
#folio .im .pr{-webkit-mask:linear-gradient(#000 var(--f),#0000 calc(var(--f) + 9%));mask:linear-gradient(#000 var(--f),#0000 calc(var(--f) + 9%));transition:opacity .3s}#folio button:hover .pr,#folio button:focus-visible .pr{opacity:0}#folio .im .fr{background-size:100% 100%}#folio .im:has(.fr) .far{inset:12.6% 7.1%}
#folio button.here .im{outline:2px solid #1f1a17;outline-offset:3px}#folio button:focus-visible .im{outline:2px solid #1f1a17}#folio .n{flex:1}#folio .n b{font-weight:400;font-style:italic;opacity:.6;margin-right:.5em}
#folio .pip{display:flex;align-items:center;gap:calc(.42*var(--u))}#folio .pip u{width:calc(.72*var(--u));height:calc(.72*var(--u));border-radius:50%;border:1px solid #1f1a17;box-sizing:border-box}#folio .pip u.y{background:#1f1a17}#folio svg.arcs{display:block;flex:none;height:calc(1.02*var(--u));margin-left:calc(.7*var(--u));overflow:visible}#folio .air i{display:none}#folio .air.how>*{display:none}#folio .air.how i{display:block}#folio .said li:not(.no){cursor:help}#folio .air{min-height:calc(3.4*var(--u));display:flex;align-items:center;gap:calc(1.1*var(--u));font-size:clamp(11.5px,calc(1.3*var(--u)),25px);line-height:1.28}#folio .air svg.arcs{height:calc(2.1*var(--u));margin:0}
#folio .low{display:grid;grid-template-columns:calc(53.2*var(--u)) calc(34.9*var(--u));gap:calc(1.7*var(--u));margin-top:calc(.5*var(--u));align-items:stretch}#folio .said{display:flex;flex-direction:column;gap:calc(.85*var(--u))}#folio .said p{margin-top:auto}
#folio h2{margin:0;font-weight:400;font-size:clamp(17px,calc(2.1*var(--u)),40px);line-height:1.1}#folio h2 b{font-weight:400;font-style:italic;opacity:.6;margin-right:.5em}
#folio .top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:.5em calc(2*var(--u))}#folio button.onto{flex-direction:row;align-items:center;gap:.5em;font-size:clamp(12.5px,calc(1.3*var(--u)),25px)}#folio .onto span{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.22em}#folio .onto svg{flex:none;height:1.75em;margin:-.3em 0;overflow:visible;stroke:#1f1a17;stroke-width:1;stroke-linejoin:round}#folio .onto:is(:hover,:focus-visible) span{text-decoration-thickness:2px}
#folio button.last{gap:calc(.7*var(--u));font-size:clamp(12px,calc(1.24*var(--u)),24px)}#folio .last canvas{display:block;box-sizing:border-box;width:100%;height:calc(17.4*var(--u));border:1px solid #1f1a17}#folio .last span{text-align:center}#folio .end{font-size:clamp(12.5px,calc(1.5*var(--u)),29px)}#folio button.shut{cursor:default;font-style:italic;color:#6d5c4a}#folio button.here canvas{outline:2px solid #1f1a17;outline-offset:3px}#folio button:focus-visible canvas{outline:2px solid #1f1a17}
#folio p{margin:0;font-style:italic;font-size:clamp(12px,calc(1.12*var(--u)),20px);line-height:1.36;color:#6d5c4a}
#folio ul{list-style:none;margin:0;padding:0;display:grid;gap:.26em;font-size:clamp(11.5px,calc(1.3*var(--u)),25px);line-height:1.28}#folio li{position:relative;padding-left:1.5em}#folio li:before{content:"";position:absolute;left:0;top:.36em;width:.55em;height:.55em;box-sizing:border-box;border:1px solid #1f1a17;border-radius:50%;background:#1f1a17}#folio li.no{font-style:italic;color:#6d5c4a}#folio li.no:before{background:none}#folio li.tape{padding-bottom:.28em;background:repeating-linear-gradient(90deg,#1f1a17 0 1px,#0000 1px .62em) 0 100%/var(--t) .2em no-repeat,linear-gradient(#e0a02c,#e0a02c) 0 100%/var(--t) .2em no-repeat}
#keys{position:fixed;left:0;right:0;bottom:15vh;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:1.1em;font:italic clamp(18px,1.5vw,26px)/1.3 "Hoefler Text","Iowan Old Style",Palatino,"Palatino Linotype",Georgia,serif;color:#fff8ea;text-shadow:0 0 14px #1a1020,0 0 5px #1a1020,0 1px 3px #1a1020;opacity:0;transition:opacity .7s}#keys.on{opacity:1}
#keys p{margin:0;display:flex;align-items:center;gap:.7em;padding:.5em 2.6em;background:radial-gradient(closest-side,#1a1020b0,#1a102088 62%,#1a102000)}#keys.first{font-size:clamp(21px,1.95vw,34px);gap:.5em}#keys .set{display:grid;grid-template-columns:repeat(3,auto);gap:.24em}#keys .set u:first-child{grid-column:2}#keys .set u:nth-child(2){grid-column:1}
#keys u{display:grid;place-items:center;box-sizing:border-box;min-width:2.2em;height:2.2em;padding:0 .55em;text-decoration:none;font-style:normal;font-size:.95em;color:#1f1a17;text-shadow:none;background:#efe6d2;border:1.5px solid #1f1a17;border-radius:.34em;box-shadow:0 .18em 0 #1f1a17,0 .3em .9em #1a102088;transition:transform .08s,box-shadow .08s,background .08s}
#keys u.down{background:#e0a02c;transform:translateY(.14em);box-shadow:0 .04em 0 #1f1a17}#keys.first .set u:first-child:not(.down){animation:press 2.2s ease-in-out infinite}@keyframes press{0%,62%,100%{transform:none;background:#efe6d2;box-shadow:0 .18em 0 #1f1a17}76%,86%{transform:translateY(.14em);background:#e0a02c;box-shadow:0 .04em 0 #1f1a17}}
#folio :is(.again,.tongues){display:flex;gap:1.6em;align-items:baseline;justify-content:center}#folio :is(.again,.tongues) button{display:inline;font-size:inherit;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.22em;color:#6d5c4a}#folio :is(.again,.tongues) button:hover,#folio :is(.again,.tongues) button:focus-visible{color:#1f1a17}#folio :is(.again,.tongues) button.sure{color:#a03c17}#folio .side{display:flex;flex-direction:column;justify-content:space-between;gap:calc(.6*var(--u))}#folio .tongues{gap:1.2em}#folio .tongues button[aria-pressed=true]{color:#1f1a17;text-decoration:none}
#folio .by{display:flex;justify-content:space-between;align-items:baseline;gap:1em}#folio .about{display:grid;grid-template-columns:minmax(0,25em) minmax(0,33em);gap:3.6em;padding:3vh 3vw;font-size:clamp(14px,calc(1.42*var(--u)),27px);line-height:1.4}#folio .about section{display:flex;flex-direction:column;gap:.78em}#folio .about h2{font-size:1.62em;margin-bottom:.1em}#folio .about p{font-size:.84em}#folio .about a{color:inherit;text-decoration-thickness:1px;text-underline-offset:.2em}#folio .about strong{font-weight:400;font-size:1.18em}
#folio .about .initial{display:inline;font-size:inherit;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.2em}#folio .about .initial:focus-visible{outline:1px solid #1f1a17;outline-offset:3px}#folio .about.asked{grid-template-columns:minmax(0,20em) minmax(0,42em)}#folio .about .prompt{white-space:pre-wrap;font-style:normal;font-size:.9em;line-height:1.36}
#folio .about blockquote{margin:0 0 .3em;padding-left:1.1em;border-left:2px solid #e0a02c;font-style:italic}#folio .about footer{font-style:normal;font-size:.86em;color:#6d5c4a;margin-top:.25em}#folio .about .foot{margin-top:auto;display:flex;flex-direction:column;gap:.8em}#folio .about .made{color:#1f1a17;border-top:1px solid #1f1a1766;padding-top:1em}#folio .about :is(.again,.tongues){justify-content:flex-start}@media (max-width:900px),(max-aspect-ratio:1/1){#folio .about,#folio .about.asked{grid-template-columns:minmax(0,34em)}}
#keys.glass{bottom:calc(9vh + env(safe-area-inset-bottom));font-size:17px;gap:.5em}#keys.glass .both{display:flex;justify-content:space-between;width:100vw;padding:0 5vw;box-sizing:border-box}#keys.glass .both p{flex-direction:column;width:40vw;max-width:15em;text-align:center;padding:.8em 1em;gap:.6em}#keys.glass i{display:grid;place-items:center;flex:none}#keys.glass b{width:54px;height:54px;border-radius:50%;border:1.5px solid #fff8ea;background:radial-gradient(#fff8eac0 0 34%,#0000 36%);box-shadow:0 0 8px #1a1020}#keys.glass:not(.first) b{width:26px;height:26px;border-color:#ffc861}
#keys.glass svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:1.5}#keys.glass svg .x{display:none}#keys.glass button{all:unset;pointer-events:auto;padding:.7em 1.5em;border-radius:2em;background:#1a1020a0;touch-action:manipulation}#keys.glass:not(.on) button{pointer-events:none}#keys.glass.first .l b{animation:push 2.4s ease-in-out infinite}@keyframes push{0%,55%,100%{background-position:0 0}72%,86%{background-position:0 -9px}}
@media (max-width:900px),(max-height:560px){#folio{--u:.84vw;place-content:start center;gap:18px;padding:calc(62px + env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) calc(26px + env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));box-sizing:border-box;-webkit-overflow-scrolling:touch}#folio button{font-size:13px}#folio h2{font-size:23px}#folio ul{font-size:15.500px;gap:.5em}#folio p,#folio .air{font-size:14px}#folio .air svg.arcs{height:17px}#folio .pip u{width:7px;height:7px}#folio svg.arcs{height:10px}#folio button.last{font-size:14px}#folio .end{font-size:15px}#folio button.onto{font-size:16px;padding:.5em 0}
#folio :is(.again,.tongues){flex-wrap:wrap;gap:0 1.7em;font-size:15px}#folio :is(.again,.tongues) button{padding:.55em 0}#folio .about{padding:0;font-size:16.500px;gap:.78em}#folio .about section{display:contents}#folio .about section+section h2{margin-top:1.1em}#folio .about .foot{order:2;margin-top:1.2em}#cap{font-size:17.500px}#cap span{max-width:88vw;padding:.7em 1.8em}#ttl b{padding:0 6vw;text-wrap:balance}}
@media (max-width:600px){#folio{--u:2.5vw}#folio .p{grid-template-columns:repeat(2,minmax(0,1fr));width:calc(100vw - 36px);gap:16px}#folio .low{grid-template-columns:minmax(0,1fr);width:calc(100vw - 36px);gap:22px}#folio .again{justify-content:flex-start}}
body.print #ttl,body.print #word,body.print #keys{opacity:0!important;transition:opacity .3s}
#mat{position:fixed;inset:0;pointer-events:none}#mat canvas{display:block;width:100%;height:100%}#mat.negative{filter:invert(1) hue-rotate(180deg)}`;

/** Three jumps, and in each the four tiles that hold it. A jump that has all of them is filled. */
const arcs = (have: number) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), at = (x: number, a: number) => `${(x + 14 - 14 * Math.cos(a)).toFixed(2)} ${(18 - 16 * Math.sin(a)).toFixed(2)}`; e.setAttribute('viewBox', '-1 0 94 20'); e.setAttribute('class', 'arcs'); e.setAttribute('aria-hidden', 'true');
  e.innerHTML = [0, 1, 2].map((j) => { const x = j * 32; return `${have >= 4 * j + 4 ? `<path d="M${at(x, 0)}A14 16 0 0 1 ${at(x, Math.PI)}Z" fill="#b4552d" opacity=".26"/>` : ''}${[0, 1, 2, 3].map((q) => { const got = have > 4 * j + q, a = (q + .1) * Math.PI / 4, b = (q + .9) * Math.PI / 4; return `<path d="M${at(x, a)}A14 16 0 0 1 ${at(x, b)}" fill="none" stroke="${got ? '#b4552d' : '#1f1a17'}" stroke-width="${got ? 3 : 1.3}" opacity="${got ? 1 : .38}"/>`; }).join('')}`; }).join(''); return e;
};
/** `what`: which explanation it is. `since`: how long it has waited. */
interface Line { s: string; wonder: boolean; lamp?: boolean; what?: Explained; since?: number }
/** How long a line stands there: so many seconds and so many more for every letter, for somebody who has their hands free. For whoever runs, jumps or turns, that time goes by this much slower, but no line stands longer than the last of these. */
const READ = 2.6, LETTER = .062, BUSY = .5, MOST = 16;
/** Where on the screen it stands: this far below the walker's feet, and no higher or lower than this. Lower down while the eye shows something, or keys are drawn there. All in parts of its height, and how far it goes along with them to the side in parts of its width. */
const BELOW = .035, HIGHEST = .56, LOWEST = .8, ASIDE = .86, ASTRAY = .14;
/** Where the page about the game leads. */
/** The walker as they are drawn on the page: hat, cloak and lamp, as on the eleventh sheet. */
const DRAWN = '<svg viewBox="-8 -30 20 32" aria-hidden="true"><circle cx="9" cy="-17" r="5" fill="#ffd77a" stroke="none" opacity=".6"/><circle cx="9" cy="-17" r="1.7" fill="#fff3cf"/><path d="M-1.6-21Q-5.4-9-6.6 0 0 1.8 6.6 0 5.2-9 1.6-21z" fill="#232a4e"/><path d="M0-29 7.4-20.4Q0-18.2-7.4-20.4zM0-29-1-19.4" fill="#fbf5e6"/></svg>';
const LINKS = { karpathy: 'https://x.com/karpathy/status/1886192184808149383', slopwater: 'https://games.tslop.org/slopwater/', prompt: 'https://developers.openai.com/showcase/slopwater', source: 'https://github.com/dashorst/impossibilia' };
/** Seconds after which the folio no longer repeats what was said last. */
const RECENT = 300;
/** Seconds that a line takes to go, seconds of silence before something is explained, and how long an explanation waits for them. */
const GO = .7, HUSH = 20, STALE = 60;
/** Whoever has walked this many metres knows the keys, however much they click to look round, until nobody has walked for so many seconds and it may be somebody else. */
const KNOWS = 60, ANOTHER = 120;
/** Whoever opens the game on a bench has so many seconds of it before anything is explained, unless they get up. */
const FIRST = 12;
/** Seconds that somebody who presses Enter to begin is walked ahead. */
const BEGINS = .9;
/** Two lines of fading type and one folio. There is nothing else on the screen. */
export class Ui {
  /** All that is said in the picture stands here, close to the walker, for that is where whoever plays is looking. */ private word: HTMLElement; private y = LOWEST; private x = 0; /** Seconds that a line has been there, and how high it is. */ private up = 0; private tall = 0; private recent = { s: '', at: -1e9, found: false }; private cap: HTMLElement; private ttl: HTMLElement; private tape: HTMLElement; private keys: HTMLElement; /** Which keys are being shown: how to walk, or what else there is. */ private lesson: 0 | 1 | 2 = 0; private left = 0; private paced = 0; private was = 0; private clicks = 0; private stood = 0; private folio: HTMLElement; private t = 0; private queue: Line[] = []; private shown: Line = { s: '', wonder: false }; private busy = 0; private wet = 0; /** Whether the mouse was held when the folio opened. */ private held = false; private mat = Object.assign(document.createElement('div'), { id: 'mat' }); private matted = ''; /** Seconds since anything was said. */ private hush = 0; /** When somebody last tried to jump in the air and could not. Below nought they have been told what it takes. */ private tried = 0; private later: { in: number; a: string; b: string } | null = null; /** What was not said yet when somebody walked on into the next plate. */ private owed: { a: string; b: string } | null = null;
  /** What every key does, for whoever asks. */ readonly board: Keyboard; private pad: Pad; private tally: Tally; private last = new Drawing();
  constructor(private g: Game) {
    forFingers(g.input.touch); g.input.onTouch = () => { forFingers(g.input.touch); g.resize(); }; this.board = new Keyboard(g); this.tally = new Tally(g); const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const mk = (id: string) => { const e = document.createElement('div'); e.id = id; document.body.append(e); return e; };
    document.body.append(this.mat); this.word = mk('word'); this.cap = mk('cap'); this.cap.setAttribute('role', 'status'); this.word.append(this.cap, this.tally.el); this.ttl = document.getElementById('ttl')!; this.tape = document.getElementById('tape')!; this.keys = mk('keys'); this.folio = mk('folio'); this.folio.inert = true; this.pad = new Pad(g, this);
    this.tape.setAttribute('aria-label', words().loading); onSpeak(() => this.retell());
    g.on('loading', (e) => this.measure(e.part)); g.canvas.addEventListener('pointerdown', () => { this.clicks++; });
    g.on('wonder', (e) => this.now(e.line));
    g.on('complete', (e) => { this.later = { in: 7, a: words().complete(e.count), b: this.onward() }; this.once('print', words().stitched); });
    g.on('tell', (e) => this.lamp(e.line));
    g.on('gate', (e) => this.say(e.index >= PLATES ? words().gateLast : words().gate(nameOf(e.index))));
    g.on('wedged', () => this.say(words().wedged));
    g.on('reeled', () => this.once('reeled', words().reeled));
    // what tiles are for is said when they first do it. How many there are stands at the top of the screen
    g.on('tessera', (e) => { this.once('tile', words().tile); if (e.count >= 4 && e.count < 8) this.once('step', words().step); if (g.carried >= DOZEN && e.count < DOZEN) this.once('dozen', words().dozen); });
    // whoever tries to jump in the air and cannot is told what it takes, once in every place
    g.on('short', () => { if (g.watch.on || this.tried < 0) return; const now = performance.now(); this.tried = this.tried && now - this.tried < 8000 ? -1 : now; const next = g.nextTread; if (this.tried < 0 && next) this.say(words().tooFew(g.treads, next.more, next.then)); });
    g.on('framed', () => this.once('twelve', words().twelve(!!g.printable)));
    g.on('aim', (e) => this.lamp(!e.aim ? words().aim.none : e.aim === 'tiles' ? words().aim.tiles(e.left) : words().aim[e.aim]));
    g.on('sit', () => this.once('sit', words().sit));
    g.on('near', (e) => { const c = clueOf(g.world.key, e.id), s = c?.[1] || c?.[0]; if (s && g.asked) this.say(words().near(s)); });   // whoever did not ask can read it in the folio
    g.on('close', () => { this.queue = []; this.title(words().close[0], words().close[1], 13, true); });
    g.on('leave', (e) => { this.owed = this.later; this.later = null; this.queue = []; this.busy = 0; this.cap.style.opacity = '0'; this.card(nameOf(e.index)); });
    g.on('enter', (e) => { this.tried = 0; if (this.owed && e.index < PLATES) this.say(`${this.owed.a}. ${this.owed.b}`); this.owed = null; this.wet = .7; this.title(nameOf(e.index), ''); if (e.index === FOLIO) this.once('prints', words().prints); });   // the ink of the name dries once the picture is there
  }
  /** What stands on the screen is written again in the language that was just chosen. What was said before in another one is not repeated. */
  private retell() {
    this.recent = { s: '', at: -1e9, found: false }; this.queue = this.queue.filter((q) => q.wonder); this.later = null; this.tape.setAttribute('aria-label', words().loading); const n = this.lesson, left = this.left; this.lesson = 0; this.show(n, left); this.tally.rewrite(); if (this.board.on) this.board.show(true);
    if (this.open) if (this.folio.querySelector('.about')) this.about(!!this.folio.querySelector('.asked')); else this.fill();
  }
  /** Without the name and the tape of the opening, for whoever steps the game themselves. */
  bare() { this.ttl.replaceChildren(); this.ttl.style.opacity = '0'; this.ttl.classList.remove('paper'); this.tape.classList.remove('on', 'boot'); }
  /** Keys drawn on the screen, for as long as somebody needs them. They light up when they are pressed. */
  private show(n: 0 | 1 | 2, left = 1e9) {
    this.left = left; if (n === this.lesson) return; this.lesson = n; this.keys.classList.toggle('on', n > 0); this.keys.classList.toggle('first', n === 1); if (!n) return;
    const cap = (text: string, ...codes: string[]) => { const e = document.createElement('u'); e.textContent = text; e.dataset.codes = codes.join(' '); return e; }, row = (...x: (Node | string)[]) => { const p = document.createElement('p'); p.append(...x); return p; }, set = document.createElement('span'), { caps: c, lesson: w } = words(); set.className = 'set'; this.keys.classList.toggle('glass', this.g.input.touch);
    if (this.g.input.touch) { this.keys.replaceChildren(...this.thumbs(n)); return; }
    set.append(cap('↑', 'ArrowUp', 'KeyW'), cap('←', 'ArrowLeft', 'KeyA'), cap('↓', 'ArrowDown', 'KeyS'), cap('→', 'ArrowRight', 'KeyD'));
    this.keys.replaceChildren(...(n === 1 ? [row(set, w.walk), row(cap('V', 'KeyV'), w.watch, cap('?', 'Slash'), w.keys)] : [row(cap(c.space, 'Space'), w.jump, cap(c.shift, 'ShiftLeft', 'ShiftRight'), w.run, cap(c.tab, 'Tab'), w.hints, cap('?', 'Slash'), w.keys), row(w.mouse)]));
  }
  /** The same for thumbs: where they go, and then what else there is. */
  private thumbs(n: 1 | 2) {
    const w = words().lesson, row = (icon: string, text: string, c = '') => { const p = document.createElement('p'), i = document.createElement('i'); p.className = c; i.innerHTML = icon; p.append(i, text); return p; }, ring = '<b></b>';
    if (n === 2) return [row(ring, w.run), row('<svg viewBox="0 0 24 24"><path d="M4 4l5.5 5.5M9.5 5v4.500H5M20 20l-5.500-5.500M14.500 19v-4.500H19"/></svg>', w.mouse), row(lampIcon, w.keys), row(folioIcon, w.hints)];
    const both = document.createElement('div'), sit = Object.assign(document.createElement('button'), { textContent: w.watch, onclick: () => { this.g.input.press(); this.sit(); } }); both.className = 'both'; both.append(row(ring, w.walk, 'l'), row(ring, w.jump, 'r')); return [both, sit];
  }
  /** Somebody who has never walked here is shown which keys do it until they have. So is whoever only clicks and gets nowhere. */
  private teach(dt: number) {
    const g = this.g, k = g.walker, d = Math.abs(k.travelled - this.was); this.was = k.travelled; if (g.watch.on || g.leaving || g.print || this.board.on) { this.show(0); this.clicks = 0; return; }
    const goes = g.input.walks; if (goes && d < 1) this.paced += d; this.stood = goes ? 0 : this.stood + dt; if (goes) this.clicks = 0; if (this.stood > ANOTHER) this.paced = 0;
    if (!g.save.walks) { if (this.paced > 6) { g.save.walks = true; g.persist(); this.show(2, g.input.touch ? 11 : 14); } else if (!(g.rest.settled && g.rest.since < FIRST)) this.show(1); } else if (this.clicks > 2 && this.stood > 8) { this.clicks = 0; if (this.paced < KNOWS && g.orbit.overview < .3) this.show(1, 9); } else if ((this.left -= dt) < 0) this.show(0);
    if (this.lesson) for (const e of this.keys.querySelectorAll('u')) e.classList.toggle('down', g.input.held(...(e.dataset.codes ?? '').split(' ')));
  }
  /** V means something only while it is being shown. Enter is never shown, but whoever opens a game presses it to begin: it takes them the first few steps, and the key that does so lights up. */
  pressed(code: string) { if (this.lesson !== 1) return; if (code === 'KeyV') this.sit(); if (code === 'Enter') this.g.input.ahead = BEGINS; }
  private sit() { this.g.watch.begin(); this.say(words().watch); }
  /** The tape is out as far as the place is loaded. While a place is being built the page stands still, so for that part it is sent on its way beforehand, slowly. */
  private measure(part: number) {
    const e = this.tape, p = part.toFixed(3); if (part >= 1) { e.style.setProperty('--p', '1'); e.setAttribute('aria-valuenow', '100'); e.classList.remove('on', 'boot'); this.out = ''; return; } if (p === this.out) return;
    if (!this.out && !e.classList.contains('boot')) { e.style.setProperty('--d', '0s'); e.style.setProperty('--p', '0'); void e.offsetWidth; }
    e.style.setProperty('--d', this.out ? '.3s' : '1.6s'); e.style.setProperty('--p', p); e.classList.add('on'); e.classList.remove('boot'); e.setAttribute('aria-valuenow', String(Math.round(part * 100))); this.out = p;
  }
  private out = '';
  say(s: string) { this.queue.push({ s, wonder: false }); }
  /** A wonder does not wait for a word about tiles: what stands there goes, and what was waiting comes after it. */
  private now(s: string) { if (this.busy > 0 && !this.shown.wonder) { this.busy = Math.min(this.busy, GO); this.cap.style.opacity = '0'; } this.queue.splice(this.queue.filter((q) => q.wonder).length, 0, { s, wonder: true }); }
  /** What the lamp looks for, said at once to whoever asked: what was said about it before goes. */
  private lamp(s: string) { if (this.busy > 0 && !this.shown.wonder) { this.busy = Math.min(this.busy, .3); this.cap.style.opacity = '0'; } this.queue = this.queue.filter((q) => !q.lamp); this.queue.splice(this.queue.filter((q) => q.wonder).length, 0, { s, wonder: false, lamp: true }); }
  /** Explains something, the first time that it matters and never again. It waits until nothing else has been said for a while, and goes if that takes too long: it matters again some other time. */
  /** How fast the time of a line goes by. Whoever has their hands full reads later. */
  private get pace() { const g = this.g, k = g.walker; return g.watch.on || g.orbit.touring || g.rest.sits || k.grounded && k.speed < 1.2 * k.walkSpeed && g.orbit.idle > .4 ? 1 : BUSY; }
  /** Keeps what is said just under the walker. It follows them slowly, so that it can be read. */
  private place(dt: number) {
    const g = this.g, o = g.orbit, p = g.walker.pos.clone().project(o.cam), glass = g.input.touch && this.lesson > 0 && !g.leaving, to = glass ? 76 / innerHeight : this.board.on ? .84 - 4.8 * Math.min(.057 * innerWidth / innerHeight, .091) : this.lesson || o.touring || o.overview > .3 || p.z > 1 ? Math.min(ASIDE, 1 - 104 / innerHeight) : Math.min(LOWEST, Math.max(HIGHEST, (1 - p.y) / 2 + BELOW)), side = to > LOWEST || glass || this.board.on ? 0 : Math.max(-ASTRAY, Math.min(ASTRAY, p.x / 2)), k = this.busy > GO || this.tally.shows ? 1 - Math.exp(-dt * 1.6) : 1; this.y += (to - this.y) * k; this.x += (side - this.x) * k;
    this.word.style.transform = `translate(${Math.round(this.x * innerWidth)}px,${Math.round(this.y * innerHeight)}px)`; this.tally.el.style.transform = this.busy > GO ? `translateY(${this.tall - 8}px)` : '';
  }
  private once(what: Explained, s: string) { if (this.g.watch.on || this.told(what) || this.busy > 0 && this.shown.what === what || this.queue.some((q) => q.what === what)) return; this.queue.push({ s, wonder: false, what, since: 0 }); }
  private told(what: Explained) { return this.g.save.told.includes(what); }
  private knows(what: Explained) { if (this.told(what)) return; this.g.save.told.push(what); this.g.persist(); }
  /** Where to go from here, and how. */
  private onward() { const i = this.g.next; return i < 0 ? '' : i >= PLATES ? words().onwardLast : words().onward(nameOf(i), (ORDER.indexOf(i) + 1) % 10); }
  /** A name in ink on bare paper, for as long as a world is being built. */
  card(name: string) { this.ttl.classList.add('paper'); this.wet = .7; this.title(name, ''); }
  private title(a: string, b: string, t = b ? 6.5 : 4, end = false) { const h = document.createElement('b'), i = document.createElement('i'); h.textContent = a; i.textContent = b; this.ttl.replaceChildren(h, i); this.ttl.style.opacity = '1'; this.ttl.classList.toggle('end', end); this.t = t; }
  /** The drawn keyboard, instead of the folio if that is open. */
  help() { if (this.g.input.touch) { this.toggle(false); this.lesson = 0; this.show(2, 14); return; } const on = this.open || !this.board.on; this.toggle(false); this.board.show(on); }
  get open() { return this.folio.classList.contains('on'); }
  /** A closed folio takes nothing: a picture that kept the focus would answer to the next jump. */
  toggle(on = !this.open) { const was = this.open; if (on && !was) this.held = this.g.input.locked; if (on) { this.knows('folio'); this.board.show(false); this.fill(); } this.folio.classList.toggle('on', on); this.folio.inert = !on; if (on) this.last.start(); else { this.last.stop(); this.g.canvas.focus(); } this.g.input.rest(); if (on) { document.exitPointerLock?.(); this.g.walker.speed = 0; } else if (was && this.held) this.g.input.lock(); }
  private fill() {
    const mk = <K extends keyof HTMLElementTagNameMap>(t: K, c = '', text = '') => { const e = document.createElement(t); e.className = c; e.textContent = text; return e; };
    const picture = (i: number, key: string, part: number) => { const im = mk('div', 'im'), put = (c: string, url: string) => { const e = mk('i', c); e.style.backgroundImage = `url(${url})`; im.append(e); return e; }, print = this.g.prints.get(key), frame = this.g.prints.get(`${key}.frame`); put(`far${part >= 1 ? ' all' : key === 'paper' ? ' deep' : ''}`, plateOf(i)); if (print && part && part < 1) put('pr', print).style.setProperty('--f', `${Math.round(part * 100)}%`); if (frame) put('fr', frame); return im; };
    const p = mk('div', 'p'), g = this.g;
    ORDER.forEach((i, at) => { const n = nameOf(i);
      const b = mk('button', i === g.index ? 'here' : ''), f = g.save.found[KEYS[i]]?.length ?? 0, t = g.save.tiles[KEYS[i]]?.length ?? 0, name = mk('span', 'n', n), pip = mk('span', 'pip'); name.prepend(mk('b', '', String((at + 1) % 10)));
      for (let k = 0; k < 6; k++) pip.append(mk('u', k < f ? 'y' : '')); pip.append(arcs(t)); b.setAttribute('aria-label', words().card(n, f, t));
      // the print comes further out of the press with every wonder, and with the last one it gets its colours
      b.append(picture(i, KEYS[i], f / 6), name, pip); b.onclick = () => { this.toggle(false); g.go(i); }; p.append(b);
    });
    // the plate on the table: what was found here, and a word about what was not. The word gets plainer for whoever has been looking for a while
    const W = g.world, l = mk('ul'), air = mk('div', 'air'), how = mk('i'); for (const x of W.wonders) { const got = g.got(x.id), [hint, plain] = clueOf(W.key, x.id) ?? [''], said = plain && (g.stuck > PLAIN || g.plain(x.id)); if (said && !got) g.close(x.id); l.append(mk('li', got ? '' : 'no', got ? lineOf(W.key, x) : said ? plain : hint)); if (got && plain) { const e = l.lastElementChild as HTMLElement; e.onpointerenter = e.onclick = () => { air.classList.add('how'); how.textContent = words().didIt(plain); }; e.onpointerleave = (q) => { if (q.pointerType !== 'touch') air.classList.remove('how'); }; } if (!got && g.far(x.id) > .15) { l.lastElementChild!.classList.add('tape'); (l.lastElementChild as HTMLElement).style.setProperty('--t', `${Math.round(g.far(x.id) * 100)}%`); } }
    const at = ORDER.indexOf(g.index), head = mk('h2', '', nameOf(g.index)), said = mk('div', 'said'), low = mk('div', 'low'); if (at >= 0) head.prepend(mk('b', '', String((at + 1) % 10)));
    const mine = g.save.tiles[W.key]?.length ?? 0, next = g.nextTread, n = g.treads; if (W.tesserae.length) air.append(arcs(mine), mk('span', '', words().tilesHere(mine, W.tesserae.length, n, next)));
    // the page that lies here is a place too, and this is the way onto it from anywhere
    const top = mk('div', 'top'); top.append(head); if (g.index !== FOLIO && !g.watch.on) { const onto = mk('button', 'onto'); onto.innerHTML = DRAWN; onto.append(mk('span', '', words().onto)); onto.onclick = () => { this.toggle(false); g.go(FOLIO); }; top.append(onto); }
    air.append(how); said.append(top, l, ...(g.save.found.coda ? [mk('div', 'end', words().total(g.carried))] : []), air, mk('p', '', performance.now() - this.recent.at < RECENT * 1000 ? this.recent.found ? words().foundLast(this.recent.s) : words().saidLast(this.recent.s) : words().point));
    // the last sheet lies there from the beginning. The tape on it is in pencil, and gets its ink and its pictures from what is found in the ten plates
    const open = g.open(PLATES), left = KEYS.filter((k) => !g.finished(k)), part = Math.max(0, ...left.map((k) => (g.save.found[k]?.length ?? 0) / 6)), on = mk('button', `last${g.index >= PLATES ? ' here' : ''}${open ? '' : ' shut'}`);
    this.last.set(g.save.plates.map(([k]) => ({ url: g.prints.get(k) ?? plateOf(KEYS.indexOf(k)), hue: MOODS[k].hue })), part);
    on.append(this.last.canvas, mk('span', '', open ? words().last : left.length === PLATES ? part ? words().eleventh.draws : words().eleventh.pencil : words().eleventh.left(left.length))); if (open) on.onclick = () => { this.toggle(false); g.go(PLATES); }; else on.disabled = true;
    const side = mk('div', 'side'); const by = mk('div', 'by'); by.append(mk('p', '', words().by), this.tongues()); side.append(on, by); low.append(said, side); this.folio.replaceChildren(p, low, this.again());
  }
  /** The languages it speaks, each in its own. */
  private tongues() { const p = document.createElement('p'); p.className = 'tongues'; for (const l of Object.keys(LANGS) as Lang[]) { const b = Object.assign(document.createElement('button'), { textContent: LANGS[l].language, lang: l, onclick: () => { speak(l); (this.folio.querySelector(`[lang=${l}]`) as HTMLElement | null)?.focus(); } }); b.setAttribute('aria-pressed', String(l === lang())); p.append(b); } return p; }
  /** Who made this, and how it came about, or with `asked` what the game was made from. Both lie in the place of the folio, and Tab or Escape puts them away. */
  private about(asked = false) {
    const w = words().about, mk = (t: string, text = '', c = '') => Object.assign(document.createElement(t), { textContent: text, className: c }), link = (text: string, href: string) => Object.assign(document.createElement('a'), { textContent: text, href, target: '_blank', rel: 'noopener' });
    const initial = (text: string) => { const e = Object.assign(document.createElement('button'), { textContent: text, className: 'initial', onclick: () => this.about(true) }); return e; };
    /** Slanted, strong and linked words in a paragraph, as the language files have them. */
    const put = (e: HTMLElement, s: string) => { for (const q of s.split(/(\*\*.+?\*\*|\[.+?\]\(\w+\)|\*.+?\*)/)) { const l = /^\[(.+)\]\((\w+)\)$/.exec(q); if (l && l[2] === 'initial') e.append(initial(l[1])); else if (l) { const a = link('', LINKS[l[2] as keyof typeof LINKS]); put(a, l[1]); e.append(a); } else if (q.startsWith('**')) e.append(mk('strong', q.slice(2, -2))); else if (q.startsWith('*') && q.length > 1) e.append(mk('em', q.slice(1, -1))); else e.append(q); } return e; };
    const part = ([title, ...text]: string[]) => [mk('h2', title), ...text.map((s) => put(mk('div'), s))], page = mk('div', '', `about${asked ? ' asked' : ''}`), left = mk('section'), right = mk('section'), foot = mk('p', '', 'again'), low = mk('div', '', 'foot'), back = mk('button', asked ? w.return : w.back) as HTMLButtonElement; foot.append(back);
    if (asked) { const said = mk('blockquote', PROMPT, 'prompt'); said.lang = 'en'; back.onclick = () => { this.about(); (this.folio.querySelector('.initial') as HTMLElement | null)?.focus(); }; low.append(foot, this.tongues()); left.append(...part(w.prompt), low); right.append(said); }
    else {
      const quote = mk('blockquote'), by = mk('footer', '— Andrej Karpathy, '), keeps = mk('p', `${w.keeps} `), making = part(w.making); quote.lang = 'en'; back.onclick = () => { this.fill(); (this.folio.querySelector('.again .who') as HTMLElement | null)?.focus(); };
      by.append(link(w.when, LINKS.karpathy)); quote.append(mk('div', '“…where you fully give in to the vibes, embrace exponentials, and forget that the code even exists.”'), by); keeps.append(link(`${w.licences}.`, 'licences.txt'), ' ', link(`${w.source}.`, LINKS.source)); making.splice(1, 0, quote); low.append(mk('p', w.made, 'made'), keeps, foot, this.tongues()); left.append(...part(w.imagination), low); right.append(...making);
    }
    page.append(left, right); this.folio.replaceChildren(page); this.folio.scrollTop = 0; back.focus({ preventScroll: true });
  }
  /** To watch instead of walk, what A and D do, and the way back to the beginning. That asks once, and what it offers first is to leave everything as it is. */
  private again() {
    const p = document.createElement('p'), line = (text: string, f: () => void, c = '') => Object.assign(document.createElement('button'), { textContent: text, onclick: f, className: c }); p.className = 'again';
    const w = words().again, ask = () => { const keep = line(w.keep, rest); p.replaceChildren(w.ask, keep, line(w.over, () => this.g.startOver(), 'sure')); keep.focus(); }, g = this.g, old = before(), rest = () => p.replaceChildren(line(g.watch.on ? w.walk : w.watch, () => { this.toggle(false); if (g.watch.on) g.watch.end(); else this.sit(); }), ...(g.input.touch ? this.hands(line) : [line(g.input.steps ? w.aside : w.turn, () => { g.input.aside = g.save.aside = !g.input.steps; g.persist(); rest(); }), line(w.keys, () => this.help())]), ...(g.watch.on ? [] : [line(w.over, ask), ...(old ? [line(w.before(old.plates.length), () => g.bringBack())] : [])]), line(w.about, () => this.about(), 'who'));
    rest(); return p;
  }
  /** What the other keys do, as lines in the folio for somebody who has none. */
  private hands(line: (text: string, f: () => void) => HTMLButtonElement) {
    const g = this.g, w = words().hands, key = (code: string) => () => { this.toggle(false); g.input.tap(code); }, root = document.documentElement;
    return [line(w.door, key('KeyH')), ...(g.printable ? [line(w.print, key('KeyP'))] : []), line(w.sound, () => g.input.tap('KeyM')), ...(document.fullscreenEnabled ? [line(w.full, () => { if (document.fullscreenElement) void document.exitFullscreen(); else void root.requestFullscreen().catch(() => {}); })] : []), line(w.help, () => this.help())];
  }
  /** Only a finished plate can be printed, and the place behind the last one. */
  print() { const g = this.g; if (g.printable) g.print = !g.print ? 'ink' : g.print === 'ink' && g.framed ? 'negative' : ''; }
  /** All twelve tiles lie round the print, on the screen as in the folio. */
  private frame() {
    const g = this.g, key = g.print && g.framed ? `${g.world.key} ${innerWidth} ${innerHeight}` : ''; this.mat.className = g.print; if (key === this.matted) return; this.matted = key;
    this.mat.replaceChildren(...(key ? [frame(g.world.tile, g.world.tileColor, Math.min(1920, innerWidth), innerHeight * Math.min(1, 1920 / innerWidth))] : []));
  }
  update(dt: number) {
    const g = this.g; g.input.ahead = Math.max(0, g.input.ahead - dt); this.pad.update(); if (g.input.touch && g.print && g.input.jump) { g.input.jump = false; this.print(); } this.frame(); this.teach(dt); this.board.update(); this.tally.update(dt, this.pace, !this.lesson && !this.board.on && !g.rest.sits, this.t > 0 || g.rest.settled); document.body.classList.toggle('print', !!g.print);   // nothing is written across a print
    if (this.later && this.t <= 0 && (this.later.in -= dt) <= 0) { this.title(this.later.a, this.later.b); this.later = null; }
    if (g.stuck > 75 && g.save.plates.length === 0 && g.index < PLATES) this.once('folio', words().folio);
    if (g.lured && g.index < PLATES) { if (g.led) this.once('led', g.ahead && g.finished(g.world.key) ? words().ledGate : words().led); else this.once('tile way', words().ledTile); } if ((g.lured || g.asked) && g.across) { this.once('across', words().across); }
    if (g.stuck > PLAIN && this.told('folio') && g.index < PLATES && !g.finished(g.world.key)) this.once('more', words().more);
    if (this.wet > 0 && (this.wet -= dt) <= 0) this.ttl.classList.remove('paper');
    if (this.t > 0 && (this.t -= dt) <= 0) this.ttl.style.opacity = '0';
    this.queue = this.queue.filter((q) => q.since === undefined || (q.since += dt) < STALE); this.hush += dt;
    const pace = this.pace; this.place(dt);
    if (this.busy > 0) { this.hush = 0; this.up += dt; this.busy = this.busy <= GO ? this.busy - dt : this.up > MOST ? GO : this.busy - dt * pace; if (this.busy <= GO) { this.cap.style.opacity = '0'; if (this.shown.what && this.up > READ) this.knows(this.shown.what); } return; } if (this.t > 0) { this.hush = 0; return; }
    const at = this.queue.findIndex((q) => !q.what || !this.lesson && this.hush > HUSH); if (at < 0) return;
    this.shown = this.queue.splice(at, 1)[0]; if (!this.shown.lamp) this.recent = { s: this.shown.s, at: performance.now(), found: this.shown.wonder }; this.cap.replaceChildren(Object.assign(document.createElement('span'), { textContent: this.shown.s })); this.cap.style.opacity = '1'; this.tall = this.cap.offsetHeight; this.up = 0; this.busy = GO + READ + LETTER * this.shown.s.length;
  }
}
