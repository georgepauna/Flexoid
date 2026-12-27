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
| `Aimer`, `Pointer` | `aim.ts` | the trunk turned until what a hand holds points where it is told; the same for whatever a clip sends off or strikes with |
| `Watcher` | `look.ts` | the head turned to a point and kept there, the chest helping if asked |
| `LadderClimb`, `LedgeClimb` | `climb.ts` | a ladder with every hand and foot on a rung; onto a ledge by its height |
| `Balancer` | `balance.ts` | what a blow, a wind or a drop does to a body: taken standing, caught in steps, or down; moves and plays nothing itself |
| `Ragdoll` | `ragdoll.ts` | gone limp: points and sticks falling on the ground, the bones turned after them, and how it lies for getting up |
| `Carrier` | `carry.ts` | pick up, carry in one hand, both arms or hugged, put down; lean and stride by load |

### Feet (`Planter`)

Per foot, each frame: is it down (the ball within a centimetre of the floor the clip stands on, or the heel with the
toes still up), and on which point. A foot that comes down is held to the place in the scene where it came down, by the
**heel** while that carries it and by the **ball** once the heel is up; going from one to the other it is held from
where it actually is, so nothing jumps. **The sole stays turned as it was put while the body turns over it**, and the
leg makes that up as a leg does, in this order: the thigh turns in its socket, knee and all (`stepTo`, to the end of
the hip's `roll`); then the ankle the little it turns of itself (`ANKLE_TURN`, 15 degrees); and only when both are
spent does the foot come round, on its ball with the heel let up a little (on its heel if the toes are up), so that
one end of the sole stays where it is and the sole is never dragged flat. A foot the clip stands on that is left
turned more than 18 degrees from the body is picked up and put down again, one at a time, so a turn on the spot is
a shuffle round. In the air the foot comes back to where the clip has it. The offset between where the
clip has the foot and where it is held is what the leg is re-solved for (`stepTo`); once the clip lifts the foot the
offset fades in 70 ms. A foot leaves the floor before its toes do: as soon as the clip stops taking the ball back
under the body it is let go and lifted two centimetres clear, and not held until it has been dragged a hand's breadth
(which was a knee that jumped once a step). One that
goes ahead of a body on its way is stepping too, however low it is: the first step out of a stance. This is what removes the slide of a clip played faster or slower than it was drawn, of one gait
fading into another, and of turning, and it is what lets a stride be **shorter than the clip's**: `Locomotion.stride`
plays the legs at the cadence of a full stride while the body goes slower, and the planter keeps each foot where it
lands. Measured (`npx tsx scripts/dev/plant.ts [speed] [turn °/s]`): a ball that is down slides 6 cm/s on average as
baked through changes of gait and under 1 cm/s planted; 27 against 2 round a bend at a run. What the legs do while the body
turns is `npx tsx scripts/dev/turn.ts [speed] [turn °/s] [--trace]`: how far each thigh is turned in its socket and
each foot on its shin, how much the sole of a foot that is down turns in a frame, and how far the end it stands on
slides. To look at it, a sheet cell takes `"walk": { "speed": 1.2, "turn": 60, "time": 2.3 }`; `"slope": [20, 0]` in it (degrees up ahead and
up to its left) lays a slope under the figure, `"steps": [0.18, 0.3]` a flight (metres: rise and run).

Limits that keep it a body: a foot is held no further than `leash` from where the clip has it; the hips are let down
for a foot left behind by `give` at most, and past that the foot is dragged; a foot the clip is *standing* on that has
been left more than 11 cm behind (the body turned on the spot, a walk faded into a stand) is picked up and put down
again, one foot at a time. The ground under each foot comes from `Terrain.ground` (the swinging foot looks ahead of its
toes, so it clears a riser); who stands has the hips half-way between the two feet's heights and no higher than both legs
reach.
Ground further under the floor the clip stands on than a step goes down (`planter.drop`, 0.45 m at 1.75 m) is no
ground to a foot: it stays where the clip has it (put down there, both legs went straight down into every gap the
body was over), and whoever moves the character lets it fall.
What a foot stands on carries it (`Terrain.motion`).

**On a slope** the sole is laid to the ground, from three to five heights under it (`slope`: straight to within 1.2 cm and
no steeper than 0.75, otherwise it is an edge or a stone and the sole stays level), and in the air to the ground it comes
down on. **On steps** a foot that comes down looks along the way it points, up to 20 cm each way, for the nearest place
where heel, middle and toes are on one level (`tread`), rather one near the height the hips go by than one two steps off, and
on the way up rather the one it was already carried over. A foot whose ankle bends no further, the knee far over the toes,
goes onto its ball; one that has pushed off does not come down again before the clip has had it in the air.
It finds treads by the ground alone; `planter.stairs` need not be set, and the stride need not fit the flight, though one of
a tread or two a step looks best (`Locomotion.stride`). On both, a body on its way carries its hips at the
height of the ground it went over of late (0.25 s), as evenly as over a floor, and the legs make up the rest: the knee
gives for the foot above that, and for the one left behind the **heel comes up** about the ball as far as the leg is short
(`push`, 40 degrees over what the clip does), the toes staying flat. Past that the foot comes along or is let go. A foot
that has not got to its place yet has no contact, so `contacts` are what bears weight. The body is to be moved evenly:
along the slope, along `stairsSlope`, and over a single step in a ramp about a stride long, as a capsule that is smoothed
goes; a root that jumps a whole step in a frame leaves the feet a few frames behind.
Measured at 20 degrees up, down, across and at a slant, on a flight of 18 by 30 cm and over single steps of 18 cm, with
`Idle`, `Walk` and `Run`: what bears weight is within 2 cm of the ground on an ordinary, a small and an old body, and
within 2.5 on a big heavy one over single steps.

It reads only the pose (no baked contact track: a blend of two clips has no track of its own), costs some five ground
lookups a foot and two leg solves a frame (a slope or a step a few solves more), does nothing while both feet are where the clip has them, and `on = false` hands the legs
back. The root is taken to be upright with `position.y` at the floor the clip stands on.

### Stairs

No clip of their own. The game finds the flight under the body (`near`), sets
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
thing set against the belly (or the chest, and no lower than the thighs let it). `put()` is the same clip played
backwards. The trunk leans back by the load.

- **From the side one is on.** `Carrier.stand(thing, from, height)` gives the place and the facing to take a thing
  from where the character is: square to the nearest of its four sides, its near side 0.43 m ahead of the feet (the
  knees of the squat come that far; 0.3 m for one hand). `take` reads how the thing lies to the body and keeps it so:
  it is turned by the least that squares it to the body, 45° at most, never round, and put down the same way.
- **The hands.** A palm flat on either side, low and near its back, the fingers along it and the thumb up. The place
  on the side and the side the elbow is on are searched together each frame (five places towards the shoulder, nineteen
  elbows) for the arm that is least in the box and nearest where an arm hangs; `reachTo` takes the wrist there with
  the hand's turn and the elbow's side given (`how`). The hands come to the sides from outside and close on them.
- **Too wide for that** (wider than the elbows can get round: 0.75 m for a figure of 1.75 m, less for a child): it
  lies on the forearms, the palms up under it and the elbows by the sides, its bottom at elbow height. On the floor it
  is taken by its near bottom edge, and the hands go round the edge and under as it comes up.
- **Up before in.** The thing rises over the first part of the lift and comes in to the body over the last, so that
  it passes above the knees and not through them.
- **Measured:** `npx tsx scripts/dev/carrybox.ts [body|all] [w,h,d,kg|all] [yaw°]` lifts, carries round a bend and
  puts down, and prints the deepest any arm, hand or leg gets into the box. Six bodies by twelve boxes: 2.3 cm at
  most (a finger joint, a forearm's skin), 2.8 cm for the Orc's hands as they let go. **What the legs make of a load is laid on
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

### Hands on each other (`Toucher`, `src/world/touch.ts`)

A spot on a body is a `BodySpot`: a tube of the rig, how far along it and how far round, and how far off the skin; or a closed hand (`gripL`,
`gripR`). It is taken on the tube's own surface and carried by the tube's own weights, so it is the same spot on every body and in every pose.
`TOUCHES[clip][the other's clip]` says which hand is where from when to when. `Touch.was` is where that spot is when both are 1.75 m tall: what
the clip's hand does about it (wiping, pressing, winding a cord) then goes on, moved to where the spot really is. Without it the hand stays on the spot.

A hand is laid with its palm on the skin and its fingers round what is there: along the way it came on a trunk or a head, across an arm or a leg
(`BodySpot.across`). A hand on a hand is of two kinds. With `meet` 0 the other's lies still, in a bed or a lap, and is covered or taken from the
side that faces the one who comes. Otherwise the two hold each other, palm to palm, and both arms give: the hold is where both get to, each hand
is turned about as far as the other, and what one arm cannot do the other makes up for, so the two hands never slip in each other. Side by side
the taller one's palm faces back, since a raised arm's cannot. Held hands swing little: the hand of one who walks alone swings by nearly a metre,
and would throw a child's short arm to and fro with it.

`Touch.clasp` in a row of `TOUCHES` is such a hold in a clip (`Handshake`, `HighFive`), halfway between the two; `Touch.by` sends the hand to so far
beside the spot, for a thing that is between two hands (`Take` from `Give`). `partners(clip)` says whom a clip is done with, where that one stands
and how much later they begin, from either side; `RESPONSES` what others can do about it.

The arms go first (`handTo`); where they are too short the trunk leans that way, in three goes and 25 degrees at most, and only for as long as
that takes the hands nearer. A hand on a hand is met before the trunk goes: the other one's arm is taken as far as is missing, so nothing
jumps where the arm just reaches. A hand that would have to go further than 0.4 m from where its clip has it is let go of by 0.65: then the two do not
stand as the clips are drawn for.

`npx tsx scripts/dev/touch.ts HelpUpGive HelpUpTake 1.6 1.9` prints how far each hand is off its spot, and without heights which spot is nearest,
which is what a new row of `TOUCHES` is written from. In a sheet, `beside` with `"touch": true` draws the two with their hands sent.

### Somebody carried, and a thing between several (`Borne`, `src/world/borne.ts`; `Load`, `src/world/load.ts`)

`Borne` belongs to the one who is carried. `BORNE_WAYS` says for each way which clip they play and what the bearer does (a clip, or a gesture over
their steps), which spots of the one lie on which of the other (`on`: the height, and the place across), which come up against which (`mine`, `theirs`,
`out`, `gap`: as near as the two bodies let each other), and whose hands then go where. So it is one table for every size: a child sits as far out on
the thigh as its back is thick, and a tall one lies lower in the same arms. It moves the root alone, never leans it, and goes by the bearer's bones as the
clip has them, before any hand of the last frame. Order: the bearers' `update`, the one who is carried, `borne.update()`. The clips are written
for the bearer's left arm or right shoulder; with the clip of the one who is carried mirrored all of it is on the other side.

Two bearers: the one behind has them under the arms (`BearShoulders`), the other goes `TWO_APART` (1 m) ahead with the legs (`BearLegs`), and it is the
first the body hangs from.

`Load` has handles in the thing's own space, and each is in somebody's hand or on a shoulder (`by`). The thing goes where they have it by least squares:
the middle of the handles to the middle of the hands, turned as they stand round it, sloping as they are high; one that `hangs` stays plumb. Then each hand
goes to its handle, so what does not fit (a short one beside a tall one, a step out of time) is in the arms and not in the thing. A `weight` takes a
handle or lets it go over some frames. `loadOf('stretcher')` is a bier too: four with `BearPole` over a walk, on the `'shoulder'`.

`npx tsx scripts/dev/borne.ts arm lap` prints how deep the two are in each other and how far the hands are off, for several sizes. In a sheet `beside`
with `"borne": "arm"` draws it, `second` the other bearer, and a cell with `load` a thing between several.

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
  `StaggerSide` to its left (`mirror` for its right). (The flinches for the back and the side, `HitBehind` and `HitSide`, are
  for a game that says itself where the blow came from: `Balancer` answers a light push with the three above.) Each takes two steps out and two home; with a `Planter` running
  the feet stay where they come down while `carry` moves the body over them.

What it does not do: the catch steps are clips, the same two out and two home whatever the push; a blow has no height in it but the bone's; the limits are one set of
numbers for every build but for height; a body that is carrying only drops the thing.

### A gun on its target (`Aimer`, `src/world/aim.ts`)

Laid over a clip, or a gesture over a gait, that has a gun in the hands with the hips ahead (`AimGun`). It reads which way the barrel points from the grip point, works out the turn in the scene that brings it, upright, onto the line asked for (`yaw`, `pitch`, and `lean` about the line itself), and gives half of that to `Spine` and the rest to `Chest`: arms, gun, neck and head hang on the chest and go along, so the hands stay on the gun and the eye behind it, and what the hips of a gait put in is taken out in the same step. `clampSpine` has the last word, and what it takes back is `short`. The two bones are kept as `legs.ts` keeps what it lays on (`clipsOwn`, `madeOf`), so it goes before a `Planter` (which needs only the hips) and not together with `leanTrunk` or `turnChest`, which want the same bones. `npx tsx scripts/dev/aim.ts Walk,Sneak` prints how far the barrel is off over a gait, with and without.

### Whatever is sent off or struck with, on its line (`Pointer`, `src/world/aim.ts`)

An `Aimer` that asks the clip what to turn (`aimWay`): the **barrel** of what lies in both hands, the **trunk** with both hands on one thing (a bow, a two-handed blade), one **arm** or **both**. It takes the gesture that came last of those that aim, or the clip under them, and does nothing while there is none, so it can stay set. `pointer.at` is a point in the scene, or `on`, `yaw` and `pitch` two angles. Where the arm of a spell points by itself at its launch is in `AIM_LINES`; a new clip that sends something off by an arm drawn out of a turned stance gets its line there (`tests/laid.test.ts` measures it). Over a gait that arm hangs on another chest than its own, so from 0.3 s before the launch it is brought home onto its line, and given back over 0.35 s after it. What moves slower than 180 degrees a second is kept up with; a jump is eased.

### A head that follows (`Watcher`, `src/world/look.ts`)

`watcher.on` is a point in the scene. The head turns about the way the body lies, so somebody on their back looks around too, and what the clip does with the head goes on over it for a moment: a nod stays a nod. The limits are from the chest (85 to a side, 40 up, 46 down); past 128 the thing is behind and let go of until it is back within 110. `chest` lets the chest take half of what is over 30. After a `Planter` and a `Pointer`.

`watcher.turn(point, seconds)` is a look that takes its time, for a picture that is held on a face. The eyes go at once (`expression.lookAt(point, false, true)`: past their reach they wait in the corner), the head follows 0.15 s behind them at the most and gives 0.4 of its way to the neck, the chest starts as much later again, and all of them are there at the end, from standing still to standing still. A point less than 30 cm from the last is the same look, so it can be said every frame; `turn(null, seconds)` goes back to the clip in the same way.

### Rag doll (`Ragdoll`, `src/world/ragdoll.ts`)

A flexoid that is out is handed to a small physics of its own. Eighteen points sit on the rig's joints (hips, chest,
neck, the middle of the head, shoulders, elbows, wrists, hip joints, knees, ankles, toes), each a ball with a share of
the weight. Sticks hold them at the lengths the pose had: the pelvis and the shoulder girdle are stiff pieces, the
spine a stick with soft braces round it (the trunk bends and wrings a little), the head is braced to the shoulders. A
knee folds only forward of the line from hip to ankle and an elbow only back and out of its line, neither quite shut;
the head stays out of the chest, the arms out of the trunk, knees and ankles out of each other. Every ball lies on
`Terrain.ground` and is rubbed to a stop as hard as it is pressed down. And the points are held to what the skeleton
can do (below). It is stepped at 120 a second whatever the frame time, so the same start gives the same fall.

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
  thigh and the upper arm rolled until the knee or the elbow folds on its own axis, all of it held to the joints'
  ranges as above. Hands, toes and collar bones keep what the pose had; fingers, the cape and the gear bones stay with whoever has them. It writes over the clip with
  `clipsOwn` / `madeOf` (`legs.ts`), the same way `stepTo` does, so nothing else that poses bones at run time (a
  `Planter`, a `Balancer`) should run while it is `active`.
- **A limp body still has a skeleton.** Sticks alone let a back fold double, a thigh lie up along the spine and a foot
  turn right round. So every step the bones are laid on the points *no further than each joint goes* (`turns`): the
  chest against the pelvis by the spine's bend, side bend and twist (`clampSpine`: it is the chest that gives, about
  its own joint, because the pelvis reads its own turn off that joint), the head by the neck's (`clampNeck`), the
  upper arm by the shoulder's (`clampShoulder`), the thigh by the hip's flexion, spread and turn (`clampHip`, in
  `legs.ts`; a straight knee stops it sooner), knee and elbow as hinges with the few degrees of play they have and no
  more fold than they fold (`hinged`), the foot by the ankle's (`clampFoot`), the forearm's turn and the wrist as the
  pose had them (`clampForearm`). Then the points are drawn to where that skeleton has its joints (`settle`): the
  trunk, each limb from its root, each foot from its ankle, each of those moved and turned back as one so that its
  weight goes nowhere (a limit pushes a limb and the trunk apart; it carries neither off). The ground has the last
  word after it, without rubbing (how deep a correction left a point is not how hard it presses). A point that is put
  right loses the motion it had against the way it was put and gains none: a limit stops, it does not throw back.
  The same laying is what poses the body, so what is seen is always inside `JOINT_LIMITS`; and when the heap comes
  to rest, skeleton and points are brought together once more, so that it lies as its skeleton does and out of the
  ground. A leg out straight says nothing of how it is turned about itself: it is turned as its foot is (the hip
  takes most of that). A shin or a forearm left balanced on end on its knee or its elbow, or a trunk that has come to a halt sitting up, is tipped over the way it
  leans. `npx tsx scripts/dev/limits.ts --doll [n]` runs 252 falls (three bodies, three clips, four bones struck,
  seven ways; every `n`th) and prints how many leave a range and where, how long they take to lie still, how far
  the skeleton is from its points and in the ground, and the bones that jump: none of the 252 leaves a range at any
  frame (all 252 did, in 94 % of the frames), and they lie still after 2.3 s on average (2.0 before), 5 s at most.
- **Nothing it does adds motion.** Sticks and limits that press against each other would keep a heap churning, so a
  step may not end with more motion than it began with and the weight gave it by coming down. What lies on the ground
  is soft (its motion is taken away, more the longer it has lain), and once the weight has been all but still for 0.4 s
  the doll is `atRest` and no longer stepped. From standing that is 1.2 to 3.5 s.
- **Getting up.** `lies()` reads the chest: facing up it is on its `back` and gets up with `GetUp`, otherwise on its
  `front` with `GetUpFront` (pressed up on the hands, the hips over the knees, back into a squat, up). Both clips start with the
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
  upper shoulder and hip, for 2 s at most) onto the nearer of its back and its front, and is not `atRest` while that
  goes on: `lies()` reads a body that is flat. A body with a skeleton lies on its side more willingly than a bag of
  sticks: in 252 falls of three bodies 5 still end nearer their side than flat (`lies()` takes the nearer of the two).
- **Stumps.** A leg or a hand that is missing (`config.missing`) and has no false one on it ends in the doll where it
  does on the body: the point past the cut is drawn in to the stump's end and weighs little, and the foot's points are
  held on it.

What it does not do: other flexoids and things are only there if the game puts them in `solids`, and a doll does
not push them back; a wall is felt at five places round each ball, so a thin post that is only in the terrain can pass
between them; a body that has lain three seconds is let rest with a little motion left in it (a heap can creep), and
some still take five seconds; a heap can still throw a leg up once before it settles; and nothing takes the feet when
the clip stands up on a slope.

### Cloth (`Cloth`, `src/world/cloth.ts`)

A cape, the hem of a long skirt, a robe or a coat, and what hangs by one end (a necklace, a tie, a pouch, earrings, a
ponytail), moved by the scene instead of as baked.

```ts
const cloth = new Cloth(flexoid, terrain);
// each frame, after flexoid.update(dt) and whatever else poses the body (a Planter, a Carrier, a Ragdoll):
cloth.wind.set(wx, wy, wz);        // the air's own motion, m/s in the scene (default: still)
cloth.going.set(vx, 0, vz);        // only for a body that is played on the spot: the speed it is meant to have
cloth.update(dt);
```

- **A cape** is a chain of five points: where `Cape1` is, the three joints below it and the cloth's end (how far that
  is below `Cape4` is read off the mesh). Each falls under gravity and is held by the air it goes through: so the cape
  trails by how the body really moves in the scene (hardly at a walk, half out at a run, laid out at a sprint), swings
  on when the body stops, goes out on a turn, and goes with `wind`. It is kept behind the back and the seat and off
  the backs of the legs (the same rules the baked cape has), cannot swing aside like a rope (it is sewn on along the
  shoulders: 3 cm of room at the top joint, 42 at its end), and lies on `Terrain.ground`. On a body that lies it lies
  too: over the back, or out on the ground beside it. The four bones are turned after the points, each from the one
  above it by the least turn.
- **A hem.** A skirt's cloth below the knee hangs on a bone of its own at each knee (`LeftHem`, `RightHem`,
  `CLOTH_BONES`), a child of the shin. A clip turns it a fifth of the way back toward the thigh while the figure stands
  or goes, and leaves it the shin's where the thighs are lifted and the cloth hangs from the knee, plumb in front (`hangCloth`,
  `docs/ANIMATION.md`): that is what every clip and every exported file has. `Cloth` hangs each from its knee as a
  pendulum instead, within the room the cut leaves it, and leaves a hem alone that lies on a seated shin: how far
  the cloth stands off the shin at the bottom is read off the mesh, and is the angle the hem may hang off the shin
  before the leg takes it along (14° on the Wizard's robe, more on a full skirt). It sways behind the stride and comes
  to rest after it, hangs to the floor from a knee that is down, and does not go up with a heel as far as the shin does.
- **What hangs by one end** (`HANG_BONES`) swings by the same rules as in a clip (`Swing` in `src/anim/hang.ts`), from
  where the body really is: it stays behind as the character sets off, swings on when that stops, goes out in a turn,
  hangs plumb from a rag doll and lies on `Terrain.ground`. Only the bones something worn hangs on are worked out:
  about 0.05 to 0.15 ms a frame for one who wears something on all of them.
- **What it reads.** `refresh()` (run by `update` whenever the meshes change) finds what is skinned to the cape's, the
  hems' and the hanging bones; `has` says what it found (`cape`, `hem`, `hang`), and with none `update` does nothing. `on = false` gives the bones back.
  `reset()` after the character is put somewhere else (a jump of over a metre is taken as that anyway).
- **Order.** Last: after the planter, the carrier and the doll, since it reads the chest, the hips and the legs as
  they are drawn. It writes the cape's four bones, the two hem bones and the hanging ones something is on, and nothing else does at run time.
- **Look at it:** `npx tsx scripts/dev/cloth.ts [clip] [config] [seconds] [wind] [going]` prints the chain as the
  chest sees it and how far each hem is off its shin; a sheet cell takes `cloth: true` or
  `cloth: { over, going, wind, turn }` (`demo/sheet.ts`), with or without a `doll`.

What it does not do: the cape is one chain down the middle, so it has no folds and its two sides cannot differ (a side
wind turns it as a board); it knows the body as a back, a seat and two legs seen from the side (not the arms, a pack,
a shield or a chair, and no other flexoid); the cloth of a skirt above the knee is still the thighs' (a leg lifted high
carries it up as a sheet between the knees), so a short skirt or a kilt has no motion of its own; the two hems know
nothing of each other; nothing here is in an exported file, which has the baked cape and the hem on the shin.

### Acting (`Cast`, `Performer`, `src/world/perform.ts`)

The pieces above are each one thing laid over a clip. A flexoid that plays a scene needs several of them at once and
in the right order, and it needs to be told things at the height a scene is written at: go there, face her, look at
that, take this. `Cast` is everyone who acts in one place together with the place: `new Cast({ terrain })`, where the
terrain is the game's world as far as the cast asks it (the ground, what is solid, whether a box is clear;
`solidWorld(boxes)` makes one from boxes). `cast.add(f)` gives a `Performer`, and `cast.update(dt)` each frame stands
in for every flexoid's own `update`:

1. every performer **thinks**: a turn goes on, a walk takes its next step towards the next mark of its way (the speed
   through `Locomotion`, bent round the others by `steer`), a clip that has run out hands back to the stance;
2. `Rooms` keeps the bodies out of each other;
3. every performer **settles**: the push from the others, the last hand's breadth to its place, `keepOut` of what is
   solid, the ground; then the eyes are told where to look, `f.update(dt)` moves the clip and the face on, the
   `Planter` holds the feet, and last `leanTrunk`, `turnChest`, `turnHead` and, for each hand, `handTo` are laid over
   the clip: a hand that reaches, and a hand that has a thing which says how it is carried;
4. what each hand has is put where the hand has it (`cast.write`), kept out of what is solid, and what was put down
   comes to lie; then what happened in the frame is told (`cast.on`).

| call | what it does |
|---|---|
| `place(x, z, yaw)` | there at a stroke |
| `stand(name, { mirror, fade })` | how it stands, sits or lies from now on when it has nothing else to do (a looping clip; default `Idle`). `mirror: true` has it the other way round, left for right: the weight of `Listen` on the other leg, so two who stand alike are not one figure twice; it stands that way again after a walk, a clip played out and a seat. Left out, the stance is as the character plays the clip. `Cast.add(f, { stance, mirror })` starts it so, and `play` of a looping clip with `mirror` is the same call |
| `play(name, { hold, then })` | a one-shot with the whole body, then the stance again; a clip with `CLIP_INFO.into` goes on into that and stays (the stance is kept for later); a looping clip (`Wave`, `Talk`, `Write`) is not played out: it becomes the stance as by `stand`, `null` comes back and `then` is never called, unless `loop: false`, which plays it once round |
| `goTo(x, z, { pace, face, facing, care, straight, then })` | walks there round `cast.solids`, then turns to `face` (radians, or a `Sight`); with `facing` it faces `face` all the way and steps back or aside as the way lies (backing off someone, eyes on them), without turning round to set off; one who sits gets up first |
| `turnTo(face, then)` | on the spot: under 14° a shuffle with no clip, more with `TurnLeft`/`TurnRight` once or several times, the yaw spread evenly over them; one who sits gets up first |
| `sit(on, { seat, pace, care, now, then, fail })` | walks to the front of a seat, turns its back to it and sits down (`SitDown` into `Sit`); `on` is a thing that says where it is sat on (`handled(chair, { seats })`; `seat`: which, default the nearest that is nobody else's) or a bare `Seat`; `now` seats it at a stroke (and `then` at once); a seat with `tuck` is then drawn in; `fail('taken')` where the seat is somebody else's |
| `rise({ then })` | gets up (`StandUp`) to stand before the seat, having pushed a drawn-in one back first; told again while it gets up, only the `then` changes |
| `lead(x, z, yaw?, y?)` | its place comes from outside from now on (below); `lead(null)`, `goTo` and `turnTo` hand it back |
| `seatFront(seat)` | where one stands to sit down on it (`x`, `z`, `yaw`): the place to lead it to before `sit` |
| `halt()` | stops and stands |
| `watch(sight, { head, chest, trunk, firm })` | eyes, head and chest on it until `watch(null)`; with `trunk` the upper body turns to it from the waist (one on a seat turned to whom it speaks with) |
| `reach(hand, sight, { ease, turn, pole, wrist, grasp, by, then, fail })` | the hand goes there and stays until `reach(hand, null)`; `turn` is how the hand lies there in the scene (a quaternion, or a function asked each frame: `handTurn(hand, fingers, back)` makes one from the way the fingers run and the way the back of the hand faces, so a palm laid to one's own jaw goes with the head), and without one the hand keeps the turn its clip gives it; `then` when it is there, `fail` in the frame it is sent if it cannot get there (it does not set out); on a thing that says where it is taken hold of, the hand goes to those spots and closes (`grasp: false`: to its origin, the hand as it is); `by`: a point of what the hand holds goes there in place of the hand (below) |
| `point(hand, sight, { ease, hand, palm, then, fail })` | the arm out from the shoulder towards it, however far off, the forefinger along the way (`hand: 'open'`: the flat hand, as one shows a way; `palm: 'in'`: the thumb up), until `point(hand, null)`; it follows a thing that moves and a body that turns (below) |
| `take(hand, thing, { ease, look, hold, now, keep, way, by, then, fail })` | the hand goes to the thing, closes on it (`f.hold`) and comes back with it, drawing it out along `way` first where it would catch; `now`: in the hand at a stroke; `keep`: how it is held while it is (below); one already in that hand: the hand comes back from whatever it was doing, and `then` at once |
| `put(hand, sight, { ease, look, onto, turn, lie, face, then, fail })` | the hand takes what it holds there, lets go and comes back; the thing stays in what it is in (or is left in `onto`), on its `base` and the right way up if it says so, or laid one of the ways it `lies`, its side turned to `face` |
| `keep(hand, keep)` | says how the thing in that hand is held where that is not the hand's to say: for the hold it has, or else the next it takes; it ends with that hold; `null`: it goes as the hand does |
| `give(hand, to, { hand, ease, look, then, fail })` | both reach to between their shoulders, the thing changes hands when both are there, both come back; the other takes it with a hand it has; a hand sent elsewhere ends it (the giver's says nothing, the other's is `fail` until it has the thing, and `then` once it has, even by a `take` of its own) |
| `has(hand)` | what the hand has as the cast sees it: the thing, its keep, how fast it goes, whether it has caught on something |
| `gesture(name, { part, loop, fade, mirror, hold, then })` | `flexoid.gesture`, and `then` once one that plays once has played out; `hold`: it stays as it is that many seconds into the clip (a salute kept up) until `gesture(null)`, and plays out from there |
| `leaps` | `true` (default): on its way it leaps the gaps in the ground that its gait gets over (below); one with no ground under it falls either way |
| `cast.free(thing)` | out of whoever's hand has it, to stay where it is (a thing knocked away, a hand that lets go in a clip) |
| `cast.holder(thing)` | who has it in a hand, if anybody |
| `cast.reset()` | everyone with nothing to do and nothing in hand, standing in their stance where they are (one who sat, before its seat); the scene's things are not moved |
| `cast.remove(p)` | out of the cast, what its hands had let go of where they had it (`freed`), a `give` with it given up on (`fail`), a bench it drew in left to another on it, and the flexoid's eyes, hands, arms, head, trunk and feet the clip's again; the figure is not reset: it stays where it was, in the clip it was playing (one that sat still sits), and its `update` is the game's to call again |
| `cast.on(fn)` | told of everything that happens, at the end of each `update` (`cast.events` has the last frame's) |

`fixed = true` is for one who sits or lies on something: it is not pushed, not kept out of solids (its chair is one)
and its feet are left to the clip. `sit` sets it and `rise` clears it.

**What is done, and then.** Everything that takes time takes a `then`, called once when it has happened: arrived and
turned, the clip played out, seated, up, the hand there, the thing taken, put down or handed over. It is called in
the frame it happens in: of walking, turning, a clip, sitting down and getting up as that one's part of the frame
begins, of the hands and gestures once the arms are laid on. A command that is overtaken (a `goTo` while another is
on its way, a `halt`, the same hand sent elsewhere, getting up while it sits down or plays a clip, `cast.reset`) drops the `then` of the one it replaces, even one
already due in the same frame. A `then` may take one of the cast out or add one: the others still have their frame.
A clip or a gesture that is baked again under it (`setBody`) goes on, and so does what is to be said of it. A frame of no time (`cast.update(0)`, a game that is
paused) moves nothing on and calls nothing: no bone and no thing in a hand is anywhere but where the frame before
left it, and played on, the scene is where it would have been. What that takes is the same in every layer: nothing
that eases is there at a stroke because no time went by (a foot's lift, the body's sink, the head a camera follows),
what a frame works out late is not used early by the next (the planter's shuffle, the fingers' shape, where the trunk
leant to), nobody meets anybody, and a solve that is given the frame before as its start (`handTo`'s `near` with
`most` 0) comes to the frame before. The one thing a paused frame does begin is a command told at the very end of
the frame before it (in a `then`). `npx tsx scripts/dev/scene-run.ts name --pause` pauses a scene every 0.7 s and
lists what moved.

A hand can be sent where it does not get to, and says so before it sets out. In the frame it is sent it is asked,
with the same arm and the same lean of the trunk that would take it there, whether it can: of the place (the hand
would end within 3 cm of it, for a body of 1.75 m) and of the way to it (at four places on it, the elbow does not have
to go more than 60° round from where it hangs to keep the arm in its shoulder's range and out of the trunk: the way
behind its own back, or into its own armpit, is not one an arm takes). Where it cannot, a `short` event is told and
`fail` is called with `'short'` in place of `then` in that same frame, and the hand does not go: it stays the clip's,
or, sent on from another place, comes back from there. So "not possible" is an answer, not a pose: what a body cannot
do from where it stands is for the scene to stage (open the cupboard from arm's length, step up to it, then take).
One that was there and loses the place (a thing it is on moves out of reach) has 0.25 s to come within 5 cm of it
again, and one that `give` holds out to what is still on its way is judged when it should have arrived, with 0.6 s;
then the same is said, and a plain `reach` stays reaching, for the caller to call back. Of `take`, `put` and `give`
the fingers close on nothing and the hand comes back. A hand that is not there (`config.missing`, with no false hand)
takes nothing: its `take` fails at once. Stand within reach first: an arm and a lean of the trunk.

**What happened.** `cast.on(fn)` is told, at the end of each `update` and in the order it came about:

| event | when |
|---|---|
| `took` `{ who, hand, thing, from }` | a hand closed on it (`from`: the one whose hand it was in, itself where it was its other hand) |
| `let` `{ who, hand, thing, why, velocity }` | a hold ended: `put` once it lies (or is taken up or moved before it does), `given` (another hand took it), `freed` (`cast.free`, `cast.remove`, or a hand that took something else), `taken` (the scene moved it), `reset` |
| `short` `{ who, hand, thing, by }` | a hand gave up, `by` metres short |
| `blocked` `{ who, hand, thing, by }` | what it carries has caught on something solid and it stands until it is clear |
| `leapt` `{ who }` | its last foot left the ground before a gap on its way |
| `fell` `{ who }` | the ground under it is gone, and it is in the air |
| `landed` `{ who, drop }` | it is down again, `drop` metres lower |

**The game's things.** The game owns its objects; a performer borrows a thing's place only while a hand has it. A
thing in the scene stays in what it is in while it is held: each frame the cast puts it where the hand has it through
`cast.write(thing, matrix, 'held')`, the default writing it into its parent's frame (`writeInto`). A game whose things
are physics bodies or networked gives its own `write` and moves them there, the object itself as well before it
returns: the cast reads the thing back the next frame, and one that is not where it was written was moved by the
scene. Only a thing that is in nothing, or is part of one of the cast (the holster's pistol), goes into the hand as
its child; let go, it goes into `cast.loose` (default what its holder stands in) where the hand had it. A thing the
scene moves (10 cm or more), puts in something else or takes out of the scene while it is held is out of the hand at
the next frame, where the scene put it (`let`, `taken`; one the game has put in another's hand is that one's), even in
the frame a hand was to take it, give it or put it down (that hand comes back, and says nothing). One the game puts in
a hand itself (`f.hold`) from something in the scene (a cart) goes back into that when it is let go, and a `turn` it is
put down with is in that frame; from a character (another's hand), it goes into nothing. A hand that takes something while it has something else
goes to it by its grasp all the same, and lets go of the other where it is (an outfit's pistol goes back to its holster). Every hold the cast told of ends in one
`let`, whatever cuts it short. `cast.reset()` lets go of everything, stops every gesture, stands everyone in their
stance (one who sat before its seat, as it would have got up) and forgets every reach, look, seat and keep; putting
the set back as it began (the chair that was drawn in, the case that was laid down) is the scene's.

**Sitting.** A seat is data on the thing: `handled(chair, { seats: [{ at, turn, tuck }] })`, the top of it under the
middle of the hips in its own space and the way the sitter faces (`turn` degrees from its own +Z, in its own frame:
mirrored with a thing that is mirrored). It is read where
the thing is each frame, so the sitter goes with a seat on something that moves, and a couch has a seat for each who
sits on it: `sit(couch)` takes the nearest nobody else has, and has it from that moment, so two sent at once go to
two seats; where every seat is somebody's, `fail('taken')` is called and it stays as it is. One who sits and is sent
somewhere (`goTo`, `turnTo`, `sit` elsewhere) gets up first. A bare `Seat` (`{ at, yaw }` in the scene) is a seat on
nothing. The body is set on it seat
to seat (`f.contacts('Sit').seat`), so a chair of any height takes a body of any size, the feet hanging or the knees
high by the difference. `SitDown` begins standing over the feet where `Sit` has them, 0.41 leg lengths ahead of the
seated root: `sit` walks to that spot (the solid of the seat itself, and of a table the spot is right up against,
hold it no nearer than the spot lies on the last leg of this one walk), turns to the seat's `yaw`, and as the clip fades in the root goes back that step in the
same fifth of a second, so the feet stay where they stood. A stance asked for as it sits down (`stand`, a looping
`play`) is how it sits once down; the sitting down goes on, and `then` comes. `rise` is the same backwards. The `Planter` lets go of the
feet over a moment when it is switched off, not at a stroke, so nothing jumps as the body becomes `fixed`.

A chair at a table stands pulled out, or nobody could step in before it. `tuck` on the seat is how far its sitter
draws it in once seated (metres, the way it faces): the hands go down to the sides of the seat, and the chair, moved
through `cast.write(chair, matrix, 'part')`, slides in with the body in two hitches (0.8 s for 20 cm), the feet let
go; then the hands come back. Its solid goes with it where it is mounted on it (`solidWorld([{ on: chair, at, size
}])`; a box mounted on a thing is in the way of everyone but the one carrying that thing). `rise` pushes back by as
much first. The cast keeps how far each thing is drawn in, whoever drew it. A thing several sit on (a bench at a
table) is drawn in once the last of those sent to it has sat: not while another is on the way to it (or getting up
from elsewhere to come), sitting down or getting up, nor into the legs of one who stands right before a seat (ahead
of it as far as one stands up from it, within a body's breadth to the side; one behind it or beside it does not hold it
up), so one who sat is owed it and draws it in when they are gone. It is pushed back by the first to get up, with whoever still sits on
it; one who gets up while it is being drawn in waits for that first. One taken out of the cast leaves it to another
on it, or on the way to it; one `place`d (or sat at a stroke somewhere else), to another sitting on it. Where there is
nobody, `place` and `cast.remove` leave the thing as it is, and `cast.reset()` every one: the scene puts it back, and
the cast forgets it was drawn in. Sat again at a stroke on what it sits on (or on the same bare `Seat`), it is as far
in as it was.
While it goes the performer is `busy`.

**Things in hands.** `take`, `put` and `give` are `reach` with the moment worked out: the thing is the hand's when
the hand is there, not at a time a scene guessed. While a hand is on its way the eyes go with it (`look: false`
leaves them where they were), and the head does not go down further for a trunk that bows to the thing. What is put
down keeps the turn it had in the hand unless `turn` says how it lies (or `lie`, below). In `give` the other takes it with the empty
hand that is nearer (where both are full, the nearer, by its grasp all the same); the two stand within about 1.2 m of each other first. A hand that is to stay on a thing that
moves (a door's handle while the door swings) is a plain `reach` on the handle's `Object3D`, let go when the game says.

**A thing that says how it is handled** (`handled(thing, { grasps, mouth, tip, base, up, level, weight, hangs, mass,
box, lies, spots, seats })`,
`src/handling.ts`). A plain `Object3D` is held by its origin in the fist, turned as the fist is. One that declares its
handling is met by the hand instead:

- **The grasp.** A `SpotGrasp` is a spot for the pad of the thumb and one for the pads of the fingers (and the side
  the palm is on): the fingers curl round the thing and the thumb stands opposite them (a cup), or with `flat` the
  four fingers are laid across its top and the thumb is underneath, the palm behind its edge (a burger, a book):
  `fingers` is then where the first joint of the index finger lies, the fingers run on from it away from `palm`, and
  `thumb` is a spot on the underside that says how thick the thing is; the hand is made a clamp that thick from its
  own pads (`handLaid`), the fingers bent at the knuckles and all but straight beyond. A `HandleGrasp` is the middle of a fist on a haft, the way it runs and how thick it is; one that
  goes `either` way round is taken palm down or thumb inwards, never palm up from underneath, and a `round` one
  turns in the fist about its own length, `arc` degrees to either side of `front` (the handle of a case: from above
  it and from either side, not from inside the case). `gripOn`
  works out where the hand bone has to be for the pads to lie on the spots, with the hand opened as wide as they are
  apart (`handOpen`, from the pads of this rig's own fingers: `handPads`), and `bestGrip` picks, of the grasps the
  thing allows and the turns a `round` one may be taken at, the one the arm comes at most easily. The hand goes to
  that (`handTo`, so within what a wrist does), the fingers open a little wider than the thing on the way (`f.shape`)
  and close on the spots as it arrives. A `reach` on a handled thing does all of that without taking it: a hand on a
  cupboard's handle.
- **A kind for a thing of the game's own.** `handlingFor(kind, box)` writes the handling of eight usual things from
  the room one takes up (`KindBox`: middle and size in the thing's own space, at rest with +Y up): `key`, `sheet`,
  `book`, `bar`, `cup`, `bucket`, `sack`, `box`. `handledAs(mesh, kind, box?, more?)` measures the mesh (`ownBox`)
  where no box is given and lays `more` over the answer. The kinds know the sizes a hand manages (a cup up to 9 cm
  across, a box pinched up to 8.5 cm and laid on beyond that) and which side is which from the box alone: the
  thinnest side of a sheet is its thickness, the longest of a bar its length, the bow of a key the lower end of its
  longest side. A bucket and a sack say `hangs`: a `Performer` that takes such a thing with no `keep` of the take's
  own keeps it `hanging`. A sack is hung from a fist across the top of its neck, not round it: a mesh does not bend,
  and a fist round an upright neck cannot let it down (the wrist gives under half of the quarter turn: the sack hung
  50 degrees off the plumb).
- **Laid over what lies.** Nothing gets under a thing that lies on a table. A `flat` grasp has a second form for
  that, `Grip.lift` 0: the hand over the thing, the fingers on their spot and bent back at the knuckles, the palm
  raised, the thumb down beside it and short of the table. A `Performer` takes such a thing so (`bestGrip` with
  `lift` 0), brings the thumb under as the hand comes back with it (`lift` to 1, at least 0.15 s; the grip is made
  again each step, `gripOn(…, lift)`, and `flexoid.regrip` sets hand and fingers to it, the thing staying where it
  is), and has it out again over the last of the way down when it is put back. Whether a hand can get to where a
  thing is put down is asked of the hand as it will lie there, over it.
- **In the hand.** `f.hold(thing, hand, { grip, ease })` sets it in the hand by that grip and not on the grip point,
  over `ease` seconds from where it lay, so nothing jumps at the moment it is taken. A clip that turns the grip
  point (`Drink` tips its cup) would turn the thing in the fingers: `f.firmly[hand]`, which a `Performer` sets,
  keeps a grasped thing fixed to the hand bone whatever the clip does with the grip.
- **Carried.** A thing that is `level` is kept the right way up as long as it is held: the forearm comes up before
  the body, elbow at the side, the thing's `up` straight up and its holder's side to the holder, eased in over 0.4 s
  after it is taken and blended with what the clip does with the arm. Seated, it is kept over the lap. Walking, sitting
  down, turning: it stays within a degree or two of upright, as far as a wrist turns.
- **Following the hand, or not.** Everything else goes as the hand does: a bat is turned with the hand from the
  moment it is taken, and the arm is posed for the hand, not the hand for the thing. Where a thing is held by
  something that is not the hand, a `Keep` says how: `keep(thing, wants, out, by)` is asked each frame with the
  thing where the hand alone would have it (`wants`, in the scene) and the grip point (`by`), and puts where it is to
  be in `out`. `hanging` is the one there is: the thing's `weight` under the grip point, so a case hangs from its
  handle. Give it with the take (`take(hand, case, { keep: hanging })`) or with `keep(hand, …)`; it ends with that
  hold. The hand is solved as ever, then turned to hold the thing so, the grip point where it was: a `round` handle
  turns in the fist for what of the turn is about its own length (5 rad/s at most, within its `arc`;
  `flexoid.regrip`), and the wrist does the rest. So a case stays upright through the swing of the arm that carries
  it. One that is not as it is kept when it is taken comes round to it over 0.4 s once it is out from where it lay;
  one that is (a case standing on a shelf, taken by its handle) is kept from the first.
- **Out from where it was, and clear of things.** A thing with a `box` is drawn out first, where coming straight back
  to the hip would take it through something (`terrain.sweep`, `overlap`): along `way` (default up, 0.2 m at most;
  `by` metres at most, 0.5 with a `way`), as far as clears it. While it is carried it is kept out of what is solid:
  pushed out the shortest way, the hand with it, and let back smoothly; where the arm cannot follow (a case that has
  caught on a doorframe) the one who carries it stands until it is clear, and `blocked` is told.
- **At the mouth.** A clip that brings its hand to the mouth (`CLIP_INFO[name].hands` with `mouth: true`: `Drink`,
  `Eat`) is read for how near the mouth its hand is, and by that much the thing's own `mouth` point is taken to the
  lips of this head, wherever the head is turned at that moment (`f.mouthAt`, in the head bone's space), tipped by
  `tip` degrees. The clip gives the timing and the body; where the thing ends up is the thing's. A `level` thing
  stays the way up it is carried (a burger is bitten at the edge turned to its holder, not stood on its rim). One that is not
  `level` only has to have that point at the lips: it is rolled about the way to the mouth (20° steps to 80° either
  way, coming round at 4 rad/s) to where the wrist is bent least and the elbow is not up by the ear, each roll tried
  with the arm solved for it.
- **Which hand.** Such a clip goes with the hand that holds something when only one does, mirrored if that is not
  its own (`mouthHand`): nobody says `mirror: true` for a cup in the left hand any more.
- **Put down.** `put` stands it on its `base` at the spot, its `up` up, turned as it was about that, eases the last
  of it flat (`cast.lay`), opens the fingers off it and only then takes the hand away. `lie: 'flat'` lays it one of
  the ways it `lies` instead (a case on its back), and `face` turns its side (its `mouth`, or its own -Z) to a way, a
  place, or someone where they stand. `spot(thing, 'clasp')` is a named point of it for a hand or the eyes to go to.
  Told how it is to lie (`turn`, `lie`),
  a `round` handle turns in the fist on the way, to the side of it the arm comes from once it lies so (`bestGrip`
  with `as`): a case that hung from the hand is laid flat with the hand along its edge, not with the wrist bent back.
- **Handed over.** The one who takes it does so by a grasp of its own, and the giver's fingers open as the other's
  close; the thing stays the way up it was held between them.

Points are in the thing's own space: +Y up, +X its left, +Z away from the holder. The spots are for a right hand; a
left hand takes them mirrored. Round a thing the hand is a clamp along its own length, the thumb's pad nearer the
wrist and the fingers' beyond; laid on one, the fingers are on top and the thumb underneath: see the head of
`src/handling.ts` for what each allows (a cup round its side, a wide thing by a chord near its rim, a burger up to 7
or 8 cm thick from above).

**The way.** `wayRound(from, to, solids, room)` is the shortest way by the corners of the solids (a visibility
graph; a set has a handful of solids, so nothing is cached), and it is a way the walker is let go: the way is found
and the body is held (`holdOf`, in `settle`) by one rule. A body is held half its room off what is solid (0.17 m).
One that is nearer than that already (just up from a chair at the table, put there by the scene, let there) is not
thrown out, only kept from coming nearer, and as it walks off the hold goes out with it. On the last leg and once
there, what the goal lies right up against lets it as near as the goal lies (so one steered round somebody does not
cut across the table). So a leg of the way goes no nearer anything than the mark it starts from lies, or than a body
is held where that is less, and the last leg as near as the goal lies: nobody goes further into a table than they
began. The marks are the corners of each solid, as far off as the way keeps where it can and as near as a body is
held, and, where the start or the goal lies nearer one side of a solid than that, the two ends of that side as far
off it as that lies (the way out along a table from between it and the chair, the way in along a gap). Of the ways it
is let go it takes the shortest, a stretch counted double where it is nearer something than it need be (the body's
whole room off what it only passes, 3 cm more than it is held off what the start or the goal lies near): it goes on
along a gap it just fits (a third of a metre between a table and a bench) and through a doorway narrower than the
room it is given, and round by the open where that is not much longer. What is overhead or under 12 cm high is not in
the way. Where there is no such way it looks once more, only keeping out of what the start or the goal lies right up
against (a way it may not be let walk to the end); where there is still none, it goes straight, and `keepOut` holds
it at the edge. On
the way a mark is passed at 0.3 m (where straight on from there to the next would go nearer something than a body is
kept, it goes along the way a step ahead instead). One that has come no nearer the next mark for over a second, a
solid in the straight way to it (steered round the others to behind something), looks for the way again from where it
stands; one held up for half a second on the last leg (at a corner of what the goal lies against, steered round
somebody standing past the mark) is let right up to that, where the goal is not behind it, and is not thrown back out
when it gets on. The way knows nothing of the others: a place that somebody stands in front of, with furniture on its
other side, is not got to while they stand there. The last mark is gone to: the
speed comes down over the last steps (never under half the slowest gait's, or the legs would stand still short of the
place), it has arrived within 0.1 m or when it has walked past, and what is left is slid away in a tenth of a second
as the clip comes to a stand. From a standstill it turns first when the way lies more than 75° to a side.

**Nothing underfoot.** The way is flat thinking: it goes round what is solid and knows nothing of heights. What the
ground does under it is seen as it walks (`Terrain.ground(x, z, from)`, the floor under a body that stands at `from`:
a floor more than a step above it is a wall, not a floor). A step down of under 0.45 m (for 1.75 m) is walked down.
Where the ground is further down than that, and gone under the length of the feet (a crack of a foot's length is stood
over), the body **falls**: at 1 g and no faster, keeping the speed it had along the ground, `Fall` from a tenth of a
second in, `Land` as it comes down, the feet let go meanwhile; it is `busy` in the air, and the cast tells `fell`
and `landed` with the metres it dropped. One that was on its way somewhere (`goTo`) lands, finds the way again from
where it came down and goes on, and its `then` is still called: a run across roofs of three heights is one `goTo`.
One that was doing anything else has stopped doing it. `Land` is played whatever the height: what a fall from too
high does to a body is the game's (`Balancer.land` weighs it, `Ragdoll` takes it from there).

On its way it **leaps** a gap it can get over (`leaps`, on by default): `Hop` at a walk, `Leap` at a jog or a run,
`Bound` at a sprint, `Soar` past it, in stride (`Locomotion.leap`). The edge is looked for three strides ahead along the way. Seen
that far off, the strides up to it are made shorter and quicker (`Locomotion.trim`, never under half) so that the last foot comes down a hand's
breadth short of the edge, as a runner's do; the leap goes from that foot and comes down a foot's length past the
far edge (`leapt` as the foot leaves). It goes no faster through the air than it ran: a gap wider than its gait
leaps keeps it up for longer (`Locomotion.leap(far)`, to 1.6 times the clip's time in the air), and a body that is
up for longer has been thrown higher, by as much as a thing thrown for that long (`Locomotion.rise`, which the
performer adds to the straight way from the edge it left to the height of the far side). While it flies no foot is
put anywhere: the legs are the clip's, which has a leap's own shape in the air (`leapFrom` with `thrown`). So what
is leapt depends on the pace it was sent at: about 0.3 m at a walk,
2.2 m at a run, 4.2 m at a sprint, 5.6 m in leaps at 8.6 m/s, for 1.75 m. A gap wider than that is not leapt: it runs on and falls, so whoever
sends it over an edge sends it down, and a scene that wants a leap gives it the run-up and the pace (in the preview's
rooftop scene the one who makes it sprints; the one who does not is told to stop at the edge). An edge the way ends
short of is not looked at. `Locomotion.leapIn()` says how far off the next push-off would be and how far the leap
flies, for a game that steers its own; `leaps = false` saves the lookups (about a dozen of the ground a frame) where
the ground has no gaps.

**Told to jump.** `jump(height, then?)` throws it that many metres up: on its way somewhere, off the next foot that can
push and on in step from where it comes down; standing, on the spot, and `then` when it stands again. A `goTo` given in
mid air is taken up on landing. `pace` takes a gait's name or metres a second: past about 6 m/s a number runs in leaps,
`'Sprint'` stays a sprint.

**Led.** A game whose server says where everybody is does not want `goTo`: it has the places already, a few a second.
`lead(x, z, yaw?, y?)` is called as each comes in. The first, and any that is more than three metres off, is taken at
a stroke (feet let go, as `place`); from then on the performer moves towards the newest one so as to be there when
the next is due (`follow`: the time between the last two calls, halved towards each new measure, at most half a
second), which is a straight, even glide one place behind what was sent, 9 cm at ten a second at a walk and nothing
when a place comes every frame. The speed it really goes at, smoothed over an eighth of a second, is what the legs
are given: `Locomotion` picks the gait and its rate when it goes the way it faces (within 62°), `WalkBack` beyond
118° and `StrafeLeft` or `StrafeRight` between, each at the rate that fits; under 0.14 of a walk's speed it stands,
over 0.2 it goes again. Without a `yaw` it turns the way it goes; with one it is turned to it at the same pace as it
is moved, and the `Planter` steps the feet round when it turns on the spot. The feet are planted as for any gait: in
a steady walk a planted foot does not slide, and the first step out of a stand at full speed drags it a few
centimetres, as it would for anyone told to be at walking speed from nothing.

A led performer is **not pushed by the others, not kept out of solids and not put on the ground** (the height is `y`,
or the terrain's when none is sent): who leads is taken to know. Its `Room` still carries where it is and how it
goes, so the ones that walk by themselves go round it. `watch`, `reach`, `take`, `put`, `give`, gestures and `play`
are what they were; a clip played out with the whole body holds the legs until it is done while the place goes on
being followed. `sit(seat)` sits down from where it stands, so it is led to `seatFront(seat)` first (or seated with
`now`); seated, and while sitting down or getting up, it stays with its seat whatever it is led to, and after `rise`
it goes from where it got up. `place` every frame is not a way to do any of this: it ends what plays, starts the legs
over and lets go of the feet each time, takes a sitter off its seat and looks straight ahead again.

**From afar.** A figure a few dozen pixels high does not need all of this every frame, and three switches say so,
each by itself: `performer.planting = false` leaves the feet to the clip (no ground lookups, no leg solves; a led walk
slides a little), `flexoid.expression.on = false` leaves the face as it is, and `performer.every = 3` poses it every
third `cast.update` only. With `every` over 1 the place, the way it faces, the others' way round it and what its hands
have are still seen to every frame (`think`, the first lines of `settle`, `carry`), so it glides evenly; the clip,
the face, the look, the reach and the gestures move on when its turn comes, by all the time since they last did
(`unposed`). So a gait keeps its step (the stride is within a frame of a near one's after three seconds), every mark
comes once and in order, and every `then` is called, each up to `every` frames late. Before another clip is played the
one that is left is given what it is owed (`makeUp`), which is why no mark of it is lost, and the figure is posed in
that frame whatever its turn, as it is in its first frame. The feet are the clip's while `every` is over 1, whatever
`planting` says: held to the ground every third frame only they would stutter. Those of a cast take turns among
themselves (`cast.frame` and their place among those that are posed so, which the cast counts every frame), so twenty
at `every = 3` are seven a frame whichever twenty of the cast they are, and a game sets `every` by distance alone. Twenty led figures from a
level-2 build cost, in Node and of a near one's script: planting off 58 % less, the face off 23 % less, both 63 %,
`every = 3` with the face off 81 %. Nothing here is the game's to call but `cast.update(dt)`: `think`, `settle` and
`carry` stay internal, and which of them there are may change.

**The look.** The eyes go to the thing (`expression.lookAt`), so they are there first and make up whatever the rest
falls short by, including the head's own sway in the clip. Of the angle to it, the first 38° are the head's alone;
past that the chest takes half of the rest up to 28°, and the head up to 66°. Past 128° it is behind: the look is let
go, and taken up again only under 110° so that it does not flicker at the edge. Head and chest ease in over about a
sixth and a quarter of a second. `looks` has the degrees for whoever wants to see them.

**Turned to it.** `lead` and `turnTo` turn one who stands, feet and all. One on a seat cannot be, and a head turned
60° over square shoulders is a glance, not somebody spoken with: `watch(on, { trunk: 1 })` turns the upper body. The
trunk then takes 55% of the angle, up to 42° (a back twists some 50, `JOINT_LIMITS`, and the clip has part of that):
45% of it at the waist (`leanTrunk`'s `turn`, the `Spine` bone, under whatever lean a reach asks for) and the rest
at the chest (`looks.waist`, `looks.chest`), and the head goes the rest of the way as before. The hips stay where
the clip has them, so nothing moves on the seat. `trunk` is a share, 0 to 1; it works standing as well.

A body that lies has no upright to turn about. Once the trunk, hips to neck, is more than 35° off the root's up the
look goes over to the body's own frame (wholly at 65°: `lie` in `perform.ts`): up is along the trunk, ahead the way
the front of the hips faces. The angle to the thing is asked in that frame and the head, the chest and the waist turn
about it, so one on its back rolls its head on the pillow to whoever stands by the bed and tucks its chin to one near
its feet. `Lie` is the clip for it (awake, head straight); over `Sleep` the look is added to a head that the clip
already holds 26° to its left. Lying, `trunk` lifts a shoulder off what the body lies on, which nothing here knows
of: about 0.3 is as much as reads well. `facing` and `head()` (the camera's helpers) still reckon with an upright
body.

**The reach.** `handTo` with a weight that eases in and out (`ease` seconds; 0 is there at once). The trunk goes
after the hand only once the arm is all but straight (95% of it): about the waist and towards the place, as far as
brings the shoulder within reach, and no further than a body bows to a thing there (`BOW`): 46° to what is down on a
table, 30° to what is level with the shoulder, 10° to what is half an arm over it (nobody bows to reach up), 7° back
and 17° aside. It leans after where the hand itself is going, not where the thing will stand, so it does not bow and
straighten again while a thing just taken is drawn out. A hand sent on from one place to another (`take`, then `put`
from its `then`) goes from where it is, on a spring that neither overshoots nor stops dead, and not home in between.
One called back from a thing that moves on (a door's handle while the door still swings) comes away from where it
let go.

**Showing.** `point(hand, sight)` is a reach whose place is worked out each frame: a point at 0.95 of the arm's
length from the shoulder along the way to the thing, the hand turned along that way with its back up (`palm: 'in'`:
the thumb up), the index finger out and the others curled (`HandShape.index`, a finger's own curl; `hand: 'open'`
for the flat hand). So it holds for a thing across the room as for one at arm's length, for one that moves, and
while the body turns. It is not asked whether it can get there before it sets out, as a reach is: an arm that
points at what is behind its back goes as near that way as an arm does, stays out, and says `short` once (`fail`);
turn to the thing first.

`reach(hand, place, { by })` takes a point of what the hand holds to the place, and not the hand: the tongue of a
belt to its buckle, a pen to the paper, a key to a lock. `by` is a point in the thing's own space or one of its
`spots` by name. The hand is sent, the point is looked at where that leaves it, and the hand is sent again by what
is missing, four times in the frame (the wrist turns as the arm goes, so once is not enough); it arrives within
millimetres and follows a place that moves.

**The arm** (`reachTo`, `src/anim/reach.ts`). Whatever is asked, the arm is one a body has, in every frame:

- The elbow folds no further than it folds, and the upper arm goes no further behind the body or across it than a
  shoulder takes it (`limits.ts`). The elbow is first taken round the line from shoulder to wrist to the nearest side
  that spares the shoulder; then the shoulder is held to its range outright, and the hand is left short.
- The elbow is not carried over both its shoulder and its hand (a wing), unless a `pole` asks for its side.
- No part of the arm goes into the trunk (the ribs as the barrel a clip's arms are kept out of, closed at the root of
  the neck), and wrist and palm not into the head: a place inside the body is one the hand goes up to and is that much
  short of, and on the way to the far side of the body the hand goes round by the front.
- A hand that has more than a quarter turn to go round its shoulder (from hanging to over the head, or behind it)
  goes by an arc at arm's length, by the front, and to a place behind the body over its own shoulder: not straight
  there, close past the shoulder, where an arm has no room to fold. It goes along that arc at an even pace, as much
  of the turn as the reach is eased in: the middle of the arc is drawn close past the shoulder, and gone along by
  the reach's weight alone a hand let go from behind the head came down half a metre in one frame.
- The elbow swings to a new side no faster than 8 rad/s (`handTo`'s `near` and `most`: the side it was on in the frame
  before, as `elbowOf` said after that frame's solve, and how far round it may be in this one): where the nearest side
  the shoulder has is far round from the last, it swings there over some frames and does not jump. It is the whole
  solve that is held to it, not each pass: the arm is solved free, and where that has the elbow too far round, again
  with the elbow where it gets to (`reachTo`'s `pin`). An arm at rest is then the same arm at any frame rate. The arm
  that is seen goes on from the arm that was seen: of one that keeps a thing as the scene has it (`keep`) that is the
  second solve, and in the frame that stops, the first goes on from where the second had the elbow.

What `reachTo` and `handTo` give back is how far the grip is from the place after all that, the wrist's own range
included: the one number the acting layer asks, before a hand sets out and once it has arrived. `forced.most` says how
far round the elbow had to go. `npx tsx scripts/dev/scene-run.ts --bends` plays the preview's scene and lists every
joint that left its range on the way and every pose that is in range and still not a body's (an elbow that jumps, an
arm in the trunk, a wing, a bow to a thing overhead): it has to end `bends 0`.

**The arm under a hand that has a turn** (`handTo`, `src/world/legs.ts`; `reachTo`, `src/anim/reach.ts`). The arm is
solved for the hand as a whole, in the order an arm does it. The elbow goes round the line from shoulder to wrist to
where the forearm lies along the hand as nearly as the place allows (`SWIVEL`: 70° out from where an elbow hangs
and never up over the line, 30° in to the body, and only as far as the wrist would otherwise be bent past 25°, all of
it from 60°; chosen once a solve, and kept by the solves that follow for the same frame). The forearm turns the hand
over, all of it (`forearmTakes`), so the wrist only bends. And what is left for the wrist is held to what a wrist
bends to easily (`WRIST_EASY`: 50° and 22° to the side) where the hand may give, the thing in it going with it; with
`firm` (a hand laid on something that does not move for it, a thing that has to stay as it is) the wrist goes on to
all it has before the hand gives. On its way (a weight short of 1) the hand comes round on its own forearm: the wrist
is as far between the clip's bend and the bend it has there as the hand is between the two places. Going from one
turn to the other in the scene while the arm swings under the hand took the wrist through bends neither end has.

**Lines.** `f.expression.say(text)` shapes the mouth by the words and returns the seconds they take (`SPEECH_PACE`
a unit; `speechOf(text)` gives the sounds and the length for a line nobody's mouth says). A scene uses the number to
keep the line on the screen and to know when the next may begin. It goes by letters, not by a dictionary, with the
letters that are written together for one sound taken as one (`sh`, `ch`, `th`, `ph`, `ck`, `ng`, `oo`, `ee`, `ea`,
`tion`): good for a mouth in a comic in most languages that use these letters, not lip-sync to a recorded voice
(drive `expression.mouth` from the sound for that).

**The camera** (`src/world/shots.ts`). `closeUp`, `overShoulder` and `twoShot` give a `Framing` (`from`, `at`, `fov`)
from where heads and shoulders are, so one shot holds a small body and a tall one, and one who gets up in the middle
of it. A head is not taken as it is in that frame: a shot aimed at the eyes themselves, from in front of the head
bone, shakes with every shake of the head and swings round whoever nods. `Performer.head()` is the eyes as the
chest carries them and the look has turned them, with what the neck does besides followed over a second and more
(a nod hardly, a head that stays bowed in the end), and `facing` the way the face is turned by the body and the
look alone. And a `Framing` that is filled again is the same shot: each head it is set by is left the room a body
sways in where it stands (3% of its height, or 7% of how high the picture is there) and followed only out of that,
that far behind (`held`); the way the camera stood is kept while the face turns less than 50 degrees or the line
between two less than 18, and brought after no further than that (`yaw`); the shoulder stays the same (`side`). A
framing made anew begins a new shot. `closeUp` stands in front of the face (`facing`), turned `side` degrees, at the distance
that makes the picture as tall as the `size` asks (`face` 0.21 of the body's height, `bust` 0.36, `waist` 0.6, `full`
1.25). `overShoulder` stands, seen from above, on the line from the other's face through the shoulder and 0.55 m
behind it, a little over the shoulder's top and only a little of the way the line goes up or down: straight down the
line it went under a table to look up at one who stood. It picks the shoulder that has the head least in the way
and keeps to it while the same `Framing` is filled again. `twoShot` stands off the middle of the two, far enough for
both heads at the picture's `aspect`. `clearView` moves a camera out of bodies and solids. They are places to start
from: which shot, the cut and the move between are the game's.

**What it does not do.** Without a `Performer` a handled thing sits in the hand by its grasp, but nothing keeps it
level or takes it to the mouth: that is laid over the clip by the acting layer. The thumb comes round to the fingers
(`Pose.hand`) and a hand has three shapes for a thing (round it, laid on it, in the fist), but the four fingers move
as one: they do not each find their own place, a thing too wide for the hand is held by its edge, and nothing is
changed from one grasp to another in the hand (the thumb of a laid hand coming under the thing is one grasp, not two). Two hands on one thing (a tray, a box) are the `Carrier`'s, not this. A chair is drawn in after sitting and
pushed back before rising; nobody pulls one out from under a table to sit on it, so it still has to stand pulled out
to begin with. Nothing opens a door by itself: the scene swings it, with a hand on the handle if it likes, and lets go
when it likes; a door that swings is best left out of the solids, or it sweeps whoever opens it aside. The bow is at
the waist, not at the hips over planted feet, and no knee bends for a reach, so a thing low and well in on a table is
out of reach sooner than it would be for a person, and the floor always (`fail`): stand nearer, or take it with the
hand on its side. A hand keeps out of its own body, not out of the set: nothing takes it round a table's edge or a
cupboard's door on the way to a thing (`way` draws a thing out before it comes back, and that is all). While a
gesture plays the face is the gesture's own unless `expression.face` is set. A watched thing in the watcher's own
hand turns the head down to the hand, which is seldom meant. Two who are sent to the same mark push each other off it.
A gap is leapt only on a `goTo` and only straight across, at the pace it was sent at: nothing takes a run-up by
itself, picks up speed for it or slows before an edge, a sprint is at its speed from the first step, and one that is
led (`lead`) neither leaps nor falls, since who leads it says how high it is. Nobody catches a ledge it falls past,
climbs down what it could climb down, or lands other than on its feet.

`demo/preview/cues.ts` is a cue sheet written against this, and `scenes.ts` lists six scenes on it, each with a
set of its own (`breakfast.ts` in `flat.ts`; `drill.ts`, `cabin.ts`, `gorge.ts`, `roofs.ts` and `station.ts` with theirs): the
place to look for how it reads in use (`docs/DEVELOPMENT.md`, "The preview app").

## What is designed for, not built

- **More of the rag doll.** The doll and getting up from the back and the front are built (above). Still to come:
  the planter taking the feet as they come under the body, a doll that pushes what it falls against, and a doll that
  is only partly limp (an arm, or a body that still tries to stand).
- **Aids and prosthetics.** A cane, a crutch or a peg is a ground contact like a foot (`part: 'tip'`): the planter's
  loop is per support, not per leg, and wants a third entry with its own down test. On level ground the clips
  already stand an aid's foot on the floor and walk it (`docs/ANIMATION.md`, "A walking aid"); on a slope or a
  stair nothing holds it to the ground yet.

## Adding to it

- A new thing to use: an affordance type in `contact.ts`, the arithmetic beside it as plain functions, a controller
  with `update` / `pose` / `done` and its `contacts`, a test in `tests/world.test.ts` that the hands and feet are where
  the thing is, and the thing itself in `demo/preview/climb.ts` with a case in `Doing.offer`.
- A clip that a controller places must say where its world is in its own comment (the ledge `Mantle` hangs from, the
  spot `PickUp` reaches for): the controller's numbers are those numbers.
- Look at it: `node scripts/dev/world-shot.cjs <prefix> "<steps>"` drives the World view (`at x,z,yaw; stick lx,ly;
  use; wait ms; cam yaw,pitch,dist; shot name; js <code>`) and writes pictures. The software renderer runs the world
  slower than the clock, so wait generously.
