# For Flexoid from a first-person shooter: what is there, and how to take it

A first-person shooter asked for five things. This page says for each what was built, in which commit, how to call it, what it costs, what was looked at and what is weak. The newest state is on the branch `first-person-kit`.

| | Piece | State |
|---|---|---|
| 1 | First-person arms | done |
| 2 | Guns that work, grenades, a breaching charge | done |
| 3 | First-person clips | done |
| 4 | Third-person clips and layers | done |
| 5 | Downed and revived | done |

## 1. First-person arms

Commit `40d6364`: "One's own arms: a game build of the two arms alone, and a view from the eyes".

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

Commit `408a17f`: "Guns that work: six guns, three grenades and a breaching charge with parts that move".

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

## 3. First-person clips

Commit `7784b54`: "One's own hands at work: 21 clips for a camera at the eyes, and the gun's parts with them".

The table of clips with their moments is in the README ("One's own arms"). The calls:

```ts
view.take(gun);                       // a gun out of a pack or from arms.prop(id); null for none. Returns the one before
view.play('ViewReload');              // returns the AnimationAction; fades in over 0.08 s
view.play('ViewThrow', { thing });    // thing: the grenade, the injector, the charge
view.onLeave = (thing, at, clip) => …;
view.empty = true;                    // after the last round
arms.onMark = (mark, clip) => …;      // the moments, as for any clip
view.update(dt);
```

- **A usual round of them**: `ViewRaise` → `ViewIdle` → `ViewAim` (stays) → `ViewFireAim` for each round → `ViewUnaim` → `ViewIdle`. After a clip that ends at the hip play `ViewIdle`; after `ViewFireAim` play `ViewAim` with `{ at: 0.22 }`, or let the last frame of `ViewFireAim` stand: it is the same pose.
- **Sights**: exact. Whatever the arms leave (0.1 mm on the bodies tried) `FirstPerson` takes off, within a rounding error of the camera's axis, for all six guns on bodies of 1.6 and 1.95 m.
- **Cost**: nothing beyond the arms and the gun. A clip is baked the first time it is played with a gun, 10 to 40 ms each on a desktop, so play each once behind a loading screen, or `arms.getClip(name)` for each after `view.take(gun)`. All 21 are kept for every gun played.
- **Checked.** By test: every clip finite for every gun; the sight line; the other hand within 2 cm of its place on every gun (3.5 cm in the pistol's blow); the magazine leaves and comes home with no jump and is gone only while it is out of the picture; what is thrown or stuck is handed over in the picture and the charge flat on its door; nothing but the arms moves; a left-hander. `limits.ts` prints within. By eye, as the Operator: every clip on one gun or more, and `ViewIdle`, `ViewFireAim` and `ViewSprint` on all six.
- **Weak, or not checked.** Between two clips the hands cross-fade as joints do, so for 0.08 s the other hand can stand a centimetre off the gun; use the `In` and `Out` clips where there is one. A body under about 1.55 m was not tried: its arms are short for a gun that is not. `ViewThrow` draws the pin while the fist hides most of it. In `ViewReload` the hand is out of the picture for half a second. The bolt of the lmg goes to and fro as the others' do, though such a gun fires from an open bolt. The finger on the trigger bends with the clip and is not solved onto it.

## 4. Third-person clips and layers

Commit `94079a0`: "A gun held on its target over any gait, leant out of cover, and what else soldiers do with one".

For the rifle on the move it is a layer and not clips: `AimGun` over whatever `Locomotion` or a gait does, with an `Aimer` that puts the barrel on a line. The README has the calls ("A gun held on its target"). `AimRifle` itself was not usable for it: it is drawn out of a stance turned by 32 degrees.

| Wanted | Is |
|---|---|
| held on target, walking, crouch-walking, strafing, aim up and down | `gesture('AimGun')` over `Walk`, `Sneak`, `StrafeLeft` …, and `Aimer.yaw`, `.pitch` |
| firing on the move | `gesture('FireGun')`, a round every 0.3 s, `{ speed }` for another rate |
| leaning out left and right | standing: `LeanLeft`, `LeanRight` (fade in 0.2); on the move or crouched: `Aimer.lean`, up to 22 |
| blind over cover | `BlindFire` |
| throwing with a rifle in the other hand | `ThrowGun`, whole or as a gesture: `take` 0.4, `reach` 0.72 (the pin), `launch` 1.2 |
| the radio | `RadioGun`, whole or as a gesture |
| a door kicked in | `KickDoor`: `strike` 0.52 on the right foot |
| a charge planted | `PlantCharge`: `reach` 0.8, `release` 1.02, `reach` 1.47, as `ViewPlant` |

- **Order in a frame**: `Locomotion.update`, `flexoid.update`, `aim.update`, `Planter.update`. After `flexoid.armed(id)` hold the gun with `{ fingers: false }`: the clips have a finger on the trigger, and a closed fist would hide it.
- **Cost**: the aimer is two bones and two world-matrix updates of the trunk; not timed on a handheld. For players far off leave it out below some distance: the gun is then up to 20 degrees off.
- **Checked.** By test: the hands on all six guns in the five clips that aim; the barrel within 0.05 degrees of the line over Idle, Walk, Sneak, WalkBack, both strafes and Run at six aims, and honest about what it cannot reach; no spine out of its range; the leans move the head more than 25 cm (clips) and 10 cm (layer); marks equal to the view clips'. `limits.ts` prints within, `body.ts` no fault. By eye: each clip from two to four sides, and the layer over four gaits, at 35 up, 45 down, 45 left and leant both ways.
- **Weak, or not checked.** To the right of straight ahead the waist gives only about 5 degrees over a gait: turn the figure. Up is 35 degrees at most, 25 crouched. At 45 down the back bends for all of it, which reads as a stoop. The forearm in `BlindFire` asks 11 degrees more than one turns, and the solver holds it. The crown of the head stands a few centimetres over a 1.12 m cover. The kick of `FireGun` is in the clip; use `AimGun` and your own if you want one everywhere. A charge or a grenade is let go by you, at the mark. The hand on the radio is at the shoulder, whatever the outfit wears there.

## 5. Downed and revived

Commit `181773f`: "Down but alive, and brought back: a pistol from the ground, dragging along, a revival of two".

`DownFall` → `DownAim` (loop) with `DownFire` and `DownDrag` (loop, 0.3 m/s backwards) → `DownRise` alone, or `ReviveTake` with `ReviveGive` beside it. The README has the placing and the marks of the two side by side ("Down, and brought back").

- **The pistol** is the `sidearm` (`f.hold(gun, 'R', { fingers: false })`); `DownFire` moves its trigger and slide through `workGun(gun, CLIP_INFO.DownFire.works, f.clipTime)`. It stays in the right hand through the revival. `ReviveGive` has the injector in its right hand from 0.8 to 2.3 s: take the gun out of it for that long, or put it on the back.
- **Checked.** By test: each clip starts and ends where the next one is (4 cm); the pistol within 2 degrees of level all through `DownDrag`, its foot not sliding; the two hands of a revival within 6 cm from 2.75 to 4.25 s for pairs of 1.75 and 1.75, 1.6 and 1.9, 1.9 and 1.6 m; equal marks and length. `limits.ts` within, `body.ts` no fault. By eye: all six as strips from one side, the pair from two sides at seven moments.
- **Weak, or not checked.** Backwards is the only way it drags itself. An `Aimer` over `DownAim` was not tried: turned at the waist, the hand that props the body comes off the ground. A long gun has no downed clip. The needle is at the chest whatever the outfit wears there. On a slope nothing puts the two at one height. A rag doll that ends lying has `GetUp` to go on from, not `DownAim`: fade over, or play `DownFall` in its place.

## The whole of it

**The suite.** The first whole run found faults that the runs of the pieces had not: `DownDrag`, `DownRise` and `ReviveTake` had no footfall marks, `ReviveGive` no `take` and `stow` for the injector, the faces of `DownAim` and `RadioGun` were squeezed into the first part of the clip, `KickDoor` had no answer in a second figure (it now has a kick's: `HitGut`, `Knockdown`, `Block`, `Dodge` at 0.8 m), and one count was old. They were put right in the two commits after `167abf6`.

What was measured here was measured on a desktop in Node and in a software renderer. Nothing of these five was run on a handheld, in a WebView or over a network.

**Which door.** `FirstPerson`, `workGun`, `Aimer` and `PropPack` come out of the whole library, `flexoid`. The light door, `flexoid/play`, has none of them: a `PlayFigure` shows a build and plays the clips that came with it, but the clips' `works` and a gun's `moves` are looked up in the library's own tables. So a game that wants these five things sends the whole library along, also when all its figures and guns come out of packs. To carry those tables in the packs, and so make the light door enough, was not done.

**What it changed for what was there.** The bake of every older clip on one body was compared with the library before (`331db19`), and random characters with it: the same, but for `SlateTake` and `SlatePut`. Their hand is now where `TakeNotes` has it on that body; it was where a body of 1.75 m would have it.

**In the preview**, two figures side by side stand face to face, so the pair of a revival does not meet there. Place them as the README says.
