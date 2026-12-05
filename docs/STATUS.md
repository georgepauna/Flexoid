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
- **Game build**: `new Flexoid(config, { game })` gives one skinned mesh (two with glass) with one atlas texture at a triangle budget, hidden surfaces removed, on the same skeleton or one with fewer finger bones. All 42 presets land on budget at 8,000 and 5,000 triangles.
- **Shared clips**: `exportClips` writes skeleton and clips without a mesh; `fitClip` carries a clip to a body of other proportions and plants the feet again.
- **Workshop**: the customizer in `demo/`.
- **Tests**: 74, all passing at the last full run.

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

- Lines drawn as geometry (seams, a plaid, stitches) are left out, and `InkRenderer` draws no line between pieces of one mesh: a game build looks plainer than the full one close up. `lines: true` keeps the geometry at the cost of triangles.
- One matte material: metal is darkened to stand in for its shine, lamps do not glow, the face has no normal map.
- Thinning removes whole rows and columns of a part's own grid, so a part drawn with few rows cannot get coarser and a figure of many small parts spends its budget on them. Free-standing shapes (`ball`, `box`, `addGeometry`) are kept as they are.
- A layer can show through the one above it where both have become coarse: a thin sliver of the shirt beside an overall's bib, a notch in the stripe of the Footman's tabard, both at 5,000 triangles. Layers are lifted clear of each other only as far as 2.4 cm, and two pieces that each lie over the other somewhere (a strap half sunk into a stripe) are not put in order at all.
- Holes in torn cloth can close below about 6,000 triangles, and contact shadows flatten: a vertex that stays takes the typical shade of the rows that went.
- Every change to a game build (part, colour, body) rebuilds it, about 0.7 s.

## Not built

Ideas that came up and were left, roughly by how much they would add:

- **Props**: weapons, tools, cups, phones as attachable objects with grip points, and clips that use them.
- **Facial animation**: blend shapes or jaw and eye bones; blinking; expressions as clips.
- **Tearing beyond three slots**: gloves, boots, hats and soft gear.
- **Swinging accessories**: secondary bones for hip items, scarves, long hair and earrings, solved like the cape.
- **A chain of levels of detail**: the game build is one level at a budget of your choosing; nothing switches between levels by distance, and there is no impostor for the far end.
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
