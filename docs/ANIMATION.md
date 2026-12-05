# Animation

There are no keyframe files. A clip is a function that describes a pose at a time with a handful of readable controls; legs and reaching arms are solved by IK; the result is sampled at 30 frames a second and baked into a three.js `AnimationClip` for the character's own skeleton. Because the bake is per skeleton, a clip fits a 1.2 m figure and a 2.3 m one equally, and it exports to any engine as plain bone tracks.

`README.md` covers playing clips and what `speed`, `heading`, `turn`, `ends` and `holds` mean to a game. This is about writing them.

## Where things are

| File | Holds |
|---|---|
| `src/anim/pose.ts` | `Pose` (the controls), `Solver` (IK and the bone rotations), `curve`, the `ArmPose` / `Reach` / `FootPose` types |
| `src/anim/gait.ts` | `ClipInfo`, `ClipDef`, `ClipGroup`, `stride` (a foot's path for a gait that does not slide) |
| `src/anim/clips.ts` | the basic set, the `ClipName` union, `CLIP_INFO`, `CLIP_GROUPS`, per-clip finger defaults (`HANDS`), the cape solver, key thinning, `bakeClip` |
| `src/anim/story.ts` | adventure and story clips: sneaking, carrying, talking, feeling, handling things, a fight from guard to defeat; `REST`, `mixArm` |
| `src/anim/moves.ts` | getting around: strafes, turns, sprint, limp, roll, slide, crawl, swim, hang, mantle, vault, sitting and waiting poses |
| `src/anim/social.ts` | gestures, emotions, eating, reading, typing, driving, riding, tool work |
| `src/anim/combat.ts` | melee and ranged: slash, stab, parry, knockdown, get up, aim, fire, reload, cast, channel |

All sets are merged into one table in `clips.ts` (`DEFS`); 117 clips and the T-pose, in nine groups: `Basics`, `Move`, `Traverse`, `Talk`, `Feel`, `Act`, `Work`, `Fight`, `Ranged`.

## A clip

A sketch of the shape (the shipped `Nod` is more elaborate):

```ts
Nod: {
  label: 'Nod',
  group: 'Talk',
  duration: 1.4,
  loop: false,
  fn: (() => {
    const k = curve([[0, 0], [0.25, 1], [0.5, -0.2], [0.75, 0.7], [1.1, 0], [1.4, 0]]);
    return (p, t) => {
      p.head(14 * k(t), 0, 0);
      p.spine(2 * k(t), 0, 0);
      p.arm('L', REST).arm('R', REST);
    };
  })(),
},
```

`fn(p, t, u)` is called for every frame with a fresh `Pose`: `t` is the time in seconds, `u` is `t / duration` (0..1). For a loop, the last frame is evaluated at `u = 0` so it closes exactly; write loops in terms of `u` (`sin(u * TAU)`) and one-shots in terms of `t`.

`ClipInfo`: `label`, `group`, `duration`, `loop`, and for the game: `holds` (ends in a pose to be held, like lying dead), `speed` (m/s over the ground at 1.75 m that the motion implies; the clip itself stays on the spot), `heading` (direction of that speed in degrees, 90 = to the figure's left), `turn` (degrees the character should be turned over the clip), `ends` (where a climbing clip leaves the figure: left, up, forward in metres).

## The controls

All angles are degrees. All offsets of the hips and the feet are in **leg lengths**, so a step is the same step on any body; reach targets are in reference metres.

| Call | Does |
|---|---|
| `p.hips(x, y, z, pitch, yaw, roll)` | moves and turns the pelvis from its rest place. `y` negative sinks into the knees |
| `p.spine(pitch, yaw, roll)` | spread over the two spine bones. + pitch bends forward |
| `p.head(pitch, yaw, roll)` | spread over neck and head |
| `p.arm(side, { raise, swing, fwd, twist, elbow, shrug, wrist })` | forward kinematics for an arm. `raise`: 0 = T-pose, −80 = hanging, +80 = straight up. `swing`: a hanging arm forward (+) or back. `fwd`: a raised arm forward across the body. `twist`: along the arm, + turns the palm forward/up. `wrist: [bend, side, roll]` |
| `p.reach(side, { at, space, elbow, roll, mix })` | inverse kinematics: puts the wrist at a point. `at: [x, y, z]` with x **towards the arm's own side** (so the same numbers serve both arms), y up, z forward. `space`: `'chest'` (default), `'hips'`, `'head'`, `'world'` (from the floor spot under the figure), `'body'` (from the chest but square to the world). `mix` 0..1 blends from the `arm` angles to the reach |
| `p.foot(side, { x, y, z, pitch, yaw, free })` | where the sole is, from its rest spot. The leg is solved to reach it, so feet never go through the floor. `pitch` + = toes down. `free` 0..1 for a foot that is off the ground for good (swimming, hanging) |
| `p.fingers(side \| 'both', curl, index?, thumb?)` | 0 flat, 0.26 relaxed, 1 fist. A fist with `index` 0 points; with `thumb` 0 it is a thumbs-up |

Posture is not a control. The body's `stoop` slider (0..1; an elder has 0.55) is applied by the `Solver` on top of whatever a clip asks for: the upper spine and neck curl forward, the head tips back to look ahead, the shoulders roll in, the hips sink a little into the knees. Every clip gets it and no clip has to know; only `TPose` is baked without (`new Solver(rig, false)`), so the exported rest pose stays standard. A clip that reaches for something (`p.reach`) is solved after the bend, so hands still land.

Helpers: `curve(keys, periodic?)` is a smooth, non-overshooting interpolation through `[time, value]` keys and the main tool for timing; `stride(stance, front, back, swing)` gives a planted foot a steady backward travel so it does not slide when the game moves the character at the clip's `speed`; `REST` is the hanging arm every one-shot starts and ends in, and `mixArm(a, b, k)` blends two arm poses.

## House style

The reference is a comic: exaggerated, readable, never floaty.

- **Silhouette first.** Arms off the body, weight on one leg, hips and shoulders tipped against each other. `Idle` is a contrapposto with gunslinger arms, not a soldier at attention.
- **Anticipation, extreme, hold, settle.** Wind up the other way before a move, overshoot the extreme, hold it a few frames longer than feels natural, then settle. Most one-shots are one `curve` with exactly those keys.
- **One-shots start and end in the rest pose** (arms at `REST`, feet at their rest spots) so they blend in and out of `Idle`; the exceptions are marked `holds`.
- **Loops are written in `u`** and must return exactly to where they started.
- **Feet are planted on purpose.** Give a walking foot `stride`; give a standing foot a fixed target and let the hips move over it.

## Adding a clip

1. Add the definition to the fitting set (`story.ts`, `moves.ts`, `social.ts`, `combat.ts`).
2. Add its name to the `ClipName` union in `clips.ts`, on the line of its group.
3. Optionally give it finger defaults in `HANDS` (`[left, right]` curl).
4. Look at it: a contact sheet of the clip at six or eight times across its duration, from the front and the side, on the default body and on `Bruiser` or a small body. Hands inside the torso and knees bending backwards only show in pictures.
5. `npx vitest run -t "bakes every clip"` (finite, loopable keys on every body), `-t "says how the character moves"`, `-t "plays and keeps feet on the floor"`.

A sheet of one clip over time:

```json
{ "cols": 8, "w": 300, "h": 520, "cells": [
  { "config": "Scrapper", "anim": "Slash", "time": 0.0, "yaw": 30 },
  { "config": "Scrapper", "anim": "Slash", "time": 0.15, "yaw": 30 },
  { "config": "Scrapper", "anim": "Slash", "time": 0.3, "yaw": 30 }
] }
```

## Baking

`bakeClip(name, rig, precision = 0.1)`:

1. Samples `fn` at 30 fps; `Solver.solve(pose)` turns the controls into a local rotation per bone and a hips position, solving both legs and any reaching arm.
2. `solveCape` runs a small pendulum chain for the four cape bones: hung from the shoulder blades, dragged by the motion and by the clip's `speed`, kept behind the back, the seat and the swinging legs. Loops are run several times so the cape is in its cycle when the clip starts. The result is ordinary bone keys, so capes move in every engine without a cloth simulation.
3. Keys are thinned: a key is dropped when interpolating its neighbours stays within `precision` degrees (about half a millimetre of hips travel per tenth of a degree). A bone that never moves keeps two keys. `precision = 0` keeps every frame.

`Flexoid.getClip(name)` caches the baked clip per skeleton; changing a body slider re-bakes the playing clip and resumes it at the same time.

## Limits

- Clips are in place; root motion is the game's job, using `speed`, `heading`, `turn` and `ends`.
- No props are animated. Hands are posed for a sword, a rifle, a cup; attach the prop to `getBone('RightHand')`.
- No facial animation: the face is painted, with fixed expressions chosen in the config.
- No blending between two clips beyond three's cross-fade, and no additive layers (an upper-body wave over a walk).
- The cape solver knows only wind from ahead and the body's own motion.
