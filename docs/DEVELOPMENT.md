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

Use `PORT=5181 node scripts/shot.cjs …` for a server on another port. Console errors and warnings of the page are printed; `TIMEOUT` means the page never finished (usually an exception while building a character: read the errors above it). Two lines are normal with the software renderer and can be ignored: a `PCFSoftShadowMap has been removed` warning and a `GPU stall due to ReadPixels` driver message.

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
| `detail` | overrides the config's detail | – |
| `game` | `true` or a `GameOptions` object: the game build instead of the full one | – |
| `worker` | with `game`: have it built in a real worker (`src/worker.ts`), as a page that must not stall would | – |
| `glb` | `true` or an `ExportOptions` object: the character exported and read back with three's `GLTFLoader`, as a game gets it | – |

Keep cells at least 400 × 640 so details survive, and do close-ups of small things (a watch, a buckle, a face).

`scripts/dev/sheet-spec.py` writes the usual review spec: one slot, a list of parts, a cell per wear level and per angle.

```bash
python3 scripts/dev/sheet-spec.py /tmp/tops.json top jacket,coat,hoodie --conds pristine,ragged,torn --yaw 25,200
```

`--base '{"hair":"short","bottom":"jeans"}'` sets what else is worn, `--bodyj '{"bust":0.6}'` the body, `--dist`, `--y`, `--anim`, `--cols`, `--w`, `--h` the rest. Run it without arguments for the full help.

`scripts/dev/random-sheet.ts` writes a sheet of random characters, one row per theme, which is the quickest way to see how the catalogue mixes:

```bash
npx tsx scripts/dev/random-sheet.ts /tmp/random.json 11,23,37,58
```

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
| `catalogue` | every slot has parts; **`every <slot> builds a valid mesh on every body`** (all parts of the slot on four bodies – default, every slider at its minimum, every slider at its maximum, and a big-headed short one: finite positions and normals, no degenerate triangles, valid weights); low and high detail |
| `condition` | pristine → torn fades colour, opens cloth and shows skin; per-piece condition; armour and skirts keep what they must; **`every <slot> builds worn out`** |
| `configuration` | presets round-trip through JSON (one test per world); every preset is filed under one world; themed random characters only use their theme; presets only name parts that exist; random characters are repeatable |
| `animation` | every clip bakes with finite, loopable keys on every body; clips are filed in groups; `speed`/`heading`/`turn`/`ends` are sane; key thinning stays within tolerance; hands reach their targets; feet stay on the floor |
| `game build` | one mesh and one texture on budget, glass apart, a smaller budget, atlas and skeleton, the same result every time on every body and at every wear level, changes in place; the four levels and their options; level 0 keeps the full build's mesh, tiles and shine, on every body and at every wear level; a surface drawn twice does not hide itself |
| `live changes` | a character changed step by step (parts, condition, colours, face, body, whole configurations) is byte for byte the one a fresh build of the same configuration gives; only the pieces a change touches are drawn again, and the shadows on the ones that stayed are laid again; clothes leave the skeleton and the running clip alone, a body slider re-bakes the clip where it was; a game build lets go of its textures when it changes |
| `worker` | a game build made through `localWorker` is the same character as one built directly, at levels 0 and 1; the bake hands its arrays over and keeps none; the old build and its skeleton stay until the new one is in, changes made together are one build, and changes during a build are one more; a failed build rejects `ready`, the next one works, and an answer for a disposed character is dropped |
| `export` | a GLB has one skeleton, skinned meshes and the animations asked for; a game build is one mesh on 38 bones; level 0 goes out with its three textures and the surface numbers, which can be left out; merging, quantizing and the face options do what they say and leave the character as it was; shared clips fit other bodies, also read back from a file |

The catalogue tests pick up new parts automatically: registering a part is enough to have it built on every body.

```bash
npx vitest run -t "every top"
```

```bash
npx vitest run -t "builds worn out"
```

The whole suite takes **9–10 minutes** on a small machine. Run it in the background and read the log, rather than waiting on it in a terminal with a short timeout:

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

For games: `--game` or `--lod 0`…`3` exports the game build at that level (`--triangles N`, `--tolerance M`, `--atlas N`, `--few-bones`, `--all-bones` set one thing by hand); `--no-ink-ids` leaves the surface numbers out; `--merge`, `--quantize`, `--face N` and `--no-face-normal` make any file smaller; `--clips-only` writes the skeleton and clips without a mesh. The README's "For games" section says what each does.

```bash
npx tsx scripts/dev/game-report.ts
```

prints meshes, triangles and file sizes of the full and the game build for four presets (name others, or pass `--lod 0`, `--triangles 5000 --bones few`). The tables in the README come from it. To compare the two by eye, put a full cell and a `"game": true` cell side by side on a contact sheet, at `"dist": 2.4` and at `"dist": 8`, which is how far away a game usually shows people.

A level is judged by what it loses, not by its triangle count. `scripts/dev/lod-grade.ts` writes sheets of every preset from three sides, the full build beside the game build, and counts the pixels that differ strongly between the two:

```bash
npx tsx scripts/dev/lod-grade.ts spec /tmp/g0- '{"lod":0}'
for f in /tmp/g0-*.json; do node scripts/shot.cjs $f ${f%.json}.png; done
npx tsx scripts/dev/lod-grade.ts score /tmp/g0-
```

It prints the views that differ most, then the median and the worst; the levels' column in the README's table is this. Look at the worst views before believing a number, in both directions: a difference can be the full build's fault (skin poking through cloth in a run, which the game build has cut away), and a small one can still be a whole detail (the Duelist's cuffs went missing at 0.09%). Any change to `src/game/` wants the grade of level 0 and of level 1 run again.

## The Workshop

`demo/main.ts` is a plain TypeScript page with no framework: a panel with the tabs Body, Head, Outfit, Extras and Gear (the last three with the wardrobe theme filter), presets grouped by world, Random and colourway buttons, the animation player sorted by clip group, the ink toggle, the *Build* row, and saving, loading and exporting a character.

The character edited is always the full build (`window.flexoid`). *Build* shows it as a game build instead: a second `Flexoid` with `{ game: { lod }, worker }` (`window.flexoidGame()`), which gets the full one's configuration whenever it differs (checked every frame, so no control has to know about it) and takes its place on the turntable once its first build is in. The worker is `src/worker.ts`; where the page may not start one (the worker's `error` event), `localWorker()` stands in. Download then writes the build shown. State is kept in `localStorage` where there is one. `demo/sheet.ts` is the contact-sheet page.

`npm run build:demo` writes it to `dist-demo/` as an `index.html` and three hashed assets with relative paths (script, styles and the worker's script, which is the library once more), so the folder can be served from anywhere.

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
