# For Flexoid from a first-person shooter: what is there, and how to take it

A first-person shooter asked for five things. This page says for each what was built, in which commit, how to call it, what it costs, what was looked at and what is weak. The newest state is on the branch `first-person-kit`.

| | Piece | State |
|---|---|---|
| 1 | First-person arms | done |
| 2 | Guns that work, grenades, a breaching charge | not yet |
| 3 | First-person clips | not yet |
| 4 | Third-person clips and layers | not yet |
| 5 | Downed and revived | not yet |

## 1. First-person arms

Commit: "One's own arms: a game build of the two arms alone, and a view from the eyes".

```ts
const arms = new Flexoid(config, { game: { only: 'arms' } });   // or Flexoid.gameData(config, { only: 'arms' }) in a build step, then packGame
const view = new FirstPerson(arms);
camera.add(view.object); scene.add(camera);
view.update(dt);          // in place of arms.update(dt)
arms.eyePoint();          // the point between the eyes, in the world
```

- **Cost.** One mesh, one material, one texture (1024 px): one draw call, two where glass is on an arm. Triangles at level 0, the default here: Operator 12,300, Biker 20,300, Astronaut 11,600, Athlete 23,200, Knight 16,200. With `lod: 1` at most 8,000. A pack is 4.5 MB before a transport's gzip, 4 MB of it the texture. `npx tsx scripts/dev/arms.ts Operator,Biker 0,1` prints this for any preset.
- **Options.** `lod: 1` is coarser and its layers show their polygons where a glove meets a sleeve at this distance: it is for a slower device. `atlas: 512` is a quarter of the memory. `sharp: true` adds two small textures for shine and glow, one draw call still; on the four figures looked at it made next to no difference.
- **The skeleton is the whole one** (90 bones), so every clip, `hold` and `clipsFrom` work. An `only: 'arms'` build can be a level beside the figure's others (`game: [{ lod: 1 }, { only: 'arms' }]`).
- **Checked.** By test: four outfits and bodies (the smallest and the largest of the sliders among them) at levels 0 and 1, one mesh, nothing before the cut, both ends closed; the same out of a worker and out of a pack. By eye at 960 by 540: Operator, Biker, Boxer, Detective, Astronaut, Athlete, from the eyes and from outside.
- **Weak, or not checked.** Not run on a handheld. The cut is 15% down the upper arm; at 50 degrees down in `AimRifle` it is still out of the picture, and straight down it is not (closed, but an end). What a part hangs from the shoulder over the arm (a cape, a strap) is left out.
