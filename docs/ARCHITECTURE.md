# How Flexoid is put together

A character is a function of a small JSON config. Nothing is loaded: the skeleton, the body, every garment, the textures and the animations are computed, and recomputed when the config changes.

```
FlexoidConfig ──► body sliders ──► Rig (joints, tubes, scale K)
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
| `src/core/params.ts` | the body sliders (`BODY_PARAMS`), their ranges and defaults |
| `src/core/bones.ts` | the skeleton: 56 bones (humanoid naming, three per finger, four cape bones), skin-weight helpers (`skin`, `skinMix`, `skinRamp`, `skinMirror`, `mirrorBone`) |
| `src/core/tube.ts` | `Tube`: a stack of super-elliptic rings along an axis; surface lookup and weights |
| `src/core/rig.ts` | `buildRig(params)`: dimensions (`Dims`), joint positions, the eleven tubes with their named landmarks, finger layout |
| `src/core/builder.ts` | `Sink` (raw vertex streams per channel), `addGrid`, `loft` (a shell over a tube), `sweep` (a section along a path), `addGeometry`, `paintShading`, `MeshBuilder` |
| `src/core/prims.ts` | `ball`, `lathe`, `box`, `cyl`, `sheet`, and the placement helpers `xf`, `facing` |
| `src/core/occlusion.ts` | `shadeOcclusion` (contact shadows between pieces), `packColors` |
| `src/core/weather.ts` | `grime` (stains and mud in the vertex colours) |
| `src/core/math.ts` | `clamp`, `lerp`, `smoothstep`, `band`, `spow`, `hash`, `noise1`, `angDiff` |
| `src/body/body.ts` | `buildBody`: skin for what the clothes leave bare, limb-to-torso joins, hands, feet, surface anatomy; face options |
| `src/body/head.ts` | the sculpted head grid, eyes, and the painted face and eye textures |
| `src/body/shoulder.ts` | the chest-to-arm blend and the shoulder weights that clothes share with the skin |
| `src/parts/types.ts` | `PartDef`, `Ctx` (the build context), slots, themes, the registry |
| `src/parts/util.ts`, `gear.ts` | shared garment and strapped-gear helpers (see `PARTS.md`) |
| `src/parts/*.ts` | the catalogue: one file per slot family, plus `historic.ts`, `modern.ts`, `scifi.ts`; `themes.ts` files the core parts under worlds; `all.ts` imports everything |
| `src/parts/tear.ts` | wear and tear (see `WEAR.md`) |
| `src/materials.ts` | one `MeshStandardMaterial` per channel: look per `MatKind`, `weathered` colours |
| `src/textures.ts` | the small tiling inked texture per material kind, at four wear levels |
| `src/ink.ts` | `InkRenderer`: the outline pass |
| `src/anim/*` | pose language, IK solver, clips, baking, cape solver (see `ANIMATION.md`); `fit.ts` carries a clip to another body (`Stance`, `fitClip`) |
| `src/game/bake.ts` | the game build: pieces in, one welded mesh and its atlas out (`bakeGame`, `GameOptions`, the four levels in `gameSettings`) |
| `src/game/hidden.ts` | which triangles lie under another piece (`findCovered`), which thin pieces lie on a surface (`lyingOn`), lifting layers apart (`settle`) |
| `src/game/simplify.ts` | `thin`: rows and columns out of every grid until the figure is on budget, or until the next one would lose more than the tolerance |
| `src/game/atlas.ts` | `sharpAtlas`: the atlas of level 0, every tile in a block of its own at full size, with the textures for roughness, metalness and glow |
| `src/Flexoid.ts` | the class users hold: config in, meshes and mixer out |
| `src/config.ts`, `presets.ts`, `random.ts` | config types and palettes; the 42 presets and their grouping; `randomConfig`, `recolor` |
| `src/export.ts`, `src/node.ts` | GLB/glTF export; shims that make it work in Node |
| `demo/` | the Workshop (`main.ts`) and the contact-sheet page (`sheet.ts`) |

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

1. `buildRig(body)`; bones are placed and the inverse bind matrices set.
2. A `Ctx` is made for the rig; `c.worn` lists the part of every slot, so parts can see each other.
3. Hat, full-head mask and raised hood decide what happens to hair and ears (`hideHair`, `hatLine`, `hideEars`, `hoodUp`).
4. For each worn part, in slot order: a fresh `MeshBuilder`; `c.begin(def, level)`; `def.build(c)`. If the tear system reports the build cut something it should not have (`tears.conflict`, `tears.layered`), the part is built a second time with the hem rules corrected. Then `tears.fray` hangs threads from torn hems, `tears.clip` removes whatever was sewn onto cloth that is now gone, and the part's `covers` (minus what the tears expose) are collected.
5. `commit`: one geometry per channel, scaled by `K`, painted shading baked to vertex colours, grime added for worn parts, one `SkinnedMesh` named `<slot>_<channel>` with one material.
6. The body is built last (`buildBody`), skipping every stretch of tube a part declared covered. Channels: `skin`, `head` (painted face texture), `ear`, `earIn`, `eye`.
7. `shadeOcclusion` darkens vertices that face nearby surface of *any* piece (under a chin, inside a collar, under a pack); `packColors` stores the colours as bytes.
8. If a clip is playing it is re-baked for the new skeleton and resumes at the same time.

Changing a colour does none of this: `setPartColor` and `setColor` only set material colours (and repaint the face texture for skin tone).

## The game build (`{ game: true }`)

The same steps as above, but `commit` collects the pieces instead of placing meshes, and `bakeGame` makes one mesh of them. `gameSettings` turns `lod` into the options the steps read; levels 1 to 3 differ in numbers only, level 0 skips or replaces the steps marked so.

1. **What goes.** The ink channel, and line work: grids narrower than 6 mm that lie on another surface (`lyingOn`). `lines: true` keeps the second kind, `'ink'` both (level 0).
2. **What is hidden** (`findCovered`). A ray along the normal of every vertex, and of a few points inside every triangle, looks 3 cm out for another piece. A triangle is hidden when all of them find one and no bare point is near; the margin grows with how differently the two pieces are skinned, so what could slide into view stays. Loose cloth (`Sink.loose`: skirts, anything on the cape bones) hides nothing, and neither does a surface that lies exactly on the one asking (both faces of a vane, a band a part drew twice): each would hide the other.
3. **Thinning** (`thin`). Every `addGrid` records its grid in `Sink.grids`; rows and columns are taken out one at a time, cheapest first, until the triangle count is on budget. The cost of a row is how far the surface moves without it, in the rest pose and with the bones bent (so elbows and knees keep their rings), times a factor for the head and eyes. Quads are present, hidden (drawn or not, whichever is cheaper) or gone (torn away), and closing a hole costs extra. With a `tolerance` the loop also stops at the first row that would cost more than that, and the cost counts the painted shade as well (a step of colour as a hundredth of the length): level 0 has no budget and stops there.
4. **Layers** (`settle`). Coarse polygons of one piece cut through coarse polygons of the piece under it. Each piece is lifted along its normals until it clears what lay under it in the full build, in order from the skin out, by at most 2.4 cm. The order comes from step 2, which counts for every pair of pieces how often one was found over the other, looking out from the lower one and in from the upper one (a stripe narrower than the cloth's grid has none of the cloth's vertices under it). Two pieces found over each other in turns (tufts of a beard) have no order and are left alone, and where the order runs in a ring (the trouser leg over the boot's trim, the trim over the cuff, the cuff over the leg) the weakest link is left out. Skipped when thinning moved nothing by more than 0.6 mm (level 0): every layer is where the full build has it.
5. **Shade and facing** (`spread`). A vertex that stays takes the median painted shade and the mean normal of the rows it now stands for, seen parts only.
6. **Atlas.** Up to six inked tiles get a band across the atlas (its U wraps, so a tile still repeats along one direction; triangles are sorted into the band by their lowest tile line); the rest become their mean grey in the vertex colours. The face gets a square of 0.31 of the side, the eyes one of 1/16.
   With `sharp` (level 0) `sharpAtlas` lays it out instead. A tile repeats over a surface and cannot in an atlas, so every tile gets a block a little over one repeat each way, drawn on past its edge, and each triangle is moved into the block by whole repeats in u and in v; the block is as much larger than the tile as the longest triangle on it (a sliver across a seam that runs over a dozen repeats is clamped instead). Tiles keep the full build's 256 px a repeat and shrink only if the atlas is too small, the face has 1024 px, and surfaces with no tile share a white patch per kind of material. Everything sits on a grid of 8 px, because two textures an eighth of the atlas's size carry the rest of the material: roughness and metalness (`roughnessMap`, `metalnessMap`) and what glows (`emissiveMap`), constant over each block.
7. **Weld.** One opaque mesh, `game_opaque`: colour = painted shade × material colour (× the tile's grey, × a darkening for metal; neither with `sharp`, where the textures say it) as 16-bit vertex colours, weights as bytes; glass goes into `game_glass` with its opacity in the vertex alpha. Every vertex also gets the number of the surface it came from (`inkId`, a byte: skin and face share one, and 128 is added where hollows are painted on already), which is what `InkRenderer` draws its lines between now that the pieces are one mesh. The exporter writes it as `_INKID`, a loader hands it back as `_inkid`, and the renderer reads either.

`bones: 'few'` re-hangs vertices in the weld (`FEWER`); the skeleton object keeps its 56 bones so clips and code that name bones still work, and the exporter leaves the unused ones out.

Nothing in the default build runs through this code: a config without `game` builds exactly what it did before (every preset's meshes and clips were hashed before and after when this was added).

The levels are graded by what is lost: `{ "game": { "lod": N } }` cells beside full cells on contact sheets of every preset, and the share of pixels that differ strongly. `docs/DEVELOPMENT.md` has the recipe and the README the result.

## Surfaces, materials and the look

- Geometry carries `position`, `normal`, `uv`, `color`, `skinIndex`, `skinWeight`. UVs are in units of 0.25 m so the shared textures tile at a real-world scale.
- **Colour** is the material's colour. **Texture** is a small grey-scale inked tile per `MatKind`, shared by every material of that kind and multiplied by the colour. **Shading** that a painter would add by hand (dark hollows, worn highlights on edges, shadowed undersides, contact shadows, dirt) is in the vertex colours. All three survive a glTF export as plain PBR + `COLOR_0`.
- Materials are matte `MeshStandardMaterial`s; the comic look comes from the textures and the outline, not from a custom lighting model.
- `InkRenderer` (`src/ink.ts`) draws the outline as a screen-space pass: lines where materials meet, on the silhouette (heavier), along creases and in hollows. Meshes that share `userData.ink` count as one surface; `userData.noInk` keeps an object free of lines; `userData.inkValleys = false` is for surfaces whose lines are painted (the face).
- The face is the exception to "no per-character textures": the head mesh has a painted texture (skin tones, lips, brows, lashes, lines, stubble) and a normal map, laid out in the head grid's own coordinates so paint and geometry always line up. It is painted coarse first and refined between frames (`setFaceResolution`, `refineFace`).

## Body joins

Arms and legs are separate tubes from the torso. On bare skin, `body.ts` joins them: each limb column is traced to the torso surface (`entry`), flares out to meet it at a tangent (`limbRoot`), and its weights fade from torso to limb over a few centimetres. `shoulder.ts` does the same for the chest-to-arm blend and exposes the result (`shoulderBlend`, `shoulderSkin`) so a sleeve or a jacket body lifted over the shoulder moves with the skin; `Ctx.loft` applies those weights to anything drawn on the torso or the arms unless the part brings its own.

## Export

`exportGLB` / `exportGLTF` put the character in its rest pose at the origin, take the clips asked for (`animations: ClipName[] | 'all' | 'none'`, plus `extraClips` of your own), add tangents to normal-mapped meshes, run three's `GLTFExporter` and put the live pose back. The file has one skeleton, one skinned mesh per channel with humanoid bone names, and the textures embedded. In Node, `src/node.ts` supplies `FileReader`, a canvas stand-in and a PNG encoder; import it before exporting.

With `merge`, `quantize` or `bones: 'used'`, `prepare` (in `export.ts`) makes the meshes the file is to have, for the time of the export, and leaves the character alone:

- **merge** groups meshes whose materials differ in colour only (`sameLook`) and writes each group as one mesh, the colour of every piece multiplied into its vertex colours (16 bits a channel).
- **quantize** stores positions as 16-bit fractions of one box round the whole figure and folds the box into the inverse bind matrices, because a skinned mesh's own node transform is ignored by engines; normals and weights become 16-bit, joints bytes. Weights are 16-bit and not 8 because a hem a metre from its bones moves more than a millimetre for one part in 255.
- **bones: 'used'** drops finger bones nothing is weighted to, and their tracks. Cape bones always stay, so every file made the same way has the same bones; their tracks go when no cape is worn, except from a clips-only file.

`faceResolution` and `faceNormalMap` swap the face textures for the time of the export. Every file carries the body's stance in the Root node's extras; `exportClips` writes the skeleton and clips alone, and `fitClip` (`src/anim/fit.ts`) uses the two stances to move the hips track and solve the legs again with the pose solver's own formulas (`Solver.solve`): change one and change the other.

## Design rules that keep it working

- **Parts never know each other by id.** They ask for tags (`c.has('boots', 'tall')`) and layer themselves with the gap helpers.
- **Everything is deterministic.** Random choices come from hashes of the part id (`c.rand(n)`) or a seed, so a config always builds the same character.
- **One mesh, one material, one channel.** It keeps recolouring cheap and exports clean in every engine.
- **The body hides what is covered.** Covers save triangles and stop skin poking through in motion; a tear re-exposes its stretch.
