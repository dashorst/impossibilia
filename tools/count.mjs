// node tools/count.mjs : does the public page count what is reached, each thing once and without saying by whom? Do checks and copies count nothing, and does the game go on when the counter is blocked?
// The browser takes a small server here for both the public address and the counter: the game comes from BASE, and what is sent to the counter is kept. Nothing reaches either of them.
import { execFileSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { createServer } from 'node:https'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { chromium } from 'playwright'; import { BASE } from './harness.mjs';
const HOME = 'https://dashorst.github.io/impossibilia/', COUNTER = 'dashorst.goatcounter.com'; let bad = 0; const say = (ok, what, more = '') => { if (!ok) bad++; console.log(ok ? 'ok ' : 'NO ', what, ok ? '' : JSON.stringify(more).slice(0, 700)); };
const dir = mkdtempSync(join(tmpdir(), 'count-')); execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k'), '-out', join(dir, 'c'), '-days', '2', '-subj', '/CN=localhost'], { stdio: 'ignore' }); const pair = { key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }; rmSync(dir, { recursive: true });
/** What came in at the counter for each visitor, who is known here by the name of their browser. That name is only lent to a page: what is still sent once it is gone comes in without, as `late`. */
const heard = new Map(), late = [], server = createServer(pair, async (q, r) => {
  if (q.headers.host === COUNTER) { let body = ''; for await (const c of q) body += c; const u = new URL(q.url, HOME); (heard.get(q.headers['user-agent']) ?? late).push({ when: performance.now() / 1000, to: `${q.method} ${u.pathname}`, ...Object.fromEntries(u.searchParams), head: q.headers, body }); r.writeHead(200, { 'content-type': 'image/gif' }).end(); return; }
  if (q.url.startsWith('/impossibilia/')) { const f = await fetch(BASE + q.url.slice(14)); r.writeHead(f.status, { 'content-type': f.headers.get('content-type') }).end(Buffer.from(await f.arrayBuffer())); return; } r.writeHead(404).end();
}); await new Promise((f) => server.listen(0, '127.0.0.1', f));
const launch = (person) => chromium.launch({ env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'disabled:' }, channel: 'chromium', headless: true, args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--ignore-certificate-errors', `--host-resolver-rules=MAP *:443 127.0.0.1:${server.address().port}`, ...(person ? ['--disable-blink-features=AutomationControlled'] : [])] });
const person = await launch(true), robot = await launch(false); let visitors = 0;
/** Opens the page as somebody would. `got`: what came in at the counter from them. */
const open = async (browser, { at = HOME, query = '', blocked = false, o = {}, ready = true } = {}) => {
  const userAgent = `visitor ${++visitors}`, got = [], strange = [], errors = []; heard.set(userAgent, got); const c = await browser.newContext({ viewport: { width: 640, height: 360 }, ignoreHTTPSErrors: true, userAgent, ...o }), p = await c.newPage(); let tried = 0;
  p.on('pageerror', (e) => errors.push(e.message)); p.on('request', (q) => { const h = new URL(q.url()).hostname; if (h === COUNTER) tried++; else if (h && h !== '127.0.0.1' && h !== new URL(HOME).hostname) strange.push(q.url()); }); if (blocked) await c.route(`https://${COUNTER}/**`, (r) => r.abort('blockedbyclient'));
  await p.addInitScript(() => { /* so many seconds of somebody who keeps walking */ window.played = (s) => { for (let i = 0; i < s; i++) { game.walker.speed = 1; count.update(1); } }; });
  await p.goto(`${at}${query}`); if (ready) await p.waitForFunction(() => window.game?.ready, null, { timeout: 60000 }); const settle = async () => { for (let n = -1; n !== got.length;) { n = got.length; await p.waitForTimeout(1500); } };
  return { p, c, got, strange, errors, settle, tried: () => tried, paths: () => got.map((g) => g.p) };
};
const has = (list, ...want) => want.filter((w) => !list.includes(w));

const plays = async () => {
  const s = await open(person, { query: '?w=1' }), { p } = s; await s.settle(); let r = s.paths(); say(!has(r, '/', 'start', 'start/new', 'stair/in').length && r.length === 4, 'opening it counts the page, a start, a first start and the place', r);
  await p.keyboard.down('KeyW'); await p.waitForTimeout(6000); await p.keyboard.up('KeyW'); await s.settle(); say(s.paths().includes('walk'), 'walking counts', s.paths());
  const ids = await p.evaluate(() => { played(130); const ids = game.world.wonders.map((w) => w.id); game.wonder(ids[0]); game.wonder(ids[0]); return ids; }); await s.settle(); r = s.paths(); say(!has(r, 'stair/found 1', `stair/which/${ids[0]}`, 'stair/stay 2 min', 'play 1 min', 'play 2 min').length, 'a find and the minutes count', r);
  await p.evaluate(async (ids) => { for (const id of ids) game.wonder(id); for (let i = 0; i < game.world.tesserae.length; i++) { const t = game.world.tesserae[i]; game.save.tiles.stair = Array.from({ length: i + 1 }, (_, j) => j); game.emit('tessera', { world: game.world, index: i, count: i + 1, total: 12 }); } }, ids); await s.settle(); r = s.paths();
  say(!has(r, ...[1, 2, 3, 4, 5, 6].map((n) => `stair/found ${n}`), ...ids.map((i) => `stair/which/${i}`), 'stair/tiles 4', 'stair/tiles 8', 'stair/tiles 12', 'places/1', 'stair/took 2-5 min').length, 'all six finds, the tiles, the finished place and how long it took count', r);
  await p.evaluate(() => game.go(1)); await p.waitForFunction(() => game.world.key === 'canal' && game.ready, null, { timeout: 60000 }); await p.evaluate(() => { game.wonder(game.world.wonders[0].id); }); await s.settle(); await p.evaluate(() => game.go(0)); await p.waitForFunction(() => game.world.key === 'stair' && game.ready, null, { timeout: 60000 }); await s.settle(); r = s.paths();
  say(!has(r, 'canal/in', 'canal/found 1').length, 'the next place counts', r); say(new Set(r).size === r.length, 'nothing counts twice', r.filter((x, i) => r.indexOf(x) !== i));
  const t = s.got.map((g) => g.when); say(t.every((x, i) => i < 4 || x - t[i - 4] > 1), 'never more than four in a second', t);
  const known = ['when', 'to', 't', 'p', 'e', 'ns', 'r', 'rnd', 'head', 'body']; say([...s.got, ...late].every((g) => g.to === 'POST /count' && g.ns === '1' && Object.keys(g).every((k) => known.includes(k)) && !g.head.cookie && !g.head.referer && !g.body && (g.p === '/') === !g.e), 'a message holds no more than what was reached, no cookie and no address of the page', s.got.find((g) => g.head.cookie || g.head.referer || g.ns !== '1'));
  say(s.got.every((g) => g.t && !/undefined|null|NaN/.test(g.p + g.t)), 'every count has a name that can be read', r); say(await p.evaluate(() => Object.keys(localStorage).every((k) => /^impossibilia\.(v1|lang|before)/.test(k))), 'nothing is put away for it in the browser');
  // closing the page with something unsaid
  const n = s.got.length; await p.evaluate(() => played(2600)); await p.goto('about:blank'); await p.waitForTimeout(1500); r = [...s.paths().slice(n), ...late.map((g) => g.p)]; say(!has(r, ...[5, 10, 20, 40].flatMap((m) => [`play ${m} min`, `stair/stay ${m} min`])).length, 'what was left to say is said when the page closes', r); say(!s.errors.length && !s.strange.length, 'no errors, and nothing goes anywhere else', [s.errors, s.strange]); await s.c.close();
};
const again = async () => {
  const s = await open(person, { query: '?w=2' }), { p } = s; await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); await p.evaluate(() => game.persist()); const n = s.got.length; await p.goto(HOME); await p.waitForFunction(() => window.game?.ready, null, { timeout: 60000 }); await s.settle(); const r = s.paths().slice(n); say(!has(r, '/', 'start').length && !r.includes('start/new'), 'whoever comes back counts as a start, not as a first one', r); await s.c.close();
};
const away = async () => {
  const s = await open(person, { query: '?w=1' }), { p } = s; await p.waitForTimeout(1500); await p.evaluate(() => { for (let i = 0; i < 1200; i++) count.update(1); }); await s.settle(); say(s.paths().includes('play 2 min') && !s.paths().includes('play 5 min'), 'a page that is left open stops counting after two minutes', s.paths()); await s.c.close();
};
const watch = async () => {
  const s = await open(person, { query: '?w=1&watch' }), { p } = s; await p.waitForTimeout(1500); await p.evaluate(() => { game.wonder(game.world.wonders[0].id); count.update(70); }); await s.settle(); const r = s.paths(); say(!has(r, '/', 'start', 'watch', 'watch 1 min').length && !r.some((x) => /^(stair|play|walk|start\/)/.test(x)), 'whoever watches counts as watching, and what is found for them does not count', r); await s.c.close();
};
const thumbs = async () => { const s = await open(person, { query: '?w=12', o: { hasTouch: true, isMobile: true } }); await s.settle(); say(!has(s.paths(), 'start/touch', 'folio/in').length, 'a phone counts as one, and the folio as a place', s.paths()); await s.c.close(); };
const end = async () => {
  const s = await open(person, { query: '?w=11&have=stair,canal,house,city,meadow,town,disc,paper,gyroid,tower' }), { p } = s; await p.evaluate(() => game.wonder('zero')); await s.settle(); say(!has(s.paths(), 'coda/in', 'end').length && !s.paths().some((x) => x.includes('found')), 'the end counts', s.paths()); await s.c.close();
};
const early = async () => { const s = await open(person, { query: '?w=1', ready: false }), was = await s.p.evaluate(() => !!window.game?.ready); await s.p.goto('about:blank'); await s.p.waitForTimeout(1500); say(!was && s.paths().join() === '/', 'whoever leaves while it loads counts as an opened page and not as a start', [was, s.paths()]); await s.c.close(); };
const none = async () => {
  for (const [b, o, what] of [[robot, {}, 'a check'], [person, { at: BASE }, 'a copy somewhere else'], [person, { query: '?manual&w=1' }, 'a page whose clock stands still']]) { const s = await open(b, o); await s.p.waitForTimeout(2500); say(!s.got.length && !s.strange.length, `${what} counts nothing`, s.paths()); await s.c.close(); }
};
const blocked = async () => { const s = await open(person, { query: '?w=1', blocked: true }), { p } = s; await p.waitForTimeout(2500); const a = await p.evaluate(() => game.walker.pos.toArray()); await p.keyboard.down('KeyW'); await p.waitForTimeout(3000); const b = await p.evaluate(() => game.walker.pos.toArray()); say(s.tried() > 2 && !s.got.length && !s.errors.length && Math.hypot(...a.map((x, i) => x - b[i])) > 2, 'with the counter blocked the game goes on', [s.tried(), s.got.length, s.errors, a, b]); await s.c.close(); };
await Promise.all([[plays], [again, away], [watch, thumbs, end], [early, none, blocked]].map(async (jobs) => { for (const j of jobs) await j().catch((e) => say(false, `${j.name} broke off`, e.message)); }));
await Promise.all([person.close(), robot.close()]); server.close(); console.log(bad ? `${bad} BAD` : 'all ok'); process.exit(bad ? 1 : 0);
