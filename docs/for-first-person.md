# For Flexoid from a first-person shooter: what is there, and how to take it

A first-person shooter asked for five things. This page says for each what was built, in which commit, how to call it, what it costs, what was looked at and what is weak. The newest state is on the branch `first-person-kit`.

| | Piece | State |
|---|---|---|
| 1 | First-person arms | done |
| 2 | Guns that work, grenades, a breaching charge | done |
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

## 2. Guns that work

Commit: "Guns that work: six guns, three grenades and a breaching charge with parts that move".

`carbine`, `compactsmg`, `lmg`, `pumpgun`, `marksman`, `sidearm` (`GUN_IDS`), `fraggrenade`, `smokegrenade`, `flashgrenade`, `breachcharge`. The README has the calls ("Guns that work"); in short:

```ts
const near = propPackData(ids, { lod: 0, atlas: 1024, sharp: false });                   // in a build step
const far = propPackData(ids.map((id) => ({ id, whole: true })), { lod: 2 });
const pack = new PropPack(unpackProps(bytes)), gun = pack.make('carbine');
propPart(gun, 'bolt', k);          // 'magazine' | 'bolt' | 'handle' | 'trigger' | 'shell' | 'pin' | 'lever' | 'switch', k from 0 (home) to 1
propSpots('carbine');              // muzzle, port, throw, magazine, well, out, fore, forward, handle, eye, look, butt
```

- **Aiming on the middle of the screen**: `eye` and `look` are the sight line. With the camera at `eye` looking along `look`, the dot, the post or the cross is the middle pixel.
- **Cost near** (level 0, one material): carbine 2,720 triangles in 5 meshes, compactsmg 2,220 in 5, lmg 2,900 in 5, pumpgun 1,650 in 5 (one of them the shell, hidden until used), marksman 3,480 in 5, sidearm 1,110 in 4; grenades 590, 740 and 1,480 in 3; charge 500 in 2. A mesh is a draw call. All ten on one 1024 px atlas: 5.6 MB before gzip.
- **Cost far** (`whole`, one draw call each): 430 to 1,080 triangles a gun, 1.5 MB at level 2. A gun is not thinned any further by the level: it is flat plates already.
- **Colours**: every channel can be given in the pack (`{ id: 'carbine', colors: { main: '#…' } }`). `condition: 'pristine'` takes off the rust that `worn`, the default, puts on metal.
- **Checked.** By test: each part moves alone and comes home, one material a channel, the muzzle is the foremost point and clear, nothing stands in the sight line, a hand's spots are on what they name; the same out of a pack, both ways round. By eye: each gun from three sides, through its sights, with its parts moved, near and whole, and in the Operator's hands in `AimRifle` and `AimPistol`.
- **Weak, or not checked.** The telescopic sight is a real tube with a cross and does not magnify; it shows a circle about 11 degrees across from its `eye`, so a game that zooms wants a picture of its own there. The dot of the open sights is a disc of 1.1 mm: at 1080p it is a red dot with an ink ring round it, at 360p the ink covers it. A glow is only a colour in a pack without `sharp`. Not seen in a game's night light, nor on a handheld. The spent case is not a prop; `port` and `throw` say where one would go. The lmg has no cover that opens.
