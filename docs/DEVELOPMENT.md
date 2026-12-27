# Working on Flexoid

The day-to-day: commands, how to look at what you changed, tests, export, and the traps.

## Setup

```bash
npm ci
```

A current Node (developed on 22). The only runtime dependency is `three` (a peer dependency); everything else is build and test tooling. Rendering contact sheets and screenshots needs Playwright with Chromium, which is not a dependency of the project: use the one your environment provides, or `npm i --no-save playwright` and `npx playwright install chromium`.

| Command | Does |
|---|---|
| `npm run dev` | Vite dev server over `demo/`: the page at `/preview.html` (`/` goes there), the contact-sheet page at `/sheet.html` |
| `npm run typecheck` | `tsc --noEmit` over `src`, `demo`, `scripts`, `tests` |
| `npm test` | the whole vitest suite, and of it only what has not passed yet as it is now (see "Tests") |
| `npm run build` | the library into `dist/` (ES module + type declarations) |
| `node scripts/animals.cjs out.png --species dog` | a sheet of an animal (`--breeds`, `--clips`, `--wear`); the dev server must run |
| `npx tsx scripts/dev/animal-check.ts dog` | goes through an animal's build, clips and clothes and says what is wrong (`docs/ANIMALS.md`) |
| `npm run export -- …` | a GLB from the command line (`scripts/export.ts`) |
| `npm run native` | the library in C++ (`native/src`), built and held to what Node makes of `src/` (`docs/NATIVE.md`) |

## Looking at what you changed

Nothing replaces looking. A part can pass every test and still sit inside the body, float beside it or face the wrong way.

### Contact sheets

`scripts/shot.cjs` renders a grid of characters, with the ink outline, through `demo/sheet.html` in headless Chromium. The dev server has to be running.

```bash
npm run dev -- --port 5173 --strictPort
```

```bash
node scripts/shot.cjs spec.json out.png
```

Use `PORT=5181 node scripts/shot.cjs …` for a server on another port. Console errors and warnings of the page are printed; `TIMEOUT` means the page never finished (usually an exception while building a character: read the errors above it); a `page.goto: Timeout` before anything else means the sheet took more than 30 s to build: split it, or give it longer with `WAIT=240` (seconds, for the page and for the sheet; a grade sheet of six presets needs it). Two lines are normal with the software renderer and can be ignored: a `PCFSoftShadowMap has been removed` warning and a `GPU stall due to ReadPixels` driver message.

The spec:

```json
{
  "cols": 4, "w": 420, "h": 680, "bg": "#aab3bd",
  "cells": [
    { "config": "Knight", "anim": "Idle", "time": 0.5, "yaw": 25, "label": "preset by name" },
    { "config": { "parts": { "hair": "short", "top": { "id": "jacket", "colors": { "main": "#7a2f2f" } }, "bottom": "jeans" },
                  "body": { "height": 1.9, "shoulders": 1.2, "arms": 1.3 }, "condition": "torn" },
      "anim": "Run", "time": 0.3, "yaw": 200, "pitch": 0, "dist": 2.0, "y": 0.5, "label": "a config" }
  ]
}
```

| Cell field | Meaning | Default |
|---|---|---|
| `config` | a preset name, or a `FlexoidConfig` object | bare default body |
| `condition` | overrides the config's wear level: `pristine`, `worn`, `ragged`, `torn` | – |
| `recolor` | a seed: the same outfit in another colourway (`recolor(config, seed)`) | – |
| `anim`, `time` | clip name and the second to freeze it at | T-pose |
| `style` | the style it is shown in, whatever the config says (`0`, `"realistic"`); light such a sheet with `"tone": "aces", "key": 3.2, "env": 0.45, "ink": false` | the config's |
| `styled`, `stage` (of the sheet) | `"styled": true` lights and inks every cell as its own style asks (`styleScene`), so that styles can stand side by side; with it `"stage": "forest"` puts them in a wood at dusk (`demo/forest.ts`), lit by the lantern in the hand if there is one, and `"fire"` or `"field"` in a place of big triangles, by a fire at night or by day (`demo/stage.ts`), for the faceted look | – |
| `flame` | `"L"` or `"R"`, on those two stages: a flame over that hand, whose palm is turned up under it | – |
| `yaw` | degrees around the character: 0 front, 90 the character's left side, 180 back | 20 |
| `pitch` | degrees the camera looks down from | 8 |
| `dist` | camera distance **in character heights** (2.0–2.4 whole figure, 0.6–1.0 a close-up) | 2.4 |
| `y` | height the camera looks at, **as a fraction of the character's height** (0.9 head, 0.5 middle, 0.12 boots) | 0.52 |
| `label` | text in the cell's corner | – |
| `wire` | `true` draws wireframe | – |
| `clay` | `true` draws everything in one grey under a lamp from the upper left of the view, without paint or textures: the sculpt alone, which is how to judge a face or any other form. `"parts"` gives each mesh a tint of its own, to see which of two surfaces it is that shows; `"flat"` shades every triangle by itself, to see the mesh; `"soft"` has more light from all round; `"lamp"` lights from where the camera stands, so that every form darkens as it turns away, the way a modelling program shows a sculpt (with `"ink": false` and a light `bg` on the sheet) | – |
| `photo` (on the sheet, not in a cell) | `true` looks at a realistic style as a camera would: twice the pixels, the studio's light, soft shadows. With `"fov": 13` and `"head"` it is a portrait | `false` |
| `fov` | the camera's angle of view in degrees; a small one (14) from as much further off shows a head without the big nose of a close lens | 30 |
| `roll` | the camera turned about its line of sight, degrees: a head held to one side, as a reference picture has it | 0 |
| `detail` | overrides the config's detail | – |
| `game` | `true` or a `GameOptions` object: the game build instead of the full one; a list of them gives the character levels | – |
| `level` | with `game` as a list: the level changed to once the clip, the face and the hands are set (a list: one after the other) | the first |
| `worker` | with `game`: have it built in a real worker (`src/worker.ts`), as a page that must not stall would | – |
| `hold` | test props in the hands, by name from `demo/props.ts`: `{ "R": "hammer", "L": "bow" }`; `"fingers": false` leaves the hands to the clip | – |
| `props` | `true` puts the library's own props for `anim`, and for the gesture in `over`, in the hands that hold them (`f.propsFor`), mirrored with `mirror`; a list (`["slate"]`, `["prybar"]`) asks for those where the clip can be played with them (`prefer`). A thing that is the world's (the pot of `Stir`) is stood where it stands (`f.standProp`); `"inHand": true` puts it in the hand that is on it instead | – |
| `pack` | with `props`: `1`, `2` or `3` takes them out of a pack of props baked at that level (`PropPack`), as a game has them: one mesh a prop, one material for all | – |
| `mirror` | `true` plays the clip, and a gesture laid `over` it, the other way round, left for right | – |
| `with` | a second figure facing the first from `apart` metres ahead, as `RESPONSES` stands two: `{ "config": "Scrapper", "anim": "OfferCup", "apart": 0.78 }`, or turned as `yaw` says (degrees, 0 the way the first one faces), in its clip at the cell's `time` (or its own `time`) with the clip's things, told `work` if given | – |
| `patches` | wounds and bandages (`Flexoid.patch`): a list, or how hurt it is, `{ "how": "badly", "bleeds": true, "seed": 3 }` | none |
| `work` | what `anim` is done at (`Flexoid.workAt`): `{ "height": 0.4 }` for a hearth under `Stir`, with `deep`, `across` and `handle` for a pot of another size. The `set` follows it | as drawn |
| `set` | what a work clip is done at, from `SETS` in `demo/props.ts`: `"stove"` (for `Stir`; the pot on it is the library's: `"props": true`), `"board"` (on a table, for `Slice`), `"table"` (`Wipe`), `"cup"` (a cup on a table, where `PourOut` pours), `"block"` (what a pail is stood on where `SetDownPail` and `TakeUpPail` were told a height), `"bench"`, `"plank"` and `"stone"` (`Hammer`, `Saw` and `Chisel`, which were told a height), `"desk"` (`Write`; drawn as big as the figure's seat, the others at their own size), `"crate"` (its lid's corner under the claw, for `Lever`), `"bush"` (a hedge with two shoots out of it, for `Prune`: it hides the hands from the front, so look from the side and over a shoulder, `"yaw": -150, "pitch": 35`). The tools are the library's props (`"props": true`, or by name in `hold`) | – |
| `kept`, `has` | test props put where a pocket clip will find them: `"kept": { "pocketR": "phone" }` on a carry point (hidden until the take), `"has": { "R": "phone" }` in a hand with the fingers left to the clip, as a put needs; `coin` is a small thing and is pinched | – |
| `out`, `take` | the outfit's own kept things: `"out": ["hipL"]` makes them objects left on their carry points (the carrier drawn empty), `"take": { "R": "hipL" }` puts one in a hand before the clip plays, as a put-away needs. A draw played as `anim` hands its thing over by itself; one laid `over` a gait does not | – |
| `led` | the figure as a `Performer` that is led for `after` seconds before the picture: `{ "after": 2, "speed": 1.4, "hz": 10, "heading": 0, "face": 0, "stop": 1.5 }` (metres a second, places a second, the way it goes and the way it faces in degrees, and the second it is last moved at); it is put back in the middle of the cell for the picture | – |
| `glb` | `true` or an `ExportOptions` object: shows the character the way a game gets it: exported to GLB, loaded back with `GLTFLoader` and played with a plain mixer | – |
| `over`, `overTime` | a gesture laid over `anim` (its arms and head, as `CLIP_INFO` says), and the seconds into it; with `glb`, through `Gestures` on the loaded file's own mixer | – |
| `clutter` | `true` puts what a game puts round its people into the cell (`clutter` in `demo/props.ts`: a blob shadow, a decal, a beam, glass, a leaf card, a label, sparks, a wire, a crate, a wall, instanced posts) to see what the ink pass makes of it; `"marked"` is the same with the wall under `noInk` | – |
| `seat` | `true` with a clip that sits: draws a plain chair, wheel, mount and foot pads from the clip's contacts (`furniture` in `demo/props.ts`), from the file's own extras when `glb` is set | – |
| `head` | aims at the face wherever the pose has put the head, from this many head heights away (2.6 fills the cell with the head), in place of `y` and `dist`: for children, elders and clips that move the head | – |
| `headAt` | with `head`: what to aim at, in head heights above the head's joint (0.14 is the mouth) | 0.36 |
| `holds`, `fist` | a thing of the library in a hand as `Flexoid.hold` takes it when nothing is said, whatever clip plays: `"holds": { "R": "bottle" }`, to look at a grip (with `"hand": "R", "handDist": 2.2`, in `HoldTorch` for a fist). `"fist": true` closes the fist on a thing that leaves the hand to its clip. `npx tsx scripts/dev/held.ts [id,…]` prints, for every prop, how it is held, the girth the fist closes on and how far it closes | – |
| `hand`, `handDist` | `"L"` or `"R"`: aims at that hand wherever the pose has put it, from `handDist` hand lengths away (4; 2.2 fills the cell with the hand), in place of `y` and `dist`. `yaw` and `pitch` are the figure's: `"pitch": 85, "roll": -90` looks down on the back of a T-posed left hand, `-85` and `90` up at its palm | – |
| `thing` | `"L"` or `"R"`, with `props`: aims at the middle of the library's thing in that hand from the side it faces (its +Z), wherever the clip has turned it, `handDist` hand lengths away; `yaw` and `pitch` turn from there. For a dial or a screen that is turned to the reader's eye, with `"hide": "^body"` and the like for what is in the way | – |
| `takes` | `{ "kind": "cup", "hand": "R", "after": 3 }`: a plain thing of a handled kind (`KINDS` in `demo/props.ts`) stood in front of the figure and taken by a `Cast`, shown `after` seconds on: how `handlingFor` has a hand hold each kind | – |
| `watches` | `{ "at": [1.2, 1.2, 0.7], "trunk": 1, "after": 2 }`: the figure in a `Cast`, standing (sitting, lying) in `anim` with `over` laid on it, watches that point of the scene and is shown `after` seconds on; `trunk` as `Performer.watch` takes it | – |
| `fingers` | both hands shaped so, over whatever the clip does with the fingers: a `HandShape` (`{ "curl": 1, "thumb": 0.6, "oppose": 1 }` a fist, `{ "curl": 0.4, "thumb": 0.15, "oppose": 1, "span": 1 }` round a cup) | – |
| `faceOn` | with `head`: `yaw` and `pitch` count from where the head faces, not from where the figure does, so a clip that turns or hangs the head still shows its face | – |
| `face` | the face (`Expression`; with `glb`, written into the file and driven on the loaded scene): `"as": "grin"` and `"amount"` for a named expression, `"mood"`, `"look": [0.8, 0.2]` for the eyes (to the character's left, up), `"shapes": { "browUp": 1 }` for single shapes, `"mouth"` and `"eyes"` (0 to 1: open, shut), and `"act": true` for the face the clip asks for at the cell's `time` (a number is the round of a loop whose face takes several). `"say": ["Maybe Bob should", 0.4]` is a line and how many seconds into it. Without `act` the cell shows what it is told and nothing of the clip's | – |
| `paint` | `true` or `PaintHold`'s options: the figure's materials are held against the light; `false` where the sheet's own `paint` is not wanted | the sheet's |
| `hologram` | `true` or `Hologram`'s options: the figure as a picture made of light, holding still at 0 seconds unless they say otherwise (`time`, `flicker`) | – |

Beside `cols`, `w`, `h`, `bg` and `cells` a spec may set a game's light in place of the page's, for every cell:

| Spec field | Meaning | Default |
|---|---|---|
| `tone`, `exposure` | `"aces"` for ACES Filmic tone mapping, and the exposure | Neutral, 1 |
| `key`, `keyPos` | the lamp's intensity and where it stands (it casts the shadows) | 1.15, `[3.5, 4.2, 2.5]` |
| `env` | the strength of the room all round | 1.05 |
| `ink` | `InkRenderer`'s options, or `false` for a plain `renderer.render` | on |
| `paint` | as the cell field, for every cell that does not say | – |

The lamp's shadows are the page's own (the same map and bias), so a sheet shows a face as the page does. A sheet is one page load: more than about 30 cells, or a dozen game builds, and it does not finish in the 30 s `shot.cjs` waits; split it.

**Clips, quickly.** `scripts/reel.cjs` renders strips of clips, twelve moments a row and six rows a sheet, with one lighter figure (no ink) that goes through all of them: 6 clips take about 15 s, all 396 a minute and a half in two halves side by side. The place to look at a change to many clips; the sheets above are for the look of one.

```bash
node scripts/reel.cjs /tmp/reel Limp,Sneak,Guard --yaw 80
node scripts/reel.cjs /tmp/work group:Work --yaw 30 --config Knight
```

It writes the sheets into that directory and prints which clips are on each. `--n`, `--rows`, `--w`, `--h`, `--dist` and `--y` set the rest.

`npx tsx scripts/dev/life.ts [Clip …]` prints how alive clips are: how far the hips go, how much the hips, chest and head turn, whether the two arms are twins, how much of the clip stands dead still and how hard it stops. A clip under 2 cm and 8 degrees had better be somebody at attention.

A hard sun at noon is about `"tone": "aces", "key": 7, "env": 0.8, "keyPos": [3, 6, 2.5]`, a low one with little sky `"key": 4, "env": 0.35`, dusk `"key": 0.5, "env": 0.12, "keyPos": [5, 1.5, 2.5]`. A sheet with a row of figures as they are and a row with `"paint": true` shows what `PaintHold` does there; a file loaded with `glb` casts no shadow, as in a game that has not set `castShadow`.

Keep cells at least 400 × 640 so details survive, and do close-ups of small things (a watch, a buckle, a face).

`scripts/dev/sheet-spec.py` writes the usual review spec: one slot, a list of parts, a cell per wear level and per angle.

```bash
python3 scripts/dev/sheet-spec.py /tmp/tops.json top jacket,coat,hoodie --conds pristine,ragged,torn --yaw 25,200
```

`--base '{"hair":"short","bottom":"jeans"}'` sets what else is worn, `--bodyj '{"bust":0.6}'` the body, `--dist`, `--y`, `--anim`, `--cols`, `--w`, `--h` the rest. Run it without arguments for the full help.

`scripts/dev/slots.ts` writes every part of the slots named close on the head, front and side (`npx tsx scripts/dev/slots.ts /tmp/h%.json hair,beard,hat,glasses,mask,neck`): the sheets to look through after a change to the skull or the face.

`scripts/dev/catalogue.ts` prints the catalogue as a tool would get it (`npx tsx scripts/dev/catalogue.ts scifi text`, or `json`, or `schema`).

`scripts/dev/clip-spec.py` writes one clip through time on six bodies (a child, an elder, a slight and a heavy build, a bust, a hero in a cape): the sheet for anything a hand has to find on the body.

```bash
python3 scripts/dev/clip-spec.py /tmp/draw.json DrawSword 0.2,0.36,0.4,0.6,0.9,1.4 --parts '{"hip":"scabbard"}' --yaw 35
python3 scripts/dev/clip-spec.py /tmp/away.json SheatheSword 0.4,0.6,0.9,1.2,1.46,1.6,1.9 --parts '{"hip":"scabbard"}' --yaw 35 --take R:hipL
python3 scripts/dev/clip-spec.py /tmp/take.json BagTake 0.46,0.8,1.0,1.25,1.75 --parts '{"back":"messenger"}' --yaw 110 --kept sideL:phone
python3 scripts/dev/clip-spec.py /tmp/put.json PocketPut 0.3,0.6,0.89,1.05,1.8 --yaw -50 --has R:phone
node scripts/shot.cjs /tmp/draw.json /tmp/draw.png
```

`--over Run:0.2` lays the clip over a gait, `--left` makes them left-handed.

`scripts/dev/random-sheet.ts` writes a sheet of random characters, one row per theme, which is the quickest way to see how the catalogue mixes:

```bash
npx tsx scripts/dev/random-sheet.ts /tmp/random.json 11,23,37,58
```

`scripts/dev/people-spec.ts` does the same for ordinary people: the everyday presets front and back, or a row of random people per walk of life (keep a sheet to about 32 cells, and to about 20 when every cell is a close-up of a different face, since each face is painted before the page has loaded; a larger one times out loading). `scripts/dev/walks.ts` lists what each walk of life can wear in each world, slot by slot: an empty line there is a gap in the wardrobe.

```bash
npx tsx scripts/dev/people-spec.ts /tmp/everyday.json presets scifi
npx tsx scripts/dev/people-spec.ts /tmp/crowd.json historic labourer,townsfolk,learned,gentry 8
AGE=child npx tsx scripts/dev/people-spec.ts /tmp/kids.json modern townsfolk 8
npx tsx scripts/dev/walks.ts wasteland townsfolk
```

`scripts/dev/fit.ts` finds bare skin that comes out through what is worn over it, for a part, a slot or the whole library, on the bodies and in the clips named; it prints the area in cm² and where it is worst. An open edge always shows a little; look for a strap, a collar or a seat that has gone under. Four quarters run side by side (`--part 0/4`), and the library on one body takes about a minute and a half:

```bash
npx tsx scripts/dev/fit.ts top 0.5 usual,fem TPose,Run
```

`scripts/dev/marks.ts` prints what the feet and hands of every clip do, or of the clips named with a table over time, for writing and checking the `marks` in `CLIP_INFO` (see `docs/ANIMATION.md`).

`scripts/dev/aid.ts` prints what a walking aid does in the clips named, as baked for a body: how high its foot goes, in how many frames it stands on the ground and how fast it slides there, how far the wrist jumps from one frame to the next, how much of the arm's length is used and whether the clip is played mirrored (`npx tsx scripts/dev/aid.ts stick Idle,Walk,Run,Sit,Wave usual,elder,child`; see `docs/ANIMATION.md`, "A walking aid").

`scripts/dev/seats.ts` prints the seat contacts of `Sit`, `SitGround`, `Drive` and `Ride` for a preset or a config (`npx tsx scripts/dev/seats.ts Farmer`). `scripts/dev/cheeks.ts` measures the seat of the bare body itself from the side, by `seat` slider value: where the cheeks are fullest and how far they stand out behind the line from the small of the back to the thigh (`npx tsx scripts/dev/cheeks.ts 1,1.3,1.6 '{"hips":1.3}'`).

`scripts/dev/faces.ts` writes a sheet of the faces clips ask for: a row for each clip named, eight moments of its face track close up and from in front of the head, each labelled with its time and expression (`npx tsx scripts/dev/faces.ts /tmp/f.json Punch Walk Read --yaw 30`; `--config '{"parts":{"beard":"full"}}'` for another person). `scripts/dev/expressions.ts` writes a sheet of the named expressions themselves, each held still and close up: all of them, a family, or the names given (`npx tsx scripts/dev/expressions.ts /tmp/e.json low wry --preset Knight --yaw 20`; thirty-five to a sheet is plenty, `--from` and `--count` take a part of the list), and with `--body` each with the bearing that goes with it, framed down to the chest. In a cell of your own: `"face": { "as": "wry", "side": "R" }` for the face, `"express": "ashamed"` for the face with its body, `"bearing": "slump"` for a bearing alone. `--table` prints the README's table of them (`--table --body` with what the body and the eyes do).

`scripts/dev/digest.ts` prints a hash of the geometry of every preset, of a set of random characters and of the bone tracks of every clip. Run it before and after a change to shared code (`npx tsx scripts/dev/digest.ts > before.txt`): presets and clips that should not have changed must hash the same. Random characters change whenever a part is added or filed under another world. `scripts/dev/fingerprints.ts` does the same array by array and into files (`tests/fingerprints/`), for a second implementation of the generators to be held against: `docs/NATIVE.md`.

`scripts/dev/bench.ts` times what a user waits for: a figure made, its face shapes, a new colour, two game builds, a clip baked, a frame (`npx tsx scripts/dev/bench.ts`, or `--only game Knight`). Compare two runs on the same machine with nothing else going on, best against a second checkout of the code before the change. Making things faster has rules of its own here:

- The result stays the same: every position to a rounding error, a painted byte to two or three of 255. A thinned game build may still come out with a line or two gone in another order, because the two halves of a mirrored figure cost the same to the last bit.
- `hyp` (`src/core/math.ts`) in place of `Math.hypot`, which is twice as slow. `Math.pow` is the dearest thing in most loops here: skip it where it cannot matter, look it up (`toSRGB`), or work out its logarithm once (`angles`, for the rings of a tube).
- What a loft asks of its tube is asked once a row (`Tube.rings`) and once a column (`angles`), not once a vertex, wherever every column has its rows at the same places. An option that makes the rows uneven goes on the list in `loft` (`even`).

### The page and its views

`scripts/dev/page-check.cjs` walks the whole page and lists what is wrong with it (see "The page").

`scripts/dev/world-shot.cjs` drives the World and takes pictures on the way (`node scripts/dev/world-shot.cjs /tmp/w- "at -11,8.6,180; stick 0,-1; wait 2500; use; wait 6000; cam 200,12,5; shot ladder"`): steps are `at x,z,yaw`, `stick lx,ly`, `use`, `wait ms`, `cam yaw,pitch,dist`, `shot name` and `js <code>`. The world runs slower than the clock in the software renderer, so wait longer than the thing takes. `scripts/dev/plant.ts` measures how far a foot that is down slides, as baked and with `Planter` (`npx tsx scripts/dev/plant.ts 2.5 60`: a speed, and degrees a second of turning), and `scripts/dev/feet.ts` prints the heights of ankle and ball over a clip (see `docs/INTERACTION.md`).

### What to check on a sheet

- front three-quarter, side and back; on a big male body (`Bruiser`), a female body (`Athlete`) and a small one (`"body": {"height": 1.5, "shoulders": 0.85}`)
- `Idle`, `TPose` (T-pose shows the armpits and the true shape) and an action clip (`Run`, `Crouch`, `Sit`, `Punch`)
- `pristine`, `ragged` and `torn`
- over and under what it must coexist with: hats on several hair styles, gear over a coat and on bare skin, back items with a cape, gloves with long sleeves, boots with wide trousers
- holes, z-fighting (shimmering patches), skin poking through, floating bits, inside-out faces (dark, unlit), parts on the wrong side, stretched or collapsed shapes at the shoulder, elbow, hip and knee

## Tests

`tests/*.test.ts` (one file per subject), vitest, Node environment (`src/node.ts` supplies the browser bits). Each test has 60 seconds (`vitest.config.ts`). `tests/kit.ts` has what the tests that build characters share: the bodies they are built on (`BODIES`) and what a built character must be (`check`). On Windows `tests/fullspeed.ts` runs beside them: a run without a window counts as background work there and may be kept on the slow cores of a processor that has two kinds, which doubles its time and runs tests out of theirs, so it marks the run as one that is not.

| Group | Checks |
|---|---|
| `look` | painted shading is baked into vertex colours; face painting coarse then fine; gear sits outside what is under it; mending patches; clothes share the shoulder weights with the arm; a jacket's tails keep the seat of the trousers under them; a coat and a robe lie close round the hip joints over trousers, with nothing through at the sides |
| `ink in a game scene` | what the ink pass makes of an object by its material and kind, and of what `userData` says; every mesh of a figure is inked, its glass too, and in a file the lens is still on a skinned node; `noInk` on a group covers what is in it and hidden things are not listed; what `bend` is told is in the pass's own shader, the `cut` before anything is written; the depth is there for a finish, and nothing leaves `stroke` before its loops |
| `what the camera does not see` (`tests/cull.test.ts`) | no vertex leaves its mesh's sphere in any clip; a figure beside the picture is left out, by where its hips are; a copy is always drawn until `cullFigure` |
| `paint under a game's light` | a character's materials are untouched until they are handed to a `PaintHold`, held once, still held through a change that keeps them, let go when a change throws them away and given back as they were; the lines go into three's standard shader where the test expects and a shader it does not know is left alone; the uniforms follow the fields and the renderer's tone mapping; the light is pulled towards the level from both sides; three's ACES, with the numbers read out of three's own shader, gives back what `unAces` was asked for; an exported file is the same with and without |
| `hologram` (`tests/hologram.test.ts`) | a character shown as a hologram has no shadow and no ink and is given back as it was; what a change throws away is let go of, what is new taken in when asked again; the uniforms follow the fields and the clock; a shader it does not know and a material that is not a standard one are left alone |
| `catalogue` | every slot has parts; **`every <slot> builds a valid mesh, on the usual body and on an extreme one`** (`wardrobe1` to `wardrobe16`: each part on the default body and, in turn, on one with every slider at its minimum, at its maximum, or big-headed and short: finite positions and normals, no degenerate triangles, valid weights); low and high detail |
| `condition` | pristine → torn fades colour, opens cloth and shows skin; per-piece condition; armour and skirts keep what they must; **`every <slot> builds worn out`** (`wardrobe1` to `wardrobe16`: a slot whose cloth tears part by part, torn and ragged; of what only fades, every third) |
| `configuration` | presets round-trip through JSON (`wardrobe1` to `wardrobe16`, six to a test); every preset is filed under one world; themed random characters only use their theme; presets only name parts that exist; random characters are repeatable |
| `worlds` | the eras, cultures, genres and worlds, with their labels and their order, are those of `tests/words.json` (the list shared with the libraries that make the rest of such a world), and a thing filed in its words is in the same worlds; a world that is not there is refused by name wherever one can be asked for, and none asked is still the whole library; a filing in words reads back; every part and thing is filed in known words and its themes are its eras'; `historic` is the five eras and leaves nothing out; a part with a genre is offered only where it is asked for; the people of every world are dressed from that world, each from one culture; an iron-age village wears nothing of Rome, of the Nile or of an age to come; what each world holds; every preset is under one world |
| `people` | no age, build or frame is the hero it always was; the four words move the slider defaults and explicit values win; a kind of face moves the face sliders alone, stays in range on anybody and changes the head's outline, a child's face is round, the new face sliders leave the head as it was at their defaults and each moves it, and both ends of every face slider at once still build; random people and the presets have faces of their own, and a seed keeps its clothes whatever face it is given; a bust is two forms on the torso's own surface, apart on bare skin and spanned by cloth by as much as the top's tags say, with the pull lines drawn on cloth that lies close, and a flat chest has none; a `light` face carries hardly more ink than one with no lines, and lashes are plain unless asked for, full on the feminine frame, on a random character with a bust and on every preset with one; every age × build × frame builds dressed; an elder is grey, lined and bent in every clip but the T-pose; the everyday presets are dressed from their own world; `randomConfig` with a walk of life is repeatable, theme-pure, suited to the walk, clash-free and unarmed where it should be, and a crowd of them covers every skin tone, age and everyday build |
| `catalogue as data` | every part has its sentence and valid walks of life; `describeCatalogue` is plain JSON limited to its theme; `configSchema` has nothing a strict response format refuses; an answer that fits the schema builds once validated; `validateConfig` repairs, reports and is idempotent; clashes; presets pass untouched; the schema's list form names every slot with its ids and has no `none`, its union form has one shape for each slot, an answer to either comes back by slot and builds, a piece named with the wrong slot goes to its own, a second piece for a slot is dropped, and every preset says the same as a list (`wornParts`) |
| `animation` | every clip bakes with finite, loopable keys on every body; clips are filed in groups; `speed`/`heading`/`turn`/`ends` are sane; key thinning stays within tolerance; hands reach their targets; feet stay on the floor |
| `things in hands` | a grip point in each fist, mirrored, facing the documented way on every body; `hold` closes the fingers whatever plays and `release` gives them back; `CLIP_INFO.hands` is sane; the clips drawn for a tool turn the grip (and nothing but the grip) so that a pick, a blade, a pistol, a long gun and a cup point where they should; the file carries the grip nodes, the closed hand and the tool tracks; every prop builds one mesh a channel, recolours and mirrors; the clips name their props and `propsFor` makes them for the hands that play the clip, a left-hander's the other way round; the telescope's eyepiece is at the body's own eye, the gauge's dial square to it and the bottle's mouth at its lips with the fist along the bottle, on several bodies and in either hand, the bottle over a walk as well |
| `things kept on the body` | a carry point for everything a part `keeps` and nowhere else, on its bone and its side on four bodies, the same in the catalogue and found again from the nodes; a carrier worn empty, its thing as an object in the held-thing frame, into a hand and back, given back; the grip point within 8 mm of the carry point at `take` and `stow` for every draw on six bodies, and leaving along the way out; a draw ends in the first frame of its ready clip and a put-away starts there; the thing changes hands at the marks, not before, and not from an empty carrier; a left-hander is the right-hander in a mirror, clip by clip; a draw laid over a walk and a run still lands and leaves the legs alone; the file has the carry nodes, a thing that is out and the clips' `carry`, and a clips-only file has none; `validateConfig` takes `leftHanded`, `filled` and `mirror`; a pocket, a pouch or a bag is a place with nothing of its own, hides what is stowed in it and is left alone by a left-hander; each of the seven pocket clips has the hand on its place to 4 mm at `take` and `stow` on six bodies, lying as the pocket lies and leaving by the mouth; every take ends in `HoldItem` and every put starts there; a thing of the game's is handed over at the marks, a small one pinched; a place on one side is gone into with that side's hand and the thing stays in the hand that took it; the takes land over a walk and a run, from a file through a plain mixer and on a game build; the hip scabbard is laid level and hangs again at both ends, the blade never hangs steep in it or flips over in the hand, the hilt stays under the chest as it leaves, on the whole way home (elbow under the shoulder, point down) and in the guard, on four bodies; the body makes room (weight onto the other foot, feet planted, the other arm moving); an open coat's fronts are on the skirt bones, each on its own side, and the one over the place is held back as the hand comes and hangs again at both ends of the clip, on three bodies, for a left-hander and where the outfit has no pocket, and for the scabbard and the holster at the hip; under any other top the bones stay; a dagger is drawn at the hip of the hand that fights with it, on six bodies and for a left-hander: the hand on the hilt with the fist's own line along it at `take` and `stow`, the blade out along the sheath, no further from the fist's line while it is held than its cant in the guard and 12° more, the hand never turning more than 55° in a frame, the blade 10 cm clear of the other forearm, a coat's front held back, over a walk and a run, and handed over at the marks; an axe, a mace, two daggers, a shield, a staff and a crossbow the same on six bodies, each draw into the pose the thing is carried or used in and home from it; a weapon that is out keeps its angle and clear of the legs and the trunk in a walk and a run; over a breast pocket, a small pouch on the front of the belt and the bag the hand lies with its knuckles above the mouth and its fingers hooked in, the way out goes up, and the head looks down at a place at the hip, on six bodies; a pouch at the side of the hip and one that takes the hand are gone down into; the canteen, the radio, the flashlight, the keys, the wrench and a flask are taken off the belt by the hand of their side and hung back, on seven bodies: the grip point on the carry point at `take` and `stow`, the thing lying as it hangs, its strap left on the belt, the arm hanging again with the fist closed; what hangs at a hip swings in a walk and more in a run, outward only for what hangs round the belt from the bone, not at all in a clip that is no gait, and a gait is baked again when what hangs there changes |
| `the moments of a clip` | marks are in order, inside the clip, on real bones, and in the baked clip's `userData`; every footfall the played clip shows has a `step` (or a `land`) within a tenth of a second and every `step` has a foot coming down; a `strike` falls within a tenth of a second after the limb is fastest; feet are off the ground between `leap` and `land` and the hips are down at a fall's; `reach` and `release` agree with `hands`; `marksPassed` windows and loops, a mark told in the step that arrives at it and once a round at any fixed rate; `onMark` hears a walk's footfalls and a punch's one blow; the file carries the marks |
| `somewhere to sit` | which clips have a `seat`, and `contacts` for nothing else; the chair's top and back agree with the posed skin to 12 mm and the calves clear its front edge, on six bodies; sole points lie on the soles and hand points on the grips; both grips stay on the wheel's rim round the whole loop; the saddle is under the trunk, between the knees, and bounces as the skin does; clothes change nothing, a child's numbers are smaller, every number is finite; the file's extras carry them |
| `going one way and facing another` (`tests/facing.test.ts`) | the 21 gaits for it say their way and their steps; in each a foot stands where it comes down and the chest and the head stay ahead; `Locomotion` with a `heading`: round the circle every 15° at 3 and 6 m/s and up to 6 m/s to the side a foot that is down moves under 3 cm, the feet come down by turns |
| `getting about` | `Locomotion`: the speed given is the speed asked for through every gait; from a creep to its fastest, in leaps and in a sprint, the steps grow, no joint leaps and a foot that is down slides under 35 cm/s with no planter; a jump of 0.25, 0.6 and 1.2 m, standing and at five speeds, throws the body's weight up by that within 5 cm, is off the ground within half a second, and is told once |
| `gestures over a gait` | which clips are marked and with which part; a clip splits into the arms and head and the rest without losing or copying a track; under a gesture every bone of the gait's is the gait's and every bone of the gesture's the gesture's, to 0.05°; it fades in and out without a jump while the legs match a twin that only walks; a one-shot is gone as it ends; it stays through a change of gait and of body; its marks on the arms are heard; the same on a plain mixer, and the file's extras say which clips are gestures; one with `hold` stays at that moment of its clip long past the clip's length, plays out from there when it is let go, and is gone at once with no fade |
| `a face that moves` | no shapes until `expression` is used, then twenty on the head and nine on the eyes, kept through a rebuild; the chin drops 14–21 mm and nothing above the mouth or behind the ears moves; the lids cover the eyeball and clear it on the way, for every eye shape at every size; nothing of the eye mesh stands proud of its ball and the irises lie on it; a beard rides the jaw and the lips, a moustache lifts with a sneer, a chin strap and a cloth mask ride, steel takes the jaw alone, a hat that stands clear carries nothing, a covered mouth opens 40%; `Expression` blinks, talks, stops and takes values by hand; the file has the targets only when asked, at rest, and each animation's face in its extras |
| `expressions` | every named expression is a mix of shapes a face has, in range, and no two are the same; each has a name of at most 15 lower-case letters and one family, and a glance is somewhere eyes go; a cocked brow, a smirk and a wink move their own side, a face of the other side wears them the other way round, a wink lets go under a blink, eyes go where an expression sends them (not where a point holds them) and come back at times; through the driver the iris stays in front of the white and never proud of the ball, for every way the eyes look with a small iris and without, on three faces, and the lids keep off the ball under every mix of blink, squint and wide |
| `body language` (`tests/bearing.test.ts`) | every expression has a row that names a bearing, and every bearing is used; off until asked, then the head is down with `ashamed`, half as far at half the expression, and the bones are the clip's again four seconds after it is let go; every bearing on either side and ten motions as they run stay within the joint ranges and are numbers; a motion made once ends, and none runs with `moving` off; a head turned by `turnHead` sits on a slump and both come off |
| `the face a clip asks for` | every clip has a track: looks in order, inside the clip (or its rounds), at least 0.05 s apart, none repeating the one before, more than one for every clip but the T-pose, and every expression is used by some clip; a punch sets its face before the `strike`; the baked clip carries the track and a mirrored one looks the other way; the driver wears it as the clip plays, eases into it, blinks where a key says, counts a loop's rounds, and leaves the face alone with `acting` off or an expression held; a file gives the track back and the same driver wears it on the loaded scene |
| `eyes that look` | `lookAt` turns the eyes to a point of the scene (left is +X), lets go of one out of reach and takes it up again well inside; a clip's own look goes before it unless `firm`; left alone the eyes move in small jumps with rests between, mostly near where they looked, and the lids follow them down and up |
| `somebody who is changed` | one maker through a chain of changes (colours, hair, a face, wear, a part's colour), ink and faceted, against a build made anew each time, byte for byte; from one look into another |
| `game build` | one mesh and one texture on budget, glass apart, a smaller budget, atlas and skeleton, the same result every time on every body and at every wear level, changes in place; the four levels and their options; level 0 keeps the full build's mesh, tiles and shine, on every body and at every wear level; a surface drawn twice does not hide itself; with `face` the shapes come through the thinning in a mesh of their own (`game_face`: the same material, the figure's mesh without a shape), at every level, and a build without them is as it was |
| `live changes` | a character changed step by step (parts, condition, colours, face, body, whole configurations) is byte for byte the one a fresh build of the same configuration gives; only the pieces a change touches are drawn again, and the shadows on the ones that stayed are laid again; clothes leave the skeleton and the running clip alone, a body slider re-bakes the clip where it was; what hangs over a skirt and what lies on a bust is drawn again with the part it asked about, and what asked nothing stays; a game build lets go of its textures when it changes |
| `what a game asks of a build` | body, face and shadows have materials of their own on one picture; figures made with `share` have one geometry until the last goes; every vertex is of one channel, `tintGame` gives what a bake in that colour does, `oneSurface` one number for two channels; the toe of a slipper at level 2 has no open edge |
| `the light door` (`tests/play.test.ts`) | what `src/play.ts` imports, and what that imports, leads to no part, prop, bake or clip of the library; a `PlayFigure` and a `Flexoid` of one build have every bone, vertex, shape weight and material the same: as made, posed, with things in the hands and on their way there, with a face on, at another level, through clips kept with the build and the marks they tell, a sword drawn and put away, in every style, with a cane, a slate and a missing hand; a build is shared between the two kinds; one that does not say what it was made from is refused |
| `the style of a character` (`tests/style.test.ts`) | a style by name, number or part, and what a config repairs; proportions as they were at 0.7 and a person's at 0, with the sliders left alone; real tiles in and the very same build back again; a seam follows its cloth's colour; a game build has relief and stuff beside its atlas, also out of a pack, and an inked one has neither; a file has both; the light of a scene |
| `the faceted look` (`tests/facet.test.ts`) | a round form cut to triangles of the size asked for, none facing away, a corner that is to stay still there, and a cut for further off made of the corners of the one before; long strips parted, with bones and shapes for the new corners; sides made even, and no fold left for it; the two numbers a triangle is painted by, the picture of nets it is painted from, and the same paint in three.js and in Vulkan; a person's triangles as long as they are to be on clothes and face, with no line or gloss; folds that begin and end, in the tones of a robe and a cape whose triangles are even, the lining behind its cape, the turns, the knot and the end of a sash, and the long flat sides of a blade, without paint, warm where they are bright; a game build with one corner to a triangle that says its normal and colour, each level under 0.85 of the one before; people by chance; arms, things, packs and files; a face that moves, tones that do not change while it walks, and the inked build back after |
| `a caricature` (`tests/people.test.ts`) | sliders past a person's ends are kept with `caricature` and brought back without, in a build, a config and `validateConfig`; the face holds together at both ends of its wide sliders |
| `worker` | a game build made through `localWorker` is the same character as one built directly, at levels 0 and 1; the bake hands its arrays over and keeps none; the old build and its skeleton stay until the new one is in, changes made together are one build, and changes during a build are one more; a failed build rejects `ready`, the next one works, and an answer for a disposed character is dropped; the face shapes are made there too once `expression` is asked for; a build kept as bytes (`packGame`, from a block that does not lie on four bytes) is the same character with nothing built, its things out, its eyes where the head has them, a draw handing its thing over with no build, and the next change built as always; a build of another body, one given without `game` and bytes that are no build are refused |
| `levels` | a list of options gives one build for each, each the build it would be alone, in one block; a character from it changes level mid-run with a sword in the hand and a face on, and the pose, the clip, the grip and the face shapes are where they were, the sword the new level's; going back shows the very meshes it had, with no texture let go until the character is disposed of; a level that is not at hand is built, and after a change the others are built again when shown; with a worker the level shown stays until the one asked for arrives, one left before it was sent is not built and one left while it was made is kept; clips kept with a build are played from its arrays and equal a bake, through shared clips and a change of colour, until the body or the carry points change |
| `export` | a GLB has one skeleton, skinned meshes and the animations asked for; a game build is one mesh on 72 bones, with a track for a helper bone or a hanging one only where something hangs on it; level 0 goes out with its three textures and the surface numbers, which can be left out; merging, quantizing and the face options do what they say and leave the character as it was; shared clips fit other bodies, also read back from a file; a game file keeps the face shapes (as lists of what moves, equal to the shapes written out in full, with the rest of the file untouched), the grip points and what each clip says of itself; a fitted clip keeps that too, but for where it sits; a character takes its clips from another or from a loaded set (`clipsFrom`), fitted and asked for once, with the other's very tracks above the hips; where it sits, where its sword hangs and the gait that swings the scabbard are its own bakes; what the other has not got is baked; a playing clip goes on through the change, bodies with one skeleton have the same clip, and `clipsFrom(null)` bakes again |
| `what hangs` | dog tags lie on the shirt or the jacket, in the middle, on a slim, a full-breasted and the largest body; in a deep bow a pendant points at the ground; a flask at the belt lies over the thigh of who sits; in eleven clips every hanging bone stays within its reach, takes no leap between keys and comes round in a loop; with a `Cloth` it hangs as baked on a still body, trails, swings on, survives a jump across the scene and is given back; which gesture takes which of them; the optics stand before the eyes |
| `a way round what is solid` | `wayRound` goes straight where nothing is in the way and by the corners where something is, the body's room clear of it and by the short way; a place right up against a solid is still gone to, what is too low or overhead is not in the way; `keepOut` puts a spot out of a box or a post by the short way; from a start right up against something no leg goes further in, into a gap narrower than a body is held it goes round, and a big body goes on along a gap it just fits |
| `flexoids that act` | a `Performer` goes to a place round a table and faces the way asked once there, never in the table; a frame of no time moves no bone of one who watches aside with a hand to the jaw and a bag hanging from the other, nor of one who walks, and a scene paused now and then ends where the one played straight through does; with `facing` it backs off someone and goes aside of them turned to them all the way, on `WalkBack` and a strafe, where the plain walk turns round and back; turns round first where the way lies behind, turns to face another, shuffles a small turn with no clip; two sent through each other go round and both arrive; the look is shared between eyes, head and chest, the eyes making up what the head is off by, and is let go behind; one who walks by is followed; a hand goes to a point and stays, the trunk leaning only where the arm is short, and both are given back; a clip is played out and the stance comes back, one that ends in another stays there, a looping clip is a stance, and one who sits is not moved |
| `an arm that reaches as an arm does` | sent to a hundred places round the body, the hand gets there as an arm does or the reach is refused in the frame it is asked and the hand does not set out: no joint past its range, the elbow neither winged nor in the ribs nor jumping, no hand in the trunk or the head; the trunk bows to what is down, leans in to what is level and does not bow to what is overhead; a hand sent on from one place to another goes from where it is |
| `flexoids that sit, handle things and say when they are done` | `then` is called once for an arrival, a turn and a clip, and not for a command that was overtaken; one walks to a seat, sits on it seat to seat and gets up to where it stood, no foot moving more than 3 cm in a frame; a thing is taken, handed over when both hands are there and put down where asked, each in its turn, the eyes going with the hand; a frame of no time moves nothing on; `closeUp`, `overShoulder` and `twoShot` hold the faces of a tall body and a seated child, the shoulder camera over the shoulder and on its side, and `clearView` moves a camera out of a body |
| `hands that show` | an arm that points is out from the shoulder along the way to the thing, all but straight, the forefinger further along it than the others (or all of them, with an open hand, the thumb on top with the palm in); it follows the thing; behind its own back it is not refused, goes as near that way as an arm does and says `short` once; let go, it hangs. A point of a held thing, named or given, is at the place asked to within 12 mm while the fist is a strap's length from it, and again when the place moves |
| `a flexoid with nothing under it` | off a 4 m edge it falls at no more than 1 g (0.9 s), through `Fall` into `Land`, told as `fell` and `landed 4.0`, and stands; sent over a 1.2 m drop it comes down and goes on to the place, `then` called once, and one whose way ends short of the edge stays up; at a run it leaps 1.6 m from five different run-ups, pushing off within 20 cm of the edge, and 2.6 m at a sprint: no foot goes down into the gap, it is no faster through the air than it ran (within 16%), is thrown up 12 cm and more, and comes down at no more than 1 g; at a walk it steps over a 25 cm crack; a gap too wide for the gait, or any with `leaps` off, it falls into; told to `jump` it does, standing and on its way, and gets there all the same |
| `a shot that holds still` | through a shake of the head and a nod the eyes go 8 cm and more and `head()` not much over half of it; a `closeUp`, a `twoShot` and an `overShoulder` filled again every frame move under a centimetre, and a `closeUp` made anew every frame under 7; a look to the side turns `facing` (a shake did not) and a new shot is from the front of the face, while the one that was on her has come round to 50 degrees short of it; one who walks off is gone with, 3 to 7 cm behind; with nothing kept, a framing is a new shot |
| `several gestures at once` | a phone in one hand, a wave with the other and the head going with the newest; one that wants a taken arm sends that gesture away and leaves the other; letting go by part; a second gesture comes in without the first one's arm or the head jumping |
| `clips asked for one right after the other` | three clips started in one frame leave the body where it was, share the whole of it between them every frame, and all but the last are out when the last is in; one asked for again while it goes out comes back from what it still has |
| `a line said` | `speechOf` makes sounds of a line (brackets unsaid, rests at spaces and stops, a doubled letter once, `sh`, `th`, `oo`, `ee` and their like one sound each); `say` returns the seconds the words take (or the ones given), opens the mouth, rounds it for an o and spreads it for an e, shuts it at a comma, and is at rest when the line is over or broken off |
| `a flexoid that is led` | one made from a packed game build goes where it is led ten times a second, in `Walk` and standing when the places stand, through a body and a table, one place behind, no planted foot sliding, on the last place exactly; `Run` when the places are that far apart; a far place at a stroke; `lead(null)` and `goTo` take it back and `lead` takes over a `goTo`; led backwards and sideways it steps back and aside, turned on the spot its feet step round, and it watches as it goes; led to `seatFront` it sits where it stands, stays seated whatever it is led to, gets up and is led on; with `every = 3` and `planting` off it is where a near one is every frame, posed a third as often (in its first frame, and at a change of clip, whatever its turn), with the same marks in the same order within three frames, the stride within 20 ms, `then` of a one-shot once and within three frames, no foot held, near again at once; a looping clip played is the stance and says nothing unless `loop: false`; a face that is off stays as it was; three of one cast are posed in three different frames |
| `flexoids that act`, `flexoids that sit, handle things and say when they are done` (`tests/perform.test.ts`) | the way round solids; going to a place and facing; the look by eyes, head and chest; a hand on a thing; sitting down and getting up with the feet where they stood; `take`, `give`, `put` each saying when it is done; the camera framings |
| `a cast file` (`tests/castfile.test.ts`) | the page's cast files: a config said back without a build is what a built character says; both shapes of file are read and a bad one says why; a tuned person is written as the least `with` over their preset (an age first, then only the sliders that do not follow it; a `with` written by hand kept as it was) and rebuilds exactly; a file nobody changed is the text that came in, one somebody changed differs in their lines alone; a cast kept between visits comes back with whoever was tuned |
| `things that say how they are handled` | a grip has the pads of the thumb and the fingers on the thing's spots in either hand, the palm to it; a cup is taken with no jump, carried upright standing, walking and sitting down, kept over the lap, and stood on its base where it was told; `Drink` goes with the hand that has it and the straw comes to the lips with the head turned; handed over upright to a grasp of the other's; a hand on a handle closes and opens again; `hold` with `ease`; a chair with `tuck` drawn in, pushed back, and put back by `place` |

The animals have `tests/animals.test.ts` for what they share (the registry, a config, a live change, a file) and seven files that go through one animal after another with `scripts/dev/animal-faults.ts`, a few groups to a file so that they run side by side: `beasts`, `wilds`, `plains`, `jungles`, `waters`, `wings`, `fables`. A new animal is in the file of its group by itself; a new group is given to one of them.

The catalogue tests pick up new parts automatically: registering a part is enough to have it built, on the usual body and an extreme one, and worn out. `tests/wardrobekit.ts` deals the parts and the presets out in short runs, a test each, by turns to the sixteen `wardrobe` files, which hold nothing else; `SHARES` there is how many files there are, and a test says if one is missing.

```bash
npx vitest run -t "every top"
```

```bash
npx vitest run -t "builds worn out"
```

### What to run

After a change, run the tests of what it touched and nothing else:

```bash
npm run test:touched
```

runs the tests of the files that differ from the last commit (`-- main` adds everything the branch has changed since it left main; `-- --list` says what it would run and why, and runs nothing). `AREAS` at the top of `scripts/dev/touched.mjs` says which tests are of which source file: a test file, one `describe` of it, or the tests of a `describe` whose names begin a certain way (a change to `src/parts/hats.ts` builds every hat, pristine and worn out, and no other slot). It lists the tests that are *about* a file, not every test that would notice a change to it. A source file it does not name runs everything, as do the files under every character (`Flexoid.ts`, the rig, the builder, the bare body): a new source file gets a line there. A `describe` or a test that `AREAS` names and that is no longer there stops the run and says so; `npm run test:touched -- --check` goes through all of `AREAS` for that, and lists the source files it has no line for, without running a test.

That is the run while writing. Before a merge into main and before a release it is the whole suite:

```bash
npm test                       # every test that has not passed yet as things are now
npm test -- --list             # which would be run, and nothing else
npm test -- carry =play        # the files with `carry` in their name, and `play` alone
npm test -- --again            # every test, whatever passed before
npm test -- --jobs 12          # so many processes at a time
```

It asks every test, but not one twice of the same program (`scripts/test.ts`). esbuild bundles a test file with what it brings of `src/` into one program; a program that is the same to the letter as one that passed gives the same answer, and that is kept in `.kept/tests` (git leaves it out; to delete it costs one long run). For that to spare anything a program must not hold what its tests have no use for:

- **The wardrobe goes by the files of `src/parts`, the animals by the species.** The tests of the hats are a program with no other list of parts in it than the hats (and what those bring themselves), so a new coat has the coats tested. The presets and what is about the whole wardrobe have all of it.
- **Every test is first asked without the clips and `src/world`**, then what needs more with the clips, then with everything. What was left out is not taken on trust: it throws as soon as anything is asked of it, and a test that came upon it, even one that expected an error, is asked again where it is there. The next run asks it there at once. So a change to a clip runs the tests that use clips.
- **What a test reads from the disk** (`scripts/test/fs.ts` stands in for `node:fs`) is written down and read again before its answer is taken as kept. The two files that start programs or read in other ways, `native` and `shared`, always run.
- A new package, another Node or a change to the runner has everything run again.

A file that takes long is dealt out to several processes test by test, eight at a time, and more only while cores idle: somebody else may be at work on the computer. It says at once what fails, with the lines of the sources, and ends with exit code 1. In the background, as ever, go by that:

```bash
(npm test > /tmp/test.log 2>&1; echo "exit $?" >> /tmp/test.log) &
```

On a PC with 24 cores (2026-12-26):

| What changed | `npm test` | `npm run native` |
|---|---|---|
| nothing | 4 s | 11 s |
| a number in a clip | 1.6 min (35 of 186 programs) | 2.8 min, 43 s of it the build |
| one file of garments | 5 min (102 programs: most tests dress somebody, and have the whole wardrobe in them) | |
| everything anew, eight processes | 9.2 min | 24 min, with other work on the PC |
| everything anew, on a PC with nothing else to do | 6 min | |

`npx vitest run tests/wear.test.ts` runs a file as it stands, nothing kept and nothing left out; `npx vitest run` all of them.

A test has 60 s and wants to be well under them with others beside it: another machine is slower. If a loop outgrows that, deal it out (`it.each`, or the way `tests/wardrobekit.ts` does it) instead of raising the limit. A file is dealt out by its tests, so what two tests share is built by both: a test should not wait for what another one left behind.

Two more checks that are not in the suite because they are slow or need a package:

```bash
npx tsx scripts/dev/stray.ts top
```

measures, for every part alone on three bodies at three wear levels, how far its furthest vertex is from the bare body, and counts non-finite vertices. It catches the buckle that ended up a metre away because a unit vector was used as an offset. Capes, staffs and wide brims are legitimately far out, so read the list with the limit in mind (`npx tsx scripts/dev/stray.ts hat/cap 0.3` for one part and another limit).

```bash
npx tsx scripts/dev/facets.ts --jobs 3
```

dresses some 250 figures of the faceted look so that they wear the whole catalogue between them, and names a part of which nothing is left there, whose mesh is broken, or of which a triangle has no colour; `--sheets dir` writes contact sheets with the same figures, and `--slots ears,aid` keeps to the parts of those slots.

```bash
npx tsx scripts/dev/through.ts parka/cargo Run,Walk,Idle '{"hips":1.3}'
```

measures what of the trousers (or of the skin) comes through a top round the hips, at eight moments of each clip: rays go in at the trunk from all round, and one that meets what is under before the top that covers it is counted, by the side of the body, with the deepest place. A knee lifted in front of the body and the arms are not counted. It is how a jacket's tails were found to let a cheek through behind in a stride, on every body; a test holds the back of two jackets to nothing through (`catalogue`, "keeps the seat of the trousers"). `standoff` in the same file is how far the top stands off what is under it, the least and the most over some heights and angles: a coat that stood off the trousers as a shelf under its belt measured 3 to 8 cm round the hip joints and measures 1 to 3 (`catalogue`, "hangs a coat and a robe"). What is left in front in a run is the thigh lifted at the crease of the hip.

```bash
npx tsx scripts/dev/seen.ts parka/cargo Run,Sprint,Walk '{"hips":1.1}' 1,2,3
```

asks it of a game build, by drawing. The figure goes into a depth buffer from behind and from behind either shoulder at eight moments of each clip, and the pixels are counted that show trousers which stand behind the top's skirt as the figure is built: for the full build, whose figure is what a stride shows under a lifted hem, and for each level beside it, with how far inside its full form the level's skirt stands. A level that shows much more than the full build has its top thinned to somewhere else than its trousers. Judge by this and not by one frame: every small change to the thinning trades one sliver for another in any single picture.

```bash
npm i --no-save gltf-validator
```

```bash
node scripts/dev/validate-glb.cjs exports/Knight.glb
```

runs the Khronos validator over an export. Zero errors and zero warnings is the bar; an `UNUSED_OBJECT` info about `TEXCOORD_0` on glow meshes is expected.

## Export

```bash
npm run export -- Knight
```

writes `exports/Knight.glb`. Also `my-hero.json hero.glb` (a description saved from the page), `--all` (every preset), `--random 42`, and `--groups Basics,Move,Fight` or `--clips Idle,Walk,Run` or `--clips none` to choose the animations. A full character with every clip is 4–7 MB and 60k–120k triangles; `--clips` is what makes it small.

In code it is `exportGLB(flexoid, options)` from `src/export.ts`; in Node, import `flexoid/node` (`src/node.ts`) first.

For games: `--game` or `--lod 0`…`3` exports the game build at that level (`--triangles N`, `--tolerance M`, `--atlas N`, `--few-bones`, `--all-bones` set one thing by hand); `--no-ink-ids` leaves the surface numbers out; `--merge`, `--quantize`, `--face-resolution N` and `--no-face-normal` make any file smaller; `--face` adds the face shapes to any build (`--no-sparse` writes them out for every vertex); `--clips-only` writes the skeleton and clips without a mesh. The README's "For games" section says what each does.

```bash
npx tsx scripts/dev/game-report.ts
```

prints meshes, triangles and file sizes of the full and the game build for four presets (name others, or pass `--lod 0`, `--triangles 5000 --bones few`). The tables in the README come from it. To compare the two by eye, put a full cell and a `"game": true` cell side by side on a contact sheet, at `"dist": 2.4` and at `"dist": 8`, which is how far away a game usually shows people.

A level is judged by what it loses, not by its triangle count. `scripts/dev/lod-grade.ts` writes sheets of every preset from three sides, the full build beside the game build, and counts the pixels that differ strongly between the two:

```bash
npx tsx scripts/dev/lod-grade.ts spec /tmp/g0- '{"lod":0}'
for f in /tmp/g0-*.json; do WAIT=240 node scripts/shot.cjs $f ${f%.json}.png; done
npx tsx scripts/dev/lod-grade.ts score /tmp/g0-
```

It prints the views that differ most, then the median and the worst; the levels' column in the README's table is this. Look at the worst views before believing a number, in both directions: a difference can be the full build's fault (skin poking through cloth in a run, which the game build has cut away), and a small one can still be a whole detail (the Duelist's cuffs went missing at 0.09%). Any change to `src/game/` wants the grade of level 0 and of level 1 run again.

## The page

`demo/preview.html` with `demo/preview/` is the one page over the library: everything it offers can be chosen, seen and taken away there. It is what `npm run dev` opens, what GitHub Pages serves under `/preview/`, and what the Android app shows. It is plain TypeScript with no framework, made for fingers on an upright phone first, and as much for a phone on its side, a mouse, and a handheld with a pad.

**The picture is always there.** The page is two boxes, `#stage` (the canvas and what lies over it) and `#panel`, and the panel is never over the picture. Upright (`data-lay="tall"`) the panel is a sheet under it, with the steps along the bottom edge, under the thumb; its grip makes it shut, half or high (`Fold`). Otherwise (`"wide"`) it is a column at the right that folds down to its rail of steps. The canvas has the size of what is left (`Stage.fit` says how far off the camera has to be for something to fill it, less the `inset` that the signs and the bar of the clip cover).

**Three places** at the top left, each a `View` (`app.ts`) or a few:

- **People** (`people.ts` the turntable, `steps.ts` what there is to choose): *Who* (442 people by world, and *Surprise me*), *Body* (kind, build, proportions, skin, limbs), *Face* (hair, beard, eyes and mouth, features, expression), *Wear* (the outfit, then a tab for every slot), *Move* (clips, a gesture over a gait, things in the hands, the legs at any speed). A slot's page has what is worn at its top, one adjustment open at a time (each colour, how it is made, its shape, its condition), and under it all there is, as pictures. The camera goes to what is changed (`LOOKS`, `AT`), which *Display* can turn off. Two characters are kept, A and B.
- **Animals** (`animals.ts`): the same five steps for an animal: which, shape, coat, wear, move; one can stand beside a person. It is a file of its own that is fetched when the place or the search is first opened.
- **Play**: the World, Duo and the Scenes, below.

At the top right, over whatever is open: **find** (`find.ts`: one field over people, parts, clips, faces, things, animals and what the page can do; the kinds are chips, and what is picked is put on and gone to), **save and load** (`take.ts`: a GLB with all, some or no clips, or the clips alone, at any build; the description as JSON to read, change, paste and keep; a cast) and **display** (the style and the dial between them, the ground behind, the hologram, the build, the resolution, and so on). *Surprise me* and every list keep to one filter (`filter.ts`, *Narrow down*): a world, or an era and a culture apart, fantasy and horror, a walk of life. `past.ts` is undo and redo, one for each character and one for the animal, on what `toJSON()` says.

**A page of the panel is data.** A view's `page(section)` gives a title, a strip of tabs and a list of blocks (`Block` in `ui.ts`: heads, chips, tiles, swatches, ranges, toggles, a field …), made anew whenever something changed (`app.changed()`). `Panel` draws it and builds only what has another form, so a slider that is dragged stays under its finger. The same data is walked by the pad (the cross goes to the nearest thing that way, A takes it, B goes back, L1 and R1 are the steps, Start gives the picture all the room, or in the World takes the pad from the legs and gives it to the panel), and it is what a second screen is told: the same page with `#panel`, over a `BroadcastChannel`, with everything that is a function left out. So a new choice is one more block and works with all of them. A colour is `dye()` (`colour.ts`): swatches, and behind the last of them hue, strength and light as three sliders, since a browser's own colour picker is none for a pad.

**The pictures of the lists** (`demo/preview/pictures/`, some fifty sheets of WebP with `index.json`) are drawn beforehand by the library itself, through `demo/pictures.html`: 442 people, every part, thing, clip and face, every breed and all that animals wear. What has none yet is listed with the first letters of its name. **After adding a part, a clip, a preset, a face, a thing or an animal**, with the dev server running:

```bash
node scripts/pictures.cjs                  # draws the sheets that lack something (--check only says what)
node scripts/pictures.cjs part-hat clip    # these again, after a hat or a clip was changed
```

**Looking at it.** `scripts/dev/page-check.cjs` walks every place, step and tab on five screens at once (an upright phone, a small one, one on its side, a handheld, a desk; light and dark), and says what is wrong: errors, anything wider than the screen, buttons too small for a finger, signs that lie on each other, pictures that are missing. About a minute; it must end in `no faults`.

```bash
node scripts/dev/page-check.cjs /tmp/pages              # a picture of each of some 480 pages, too
node scripts/dev/page-check.cjs --only phone,desk
```

`window.app` is the `App`: `app.show('duo')`, `app.step('wear')`, `app.goTo('animals')`, `app.actor().change((f) => …)`. What is chosen is kept in `localStorage` (`flexoid-preview-2`; the two characters of the page before this one are taken over).

**Cast files.** *Save and load* opens a file of named people (a game's cast); they are then at the top of *Who*, each is put on the stage to be tuned with everything there is, and the file is written back. All of it that is not page is `demo/castfile.ts`, which the tests run in Node and the library knows nothing of: `readCast` (a list `{ people: [{ name, preset, mood, with }] }`, where a person may give a whole `config` in place of a preset, or a map of a name to a config), `castConfig` (the preset with `with` laid over it by `over`: the rule a game's own bake of the file has to share), `writeCast` and `overlayOf`. A person looked at is `now: { preset, mood, config, shown }`, the character's `toJSON()` and what it was when first shown; `castShown` in `take.ts` puts the stage's config there whenever it changes, so no control has to know about casts. Written back, a file nobody changed is the text that came in; in a list with a line a person only the lines of those who changed are written anew, in the file's own style (`inline`); otherwise the whole file is, indented as it was. A changed person is their preset and the least `with` that makes them again: `overlayOf` starts from the `with` they had, lays it over the preset, has a character say the result back (`sayer()`: a `Flexoid` whose `rebuild` is switched off, since what `toJSON()` says is settled before anything is built), and adds what is still other, what stands alone at the top (an age) before the rest, until it is the tuned config exactly. Should it never be, the export says who (`flaws`). People are not added, taken away or renamed here: a game finds them by name. The mood shown is held on the face as an expression that is picked is; a mood that is no expression of this library is kept and marked. The cast and what was tuned are in what the page keeps, so a reload has them.

### Play

The keyboard stands in for a pad: WASD and IJKL are the sticks, the arrows the cross, Space A, Esc B, X, Y, Q and E the shoulders, F and R the stick clicks, Enter Start, M Select. On glass the left thumb walks and there are buttons for the right (`glass()`).

- **World** (`world.ts`, `things.ts`): the figure walks a test ground by the left stick. What stands there says what it does to a body through one small interface (`Thing.floor` for the ground it gives, `Thing.affect` filling an `Effects` with the ground's motion, a push, and blows on the body's probes), and moves by the world's clock alone, so it can be slowed, paused and stepped: a treadmill, a fan, a swinging ball, a post with a low and a high bar, a sliding platform, a turntable, a deck with a ramp and stairs, a crate to push, and pads on the floor that switch them. *Show the forces* draws the body's room, its probes and what moves it.
- **Duo** (`duo.ts`): two figures face to face on one clock, each with its eyes on the other's (`Actor.eyes`), each with its own clip, a delay for the second, the distance between any two bones measured and drawn, and every strike mark answered with whether it landed and by how much it missed. A leads and B responds: A plays one of the clips that bring something about in someone else (`LEADS`), B one of that clip's `RESPONSES`, at the distance and the moment the response is made for. L1 goes to A's next clip and R1 to B's next response. Whatever changes, a clip or anything of either flexoid, the two start again together. With *Hands meet, blows land* on (`meet()`), the clips' own marks say when a hand is on its way to something (`reach` to `release`, a `strike`), and `reachTo` takes the arms the rest of the way: two such hands within reach of each other meet between them, an empty fist goes to the place the response is struck on (or to the arm that keeps it off, or nowhere if the other gets away), and a thing in a hand that lets go while the hands are together changes hands. The arms are given back to their clips (`reachEnd`) before anything is measured in the next frame, since a mixer writes a bone only when its value changes.
- **Scenes** (`scene.ts`, with `cues.ts`, `scenes.ts`, `set.ts` and a file or two for each scene): six short scenes, each played by its own cast in its own set and filmed shot by shot, as the bench for the acting API (`Cast`, `Performer`). None of the files beside it is the library's. `cues.ts` is a cue sheet as a game would write its own (`Show`: a clock, `at(t, run)`, `say(t, who, text)` with the mouth making the words and the line on the screen for as long as they take, `shot(t, { from, at, fov, to, over, lag, shake })` (`shake`: a camera in somebody's hands, wandering that many metres about what it is aimed at, the same at the same moment of every playing) or `shot(t, { frame })` for a framing worked out each frame (`closeUp`, `overShoulder`, `twoShot`), `move(seconds, fn, then)` for a door, `wait(seconds, then)`, `slow(rate, seconds)` for a moment played slowly (the show's own clock, and so the cast, the set and the lines with it), `black` for a cut to black (0 to 1, drawn over the picture by the view), and `seek(t)`, which plays from the top in thirtieths of a second without drawing, so a moment is the same every time). A sheet need not be times from the top: `speak(who, text)` says a line now and returns the seconds it takes, `cut(shot)` cuts now, `hear(fn)` is told what the cast tells (`fell`, `landed`, `leapt`, `took` …) with the name of who, and `said`, `shots` and `short` keep what was said, cut to and fell short, with when, to look a run over. The five newer scenes are written that way: a part is a list of steps a little apart (`part([[0.9, run], …])`), and each part is started by what ends the one before it (a `then`, an arrival, a landing), so a walk that takes longer moves what follows with it. `set.ts` is what a set is (`StageSet`: a root, the solids, a `ground` where the floor has heights, `sky`, `light` and `rim` (how much of the stage's light from the front and from behind there is: a set may change all three as it goes, and the view lights the stage by them every frame), `home()` and `put()` for the things that are handled, `reset()`), and `scenes.ts` the list (`SCENES`: name, title, casting, the names lines are said under, the set, `stage(set)` giving the length, the sheet and how it begins, and an `aspect` for a scene filmed wider than the screen: 2.39 puts black bars over and under the picture, the lines in the lower one, and a shot's `fov` is then that of the picture between them). The scenes: `breakfast.ts` in `flat.ts` (Breakfast: sitting down and getting up, a cup handed over, a case out of a cupboard), `drill.ts` (First morning: a rank, salutes held, a march), `cabin.ts` (Before take-off: an aisle, hands that point, a belt, a mask and a vest), `gorge.ts` (The toll: a coin handed over, a lever, a plank that opens under someone), `roofs.ts` (Last call: a sprint, a leap, three drops, a handset), `station.ts` (The last train: a blow that is ducked and lands on a pillar, a case stood on a lap with both hands on it, got up with, swung and knocked spinning, gloves drawn off finger by finger, a step back with the eyes on someone (`goTo` with `facing`), a palm to a jaw (`reach` with a `turn` that goes with the head), a tackle, lamps that flicker and go out, a train that comes in; one of its cast is there twice, gloved and bare-handed, since a game build is one mesh and nothing is taken off it, and the cut away is where one becomes the other). A scene begins when its cast is built and their faces are painted fine (768 px, one after another, about a second and a half each on a handheld): painted while it plays, all at once as an `Actor` does by itself, a cast of seven starts at ten frames a second. A scene that is left is struck: its actors and its set give back what they had on the graphics card. A plays and pauses, X starts again, L1 and R1 go from shot to shot, left and right on the cross go from scene to scene, Y gives the camera to the sticks; the panel lists the scenes and the shots. On an upright screen the picture stands whole at the top, as a film is shown. `node scripts/dev/scene-shot.cjs out.png "8.8 16.9 35" [cols] [width]` takes the scene at those seconds as one sheet (`SCENE=roofs` before it for another than the first); `16.9@x,y,z>x,y,z>fov` looks at a moment from a camera of one's own (from above, `@0.3,5.5,3.2>0,0.5,-0.6>50`, shows who stands where), `16.9@dex:R:0.05,0.1,0.45:26` looks at one's hand from that far off it (`who:hand[:dx,dy,dz[:fov]]`, the way to see how fingers lie on a thing), and `SCENE_JS` is evaluated with `v` (the view) and `s` (the show) and printed beside each time. `npx tsx scripts/dev/scene-run.ts [name]` plays a whole scene headless (`breakfast` if none is named) and prints when each of the cast changes what it does, and anyone on the way for 8 s on end: after a change to `perform.ts`, everyone still gets where the sheet sends them, in all six. With `--bends` it also lists every joint that leaves its range on the way (`limits.ts`), every hand that was refused (`short`) and every pose that is in range and still not a body's: an elbow that jumps from one side to another, an arm inside the trunk, an elbow winged over its shoulder and hand, a trunk bowed to a thing overhead, bowed double or leant back (of one on its feet: who sits on the ground leans as that has it). After a change to the reach (`reach.ts`, `legs.ts`, the hands in `perform.ts`) every scene has to end `stuck 0 bends 0`, and the moments it names are the ones to look at (`scene-shot.cjs`). With `--pause` the scene is paused every 0.7 s (a frame of no time) and every moment at which that moves a bone or the camera is listed: all six end `moved in a pause 0` but for a hand that had just been sent on (a command told at the end of a frame begins in the next, paused or not). With `--cameras` it lists every shot that does not hold still: how many degrees its aim, and how many centimetres its camera, went to and fro over what a pan or a track from where the shot began to where it ended takes. A shot on someone who stands and talks, nods or shakes the head lists nothing (aimed at their eyes, with a framing made anew every frame, the close-up of a head that shook wandered 4.4 m and now 0); one that goes with somebody who walks, turns round or gets up lists what that takes, and is the one to look at; a shot with `shake` is listed for what it is. A shot is aimed at `faceOf(who)` (`cues.ts`: `Performer.head`), not at the eyes, and the `Show` leaves what a shot follows the room a body sways in before it moves. A set whose solids are big blocks (the rows of seats and the bins of the cabin) is filmed with cameras at fixed places: `closeUp` with `clearView` moves a camera out of what is solid, and in a tight set that is into the next block.

## The build and the app

```bash
npm run build:preview        # dist-preview/: the page, its worker, and version.json (version, time, files with sizes)
```

`android/` is the app round it: one activity with a WebView that serves the page from `https://flexoid.preview/`, out of the build inside the APK or a newer one it has fetched. At every start it asks `BuildConfig.SITE` for `version.json`, and if that build is newer fetches every file into a folder of its own, checks the sizes and only then makes it the current one; with no network it shows what it has. The pad's keys and axes are read natively and handed to the page once a frame (`window.__pad`), because a WebView's own Gamepad API loses a press that goes down and up within a frame and gives the B button to *back*. The shell also tells the page whether there is a second screen, saves its files into Downloads (`FlexoidHost.save`) and opens files for it; an APK from before 0.2 does neither, and is locked to landscape, and the page says so where it matters. A file in `assets/` that the last build already had is not fetched again (its name says what is in it). `.github/workflows/preview.yml` builds the page on every push to `main` that touches `src/` or `demo/` and puts it on GitHub Pages under `/preview/`, which is the address in `SITE`.

```bash
npm run build:preview                      # first: the APK carries dist-preview as its bundled build
cd android && ./gradlew assembleDebug      # JDK 17 and the Android SDK (android/local.properties: sdk.dir=…)
wsl -d Ubuntu -u root -- bash android/build_apk.sh   # the same on Windows, where the SDK is in WSL
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

**Publishing the app.** What is published is `site/`: `flexoid-preview.apk` and its `version.json` (`versionCode`, `versionName`, `apk`, `sha256`), at <https://georgepauna.github.io/Flexoid/flexoid-preview.apk>. After a change in `android/`: raise `versionCode` and `versionName`, commit, `npm run build:preview`, `wsl -d Ubuntu -u root -- bash android/build_apk.sh publish`, commit `site/`, push. A change of the page alone needs none of this.

**The key.** Since 0.3 the app has a permanent key, so a new one installs over the old one. It is never in git; `android/build_apk.sh` says where it looks for it, and signs debug builds with it too. Whoever loses it can publish no update. Android puts one APK over another only if both have the same key, so an app from before 0.3, or a debug build of a machine without the key, has to be taken off first (what it kept goes with it: save the characters before).

On an **emulator** with software graphics (`-gpu swiftshader_indirect`) the sky is a quarter as strong as it should be and the last frame shines through: there a cleared picture with four samples a pixel has one of them cleared. It is the emulator's, on any version of the page, and gone with `app.stage.ink.set({ samples: 0 })`. A screenshot over the WebView's debugging port leaves the 3D picture out altogether; `adb exec-out screencap -p` has it.

With a device on adb, `. scripts/dev/device.sh` gives `dev` (the app shows the page from `npm run dev` on this machine, through `adb reverse`), `shot NAME` (a screenshot and the page's console) and `pad BUTTON…` (a press, as `adb shell input gamepad -d 0 keyevent`; without `-d 0` a second screen takes it). `node scripts/dev/device-eval.mjs '<js>'` runs JavaScript in the app's page (`window.app` is the `App`), over `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`. In a debug build `--es site http://localhost:8765/` on the start intent fetches builds from another place, which is how the update is tried without publishing one. The device's WebView is as old as its system image (Chromium 109 on the handheld this was made on), so the page is built for `chrome109`.

## Traps

- **Stale dev server.** After editing shared files the Vite watcher sometimes keeps serving old modules: errors about missing exports that plainly exist. Restart `npm run dev`.
- **`tsx` scripts outside the repository** fail to resolve `three`. Keep them under `scripts/`.
- **`Vector3.transformDirection` normalises.** Its result is a direction; using it as an offset moves things a whole metre. Scale a copy instead.
- **Fractional powers of negative numbers** give `NaN` silently (`Math.pow(r - 1, 0.6)` when `r` dips under 1). Use `spow` from `src/core/math.ts` or clamp first. The `valid mesh` tests catch the result, not the cause.
- **Left and right.** The character's left is +X, which is the *right* of a front view. `c.sides((side, sgn) => …)` hands you `sgn = +1` for the left.
- **Reference metres, not world metres.** Everything a part draws is in the 1.75 m reference space and is scaled by `rig.K` when the mesh is baked. Do not multiply by `K` in a part.
- **Camera `y` and `dist` in sheet specs are fractions of the character's height**, not metres.
- **Mesh density.** Use `c.n(cols)` and leave `rows` as a density, so `setDetail` works and the tear system can add rows where it cuts.
- **Recolouring must not rebuild.** Colour is a material colour over a shared grey-scale texture; do not bake a colour into geometry or a per-part texture.
