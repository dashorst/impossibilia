# Impossibilia: ten plates

A third-person walk through ten impossible places. Original structures, creatures and score. The shared ground with
M.C. Escher is mathematical: Penrose closure, tilings, recursion, curved space. No composition, creature or figure of his
is reproduced.

## The look: a hand-tinted engraving that you can walk into

Real light (sun, shadow, ambient occlusion, volumetric mist, bloom) over architecture, with fine engraved line work living in
the shadow tones and a thin ink contour. Hatching is anchored to surfaces, never to the screen. When an impossibility is
found, a thin circle of engraving runs outward from the walker and is gone after some twenty-five metres. Only the end of a plate
turns the whole picture into black on paper, with the colour flooding back in behind it.

## The ten worlds

| key | world | the impossible mathematics | light | sound |
| --- | --- | --- | --- | --- |
| 1 | The Stair That Never Arrives | Penrose stair, re-closed for every camera angle | late gold over a sea of cloud | garden court, wind, distant bells |
| 2 | The Perpetual Canal | closed water loop that runs downhill all the way round | jade morning | falling water, reeds, frogs |
| 3 | The House With Three Floors | three perpendicular gravities in one hall, and three more on its outside | lamplight, night | paper, clocks, wooden creaks |
| 4 | The City Without Down | 3-torus: every street returns, falling returns | neon dusk rain | city, trams, rain |
| 5 | The One-Sided Meadow | Moebius band, day and night on one single side | noon and midnight at once | larks, crickets, wind in grass |
| 6 | The Town Inside Itself | discrete scale symmetry, infinite zoom | white noon by the sea | gulls, surf, wind chimes |
| 7 | The Disc Without Edge | hyperbolic plane, infinite inside a circle | drowned blue and gold | underwater, singing glass |
| 8 | The Paper World | two and three dimensions interchange | ink on cream paper | pencil, paper, a ticking desk |
| 9 | The Twin Labyrinths | gyroid: two endless mazes that never meet | pearl and rose glow | breath, choir, drips |
| 0 | The Tower of Turning Years | branched cover: four turns round a tower before you are back | four seasons | each season in turn |

## The Surveyor

A small figure in a dark cloak, a hat folded from a sheet of paper, a leather map case across the back and a yellow measuring
tape that trails out of it. A lamp floats beside them. Every finished world adds a stitched band to the cloak. Whoever stands
still for a while may get a bird on the hat.

## How much it notices

The place answers what somebody does. It makes no remarks about somebody who just walks about, and it never does the same thing for
them twice in a row to be sure that it was seen. What it does unasked, it does for a moment and then leaves alone for a good while;
what somebody asks for with G or Tab it does at once, in full, and for as long as they want. So: an explanation is given once in a
game (`told` in the save), only after twenty seconds of silence, and only counts as given once it has stood there for a while; the lamp leans unasked for eleven seconds in a minute, and G can
put it to rest; small tiles climb out of the others only for whoever asked for tiles; a tile makes no ring; an animal comes to look, bows
and goes on; notes that keep ringing get softer. `tools/fuss.mjs` measures how much of a stroll is taken up by all of this together.

Whoever plays looks at the walker and sees nothing of what stands along the edges. So all that is said, counted or measured stands in one place, just under their
feet, and goes along with them slowly. A line stays for as long as it takes to read it, twice as long for whoever runs, jumps or turns, and the folio
repeats the last one for five minutes. `tools/word.mjs` checks that.

## Play

Nothing blocks, nothing hurts, nothing is explained. Each world holds six *wonders* (impossibilities that count only when
you have experienced them) and twelve *tesserae* (floating pieces of that world's tiling). Finding a wonder is a chord, a thin
circle and one line of small type that fades; a tile is a chord and a count. `Tab` opens the folio, the only screen in the game.

What has to be kept up shows on the measuring tape: it pays out and glows as far as the walker has come, and reels in when the
count breaks. On the screen it is drawn for whoever stands and waits, and for whoever walks only half way, at three quarters and at the very end. The folio has a hint about every wonder, and says outright what to do once somebody has come close to it or has
found nothing for three minutes. There is no start menu: whoever opens the page stands in a place, and the folio does what a menu would. Enter, which people press to begin a game, takes them the first few steps and lights up the key that does so; it never begins anything over again. The lamp helps as well: whoever has found nothing for a minute and a half sees it drift, for a moment once a minute, to the
side where the nearest wonder they lack begins, or to the nearest tile when no wonder begins anywhere. In a finished place it points to the
gate that leads on, and for whoever stays three quarters of a minute longer to the tiles that are left. G has it lead all the way,
to tiles, wonders or the gate, or stay at rest. A tile is drawn a little larger from afar, so that it stays something to be seen, and for whoever
asked for tiles small ones climb out of every one that is left, up a winding stair that is seen over a wall. The gate to the next place opens with the fourth wonder, so nobody has to
find the last two to go on. It is described further down. The number keys, the folio and the gates follow one order (`ORDER`), which is not the order of the files: the
City and the Disc ask most of a walker and come late. Six wonders finish a plate. Its band is stitched on the cloak and its picture in the folio gets its
colours. The twelve tiles are a second layer for who wants to stay. With every fourth, which holds a step more in the air, the tiles of that plate go once round
whoever picks it up, with a small star for each one still missing. What they are for is jumping in the air, and that has to be plain. The folio draws them as three arcs of four, a jump each, and says in words how many
jumps there are here and what the next tiles bring; the count says so when a tile brings one; and whoever tries to jump in the air and cannot is
told what it takes, once in every place. Every twelve tiles, from whatever plate, hold a step in the air in every world:
they come together under the feet in mid jump, in the world's own tiling. Four of one plate hold one step more there, eight hold two,
and all twelve hold as many as one likes, up to sixty metres from where the jump
began. On the strip of the Meadow, and on the tape behind the last plate, down turns with the ground under whoever is in the air, and over the strip the air ends at twenty-four metres. All twelve also frame the print, in the folio and on the screen, and turn it white on black.

The eye leaves the steering to the player. Only when nobody has touched it for a second does it come round behind a walker who
walks on, quickly where a wall leads them another way than they push, slowly where they push aside themselves. Up close it never
goes through a wall. It comes nearer instead, climbs a little and moves to the side with more room, and the lens gets wider. By
itself it never climbs to where one looks down on the hat, because from there nobody knows which way is on. Behind something one
can walk round on both sides, a pillar or a big ball, it steps out to the far side, but never out through the wall of a room. Along
a wall it turns away a little, so that the wall does not fill half the picture. What moves never pushes it. Of what still stands before the walker only their own outline fades, a hat on a cloak, with a finger's breadth round it (`stays` in `glsl.ts`), never a whole house or tree. The nearer it stands to the lens the wider the outline gets, so a roof or a column right before the eye leaves a clear view, while a wall beside the walker stays whole, because it hides nothing. On the tape of the last place nothing opens up (`uncut`): the way is open and a train of animals walks behind, and it only ate a hole in whichever came nearest. Floors, ceilings and side walls stay whole. From further out the
eye passes through walls, and with `cam.hollow` it stays out of the empty houses.

Whatever is half there, a fading wall, smoke, a glass globe, a far block, says how much of it is `left` in its surface code. The
material draws that as a grain that is never thinner than 14 percent or denser than 86, so every three by three pixels hold some
of the thing and some of what is behind it. The last pass averages the two apart and mixes them by `left`. Nothing is sorted or
blended, and no raster shows. Code that throws pixels away by a noise of its own brings the raster back.

What is too large to see from where the walker stands is shown when it counts. The eye steps back by itself for a few seconds, the
surveyor's tape lies along the way that was walked, with a stroke at every so many metres, and then the eye comes back to where it
was (`orbit.show`, `Laid`). Turning the view or the wheel ends it at once. What it shows has to explain itself: where it is not plain what
there is to see, one line says so beforehand (`tell`), what one is standing at stays in the picture, nothing comes before it, and the eye is back in time for the end. In the folio one points at something that was found to
read what did it, for that may have been done without knowing. The gate in
the Canal does all of it: the dry stretch goes round as bare sand with the tape behind its front, and comes down on the gate while one stands beside it. Where
something can only be seen from one side, the eye goes there: who stands still at the well in the Meadow looks down along the light, without having to find the angle by hand.

Whoever sits back and watches looks round as they like, with the mouse. The walker goes on by itself, and waits for them only where something has to be
looked at. Any key hands the walker over.

A wonder counts when it is seen, not when it is passed. `game.sees(point)` says whether it is in the picture with nothing before it:
the ball on the stair is company only then, and the large ball in the Town counts once it has been looked at. Where the thing itself is
easily missed the eye helps for a moment, and whoever turns the view or zooms has it back at once. Over a window in the Twin Labyrinths
it comes near to show who hangs below, in the City it leans towards the red umbrella a block ahead, on the drawing of the table in the Paper World it goes up until
both walkers are in the picture, the drawn one with a ring round it, and once round the Town it goes up
over the roofs, where the way that was walked lies in light: a round that does not close, three times as wide at one end.
At the telescope in the Town the walker steps to the eyepiece by themselves before the eye looks through it, for what is seen there is somebody
at a telescope.

Stepping back, the walker moves out from the middle of the picture once and stays there: the view goes over to the middle of the place no faster than it goes away. Seen from afar the eye never moves of its own accord while somebody walks,
not when a place shifts under them, not on a winding stair and not when they cross into the next block. `tools/afar.mjs` checks all of it.

Along a row of houses the eye keeps its distance. What only stands a hand's breadth proud of the next front does not push it in, what comes near
brings it in no faster than five metres a second, and guards that nobody can see hold the walker but not the eye. Whoever only holds W in the
Town goes round with the street or the quay, and away from the fronts.

The way into a winding stair of the endless stair is as wide as it looks: the balustrades of both flights end a tread and a half before it, and
nothing bends out into the steps. Whoever heads for the doorway gets in, from the landing and from the first steps; whoever comes off a flight and
goes on round the corner does not. Off a bridge it lies straight ahead and the flights only half a quarter turn beside it, so whoever is still turning
is led nowhere, and whoever turns away from it is let go at once. Once inside they go down until the view has come round.

The stair in the lighthouse only goes down, and ends above where it began. The shaft rises while somebody is in it, and nobody inside sees that: each window looks out from where it would be if the stair stood still. From outside one sees them go up an ordinary
stair. `tools/halves.mjs`, `tools/holes.mjs` and `tools/climbs.mjs` look after it.

Into the lighthouse the eye goes after the walker, the way they went: nearer as they come up to the door, then through it. Who only brushes along its wall
goes past the door. The shaft inside only starts to rise once that door is shut, or one would look out under the floor outside.

The ring of arches with the bells is one smooth round wall for the eye of somebody within it, and nothing for who is outside: pier by pier it would push the eye
in and out all the way round.

The pond lies on glazed tiles and one wades in it. So little water over bare stone looks like no water at all.

Where the ground tips, at an edge or the foot of a wall, the walker turns at once and the eye follows. Until it is there "ahead" is taken along through the same turn,
so whoever keeps pushing keeps going. The eye may turn by itself, to find room or to show something, but a push that is held keeps its way: only letting go,
pushing another way or turning the view makes ahead what one sees again. In the City it does not come round to show the way across four streets until one stands still.
An edge is gone round by who walks at it. Who walks along it stays on it, because three faces round the corner of a house are a quarter turn. A tower in the City is a ladder: up or down it the walker is kept on the side they are on, and only a push to the side goes round.
The way across four streets counts on through a tram that stands in it.

All tiles of a place are there from the start, in no order. Three of the six towers in the City have one, and it goes round the tower to the
side somebody is on.

## A stair that closes

The four flights of the first place only go up, so between their ends there are eight metres and eighty that have to go somewhere. From near by they lie behind the tree in the well: the seam is always where the line from the
eye through the tree meets the stair again, every piece there is there twice, high and low, and one bough divides the picture between the two. So nothing is ever seen to change place, however somebody walks or turns. A ring that is
closed all the time was tried, and it took the height out of the stair. From above, from an island or from afar, where no bough would hide the seam, the flights climb less and less until they are level and the ring closes by itself: every tread leans back a little and loses again what its riser has won, and the steps look as steep as they were. In the Canal the water climbs three and a half
centimetres in a metre between the weirs, and every weir still falls. Both were closed by making the sides longer and shorter for the eye once. Whoever only looked up or down then saw a whole stair or a whole canal get narrower, so nothing moves sideways any more.
`tools/steady.mjs`, `tools/afar.mjs` and `tools/bough.mjs` hold it to that.

## The gates

Every plate has one, near where one begins and beside the way. It leads to the next place that is not finished, and after the tenth to *What It Comes To*. A sheet of paper that unrolled near the walker used to
do that. It covered what one was looking at, and it was the same everywhere.

Each is built of what its place is made of, and each has something else in the way (`covers.ts`), a quarter less of it with every find: the treads of a winding stair, a moon that is eclipsed,
a case of books that loses a shelf at a time, a sheet that tears, blossom, louvres, the cells of two mazes, the pavement of the Disc from its rim inwards, a roller shutter, frost. With four finds nothing is left of it and one can walk in.

A gate has two sides. That was the front, which leads on. The other side leads to the folio, in every place and from the first moment, with nothing in it. It used to lead back to
where somebody came from, by whatever way. That was another place every time, and whoever stood before a gate could not tell which side went on. From the page one gets back to anywhere: through the glass to where one was, or into any print.
Where a place repeats itself the gate is there in every copy, and the nearest one counts (`copies`): across the seams of the City and the Labyrinths, in the measure of every turn of the Town, and on the plane that slides under the
walker of the Disc. In the Meadow and the Labyrinths it stands on ground that leans. Who is shown round goes past it.
In the City it lies in a wall that one walks on (`lies`). A house near the beginning is gone, and its back wall is left: from the first street a wall with a round opening, and from the next street its pavement, with the same
opening in the ground. One goes up it as up every wall there and steps over the rim, and the other place stands upright under them, from whatever side they come: what is seen in the opening turns along with whoever walks round it. On the
other face it leads to the folio. Who arrives comes out of it onto the pavement (`seen`), and that is what is seen of the City in the gates that lead there.
To the eye the opening is a wall, or it would look at the walker's back through another place. H puts them in front of the side that leads on.

Before the first place lies the folio (`w12-folio.ts`), and after the last one too: the page that Tab shows, on a table, with a print of every place let into it. The far side of every gate leads there, and the page under Tab has a way onto itself too, beside the name of the place, with the walker drawn next to it, and the glass leads back to that place. Somebody is a drawing there from the
moment they come in. The page lies straight before the eye and never turns (`sheet` in `world.ts`): up is up the page, aside is aside, with every key and with either thumb, and the eye stays over it. Whoever walks
into a print drops into that place, and whoever comes through a gate climbs out of the print of the place they leave, onto the bare paper under it: the eye begins so near over that print that there is nothing else, and draws back. So
the line behind them runs from place to place, as on a map of a journey. What is seen of the page in a gate is the part where they will come out (`page.ts`). A glass at its foot shows where they came from, and lets them back through to the gate. Behind them they leave a dotted line in red ink, as on a map, beside the prints and not on them; the next time the page is clean. The eleventh stays in pencil until the ten are finished. The languages stand at the foot of the page, and it is written in the one
somebody stands still on. There are no flags: those are of countries. Every print is a paper theatre of four cards; `tools/plates.mjs` makes the pictures and how they are cut.

Nothing of the other place is there, for all materials share one sun, one fog and one set of lamps, and two places at once would be twice the work. `tools/gates.mjs` keeps the light and the
distance to everything around the middle of the gate, or around the spot where a place without one begins. For every point of the opening the line of sight goes on into that (`gate.ts`), so what is near moves before what
is far. Once the walker is through the eye follows them, fetched from however far out it was, for until it is through as well they are nowhere, and the same picture fills the page. It is held while the place is built, and melts into it with the walker where they were seen.
In the Paper World the other side is a paper theatre, five printed cards one behind the other, which only becomes the place itself while one walks into it.

## On glass

A phone gets the same game. The first finger on the left half of the glass is a stick, with its middle where it came down, and any other looks round;
nothing has to be aimed at. Far out, and only ahead, it runs. Pushed aside it turns the view a little as well, so that one thumb is enough to get anywhere. Two small buttons
lie on the picture, the lamp and the folio, and what the other keys do stands in the folio as lines. `src/lang/touch.ts` holds what is said otherwise to
somebody without keys. Upright the picture is higher than it is on a desk, or the walker would fill it. The finger that looks round turns nobody who is walking: the
one that walks steers already. Once it lets go the view comes back behind them. With a mouse looking is steering.

## Languages

Everything the game says is in `src/lang`, a file for each language of the same shape: what is missing in one does not build. Text is asked for with
`words()` at the moment it is said and never kept, so that another language can be chosen at any time, in the folio. The browser's own language comes
up by itself, and `?lang=es` asks for one. Whole sentences are translated, never pieces that are put together, for every language orders them its own way. In Dutch
the folio is de map, a plate een prent, a sheet een vel; in Spanish la carpeta, la lámina, la hoja. A new line may not be longer than the longest one in
its place: `tools/lang.mjs` looks.

## What is counted

The public page counts, and a copy or a check does not (`count.ts`). Only steps that somebody reached are counted, each once for every time the page is opened: it was opened, somebody stood in a place, walked, found the
third wonder there, had four tiles, stayed for ten minutes, finished it, reached the end. Where people stop is the difference between two steps, so nothing has to be sent when they leave and nobody has to be followed. A place says how long it took only to
whoever began it with nothing in the same sitting. Minutes stand still two minutes after the last step or look round, and what the walker finds for somebody who watches does not count. Nothing is kept in the browser for it, and the counter is asked
not to tell visitors apart. The page about the game says so, and has to go on being true.

## The ending

`coda`, *What It Comes To*, is index 10 and not a plate: `PLATES` is ten, and everything that counts plates stops there. It opens
with the tenth plate: every gate leads there, and the folio shows a way there from then on. The folio has that sheet from
the beginning, as a drawing that turns slowly (`Drawing`): the whole knot in pencil, and in ink, colour and figures as far as the
player has come. Every finished plate adds its picture and a wash in its colour, every find in the next one lets the tape run out a
little further, and the Surveyor stands where it ends. With all ten it is evening on the sheet. The Surveyor walks along their own measuring tape,
680 m of it, hung in space as a closed knot. The ten prints stand across it in the order in which they were made; each tears open,
and the light, the weather, the sound and a few animals of its world come along. The numbers only go up, and whoever comes round
stands on 0. The camera then draws back until the whole knot is in view, and the last line is set on the picture.

## Invariants

- No fall is ever a failure. Edges either hold you, or falling is the point. Whoever leaves the world all the same falls back in
  from above, where they last stood. In the Twin Labyrinths, with floors on every side, a long fall bends towards the nearest wall and
  ends there: the straight shafts through the maze have no bottom.
- The impossibility must survive the camera. If it only works from one angle, it is a trick, not a wonder.
- 60 fps on an Apple M-series laptop. Resolution is what gives way, never frame rate.
- No HUD.
