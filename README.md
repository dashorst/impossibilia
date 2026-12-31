<img src="assets/icon.svg" width="64" height="64" alt="">

# Impossibilia

A third-person game in the browser about walking through ten places that cannot exist: a stair that climbs for ever, a canal that feeds its own waterfall, a strip with one side, a disc whose edge is never reached. Each place hides six impossibilities and twelve tiles. Six impossibilities finish a place, and after four of them the gate near its beginning is open: one sees the next place in it, and walks in. Its other side leads back. An eleventh place opens when all ten are finished.

The mathematics is old (Penrose closure, tilings, recursion, curved space). The places, creatures, music and pictures are the game's own. [docs/DESIGN.md](docs/DESIGN.md) says what it is after, [docs/WORLD_GUIDE.md](docs/WORLD_GUIDE.md) how a world is built.

**Play it at [dashorst.github.io/impossibilia](https://dashorst.github.io/impossibilia/)**, in English, Spanish or Dutch, with a keyboard and a mouse or with two thumbs.

The game was designed, drawn, set to music and programmed by Claude Opus 5.6, an AI by Anthropic, from [a single initial prompt](docs/PROMPT.md), and then steered and played by a human. How that went is told in the game: Tab, "About this game".

## Playing

| Key | |
| --- | --- |
| arrow keys | walk, and turn walker and view together: enough to play with |
| W A S D | walk; A and D turn as well until the view has been turned with the mouse, and then step aside (the folio settles it) |
| Shift | run |
| Space | jump |
| Drag, or Q E | look around |
| Scroll, or R F | step back until the whole structure is in view, or come closer |
| 1 to 0 | go to another place |
| Tab | the folio: what was found, hints for what was not, and a way onto its page to walk about on it |
| H | back to the gate of this place |
| G | what the lamp looks for: tiles, wonders, the gate to the next place, or nothing |
| P | show a finished place as a print; with all twelve tiles, a second time in white on black |
| M | silence |
| walk into a bench or a chair | sit down; any step gets you up again |
| ? or K | a drawn keyboard with what every key does; the keys light up when they are pressed |

On a phone or a tablet the left thumb walks from wherever it is put down (further is running), the right one looks round, a tap jumps, two fingers step back, and two buttons at the top are the lamp and the folio.

Progress is kept in the browser. The public page counts how often it is opened, what is reached and for how many minutes it is played, with [GoatCounter](https://www.goatcounter.com): no cookies, nothing kept that tells one player from another, and nothing at all from a copy that runs anywhere else ([count.ts](src/engine/count.ts)). The game needs WebGL 2 with hardware acceleration.

## Running

```sh
npm ci
npm run dev      # development server
npm run build    # writes dist/, which any static file server can host
```

## Checking

The tools drive the real game through Playwright. They expect a server at `BASE` (default `http://127.0.0.1:5260/`).

| Tool | What it answers |
| --- | --- |
| `tools/play.mjs <world>` | Can a walker find everything, and how long does it take? |
| `tools/robust.mjs` | Do falls, damaged saves, a full disk, hasty keys and the finale behave? |
| `tools/folio.mjs` | Does the folio let go of the keys when it closes, and does Start over ask first and then begin with nothing? |
| `tools/lost-game.mjs` | Can anybody lose what they found, by starting over, by `?fresh` or by a second tab, and does `?have=stair,canal` give places back? |
| `tools/keys.mjs` | Do the arrow keys alone get somebody round, and can they sit back, watch and take over? |
| `tools/watch.mjs [worlds] [fps]` | Does the walker find everything by itself for somebody who watches, and is their own save left alone? |
| `tools/loading.mjs` | Does the page show how far it is while a place is loaded? |
| `tools/all.sh <outdir>` | All of the checks below that give a yes or a no, over one build. |
| `tools/lost.mjs [worlds]` | Where does somebody who walks about without a plan get stuck, and does the camera keep them in sight? |
| `tools/eye.mjs [worlds] [--route] [--player l\|k]` | How often does the picture go wrong for somebody who walks along walls and through rooms: walker out of sight, seen from above, a wall before the lens or over half the picture, a view that swings? The keys are those of one of two players. |
| `tools/stuck.mjs [worlds] [minutes]` | Is there anywhere a walker can get to and not get away from? |
| `tools/letout.mjs [worlds] [seconds each]` | Does somebody who is put inside something solid get out of it, and off whatever stands high, by walking alone? |
| `tools/plunge.mjs [frames a second]` | Does whoever goes off the springboard of the City come down again, however they leave it and however fast the machine is? |
| `tools/pools.mjs` | Do the pools one can stand in answer every step, a jump, and somebody who stands still? |
| `tools/moon.mjs` | Does whoever stands on the moon of the Canal and steps back get to see the moon and all of the place, in one calm sweep? |
| `tools/held.mjs [worlds] [places] [fps]` | Is anybody ever held up by a railing, a post or the rim of a basin? |
| `tools/fuss.mjs [worlds] [minutes] [seeds] [new,half,done]` | How much of a stroll is taken up by words, circles, the leaning lamp, lights and rings that nobody asked for? |
| `tools/word.mjs [worlds]` | Does what is said stand close to the walker, long enough to be read, and can it be read again? |
| `tools/shown.mjs <folder> [worlds]` | Takes pictures of everything that the eye shows on its own accord, and checks that the twin tree is whole in them |
| `tools/plan.mjs` | Does whoever walks about on the drawing of the table see themselves on it? |
| `tools/lamp.mjs [worlds] [minutes]` | Does the lamp bring somebody who only follows it to things, or round in circles? |
| `tools/shaders.mjs [worlds]` | Does every world open and draw without an error? Run it before every build that goes out. |
| `tools/brim.mjs`, `tools/seen.mjs` | Is a side of the House, or the walker in the Paper World, ever left out while it can be seen? |
| `tools/cracks.mjs [worlds]` | Does a short step ever end in a crack between two pieces of floor? |
| `tools/afar.mjs [worlds]` | Seen from afar: does the walker keep near the middle of the picture while one steps back, does the eye go no faster than they walk, and does nothing of the Stair or the Canal move sideways when somebody tilts the view? |
| `tools/zoom.mjs [worlds]` | Does the eye keep its distance behind somebody who walks? |
| `tools/street.mjs [part of a name]` | Do the houses of the Town go by evenly for somebody who runs with only W held, or does the eye keep being pushed in? |
| `tools/touch.mjs [folder for pictures]` | Can somebody play it with two thumbs, on a phone held upright and on its side, and does everything fit? |
| `tools/lang.mjs [folder for pictures]` | Is everything said in English, Spanish and Dutch, does it all fit on three sizes of screen, does the right language come up by itself and does a chosen one stay? |
| `tools/count.mjs` | Does the public page count what is reached, once and without saying by whom, do checks and copies count nothing, and does the game go on when the counter is blocked? |
| `tools/publish.sh [--dry]` | Puts the version that is live on the `gh-pages` branch of github.com/dashorst/impossibilia: the built game only |
| `tools/city.mjs` | Does somebody in the City get what they have earned: running after themselves, the lamp that shines up, the tile on whichever side of a tower they climb? |
| `tools/tips.mjs` | Does somebody in the City, where the ground tips over at every edge, get up a tower and across all four streets, with W held and with a thumb? |
| `tools/astray.mjs [v]` | Does somebody in the City who only pushes straight ahead keep going across the streets, or do corners, walls or the eye turn them into the street? |
| `tools/shade.mjs [worlds]` | Do far shadows stay where they are when somebody walks? |
| `tools/about.mjs [worlds]` | Does somebody who turns back after walking straight on for long look the way they go, or do they walk backwards? |
| `tools/sit.mjs` | Does an address like `?sit=moon` open the game on that bench, with the moon in the picture, and does whoever gets up walk on from there? |
| `tools/bench.mjs [worlds]` | Does whoever walks into a bench or a chair sit down, and get up again whichever way they go? |
| `tools/ways.mjs [worlds]` | No check: records the ways that the lamp follows, after a route or the ground of a place has changed |
| `tools/sluice.mjs` | Does the canal run dry smoothly, does the eye follow it, and how long does that take? |
| `tools/landing.mjs [fps,fps]` | The same on the endless stair, its bridges and its winding stairs, which have footing of their own |
| `tools/gates.mjs [worlds]` | No check: keeps the light and the distances all round the gate of a place, into `public/gates`, for the gates that lead there. Again when what stands around it changes. |
| `tools/gate.mjs [worlds]` | Is every gate shut until four things are found, does its other side lead to the folio, and does whoever walks in come out where they were seen, in whichever place it leads to? And does one get upright through the one that lies in a wall, from every side? |
| `tools/page.mjs` | The folio as a place: does the page stay as it lies whatever one walks with, does every print lead to its place and the glass back, can one get onto it from any place as often as one likes, and does the eleventh hold until the ten are finished? |
| `tools/bells.mjs` | Does the eye keep its distance behind somebody who goes round the ring of arches with the bells, within it, outside it and in and out of it? |
| `tools/mouth.mjs` | Does whoever walks towards a winding stair of the endless stair get in and down with only W held, and does nobody who climbs past it? |
| `tools/still.mjs` | Does anything on the endless stair jump while somebody steps aside, looks round or climbs? |
| `tools/ends.mjs [worlds]` | Does anybody running along an edge end up inside the wall that stands on it? |
| `tools/steady.mjs` | Does the building of the endless stair stay as it is before the eye, zooming in and out, all the way round it, climbing, and while the eye comes down at the beginning? |
| `tools/bough.mjs '[{"yaw":-0.8},{"orbit":0.8,"dist":12}]'` | How much of the picture changes only because the two ends of the endless stair have moved with the eye? |
| `tools/halves.mjs <outdir> [up]` | Does anybody on the stair of the lighthouse see that its shaft rises? |
| `tools/holes.mjs <outdir> <down\|up> [turn]` | Can one see through the wall of the lighthouse anywhere but at a window or a door? |
| `tools/climbs.mjs <outdir> <down\|up> <distance>` | Does somebody who looks on from that far off see the walker go through the lighthouse without a jump? |
| `tools/climb.mjs` | How many laps of the first stair does it take somebody who climbs it untidily before it pays off? |
| `tools/stair.mjs [name…]` | Can somebody with only keys and mouse find each wonder of the first world in more than one way? |
| `tools/meadow.mjs [name]` | Does a player with only keys and mouse get the wonders of world 5 in different ways, and does nothing that stands there trap them? |
| `tools/paper.mjs [wonders]` | Can somebody with only keys and a mouse reach the wonders of the Paper World, each in more than one way? |
| `tools/twins.mjs [name…]` | The same for the Twin Labyrinths. |
| `tools/air.mjs [worlds]` | How many steps in the air 0, 4, 8 and 12 tiles hold, whether whoever climbs the air comes down on solid ground, and whether they stay upright over the strip of world 5. |
| `tools/town.mjs` | Does somebody with only keys and mouse find each wonder of the town in more than one way, and does holding W keep them going? |
| `tools/tower.mjs [names]` | Does each wonder of world 10 come to somebody who does it another way: running, backwards, with detours, by way of the pillar? |
| `tools/canal.mjs [name…]` | Can somebody with only keys and mouse find each wonder of the canal in more than one way? |
| `tools/planks.mjs` | Over every bridge of the Canal, there and back, in the middle and along either rail: is anybody moved further in a frame than they walk? |
| `tools/inside.mjs <dir> [worlds]` | Does anybody ever see the inside of something solid? Every back face in view is painted red beside the real picture. |
| `tools/cut.mjs <dir> <worlds>` | What does it look like where things fade to show the walker? |
| `tools/live.mjs <world>` | Does the real-time build hold its frame rate, with sound? |
| `tools/perf.mjs <worlds…>` | What does a view cost at the size of a 14-inch MacBook Pro panel? |
| `tools/hitch.mjs`, `tools/alloc.mjs`, `tools/cpu.mjs` | Which frames are late, and why? |
| `tools/fresh.mjs` | Is anything still compiled or sent to the graphics card while someone walks? |
| `tools/ties.mjs [worlds] [views]` | Do two surfaces lie in the same place somewhere? Apple's chips draw blocks there and others may flicker. |
| `tools/clock.mjs` | What does a view cost, and at which clock did the graphics card run? |
| `tools/adapt.mjs` | How does the resolution settle on slow, fast and busy machines? |
| `tools/firefox.mjs`, `tools/webkit.py` | Does it run in the other two browser engines? On Linux, `tools/hidden.sh` gives them an invisible screen. |
| `tools/mac/chrome.mjs`, `tools/mac/safari.swift` | How does the built game run on a Mac? They stand on their own and need only Node and Swift. |
| `tools/hands.mjs` | Keyboard, mouse and pictures over HTTP, for a player who has never seen the game. Time stands still between turns. |
| `tools/plates.mjs` | Makes the pictures of the places for the folio, and how each is cut into the cards that lie in the page. |
| `tools/shot.mjs`, `tools/video.mjs`, `tools/record.mjs` | Pictures, film and sound. |
| `tools/trailer.mjs` | The trailer: films the shots in `tools/trailer/shots.js` step by step with their sound, plays the score and puts it all together. |

## Licence

Copyright 2026 Martijn Dashorst, licensed under the [Apache License 2.0](LICENSE). Take it apart, learn from it, build something of your own with it. The name is not part of that: whatever you make from this needs a name of its own (section 6 of the licence), and carries the [NOTICE](NOTICE) along. three.js and three-mesh-bvh, which the built game contains, are under the [MIT License](public/licences.txt).
