# Animation

There are no keyframe files. A clip is a function that describes a pose at a time with a handful of readable controls; legs and reaching arms are solved by IK; the result is sampled at 30 frames a second and baked into a three.js `AnimationClip` for the character's own skeleton. Because the bake is per skeleton, a clip fits a 1.2 m figure and a 2.3 m one equally, and it exports to any engine as plain bone tracks.

`README.md` covers playing clips, what `speed`, `heading`, `turn`, `ends` and `holds` mean to a game, how a game puts things in the hands, and the moments a clip marks for it. This is about writing them.

## Where things are

| File | Holds |
|---|---|
| `src/anim/pose.ts` | `Pose` (the controls), `Solver` (IK and the bone rotations), `curve`, the `ArmPose` / `Reach` / `FootPose` types |
| `src/anim/gait.ts` | `ClipInfo`, `HandUse`, `ClipDef`, `ClipGroup`, `stride` (a foot's path for a gait that does not slide) |
| `src/anim/clips.ts` | the basic set, the `ClipName` union, `CLIP_INFO`, `CLIP_GROUPS`, per-clip finger defaults (`HANDS`), what each clip's hands hold (`HELD`, with the library's prop for it where there is one; `clipsOf(prop)` reads it back), each clip's moments (`MARKS`), what the sitting clips sit on (`SEATS`), which clips read over a gait (`GESTURES`), the cape solver, key thinning, grip tracks, `bakeClip` |
| `src/anim/contact.ts` | `SeatInfo`, `ClipContacts`; `seatContacts` works out where a body touches its seat from the solved frames (`boneFrames`: every bone's place and turn for a frame) |
| `src/anim/layer.ts` | gestures over a gait: `upperBody` / `lowerBody` (a clip's tracks split by bone), `Gestures` (lays one over whatever a mixer plays, by weight) |
| `src/hold.ts` | the grip points: where they sit in the hand and which way they face (`gripFrame`), the closed hand (`closedHand`, `HandGrip`), how big a body's hand is (`handSize`) |
| `src/props.ts` | the props the work clips were drawn with (`makeProp`, `PropDef`): each in the held thing's frame, one mesh a colour channel |
| `src/anim/story.ts` | adventure and story clips: sneaking, carrying, talking, feeling, handling things, a fight from guard to defeat; `REST`, `mixArm` |
| `src/anim/moves.ts` | getting around: strafes, turns, sprint, limp, roll, slide, crawl, swim, hang, mantle, vault, sitting and waiting poses |
| `src/anim/social.ts` | gestures, emotions, eating, reading, typing, driving, riding, tool work |
| `src/anim/chores.ts` | the work of a house and an office: stirring a pot, cutting on a board, sweeping, wiping a table, writing at a desk and on a board held in the hand. Six are done at a thing with its own size (`world`, below): those four, prising with a bar (`Lever`) and cutting shoots with shears (`Prune`); `Pour` has a kettle's spout over a cup, `CarryHung` a pail hanging from the fist at the side and `CarryShoulder` a sack over the shoulder, each standing or as a gesture over a gait |
| `src/anim/combat.ts` | melee and ranged: slash, stab, parry, knockdown, get up, aim, fire, reload, cast, channel |
| `src/anim/handle.ts` | a thing taken from the body and put back: `draw` (the builder), `away` (a draw backwards), `mixPose`, the six draws, and `BeltTake` / `BeltPut` for what hangs on the belt |
| `src/anim/pockets.ts` | a hand into a pocket, a pouch or a bag: `stash` (the builder), `pair` (a take and its put, with their marks and hands), `heldItem` and `HoldItem`, and the fourteen clips |
| `src/anim/face.ts` | what each clip asks of the face while it plays: `FACES` (rows for every clip), the helpers its rows are written with (`over`, `blow`, `stroke`, `fetch`, `lines`), `clipFace` (the rows in the clip's own seconds), `mirrorFace` |
| `src/anim/weight.ts` | a body with weight, for writing clips: `massCentre`, `flight` and `rise` (what is in the air), `settle` and `late` (what stops, and what follows) |
| `src/anim/motion.ts` | and for judging them: `clipMotion` (what a clip does with the weight), `LIMITS`, `HELD_UP`, `weightFaults` |
| `src/carry.ts`, `src/anim/carry.ts` | the carry points (names, what they say of themselves, their mirror images); where a clip takes its thing from on one body (`clipCarry`, `usualCarry`) |

All sets are merged into one table in `clips.ts` (`DEFS`); 178 clips and the T-pose, in nine groups: `Basics`, `Move`, `Traverse`, `Talk`, `Feel`, `Act`, `Work`, `Fight`, `Ranged`.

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

`ClipInfo`: `label`, `group`, `duration`, `loop`, and for the game: `holds` (ends in a pose to be held, like lying dead), `speed` (m/s over the ground at 1.75 m that the motion implies; the clip itself stays on the spot), `heading` (direction of that speed in degrees, 90 = to the figure's left), `turn` (degrees the character should be turned over the clip), `ends` (where a climbing clip leaves the figure: left, up, forward in metres), `hands` (what each hand has hold of: filled in from the `HELD` table in `clips.ts`, not in the clip's own definition), `marks` (its moments, from the `MARKS` table in the same way; `gait.ts` has the kinds and `marksPassed`), `seat` (what a sitting clip sits on, from the `SEATS` table), `gesture` (which of its arms and head to lay over a gait, from `GESTURES`), `world` (the things with a size of their own that the clip works at and where they are, in metres for every body, from `WORKPLACES`: see "A thing with its own size"). `bakeClip` copies the whole entry into `clip.userData`, which the exporter writes as the animation's extras, and for a clip with a `seat` adds `contacts`: where this rig's body touches the seat, from `seatContacts`.

## The controls

All angles are degrees. All offsets of the hips and the feet are in **leg lengths**, so a step is the same step on any body; reach targets are in reference metres.

| Call | Does |
|---|---|
| `p.hips(x, y, z, pitch, yaw, roll)` | moves and turns the pelvis from its rest place. `y` negative sinks into the knees |
| `p.spine(pitch, yaw, roll)` | spread over the two spine bones. + pitch bends forward |
| `p.head(pitch, yaw, roll)` | spread over neck and head |
| `p.arm(side, { raise, swing, fwd, twist, elbow, shrug, wrist })` | forward kinematics for an arm. `raise`: 0 = T-pose, −80 = hanging, +80 = straight up. `swing`: a hanging arm forward (+) or back. `fwd`: a raised arm forward across the body. `twist`: along the arm, + turns the palm forward/up. `wrist: [bend, side, roll]` |
| `p.reach(side, { at, space, elbow, roll, mix, point, tip })` | inverse kinematics: puts the wrist at a point, or with `point: 'grip'` the hand's grip point (where a thing in the fist is), or with `point: 'pinch'` the spot between thumb and forefinger; `tip: [x, y, z]` is added to either in the grip's own axes, in metres (the point of a pen 3.5 cm below the fingers is `[0, -0.035, 0]`). The hand tips with the forearm, so the arm is solved a few times over until the point is there. `at: [x, y, z]` with x **towards the arm's own side** (so the same numbers serve both arms), y up, z forward. `space`: `'chest'` (default), `'hips'`, `'head'`, `'world'` (from the floor spot under the figure), `'body'` (from the chest but square to the world), `'carry'` (the place a thing is kept: see below). `mix` 0..1 blends from the `arm` angles to the reach |
| `p.reachOver(side, reach)` | one more reach laid over the first, by its `mix`: a hand on its way from one target to the next. Two or more are blended as targets (wrist, elbow side, the turn of the hand) and the arm is solved once, so it never takes the long way round between them |
| `p.foot(side, { x, y, z, pitch, yaw, free })` | where the sole is, from its rest spot. The leg is solved to reach it, so feet never go through the floor. `pitch` + = toes down. `free` 0..1 for a foot that is off the ground for good (swimming, hanging) |
| `p.fingers(side \| 'both', curl, index?, thumb?)` | 0 flat, 0.26 relaxed, 1 fist. A fist with `index` 0 points; with `thumb` 0 it is a thumbs-up |
| `p.hand(side \| 'both', oppose, flat?, span?)` | the thumb brought round to face the fingers (`oppose` 0..1: across the palm, its pad turned to theirs), how far it stands out from the palm doing so (`span`: 0 along the fingers, 1 straight out, for a wide thing), and the fingers bent at the knuckles alone (`flat`). A fist opposes its thumb by itself: the thumb lies over the fingers, not beside them |
| `p.grip(side, { up, fwd, lead, mix, free, freed, flat })` | which way the thing in that hand points, in the character's space (x to its left, y up, z ahead): `up` is where its +Y goes (the blade, the head of the axe), `fwd` where its +Z faces (the barrel, the edge). It moves no bone: see below |

Posture is not a control. The body's `stoop` slider (0..1; an elder has 0.55) is applied by the `Solver` on top of whatever a clip asks for: the upper spine and neck curl forward, the head tips back to look ahead, the shoulders roll in, the hips sink a little into the knees. Every clip gets it and no clip has to know; only `TPose` is baked without (`new Solver(rig, false)`), so the exported rest pose stays standard. A clip that reaches for something (`p.reach`) is solved after the bend, so hands still land.

### A tool in the hand

Arms are placed by their hands (`reach`) or by angles, and nothing in a clip knows what the fist is round: left alone, a pick taken back over the head hangs straight down through it, and a thrust points its blade sideways. Bending the wrist to suit would change every clip for empty hands too, so the hand is left as it is and the **grip point** turns in it. `p.grip('R', { up: [0, -0.35, 0.94] })` asks for the thing's +Y to go that way in the character's space (not the body's: a clip that turns the hips does not turn the target); `bakeClip` works out the hand's turn for the frame and writes what is left over as a `RightGrip.quaternion` track. With only `up` (or only `fwd`) the thing keeps as much as it can of the roll the hand gives it; with both, `up` is exact and `fwd` as near as can be, or the other way round with `lead: 'fwd'` (a gun: the barrel is what matters). `'other'` in place of a vector means towards the other hand's grip point: a long gun's `fwd`. `free` and `freed` say where it points once that other hand has left (a reload). `mix` fades from the hand's own hold, for a one-shot that starts and ends standing.

`swung(dir, about, mix)` in `story.ts` is the usual call for anything swung: the head goes along `dir` and the edge leads the way round the axis `about` (`[1, 0, 0]` for a swing from behind the head down to the front).

A frame with no `p.grip` gets the rest grip, and a clip that never calls it gets no track, so the thing sits the way `gripFrame` puts it: +Y out of the fist past the thumb, leaning 18° towards the knuckles. To see what a hand is doing, `npx tsx scripts/dev/grips.ts Chop,Mine 8` prints both grips' place and axes through a clip, and a sheet cell takes `"hold": { "R": "axe" }` (test shapes from `demo/props.ts`) or `"props": true` (the library's own props for the clip, `f.propsFor`).

When a clip is drawn for something in the hand, add it to `HELD` in `clips.ts` as well. Where the library makes that thing (`src/props.ts`), wrap the entry in `of('broom', …)`: that is all `CLIP_INFO[name].hands[hand].prop`, `clipsOf` and `Flexoid.propsFor` go by, and a sheet cell with `"props": true` then shows the clip with it. A clip that needs a thing the library does not have gets its prop made there first (a `PropDef`: id, label, a sentence, channels, how it is held, `build`), in the held thing's frame and at the size the clip's hands were posed for.

**A flat thing lies on the palm, and the palm is posed flat under it.** The grip point is in the middle of a fist, 1.8 cm off the skin of an open palm (`PALM` in `props.ts`). A board or a book is made with its face to the grip's +Z, its top to +Y and its back that far under its origin (`z = -PALM`); the clip aims the grip so that the face is to the reader (`p.grip('L', { up, fwd })`), then bends the wrist and turns the forearm until the palm faces the same way and the back lies on it (`TakeNotes`: `wrist: [45, 0, 0]`, `roll: 88`; `Read` the same with a hand under each half). The numbers are found by trying: the hand's turn in a reach is the upper arm's, the elbow's, the roll and the posed wrist together. The test in `things in hands` measures it (the palm within 10° of the board's way, the writing hand's fingers over the paper and not through it), and the hand is looked at from below as well as from above: a finger through the board shows on its back. `p.grip(side, { flat: 1 })` says that the thing lies so and not in a fist: what `mix` fades the aim in from, and what a thing let go by its keeper (`stowed`) comes to lie as, is then the thing on the flat of the hand, its +Z out of the palm, and not turned a quarter round as a handle in a fist is. `heldSlate` in `handle.ts` is `TakeNotes`' hand with that said, for a clip that brings a slate there. With no `p.grip`, an open hand has its fingers along the grip's +Z and its thumb side to +Y, and a right palm faces +X (a left one −X, which is what `mirror` makes a prop for): the `sheet` is made to lie there.

**A thing hung from the fist, a crossbar, a hand on top of a bar, shears, a sack over a shoulder.** Five more ways a thing lies in the grip's frame, each made once in `props.ts` and posed once in a clip. *Hung*: a kettle (a bucket, a lantern, a basket) hangs from the fist by a handle over its top, so it is made along the grip's +Z, down the forearm of a hanging arm, with its front to +Y (`hung(drop)` turns a thing built upright into that frame); the clip sends the grip to where the fist must be for the spout's tip to be over the cup (`Pour`: tip minus `AHEAD` along the grip's up and `UNDER` along its fwd) and tips it with `p.grip('R', { fwd, up, lead: 'fwd' })`, the elbow going up as it does. A thing that is only carried so is not the clip's to keep upright: `CarryHung` holds the fist a pail's width out from the thigh (`raise: -80` is an arm straight down; the angle out is worked from 15 cm and the body's size, which is why the clip is `sized`), aims the grip's fwd down, and says `hangs` on the hand's use in `HELD`. `propsFor` passes that on to `f.hold`, and `Flexoid` turns a thing held so every frame, after the bones are posed, by the shortest way that brings its +Z straight down (`plumb` in `src/hold.ts`, called from `lay`). That is what keeps a pail level when the clip is a gesture over a run, where the arm is laid on a chest that leans: the clip cannot know the gait under it, the thing can know which way is down. A prop whose handle turns in the fist says `hangs` in its `PropDef` and hangs under any clip. *Crossbar*: a spade's T lies in the fist along Y, and the shaft goes out along +Z between the fingers, the face that carries the load to −X; `Dig` is keyed by where the top fist and the point of the blade are, makes the shaft's line from the two, and puts the other hand on that line. Aim the shaft with `lead: 'fwd'` and keep the forearm near the shaft's line: a wrist has 70° of flexion and far less to the side, and what is asked beyond that the solver does not give, so the tool swings off the line the clip planned and the second hand is left in the air. *On top of a bar*: both hands of `Lever` lie on the bar from above, so the grip's up is along the bar and its fwd level and square to it, and the claw is at the prop's −X, the back of the hand. *Shears*: both handles are in the fist, side by side along the grip's X, and the blades go out along +Y past the thumb, in the X–Y plane; what is cut passes through that plane along the grip's Z, where the blades cross (8 cm out). `Prune` therefore aims the grip's fwd along the shoot (`lead: 'fwd'`) and its up square to the shoot (`square`), toward the other hand and upward, and puts the fist that far back from the cut along that up; the other hand has the shoot by its end, so the shoots are made to stick out toward the figure and no arm goes through the plant. *Slung*: a sack over a shoulder is fixed in the fist, and what has to stay on the back when the clip is laid over a gait is therefore the fist against the chest: `CarryShoulder` sends the grip to a spot in the chest's frame (`space: 'chest'`, in front of the collarbone, level with the shoulder joint) and aims it in that frame too, turning `SLUNG`'s two directions by the chest's own turn (`p.q.Hips`, `Spine`, `Chest` multiplied), since `p.grip` aims in the world. A gesture keeps the arm's rotations from the chest down, so sack and back stay together through any trunk. The prop is drawn in the carrier's own axes from the fist (x left, y up, z ahead) and turned into the grip by the same angle; the places of the shoulder joint, the top of the shoulder and the back in it were measured on five bodies and go with the body's size (`PropDraw.body`), not the hand's, which is no measure of a trunk: the hand of a heavy body of 1.98 m is 2 % bigger than the usual one and its trunk 14 %. Bow the trunk under such a load at the hips, not in the spine: the sack lies along the chest's line, and a back that curves away under it leaves it standing off the seat. In the first four the second hand is placed from the first hand's planned line, not from the solved one: `scripts/dev/hands.ts` does not see a hand off its tool, so measure it (the test 'cooks, cleans and writes…' has the lines: the lower fist's distance from the shaft, the claw from its place, the spout from the cup, the blades' crossing from each cut).

**More than one thing for a clip.** A hand's use can list props it has the same way as the one it was drawn with: `of('board', item(…), 'slate')`, or `{ ...handle('…'), also: ['prybar', 'wrench', 'hammer'] }` for a clip drawn for no thing in particular (`Attack`). `propsFor(name, { prefer })` makes the first preferred one that a hand lists, and a sheet cell takes the list as `"props": ["slate"]`. List a prop only where it has been looked at in the clip.

### A thing kept on the body

A clip that takes a thing from the body or puts it back says so in its definition: `carry: { hand: 'R', points: ['hipR', 'thighR'], holds: ['pistol'] }`, with `into` (a draw) or `from` (a put-away) naming the clip whose first frame it shares. `bakeClip` then finds the place on the character it bakes for (`clipCarry` in `anim/carry.ts`): the first of `points` the outfit has with a thing of one of those kinds, else where such a thing is usually worn (`usualCarry`, which builds the first part that keeps one on that body and reads its carry point). The baked clip records which (`userData.carry`, with `given: false` for the usual place).

In such a clip a reach can be made in the carry point's own frame:

| Option | Does |
|---|---|
| `space: 'carry'` | `at` is in the axes of the thing kept there, not mirrored, and it is the hand's **grip point** that goes to it, not the wrist: `[0, 0, 0]` is the hand closed on the hilt |
| `out` 0..1 | how far along the way out (`CarryInfo.pull`) the thing has come. The hand goes no further than the arm can follow: past that, it stays where the way leaves its reach |
| `hand` −1..1 | how far the hand is turned to lie along the handle. 1 by default with `'carry'`, 0 elsewhere; give it to a later reach while the blade is still coming out. Below 0 the hand lies the other way round, thumb to the mouth (the hand that steadies a scabbard) |
| `from: [x, y, z]` | the side of the handle the wrist is on, in the chest's frame as `elbow` is. A hand that crosses to the far hip must come to the hilt from the front, or the forearm goes through the belly. `'arm'`: the side the forearm is on, wherever arm and handle have got to. Use it where the handle turns on the way (a scabbard that is laid level): with a fixed side the hand flips over at the moment the handle comes to point that way itself, which shows as a blade that dangles for a few frames |

The hand's turn is split the way an arm does it: the forearm takes what is twist about itself (up to 2 rad), the wrist the rest (up to 1.2 rad). `p.grip(side, { stowed })` (0..1) lays the thing along its way out instead of along the hand: `threaded(at, q, pull, grip, K)` in `pose.ts` turns it about the mouth of what keeps it, 7 cm out from home, so a blade runs through the mouth wherever the hand has got to, and lets go of that by itself (`near`) once the point is 30 cm clear. The solver uses the same function for the hand, which is what keeps hand and thing agreed.

`draw(o)` in `handle.ts` builds a draw from a few numbers, and every put-away is its draw played backwards through a time map (`away(d, keys)`), slower at the mouth:

- `on`: when the hand closes on the handle; `out: [from, to]`: the pull; `clear`: when the thing is free; `into`: the settle into the ready pose (`ready`, a pose function such as `guardArmed`).
- `via`: a point the hand passes between the pull and the ready pose, where the straight line would cross the body or the face; for the sword it is the follow-through, up and out before the hand comes in to the guard.
- `swing`: where the thing's +Y points on the way from its place to the ready pose, so a long blade goes round the head and not through it. The first is the way it points as it leaves; `swung` is when it is round, `whip` how far past the last it goes and comes back. `free` is how soon after `clear` the thing is the hand's own.
- `home: { via, swing, swung }`: a way home of its own for the put-away, where the way out backwards is not how a thing is put back. The sword leaves in a sweep up and out to the side; home, its point is lowered in front, comes round under the hand and back to the mouth, in one even turn (no `whip`), and the trunk is over the mouth before the point is.
- `tilt: { bone, to }`: what keeps the thing is turned to meet the hand, on its helper bone (`HELPER_BONES`), `to` in degrees of pitch, yaw and roll at the full tilt. The hip scabbard hangs 32° off the vertical and is laid level, so the blade leaves forward at the hip. Drawing, it is let go as the point clears and swings back by itself; put away (`back` in the builder) it is held until the point is home. While it swings back the hand keeps to the line it was held on: `Pose.carryTurn` gives the solver that turn of the bone in place of the one it has. The back scabbard is only tugged, 14° forward and 10° out on `BackGear`, enough to bring the hilt from behind the head to beside it (a larger tilt swings the scabbard's lower end out like a tail). No tilt lets an arm follow all of a long blade behind a shoulder: over a sweep of tilts, on a child and an adult, it follows 40 to 48 cm of 72 at the most. So that scabbard's `pull` ends at the rim of its cup, 32 cm, `out` and `clear` end together there, and the `swing` keys take the blade out of the open tray: point down behind the shoulder, back past the ear, up, and into the guard.
- `steps`: the feet go to the ready pose in a step each (`stepTo`), the hips over the standing foot and giving as the other lands, instead of sliding there with the body.
- `turn`, `bow`, `hips`, `shoulder`, `look`: what the trunk, the shoulder and the eyes give to the reach. The arm is short for a cross-body draw (0.27 m and 0.25 m); the trunk makes up the rest, and holds until the pull is over.
- `shrug`, `weight`, `dip`: the body makes room as the hand goes for the handle. The shoulder lifts to bring the elbow up behind the thing, the weight goes onto the foot of the other side (`weigh(p, k)` in `story.ts`: hips across, pelvis dropped on the side let go, the spine curved back over it), and the knees give. All three come and go with the trunk's lean.
- `meet`: where the other hand has nothing to steady, it waits at this point before the body and goes on from there to its place in the ready pose: the hand that takes a pistol's other side is up before the chest while the first is still at the holster.
- `lie`: how far the hand is laid along the thing as it closes on it (`Reach.hand`, 0..1; a draw leaves it to the solver's own). `bare`: nothing is held aside for the hand, for a thing that hangs outside whatever is worn. `other`: an arm pose the far arm goes to and comes back from while the hand is at the place, where it has nothing to steady.
- `elbow`, `from`: as on the reach; `elbowOut` is where the elbow points at the end of the pull. `steady`: a place on the carrier for the other hand, which is there before the taking hand, holds through the pull and, putting away, until the thing is home.

The body mixes from standing easy to the ready pose with `mixPose(p, to, k)`, which blends whole poses, their reaches included.

Marks: `reach` when the hand closes, `take` two or three frames later when the thing starts to move; `stow` when it is home, `release` when the hand leaves. `hands` has `from` at the `take` and `to` at the `stow`. `scripts/dev/marks.ts` shows the hand's speed; the test `things kept on the body` measures the grip point against the carry point at each of them on six bodies.

**Off the belt.** `BeltTake` and `BeltPut` are one `draw` for every kind in `HUNG` (`src/carry.ts`: `canteen`, `flashlight`, `radio`, `keys`, `wrench`): the ready pose is `carried`, standing with the arm hanging and the fist closed on the thing, the hand lies along it only a little (`lie: 0.3`, so the knuckles face out and the wrist is not broken to match a thing that hangs upright), nothing is held aside (`bare`), and the way out is the place's own `pull`, a few centimetres: up for the canteen and the radio, sideways out of its ring for the flashlight and the wrench, out and up off the hook for the keys. A new thing that hangs on the belt needs its kind in `HUNG` and a `c.keep` on the hip's helper bone (`docs/PARTS.md`); the clips are there.

**Out of a sleeve.** `SlateTake` and `SlatePut` are one `draw` for the kinds in `SLEEVED` (`datapad`): a flat thing standing behind the hip with its face out. The hand cannot come to it from outside as to a canteen, since it must end with the thing's back on the palm: it goes in behind, the back of the hand to the body (`from`, an elbow out and forward so that the forearm comes in level), and the thing is kept in line with the sleeve until it is out (`stowed`). Then the hand goes round the side of the body by a point out from the hip (`via` with a `roll`, or the slate passes through the flank), turning from palm out through palm in to palm up, and the grip's aim fades in from the flat hold (`flat: 1`), so nothing turns in the hand on the way. The sleeve is leant so that the hand lies on the slate within the wrist's range (`SLEEVE_CANT` in `scifi.ts`, 38°: at 24° `limits.ts --asked` has the wrist 16° past its side range, at 45° 15° inside it), which is the rule about a hand on a thing held back by the solver: the thing was moved, not the hand left to the solver.

**A thing with its own size.** Every length in a clip is for a 1.75 m figure and grows with the body (`rig.K`), which is right for a chin, a hip or a chair made to measure, and wrong for a stove: the pot is 0.95 m up whoever cooks. A clip done at such a thing divides its places by `p.size` (the body's `K`, set by `bakeClip`), so that they come out in metres: `at('L', [0.18, 0.945, 0.42], p.size)` in `chores.ts`. It sends the grip point there and not the wrist (`point: 'grip'`), since the hand between them does not shrink with the place; it bends a tall body down to the work and straightens a small one (`tall(p)`); and it says where the thing is in `WORKPLACES` in `clips.ts`, which becomes `ClipInfo.world`. Such a clip is baked for each body and never lent by `clipsFrom`. Where the thing with its own size is in the hands and there is no place in the world to name (`Dig`: a spade of a metre; `Pour`: a kettle's spout over a cup; `CarryHung`: a pail's width clear of the leg), the clip is marked `sized` next to `WORKPLACES` instead, and is baked for each body all the same. Props are not scaled either, so a tool's length is in metres too: divide by `p.size` wherever one goes into a place (`STICK` in `Sweep`). The test 'cooks, cleans and writes…' holds the hands to their things on a body of 1.52 m and one of 1.98 m.

**Into a pocket.** A pocket's carry point is `inside`: its frame is the hand's own grip frame as the hand lies in the pocket, and `pull` runs back along the hand until the fingertips are clear of the mouth (`keepIn` in `src/parts/pockets.ts` makes both). So a clip needs one reach, `p.reach(H, { at: [0, 0, 0], space: 'carry', out })` with `out` going 1 → 0 → 1, and for an `inside` place the solver takes the whole turn of the hand from the place, not only the line of a handle; `from` overrides that as elsewhere. Where the place's way out is not back along the hand (a breast pocket, a small pouch on the front of the belt, the bag: `keepIn`'s `over`), the hand lies over the mouth and `Pose.hook` (0..1, set by `stash` while the fingers are in) curls its fingers into it; at a pocket the hand goes into flat it does nothing. `stash(o)` in `pockets.ts` is the builder: `at`, `has`, `out`, `held` are the seconds at which the hand is at the mouth, has the thing, is out again and has settled in `heldItem`; `elbow` is where the elbow goes meanwhile (out to the side for a hip pocket, back and out for a bag), `via` a point to go round between the place and the belly (out past the hip, for a hand that comes from behind), `turn`, `bow`, `lean` (sideways: to the hand's side to let the shoulder down, with a minus away from it to give the elbow room), `hips`, `shoulder`, `shrug` and `look` what the trunk and the eyes give (the eyes are there before the hand is half way), `weight` and `dip` how far the weight goes onto the other foot before the hand is there and how much the knees give (the weight comes back a little past the middle as the thing comes out, and settles), `steady` a spot for the other hand in the place's own axes, and `other` what that arm does where it holds nothing: its pose at the full lean, against the turn of the trunk. `pair(name, …)` makes the take and the put (`away`, with `back(d, len)` as its time map) and writes their `hands` and `marks` from the same numbers, which is why these clips are not in the `HELD` and `MARKS` tables of `clips.ts`. A new kind of place is a `stash`, a `pair`, its names in `ClipName` and `GESTURES`, and a row in the test's `POCKETS`.

**Cloth in the way.** `Pose.aside` (0..1) says how far whatever the outfit lays over the place a clip goes to is held out of the hand's way. `draw` and `stash` both set it with `heldAside(x, comes, there, leaves)`: back before the hand is at the place, held while it is there, fallen again a third of a second after it is out. What that moves is not the clip's business: `bakeClip(name, rig, precision, kept, mirror, swept)` gives the solver `underTails(place)` when the character's top is tagged `swept` (`src/carry.ts`: the helper bone of that side's coat front and its turn in degrees when all the way back, 110° of yaw for a trouser pocket and for a place at the hip, 150° for a thigh holster, 60° for the seat), and the solver sets that bone to the turn times `aside`. Under any other top it is nothing and the bone stays. It works on the place the clip is baked for, so the mirrored clip of a left-hander moves the left front, and a body with no pocket there still clears the spot the hand goes to. A clip written without `draw` or `stash` that goes under a coat sets `p.aside` itself.

**The other hand.** `pose.mirror()` turns a whole pose left for right, and `bakeClip(name, rig, precision, kept, true)` bakes a clip that way under the same name, with `userData.mirrored` and the hands, marks, gesture arm and carry point of the other side (`mirrorInfo`). `isHanded(name)` is true for a clip with `hands` or `carry` and for the groups Fight and Ranged: those are what a left-handed character plays mirrored. Write clips for the right hand only. `Flexoid.mirrors` decides for a clip that plays: a weapon is drawn by the hand that fights; a pocket is gone into, and what hangs on the belt taken (`nearHand(holds)`), by the usual hand unless the outfit has the place on the other side only; and a clip with a loose thing in one hand from its start (`itemHand(name)`: `HoldItem`, `Phone`, `Give`, `Throw`, the puts) goes with the hand that has a thing, when one hand alone has one. With a thing lifted off the belt in that hand (a kind in `HUNG`) the same holds for a clip that has a thing by its handle from the start (`itemHand(name, true)`: `Drink`).

Helpers: `curve(keys, periodic?)` is a smooth, non-overshooting interpolation through `[time, value]` keys and the main tool for timing; `stride(stance, front, back, swing)` gives a planted foot a steady backward travel so it does not slide when the game moves the character at the clip's `speed`, and `strideThrown(stance, front, back, carry, reach, open)` does the same with the swing as one throw that has no jerk in it (the walk and the runs use it); `REST` is the hanging arm every one-shot starts and ends in, and `mixArm(a, b, k)` blends two arm poses.

## House style

The reference is a comic: exaggerated, readable, never floaty.

- **Silhouette first.** Arms off the body, weight on one leg, hips and shoulders tipped against each other. `Idle` is a contrapposto with gunslinger arms, not a soldier at attention. (`Stand`, `StandEasy` and `HandsClasped` are the quiet exception, made for the people who fill a street behind the ones the scene is about: arms hanging, small moves, nothing that draws the eye.)
- **Anticipation, extreme, hold, settle.** Wind up the other way before a move, overshoot the extreme, hold it a few frames longer than feels natural, then settle. Most one-shots are one `curve` with exactly those keys.
- **One-shots start and end in the rest pose** (arms at `REST`, feet at their rest spots) so they blend in and out of `Idle`; the exceptions are marked `holds`.
- **Loops are written in `u`** and must return exactly to where they started.
- **Feet are planted on purpose.** Give a walking foot `stride`; give a standing foot a fixed target and let the hips move over it.

## A body with weight

Every clip is held to this, the exaggerated ones too. What reads as natural is mostly what a body of 70 kg can do on a floor; what reads as *good* is that, timed as a film would time it: the wind-up a little longer, the blow a little shorter, the hold after it longer than life. Exaggerate the timing and the pose, never the physics.

`src/anim/motion.ts` measures the part of it that can be measured: `clipMotion` (what a clip does with the body's weight, found by `massCentre`), `LIMITS` and `weightFaults` (where a clip asks for more than a body has). `src/anim/weight.ts` has what a clip is written with (`flight`, `rise`, `settle`, `late`) and imports nothing from the clips, so the clip files can use it. `npx tsx scripts/dev/body.ts` prints every clip with its faults under it, `npx tsx scripts/dev/body.ts Jump` one clip over time, and the test `moves as a body with weight can` fails a clip with a fault. The rest is for the eye, on a contact sheet.

**Weight.**
- Nothing falls faster than a dropped stone, and what is in the air flies in an arc: how high a leap goes follows from how long it is up (`rise(0.4)` is 0.22 leg lengths, no more). Write the hips of anything airborne with `flight(t, t0, t1, y0, y1)`, and let the legs tuck to make it look higher. A drop into a crouch is a fall too: 0.3 leg lengths down take a quarter of a second.
- The ground only pushes so hard. A body cannot be at speed in two frames nor stopped in one: it leans into a start, and a stop takes a step or a deep give in the knees. A landing goes on down after the feet touch, for as long as the fall was fast.
- The legs are springs. Over a foot that takes weight the hips sink and come up again, in a walk, a run, a landing, a heavy blow. The lowest moment is just after the foot has the weight, never at the touch.
- Where a body stands still its weight is over its feet (`off` in the table). So a hand that reaches forward sends the hips back, an arm or a leg held out to one side sends the hips to the other, a bow goes back with the seat as far as it goes forward with the head, and a weight carried in front is leaned away from.
- Before a foot leaves the ground the weight goes onto the other one (`weigh`, or the hips across by 0.04 to 0.06 a quarter of a second earlier). A foot that lifts from under a body resting on both is the commonest thing that looks wrong.

**Where a move starts, and how it ends.**
- A move starts in the hips and the trunk and travels outward: hips, chest, shoulder, elbow, wrist, fingers, each a frame or three after the one before (`late(move, 0.05)`). A punch whose fist starts first has no body behind it. The eyes and the head go first in a turn and in a reach: one looks, then does.
- It is wound up the other way first, because that is how muscle is loaded: down before a jump, back before a throw, away before a blow. Heavier moves, longer wind-up.
- Nothing stops dead. What is heavy goes on past its mark and comes back (`settle(t - stop)` times a few degrees); what hangs from it (a forearm, a hand, the head on its neck) arrives later and swings on a little longer. A held pose is never frozen: breath stays in it, and the weight shifts.
- Fast in the middle, slow at the ends, and a blow has almost nothing in the middle: two or three frames from the wind-up to the hit. But the joint that does it still turns no faster than `LIMITS.turn`; where a table shows more, the keys are too close or an arm is flipping over.
- Hands and feet go in arcs, not lines, and not through the body: give a reach an `elbow` and a point on the way (`reachOver`) rather than a straight path.

**Helpers that hold to it.** `flight`, `rise`, `settle`, `late` (`weight.ts`); `weigh` (the weight onto one foot), `stepped` (a foot that moves only while it is up) and `dropped` (a fall into the knees that is caught) in `story.ts`; `track` in `combat.ts` (a path through keys at given speeds, to join a crouch to a `flight` without a jolt); `turned` in `moves.ts` (a body that turns about its weight, not its hips: a roll, a flip); `alive` in `social.ts` (the weight onto a foot and breath in the hold, for the body under a gesture).

**Muscle and bone.**
- A shoulder lifts with an arm raised above it (`shrug` 6 to 12), and the trunk leans away from a weight held out. A fist closes before a blow and opens after.
- Joints have ends. An elbow bends 0 to 150 and no further back than straight; a head turns 80 on its chest and then the chest goes with it; a wrist bends 70. A standing knee is a little bent, more under load, and locks only in a held pose that rests on it.
- The two sides are never twins. Offset the arms by a frame or two, give one a little more; a mirror-perfect move reads as a machine.

**Gaits.** A walk is a fall caught at every step, a run a row of leaps.
- The foot lands ahead of the hips and is carried back at the speed of the ground (`stride`, with `front + back = speed × stance × duration / 0.88`, so nothing slides); it leaves heel first and toes last, far behind.
- In the swing the knee leads the foot: the heel comes up behind, the thigh brings the knee through, and the shin swings out only at the end, the foot drawn back as it comes down. A foot that travels forward low and straight-legged is a march.
- Off the ground the foot is still going back as fast as the ground was: it lifts first and comes forward after (`strideThrown`'s `carry`). A foot that turns round in the frame it leaves the ground drags its toes and snaps the knee: the heel goes on rising through the toe-off (the walk's `pitch` peaks after it), so the leg is already folding as the foot lets go, and no leg is ever quite straight (`npx tsx scripts/dev/reach.ts Walk` prints how near each is; a leg at its full length snaps as it comes off it).
- A run is open while it is in the air: the leg that pushed trails behind the body and the other is already out ahead, and they pass each other over the foot that is down. With the legs passing in the air and the trunk upright it is a prance on the spot, however right its speed is. The trunk leans with the speed (a run 20 degrees at the pelvis, a sprint 26), which is also what lets the leg trail without the hip being bent back further than a hip goes.
- The hips are lowest just after each foot takes the weight and highest between (a walk: over the standing leg; a run: in the air, by `flight`). The pelvis drops a few degrees on the side of the leg that swings and turns about 8 degrees with it; the chest turns the other way by no more than twice that, and the head stays on the road.
- The arm goes with the other leg, the elbow opens on the way back and closes coming forward, and the forearm is a moment behind the upper arm. A runner's elbows are near a right angle and go back past the ribs.
- Faster means a longer stride, a shorter stance, more lean and more air; not the same walk played quicker.

## A body that bends as a body does

No joint goes further than a supple, trained body takes it, with a tenth or so on top for figures that are athletes
drawn large. The ranges are a table in `src/anim/limits.ts` (`JOINT_LIMITS`, and the comment over it with what a body
really does): neck, spine, collar, shoulder, elbow, forearm, wrist, hip, knee, ankle, toes. Every bone rests unturned
in the T-pose, so a bone's own rotation is the joint's angle: `measure` takes each apart into the turns anatomy names
(a hip's `flex`, `out` and `roll`; an ankle's `point`, `roll` and `turn`), `strains` gives the ones that are out and
by how much, `withinLimits(flexoid)` the same of a live skeleton, whatever has been laid over its clip.

The solver holds to them (`Solver.solve`), softly: a turn is untouched until 9 degrees from the end of its range and
eased over those, so nothing stops with a corner. What it does depends on what the joint is holding:

- **Spine and neck** are brought in before anything hangs on where the chest is, each bone keeping its share.
- **A leg** is solved to its foot, and the foot stays where it was put. Where the shin comes too far over the foot
  (a deep squat on flat feet) the heel is let up about the ball, as a body does; where the thigh would be wrung in
  its socket the knee is swung round the line from hip to ankle; a knee folds to 160 and no further. **A leg turns
  at the hip**: a foot turned further from its knee than an ankle turns of itself (`ANKLE_TURN`, 15 degrees) has the
  knee swung after it, as far as the hip goes, so a stance with the feet turned out has the knees over them. Only a
  foot that is rolled or turned on its shin as no ankle goes is itself turned (in the air, lying, kneeling).
- **An arm posed by its angles** (`p.arm`) is brought in whole: no further behind the body or across it, not wrung,
  the elbow a hinge, the wrist within its bend.
- **An arm sent to a point** (`p.reach`) keeps its wrist there: the elbow is swung round the line from shoulder to
  wrist where the upper arm would be wrung, and folds to 162. Where the upper arm has to point (behind, across) follows
  from the point and is the clip's to get right. A hand turned to a handle shares the forearm's turn between the
  elbow's bone and the wrist's so that the wrist keeps a bend a wrist has, and is not turned after that: its grip
  stays on the thing.

`npx tsx scripts/dev/limits.ts` lists every clip that leaves a range, worst first, on the usual body and a small one
with a big head; with clip names it lists those, and the turns nearest their ends. `--asked` switches the solver's
holding off (`limiting.on`) and shows what the clips themselves ask for: a clip high on that list is being held back
a long way and wants a look on a strip, and where it is a foot on the ground or a hand on something, a new pose
rather than the solver's. A new or changed clip must print nothing without `--asked`.

What is left to whoever lays something over a clip at run time (a planted foot, a carried thing, a climb, a rag
doll): `clampSpine`, `clampNeck`, `clampArm` (`clampShoulder`, `clampForearm`) and `clampFoot` take the bones' own
rotations and bring them in, and `withinLimits` says what is out.

## Arms that keep out of each other

The solver ends every frame with `apart` (`pose.ts`): where a forearm, a palm, the fingers or the thumb of one arm are inside those of the other, both arms are turned at the shoulder, a little each, until they only touch; and a forearm or a hand that is inside the chest is turned out of it the same way. Fingers may lie between fingers, and round a hand or an arm they may sink in a little: that is what a grip and a fold look like. So a clip cannot put one hand through the other, but the pass only makes room, it does not make the pose: two wrists asked to the same place come out side by side, not as a two-handed grip. Say where each hand really is (the pistol's second hand beside the first with its fingers round the front, the folded arm that lies over the other one further forward and higher).

`npx tsx scripts/dev/glitch.ts Walk` (or `go 1.28` through `Locomotion`, `go+feet` with the `Planter` too) lists the hardest changes of speed of each bone and when: a snap in a loop, a knee that jumps, a foot let go late show as one moment far over the rest.

`npx tsx scripts/dev/hands.ts` lists, for every clip, how deep one arm is in the other and when; a new clip with both hands near each other should be under about 2 cm there, and is looked at close up: a sheet cell takes `"z": 0.36` (and `"x"`, `"y"`, in body heights) to put the camera on hands held out in front.

## Gaits, and what is taken out of them

- `Jog`, `Run` and `Sprint` are `runner({...})` in `gait.ts`: one pose function from a handful of numbers (stride time, the share of it a foot is down, where the foot lands and leaves, how high things are thrown, how far the leg trails). A new running gait is a new set of numbers; `front + back` must be `speed × stance × duration / 0.88` or the feet slide. Each is a string of leaps: the foot is down 0.27, 0.19 and 0.13 s and the body in the air 0.12, 0.18 and 0.17 s a step, so a step is 0.94, 1.33 and 1.70 m at 2.4, 3.5 and 5.3 m/s where the leg under the body covers only 0.65 m of it. How far the hips give over the foot is not a number to set: it follows from the time in the air, so that the spring throws the body as fast as it then falls (7, 10 and 8 cm up and down).
- `npx tsx scripts/dev/stance.ts Run [preset]` follows one foot over the ground with the body moved at the clip's own speed: step, time down, time and distance in the air, the hips' rise and fall, and how far the toes travel while they are down (2.6 cm at a walk, 3 at a run, 4 at a sprint: the leg at its longest behind the body). `scripts/dev/glitch.ts` lists the hardest changes of speed bone by bone; a walk's knees and feet are at 9 to 16 there (a clip is baked at 30 frames a second and the tool reads four times what one frame's change comes to), a run's at 25 to 30, a sprint's up to 60 where the folded leg whips through.
- **The body shows in the gait.** `bakeClip` sets `pose.manner` (`manner.ts`: `old` from `stoop`, `heavy` from waist and belly, `young` from a child's proportions, each 0..1) before the clip's function runs, and `reset()` leaves it. `Walk` and the runners read it. A clip marked `paced: true` scales its stride by `paceOf(manner)`, and its baked `userData.speed` is this body's, not `CLIP_INFO`'s: anything that moves a character must read the speed from the baked clip. A stride function that depends on the pace is wrapped in `paced(...)` so it is built once per pace.
- **A jump without stopping** is `leapFrom({ gait, stride, off, down, air })`: the gait as it is up to the moment its left foot pushes off, the same gait hanging at that moment of its stride while the body is in the air, and the gait again from where the right foot comes down. It takes charge of the hips from the push to the end of the landing step (a flight between, coming down a little higher than it left, on a leg that reaches), and lifts the feet with the body. `Hop`, `Leap` and `Bound` are that out of `Walk`, `Run` and `Sprint`. The clip begins as the gait does, so it can be started part-way in (`play(name, { at })`) at whatever moment of the stride the gait has reached, mirrored if it is the right foot that is down.
- `Locomotion` (`src/locomotion.ts`) does that bookkeeping: gait by speed with a little hysteresis, the pace of the clip fitted to the speed, a change of gait at the same phase, leaps and rolls started at the right moment and handed back in step. The preview's World view walks on it.

## The face of a clip

A clip says what the face does while it plays, as it says its moments: rows in `FACES` (`src/anim/face.ts`), a list for every clip, and the type checker refuses a clip without one. `Expression` wears them beside the mixer (`src/expression.ts`; "The moving face" in `ARCHITECTURE.md`); no bone track is involved, and a game that would sooner drive the face itself sets `expression.acting = false`.

```ts
Punch: blow('effort'),
Hit: [[0, 'wince', { ease: 0.02 }], [0.3, 'pain', { amount: 0.7, ease: 0.1 }], [0.55, 'angry', { amount: 0.6 }]],
Jump: [[0, 'focus', { look: [0, 0.3] }], [['leap', -0.16], 'effort', { ease: 0.05 }], [['leap', 0.08], 'ooh', { amount: 0.7 }], [['land', -0.03], 'wince', { amount: 0.6, ease: 0.03, look: DOWN }], [['land', 0.28], 'breath'], [1.6, 'calm']],
Walk: over(10, [0, 'calm'], [2.5, 'curious', { look: [0.8, 0.1], amount: 0.6 }], [3.6, 'calm'], [5, 'smile', { amount: 0.6 }], …),
```

A row is `[when, expression, more]`, and holds until the next:

- **when**: seconds into the clip, or one of the clip's marks and seconds from it (`['strike', -0.13]`; a third number takes a later mark of that kind). A face that hangs on a mark stays right when the clip is re-timed, and `clipFace` throws at load for a mark the clip does not have. In a loop the last row runs on into the first, so its rows need not begin at 0, and a row that repeats the one before it across the wrap is one row too many.
- **expression**: a name from `EXPRESSIONS` (`src/expression.ts`). Where the fitting one does not exist, add it there: a mix of the head shapes, looked at on a sheet (`"face": { "as": "name" }`) on a broad face and a narrow one.
- **more**: `amount` (0 to 1: most everyday looks are 0.5 to 0.7 of the named one, which is drawn at full strength), `look` (`[to the character's left, up]`, each -1 to 1: where the eyes go, for a clip whose hands or feet are somewhere to look at), `dart` (how restless the eyes are: 0 a stare, 3 a fright), `talk` (the mouth works at words), `blink` (the eyes blink as it begins), `ease` (seconds to get there, 0.08 unless said: 0.02 to 0.05 for a blow, 0.3 and more for a mood).

`over(rounds, …)` is for a short loop: its face goes round once in so many rounds of the clip, and its times are in rounds (`Walk` is a second long and wears a face that changes over ten; `Idle` over three). Without it a walk would glance to the same side once a second. `blow` is a blow given (set, the face of it from just before the mark, what is left after), `stroke` a stroke of work that repeats, `fetch` a hand going to a pocket and the eyes with it (or away, where the place is behind the back), `lines` eyes along lines of print.

What makes a face read:

- **It changes.** One look held for the length of a clip is a mask. Every clip but the T-pose has more than one row, and the test insists.
- **It leads the body.** The eyes go to a place before the hand does, the face sets before the blow (`blow` puts it 0.13 s ahead of the `strike`) and lets go after, and a landing is winced at a moment before the feet are down.
- **The eyes are half of it.** Give a clip that handles a thing a `look` at the thing, a clip that waits a glance aside now and then, and a stare (`dart: 0`) where someone aims. A look in a row beats `lookAt` from the game, so do not pin the eyes where nothing needs them.
- **Exaggerate.** This is a comic: `rage`, `shock` and `strain` at full strength in the clips that earn them.

`npx tsx scripts/dev/faces.ts out.json MyClip OtherClip` writes a sheet of eight moments of each clip's face, close up and from in front of the head wherever the clip has turned it (`--yaw 30` for three-quarters, `--config` for another person); look at it for every clip written or changed. A cell of your own can ask for the same with `"face": { "act": true }`, or `"act": 3` for the fourth round of a loop.

## Adding a clip


1. Add the definition to the fitting set (`story.ts`, `moves.ts`, `social.ts`, `combat.ts`).
2. Add its name to the `ClipName` union in `clips.ts`, on the line of its group.
3. Optionally give it finger defaults in `HANDS` (`[left, right]` curl).
4. Give it its moments in `MARKS`: a `step` for every foot that comes down, the `strike` or `launch` of an attack, `reach` and `release` where a hand takes a thing and lets it go (the same times as `from` and `to` in `HELD`), `take` and `stow` where a thing leaves its place on the body and comes back to it. `npx tsx scripts/dev/marks.ts MyClip` prints what the feet and the hands do: when each foot is asked to plant and is seen to, when each hand and foot is fastest and furthest out, and a table over time. A blow is marked where it would meet something, a frame or two after the limb is fastest, not at the end of the follow-through.
5. If it sits on something the game brings, give it an entry in `SEATS` (`on`: chair, ground or saddle; `desk` where the hands work on a table top, which then comes out as a contact as well). The contacts then come by themselves for every body; `npx tsx scripts/dev/seats.ts` prints them, and a sheet cell with `"seat": true` draws a chair, a wheel or a mount from them to see whether the figure sits on it.
6. If its arms and head would read over a walk (a greeting, a thing done with the hands at chest height or at the head), look at it there: a sheet cell with `"anim": "Walk", "over": "MyClip", "overTime": 1.2`, from the front and the side, and over `Run`. If it does, add it to `GESTURES` with the part it gives: one arm when the other only rests or goes to the hip, the head alone when the arms do nothing, `'upper'` (the spine and the chest as well) when a hand has to find a place on the body itself.
7. Say what its face does while it plays, in `FACES` (`face.ts`, and "The face of a clip" above): the type checker refuses a clip without an entry there too. Look at it with `scripts/dev/faces.ts`.
8. Decide what it brings about in someone else, and write it down in `RESPONSES` (`respond.ts`): the type checker refuses a clip without an entry there. A clip done at a second flexoid (a blow, a greeting, a thing held out, a threat) lists the clips that one can answer with, each as what it is (`struck`, `guard`, `evade`, `join`, `answer`), where a blow lands, and how far apart the two stand; the start of the response is worked out from the marks of both (a `struck` on the `strike`, a `reach` on the `reach` or the `release`). A clip that takes nobody else gets an empty list. Where the right answer is a clip that does not exist, make it, or leave a comment on the entry saying which is missing. Then look at the two together in the preview's Duo view, which offers exactly the clips that have responses.
9. Look at it: a contact sheet of the clip at six or eight times across its duration, from the front and the side (`npx tsx scripts/dev/strip.ts strip.json MyClip` writes that spec, a row for each angle), on the default body and on `Bruiser` or a small body, and one cell at each mark's time. Hands inside the torso and knees bending backwards only show in pictures.
10. `npx tsx scripts/dev/body.ts MyClip`: what the clip asks of a body with weight (see above), with nothing under its line when it asks nothing a body cannot do.
11. `npx vitest run -t "bakes every clip"` (finite, loopable keys on every body), `-t "moves as a body with weight can"`, `-t "says how the character moves"`, `-t "plays and keeps feet on the floor"`, `-t "the moments of a clip"` (a footfall the clip does not mark fails here, and so does a mark where no foot comes down), `-t "what a second flexoid can do"`, `-t "the face a clip asks for"`.

A sheet of one clip over time:

```json
{ "cols": 8, "w": 300, "h": 520, "cells": [
  { "config": "Scrapper", "anim": "Slash", "time": 0.0, "yaw": 30 },
  { "config": "Scrapper", "anim": "Slash", "time": 0.15, "yaw": 30 },
  { "config": "Scrapper", "anim": "Slash", "time": 0.3, "yaw": 30 }
] }
```

## Baking

`bakeClip(name, rig, precision = 0.1, kept = [], mirror = false)`:

1. Samples `fn` at 30 fps; `Solver.solve(pose)` turns the controls into a local rotation per bone and a hips position, solving both legs and any reaching arm.
2. `solveCape` runs a small pendulum chain for the four cape bones: hung from the shoulder blades, dragged by the motion and by the clip's `speed`, kept behind the back, the seat and the swinging legs. Loops are run several times so the cape is in its cycle when the clip starts. The result is ordinary bone keys, so capes move in every engine without a cloth simulation.
3. Keys are thinned: a key is dropped when interpolating its neighbours stays within `precision` degrees (about half a millimetre of hips travel per tenth of a degree). A bone that never moves keeps two keys. `precision = 0` keeps every frame.
4. A hand whose clip called `p.grip` gets a track for its grip point after the bone tracks, thinned the same way.

A gait (a loop with a `speed`) swings what hangs at a hip: `hipSwing` in `clips.ts` turns `LeftHipGear` / `RightHipGear` after the pose function, for each that carries one of `kept` that is not `inside`, by 1.5° + 2.2° a metre a second of the clip's `speed` and never more than 9°. A thing that hangs where the bone is (within 6 cm of it: the scabbard) goes to and fro about the bone's X once a stride, back as the leg of its side goes back, the two sides half a stride apart; one that hangs further round the belt (the canteen, the radio, the flashlight) turns about the line from the bone to its place, outward only and at one and a half times that (6° at a walk, 13° at a run: less cannot be seen across a street), twice a stride, after each footfall, so it never swings into the thigh and its hanger stays where the belt has it. `swings(name)` says which clips do it, and `Flexoid.clipKey` bakes those per set of carry points as it does a draw.

`kept` is the outfit's carry points, for a clip with `carry`; `mirror` bakes it for the other hand.

`Flexoid.getClip(name)` caches the baked clip per skeleton, per handedness and, for a clip with `carry` and for a gait, per set of carry points; changing a body slider, or the part a playing draw takes its thing from, re-bakes the playing clip and resumes it at the same time.

## Limits

- Clips are in place; root motion is the game's job, using `speed`, `heading`, `turn` and `ends`.
- No props are animated, only the grip points they go on and, in a draw, the turn that keeps a blade in its scabbard on the way out. The second hand of a two-handed tool is near the haft, not solved onto it.
- A clip's face is a list of named expressions with times, worn by `Expression` beside the mixer; it is not keyed shape by shape, and it does not cross-fade with another clip's as bones do: the face eases from whatever it was to what the new clip asks. No clip has visemes: `talk` in a row is a mouth that works at words, not at these words.
- No blending between two clips beyond a cross-fade, and no additive layers. `Flexoid.play` keeps the fades itself (`blend`): everything that still has some of the body goes out, from as much as it has, in the time the new clip comes in, so clips asked for one right after the other neither leap in nor leave a third to go out in a time of its own.
- The cape solver knows only wind from ahead and the body's own motion.
