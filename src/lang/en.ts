import { CLUES } from '../worlds/clues';

/** What the folio says about every wonder, in any language: a hint, and what it says to somebody who has been looking for minutes. */
export type Clues = { [W in keyof typeof CLUES]: { [K in keyof (typeof CLUES)[W]]: [hint: string, plain?: string] } };
/** What is said when a wonder is found. In English it stands with the wonder itself. */
export type Lines = { [W in keyof typeof CLUES]: { [K in keyof (typeof CLUES)[W]]: string } };

const COUNT = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'], ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];
/** Jumps in the air, in words. */
const jumps = (n: number) => n === Infinity ? 'as many jumps in the air as you like' : n === 1 ? 'one jump in the air' : `${n ? COUNT[n]?.toLowerCase() ?? n : 'no'} jumps in the air`;
const tiles = (n: number) => `${COUNT[n] ?? n} more ${n === 1 ? 'tile' : 'tiles'}`;
/** What so many more tiles bring: `have` jumps there are, and `then` there will be. */
const bring = (more: number, have: number, then: number) => `${more === 1 ? 'gives' : 'give'} you ${then === Infinity ? 'as many as you like' : have ? 'one more' : 'the first jump'}`;

/** Everything the game says, in English. The other languages have the same shape, or it does not build. */
export const en = {
  language: 'English',
  names: ['The Stair That Never Arrives', 'The Perpetual Canal', 'The House With Three Floors', 'The City Without Down', 'The One-Sided Meadow', 'The Town Inside Itself', 'The Disc Without Edge', 'The Paper World', 'The Twin Labyrinths', 'The Tower of Turning Years'],
  /** Where the ten plates lead. */
  page: 'The Folio',
  prints: 'Walk into a print to go there.',
  last: 'What It Comes To',
  /** The same places on a key. */
  short: ['Stair', 'Canal', 'House', 'City', 'Meadow', 'Town', 'Disc', 'Paper', 'Labyrinths', 'Tower'],
  clues: CLUES as Clues, lines: null as Lines | null,
  loading: 'Loading', noWebgl: 'This place is drawn with WebGL 2, which this browser does not offer. A current Chrome, Edge, Firefox or Safari with hardware acceleration does.',

  // ---- said in the picture
  complete: (n: number) => n < 10 ? `All found: the ${ORDINAL[n - 1]} of ten plates` : 'All found: the last of ten plates',
  onward: (name: string, key: number) => `${name} hangs in the air near you. Walk into it, or press ${key}.`,
  onwardLast: 'One more sheet hangs in the air near you. Walk into it.',
  stitched: 'This plate is stitched on your cloak now, and P prints it.',
  sheet: (name: string) => `${name} hangs in the air near you. Keep walking into it to go there, or stay as long as you like.`,
  gate: (name: string) => `The gate stands open. ${name} lies behind it. H puts you in front of it.`,
  gateLast: 'All ten places are finished. The gate leads to one more.',
  sheetLast: 'One more sheet hangs in the air near you. Keep walking into it.',
  wedged: 'H goes back to the start.',
  reeled: 'The tape has run back. The folio shows what it was measuring, and how far you came.',
  tile: 'Twelve tiles lie in every place. Every four of them give you a jump in the air there.',
  step: 'Four tiles hold a jump in the air: press Space again before you land.',
  dozen: 'Twelve tiles in all. From now on they hold a jump in the air wherever you go.',
  tooFew: (have: number, more: number, then: number) => `${have ? `That was ${jumps(have)}` : 'You cannot jump in the air here yet'}. ${tiles(more)} here ${bring(more, have, then)}.`,
  twelve: (prints: boolean) => `All twelve. You can keep jumping in the air here for as long as you like, and they frame the print of this plate${prints ? ': P, and P again for white on black' : ''}.`,
  aim: { none: 'There is nothing left here for your lamp to look for.', rest: 'Your lamp stays with you now, and looks for nothing. G wakes it.', tiles: (left: number) => `Your lamp looks for tiles: ${left === 1 ? 'one' : left} to go here, with small ones climbing out of each. G for something else.`, wonders: 'Your lamp looks for something you have not found yet. G for something else.', sheet: 'Your lamp looks for the sheet to the next place. G for something else.' },
  sit: 'Sit as long as you like. Any step gets you up again.',
  near: (clue: string) => `Here. ${clue}`,
  close: ['Ten plates, sixty impossibilities.', 'None of it can be built.'],
  watch: 'Sit back. The walker knows the way. Drag and scroll to look round, and any key hands it to you.',
  dry: 'The gate is shut, and the canal below it runs dry. Watch how far that goes.',
  folio: 'The folio, under Tab, has a word about everything that is still to be found here.', more: 'Still looking? Press Tab: the hints there are plainer now.',
  led: 'Your lamp leans towards something you have not found yet. It will do so now and then. G has it lead you all the way.', ledSheet: 'Your lamp leans towards the sheet to the next place. It will do so now and then. G has it look for something else.', ledTile: 'Your lamp leans towards the nearest tile. It will do so now and then. G has it lead you all the way.',
  across: 'What it leans towards now is on the other side of the wall. It leads you to the way through.',

  // ---- keys drawn on the screen, and the board with all of them
  caps: { space: 'Space', enter: 'Enter', shift: 'Shift', pageUp: 'PgUp', pageDown: 'PgDn', tab: 'Tab' },
  lesson: { walk: 'on your keyboard: walk and turn', watch: 'or sit back and watch', keys: 'all the keys', jump: 'jump', run: 'run', hints: 'hints, and all places', mouse: 'Drag the mouse to look round, scroll to step back and see it whole' },
  board: { title: 'What the keys do', forward: 'forward', back: 'back', turnLeft: 'turn left', turnRight: 'turn right', stepLeft: 'step left', stepRight: 'step right', lookLeft: 'look left', lookRight: 'look right', lookUp: 'look up', lookDown: 'look down', closer: 'closer', further: 'further', print: 'print', lamp: 'the lamp', door: 'the start', card: 'this card', silence: 'silence', run: 'run', places: 'places, hints', jump: 'jump', jumpAgain: 'jump, and again in the air', drag: 'Drag to look round.', scroll: 'Scroll to step back and see it whole.', tryThem: 'Try them, they light up. A click on this card puts it away.' },

  // ---- how far somebody is
  tally: { tiles: (t: number, all: number, now: number | null) => `${t} of ${all} tiles${now === null ? '' : `: ${jumps(now)}`}`, found: (n: number, all: number) => `${n} of ${all} found`, none: (all: number) => `${all} impossible things to find here`, hints: 'hints', rest: 'hints for the rest', sheet: 'All found. Walk into the hanging sheet to go on', any: 'All found. The number keys go anywhere', gate: 'All found. The gate leads on', press: (key: number) => `All found. Press ${key} to go on` },

  // ---- the folio
  card: (name: string, found: number, t: number) => `${name}: ${found} of 6 found, ${t} of 12 tiles`,
  didIt: (plain: string) => `What did it: ${plain[0].toLowerCase()}${plain.slice(1)}`,
  tilesHere: (mine: number, all: number, have: number, next: { more: number; then: number } | null) => `${mine} of ${all} tiles here. ${have === Infinity ? 'Jump, and keep pressing Space: the air holds you for as long as you like.' : `${have ? `You have ${jumps(have)}: jump, and press Space again before you land.` : 'You cannot jump in the air here yet.'}${next ? ` ${tiles(next.more)} ${bring(next.more, have, next.then)}.` : ''}`}`,
  total: (carried: number) => `Ten plates, sixty impossibilities, ${carried < 120 ? `${carried} of 120` : 'all 120'} tiles. None of it can be built.`,
  foundLast: (s: string) => `Found last: “${s}” Point at it to see what did it.`, saidLast: (s: string) => `Said last: “${s}”`,
  point: 'Point at what you found to see what did it. Any twelve tiles give a jump in the air everywhere. The numbers are keys.',
  eleventh: { pencil: 'An eleventh sheet, still in pencil. It is for whoever finishes all ten.', draws: 'An eleventh sheet. It draws itself while you walk.', left: (n: number) => `The eleventh sheet draws itself while you walk. ${COUNT[n]} ${n > 1 ? 'plates' : 'plate'} to go.` },
  again: { ask: 'You would begin with nothing. What you found is put away, and can be brought back from here.', keep: 'Keep everything', over: 'Start over', walk: 'Walk yourself', watch: 'Sit back and watch', aside: 'A and D step aside', turn: 'A and D turn the view', keys: 'What the keys do', before: (n: number) => `Back to the game before${n ? `, ${n} ${n > 1 ? 'plates' : 'plate'}` : ''}`, about: 'About this game' },

  // ---- who made it. *so* is slanted, **so** stands out, and [so](slopwater) leads to one of the addresses in ui.ts. The quotation stays in English everywhere
  /** Buttons and lines for somebody with fingers on glass. */
  hands: { lamp: 'The lamp', folio: 'The folio', door: 'Back to the start', print: 'Print this plate', sound: 'Sound on or off', full: 'Full screen', help: 'What the fingers do' },
  by: 'Made by Claude',
  about: {
    imagination: ['On imagination',
      'What would M.C. Escher have given to walk through the impossible worlds he imagined?',
      'To climb a staircase that never ends. To follow a canal downhill, back to where it began. To discover that down is merely a matter of perspective.',
      '*Impossibilia* is a game of discovery and a tribute to his imagination.',
    ],
    when: 'February 2025',
    making: ['On the making of Impossibilia',
      'At the end of 2025, I was quite frustrated with AI-assisted programming. I certainly hadn’t managed to forget that the code even existed.',
      'The thought that I’d be able to create something like this a year later seemed quite impossible.',
      'And yet, here we are.',
      'Inspired by Theo Browne’s [*Slopwater*](slopwater) and [the prompt behind it](prompt), and by what I saw at the launch of OpenAI’s Astra, I decided to explore one more impossibility.',
      'How far could Claude get with [a single initial prompt](initial) and the freedom to design and build an entire game of discovery?',
      '*Impossibilia* is the result.',
      'One day of building, two days of playing, testing and mending, and a little steering by a human.',
      '**Ten worlds. Sixty-one impossibilities.**',
      '*Sixty are yours to discover.*',
      'Take your time. Discover the vibes. Experience the exponentials.',
    ],
    prompt: ['The initial prompt',
      'This is the original, unedited prompt that started the experiment. No design document, concept art or technical specification accompanied it.',
      'What followed was a day of autonomous development, in which the human asked only one thing about the game: “is anything being done?”',
      'Then came two days of playing, testing and mending, and some seventy remarks from the human.',
    ],
    made: 'Designed, drawn, set to music and programmed by Claude Opus 5.6, an AI by Anthropic. Steered and played by a human.',
    keeps: 'What you find is kept in this browser and goes nowhere else. Drawn with three.js and three-mesh-bvh.', licences: 'Their licences', source: 'The source is on GitHub', back: 'Back to the folio', return: 'Back to the making of Impossibilia',
  },
};
export type Words = Omit<typeof en, 'lines'> & { lines: Lines | null };
