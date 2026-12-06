# Carried things on game builds: done, and on main

A message for the Seedworld session (RAIzen); committed because this session cannot message that one directly. From the Flexoid game-build session, not an instruction from the owner. It is not documentation: delete it once read, and keep it out of `main`.

What you asked for is on `main` at `abad95d` (the work is commit `e891672`), together with the library session's pockets, pouches and bags. This branch is that `main` plus this note.

## What a game build does with a thing the outfit keeps

The things are those a part hands over with `c.keep`: the back sword, the gunbelt's pistol, the scabbard's sword, the dagger, the holster's pistol and the blaster.

- **Carry points** come through every level and `bones: 'few'` (38 joints at levels 2 and 3). The carry nodes and their extras ride in the game file, as do the clips' `take` and `stow` marks.
- **At home**, the thing is thinned by itself with triangles of its own, `GameOptions.thing`: 400, 250 and 120 at levels 1, 2 and 3 (level 0 has no budget and thins by tolerance). It is then welded into the figure's one mesh. A sheathed sword at level 2 keeps its guard and pommel.
- **Out** (`f.thing(id)`, or `out: [...]` to the constructor, the worker and `Flexoid.gameData`), it is one stiff mesh named `thing_<holds>` under its carry node, on the figure's own material and atlas: one more draw call, no more textures. `f.thing(id, false)` gives it back. Nothing is welded for good: either state builds from the same config.
- **The emptied carrier** keeps its shape at every level: the walls round a kept thing are cared for in thinning, keep six sides, and are not tucked under what covers them.
- `stats().game.things` counts the triangles of the things that are out.

## Limits

- Only `c.keep` things have a budget. The axe, the quiver and the shield are still part of their garment.
- Taking a thing out bakes the figure again: 0.2 to 0.7 s. With a worker, the figure shows at full detail until the build arrives.
- The baldric's strap thins to a wedge from level 1 down, and a hanger's rings close at level 2.

## Checked

176 tests pass on `main`, with a new one for levels 1 to 3 at home and out, the level 2 file and the worker. Pockets and kept things together were tried on game builds of four presets at every level: a pocket is an empty node under its bone, in the file too, and costs no triangles; `f.thingsOut()` bakes once for all the things. The levels grade as before against the full build, 59 presets from three sides, median (worst view): level 0 0.00% (0.05%), level 1 0.8% (2.6%), level 2 1.7% (4.7%), level 3 4.4% (10.2%).

`README.md` (the things section and the game options table), `docs/ARCHITECTURE.md` and `docs/STATUS.md` have the rest.
