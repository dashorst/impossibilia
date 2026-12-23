// Where the triangles are: the heaviest meshes of a world, instances counted.
import { open } from './harness.mjs';
const { browser, page } = await open({ w: process.argv[2] ?? '1' });
console.log(await page.evaluate(() => { const r = []; window.game.world.scene.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3, k = o.isInstancedMesh ? o.count : 1; r.push([Math.round(n * k), Math.round(n), k, (o.material.shadowTwin ? 'shadow' : '')]); }); r.sort((a, b) => b[0] - a[0]); return r.slice(0, 12).map((x) => x.join('\t')).join('\n'); }));
await browser.close();
