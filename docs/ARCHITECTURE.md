# How Flexoid is put together

A character is a function of a small JSON config. Nothing is loaded: the skeleton, the body, every garment, the textures and the animations are computed, and recomputed when the config changes.

```
FlexoidConfig ──► age, build, frame ──► body sliders ──► Rig (joints, tubes, scale K)
                                     │
        parts worn (one per slot) ───┤  each part draws into colour channels:  Ctx + MeshBuilder
                                     │       wear: tears cut the cloth, threads hang from the hems
                                     ▼
                         body, drawn last, minus what the clothes cover
                                     │
                         contact shadows across all pieces, colours packed to bytes
                                     │
                         one SkinnedMesh per colour channel, all on one Skeleton
                                     │
                         clips baked for this skeleton on demand (cached)
```

## Coordinates and units

- +Y up, the character faces +Z, the character's left is +X.
- Everything is modelled in **reference space**: metres on a figure 1.75 m tall. `rig.K` scales reference space to the character's real height (`params.height`), and is applied once, when geometry is baked and bones are placed.
- Angles around a tube (`theta`) are radians. On the torso, neck, head and legs: 0 = the character's left, 90° = front (`FRONT`), 180° = right, 270° = back (`BACK`). On the arms, which are modelled in T-pose: 0 = front, 90° = up, 180° = back, 270° = down. On legs, `t` grows downward (hip → ankle); on the torso it grows upward (crotch → neck).

## Module map

| Path | What it is |
|---|---|
| `src/core/params.ts` | the body sliders (`BODY_PARAMS`), their ranges and defaults; `resolveBody(sliders, base)` |
| `src/person.ts` | `age`, `build`, `frame` and `features`: the slider values (`personBody`), face lines and hair colour such a person starts from. A frame, an age and a kind of face are tables of factors on the sliders (and of what is added to the two that run either side of 0); a child's table is what makes its face a child's. A config's own `body`, `face` and `colors` are laid over them; with none of the four the base is `DEFAULT_BODY` |
| `src/core/bones.ts` | the skeleton: 63 bones (humanoid naming, three per finger, four cape bones, and the seven `HELPER_BONES` for what a hand moves on the body: a scabbard, a coat's front), skin-weight helpers (`skin`, `skinMix`, `skinRamp`, `skinMirror`, `mirrorBone`) |
| `src/core/tube.ts` | `Tube`: a stack of super-elliptic rings along an axis; surface lookup and weights. A tube can carry a `relief`, a shape laid over its rings that `pos`, `surf`, `point` and every loft follow |
| `src/core/bust.ts` | `makeBust`: the two forms of the bust, the torso's relief on a body whose `bust` slider is above 0 (`rig.bust`). Two heights, one for bare skin and one for a stiff sheet that spans most of the hollow between the forms and hangs a little way under them; what is built lies between the two by `bust.span`, which `Flexoid` sets per part from the worn top's tags |
| `src/core/rig.ts` | `buildRig(params)`: dimensions (`Dims`), joint positions, the eleven tubes with their named landmarks, finger layout |
| `src/core/builder.ts` | `Sink` (raw vertex streams per channel), `addGrid`, `loft` (a shell over a tube), `sweep` (a section along a path), `addGeometry`, `paintShading`, `MeshBuilder` |
| `src/core/prims.ts` | `ball`, `lathe`, `box`, `cyl`, `sheet`, and the placement helpers `xf`, `facing` |
| `src/core/occlusion.ts` | contact shadows between pieces: `shadeFrom` (over colours kept apart from the mesh, written as bytes; the full build) and `shadeOcclusion` (in place; the game build) |
| `src/core/weather.ts` | `grime` (stains and mud in the vertex colours) |
| `src/core/math.ts` | `clamp`, `lerp`, `smoothstep`, `band`, `spow`, `hash`, `noise1`, `angDiff` |
| `src/body/body.ts` | `buildBody`: skin for what the clothes leave bare, limb-to-torso joins, hands, feet, surface anatomy; face options |
| `src/body/head.ts` | the sculpted head grid, eyes, and the painted face and eye textures. The skull's outline is the head tube in `rig.ts` (`faceWidth`, `cheeks`, `chin`, `jaw`); the grid lays the features on it at fixed heights, which hats, glasses, masks and beards rely on, and shapes them by the rest of the `Face` sliders; `grid.look` hands the painter what it needs to draw the same nose, cheeks and lips. `grid.soft` (0..1, from the `jaw` slider, or from full cheeks) is how soft the face is: the sculpt fills the cheeks and lips and rounds the chin by it, the paint thins the brow and holds back the pen. Lines across the cheeks and up the nose are drawn only at `lines: 'heavy'` and `'aged'` |
| `src/body/shoulder.ts` | the chest-to-arm blend and the shoulder weights that clothes share with the skin |
| `src/parts/types.ts` | `PartDef`, `Ctx` (the build context), slots, themes, the registry |
| `src/parts/util.ts`, `gear.ts` | shared garment and strapped-gear helpers (see `PARTS.md`) |
| `src/parts/*.ts` | the catalogue: one file per slot family, plus `historic.ts`, `modern.ts`, `scifi.ts` and `everyday.ts` (working dress and the everyday presets); `themes.ts` files the core parts under worlds, and everyday things under every world they turn up in; `all.ts` imports everything |
| `src/parts/about.ts`, `clash.ts` | what each part is and who wears it, in words (and the `frame` and `weapon` tables); which parts cannot be worn together |
| `src/parts/tear.ts` | wear and tear (see `WEAR.md`) |
| `src/materials.ts` | one `MeshStandardMaterial` per channel: look per `MatKind`, `weathered` colours |
| `src/textures.ts` | the small tiling inked texture per material kind, at four wear levels |
| `src/ink.ts` | `InkRenderer`: the outline pass |
| `src/paint.ts` | `PaintHold`: the figures' materials under a game's hard light and filmic tone mapping |
| `src/anim/*` | pose language, IK solver, clips, baking, cape solver, where a body touches what it sits on, gestures laid over a gait (see `ANIMATION.md`); `fit.ts` carries a clip to another body (`Stance`, `fitClip`) |
| `src/game/bake.ts` | the game build: pieces in, one welded mesh and its atlas out, as plain arrays (`bakeGameData`, `GameData`) and as meshes (`gameMeshes`); `GameOptions`, the four levels in `gameSettings` |
| `src/game/hidden.ts` | which triangles lie under another piece (`findCovered`), which thin pieces lie on a surface (`lyingOn`), lifting layers apart (`settle`) |
| `src/game/simplify.ts` | `thin`: rows and columns out of every grid until the figure is on budget, or until the next one would lose more than the tolerance |
| `src/game/atlas.ts` | `sharpAtlas`: the atlas of level 0, every tile in a block of its own at full size, with the textures for roughness, metalness and glow |
| `src/game/serve.ts`, `src/worker.ts` | game builds for another thread: `serveBuilds` (the whole of a worker's script, which `worker.ts` is), `localWorker` (the same on this thread) |
| `src/Flexoid.ts` | the class users hold: config in, meshes and mixer out |
| `src/config.ts`, `presets.ts`, `random.ts` | config types and palettes; the 59 presets and their grouping; `randomConfig` (any body in anything), `randomPerson` (the ordinary people of a walk of life: the tables of odds at the top of it are where a crowd is tuned), `randomFeatures` and `randomFace` (a kind of face and a shape of its own, each from a stream that depends on the seed alone, so adding to them never changes what else a seed gives), `recolor` |
| `src/catalogue.ts` | the catalogue as data for tools and language models: `describeCatalogue`, `catalogueText`, `configSchema`, `validateConfig` |
| `src/carry.ts` | things kept on the body: the carry points' names and what each says of itself (`CarryInfo`), what a part hands over while it builds (`Kept`), what a clip that draws is for and was baked for (`ClipCarry`, `ClipCarried`), their mirror images, and `carryPoints` for a loaded file |
| `src/parts/things.ts` | the kept things and what holds them, drawn in the thing's own frame: `pistol`, `holster`, `mouth`, `block`, `bent` |
| `src/parts/pockets.ts` | pockets, pouches and bags as places a hand goes into: `keepIn` (a carry point turned for the hand that lies in it), `keepAt`, `keepOn`, `breastPocket`, `insidePocket`, `beltPouch`, and what such parts `keep` |
| `src/hold.ts` | things in hands: where each hand's grip point sits and how it faces (`gripFrame`), the closed hand (`closedHand`) and the hand with a small thing between two fingers (`pinchedHand`), both stored on the grip node, `HandGrip` (keeps a hand closed or pinched on a Flexoid or on a loaded file) |
| `src/expression.ts` | the moving face: the two shapes over the head grid (`headShapes`), laid on the meshes with what rides the jaw (`shapeFace`), and `Expression`, which talks and blinks on a Flexoid or on a loaded file |
| `src/export.ts`, `src/node.ts` | GLB/glTF export; shims that make it work in Node |
| `demo/` | the Workshop (`main.ts`), the contact-sheet page (`sheet.ts`) and the plain props it puts in hands (`props.ts`) |

## The rig

`buildRig` turns the sliders into:

- **`dims`** – key measurements in reference space (`hipY`, `shoulderY`, `shX`, `elbowX`, `wristX`, `legU`, `legL`, `hh` head height, `hs` head scale, …). Parts read these instead of hard-coding heights.
- **`joints`** – rest position of every bone.
- **`tubes`** – `torso`, `neck`, `head`, `armL/R`, `handL/R`, `legL/R`, `footL/R`. Right-side tubes are mirrors of the left.
- **`K`** – the scale that puts the crown at `params.height`.

A **tube** is the central idea. It is a stack of rings along a straight axis; each ring has a centre, four radii (so front/back and inner/outer can differ) and a super-ellipse exponent (2 = ellipse, higher = boxier). Between rings everything is interpolated smoothly. A tube answers:

- `surf(t, theta, outP, outN)` – the surface point and normal at `t` (0..1 along) and `theta` (around)
- `skin(t, out)` – the bone weights at `t`
- `m(name, ds)` – the `t` of a named landmark plus `ds` metres; `tOf(s)` / `sOf(t)` convert between `t` and the coordinate along the axis
- `ring(t)`, `pos(t, theta)`, `stations(from, to, density)`, `length`

Landmarks:

| Tube | Names |
|---|---|
| torso | `crotch`, `hips`, `belt`, `waist`, `ribs`, `chest`, `shoulder`, `collar`, `neckBase`, `neckMid`, `neckTop` |
| neck | `base`, `mid`, `top` |
| head | `chin`, `mouth`, `nose`, `ears`, `eyes`, `brow`, `hatLine`, `hairline` (and the rest in `rig.ts`) |
| arm | `start`, `shoulder`, `bicep`, `elbow`, `forearm`, `wrist`, `end` |
| hand | `wrist`, `palm`, `knuckles`, `tip` |
| leg | `start`, `hip`, `thigh`, `knee`, `calf`, `shin`, `ankle`, `end` |
| foot | `heel`, `ankle`, `arch`, `ball`, `toe` |

The body is drawn from these tubes, and **clothes are drawn as shells offset from the same tubes**. That is why clothes fit every body, and why they deform exactly like the skin under them: a shell vertex takes the tube's weights at its `t`.

## Building a character (`Flexoid.rebuild`)

1. `fit(body)`: `buildRig(body)`, bones placed, inverse bind matrices set, the grip points put in the hands. Only when the body sliders changed; a change of clothes leaves the skeleton as it is. `body` is every slider, already resolved: the constructor and `setPerson` lay the config's sliders over `personBody(person)`, so nothing below this line knows about ages or builds.
2. A `Ctx` is made for the rig; `c.worn` lists the part of every slot, so parts can see each other. One `Ctx` serves the whole build, and parts are built in `SLOTS` order: what an earlier part leaves on it (`c.hung`, the shapes of the skirts drawn so far) a later one reads as `c.skirts`.
3. Hat, full-head mask and raised hood decide what happens to hair and ears (`hideHair`, `hatLine`, `hideEars`, `hoodUp`).
4. For each worn part, in slot order: a fresh `MeshBuilder`; `c.begin(def, level)`; `def.build(c)`. If the tear system reports the build cut something it should not have (`tears.conflict`, `tears.layered`), the part is built a second time with the hem rules corrected. Then `tears.fray` hangs threads from torn hems, `tears.clip` removes whatever was sewn onto cloth that is now gone, and the part's `covers` (minus what the tears expose) are collected. A part that is the same as last time, and got the same answers, is not built: its meshes and covers are kept (below).
5. `commit`: one geometry per channel, scaled by `K`, painted shading baked to vertex colours, grime added for worn parts, one `SkinnedMesh` named `<slot>_<channel>` with one material. The float colours are put aside (`base`) and the mesh gets a byte attribute to be filled in step 7.
6. The body is built last (`buildBody`), skipping every stretch of tube a part declared covered. Channels: `skin`, `head` (painted face texture), `ear`, `earIn`, `eye`. Kept as well, while the face, the covers and what it asked stay the same.
7. `shadeFrom` darkens vertices that face nearby surface of *any* piece (under a chin, inside a collar, under a pack) and writes base colour × shadow as bytes: over every mesh, kept or new, since a piece that stayed can be in the shadow of one that changed.
8. If the skeleton changed and a clip is playing, it is re-baked for the new skeleton and resumes at the same time (`rebake`).

Changing a colour does none of this: `setPartColor` and `setColor` only set material colours (and repaint the face texture for skin tone).

### What the outfit keeps

A part with `keeps` places its carry points as it builds (`c.keep`), and step 4 collects them with the part (`built.carry`, so a kept part keeps its points). After the build `setCarry` puts a node for each on its bone, named for the place and with what it says of itself in `userData.carry`; the first part worn that keeps something at a place has it, and a point whose part is gone is taken off the skeleton. When the set of points changes, a playing clip that draws is baked again for the new place (`settle`).

The thing itself is drawn by the part until `thing(id)` is asked: then the place is in `Flexoid.out`, the part is built without it (its `sig` says so), and `makeThing` runs the part's build once more with `c.alone` set, which sends only that thing's `draw` into a builder of its own. Its vertices are moved into the thing's frame and it becomes a `Group` of plain meshes on the carry node, tinted with the part's materials (`refreshThings`, after every build that touched its part). A game build bakes those pieces with the figure's (`thingPieces`, below) and the group holds one mesh, `thing_<holds>`, with the figure's material; a worker is sent which points are out with the config, and until its build arrives the group holds the plain meshes.

A pocket is a carry point that keeps `ITEM`: no `draw`, `inside: true`, and a frame made for a hand instead of a thing (`keepIn`). `stow` hides what is put on one and `hold` shows it again; `thing` and `thingsOut` leave them alone.

A part worn the other way round (`flips`: its own `mirror`, else the character's `leftHanded` where it keeps a thing of its own; pockets alone do not follow the hand) is built as written, with `c.out` mirrored going in, and then mirrored coming out: `MeshBuilder.mirror` negates x, swaps each vertex's bones for their opposites and turns the triangles over, and `mirrorKept` moves the carry points across.

### What is kept between changes

`Flexoid.built` remembers, per slot and for the body, what the meshes were made from: the part, its wear level and the detail (`sig`), and everything the part asked about the rest of the outfit while it was being built, with the answers (`reads`). A slot is drawn again only if its `sig` changed or one of those questions has another answer now (`c.same(reads)`); a new skeleton clears everything.

The questions are recorded by the context itself, so a part does nothing for it:

- `c.worn` is a proxy: reading `c.worn.top`, `'cape' in c.worn`, and so `c.has('top', 'thicksleeves')`, records the slot and the part found in it. Listing the whole outfit (`Object.keys(c.worn)`) records a question that never has the same answer.
- `c.hatLine`, `c.hideHair`, `c.hideEars`, `c.hoodUp` are accessors that record themselves.
- `c.memo(key, make)` is for a value several parts share in one build (the torso ease of the top, the scalp under a hairstyle). It computes once and remembers what `make` asked; every later caller is recorded as having asked the same, which a plain module-level cache would hide from all but the first.
- `c.skirts` is the one thing a part leaves for those after it: the shapes of the skirts the top and the bottom hung and the grid each was drawn in, collected in `c.hung`. Reading it records the top, the bottom and the shapes themselves, so an apron cut to a skirt is drawn again when the skirt changes or hangs differently. A part that is kept puts its skirts back in `c.hung` for the next to read.
- How a part lies over a bust (`rig.bust.span`, set before each part from the top's tags) is a question about the top. It is recorded for a part only if the part asked for a point on the two forms (`Bust.asked`, set in `height` where they stand off the chest): a scarf follows a change of top, boots do not.

The answer compared is the `PartDef` object, not a tag: a belt that asked whether the top has thick sleeves is drawn again when the top becomes any other top. Coarser than it could be, and never wrong.

So the rule for parts (`PARTS.md`): whatever a shape depends on outside the part is asked through `c`. Module state, or a field stashed on the context by an earlier part, would be invisible here, and the part would stay as it was when it should have changed. The `live changes` tests change a character step by step and compare every mesh, byte for byte, with a fresh build of the same configuration; run them after touching anything parts share.

On a fully geared character (Salvager, 54 meshes, default detail): a hat or a belt 20–50 ms, gloves or boots 80–120 ms, a coat 0.3 s, body sliders or the outfit's condition 0.4 s; a whole build is 0.3 s. Of a small change about 20 ms is step 7 over the whole figure, most of it marking triangles in the grid.

## The game build (`{ game: true }`)

The same steps as above, but `commit` collects the pieces instead of placing meshes, nothing is kept between changes, and `bakeGameData` makes one mesh of the pieces. `gameSettings` turns `lod` into the options the steps read; levels 1 to 3 differ in numbers only, level 0 skips or replaces the steps marked so.

1. **What goes.** The ink channel, and line work: grids narrower than 6 mm that lie on another surface (`lyingOn`). `lines: true` keeps the second kind, `'ink'` both (level 0).
2. **What is hidden** (`findCovered`). A ray along the normal of every vertex, and of a few points inside every triangle, looks 3 cm out for another piece. A triangle is hidden when all of them find one and no bare point is near; the margin grows with how differently the two pieces are skinned, so what could slide into view stays. Loose cloth (`Sink.loose`: skirts, anything on the cape bones) hides nothing, and neither does a surface that lies exactly on the one asking (both faces of a vane, a band a part drew twice): each would hide the other.
3. **Thinning** (`thin`). Every `addGrid` records its grid in `Sink.grids`; rows and columns are taken out one at a time, cheapest first, until the triangle count is on budget. The cost of a row is how far the surface moves without it, in the rest pose and with the bones bent (so elbows and knees keep their rings), times a factor for the head and eyes and, at a budget, for what is worn on the face (glasses, a beard, a mask: small, and the first thing looked at). Quads are present, hidden (drawn or not, whichever is cheaper) or gone (torn away), and closing a hole costs extra. With a `tolerance` the loop also stops at the first row that would cost more than that, and the cost counts the painted shade as well (a step of colour as a hundredth of the length): level 0 has no budget and stops there.
   **Layers hold on a head.** Thinned by shape alone, a band comes to lie under the shell it is on, a beanie's cuff under its crown and hair through the cap over it, and each shows as blocks of the other. So step 2 also notes, for every vertex, up to three surfaces of other meshes straight under it and over it (`CoverResult.under` and `above`; `Lie` in the thinning: a place on the other's grid, and the gap), and with a budget a line costs more where taking it out puts a layer under one that is drawn there, or less than `room` (0.5 mm) over it: the shortfall itself up to 1.5 mm, which step 4 mends, eight times that from there, and never more than 3 cm on top once it is through. That price is not multiplied by `care`, which is for shape. A line held back this way is offered again as what lies under it thins. Only the links with a hat's piece at one end are handed to the thinning (`lie` in the bake). Order held costs triangles, and they come from whatever is not held: with every layer of a figure held it was a tenth of level 3, a cloak had half its triangles and showed its lining, and a shirt's stripes were paid for by the beard, the gloves and the trouser legs. A body's layers are lifted clear in step 4 instead, as before; that did not keep a band on its shell or a cuff over hair. Hats get no extra `care` either: at one and a half times their shape cost they take enough from the body to open a slashed sleeve at level 2. Linked are a surface over another mesh's, and the far face of a wall (the sweat ring inside a hard hat's shell, which would otherwise come out through it). Not linked: pieces of one mesh (the locks of one head of hair run through each other as they are made, and a price on that lifts their flanks off the head); a surface drawn twice in one place; and anything under cloth that hangs free. Apart from that, a grid of the body's skin that is a point at both ends keeps its last ring (`ThinMesh.whole`): a hand thinned to nothing leaves its fingers in the air.
   **The face holds.** The face is painted along the head's own rows (a lash line is so many rows wide), so a build with a budget builds its head as fine as the configuration asks (`Ctx.headDetail`), whatever detail the level builds the rest at, and thins it from there. A part can pin lines of its grids in its `Sink`: `frame` lists rows and columns that never go, `pockets` pairs of lines that keep one between them. The head pins both lids, the brow and six columns across each eye (shut, just open, two between, just open, shut), and keeps a row of the hollow behind the eyeball, whose walls would otherwise come to lie across the eye. For the head and the eyes the cost of a line also counts how far what is painted there would slide (`ThinMesh.paint`), where the picture changes along the way. The eyeball of such a build is the patch of the ball that the lids show, with a skirt that falls away behind them (a whole ball comes through skin that has gone flat over it), and `settle` leaves it where it is: it lies in front of the hollow's floor and behind the lids, and has no place in the order of layers.
4. **Layers** (the tuck in `bakeGameData`, then `settle`). Coarse polygons of one piece cut through coarse polygons of the piece under it, so the two are given room. How much is measured spot by spot: for every block of a grid that lost lines, the furthest a point that went stood off the straight run between the corners that stayed (a trouser leg is straight at the knee whatever its seat does, so the worst of a garment says nothing there). First what a cover hides is tucked in along its normals until the gap to the cover is what thinning moved either of them at that spot (`findCovered` reports the gap, the cover and the place on it): up to 3 cm where it is out of sight, up to 1.2 cm on the rim of that, never where it shows, and never near the far side of the thing itself (the two faces of a shield, a spear's shaft). Then `settle` keeps every piece clear of what lay under it in the full build, in order from the skin out: a tucked layer comes back up where it would go into the one under it, and a layer goes up where tucking was not enough, by at most 2.4 cm, each corner of a triangle by its share of the point that was too low. What was under a piece at a spot is asked of the full build along the same ray, up to 4.8 cm above where the piece is now: a fold that thinning flattened stood out from there, and so did the fold of the layer under it. The order comes from step 2, which counts for every pair of pieces how often one was found over the other, looking out from the lower one and in from the upper one (a stripe narrower than the cloth's grid has none of the cloth's vertices under it). Two pieces found over each other in turns (tufts of a beard) have no order and are left alone, and where the order runs in a ring (the trouser leg over the boot's trim, the trim over the cuff, the cuff over the leg) the weakest link is left out. All of it is skipped when thinning moved nothing by more than 0.6 mm (level 0): every layer is where the full build has it.
   **Kept things** (`GameOptions.thing`, levels 1 to 3). A sword is a few centimetres across, so by the costs above it goes first. With a budget for things `Flexoid` sets `c.apart`, and `c.keep` draws a thing at home into a builder of its own, whole as when it is alone (blade and all); those pieces go to the bake marked `thing`, `home` and `kept` (the part's slot). A thing that is out goes the same way from `thingPieces`, in its own frame, with the matrix that puts it in its carrier in `kept.at`. The bake thins each thing by itself to `thing` triangles; a thing at home is welded into the figure and the figure thinned to what is left of `triangles`, a thing that is out is laid, thinned and welded apart (`GameData.things`: no skin, the figure's atlas). What sheathes a thing is found from inside: from points a centimetre apart on the thing's surface, a ray along the normal looks 3 cm out for surfaces of the keeping part that it meets from behind, and a grid with a sixth of its surface met this way is the thing's sheath: its lines cost four times as much (`SHEATH`), its rings keep six sides (the leather and the throat round it are millimetres apart, and with fewer sides each would keep corners of its own), and step 4 does not tuck it, since a scabbard tucked under its fittings is narrower than its blade. A strap that only passes the scabbard is met on a few triangles and stays as it was.
5. **Shade and facing** (`spread`). A vertex that stays takes the median painted shade and the mean normal of the rows it now stands for, seen parts only, each counted by the cloth it stood for: the many narrow rows of a rolled hem, dark and turned under, are a finger wide together and do not get to colour the coat's last vertices.
6. **Atlas.** Up to six inked tiles get a band across the atlas (its U wraps, so a tile still repeats along one direction; triangles are sorted into the band by their lowest tile line); the rest become their mean grey in the vertex colours. The face gets a square of 0.31 of the side (half of it in an atlas of 256 px, where 80 px is too few for eyes and a mouth), the eyes one of 1/16.
   With `sharp` (level 0) `sharpAtlas` lays it out instead. A tile repeats over a surface and cannot in an atlas, so every tile gets a block a little over one repeat each way, drawn on past its edge, and each triangle is moved into the block by whole repeats in u and in v; the block is as much larger than the tile as the longest triangle on it (a sliver across a seam that runs over a dozen repeats is clamped instead). Tiles keep the full build's 256 px a repeat and shrink only if the atlas is too small, the face has 1024 px, and surfaces with no tile share a white patch per kind of material. Everything sits on a grid of 8 px, because two textures an eighth of the atlas's size carry the rest of the material: roughness and metalness (`roughnessMap`, `metalnessMap`) and what glows (`emissiveMap`), constant over each block.
7. **Weld.** One opaque mesh, `game_opaque`: colour = painted shade × material colour (× the tile's grey, × a darkening for metal; neither with `sharp`, where the textures say it) as 16-bit vertex colours, weights as bytes; glass goes into `game_glass` with its opacity in the vertex alpha. Every vertex also gets the number of the surface it came from (`inkId`, a byte: skin and face share one, and 128 is added where hollows are painted on already), which is what `InkRenderer` draws its lines between now that the pieces are one mesh. The exporter writes it as `_INKID`, a loader hands it back as `_inkid`, and the renderer reads either.

**The face** (`face: true`; asking a game build for its `expression` makes it again so). `layFace` lays `mouthOpen` and `blink` over the pieces before the bake, as it does over the meshes of a full build. `thin` adds to the cost of a row how far each shape would be bent without it (`ThinMesh.moves`), so the lines that part the lips and edge the lids are the last to go; the weld copies the offsets of every vertex that stays, and `GameArrays.shapes` carries them, through a worker as well. Of the 59 presets' level 1 they move 125–635 vertices, of level 3 25–199. A build made without them is what it was before they existed. With a budget, `blink` also takes the eyeballs 2.2 mm back into the head: a lid of a few triangles sags onto the ball where it shuts, and the ball would show through it.

The bake ends in plain arrays (`GameData`: vertices, indices, the atlas and its two companions, the stats); `gameMeshes` wraps them in geometries, textures and materials without copying. That split is what lets a worker do the work. With `{ game, worker }` a character does not build at all: `rebuild` posts `{ flexoid: 'build', id, config, game, face }` (once per turn of the event loop, however many setters ran; one build in flight per character, the newest configuration next), `serveBuilds` on the other side answers with `Flexoid.gameData(config, game)` and transfers its buffers (`gameBuffers`), and `onBuilt` then does `fit(body)`, `show(data)` and `rebake()` in one go, so the skeleton shown always belongs to the mesh shown. `rig`, `stance` and the clips therefore follow what is shown, not what was last set; `ready` resolves when the two agree. Only the first skeleton is set at once, so clips can be played before the first mesh arrives. Requests carry a number from a counter shared by all characters, which is how several can use one worker. `localWorker` runs the same request and reply through `structuredClone` with the same transfer on this thread, so tests exercise what a real worker does, detached buffers included.

`bones: 'few'` re-hangs vertices in the weld (`FEWER`); the skeleton object keeps its 63 bones so clips and code that name bones still work, and the exporter leaves the unused ones out.

Nothing in the default build runs through this code: a config without `game` builds exactly what it did before (every preset's meshes and clips were hashed before and after when this was added).

The levels are graded by what is lost: `{ "game": { "lod": N } }` cells beside full cells on contact sheets of every preset, and the share of pixels that differ strongly. `docs/DEVELOPMENT.md` has the recipe and the README the result.

## Surfaces, materials and the look

- Geometry carries `position`, `normal`, `uv`, `color`, `skinIndex`, `skinWeight`. UVs are in units of 0.25 m so the shared textures tile at a real-world scale.
- **Colour** is the material's colour. **Texture** is a small grey-scale inked tile per `MatKind`, shared by every material of that kind and multiplied by the colour. **Shading** that a painter would add by hand (dark hollows, worn highlights on edges, shadowed undersides, contact shadows, dirt) is in the vertex colours. All three survive a glTF export as plain PBR + `COLOR_0`.
- Materials are matte `MeshStandardMaterial`s; the comic look comes from the textures and the outline, not from a custom lighting model. The colours are chosen for the Workshop's flat, strong light through Neutral tone mapping. `PaintHold` (`src/paint.ts`) is the one place a shader is changed, and only for a game that asks: through `onBeforeCompile` it adds a few lines to three's standard fragment shader, after the lights have been added up (the diffuse light is pulled towards a level, by `c · light^(1 − hold)`, and the highlight of what is matte is cut) and where the colour is written out (the inverse of ACES Filmic over Neutral, so that the figure comes out of a filmic tone mapping as out of the Workshop's). Its numbers are uniforms shared by all it holds, brought up to date from `onBeforeRender`. A build never touches it.
- `InkRenderer` (`src/ink.ts`) draws the outline as a screen-space pass: lines where materials meet, on the silhouette (heavier), along creases and in hollows. Meshes that share `userData.ink` count as one surface; `userData.noInk` keeps an object and all under it free of lines; `userData.inkValleys = false` is for surfaces whose lines are painted (the face). For a whole game scene `inkRoles` sorts what is drawn into `ink`, `mask` (solid, under `noInk`: drawn into the pass for its depth only) and `skip` (see-through meshes, sprites, points and lines: their materials are switched off for the pass); a skinned mesh is always a figure's and stays inked, which is what keeps a lens its rim in a file baked long ago.
- The face is the exception to "no per-character textures": the head mesh has a painted texture (skin tones, lips, brows, lashes, lines, stubble) and a normal map, laid out in the head grid's own coordinates so paint and geometry always line up. It is painted coarse first and refined between frames (`setFaceResolution`, `refineFace`).

## Body joins

Arms and legs are separate tubes from the torso. On bare skin, `body.ts` joins them: each limb column is traced to the torso surface (`entry`), flares out to meet it at a tangent (`limbRoot`), and its weights fade from torso to limb over a few centimetres. `shoulder.ts` does the same for the chest-to-arm blend and exposes the result (`shoulderBlend`, `shoulderSkin`) so a sleeve or a jacket body lifted over the shoulder moves with the skin; `Ctx.loft` applies those weights to anything drawn on the torso or the arms unless the part brings its own.

## The moving face

The head is a grid whose rows follow the lips and the eyelids (`head.ts`), which is what makes two shapes cheap to state. `headShapes(grid)` gives an offset per grid vertex:

- **`mouthOpen`** swings the jaw about a hinge in front of the ear. `jawWeight` says how much of the swing a point takes: nothing above the mouth line in front, rising to the whole of it 14 mm below, with the line running up to the hinge at the side of the face; `jawMove` turns that into a drop in proportion to the distance in front of the hinge, and a little backwards. Across the mouth the lower lip takes a lens-shaped share of its own, so the lips part most in the middle and not at all at the corners; the row between the lips goes half-way and back, which is the dark of the open mouth (its texels are already the inked line between the lips).
- **`blink`** takes the upper lid's edge down to meet the lower, which rises a fifth of the way; the skin between the lid and the brow unfolds after it, and every point settles on the lid's sphere round the eyeball, lifted where a straight path would cut through the ball on the way.

`shapeFace` scales these to the character, copies them onto the head mesh (the grid's seam column comes twice there), and gives `mouthOpen` to what rides the jaw: every vertex of the `beard` meshes by `jawWeight` alone, and of the `hat` and `mask` meshes where it also lies within 12 mm of the lower face's skin (fading out by 30 mm). If four of five lines of sight from the lips end on something opaque, the mouth is covered and the whole shape is scaled to 40%. A mesh that would move less than a millimetre gets no shape.

Nothing of this is in a default build. `Flexoid.expression` lays the shapes on first use and again after every rebuild; the base geometry is never touched, so `scripts/dev/digest.ts` cannot tell a character with a face from one without. `InkRenderer`'s own vertex shader includes the morph chunks, or the outline would stay behind when the jaw moves.

## Export

`exportGLB` / `exportGLTF` put the character in its rest pose at the origin, take the clips asked for (`animations: ClipName[] | 'all' | 'none'`, plus `extraClips` of your own), add tangents to normal-mapped meshes, run three's `GLTFExporter` and put the live pose back. The file has one skeleton, one skinned mesh per channel with humanoid bone names, and the textures embedded. The two grip points are ordinary nodes under the hand bones (not joints of the skin), written with their closed-hand pose as extras, and anything held at the time goes with them; the carry points are written the same way under their bones, with `userData.carry` as extras and any thing that is out as an object under them; each animation carries its `CLIP_INFO` entry as extras, and one that draws the place it was baked for (`carry`). A clips-only file (`skeletonOnly`) leaves the carry points and what the hands hold out: they are of one outfit. With `face: true` (or once `f.expression` is in use) the head and whatever rides the jaw carry their morph targets, written at rest whatever the face is doing. `GLTFExporter` writes a target for every vertex of its mesh, which on a game build's one mesh is a third of the file for a few hundred vertices that move: `sparseShapes` goes over the finished `.glb`, turns each such accessor into a sparse one (the indices of what moves and their offsets, over a base of zeros) and packs the buffer again without the rest. `sparse: false` skips it. In Node, `src/node.ts` supplies `FileReader`, a canvas stand-in and a PNG encoder; import it before exporting.

With `merge`, `quantize` or `bones: 'used'`, `prepare` (in `export.ts`) makes the meshes the file is to have, for the time of the export, and leaves the character alone:

- **merge** groups meshes whose materials differ in colour only (`sameLook`) and writes each group as one mesh, the colour of every piece multiplied into its vertex colours (16 bits a channel).
- **quantize** stores positions as 16-bit fractions of one box round the whole figure and folds the box into the inverse bind matrices, because a skinned mesh's own node transform is ignored by engines; normals and weights become 16-bit, joints bytes. Weights are 16-bit and not 8 because a hem a metre from its bones moves more than a millimetre for one part in 255.
- A merged mesh carries the face shapes of its pieces, zero for the others, and a quantized one has them in the box's units.
- **bones: 'used'** drops finger bones nothing is weighted to, and their tracks. The grip points and their tracks stay, and a pruned clip keeps its `userData`. Cape bones and helper bones always stay, so every file made the same way has the same bones; the cape's tracks go when no cape is worn and a helper's when nothing hangs on it (no vertex weighted to it, no carry point on it), except from a clips-only file. The fronts of an open coat are weighted to `LeftSkirt` and `RightSkirt`, so its wearer's files have those two tracks in every clip, at rest in all but the ones that go under the coat.

`faceResolution` and `faceNormalMap` swap the face textures for the time of the export. Every file carries the body's stance in the Root node's extras; `exportClips` writes the skeleton and clips alone, and `fitClip` (`src/anim/fit.ts`) uses the two stances to move the hips track and solve the legs again with the pose solver's own formulas (`Solver.solve`): change one and change the other. A fitted clip keeps its source's `userData` but for `contacts`, which were measured on the source's body.

## Design rules that keep it working

- **Parts never know each other by id.** They ask for tags (`c.has('boots', 'tall')`) and layer themselves with the gap helpers.
- **Parts ask through the context.** What a part's shape depends on outside itself goes through `c` (`c.has`, `c.worn`, the hat flags, `c.memo`), because that is how `Flexoid` knows which pieces a change touches.
- **Everything is deterministic.** Random choices come from hashes of the part id (`c.rand(n)`) or a seed, so a config always builds the same character.
- **One mesh, one material, one channel.** It keeps recolouring cheap and exports clean in every engine.
- **The body hides what is covered.** Covers save triangles and stop skin poking through in motion; a tear re-exposes its stretch.
