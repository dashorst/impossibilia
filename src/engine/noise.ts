import * as THREE from 'three';

/** Tiling 3D noise. R: perlin fbm, G: inverted worley, B: fine perlin, A: white. */
export function makeNoiseTexture(size = 64): THREE.Data3DTexture {
  const n = size, data = new Uint8Array(n * n * n * 4);
  const perm = new Uint8Array(512);
  let seed = 1337;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const G = [1,1,0,-1,1,0,1,-1,0,-1,-1,0,1,0,1,-1,0,1,1,0,-1,-1,0,-1,0,1,1,0,-1,1,0,1,-1,0,-1,-1];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = (x: number, y: number, z: number, per: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const fx = x - X, fy = y - Y, fz = z - Z, u = fade(fx), v = fade(fy), w = fade(fz);
    let r = 0;
    for (let k = 0; k < 8; k++) {
      const dx = k & 1, dy = (k >> 1) & 1, dz = k >> 2;
      const h = perm[perm[perm[(X + dx) % per] + ((Y + dy) % per)] + ((Z + dz) % per)] % 12 * 3;
      const g = G[h] * (fx - dx) + G[h + 1] * (fy - dy) + G[h + 2] * (fz - dz);
      r += g * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
    }
    return r;
  };
  const cells = 6, pts = new Float32Array(cells ** 3 * 3);
  for (let i = 0; i < pts.length; i++) pts[i] = rnd();
  const worley = (x: number, y: number, z: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    let m = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
      const i = (((X + a + cells) % cells) + ((Y + b + cells) % cells) * cells + ((Z + c + cells) % cells) * cells * cells) * 3;
      const dx = X + a + pts[i] - x, dy = Y + b + pts[i + 1] - y, dz = Z + c + pts[i + 2] - z;
      m = Math.min(m, dx * dx + dy * dy + dz * dz);
    }
    return Math.sqrt(m);
  };
  let o = 0;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, w = z / n;
    const f = perlin(u * 4, v * 4, w * 4, 4) + .5 * perlin(u * 8, v * 8, w * 8, 8) + .25 * perlin(u * 16, v * 16, w * 16, 16);
    const g = perlin(u * 16, v * 16, w * 16, 16) + .5 * perlin(u * 32, v * 32, w * 32, 32);
    data[o++] = Math.max(0, Math.min(255, (f * .62 + .5) * 255));
    data[o++] = Math.max(0, Math.min(255, (1 - worley(u * cells, v * cells, w * cells)) * 255));
    data[o++] = Math.max(0, Math.min(255, (g * .7 + .5) * 255));
    data[o++] = rnd() * 255;
  }
  const t = new THREE.Data3DTexture(data, n, n, n);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function rng(seed: number) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(f, {
    range: (a: number, b: number) => a + (b - a) * f(),
    pick: <T,>(a: readonly T[]) => a[(f() * a.length) | 0],
  });
}
export type Rng = ReturnType<typeof rng>;
