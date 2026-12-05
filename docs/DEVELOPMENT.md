# Working on Flexoid

The day-to-day: commands, how to look at what you changed, tests, export, and the traps.

## Setup

```bash
npm ci
```

A current Node (developed on 22). The only runtime dependency is `three` (a peer dependency); everything else is build and test tooling. Rendering contact sheets and screenshots needs Playwright with Chromium, which is not a dependency of the project: use the one your environment provides, or `npm i --no-save playwright` and `npx playwright install chromium`.

| Command | Does |
|---|---|
| `npm run dev` | Vite dev server over `demo/`: the Workshop at `/`, the contact-sheet page at `/sheet.html` |
| `npm run typecheck` | `tsc --noEmit` over `src`, `demo`, `scripts`, `tests` |
| `npm test` | the whole vitest suite (slow, see below) |
| `npm run build` | the library into `dist/` (ES module + type declarations) |
| `npm run build:demo` | the Workshop as static files in `dist-demo/` |
| `npm run export -- …` | a GLB from the command line (`scripts/export.ts`) |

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

Use `PORT=5181 node scripts/shot.cjs …` for a server on another port. Console errors and warnings of the page are printed; `TIMEOUT` means the page never finished (usually an exception while building a character: read the errors above it); a `page.goto: Timeout` before anything else means the sheet took more than 30 s to build: split it. Two lines are normal with the software renderer and can be ignored: a `PCFSoftShadowMap has been removed` warning and a `GPU stall due to ReadPixels` driver message.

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
| `yaw` | degrees around the character: 0 front, 90 the character's left side, 180 back | 20 |
| `pitch` | degrees the camera looks down from | 8 |
| `dist` | camera distance **in character heights** (2.0–2.4 whole figure, 0.6–1.0 a close-up) | 2.4 |
| `y` | height the camera looks at, **as a fraction of the character's height** (0.9 head, 0.5 middle, 0.12 boots) | 0.52 |
| `label` | text in the cell's corner | – |
| `wire` | `true` draws wireframe | – |
| `hold` | test props in the hands, by name from `demo/props.ts`: `{ "R": "hammer", "L": "bow" }`; `"fingers": false` leaves the hands to the clip | – |
| `glb` | `true` shows the character the way a game gets it: exported to GLB, loaded back with `GLTFLoader` and played with a plain mixer | – |
| `over`, `overTime` | a gesture laid over `anim` (its arms and head, as `CLIP_INFO` says), and the seconds into it; with `glb`, through `Gestures` on the loaded file's own mixer | – |
| `clutter` | `true` puts what a game puts round its people into the cell (`clutter` in `demo/props.ts`: a blob shadow, a decal, a beam, glass, a leaf card, a label, sparks, a wire, a crate, a wall, instanced posts) to see what the ink pass makes of it; `"marked"` is the same with the wall under `noInk` | – |
| `seat` | `true` with a clip that sits: draws a plain chair, wheel, mount and foot pads from the clip's contacts (`furniture` in `demo/props.ts`), from the file's own extras when `glb` is set | – |
| `head` | aims at the face wherever the pose has put the head, from this many head heights away (2.6 fills the cell with the head), in place of `y` and `dist`: for children, elders and clips that move the head | – |
| `face` | the face shapes, each 0 to 1: `{ "mouth": 1, "eyes": 0.5 }` (with `glb`, written into the file and driven by `Expression` on the loaded scene) | – |
| `paint` | `true` or `PaintHold`'s options: the figure's materials are held against the light; `false` where the sheet's own `paint` is not wanted | the sheet's |

Beside `cols`, `w`, `h`, `bg` and `cells` a spec may set a game's light in place of the Workshop's, for every cell:

| Spec field | Meaning | Default |
|---|---|---|
| `tone`, `exposure` | `"aces"` for ACES Filmic tone mapping, and the exposure | Neutral, 1 |
| `key`, `keyPos` | the lamp's intensity and where it stands (it casts the shadows) | 1.15, `[3.5, 4.2, 2.5]` |
| `env` | the strength of the room all round | 1.05 |
| `ink` | `InkRenderer`'s options, or `false` for a plain `renderer.render` | on |
| `paint` | as the cell field, for every cell that does not say | – |

A hard sun at noon is about `"tone": "aces", "key": 7, "env": 0.8, "keyPos": [3, 6, 2.5]`, a low one with little sky `"key": 4, "env": 0.35`, dusk `"key": 0.5, "env": 0.12, "keyPos": [5, 1.5, 2.5]`. A sheet with a row of figures as they are and a row with `"paint": true` shows what `PaintHold` does there; a file loaded with `glb` casts no shadow, as in a game that has not set `castShadow`.

Keep cells at least 400 × 640 so details survive, and do close-ups of small things (a watch, a buckle, a face).

`scripts/dev/sheet-spec.py` writes the usual review spec: one slot, a list of parts, a cell per wear level and per angle.

```bash
python3 scripts/dev/sheet-spec.py /tmp/tops.json top jacket,coat,hoodie --conds pristine,ragged,torn --yaw 25,200
```

`--base '{"hair":"short","bottom":"jeans"}'` sets what else is worn, `--bodyj '{"bust":0.6}'` the body, `--dist`, `--y`, `--anim`, `--cols`, `--w`, `--h` the rest. Run it without arguments for the full help.

`scripts/dev/catalogue.ts` prints the catalogue as a tool would get it (`npx tsx scripts/dev/catalogue.ts scifi text`, or `json`, or `schema`).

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

`scripts/dev/marks.ts` prints what the feet and hands of every clip do, or of the clips named with a table over time, for writing and checking the `marks` in `CLIP_INFO` (see `docs/ANIMATION.md`).

`scripts/dev/seats.ts` prints the seat contacts of `Sit`, `SitGround`, `Drive` and `Ride` for a preset or a config (`npx tsx scripts/dev/seats.ts Farmer`).

`scripts/dev/digest.ts` prints a hash of the geometry of every preset, of a set of random characters and of the bone tracks of every clip. Run it before and after a change to shared code (`npx tsx scripts/dev/digest.ts > before.txt`): presets and clips that should not have changed must hash the same. Random characters change whenever a part is added or filed under another world.

### The Workshop itself

`scripts/dev/workshop-shot.cjs` screenshots the customizer (UI and all), optionally after running some JavaScript in the page. The page exposes the live character as `window.flexoid`.

```bash
node scripts/dev/workshop-shot.cjs /tmp/workshop.png 1380 900 dark
```

### What to check on a sheet

- front three-quarter, side and back; on a big male body (`Bruiser`), a female body (`Athlete`) and a small one (`"body": {"height": 1.5, "shoulders": 0.85}`)
- `Idle`, `TPose` (T-pose shows the armpits and the true shape) and an action clip (`Run`, `Crouch`, `Sit`, `Punch`)
- `pristine`, `ragged` and `torn`
- over and under what it must coexist with: hats on several hair styles, gear over a coat and on bare skin, back items with a cape, gloves with long sleeves, boots with wide trousers
- holes, z-fighting (shimmering patches), skin poking through, floating bits, inside-out faces (dark, unlit), parts on the wrong side, stretched or collapsed shapes at the shoulder, elbow, hip and knee

## Tests

`tests/flexoid.test.ts`, vitest, Node environment (`src/node.ts` supplies the browser bits). Each test has 60 seconds (`vitest.config.ts`).

| Group | Checks |
|---|---|
| `look` | painted shading is baked into vertex colours; face painting coarse then fine; gear sits outside what is under it; mending patches; clothes share the shoulder weights with the arm |
| `ink in a game scene` | what the ink pass makes of an object by its material and kind, and of what `userData` says; every mesh of a figure is inked, its glass too, and in a file the lens is still on a skinned node; `noInk` on a group covers what is in it and hidden things are not listed |
| `paint under a game's light` | a character's materials are untouched until they are handed to a `PaintHold`, held once, let go when it is rebuilt and given back as they were; the lines go into three's standard shader where the test expects and a shader it does not know is left alone; the uniforms follow the fields and the renderer's tone mapping; the light is pulled towards the level from both sides; three's ACES, with the numbers read out of three's own shader, gives back what `unAces` was asked for; an exported file is the same with and without |
| `catalogue` | every slot has parts; **`every <slot> builds a valid mesh on every body`** (all parts of the slot on four bodies – default, every slider at its minimum, every slider at its maximum, and a big-headed short one: finite positions and normals, no degenerate triangles, valid weights); low and high detail |
| `condition` | pristine → torn fades colour, opens cloth and shows skin; per-piece condition; armour and skirts keep what they must; **`every <slot> builds worn out`** |
| `configuration` | presets round-trip through JSON (one test per world); every preset is filed under one world; themed random characters only use their theme; presets only name parts that exist; random characters are repeatable |
| `people` | no age, build or frame is the hero it always was; the four words move the slider defaults and explicit values win; a kind of face moves the face sliders alone, stays in range on anybody and changes the head's outline, a child's face is round, the new face sliders leave the head as it was at their defaults and each moves it, and both ends of every face slider at once still build; random people and the presets have faces of their own, and a seed keeps its clothes whatever face it is given; a bust is two forms on the torso's own surface, apart on bare skin and spanned by cloth by as much as the top's tags say, with the pull lines drawn on cloth that lies close, and a flat chest has none; a `light` face carries hardly more ink than one with no lines, and lashes are plain unless asked for, full on the feminine frame, on a random character with a bust and on every preset with one; every age × build × frame builds dressed; an elder is grey, lined and bent in every clip but the T-pose; the everyday presets are dressed from their own world; `randomConfig` with a walk of life is repeatable, theme-pure, suited to the walk, clash-free and unarmed where it should be, and a crowd of them covers every skin tone, age and everyday build |
| `catalogue as data` | every part has its sentence and valid walks of life; `describeCatalogue` is plain JSON limited to its theme; `configSchema` has nothing a strict response format refuses; an answer that fits the schema builds once validated; `validateConfig` repairs, reports and is idempotent; clashes; presets pass untouched |
| `animation` | every clip bakes with finite, loopable keys on every body; clips are filed in groups; `speed`/`heading`/`turn`/`ends` are sane; key thinning stays within tolerance; hands reach their targets; feet stay on the floor |
| `things in hands` | a grip point in each fist, mirrored, facing the documented way on every body; `hold` closes the fingers whatever plays and `release` gives them back; `CLIP_INFO.hands` is sane; the clips drawn for a tool turn the grip (and nothing but the grip) so that a pick, a blade, a pistol, a long gun and a cup point where they should; the file carries the grip nodes, the closed hand and the tool tracks |
| `the moments of a clip` | marks are in order, inside the clip, on real bones, and in the baked clip's `userData`; every footfall the played clip shows has a `step` (or a `land`) within a tenth of a second and every `step` has a foot coming down; a `strike` falls within a tenth of a second after the limb is fastest; feet are off the ground between `leap` and `land` and the hips are down at a fall's; `reach` and `release` agree with `hands`; `marksPassed` windows and loops; `onMark` hears a walk's footfalls and a punch's one blow; the file carries the marks |
| `somewhere to sit` | which clips have a `seat`, and `contacts` for nothing else; the chair's top and back agree with the posed skin to 12 mm and the calves clear its front edge, on six bodies; sole points lie on the soles and hand points on the grips; both grips stay on the wheel's rim round the whole loop; the saddle is under the trunk, between the knees, and bounces as the skin does; clothes change nothing, a child's numbers are smaller, every number is finite; the file's extras carry them |
| `gestures over a gait` | which clips are marked and with which part; a clip splits into the arms and head and the rest without losing or copying a track; under a gesture every bone of the gait's is the gait's and every bone of the gesture's the gesture's, to 0.05°; it fades in and out without a jump while the legs match a twin that only walks; a one-shot is gone as it ends; it stays through a change of gait and of body; its marks on the arms are heard; the same on a plain mixer, and the file's extras say which clips are gestures |
| `a face that moves` | no shapes until `expression` is used, then two on the head, kept through a rebuild; the mouth opens 7–11 mm and nothing above it or behind the ears moves; the lids cover the eyeball and clear it on the way, for every eye shape at every size; a beard, a chin strap and a cloth mask ride the jaw, a hat that stands clear carries nothing, a covered mouth opens 40%; `Expression` blinks, talks, stops and takes values by hand; the file has the targets only when asked, at rest, and no clip drives them |
| `export` | a GLB has one skeleton, skinned meshes and the animations asked for |

The catalogue tests pick up new parts automatically: registering a part is enough to have it built on every body.

```bash
npx vitest run -t "every top"
```

```bash
npx vitest run -t "builds worn out"
```

The whole suite takes **about 12 minutes** on a small machine. Run it in the background and read the log, rather than waiting on it in a terminal with a short timeout:

```bash
npx vitest run > /tmp/vitest.log 2>&1 &
```

If a test that loops over the whole catalogue starts timing out after parts are added, split it (the preset round-trip is split per world for that reason) instead of raising the limit.

Two more checks that are not in the suite because they are slow or need a package:

```bash
npx tsx scripts/dev/stray.ts top
```

measures, for every part alone on three bodies at three wear levels, how far its furthest vertex is from the bare body, and counts non-finite vertices. It catches the buckle that ended up a metre away because a unit vector was used as an offset. Capes, staffs and wide brims are legitimately far out, so read the list with the limit in mind (`npx tsx scripts/dev/stray.ts hat/cap 0.3` for one part and another limit).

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

writes `exports/Knight.glb`. Also `my-hero.json hero.glb` (a config saved from the Workshop), `--all` (every preset), `--random 42`, and `--groups Basics,Move,Fight` or `--clips Idle,Walk,Run` or `--clips none` to choose the animations. A full character with every clip is 4–7 MB and 60k–120k triangles; `--clips` is what makes it small.

In code it is `exportGLB(flexoid, options)` from `src/export.ts`; in Node, import `flexoid/node` (`src/node.ts`) first.

## The Workshop

`demo/main.ts` is a plain TypeScript page with no framework: a panel with the tabs Body, Head, Outfit, Extras and Gear (the last three with the wardrobe theme filter), presets grouped by world, Random and colourway buttons, the animation player sorted by clip group, the ink toggle, and saving, loading and exporting a character. State is kept in `localStorage` where there is one. `demo/sheet.ts` is the contact-sheet page.

`npm run build:demo` writes it to `dist-demo/` as an `index.html` and two hashed assets with relative paths, so the folder can be served from anywhere.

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
