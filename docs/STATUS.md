# Where things stand

A map of what exists, what is known to be weak, and what has not been built. Written in December 2026; when this file and the code disagree, the code is right and this file wants an edit.

## What exists

- **Body**: 21 sliders (build, proportions, face shape), continuous skin from torso to limbs, jointed fingers and toes, surface anatomy on bare skin, a sculpted head with a painted face (mouth, brows, eyes, stubble, lines) and painted eyes.
- **Parts**: 259 in 19 slots – hair 11, facial hair 5, hats 32, glasses 12, masks 12, tops 29, bottoms 18, boots 19, gloves 13, capes 6, neckwear 15, shoulders 8, back 20, belts 9, hip 17, harnesses 8, arm gear 12, leg gear 9, mends 4. Four worlds (`historic`, `modern`, `scifi`, `wasteland`); parts without a theme go anywhere.
- **Wear**: four levels on every part; tearing on tops, bottoms and capes.
- **Colour**: every channel recolourable; `recolor(config, seed)` gives a coherent colourway; skin, hair, eye and mouth palette.
- **Presets**: 42, filed under four worlds (`PRESET_GROUPS`). `randomConfig(seed, { theme })`.
- **Animation**: 117 baked clips in nine groups (plus the T-pose), cape motion baked in.
- **Look**: inked textures per material at four wear levels, painted shading and contact shadows in vertex colours, `InkRenderer` outlines.
- **Export**: GLB/glTF with skeleton, skins, materials, textures and chosen clips; works in Node. Options for smaller files: meshes merged by material, quantized geometry, a smaller face, no face normal map, unused finger bones left out.
- **Game build**: `new Flexoid(config, { game })` gives one skinned mesh (two with glass) with one atlas texture, hidden surfaces removed, at four levels of detail (`lod`). Level 0 is the full build baked whole (44,000–80,000 triangles, a 2048 px atlas with roughness, metalness and glow beside it) and differs from the full build in 0.05% of the picture at worst; levels 1 to 3 are 8,000, 5,000 and 2,500 triangles, and all 42 presets land on those budgets. `InkRenderer` draws its lines between the pieces of the one mesh.
- **Shared clips**: `exportClips` writes skeleton and clips without a mesh; `fitClip` carries a clip to a body of other proportions and plants the feet again.
- **Live changes**: a change to a full build draws again only the pieces it touches (a hat 20–50 ms, a coat 0.3 s, where a whole build is 0.3 s) and leaves the skeleton and the running clip alone. A game build can be made in a worker (`{ game, worker }`, `flexoid/worker`): the page is held for a few milliseconds instead of 0.5–1 s, and the build shown stays until the new one is in.
- **Workshop**: the customizer in `demo/`, showing the full build or any level of the game build.
- **Tests**: 87, all passing at the last full run.

## Known weak spots

None of these break a build; they are things a close look will find.

### Body and shared code

- A small lump of skin at the nape shows in back views of some bodies.
- `skirt()` lets wide trousers poke through in `Idle` unless the garment passes `clear`, and its thigh clamp fades out near the hip.
- `topLayer()` does not know about the extra thickness of layered tops; gear over a jacket-over-shirt can touch it.
- Trouser `buckle()` pokes through tops on large bellies.
- Soles never lift the foot: heels show the bare foot from below, and thick soles sink into the floor plane rather than raise the figure.
- Hip items are rigid on the hips: a hanging hand can pass through a holster, and nothing swings.
- Painted contact shadows are baked for the rest pose.
- What is kept between changes is decided per slot and by the part asked about, not by the answer: a belt that asked whether the top has thick sleeves is drawn again for any other top. And the contact shadows are laid again over the whole figure at every change, about 20 ms of a small one.

### Wear

- Only tops, bottoms and capes tear.
- A `ragged` shirt or flannel sleeve that tears short reads as a short sleeve.
- Wide sleeves and flared legs tear along a line projected from the limb, not along the cloth's own drape.
- Skirts and cloaks fray at the hem but get no holes.

### Parts

- **Head**: beards poke through masks and the veil; long hair hangs below the bubble helmet; hard-hat cracks are faint; fur-cloak collar tufts look sparse.
- **Sci-fi**: the exo rig's rails are thin; hoses and the tech collar clip high collars; the wrist computer and shield generator overlap the cyber jacket's forearm display; EVA and exo tops are heavy (12–20k triangles).
- **Historic**: the amulet cord sinks on very muscular chests; vambrace inner straps show over thick sleeves; mantle caps read as separate pads; the axe head is plain from behind; the kilt drops its pouch under skirted tops; stockings stop at the ankle on bare feet; the sash over the peasant shirt shows its cord end.
- **Present day**: the watch hides under thick cuffs; the lab coat's inner front panel is flat grey from the side; the Survivor preset is about 120k triangles.
- **Coverage**: no present-day or sci-fi capes; no historic gloves beyond the core set; four mends in the `wear` slot serve every world.
- Not every part has been checked on every body in every clip. The tests prove meshes are valid, not that they look right.

### Game build

- Levels 1 to 3 leave out lines drawn as geometry (seams, a plaid, stitches) and look plainer than the full build close up. `lines: true` keeps the geometry at the cost of triangles; level 0 keeps everything.
- Levels 1 to 3 are one matte material: metal is darkened to stand in for its shine, lamps do not glow. No level has the face's normal map.
- Level 0 is as heavy as it looks: 44,000–80,000 triangles and a 2048 px atlas per character. Its saving against the full build is draw calls (1–2 for 40–55), the triangles nobody sees (11–35%) and a third of the file. One preset (`Reaver`) has more tiles than fit at full size and gets them at 227 px a repeat instead of 256.
- The thinning of level 0 measures what a row costs in the rest pose and with single bones bent, as the other levels do. A surface held to a fifth of a millimetre there was within a pixel of the full build in every clip looked at, which is not every clip.
- A file carries the surface number of every vertex for the ink lines (`_INKID`), which glTF stores in four bytes: 5–8% of a game or merged file. `inkIds: false` leaves it out.
- Thinning removes whole rows and columns of a part's own grid, so a part drawn with few rows cannot get coarser and a figure of many small parts spends its budget on them. Free-standing shapes (`ball`, `box`, `addGeometry`) are kept as they are.
- A layer can show through the one above it where both have become coarse: a thin sliver of the shirt beside an overall's bib, a notch in the stripe of the Footman's tabard, both at 5,000 triangles, and at 8,000 a patch of the trouser leg in the Salvager's left knee pad. Layers are given room only as far as 3 cm down and 2.4 cm up, and two pieces that each lie over the other somewhere (a strap half sunk into a stripe, a boot's shaft and the wraps wound over it) are not put in order at all. Seen on a lab coat over overalls: a speck of the bib at a lapel at 5,000 triangles, and at 2,500 a few patches of it at the lapels, beside the breast pocket and at the waist where the coat's edge crosses the bib. Seen on a beanie: hair through the cuff at the back at 5,000, and through its side as well at 2,500, where the cuff also flares.
- Two things of the full build that a game build inherits: the back pockets of overalls come through the back of a lab coat worn over them, and a coat's shoulder seam is a weak spot where the sleeve is set in (specks of the layer under it at 5,000 triangles and below).
- At level 3 the figure is a silhouette with colours: panes, straps and fingers merge, and what lies under a slashed sleeve can show as a patch. A long thin thing carried on the back loses most of its length (the haft of the Reaver's axe).
- Holes in torn cloth can close below about 6,000 triangles, and contact shadows flatten: a vertex that stays takes the typical shade of the rows that went.
- Every change to a game build (part, colour, body) bakes the whole character again: about 0.5 s, 0.7–1 s at level 0. A worker takes that off the page's thread but does not shorten it; the pieces are not kept between bakes as the full build's are, and neither is the bake of what did not change.
- A worker's first answer includes the browser compiling the library there, and each new build's texture is uploaded on the page's thread when first drawn (a 2048 px atlas at level 0): not measured on a real graphics card here, only with a software renderer.
- A worker knows only the parts its own script registered: parts registered on the page are dropped from a build made elsewhere, silently, as unknown part ids are everywhere.

## Not built

Ideas that came up and were left, roughly by how much they would add:

- **Props**: weapons, tools, cups, phones as attachable objects with grip points, and clips that use them.
- **Facial animation**: blend shapes or jaw and eye bones; blinking; expressions as clips.
- **Tearing beyond three slots**: gloves, boots, hats and soft gear.
- **Swinging accessories**: secondary bones for hip items, scarves, long hair and earrings, solved like the cape.
- **Keeping pieces between bakes**: a game build made from the kept pieces of the full build's cache, so that a hat swap bakes only what the hat touches; and a worker for the full build's first build.
- **Switching levels of detail**: the four levels are four builds, each a character of its own; nothing holds several on one skeleton and switches by distance, and there is no impostor for the far end.
- **Arms in `fitClip`**: legs are solved again for the new body, arms keep their rotations, so a hand sent to a spot on the body lands a few centimetres off when shoulders or arm length differ.
- **Leaner clip files**: a clip in a `.glb` is two thirds bookkeeping (an accessor pair for every track); tracks that share their key times could share one accessor.
- **More bodies**: age, non-human proportions beyond the sliders (digitigrade legs, tails, extra arms).
- **Layered tops**: a shirt and a jacket as two slots instead of one garment that draws both.
- **Additive and partial animation**: upper-body gestures over locomotion; aim offsets.
- **Root motion in the export**, as an option, for engines that want it.
- **A published package**: the library builds (`npm run build`) but has not been published, and no licence has been chosen.

## Conventions worth keeping

- Part ids are stable: saved configs and presets name them.
- Parts talk through tags, layer through gap helpers, and never check each other's ids.
- A config always builds the same character: no `Math.random` in a build.
- Every design is an original generic archetype in the comic style; nothing recreates an existing character, costume, logo or brand.
- The README's parts table and counts follow the code.
