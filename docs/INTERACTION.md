# A flexoid and the world

How a character touches what is around it, for whoever changes that code. The clips are drawn on the spot, on level
ground, for one body speed; everything here is what takes them the last of the way to a real place at run time. It lives
in `src/world/` and builds on `Locomotion` (`src/locomotion.ts`) and `reachTo` (`src/anim/reach.ts`). The preview's
World view (`demo/preview/doing.ts`, `climb.ts`) is the worked example and the place to look at it.

## The idea

**Active and reactive are one record.** A `Contact` (`contact.ts`) is one touch between a bone and something else: a
heel on a tread, a fist round a rung, the tip of a crutch on the floor, a bar in the chest, another flexoid's shoulder.
What the body does to the world is a contact that `holds` (`pin`: the point stays and the bone may turn about it; `fix`:
no turning; `slide`: free along a line), what the world does to the body is one with a `blow` (direction, speed, mass),
and many are both. The controllers below publish the contacts they keep (`planter.contacts`, `climb.contacts`); the
things that will answer blows read the same record.

**The game owns the world; the library asks.** `Terrain` is three functions a game gives: `ground(x, z, from)`,
`motion(x, y, z)` (the ground itself moving: a belt, a turning floor) and `near(at, reach)`, which lists what is there
to use as plain data: `Stairs`, `Ladder`, `Ledge`, `Carryable`. The library keeps no scene of its own and no physics.

**The game owns where the character is; the controllers say where it should be.** Each controller is driven the same
way, round `flexoid.update`:

```ts
controller.update(dt, ...);          // decides; may give `at`, `yaw`, a speed
root.position / rotation set by the game
flexoid.update(dt);                  // the clips
feet.update(dt); controller.pose();  // the last of the way: feet onto the ground, hands onto what they hold
```

Run-time posing is laid over what the mixer wrote and taken off again the next frame (`clipsOwn` / `madeOf` in
`legs.ts`; `reach.ts` does the same for arms): a mixer writes a bone only when its clip's value changes, so a change
left in a bone would otherwise be built on. **One owner per bone per frame**: the planter has the hips' height and the
legs, `reachTo` an arm, `leanTrunk` the `Spine` (the carrier calls it, and takes other people's lean as `carrier.lean`).

## What there is

| Piece | File | Does |
|---|---|---|
| `Contact`, `Terrain`, affordances, `stairsGround` `stairsSlope` `onTread` `onRung` `ledgeWay` `carryWay` | `contact.ts` | the records and the arithmetic on them; no three.js objects but vectors |
| `stepTo` / `stepEnd`, `leanTrunk`, `shiftBone` | `legs.ts` | an ankle to a point (knee in the plane the clip has it, foot turned as the clip has it), the trunk leant, a bone moved |
| `Planter` | `plant.ts` | feet held where they come down; ground under each foot; treads; hips let down |
| `LadderClimb`, `LedgeClimb` | `climb.ts` | a ladder with every hand and foot on a rung; onto a ledge by its height |
| `Balancer` | `balance.ts` | what a blow, a wind or a drop does to a body: taken standing, caught in steps, or down; moves and plays nothing itself |
| `Ragdoll` | `ragdoll.ts` | gone limp: points and sticks falling on the ground, the bones turned after them, and how it lies for getting up |
| `Carrier` | `carry.ts` | pick up, carry in one hand, both arms or hugged, put down; lean and stride by load |

### Feet (`Planter`)

Per foot, each frame: is it down (the ball within a centimetre of the floor the clip stands on, or the heel with the
toes still up), and on which point. A foot that comes down is held to the place in the scene where it came down, by the
**heel** while that carries it and by the **ball** once the heel is up; going from one to the other it is held from
where it actually is, so nothing jumps. It may turn about either point: when the body turns over a planted heel the
sole stays as it was put (up to about 50 degrees), and on the ball it comes round again. The offset between where the
clip has the foot and where it is held is what the leg is re-solved for (`stepTo`); once the clip lifts the foot the
offset fades in 70 ms. This is what removes the slide of a clip played faster or slower than it was drawn, of one gait
fading into another, and of turning, and it is what lets a stride be **shorter than the clip's**: `Locomotion.stride`
plays the legs at the cadence of a full stride while the body goes slower, and the planter keeps each foot where it
lands. Measured (`npx tsx scripts/dev/plant.ts [speed] [turn °/s]`): a ball that is down slides 12 cm/s on average as
baked through changes of gait and 2 cm/s planted; 27 against 2 round a bend at a run.

Limits that keep it a body: a foot is held no further than `leash` from where the clip has it; the hips are let down
for a foot left behind by `give` at most, and past that the foot is dragged; a foot the clip is *standing* on that has
been left more than 11 cm behind (the body turned on the spot, a walk faded into a stand) is picked up and put down
again, one foot at a time. The ground under each foot comes from `Terrain.ground` (the swinging foot looks ahead of its
toes, so it clears a riser); the hips ride half-way between the two feet's heights and no higher than both legs reach.
What a foot stands on carries it (`Terrain.motion`). With `planter.stairs` set, a foot that comes down is moved along
the flight so heel and toes are on one tread (`onTread`), eased over a few frames.

It reads only the pose (no baked contact track: a blend of two clips has no track of its own), costs two ground lookups
and two leg solves a frame, does nothing while both feet are where the clip has them, and `on = false` hands the legs
back. The root is taken to be upright with `position.y` at the floor the clip stands on.

### Stairs

No clip of their own. The game finds the flight under the body (`near`), gives it to the planter, sets
`Locomotion.stride` to a tread a step (`2 * run / (walk speed * walk duration)`), holds the speed to a brisk walk, and
puts the root on `stairsSlope` (the line through the noses of the treads) so the body rises evenly while the feet go up
in steps. Up the flight the trunk leans into it (`leanTrunk`). Down is the same thing the other way.

### Ladder (`LadderClimb`)

The `Climb` clip gives the body; the controller turns it by the height climbed (two rungs to a loop for a grown body, one
for a small one, whatever the spacing) and takes each hand (`reachTo`) and foot (`stepTo`, the ball on the rung) to the
rung it is on or on its way between two. A foot below the first rung is on the ground; a hand above the last is on the
rail. On from the ground at the foot; off at the top by a step onto the floor there. `update(dt, -1)` comes down again.
Not done: getting on from the top.

### Ledges (`LedgeClimb`)

`ledgeWay(height, body)`: under 0.22 of the body's height it is a **step** (walk: the planter puts the feet on it);
under 0.62 a hop onto it off both hands (`ClimbUp`, drawn for 0.8 m: the root is moved by the difference while the body
is in the air, and the hands are taken to the real edge); under 0.98 a pull-up (`Mantle`, joined at the moment its feet
are at the real ground); under 1.52 a jump for it first (`Jump`, then `Mantle` from the hang). Past that, null. The
clips are drawn for one height: the character is put where the clip's ledge is the real one (`Mantle`'s is 2.2 m above
and 0.1 m ahead of its root), which is what puts hands and feet on it. While one clip fades into another whose root is
elsewhere, the root goes from the one place to the other in step with the fade: the two poses then agree in the scene.

### Carrying (`Carrier`)

`carryWay(thing, body)` picks **hand** (small and light, or it has a handle), **arms** (a box) or **hug** (too wide or
tall for the arms), and a `load` 0..1 from the mass against the body's. One hand: `PickUp`, the hand taken to the top of
the thing, then the fist closed (`hold` on a stand-in) and the thing hung under the hand. Both arms: `Lift` (down on the
knees, a hand to either side, up with the legs), then the arms of `Carry` as a gesture over whatever the legs do, the
hands taken to the thing's own sides (or round onto its far face), the thing set against the belly (or the chest).
`put()` is the same clip played backwards. The trunk leans back by the load. **What the legs make of a load is laid on
at run time, not baked**: `carrier.stride` goes to `Locomotion.stride`, `carrier.pace` caps the speed, the planter holds
the feet. A body's own build is baked into its gaits (`Manner`) because it never changes; a load is picked up and put
down in a moment, and rebaking four gaits for it would cost more than the frame it happens in.

### Each other (`Rooms`, `src/world/room.ts`)

A `Room` is the space a body takes: an upright capsule, where it means to go and what it weighs. `meeting(a, b)` says
how two of them will meet in the next 0.6 s if each goes on as it is going: when they are nearest, how much of the
room the two need side by side is missing then (`overlap`, 0 none, 1 dead centre) and how fast they close. That makes
the kind:

| kind | overlap | what happens |
|---|---|---|
| `clear` | none, or not closing | nothing |
| `brush` | under a quarter | neither slows; each takes the near shoulder back and leans away |
| `slide` | up to 0.7 | each is moved aside before they are level, by its share of the weight (the lighter more), goes a little slower and turns a few degrees round the other |
| `bump` | past that | what goes at the other is stopped; whoever is not going is shoved back by its share of the closing speed |

`Rooms` holds a `Met` for each body and is run once a frame, after every `room.at` and `room.going` is set:

```ts
const rooms = new Rooms(), me = rooms.add(room, 'me');   // room: { at, radius, height, going, mass }
// each frame, after each body has moved as far as `slow` let it:
room.going.set(...);            // what it MEANS to do, not what the last bump left of it (or the bump lets go)
me.yaw = yaw;                   // which way it faces: says which shoulder, and whether the other is in front
rooms.update(dt);
root.position.add(me.push);     // metres, level: no two capsules overlap after this
speed *= me.slow;               // 0..1, eased: best handed to Locomotion as what is asked of the legs
drift.add(me.shove);            // metres a second, the frame of a bump only: the game lets it die away
yaw += me.pivot;                // radians, for one that does not steer itself
flexoid.update(dt);
turnChest(flexoid, root, me.turn, me.lean);   // degrees, eased in and out over a fifth of a second
for (const e of me.events) ...  // { kind, with, speed, at, normal, contact }: once a meeting
```

The push is weighted by mass, leaves a hair's overlap alone (two that stand touching are not shuffled about) and takes
a few rounds, so a third between two finds its room. `planted` makes a body give like one four times its weight (feet
down, not walking); `away` takes it out altogether (it lies on the ground). A meeting is told once, as they touch or
come level, and again only after they have been clear of each other for 0.4 s. The event's `contact` is a `Contact`
with a `blow`: on the chest for a bump from in front, on the near shoulder otherwise, its `speed` the change of speed
the meeting gives that body (closing speed by the other's share of the weight; a third of that for a slide, nothing for
a brush) and its `mass` the other's. It is what `Balancer.hit` takes; `Rooms` itself answers no blow.

`turnChest` (in `legs.ts`, as `leanTrunk`) turns and leans the `Chest` over the clip, so it sits on top of the
`Carrier`'s lean of the `Spine`; `turnHead` does the same for a head that looks at someone.

`steer(me, others, want, care)` is for whoever is not steered by a player: `want` bent round those in the way within
1.6 s, to the side with more room, held back when there is no time left. `care` is how much room it leaves: 1 passes
clear, a half brushes, a third slides past, 0 has not looked (and bumps).

In the preview's World view (`demo/preview/others.ts`) a mechanic stands by the start and a hiker walks a round that
goes straight through where the mechanic stands, with a different `care` each lap; "Show room" in the menu draws the
three capsules (orange while a shoulder is turned, red while stopped). A bump whose blow is over 1.6 m/s is answered
with `Hit`, `Stagger` or `Knockdown`. `npx tsx scripts/dev/meet.ts [speed] [other's speed] [mass] [other's mass]`
prints what a sweep of offsets comes to.

### Balance (`Balancer`, `src/world/balance.ts`)

What a body makes of being struck, blown at or dropped. It moves nothing and plays nothing: it says what happens and
the game does it.

```ts
const balance = new Balancer({ height: flexoid.rig.params.height });
const upset = balance.hit({ bone: 'Chest', at, blow: { dir, speed, mass } }, braced);   // a Contact with a blow
// 'lean': nothing to play, show balance.tilt(yaw) with leanTrunk
// 'step': play upset.clip (mirrored if upset.mirror); balance.update(dt).carry moves the root meanwhile
// 'fall': ragdoll.start({ velocity: upset.velocity, blow }); when it lies: balance.down(), and once balance.canRise:
//         lies(), put the flexoid there, play its clip, ragdoll.release(), balance.rise(); balance.up() when the clip ends
```

- **A blow** adds to `push`, the speed the weight has been given and has not yet caught: the thing's speed, times its
  share by weight (all of it for the world itself, `mass: Infinity`), times how far from the feet it landed (a head or a
  chest is a long lever, a hand gives). Up to `limits.stand` (0.55 m/s on a figure of 1.75 m) it is taken standing;
  up to `limits.step` (2.1 m/s) steps catch it; past that, or with the legs taken from under it (0.75 m/s on a leg), or
  a hard one on the head (3.4 m/s, and it lies longer), it is down. `braced` (0 in the air, 1 standing square) is worth
  a third on both. A smaller body is put off its feet by less (the limits go with the root of the height).
- **A wind** is `shove(accel, dt)`: the same push fed steadily, so a gale that goes on turns into steps (`update`
  gives `stepped` in that frame). The preview feeds it backwards and weakly, so that a body leans *into* the fan while
  the wind itself moves it.
- **A drop** is `land(drop, speed)`: under a third of the body's height nothing, up to about its height taken in the
  knees (`Land`), come down at a run up to 1.75 heights rolled out of (`Roll`), more than that `down` with `out` set by
  how far it fell.
- **The preview** keeps a balance and a doll per body in `demo/preview/footing.ts` (`Footing`), for the player and for
  the two others alike: the bars, the ball, a run into each other and a fall off the tower all go through it.

- **Steps.** A push near the standing limit is a flinch where it landed (`Hit`, `HitHead`, `HitGut`). More, and with
  the body's `facing` given to `hit`, it is steps the way it is thrown: `Stagger` back, `Stumble` forward,
  `StaggerSide` to its left (`mirror` for its right). Each takes two steps out and two home; with a `Planter` running
  the feet stay where they come down while `carry` moves the body over them.

What it does not do: the catch steps are clips, the same two out and two home whatever the push; a blow has no height in it but the bone's; the limits are one set of
numbers for every build but for height; a body that is carrying only drops the thing.

### Rag doll (`Ragdoll`, `src/world/ragdoll.ts`)

A flexoid that is out is handed to a small physics of its own. Eighteen points sit on the rig's joints (hips, chest,
neck, the middle of the head, shoulders, elbows, wrists, hip joints, knees, ankles, toes), each a ball with a share of
the weight. Sticks hold them at the lengths the pose had: the pelvis and the shoulder girdle are stiff pieces, the
spine a stick with soft braces round it (the trunk bends and wrings a little), the head is braced to the shoulders. A
knee folds only forward of the line from hip to ankle and an elbow only back and out of its line, neither quite shut;
a thigh goes a little way back and across and not into the splits; the head stays out of the chest, the arms out of the
trunk, knees and ankles out of each other. Every ball lies on `Terrain.ground` and is rubbed to a stop as hard as it is
pressed down. It is stepped at 120 a second whatever the frame time, so the same start gives the same fall.

```ts
const doll = new Ragdoll(flexoid, terrain);
doll.update(dt);                                   // every frame, after flexoid.update(dt), also while it only watches
doll.start({ blow: { bone: 'Head', dir, speed: 5 }, velocity });
// ... doll.atRest ...
const { on, at, yaw, clip } = doll.lies();         // 'back' -> GetUp, 'front' -> GetUpFront
flexoid.object.position.copy(at); flexoid.object.rotation.set(0, yaw, 0);
flexoid.play(clip, { fade: 0 });
doll.release(0.35);                                // go on calling update; `active` is false when the fade is over
```

- **It starts from the pose and its motion.** While it is not active `update` only notes where the joints are; `start`
  takes what they did over the last frame as their speed (a punch that was on its way goes on), adds `velocity` (the
  whole body's: a throw, a fall) and the `blow` (its speed at the point nearest the bone, a third of it everywhere
  else; cut down at 8 m/s). A ball is no bigger than the room the pose gave it, so a standing foot does not start inside the floor.
- **It is another owner of bones.** The points move, and the bones are turned after them: the pelvis and the chest
  from three points each, the waist half-way between and bent until the chest is on its point, each limb bone turned
  on from where its parent carries it until it lies along its stick (so it keeps the roll the pose gave it), and the
  thigh and the upper arm rolled until the knee or the elbow folds on its own axis. Hands, toes and collar bones keep
  what the pose had; fingers, the cape and the gear bones stay with whoever has them. It writes over the clip with
  `clipsOwn` / `madeOf` (`legs.ts`), the same way `stepTo` does, so nothing else that poses bones at run time (a
  `Planter`, a `Balancer`) should run while it is `active`.
- **Nothing it does adds motion.** Sticks and limits that press against each other would keep a heap churning, so a
  step may not end with more motion than it began with and the weight gave it by coming down. What lies on the ground
  is soft (its motion is taken away, more the longer it has lain), and once the weight has been all but still for 0.4 s
  the doll is `atRest` and no longer stepped. From standing that is 1.2 to 3.5 s.
- **Getting up.** `lies()` reads the chest: facing up it is on its `back` and gets up with `GetUp`, otherwise on its
  `front` with `GetUpFront` (pressed up on the hands, back over the heels into a squat, up). Both clips start with the
  feet where they will stand, so `lies()` gives the place and the turn for the flexoid's object that put the clip's
  first frame hips on hips and head the same way. `release(fade)` then leaves the doll where it lay and takes each bone
  from there to the clip's.
- **Look at it:** `npx tsx scripts/dev/doll.ts [clip] [bone] [dir] [speed] [out.json]` prints the fall (hips, head,
  lowest ball, fastest point, when it rests, how it lies) and writes a sheet spec of the fall and the getting up; a
  sheet cell takes `doll: { after, blow: [bone, x, y, z, speed], velocity, up }` (`demo/sheet.ts`).

- **What is solid.** The terrain is a wall as well as a floor: where its ground stands more than a step (0.36 m) above
  a point's ball, the point is put back beside it, to the last place it was clear, along the one way that does it, so
  it slides along a wall; what is lower than a step it lands on. (The ground is a height and no more, so an overhang is
  a wall to the doll.) And `doll.solids` is a list the game sets and keeps up to date: boxes
  `{ at, size, yaw? }` and upright cylinders `{ at, radius, height }` (`at` the middle of the base, the type is
  `Solid`): a crate, a post, the room of someone standing by. A point is put out of one by the shortest way, the top
  included, and is rubbed on it as on the ground. A solid that moves pushes the doll until the doll is `atRest`.
- **On its side.** A body that lies low and all but still with its chest facing sideways is tipped over (a push on the
  upper shoulder and hip, for 1.5 s at most) onto the nearer of its back and its front, and is not `atRest` while that
  goes on: `lies()` reads a body that is flat. In 252 falls of three bodies none ended on its side (11 did before).
- **Stumps.** A leg or a hand that is missing (`config.missing`) and has no false one on it ends in the doll where it
  does on the body: the point past the cut is drawn in to the stump's end and weighs little, and the foot's points are
  held on it.

What it does not do: other flexoids and things are only there if the game puts them in `solids`, and a doll does
not push them back; a wall is felt at five places round each ball, so a thin post that is only in the terrain can pass
between them; a body that has lain three seconds is let rest with a little motion left in it (a heap can creep), and
some still take five seconds; a heap can still throw a leg up once before it settles; and nothing takes the feet when
the clip stands up on a slope.

## What is designed for, not built

- **More of the rag doll.** The doll and getting up from the back and the front are built (above). Still to come:
  the planter taking the feet as they come under the body, a doll that pushes what it falls against, and a doll that
  is only partly limp (an arm, or a body that still tries to stand).
- **Aids and prosthetics.** A cane, a crutch or a peg is a ground contact like a foot (`part: 'tip'`): the planter's
  loop is per support, not per leg, and wants a third entry with its own down test.

## Adding to it

- A new thing to use: an affordance type in `contact.ts`, the arithmetic beside it as plain functions, a controller
  with `update` / `pose` / `done` and its `contacts`, a test in `tests/world.test.ts` that the hands and feet are where
  the thing is, and the thing itself in `demo/preview/climb.ts` with a case in `Doing.offer`.
- A clip that a controller places must say where its world is in its own comment (the ledge `Mantle` hangs from, the
  spot `PickUp` reaches for): the controller's numbers are those numbers.
- Look at it: `node scripts/dev/world-shot.cjs <prefix> "<steps>"` drives the World view (`at x,z,yaw; stick lx,ly;
  use; wait ms; cam yaw,pitch,dist; shot name; js <code>`) and writes pictures. The software renderer runs the world
  slower than the clock, so wait generously.
