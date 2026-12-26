# Animals

`src/animals/` makes animals the way the rest of Flexoid makes people: from a small JSON, in code, with no art assets. An animal has a skeleton of its own, one seamless skin over all of it, a painted coat, things it wears, and clips made for its own proportions.

```ts
import { Animal } from 'flexoid/animals';
const dog = new Animal({ species: 'dog', breed: 'husky', body: { fur: 1.5 }, colors: { eyes: '#7fc0dc' }, wear: { neck: 'collar' } });
scene.add(dog.object);          // stands on the ground at the origin, facing +Z, in metres
dog.play('Walk');               // dog.info('Walk').speed is metres a second
dog.update(dt);                 // every frame
dog.set({ pattern: 'spotted' }); // only painted again; a slider builds it again and goes on playing
```

## What is where

| File | What it is |
|---|---|
| `types.ts` | `AnimalConfig` (the JSON), `SpeciesDef`, `WearDef`, `AnimalClip`, the registries |
| `skel.ts` | `Skel` (named joints, legs, roles), `quadruped(joints)`, `shaped(joints, {legs, trunk, neck, tail, head, wide})` |
| `flesh.ts` | `Flesh`: the body as soft forms that run together; it is meshed into one skin and says which bones move a point |
| `paint.ts` | `Spot` (a place of the coat), the patterns (`spots`, `rosettes`, `stripes`, `patches`, `cells`, `noise`, `cloud`, `strokes`, `edge`), the coat's texture |
| `kit.ts` | `Kit`: eyes, ears, locks of fur, claws, hooves, horns, teeth; and the measures of a body for what is worn |
| `pose.ts` | `APose` (the pose language), `Solver` (trunk, legs, muzzle, tail to bones), `keys`, `hold`, `ramp`, `wave`, `blinks`, `ring` |
| `gait.ts` | `GAITS`, `stride(pose, gait, u)` |
| `clips/<plan>.ts` | the clips every animal of a plan has: `quadruped`, `bird`, `swimmer`, `crawler`, `serpent`, `tentacled` (the bat has a plan of its own, in its species file) |
| `birds.ts`, `swimmers.ts`, `crawlers.ts`, `serpents.ts`, `tentacled.ts` | the skeletons and the body parts of a plan: a wing and its feathers, fins, jointed legs, a body that is one line, arms |
| `canids.ts`, `felids.ts`, `perchers.ts`, `fabled.ts` … | what two or more species of a family share. Look here before drawing a trunk, a mane or a skin wing again |
| `wear.ts`, `wardrobe/*.ts` | things any animal can wear |
| `species/<id>.ts` | one animal: skeleton, flesh, paint, parts, breeds, its own clips and things |
| `Animal.ts`, `export.ts` | the class; `exportAnimal(animal, { animations })` for a GLB |
| `game.ts`, `thin.ts` | `animalLevels(config, [1, 2, 3])`: the same animal as one mesh of 8,000, 4,000 and 2,000 triangles (a quarter of that under half a metre) and one picture, for the native renderer |
| `figure.ts` | `animalData(animal, clips)`: its bones and baked clips as plain data; `AnimalFigure`: an animal that moves made of that, without a body |

`species/dog.ts` is the example to read first.

## The game build

`game.ts` draws an animal half as finely as usual and thins that. The skin loses edges (`thin.ts`: cheapest first, by how far the surface moves, with the lines between two colours held) before its coat is laid out and painted anew for the level; eyes, hooves, horns and locks of hair are grids and lose rows and columns. Wool keeps its outline because locks that are left out hand their length and their colour to those that stay, and the ones that stay are drawn wider. What a new species can do for it: draw hair with `kit`'s own locks, not as single triangles, and give whatever is no grid (a wing) few colours with clean borders. Look at it: a cell of the animals' sheet takes `"lod": 2`.

## Looking at it

The dev server must run (`npm run dev -- --port 5173 --strictPort`). A sheet takes about 3 seconds.

```bash
node scripts/animals.cjs out.png --species dog                 # six sides, the head, the form in clay
node scripts/animals.cjs out.png --species dog --breeds        # every breed
node scripts/animals.cjs out.png --species dog --clip Walk,Run --n 8 --yaw 90   # clips as strips
node scripts/animals.cjs out.png --species dog --clips         # every clip, in sheets out-1.png …
node scripts/animals.cjs out.png --species dog --wear          # everything it can wear (or a list of ids)
node scripts/animals.cjs out.png spec.json                     # cells of your own (demo/animals-sheet.ts says what a cell takes)
npx tsx scripts/dev/animal-check.ts dog                        # what is wrong, in numbers: must end in "no faults"
npx tsx scripts/dev/animal-digest.ts dog > before.txt          # a fingerprint of every mesh of it, to compare after a change that should change nothing
npx tsc --noEmit -p .                                          # clean for your files
```

`--breed`, `--set '{"style":"cartoon","body":{"legs":0.6}}'`, `--clay`, `--glb` go with any of them. (An animal asked for in the `faceted` style is drawn in soft paint for now: `styleOf` in `src/animals/Animal.ts`, and `docs/looks/faceted/REPORT.md` for what it would take to cut one.)

## Space

- **Model it about 1 unit big**, whatever it is: a mouse and an elephant both. `scale` is metres to a unit (0.09 for the mouse). Cells, strokes and shading are measured in units.
- +Y up, it faces **+Z**, its **left is +X**. It stands on y = 0. A swimmer has its middle at the origin and no ground.
- Every bone lies unturned at rest. 90 bones at the most, four to a vertex.
- The bones of a pair are `LeftX` and `RightX`; give the left one's place and the kit mirrors it.

## Writing a species

`registerSpecies({...})` in `species/<id>.ts`, which imports its plan's clips (`import '../clips/quadruped'`).

**Skeleton.** `skeleton(t)` returns a `Skel`. For four legs give `quadruped()` the joints as you see them from the left side, `[y, z]` each, and pass them through `shaped()` for the sliders. Get the joints from real anatomy: the hock is a heel, the knee is up at the belly, the elbow at the chest. For another plan build a `Skel` by hand (`bone`, `pair`), fill `roles`, and give each leg a `LegDef`. More bones (a trunk, a tongue called `Tongue`, a dewlap) can be added to what `quadruped()` returns.

**Flesh.** `flesh(k)` draws the body in forms. Hang every form on joints (`k.j('LeftShin')`, `k.local('Head', size)`), never on bare numbers, or the breeds come apart. Draw from the traits and nothing else (no counter, no clock, no random number without a seed): an animal built again with the same traits and detail is given the skin it had, and only its coat, its clothes and its paint are made anew.

- `f.tube({ part, bones, keys: [{ p, r }], k })`: a trunk, a neck, a limb. `r` is a half width: a number, `[side, up/down]` or `[side, up, down]` (on an upright form: `[side, front, back]`). `bones` in order along it; weights blend at the joints by themselves. `k` is how widely it runs into its neighbours (0.02 crisp to 0.06 soft; too large and everything swells).
- `f.ball({ part, bone, at, r, k, turn })`: a skull, a cheek, a muscle, a toe. With no `bone` it is shape only and moves with what it lies in.
- `f.both(() => {…})`: drawn left and again right. `f.limb(name, k, () => {…})`: joins the trunk but never another limb. Every leg, a hanging tail and a wing belong in one, or they web together. (Two legs that touch are kept a cell and a half apart by themselves, as far as they are out of the trunk; `animal-check --all` looks for skin that is still drawn out between two legs.)
- `f.dig({ cut, at, r })` hollows something out; `f.mouth({ corner, tip, open })` cuts the slit the jaw opens by (set `jawOpen` to the same angle); `f.crease(line, width, depth)` presses a line in (muscles, wrinkles, ribs; depth under 0 raises it); `f.relief(fn, most)` lays any shape over the skin (wool, scales, warts).
- `f.cell` is the size of a mesh cell (0.0125 for the dog). `f.finer('y', 0, 0.07, 1.6)` makes a slab finer: feet, head. Stay under about 90k triangles.

A smooth balloon is what to avoid. Look at the clay picture: shoulder, haunch, ribs, brow, cheek and the tendons of the lower leg must read before any paint. Exaggerate: a bigger head, bigger paws, one feature the animal is known by pushed further than life.

**Paint.** `paint(p, c, t)` gives the colour of a place: `p.set(c.coat).mix(c.light, p.under(-30, 25))`. It knows `p.part`, `p.s` (along the form, 0 to 1), `p.round` (degrees round it: 0 the side, 90 the top or the front, -90 under or behind), `p.x/y/z`, `p.nx/ny/nz`, `p.side`, `p.cut`, and `p.on` for what is not skin (`'ear'`, `'earIn'`, `'lid'`, `'lock'`, or your own tag). Patterns are places in space, so they run from the trunk onto a leg with no seam. Edges are hard (`edge(v, at, 0.05)`), as a brush leaves them; soft airbrush gradients look wrong here. Every colour is a named entry of `colors`, so a user can change it. The pen's fur strokes go over it by themselves (`fur`, or `null` for a bare or scaly skin: then draw scales, wrinkles and plates yourself). Do not paint shadows: they are worked out from the form.

**Parts.** `parts(k)` draws what is not skin: `k.eye`, `k.ear`, `k.bead` (a nose), `k.teeth`, `k.claws`, `k.hoof`, `k.spike` (horns, tusks, quills), `k.cord`, `k.lock` and `k.shag` (fur, manes, feathers; they take the coat's colour at their root). Channels beyond `CHANNELS` in `kit.ts` are named in the species' `channels`. The eyes make the animal: big, with a lid that gives it a temper, and looking where the head points.

**Breeds** are where the sliders, options, pattern, colours and manner start: five or more, as unlike each other as the real ones, kin included (a zebra is a breed of `horse`). Check every one of them, the smallest and the largest above all.

**Places.** `k.usual()` finds `hat`, `neck`, `saddle`, `girth`, `nose`, `mouth` and `tail` by measuring. Look at what is worn there; if it sits wrong, put the place yourself in `parts` with `k.anchor('hat', { bone, at, up, ahead, r })`. Add places a game would want (`perch`, `rider`, `trunkTip`).

## Clips

A clip is `fn(p, t, u, a)`: `p` is the pose, always starting at rest; `t` seconds, `u` 0 to 1 (of one stride, in a clip whose `length` is a gait and that runs over several `strides`). Lengths are **leg lengths** and angles degrees, so one clip fits every breed.

- `p.x p.y p.z` move the trunk, `p.up p.left p.roll` turn it; `p.spine({ arch, left, twist })`, `p.hips(tuck)`, `p.neck({ up, left, tilt })`, `p.head(…)`, `p.level()` keeps the head level, `p.jaw(open)`, `p.blink(shut)`, `p.look(left, up)`, `p.ears({ back, out, turn })`, `p.tail({ up, left, curl, sweep, wave, at, turns })`, `p.turn(bone, x, y, z)` for any bone.
- Feet stay where they stand while the trunk moves over them. `p.leg('FL', { up, ahead, out, flat, tip, flex, lay })`, `'F'` both fore, `'H'` both hind, `'*'` all. `free: 1` with `joints` swings a leg by its joints instead.
- `p.muzzle = { k, y, pitch }` brings the muzzle to the ground whatever the neck; `p.lie = 1` lays the trunk on the ground whatever its shape.
- Gaits: `stride(p, a.gaits.walk, u)`, tuned in the species' `gaits: { walk: { stride: 1.2 } }`. The speed follows from the stride, so feet do not slide.
- `carried(p, a)` from `clips/quadruped.ts` first in every clip of a four-legged animal: the neck and the tail as this one carries them (`manner`).

**How a clip moves.** An animal has weight: it gathers before it springs, what goes up comes down no faster than it falls, a move starts in the hips and arrives in the head and the tail late, and nothing stops dead (`ring`, a last overshoot in `keys`). The two sides of the body are never twins. A loop closes: `wave` at whole rounds, `hold` that begins and ends at 0. Something is always alive: breath, an ear, a blink. A one-shot that ends in a pose names the loop it goes on `into`.

**In the water.** In a clip of the kind `water`, y = 0 is the surface: `p.draft` (leg lengths) lets the whole pose down after everything else is solved. `waterline(p.skel, a.L)` is the draft of one that swims with its head up (a third argument, from 0 up, for one that rides higher), `submerged(p.skel, a.L)` that of one wholly under water. A walk on the bottom is a `move`. Two sorts are exempt, and their skeletons say so: `skel.afloat` hangs in the water always and has no ground (fish, jellyfish), `skel.bed` lives on the bed, which is its y = 0 (octopus, starfish, sea slug). The sheets and the page draw the water by this.

Every species has its plan's clips from the start. Put your own over the ones this animal does differently (`Call` is the bark, the neigh, the roar), leave out what it cannot do (`Sit: null` for a horse), and add what it is loved for. A breed may have `clips` and `gaits` of its own over those (`Rut: null` for the hind, which has no antlers).

## Things it wears

A `WearDef` is laid on by measuring the body, so one collar fits a mouse and an ox: size everything by the place's `r`, never by numbers of your own.

- `k.need('neck')` is a place: `at`, `up`, `ahead`, `r` (half the width there). `k.stand('hat')` is a matrix that stands a thing on it.
- `k.strap(channel, centre, normal, { wide, thick, off, arc })`: a band round the body where a plane cuts it; returns its points for buckles and rings.
- `k.cover(channel, backLine(k, from, to), { reach, off, thick, hem })`: cloth over the back, hanging down its sides; returns its points.
- `k.collar()` is the narrowest of the neck clear of the chin, `k.crown()` the top of the head between the ears, `k.tail(f)` a place along the tail. A hat calls `k.cap()`, so that the hair under it lies down.
- `k.cloth(channel, grid)` lays a free piece of cloth, `k.shell(channel, off, where)` grows one out of the body itself (a jumper, a sock), `k.hem` goes along an edge.
- What is worn presses the fur and the feathers under it by itself. Where your animal draws spines or plates that should lie down as well, name their kind: `k.yields.add('spine')`.
- Bows, flowers, bells, brims and buckles are in `wardrobe/fit.ts`.
- `k.cord`, `k.bead`, `k.spike`, `k.lock` with a `sink`; `box`, `cyl`, `lathe` and `sheet` from `core/prims`. `k.flesh.hit(from, dir)` finds the skin, `k.flesh.onto(p)` the nearest place of it, `k.skinAt(p)` the bones that move it, `k.on(bone)` one bone.

A thing any animal can wear goes into the file of its slot in `wardrobe/`; one that only suits a family stays with the family. `for` says who wears it, `not` who does not (plans and species), and a species that has no tail to tie a bow on says `bare: ['tail']`.

Straps have buckles, cloth has a hem, leather has thickness, and nothing floats or cuts through the body in `Run`, `Sit` and `Lie`. Things are original, generic designs: no brand, no known character.
