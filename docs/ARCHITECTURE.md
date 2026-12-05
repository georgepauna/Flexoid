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
| `src/core/bones.ts` | the skeleton: 56 bones (humanoid naming, three per finger, four cape bones), skin-weight helpers (`skin`, `skinMix`, `skinRamp`, `skinMirror`, `mirrorBone`) |
| `src/core/tube.ts` | `Tube`: a stack of super-elliptic rings along an axis; surface lookup and weights. A tube can carry a `relief`, a shape laid over its rings that `pos`, `surf`, `point` and every loft follow |
| `src/core/bust.ts` | `makeBust`: the two forms of the bust, the torso's relief on a body whose `bust` slider is above 0 (`rig.bust`). Two heights, one for bare skin and one for a stiff sheet that spans most of the hollow between the forms and hangs a little way under them; what is built lies between the two by `bust.span`, which `Flexoid` sets per part from the worn top's tags |
| `src/core/rig.ts` | `buildRig(params)`: dimensions (`Dims`), joint positions, the eleven tubes with their named landmarks, finger layout |
| `src/core/builder.ts` | `Sink` (raw vertex streams per channel), `addGrid`, `loft` (a shell over a tube), `sweep` (a section along a path), `addGeometry`, `paintShading`, `MeshBuilder` |
| `src/core/prims.ts` | `ball`, `lathe`, `box`, `cyl`, `sheet`, and the placement helpers `xf`, `facing` |
| `src/core/occlusion.ts` | `shadeOcclusion` (contact shadows between pieces), `packColors` |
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
| `src/anim/*` | pose language, IK solver, clips, baking, cape solver, where a body touches what it sits on, gestures laid over a gait (see `ANIMATION.md`) |
| `src/Flexoid.ts` | the class users hold: config in, meshes and mixer out |
| `src/config.ts`, `presets.ts`, `random.ts` | config types and palettes; the 59 presets and their grouping; `randomConfig` (any body in anything), `randomPerson` (the ordinary people of a walk of life: the tables of odds at the top of it are where a crowd is tuned), `randomFeatures` and `randomFace` (a kind of face and a shape of its own, each from a stream that depends on the seed alone, so adding to them never changes what else a seed gives), `recolor` |
| `src/catalogue.ts` | the catalogue as data for tools and language models: `describeCatalogue`, `catalogueText`, `configSchema`, `validateConfig` |
| `src/hold.ts` | things in hands: where each hand's grip point sits and how it faces (`gripFrame`), the closed hand (`closedHand`), `HandGrip` (keeps a hand closed on a Flexoid or on a loaded file) |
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

1. `buildRig(body)`; bones are placed and the inverse bind matrices set. `body` is every slider, already resolved: the constructor and `setPerson` lay the config's sliders over `personBody(person)`, so nothing below this line knows about ages or builds.
2. A `Ctx` is made for the rig; `c.worn` lists the part of every slot, so parts can see each other. One `Ctx` serves the whole build, and parts are built in `SLOTS` order: what an earlier part leaves on it (`c.skirts`, the shapes of the skirts drawn so far) a later one can read.
3. Hat, full-head mask and raised hood decide what happens to hair and ears (`hideHair`, `hatLine`, `hideEars`, `hoodUp`).
4. For each worn part, in slot order: a fresh `MeshBuilder`; `c.begin(def, level)`; `def.build(c)`. If the tear system reports the build cut something it should not have (`tears.conflict`, `tears.layered`), the part is built a second time with the hem rules corrected. Then `tears.fray` hangs threads from torn hems, `tears.clip` removes whatever was sewn onto cloth that is now gone, and the part's `covers` (minus what the tears expose) are collected.
5. `commit`: one geometry per channel, scaled by `K`, painted shading baked to vertex colours, grime added for worn parts, one `SkinnedMesh` named `<slot>_<channel>` with one material.
6. The body is built last (`buildBody`), skipping every stretch of tube a part declared covered. Channels: `skin`, `head` (painted face texture), `ear`, `earIn`, `eye`.
7. `shadeOcclusion` darkens vertices that face nearby surface of *any* piece (under a chin, inside a collar, under a pack); `packColors` stores the colours as bytes.
8. If a clip is playing it is re-baked for the new skeleton and resumes at the same time.

Changing a colour does none of this: `setPartColor` and `setColor` only set material colours (and repaint the face texture for skin tone).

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

`exportGLB` / `exportGLTF` put the character in its rest pose at the origin, take the clips asked for (`animations: ClipName[] | 'all' | 'none'`, plus `extraClips` of your own), add tangents to normal-mapped meshes, run three's `GLTFExporter` and put the live pose back. The file has one skeleton, one skinned mesh per channel with humanoid bone names, and the textures embedded. The two grip points are ordinary nodes under the hand bones (not joints of the skin), written with their closed-hand pose as extras, and anything held at the time goes with them; each animation carries its `CLIP_INFO` entry as extras. With `face: true` (or once `f.expression` is in use) the head and whatever rides the jaw carry their morph targets, written at rest whatever the face is doing. In Node, `src/node.ts` supplies `FileReader`, a canvas stand-in and a PNG encoder; import it before exporting.

## Design rules that keep it working

- **Parts never know each other by id.** They ask for tags (`c.has('boots', 'tall')`) and layer themselves with the gap helpers.
- **Everything is deterministic.** Random choices come from hashes of the part id (`c.rand(n)`) or a seed, so a config always builds the same character.
- **One mesh, one material, one channel.** It keeps recolouring cheap and exports clean in every engine.
- **The body hides what is covered.** Covers save triangles and stop skin poking through in motion; a tear re-exposes its stretch.
