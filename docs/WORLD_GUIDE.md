# Building a world

Read `docs/DESIGN.md`, then `src/worlds/w01-stair.ts` (the reference for quality), then the engine files you use.
A world is one file, `src/worlds/wNN-name.ts`, exporting a `WorldFactory`, plus one line in `src/worlds/index.ts`.
Keep `index.ts` in keyboard order.

## Originality

The game is our own work. Use the mathematics (Penrose closure, tilings, minimal surfaces, hyperbolic space, scale
symmetry), never a print. Do not recreate the composition, figures or creatures of any M.C. Escher work, or of any game,
film or book. If someone could name the picture your scene comes from, change the scene.

## The bar

- The impossibility is real in the space, not painted. It survives walking through it and turning the camera all the way.
- Someone who opens the world cold says "wow" within three seconds. Compose the spawn view and the zoomed-out view. The opening holds the whole structure for two and a half seconds, comes down from above and ends right behind the walker (`Orbit.arrive`): `cam.from` is how far out it starts, `cam.turn` how far it comes round. Whoever then holds W must get somewhere, so `spawn.fwd` faces a way on.
- Its own palette, light, materials and weather. No two worlds may be mistaken for each other in a thumbnail.
- Sunlit pale surfaces must not clip to white. Shadows carry a hue.
- Detail at three distances: silhouette, architecture, hand-sized things.
- Six wonders. Each fires only once the walker has really experienced it, through `game.wonder(id)`. One line each, plain,
  dry, under 60 characters.
- Something that has to be kept up (a lap, a ride, standing still) reports how far it is with `game.measure(id, 0..1)`
  every frame. The tape on the walker's back pays out and glows with it.
- What has to be looked at counts only while `game.sees(point)` is true. What is too large for that is shown at the moment it counts:
  `game.orbit.show(distance, pitch, { dir, stay })` steps back and returns, and `Laid` rolls the tape out along the way that was walked.
- Two hints per wonder in `src/worlds/clues.ts`: one that teases, and a plain one that says where to go and what to do,
  which the folio shows after four minutes without a find.
- Twelve tesserae that lead the walker through the whole structure. All reachable on foot. Where the place itself is full of warm lights they
  get a glow that nothing else there has: `tileGlow`.
- At least two kinds of passive creature: `Wickstilt` and `Foldwings` from `src/creatures`, or a new one of your own design.
- 6 to 8 minutes of walking for someone who explores everything.
- Budget at 1600x900 on this machine: GPU under 4.5 ms, under 2.5M triangles, under 250 draw calls.

## Engine map

- `geo.ts` bevelled geometry with a matrix stack; `collision()` gives the simplified solid shapes.
- `kit.ts` arches, columns, stairs, domes, railings, windows, lanterns, trees, rocks.
- `material.ts` `inkMaterial(ws, {...})`: hooks `vertex`, `surface`, `finish`. `WorldShader.warp` bends the whole world,
  `WorldShader.sky` replaces the sky. Free uniforms: `uW`, `uW2`.
- `walker.ts` `footing.mode`: `fixed` (one up) or `cling` (up follows the surface). `edge`: `hold` or `fall`. In a closed solid say `sided`
  and let `normal` point out of it, or whoever comes down against the side of something may be turned head first into the floor.
- `world.ts` hooks: `update`, `wrap` (return a symmetry of the world and walker, camera and cloth go through it unseen),
  `move` (own the walking), `camera`, `draw` (portals), `placed`. A place without an end gives `around`, its own copies on every side, and
  `ways` when a straight line to something goes through walls: the lamp then leads along them.
- `orbit.ts` the eye. `laid.ts` the tape on the ground: `lay` it once, `update` it every frame, `move` it where the ground moves.
- `cells.ts` one mesh drawn once per group element, culled. `water.ts` flowing water. `flora.ts` grass, leaves, drift.
- `pipeline.ts` `Look` holds all light and print settings.

## Working

Run `npm ci`, then your own dev server: `npx vite --port <your port> --strictPort`. Set `BASE=http://127.0.0.1:<port>/`.
`node tools/shot.mjs <world> "name=js"` writes `captures/w<world>-name.png` and prints GPU time, triangles and draw calls.
The js runs with `(g, step)`: `g.put(pos, fwd)` moves the walker, `g.script` drives them, `step(n)` advances n frames.
Look at your pictures with the Read tool after every change that affects them, and be a harsh critic. Expect ten or more rounds.
`node tools/wrap.mjs <4|9>` checks that carrying the walker round a periodic world changes no pixel.
`node tools/play.mjs <world>` walks the world's `route` from the spawn at walking speed, prints when each tessera and wonder was reached
and exits 1 when one was not; `--shots` keeps a picture of each in captures/play. Write `route` as waypoints and small steering functions;
`src/engine/route.ts` has the common pieces (`toward`, `tessera`, `wait`, `survey`). A route should take 5 to 7 minutes.

Prove each wonder by scripting the walker into it with walking input, not by calling `wonder` yourself.
Change engine files only for a bug or a small general addition. Commit those separately and list them in your report.
