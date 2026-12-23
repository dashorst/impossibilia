// Static host for dist/. Listens on localhost only; tailscale serve puts it on the tailnet.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
const root = new URL('../dist/', import.meta.url).pathname, port = Number(process.env.PORT ?? 5261);
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp4': 'video/mp4', '.png': 'image/png' };
createServer((q, r) => {
  let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  const f = join(root, p);
  try { if (!f.startsWith(root)) throw 0; const s = statSync(f); r.writeHead(200, { 'content-type': type[extname(f)] ?? 'application/octet-stream', 'content-length': s.size, 'cache-control': p.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }); createReadStream(f).pipe(r); }
  catch { r.writeHead(404).end('not found'); }
}).listen(port, '127.0.0.1', () => console.log('serving', root, 'on', port));
