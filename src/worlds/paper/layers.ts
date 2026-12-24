/** Three corners of a triangle: x, y, z each. */
type Tri = Float64Array;
interface Piece { tris: Tri[]; x0: number; y0: number; x1: number; y1: number; /** What lies over it, and how far in front at least. */ over: [Piece, number][]; wait: number; lift: number }

/** Where two triangles cover each other seen along z: how large that is, and how much nearer the first one is there on average. */
function meet(a: Tri, b: Tri): [area: number, nearer: number] {
  let poly: number[] = [a[0], a[1], a[3], a[4], a[6], a[7]];
  for (let i = 0; i < 3 && poly.length; i++) {
    const j = (i + 1) % 3, x = b[i * 3], y = b[i * 3 + 1], dx = b[j * 3] - x, dy = b[j * 3 + 1] - y, side = (px: number, py: number) => dx * (py - y) - dy * (px - x), out: number[] = [];
    for (let k = 0; k < poly.length; k += 2) { const l = (k + 2) % poly.length, p = side(poly[k], poly[k + 1]), q = side(poly[l], poly[l + 1]); if (p >= 0) out.push(poly[k], poly[k + 1]); if (p > 0 !== q > 0 && p !== q) { const t = p / (p - q); out.push(poly[k] + (poly[l] - poly[k]) * t, poly[k + 1] + (poly[l + 1] - poly[k + 1]) * t); } }
    poly = out;
  }
  if (poly.length < 6) return [0, 0]; let area = 0, cx = 0, cy = 0;
  for (let k = 2; k + 3 < poly.length; k += 2) { const s = ((poly[k] - poly[0]) * (poly[k + 3] - poly[1]) - (poly[k + 2] - poly[0]) * (poly[k + 1] - poly[1])) / 2; area += s; cx += s * (poly[0] + poly[k] + poly[k + 2]) / 3; cy += s * (poly[1] + poly[k + 1] + poly[k + 3]) / 3; }
  if (area < 1e-6) return [0, 0]; cx /= area; cy /= area;
  const z = (t: Tri) => { const ux = t[3] - t[0], uy = t[4] - t[1], vx = t[6] - t[0], vy = t[7] - t[1], d = ux * vy - uy * vx, p = ((cx - t[0]) * vy - (cy - t[1]) * vx) / d, q = (ux * (cy - t[1]) - uy * (cx - t[0])) / d; return t[2] + p * (t[5] - t[2]) + q * (t[8] - t[2]); };
  return [area, z(a) - z(b)];
}

/** So far apart, in metres of the drawing, two pieces lie at least where one covers the other. Pressed flat that is 1.2 mm. */
export const GAP = .2;
/** One shape lies over another when it is in front of it for so many times more than it is behind it. A line along its edge may still run the other way. */
const MOST = 4;

/**
 * A drawing is a solid thing with its depth pressed out, and what was only a little way in front of something else is then too close to it for a
 * graphics card to tell which of the two one sees. This moves pieces forwards until every one is at least GAP before all it covers. Pieces that
 * cut through each other are left alone, for each of them is in front somewhere. Returns how far every vertex moves.
 */
export function layers(pos: number[], idx: number[], starts: readonly number[]): Float32Array {
  const list: Piece[] = starts.map(() => ({ tris: [], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, over: [], wait: 0, lift: 0 })), of = (v: number) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = lo + hi + 1 >> 1; if (starts[m] <= v) lo = m; else hi = m - 1; } return lo; };
  for (let i = 0; i < idx.length; i += 3) {
    const t = new Float64Array(9); for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) t[k * 3 + c] = pos[idx[i + k] * 3 + c]; if ((t[3] - t[0]) * (t[7] - t[1]) - (t[6] - t[0]) * (t[4] - t[1]) < 1e-6) continue;   // seen from behind or from its edge
    const p = list[of(idx[i])]; p.tris.push(t); for (let k = 0; k < 9; k += 3) { p.x0 = Math.min(p.x0, t[k]); p.x1 = Math.max(p.x1, t[k]); p.y0 = Math.min(p.y0, t[k + 1]); p.y1 = Math.max(p.y1, t[k + 1]); }
  }
  const cells = new Map<number, Piece[]>();
  for (const p of list) if (p.tris.length) for (let x = Math.floor(p.x0); x <= p.x1; x++) for (let y = Math.floor(p.y0); y <= p.y1; y++) {
    let c = cells.get(x * 4096 + y); if (!c) cells.set(x * 4096 + y, c = []);
    for (const q of c) {
      if (Math.max(Math.floor(p.x0), Math.floor(q.x0)) !== x || Math.max(Math.floor(p.y0), Math.floor(q.y0)) !== y || q.x0 >= p.x1 || p.x0 >= q.x1 || q.y0 >= p.y1 || p.y0 >= q.y1) continue;   // each pair once, in the first cell they share
      let before = 0, behind = 0, clear = 1e9, back = 1e9; for (const a of p.tris) for (const b of q.tris) { if (Math.min(a[0], a[3], a[6]) >= Math.max(b[0], b[3], b[6]) || Math.min(b[0], b[3], b[6]) >= Math.max(a[0], a[3], a[6]) || Math.min(a[1], a[4], a[7]) >= Math.max(b[1], b[4], b[7]) || Math.min(b[1], b[4], b[7]) >= Math.max(a[1], a[4], a[7])) continue; const [s, d] = meet(a, b); if (d > -1e-5) { before += s; if (s) clear = Math.min(clear, Math.max(0, d)); } else { behind += s; back = Math.min(back, -d); } }
      if (before + behind < 1e-5) continue; if (before > behind * MOST) { q.over.push([p, clear]); p.wait++; } else if (behind > before * MOST) { p.over.push([q, back]); q.wait++; }   // of two in one plane the later one lies on top
    }
    c.push(p);
  }
  // from the bottom up. Should some cover each other in a ring, the one with the fewest still under it goes first
  const left = new Set(list), free = list.filter((p) => !p.wait);
  while (left.size) {
    let p = free.pop(); if (!p) for (const q of left) if (!p || q.wait < p.wait) p = q; if (!left.delete(p!)) continue;
    for (const [q, d] of p!.over) if (left.has(q)) { q.lift = Math.max(q.lift, p!.lift + GAP - d); if (!--q.wait) free.push(q); }
  }
  const out = new Float32Array(pos.length / 3); list.forEach((p, j) => out.fill(p.lift, starts[j], starts[j + 1] ?? out.length)); return out;
}
