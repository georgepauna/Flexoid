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

## What comes the other way (designed for, not built)

- **Blows.** A thing that hits a flexoid makes a `Contact` with a `blow` on the bone it struck (the preview's `Impact`
  is already this in other words). They go into a `Balance` (the type is in `contact.ts`): the push not yet caught and
  how far the weight is off the feet. Little: leaned into (`leanTrunk`, and the planter's hips). More than the feet
  cover: a catch step, which is the planter's shuffle made deliberate: a foot let up and put down under where the weight
  is going. More than a step can catch: down.
- **Rag doll and getting up.** Down means the bones are handed to a small physics of their own (a dozen bodies on the
  rig's joints, hinge limits from the same tables the solver uses, colliding with `Terrain.ground`), which is another
  owner of bones in the sense above: the mixer's weight goes to zero, the doll writes them. Getting up starts from
  however it lies: a pose match against the first frames of the get-up clips (face up, face down, on a side) and a
  blend from the doll's pose, the planter taking the feet as they come under it.
- **Falls.** The same `Balance`: a landing is a `blow` from the ground on the feet with the body's own speed; small is
  taken in the knees (`Land`), with forward speed rolled out of (`Roll`, already wired in the preview), large is down.
- **Each other.** `Room` (in `contact.ts`) is a body's capsule and where it is going. For a pair whose capsules would
  overlap within the next half second: how much of their paths overlaps says what happens. A graze: each leans away and
  turns its shoulders (`leanTrunk`, a yaw of the chest) and neither slows. A partial overlap: both are pushed apart
  sideways in proportion to the other's mass and slide past (a `Contact` with a small `blow` each, so the heavier one
  gives less). Head on: both stop, with a `Stagger` for the lighter if the closing speed is a run's. The separation is
  the game's to apply to the roots; the planter then keeps the feet honest through it.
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
