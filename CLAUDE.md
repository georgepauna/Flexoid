# Flexoid – notes for coding sessions

Flexoid is a procedural, rigged, animated humanoid in TypeScript + three.js. There are no art assets: the body, every garment and every animation is code. `README.md` is the user-facing manual; the notes under `docs/` are for whoever changes the code.

| Read | For |
|---|---|
| `docs/ARCHITECTURE.md` | how a character is built, from sliders to skinned meshes; module map |
| `docs/PARTS.md` | writing clothes and accessories: conventions, layering, tags, helpers, checklist |
| `docs/WEAR.md` | wear levels: fading, grime, tearing, and how a part cooperates |
| `docs/INTERACTION.md` | the character in the world: contacts, planted feet, stairs, ladders, ledges, carrying, and what is designed for blows and crowds |
| `docs/ANIMATION.md` | the pose language, how a body with weight moves, adding a clip, baking, the cape |
| `docs/DEVELOPMENT.md` | commands, looking at renders, tests, export, the page (`demo/preview/`) and its app |
| `docs/NATIVE.md` | the library in C++ for games without JavaScript: written by hand beside `src/`, file for file (`native/src`), and how the two are kept the same; what a C++ game is given (`native/include/flexoid.h`); the Vulkan renderer (`native/vulkan`) |
| `docs/ANIMALS.md` | animals (`src/animals/`, the door `flexoid/animals`): writing a species, its coat, its clips and what it wears |
| `docs/STATUS.md` | what exists, known weak spots, ideas not built |

## Commands

```bash
npm ci
npm run dev -- --port 5173 --strictPort   # the page at /preview.html, contact sheets at /sheet.html
npm run typecheck                          # must stay clean
npm run test:touched                       # the tests of what has changed since the last commit
npx vitest run -t "every top"              # one test by name; `npx vitest run tests/wear.test.ts` one file
npm run export -- Knight out.glb           # GLB from a preset or a saved config
npm run native                             # the library in C++, built and held to what Node makes of src/
node native/vulkan/shaders.mjs             # after any change to native/vulkan/glsl (needs glslc)
npm run build:preview                      # the page (demo/preview, /preview.html in dev) in dist-preview/; android/ wraps it
```

## Things that will save you time

- **Look at what you make.** Geometry bugs do not show in tests. Start the dev server, render a contact sheet with `scripts/shot.cjs` (spec format in `docs/DEVELOPMENT.md`; `scripts/dev/sheet-spec.py` writes specs), open the PNG and fix what you see: front, side and back, a big, a small and a female body, `Idle`, `TPose` and one action clip, and at `ragged` and `torn` as well as `pristine`.
- **Test what you touched: `npm run test:touched`** runs the tests of the files changed since the last commit and nothing else, down to one `describe` or one slot of parts (`-- --list` says which and why). `AREAS` in `scripts/dev/touched.mjs` says which tests are of which file; a new source file gets a line there. That is the run for a commit. The whole suite takes about 6 minutes on 24 cores (fifty-five files run side by side; each test has 60 s): run it in the background into a log, one run at a time, before a merge into main or a release, and go by its exit code. The suite samples on purpose (every part on the usual body and one extreme, not on all of them): keep a new test to what it needs to build.
- **`tsx` scripts must live inside the repository** (they import `three` from its `node_modules`). Scripts that build a character in Node start with `import '../../src/node'` (canvas and FileReader shims).
- **If the dev server serves stale code** (errors about missing exports after an edit), restart it; the file watcher goes stale now and then.
- Coordinates: +Y up, the character faces +Z, the character's **left is +X**. Lengths are reference metres for a 1.75 m figure; the rig's `K` scales them to the character.
- **Every clip says what it brings about in a second flexoid** (`RESPONSES` in `src/anim/respond.ts`, an empty list if nothing; the type checker insists). A new clip gets its entry, and the response clips it needs that do not exist yet get made or named there. A character is a *flexoid*.
- **Every clip says what its face does while it plays** (`FACES` in `src/anim/face.ts`; the type checker insists here too): rows of named expressions (`EXPRESSIONS` in `src/expression.ts`) at the clip's own moments, with where the eyes go. A face changes as the clip goes and leads the body; one look held is a mask. `npx tsx scripts/dev/faces.ts out.json MyClip` writes the sheet to look at it on (`docs/ANIMATION.md`, "The face of a clip").
- **An expression is a name a story asks for** (`EXPRESSIONS`, 165 in eleven families). A new one gets a name of at most 15 lower-case letters, a mix no other has, written for the left where it is one-sided, its row in `BODY_LANGUAGE` (`src/bearing.ts`; the type checker insists) and, where the eyes should go somewhere, in `GLANCES`; and it is looked at: `npx tsx scripts/dev/expressions.ts out.json myname --preset Knight --yaw 20`, and again with `--body`. A new head shape goes at the end of `HEAD_SHAPES`: games that drive the face in their own code count on the order (`docs/ARCHITECTURE.md`, "A face driven by other code").
- **Every clip moves as a body with weight does** (`docs/ANIMATION.md`, "A body with weight"): nothing falls faster than 1 g, a leap is as high as its time in the air allows (`flight`, `rise`), the weight is over the feet where the figure stands and goes onto the other foot before one lifts, a move starts in the hips and arrives in the hand (`late`), and nothing stops dead (`settle`). Exaggerate pose and timing, never the physics. `npx tsx scripts/dev/body.ts MyClip` must print no fault under a new or changed clip, and it must be looked at on a strip from the side and the front (`scripts/dev/strip.ts` writes the sheet spec).
- **Clips side by side, quickly:** `node scripts/reel.cjs outdir Limp,Sneak --yaw 80` (6 clips in 15 s, `all` for the library; the dev server must run, `PORT=` for another port). The body behind a clip's arms is laid under it as it is baked (`src/anim/bodily.ts`, `body: 0` turns it off); a clip somebody waits in is written with `src/anim/living.ts`, not with sines.
- **Hands and arms do not go through each other or the chest.** The solver makes room (`apart` in `src/anim/pose.ts`), but a pose that asks two hands to one place still looks wrong: `npx tsx scripts/dev/hands.ts MyClip` should show under about 2 cm, and the hands are looked at close up (a sheet cell with `"z": 0.36` aims at hands held out in front).
- **No joint bends further than a body's does** (`docs/ANIMATION.md`, "A body that bends as a body does"; the ranges are in `src/anim/limits.ts`). The solver holds every clip to them, so `npx tsx scripts/dev/limits.ts MyClip` must print `within`; run it with `--asked` as well, and where that shows a foot on the ground or a hand on a thing held back by more than a few degrees, pose it again instead of leaving it to the solver.
- **Animals are looked at and measured by their own two tools**: `node scripts/animals.cjs out.png --species dog` (`--breeds`, `--clips`, `--wear`; the dev server must run) and `npx tsx scripts/dev/animal-check.ts dog`, which must end in `no faults`. After adding one: `src/animals/species/index.ts`, then `npx tsx scripts/dev/animals-table.ts` for the README.
- **The page shows a picture of everything there is to choose**, drawn beforehand: after adding or changing a part, a clip, a preset, a face, a thing or an animal run `node scripts/pictures.cjs` (dev server running; `--check` says what lacks one). After a change to the page itself, `node scripts/dev/page-check.cjs` must end in `no faults` (`docs/DEVELOPMENT.md`, "The page").
- Parts react to each other through **tags**, never through ids (`c.has('top', 'thicksleeves')`). A new garment that should be treated like a jacket only needs the tag.
- One mesh per colour channel, named `<slot>_<channel>`. Every channel is user-recolourable.
- **`native/src` is the same library in C++, by hand, file for file**: a change to a rule in `src/` is made in both, in one commit, and `npm run native` is run (`-- parts clips` for those areas alone). Read `native/src/WRITING.md` before writing there; no script turns the one into the other. A new file that registers something goes into `native/src/leaves.txt` (`npx tsx native/order.ts --write`). `native/js`, `native/src/kept.h` and `native/vulkan/flex` are shared with Flexitect: never change them here alone.
- Code style: compact, a short comment where the *why* is not obvious, no banners. Helpers in part files are exported so the next part can reuse them.

## Style and originality

The look is a hand-inked comic style: chunky readable shapes, panels, straps, visible seams, exaggerated proportions and poses, flat lighting with inked textures and an outline pass. Smooth featureless "balloon" surfaces are the thing to avoid. Beside the dial of styles stands `faceted` (`src/facet`): the same people cut into big flat triangles. Nothing is modelled for it, so look at a new part in it too (`"style": "faceted"` in a sheet cell).

Every design is an original, generic archetype (a space suit, a gambeson, a parka, a wasteland raider). Do not recreate a specific existing character, costume, logo or brand, whatever the reference that set the style.

## Housekeeping

- No licence has been chosen for this project; do not add one unasked.
- Keep the parts table and the counts in `README.md` true when parts are added (`python3 scripts/dev/parts-table.py`).
- **Finished work ships without asking** (the owner's standing wish, 2026-12-22): once the whole suite has passed, commit, push to `main` and see that the page on GitHub Pages, and with it the preview app, gets the build. That is the only page there is (the owner's word, 2026-12-26).
- The preview app fetches its page from GitHub Pages, which the `preview` workflow fills on a push to `main`; its APK is `site/flexoid-preview.apk`, which the same workflow publishes; it is built by hand, with `android/build_apk.sh publish`, only when `android/` changes (`docs/DEVELOPMENT.md`).
